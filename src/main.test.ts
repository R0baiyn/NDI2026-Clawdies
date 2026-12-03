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

  describe('décor 3D', () => {
    const fakeScenery = () => {
      const stop = vi.fn();
      const mountScenery = vi.fn(() => stop);
      return { stop, mountScenery, load: () => Promise.resolve({ mountScenery } as never) };
    };

    it('monte le décor dans son emplacement et le nettoie', async () => {
      const { mountSceneryLater } = await import('./main');
      const { stop, mountScenery, load } = fakeScenery();
      const host = document.createElement('div');

      const cleanup = mountSceneryLater(host, load);
      await Promise.resolve();

      expect(mountScenery).toHaveBeenCalledWith(host, { hour: expect.any(Function) });
      const hour = (mountScenery.mock.calls[0] as unknown as [HTMLElement, { hour: () => number }])[1].hour();
      expect(hour).toBeGreaterThanOrEqual(0);
      expect(hour).toBeLessThan(24);
      cleanup();
      expect(stop).toHaveBeenCalledOnce();
    });

    it('ne monte rien si on nettoie avant la fin du chargement', async () => {
      const { mountSceneryLater } = await import('./main');
      const { mountScenery, load } = fakeScenery();

      mountSceneryLater(document.createElement('div'), load)();
      await Promise.resolve();

      expect(mountScenery).not.toHaveBeenCalled();
    });

    it('laisse le repli CSS quand le chargement échoue', async () => {
      const { mountSceneryLater } = await import('./main');

      const cleanup = mountSceneryLater(document.createElement('div'), () => Promise.reject(new Error('réseau')));
      await Promise.resolve();

      expect(() => cleanup()).not.toThrow();
    });

    it('ne charge le décor que dans le poste de pilotage', async () => {
      const { start } = await import('./main');
      const media = { matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() };
      const compact = start(appRoot(), true, media);

      expect(compact.shell.layout).toBe('compact');
      expect(document.querySelector('.scenery')).toBeNull();
      compact.destroy();
    });
  });
  describe('cockpit 3D', () => {
    const shell = { layout: 'cockpit', slots: {}, destroy: () => undefined } as never;
    const context = {} as never;
    const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
    const setup = (started: boolean) => {
      const stop = vi.fn();
      const startCockpit3d = vi.fn(() => (started ? stop : null));
      const fallbackStop = vi.fn();
      const fallback = vi.fn(() => fallbackStop);
      return { stop, startCockpit3d, fallback, fallbackStop, load: () => Promise.resolve({ startCockpit3d } as never) };
    };

    it('monte le cockpit 3D chargé à la demande, sans le décor, et le nettoie', async () => {
      const { mountCockpit3dLater } = await import('./main');
      const { stop, startCockpit3d, fallback, load } = setup(true);

      const cleanup = mountCockpit3dLater(shell, context, fallback, load);
      await settle();

      expect(startCockpit3d).toHaveBeenCalledWith(shell, context);
      expect(fallback).not.toHaveBeenCalled();
      cleanup();
      expect(stop).toHaveBeenCalledOnce();
    });

    it.each([
      ['sans WebGL', (load: () => Promise<never>) => load],
      ['si le chargement échoue', () => () => Promise.reject(new Error('réseau'))],
      [
        'si la scène plante au montage',
        () => () =>
          Promise.resolve({
            startCockpit3d: () => {
              throw new Error('WebGL');
            },
          } as never),
      ],
    ])('%s, le décor prend sa place', async (_case, loader) => {
      const { mountCockpit3dLater } = await import('./main');
      const { fallback, fallbackStop, load } = setup(false);

      const cleanup = mountCockpit3dLater(shell, context, fallback, loader(load as () => Promise<never>));
      await settle();

      expect(fallback).toHaveBeenCalledOnce();
      cleanup();
      expect(fallbackStop).toHaveBeenCalledOnce();
    });

    it('ne monte rien si on nettoie avant la fin du chargement', async () => {
      const { mountCockpit3dLater } = await import('./main');
      const { startCockpit3d, fallback, load } = setup(true);

      mountCockpit3dLater(shell, context, fallback, load)();
      await settle();

      expect(startCockpit3d).not.toHaveBeenCalled();
      expect(fallback).not.toHaveBeenCalled();
    });
  });
});
