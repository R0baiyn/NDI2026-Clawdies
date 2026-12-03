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

    expect(root.querySelector('nav a[href="#mission"]')).not.toBeNull();
    // L'accueil est le premier écran de la navigation (aujourd'hui Tâche, S010).
    expect(root.querySelector('main h1')?.textContent).toBe(root.querySelector('nav a')?.textContent);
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
});
