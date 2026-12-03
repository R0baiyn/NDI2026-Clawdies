/**
 * Porte unique des écrans web vers l'état partagé (AGENTS.md §3). Deux
 * implémentations : `createMemoryStore` (tests, développement sans PHP) et
 * `createHttpStore` (serveur de l'IUT). Les écrans ne connaissent que cette interface.
 */
import type { ActionRequest, ActionResult } from '../domain/actions';
import type { SharedState } from '../domain/state';

/** Ce que reçoit un abonné : un état à jour, ou un problème de réseau (l'écran reste utilisable). */
export type StoreEvent =
  | { readonly kind: 'state'; readonly state: SharedState }
  | { readonly kind: 'error'; readonly message: string };

export type StoreListener = (event: StoreEvent) => void;

export interface StateStore {
  /** Dernier état connu (l'état initial tant que rien n'a été lu). Ne touche pas au réseau. */
  getState(): SharedState;
  /** Relit l'état partagé puis prévient les abonnés (`state`, ou `error` si la lecture échoue). */
  refresh(): Promise<void>;
  /**
   * Envoie une action (mêmes chemin et champs que `curl`). Refus du domaine ou panne réseau :
   * `{ ok: false, error }`, l'état ne change pas. Succès : les abonnés reçoivent le nouvel état.
   */
  send(request: ActionRequest): Promise<ActionResult>;
  /** S'abonne aux changements ; renvoie la fonction qui se désabonne. */
  subscribe(listener: StoreListener): () => void;
}
