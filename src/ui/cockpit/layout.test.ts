// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MISSION } from '../../domain/mission';
import { createMemoryStore } from '../../store/memory-store';
import { h, type ScreenContext, type UiScreen } from '../screen';
import { discoverScreens, NOT_FOUND_TITLE, SLOT_NAMES } from '../shell';
import { type Layout, type MediaQueryLike, mountCockpit, mountLayout, PANELS, panelTitleId } from './layout';

/** 9 h au Namib (UTC+2) : aucune alerte plein écran. */
const MORNING = Date.UTC(2026, 11, 3, 7, 5);
const PERMANENT_IDS = ['verdict', ...PANELS.map((panel) => panel.id)];

function fakeScreen(id: string, order: number) {
  const cleanup = vi.fn();
  const screen: UiScreen = {
    id,
    label: `Écran ${id}`,
    order,
    mount: (root) => {
      root.append(h('p', { 'data-testid': `body-${id}` }, id));
      return cleanup;
    },
  };
  return { screen, cleanup };
}

/** Les cinq instruments permanents et deux écrans du panneau central. */
const fakes = () => Object.fromEntries(['tache', 'verdict', 'porte', 'carte', 'mission', 'qg', 'apropos'].map((id, order) => [id, fakeScreen(id, order)]));

async function go(hash: string): Promise<void> {
  if (location.hash === hash || (hash === '' && location.hash === '')) return;
  const changed = new Promise((resolve) => window.addEventListener('hashchange', resolve, { once: true }));
  location.hash = hash;
  await changed;
}

/** Une fenêtre simulée : `resize(true)` la fait passer au-dessus du seuil. */
function fakeMedia(matches: boolean) {
  const listeners = new Set<() => void>();
  const media = {
    matches,
    addEventListener: (_type: 'change', listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: 'change', listener: () => void) => listeners.delete(listener),
  } satisfies MediaQueryLike;
  return {
    media,
    listeners,
    resize(wide: boolean) {
      media.matches = wide;
      for (const listener of listeners) listener();
    },
  };
}

const query = (selector: string): HTMLElement | null => document.querySelector<HTMLElement>(selector);
const centerTitle = (): string | null | undefined => query('main h1')?.textContent;
const context = (): ScreenContext => ({ store: createMemoryStore({ now: () => MORNING }), mission: MISSION, rng: () => 0.5, now: () => MORNING });
const noTicker = () => () => undefined;

describe('mountCockpit', () => {
  let screens: ReturnType<typeof fakes>;
  let destroy: () => void;

  const mount = (list: readonly UiScreen[] = Object.values(screens).map((fake) => fake.screen)): void => {
    destroy = mountCockpit({ root: document.body, context: context(), screens: list, ticker: noTicker }).destroy;
  };

  beforeEach(async () => {
    await go('');
    screens = fakes();
  });

  afterEach(() => destroy());

  it('monte les cinq instruments permanents ensemble, chacun dans sa zone', () => {
    mount();

    for (const id of PERMANENT_IDS) expect(query(`[data-testid="body-${id}"]`), id).not.toBeNull();
    expect(centerTitle()).toBe('Écran verdict');
    expect(query('main [data-testid="body-verdict"]')).not.toBeNull();
    expect(query('.cockpit__wing--left [data-panel="tache"]')).not.toBeNull();
    expect(query('.cockpit__wing--right [data-panel="porte"]')).not.toBeNull();
    expect(query('.cockpit__wing--right [data-panel="qg"]')).not.toBeNull();
    expect(query('.cockpit__console [data-panel="carte"]')).not.toBeNull();
    expect(query('[data-testid="body-mission"]')).toBeNull();
  });

  it('nomme chaque panneau par un titre unique, un seul h1, sans identifiant en double', () => {
    mount();

    const panels = [...document.querySelectorAll('[data-panel]')];
    const titles = panels.map((panel) => document.getElementById(panel.getAttribute('aria-labelledby') ?? '')?.textContent);
    expect(titles).toEqual(['Écran tache', 'Écran verdict', 'Écran porte', 'Écran qg', 'Écran carte']);
    expect(new Set(titles).size).toBe(titles.length);
    expect(document.querySelectorAll('h1')).toHaveLength(1);
    const ids = [...document.querySelectorAll('[id]')].map((element) => element.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('la barre de commandes mène au verdict puis aux autres écrans, sans les instruments permanents', () => {
    mount();

    const nav = query('nav');
    expect(nav?.getAttribute('aria-label')).toBe('Commandes');
    expect([...(nav?.querySelectorAll('a') ?? [])].map((link) => link.getAttribute('href'))).toEqual(['#verdict', '#mission', '#apropos']);
    expect(query('nav a[aria-current="page"]')?.getAttribute('href')).toBe('#verdict');
  });

  it('l’ancre ouvre l’écran au centre, nettoie le verdict, puis y revient', async () => {
    mount();

    await go('#mission');
    expect(centerTitle()).toBe('Écran mission');
    expect(query('main [data-testid="body-mission"]')).not.toBeNull();
    expect(screens.verdict?.cleanup).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(query('main h1'));
    expect(document.title).toBe('Écran mission · Namib 121');
    expect(query('[data-testid="body-porte"]')).not.toBeNull();

    await go('#verdict');
    expect(centerTitle()).toBe('Écran verdict');
    expect(screens.mission?.cleanup).toHaveBeenCalledTimes(1);
  });

  it('l’ancre d’un instrument permanent ramène le verdict au centre et vise son panneau', async () => {
    mount();
    await go('#apropos');

    await go('#porte');

    expect(centerTitle()).toBe('Écran verdict');
    expect(document.activeElement?.id).toBe(panelTitleId('porte'));
    expect(screens.porte?.cleanup).not.toHaveBeenCalled();
    expect(document.querySelectorAll('[data-testid="body-porte"]')).toHaveLength(1);
  });

  it('ne remonte pas le verdict quand on vise un panneau depuis l’accueil', async () => {
    mount();

    await go('#qg');

    expect(screens.verdict?.cleanup).not.toHaveBeenCalled();
    expect(document.activeElement?.id).toBe(panelTitleId('qg'));
  });

  it('affiche le repli « introuvable » au centre, avec un lien vers le verdict', async () => {
    mount();

    await go('#nulle-part');

    expect(centerTitle()).toBe(NOT_FOUND_TITLE);
    expect(query('main a')?.getAttribute('href')).toBe('#verdict');
    expect(query('nav a[aria-current]')).toBeNull();
  });

  it('se passe des instruments absents et prend le premier écran comme accueil', () => {
    mount([screens.mission?.screen, screens.porte?.screen].filter((screen): screen is UiScreen => screen !== undefined));

    expect(centerTitle()).toBe('Écran mission');
    expect(document.querySelectorAll('[data-panel]')).toHaveLength(2);
  });

  it('reste utilisable sans aucun écran', () => {
    mount([]);

    expect(centerTitle()).toBe(NOT_FOUND_TITLE);
    expect(query('nav a')).toBeNull();
  });

  it('pose les emplacements vides, le décor derrière les panneaux et caché aux lecteurs d’écran', () => {
    mount();

    for (const name of SLOT_NAMES) expect(query(`.cockpit [data-slot="${name}"]`)?.childElementCount, name).toBe(0);
    expect(query('.cockpit')?.firstElementChild).toBe(query('[data-slot="scenery"]'));
    expect(query('[data-slot="scenery"]')?.getAttribute('aria-hidden')).toBe('true');
    expect(query('.cockpit__console [data-slot="sos"]')).not.toBeNull();
    expect(query('.cockpit__console [data-slot="mascot"]')).not.toBeNull();
  });

  it('se démonte proprement : chaque instrument nettoyé une fois, ancre ignorée', async () => {
    mount();
    destroy();

    for (const id of PERMANENT_IDS) expect(screens[id]?.cleanup, id).toHaveBeenCalledTimes(1);
    expect(document.body.childElementCount).toBe(0);
    await go('#mission');
    expect(query('[data-testid="body-mission"]')).toBeNull();
    destroy = () => undefined;
  });
});

describe('mountLayout', () => {
  let layout: Layout;
  let screens: ReturnType<typeof fakes>;
  const decorations = vi.fn();
  const undecorate = vi.fn();

  const mount = (media: MediaQueryLike): void => {
    layout = mountLayout({
      root: document.body,
      context: context(),
      screens: Object.values(screens).map((fake) => fake.screen),
      ticker: noTicker,
      media,
      decorate: (shell) => {
        decorations(shell.layout, shell.slots.sos.isConnected);
        return undecorate;
      },
    });
  };

  beforeEach(async () => {
    await go('');
    screens = fakes();
    vi.clearAllMocks();
  });

  afterEach(() => layout.destroy());

  it('fenêtre étroite : la coque compacte, un écran à la fois avec ses onglets', () => {
    mount(fakeMedia(false).media);

    expect(layout.shell.layout).toBe('compact');
    expect(query('.device')).not.toBeNull();
    expect(query('nav')?.getAttribute('aria-label')).toBe('Écrans');
    expect(document.querySelectorAll('[data-testid^="body-"]')).toHaveLength(1);
    expect(decorations).toHaveBeenCalledWith('compact', true);
  });

  it('fenêtre large : le poste de pilotage, emplacements remplis', () => {
    mount(fakeMedia(true).media);

    expect(layout.shell.layout).toBe('cockpit');
    expect(query('.cockpit')).not.toBeNull();
    expect(decorations).toHaveBeenCalledWith('cockpit', true);
  });

  it('se remonte quand la fenêtre passe le seuil : tout l’ancien est nettoyé', () => {
    const window = fakeMedia(false);
    mount(window.media);

    window.resize(true);

    expect(screens.tache?.cleanup).toHaveBeenCalledTimes(1);
    expect(undecorate).toHaveBeenCalledTimes(1);
    expect(layout.shell.layout).toBe('cockpit');
    expect(query('.device')).toBeNull();

    window.resize(false);

    for (const id of PERMANENT_IDS) expect(screens[id]?.cleanup, id).toHaveBeenCalled();
    expect(undecorate).toHaveBeenCalledTimes(2);
    expect(layout.shell.layout).toBe('compact');
    expect(decorations).toHaveBeenCalledTimes(3);
  });

  it('au démontage, cesse d’écouter la fenêtre', () => {
    const window = fakeMedia(true);
    mount(window.media);

    layout.destroy();

    expect(window.listeners.size).toBe(0);
    expect(undecorate).toHaveBeenCalledTimes(1);
    expect(document.body.childElementCount).toBe(0);
    layout = { shell: layout.shell, destroy: () => undefined };
  });

  it('sans décoration, les emplacements restent vides', () => {
    layout = mountLayout({ root: document.body, context: context(), screens: [], ticker: noTicker, media: fakeMedia(true).media });

    expect(query('[data-slot="sos"]')?.childElementCount).toBe(0);
  });
});

describe('poste de pilotage avec les vrais écrans', () => {
  it('monte tous les instruments sans identifiant en double ni panneau sans titre', () => {
    vi.stubGlobal('matchMedia', (media: string) => ({
      matches: media.includes('reduce'),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    const cockpit = mountCockpit({ root: document.body, context: context(), screens: discoverScreens(), ticker: noTicker });
    try {
      const panels = [...document.querySelectorAll('[data-panel]')];
      expect(panels.map((panel) => panel.getAttribute('data-panel'))).toEqual(['tache', 'center', 'porte', 'qg', 'carte']);
      for (const panel of panels) expect(document.getElementById(panel.getAttribute('aria-labelledby') ?? '')?.textContent).not.toBe('');
      expect(centerTitle()).toBe('Verdict');
      const ids = [...document.querySelectorAll('[id]')].map((element) => element.id);
      expect(ids.filter((value, index) => ids.indexOf(value) !== index)).toEqual([]);
    } finally {
      cockpit.destroy();
      vi.unstubAllGlobals();
    }
  });
});

describe('cockpit.css', () => {
  const css = readFileSync(join(import.meta.dirname, '..', 'styles', 'cockpit.css'), 'utf8');

  it('incline les panneaux d’au plus 12°, dans une perspective', () => {
    const angles = [...css.matchAll(/-tilt: (\d+)deg;/g)].map(([, angle]) => Number(angle));
    expect(angles.length).toBeGreaterThan(0);
    expect(css.split('deg').length - 1, 'tout angle passe par une variable --*-tilt').toBe(angles.length);
    expect(Math.max(...angles)).toBeLessThanOrEqual(12);
    expect(css).toMatch(/\.cockpit \{[^}]*perspective:/);
  });

  it('peint un décor de repli derrière les panneaux, sans couleur en dur', () => {
    expect(css).toMatch(/\.cockpit \.slot--scenery \{[^}]*z-index: -1[^}]*linear-gradient/);
    expect(css).not.toMatch(/#[0-9a-f]{3,6}\b/i);
  });
});
