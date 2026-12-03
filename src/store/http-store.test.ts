import { describe, expect, it, vi } from 'vitest';
import type { ActionRequest } from '../domain/actions';
import { initialState } from '../domain/state';
import { actionUrl, createHttpStore, DEFAULT_REFRESH_MS, intervalTicker, STATE_URL, type Ticker } from './http-store';
import type { StateStore, StoreEvent } from './store';

const SOS: ActionRequest = { method: 'POST', path: '/sos', body: {} };
const ERROR_EVENT: StoreEvent = { kind: 'error', message: expect.stringContaining('Réseau indisponible') as string };

type Reply = () => Response | Error;

const json = (payload: unknown, status = 200): Reply => () => Response.json(payload, { status });
const text = (body: string): Reply => () => new Response(body);
const offline: Reply = () => new Error('hors ligne');
const answer = (reply: Reply): Promise<Response> => {
  const next = reply();
  return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
};

/** `fetch` simulé : `get` répond aux lectures (`api/etat`), `post` aux envois ; chaque appel refait une réponse neuve. */
const fakeFetch = (post: Reply = json({ ok: false, error: 'non prévu' }), get: Reply = json(initialState())) =>
  vi.fn<typeof fetch>((_url, init) => answer(init?.method === 'POST' ? post : get));

/** S'abonne puis attend la lecture initiale, pour ne compter que les événements qui suivent. */
async function listen(store: StateStore): Promise<StoreEvent[]> {
  const events: StoreEvent[] = [];
  store.subscribe((event) => events.push(event));
  await store.refresh();
  events.length = 0;
  return events;
}

/** Minuteur simulé : `tick()` joue le rappel, `stopped` dit si le minuteur a été arrêté. */
function fakeTicker() {
  const handle = { callback: (): void => undefined, periodMs: 0, started: 0, stopped: 0 };
  const ticker: Ticker = (callback, periodMs) => {
    Object.assign(handle, { callback, periodMs, started: handle.started + 1 });
    return () => {
      handle.stopped += 1;
    };
  };
  return { ticker, handle };
}

describe('createHttpStore — lecture', () => {
  it('lit api/etat en adresse relative avec Accept: application/json', async () => {
    const state = { ...initialState(), hqMessage: 'Bonjour' };
    const fetchMock = fakeFetch(undefined, json(state));
    const store = createHttpStore({ fetch: fetchMock, ticker: fakeTicker().ticker });
    const events: StoreEvent[] = [];
    store.subscribe((event) => events.push(event));

    await store.refresh();

    expect(fetchMock).toHaveBeenCalledWith(STATE_URL, { headers: { Accept: 'application/json' } });
    expect(STATE_URL).toBe('api/etat/');
    expect(store.getState()).toEqual(state);
    expect(events).toContainEqual({ kind: 'state', state });
  });

  it.each([
    ['fetch qui échoue', offline],
    ['statut 500', json({ error: 'oups' }, 500)],
    ['corps qui n’est pas du JSON', text('<html>')],
    ['JSON qui n’a pas la forme de l’état', json({ tasksDone: {} })],
  ])('signale une erreur sans casser l’écran (%s)', async (_case, get) => {
    const store = createHttpStore({ fetch: fakeFetch(undefined, get), ticker: fakeTicker().ticker });
    const events: StoreEvent[] = [];
    store.subscribe((event) => events.push(event));

    await store.refresh();

    expect(events).toEqual([ERROR_EVENT, ERROR_EVENT]);
    expect(store.getState()).toEqual(initialState());
  });

  it('rediffuse l’état quand le réseau revient', async () => {
    const state = { ...initialState(), hqMessage: 'Retour' };
    let online = false;
    const fetchMock = vi.fn<typeof fetch>(() => answer(online ? json(state) : offline));
    const store = createHttpStore({ fetch: fetchMock, ticker: fakeTicker().ticker });
    const events: StoreEvent[] = [];
    store.subscribe((event) => events.push(event));
    await store.refresh();

    online = true;
    await store.refresh();

    expect(events.at(-1)).toEqual({ kind: 'state', state });
    expect(events).toContainEqual(ERROR_EVENT);
  });
});

describe('createHttpStore — envoi', () => {
  it('envoie un POST relatif, en formulaire, avec Accept: application/json', async () => {
    const state = { ...initialState(), hqMessage: 'Ok' };
    const fetchMock = fakeFetch(json({ ok: true, state }));
    const store = createHttpStore({ fetch: fetchMock });

    const result = await store.send({ method: 'POST', path: '/qg/message', body: { texte: 'Ok', n: 2 } });

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('./qg/message/');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toEqual({ Accept: 'application/json' });
    expect(String(init?.body)).toBe('texte=Ok&n=2');
    expect(result).toEqual({ ok: true, state });
    expect(store.getState()).toEqual(state);
  });

  it('renvoie le refus du serveur sans le prendre pour une panne', async () => {
    const store = createHttpStore({
      fetch: fakeFetch(json({ ok: false, error: 'Chemin inconnu.' }, 400)),
      ticker: fakeTicker().ticker,
    });
    const events = await listen(store);

    const result = await store.send(SOS);

    expect(result).toEqual({ ok: false, error: 'Chemin inconnu.' });
    expect(events).toEqual([]);
  });

  it.each([
    ['fetch qui échoue', offline],
    ['corps qui n’est pas du JSON', text('<html>')],
    ['JSON inattendu', json({ ok: true, state: {} })],
  ])('signale une panne et renvoie un échec (%s)', async (_case, post) => {
    const store = createHttpStore({ fetch: fakeFetch(post), ticker: fakeTicker().ticker });
    const events = await listen(store);

    const result = await store.send(SOS);

    expect(result.ok).toBe(false);
    expect(events).toEqual([ERROR_EVENT]);
    expect(store.getState()).toEqual(initialState());
  });
});

describe('createHttpStore — rafraîchissement', () => {
  it('lit tout de suite au premier abonné, puis à chaque top du minuteur', () => {
    const { ticker, handle } = fakeTicker();
    const fetchMock = fakeFetch();
    const store = createHttpStore({ fetch: fetchMock, ticker, refreshMs: 1234 });

    store.subscribe(() => undefined);
    store.subscribe(() => undefined);
    expect(handle).toMatchObject({ started: 1, periodMs: 1234 });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    handle.callback();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('arrête le minuteur au dernier désabonnement et le relance ensuite', () => {
    const { ticker, handle } = fakeTicker();
    const store = createHttpStore({ fetch: fakeFetch(), ticker });

    const stopA = store.subscribe(() => undefined);
    const stopB = store.subscribe(() => undefined);
    stopA();
    expect(handle.stopped).toBe(0);
    stopB();
    expect(handle.stopped).toBe(1);

    store.subscribe(() => undefined);
    expect(handle.started).toBe(2);
  });

  it('utilise une période par défaut de 5 s', () => {
    const { ticker, handle } = fakeTicker();
    createHttpStore({ fetch: fakeFetch(), ticker }).subscribe(() => undefined);

    expect(handle.periodMs).toBe(DEFAULT_REFRESH_MS);
  });
});

describe('actionUrl', () => {
  it.each([
    ['/taches/citerne/fait', './taches/citerne/fait/'],
    ['/taches/citerne/fait/', './taches/citerne/fait/'],
    ['/sos', './sos/'],
  ])('%s devient %s : relatif, avec un seul / final', (path, expected) => {
    expect(actionUrl(path)).toBe(expected);
  });
});

describe('intervalTicker', () => {
  it('rappelle à chaque période jusqu’à l’arrêt', () => {
    vi.useFakeTimers();
    try {
      const callback = vi.fn();
      const stop = intervalTicker(callback, 1000);

      vi.advanceTimersByTime(3000);
      stop();
      vi.advanceTimersByTime(3000);

      expect(callback).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });
});
