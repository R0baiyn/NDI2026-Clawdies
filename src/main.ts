/**
 * Point d'entrée du site : branche le store, le hasard et l'horloge, puis monte la coque
 * (poste de pilotage sur grand écran, coque compacte sinon) et remplit ses emplacements.
 * En développement (`npm run dev`, sans PHP), l'état vit en mémoire ; en ligne, il vient du serveur.
 */
import './ui/styles/tokens.css';
import './ui/styles/shell.css';
import './ui/styles/kit.css';
import './ui/styles/cockpit.css';
import { MISSION } from './domain/mission';
import { localTime } from './domain/tasks';
import { cryptoRng } from './domain/rng';
import { createHttpStore } from './store/http-store';
import { createMemoryStore } from './store/memory-store';
import type { StateStore } from './store/store';
import { mountAlertOverlay } from './ui/alert-overlay';
import { COCKPIT_MEDIA, type Layout, type MediaQueryLike, mountLayout } from './ui/cockpit/layout';
import { mountEggs } from './ui/egg';
import { mountToktok } from './ui/mascot/toktok';
import type { ScreenContext } from './ui/screen';
import type { Shell } from './ui/shell';
import { mountSos } from './ui/sos';

const now = (): number => Date.now();

/** Heure décimale du Namib (14,5 = 14 h 30) : le ciel du décor suit l'heure du désert. */
const localHour = (): number => localTime(now());

type SceneryModule = typeof import('./ui/cockpit/scenery');

/**
 * Monte le décor 3D dans son emplacement. `three` est chargé à la demande : la coque compacte n'en charge rien.
 * Rend le nettoyage, valable même si le chargement n'est pas fini ; un chargement raté laisse le repli CSS.
 */
export function mountSceneryLater(
  host: HTMLElement,
  load: () => Promise<SceneryModule> = () => import('./ui/cockpit/scenery'),
): () => void {
  let cancelled = false;
  let stop: (() => void) | undefined;
  load().then(
    ({ mountScenery }) => {
      if (!cancelled) stop = mountScenery(host, { hour: localHour });
    },
    () => undefined,
  );
  return () => {
    cancelled = true;
    stop?.();
  };
}

type Cockpit3dModule = typeof import('./ui/cockpit3d/mount');

/**
 * Monte le cockpit 3D (D-031) par-dessus le poste de pilotage, chargé à la demande. Sans WebGL,
 * si le chargement échoue ou si la scène plante au montage, `fallback` (le décor de S024) prend sa place. Rend le nettoyage,
 * valable même si le chargement n'est pas fini.
 */
export function mountCockpit3dLater(
  shell: Shell,
  context: ScreenContext,
  fallback: () => () => void,
  load: () => Promise<Cockpit3dModule> = () => import('./ui/cockpit3d/mount'),
): () => void {
  let cancelled = false;
  let stop: (() => void) | undefined;
  const settle = (start: () => (() => void) | null): void => {
    if (cancelled) return;
    let started: (() => void) | null = null;
    try {
      started = start();
    } catch {
      // Une scène qui plante ne doit pas emporter le site : le poste à panneaux reste.
    }
    stop = started ?? fallback();
  };
  load().then(
    ({ startCockpit3d }) => settle(() => startCockpit3d(shell, context)),
    () => settle(() => null),
  );
  return () => {
    cancelled = true;
    stop?.();
  };
}

export function createStore(inMemory: boolean): StateStore {
  return inMemory ? createMemoryStore({ now }) : createHttpStore({ fetch: window.fetch.bind(window) });
}

export function start(
  root: HTMLElement,
  inMemory: boolean = import.meta.env.DEV,
  media: MediaQueryLike = window.matchMedia(COCKPIT_MEDIA),
): Layout {
  const context = { store: createStore(inMemory), mission: MISSION, rng: cryptoRng, now };
  const layout = mountLayout({
    root,
    context,
    media,
    decorate: (shell) => {
      const { layout: kind, slots } = shell;
      const stops = [
        mountSos(slots.sos, context),
        mountToktok(slots.mascot, context),
        mountAlertOverlay(slots.alert, context),
      ];
      if (kind === 'cockpit') stops.push(mountCockpit3dLater(shell, context, () => mountSceneryLater(slots.scenery)));
      return () => {
        for (const stop of stops) stop();
      };
    },
  });
  mountEggs(document);
  return layout;
}

const appRoot = document.getElementById('app');
if (appRoot) start(appRoot);
