// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { initialState } from './domain/state';

const appRoot = (): HTMLElement => {
  const root = document.createElement('div');
  root.id = 'app';
  document.body.append(root);
  return root;
};

describe('main', () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it('monte la coque dans #app au chargement de la page', async () => {
    const root = appRoot();

    await import('./main');

    expect(root.querySelector('nav a[href="#verdict"]')).not.toBeNull();
    // L'accueil est le premier onglet de la barre : le verdict (D-035).
    expect(root.querySelector('main h1')?.textContent).toBe('Verdict');
    expect(root.querySelector('nav a')?.getAttribute('aria-current')).toBe('page');
  });

  it('ne fait rien sans élément #app', async () => {
    await import('./main');

    expect(document.body.childElementCount).toBe(0);
  });

  it('garde l’état en mémoire en développement', async () => {
    const { createStore } = await import('./main');
    const store = createStore(true);

    const result = await store.send({ method: 'POST', path: '/sos', body: {} });

    expect(result.ok).toBe(true);
    expect(store.getState().sos.active).toBe(true);
  });

  it('lit l’état partagé sur le serveur en ligne', async () => {
    const fetchSpy = vi
      .spyOn(window, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify(initialState()), { status: 200 }));
    const { start } = await import('./main');

    const shell = start(appRoot(), false);

    expect(fetchSpy).toHaveBeenCalledWith('api/etat/', expect.anything());
    shell.destroy();
  });

  it('monte la même coque à toutes les tailles, sans décor 3D, avec SOS, mascotte et alerte', async () => {
    const { start } = await import('./main');

    const shell = start(appRoot(), true);

    expect(document.querySelector('.device')).not.toBeNull();
    expect(document.querySelector('.cockpit, canvas')).toBeNull();
    expect(shell.slots.sos.childElementCount).toBeGreaterThan(0);
    expect(shell.slots.mascot.childElementCount).toBeGreaterThan(0);
    shell.destroy();
    expect(document.querySelector('.device')).toBeNull();
  });
});
