/**
 * Store HTTP : lit `api/etat/` et envoie les actions en `POST`, en adresses relatives
 * (le site vit dans un sous-dossier, D-013). `fetch` et le minuteur sont injectés.
 * Une panne réseau est signalée aux abonnés, jamais levée vers l'écran.
 */
import type { ActionRequest, ActionResult } from '../domain/actions';
import { initialState, isSharedState, type SharedState } from '../domain/state';
import type { StateStore, StoreEvent, StoreListener } from './store';

/** Adresses avec `/` final (D-021) : chaque action est un dossier du serveur, sans lui Apache redirige et un `POST` devient un `GET`. */
export const STATE_URL = 'api/etat/';
export const DEFAULT_REFRESH_MS = 5000;
const NETWORK_ERROR = 'Réseau indisponible : nouvelle tentative bientôt.';
const JSON_HEADERS = { Accept: 'application/json' };

/** Lance `callback` toutes les `periodMs` millisecondes ; renvoie la fonction qui arrête. */
export type Ticker = (callback: () => void, periodMs: number) => () => void;

export const intervalTicker: Ticker = (callback, periodMs) => {
  const id = setInterval(callback, periodMs);
  return () => {
    clearInterval(id);
  };
};

export interface HttpStoreOptions {
  readonly fetch: typeof fetch;
  readonly ticker?: Ticker;
  readonly refreshMs?: number;
}

/** Adresse relative d'une action, toujours avec un seul `/` final. */
export function actionUrl(path: string): string {
  return `.${path}${path.endsWith('/') ? '' : '/'}`;
}

/** Corps d'un `POST` : formulaire, comme `curl -d`. */
function formBody(body: ActionRequest['body']): URLSearchParams {
  return new URLSearchParams(Object.entries(body).map(([key, value]) => [key, String(value)]));
}

/** Lit la réponse JSON d'un `POST` ; `null` si elle n'a pas la forme d'un `ActionResult`. */
function toActionResult(payload: unknown): ActionResult | null {
  if (typeof payload !== 'object' || payload === null) return null;
  const { ok, state, error } = payload as Record<string, unknown>;
  if (ok === true && isSharedState(state)) return { ok: true, state };
  if (ok === false && typeof error === 'string') return { ok: false, error };
  return null;
}

export function createHttpStore({
  fetch: doFetch,
  ticker = intervalTicker,
  refreshMs = DEFAULT_REFRESH_MS,
}: HttpStoreOptions): StateStore {
  let state = initialState();
  let stopTicker: (() => void) | null = null;
  const listeners = new Set<StoreListener>();

  const emit = (event: StoreEvent): void => {
    for (const listener of [...listeners]) listener(event);
  };
  const setState = (next: SharedState): void => {
    state = next;
    emit({ kind: 'state', state });
  };

  async function refresh(): Promise<void> {
    try {
      const response = await doFetch(STATE_URL, { headers: JSON_HEADERS });
      const payload: unknown = response.ok ? await response.json() : null;
      if (!isSharedState(payload)) throw new Error('Réponse inattendue.');
      setState(payload);
    } catch {
      emit({ kind: 'error', message: NETWORK_ERROR });
    }
  }

  async function send(request: ActionRequest): Promise<ActionResult> {
    try {
      const response = await doFetch(actionUrl(request.path), {
        method: request.method,
        headers: JSON_HEADERS,
        body: formBody(request.body),
      });
      const result = toActionResult(await response.json());
      if (!result) throw new Error('Réponse inattendue.');
      if (result.ok) setState(result.state);
      return result;
    } catch {
      emit({ kind: 'error', message: NETWORK_ERROR });
      return { ok: false, error: NETWORK_ERROR };
    }
  }

  return {
    getState: () => state,
    refresh,
    send,
    subscribe: (listener) => {
      listeners.add(listener);
      if (!stopTicker) {
        stopTicker = ticker(() => void refresh(), refreshMs);
        void refresh();
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && stopTicker) {
          stopTicker();
          stopTicker = null;
        }
      };
    },
  };
}
