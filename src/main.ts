/**
 * Point d'entrée du site : branche le store, le hasard et l'horloge, puis monte la coque
 * et remplit ses emplacements (SOS, mascotte, alerte plein écran).
 * En développement (`npm run dev`, sans PHP), l'état vit en mémoire ; en ligne, il vient du serveur.
 */
import './ui/styles/tokens.css';
import './ui/styles/shell.css';
import './ui/styles/kit.css';
import { MISSION } from './domain/mission';
import { cryptoRng } from './domain/rng';
import { createHttpStore } from './store/http-store';
import { createMemoryStore } from './store/memory-store';
import type { StateStore } from './store/store';
import { mountAlertOverlay } from './ui/alert-overlay';
import { mountEggs } from './ui/egg';
import { mountToktok } from './ui/mascot/toktok';
import { mountShell, type Shell } from './ui/shell';
import { mountSos } from './ui/sos';

const now = (): number => Date.now();

export function createStore(inMemory: boolean): StateStore {
  return inMemory ? createMemoryStore({ now }) : createHttpStore({ fetch: window.fetch.bind(window) });
}

/** Monte la coque (la même à toutes les tailles, D-035) puis remplit ses emplacements ; rend la coque. */
export function start(root: HTMLElement, inMemory: boolean = import.meta.env.DEV): Shell {
  const context = { store: createStore(inMemory), mission: MISSION, rng: cryptoRng, now };
  const shell = mountShell({ root, context });
  const stops = [mountSos(shell.slots.sos, context), mountToktok(shell.slots.mascot, context), mountAlertOverlay(shell.slots.alert, context)];
  mountEggs(document);
  return {
    ...shell,
    destroy() {
      for (const stop of stops) stop();
      shell.destroy();
    },
  };
}

const appRoot = document.getElementById('app');
if (appRoot) start(appRoot);
