/** Suite de contrat : les deux implémentations de `StateStore` se comportent pareil. */
import { describe, expect, it } from 'vitest';
import { applyAction, type ActionRequest } from '../domain/actions';
import { initialState, type SharedState } from '../domain/state';
import { createHttpStore } from './http-store';
import { createMemoryStore } from './memory-store';
import type { StateStore, StoreEvent } from './store';

const NOW = 1_700_000_000_000;

/** Faux serveur : mêmes règles que le vrai (`applyAction`), requêtes lues comme le ferait PHP. */
function fakeServerFetch(): typeof fetch {
  let state = initialState();
  const reply = (payload: unknown, status = 200): Response => Response.json(payload, { status });
  return ((url: string, init?: RequestInit) => {
    if (init?.method !== 'POST') return Promise.resolve(reply(state));
    const body = Object.fromEntries(new URLSearchParams(String(init.body)));
    const result = applyAction(state, { method: 'POST', path: url.slice(1), body }, NOW);
    if (result.ok) state = result.state;
    return Promise.resolve(reply(result, result.ok ? 200 : 400));
  }) as typeof fetch;
}

const stores: [string, () => StateStore][] = [
  ['mémoire', () => createMemoryStore({ now: () => NOW })],
  ['HTTP', () => createHttpStore({ fetch: fakeServerFetch(), ticker: () => () => undefined })],
];

/** S'abonne, attend la lecture initiale éventuelle, puis repart d'une liste d'événements vide. */
async function listen(store: StateStore): Promise<{ events: StoreEvent[]; stop: () => void }> {
  const events: StoreEvent[] = [];
  const stop = store.subscribe((event) => events.push(event));
  await store.refresh();
  events.length = 0;
  return { events, stop };
}

const taskDone = (id: string): ActionRequest => ({ method: 'POST', path: `/taches/${id}/fait`, body: {} });
const sequence: ActionRequest[] = [
  taskDone('citerne'),
  { method: 'POST', path: '/taches/sol/valeur', body: { valeur: '41' } },
  { method: 'POST', path: '/sortie/depart', body: { duree: '2h', mode: 'pied' } },
  { method: 'POST', path: '/qg/message', body: { texte: 'Tout va bien' } },
  { method: 'POST', path: '/sos', body: {} },
];

describe.each(stores)('contrat du store (%s)', (_name, create) => {
  it("commence par l'état initial", () => {
    expect(create().getState()).toEqual(initialState());
  });

  it('applique une action valide, la renvoie et prévient les abonnés', async () => {
    const store = create();
    const { events } = await listen(store);

    const result = await store.send(taskDone('citerne'));

    expect(result.ok).toBe(true);
    expect(store.getState().tasksDone.citerne).toBe(true);
    expect(store.getState().lastSignOfLife).toBe(NOW);
    expect(events).toEqual([{ kind: 'state', state: store.getState() }]);
  });

  it.each([
    ['chemin inconnu', { method: 'POST', path: '/nimporte/quoi', body: {} }],
    ['paramètre hors liste blanche', taskDone('inconnue')],
    ['valeur hors bornes', { method: 'POST', path: '/vigilance/reflexes', body: { score: '101' } }],
  ])('refuse une action invalide (%s) sans changer l’état ni prévenir', async (_case, request) => {
    const store = create();
    const { events } = await listen(store);
    const before = store.getState();

    const result = await store.send(request);

    expect(result.ok).toBe(false);
    expect(store.getState()).toEqual(before);
    expect(events).toEqual([]);
  });

  it('relire l’état prévient les abonnés avec l’état courant', async () => {
    const store = create();
    await store.send(taskDone('toile'));
    const { events } = await listen(store);

    await store.refresh();

    expect(events).toEqual([{ kind: 'state', state: store.getState() }]);
  });

  it('ne prévient plus un abonné qui s’est désabonné', async () => {
    const store = create();
    const { events, stop } = await listen(store);
    stop();

    await store.send(taskDone('panneaux'));

    expect(events).toEqual([]);
  });
});

describe('parité des stores', () => {
  it('donne le même état après la même suite d’actions', async () => {
    const [memory, http] = await Promise.all(
      stores.map(async ([, create]) => {
        const store = create();
        for (const request of sequence) await store.send(request);
        await store.refresh();
        return store.getState();
      }),
    );

    expect(http).toEqual(memory);
    expect(memory satisfies SharedState).toMatchObject({ sos: { active: true, at: NOW }, hqMessage: 'Tout va bien' });
  });
});
