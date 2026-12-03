/** Store en mémoire : applique `applyAction` du domaine, sans serveur. Pour les tests et le développement sans PHP. */
import { applyAction, type ActionRequest, type ActionResult } from '../domain/actions';
import { initialState, type SharedState } from '../domain/state';
import type { StateStore, StoreListener } from './store';

export interface MemoryStoreOptions {
  /** Horloge injectée, en millisecondes Unix. */
  readonly now: () => number;
  readonly initial?: SharedState;
}

export function createMemoryStore({ now, initial = initialState() }: MemoryStoreOptions): StateStore {
  let state = initial;
  const listeners = new Set<StoreListener>();

  const notify = (): void => {
    for (const listener of [...listeners]) listener({ kind: 'state', state });
  };

  return {
    getState: () => state,
    refresh: () => {
      notify();
      return Promise.resolve();
    },
    send: (request: ActionRequest): Promise<ActionResult> => {
      const result = applyAction(state, request, now());
      if (result.ok) {
        state = result.state;
        notify();
      }
      return Promise.resolve(result);
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
