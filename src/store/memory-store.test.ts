import { describe, expect, it } from 'vitest';
import { initialState } from '../domain/state';
import { createMemoryStore } from './memory-store';

describe('createMemoryStore', () => {
  it('part de l’état donné et le fait avancer avec l’horloge injectée', async () => {
    const initial = { ...initialState(), hqMessage: 'Bonjour' };
    const store = createMemoryStore({ now: () => 42, initial });

    await store.send({ method: 'POST', path: '/sos', body: {} });

    expect(store.getState()).toMatchObject({ hqMessage: 'Bonjour', sos: { active: true, at: 42 }, lastSignOfLife: 42 });
  });

  it('ne modifie pas l’état de départ', async () => {
    const initial = initialState();
    const store = createMemoryStore({ now: () => 1, initial });

    await store.send({ method: 'POST', path: '/sos', body: {} });

    expect(initial).toEqual(initialState());
  });
});
