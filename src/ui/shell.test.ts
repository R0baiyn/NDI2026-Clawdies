// @vitest-environment happy-dom
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MISSION } from '../domain/mission';
import { createMemoryStore } from '../store/memory-store';
import type { StateStore } from '../store/store';
import { CLOCK_TICK_MS, discoverScreens, mountShell, NOT_FOUND_TITLE, screensFrom, type Shell, SLOT_NAMES, TAB_LABELS } from './shell';
import { PLUS_LABEL } from './plus';
import { h, type ScreenContext, type UiScreen } from './screen';

/** Instants en heure du Namib (UTC+2), celle du verdict et du terminal. */
const AFTERNOON = Date.UTC(2026, 11, 3, 12, 5);
const NIGHT = Date.UTC(2026, 11, 3, 20, 30);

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

/** Change l'ancre comme le ferait un clic sur un lien, et attend la réaction de la coque. */
async function go(hash: string): Promise<void> {
  const changed = new Promise((resolve) => window.addEventListener('hashchange', resolve, { once: true }));
  location.hash = hash;
  await changed;
}

const query = (selector: string): HTMLElement | null => document.querySelector<HTMLElement>(selector);

describe('mountShell', () => {
  let clock: number;
  let tick: () => void;
  let store: StateStore;
  let shell: Shell;
  const stopTicker = vi.fn();
  const alpha = fakeScreen('alpha', 2);
  const beta = fakeScreen('beta', 1);
  const aleph = fakeScreen('aleph', 2);

  const mount = (
    screens: readonly UiScreen[] = [alpha.screen, beta.screen, aleph.screen],
    tabs: readonly string[] = ['beta', 'aleph', 'alpha'],
  ): void => {
    const context: ScreenContext = { store, mission: MISSION, rng: () => 0.5, now: () => clock };
    const ticker = (callback: () => void, periodMs: number) => {
      expect(periodMs).toBe(CLOCK_TICK_MS);
      tick = callback;
      return stopTicker;
    };
    shell = mountShell({ root: document.body, context, screens, ticker, tabs });
  };

  beforeEach(async () => {
    if (location.hash) await go('');
    clock = AFTERNOON;
    store = createMemoryStore({ now: () => clock });
    vi.clearAllMocks();
  });

  afterEach(() => {
    shell.destroy();
  });

  it('pose les repères accessibles : bannière, contenu principal nommé, navigation nommée', () => {
    mount();

    expect(query('header')?.textContent).toContain('Namib 121');
    const main = query('main');
    const title = query(`#${main?.getAttribute('aria-labelledby') ?? ''}`);
    expect(title?.tagName).toBe('H1');
    expect(title?.textContent).toBe('Écran beta');
    expect(query('nav')?.getAttribute('aria-label')).toBe('Écrans');
    expect([...document.querySelectorAll('nav a')].map((link) => link.textContent)).toEqual([
      'Écran beta',
      'Écran aleph',
      'Écran alpha',
    ]);
  });

  it('montre le jour de la mission dans le bandeau', () => {
    mount();

    expect(query('header')?.textContent).toContain(`Jour ${MISSION.day} / ${MISSION.totalDays}`);
  });

  it('garde la barre aux écrans choisis, dans leur ordre, et range les autres dans « Plus »', async () => {
    mount(undefined, ['alpha', 'beta']);

    expect([...document.querySelectorAll('nav a')].map((link) => link.textContent)).toEqual(['Écran alpha', 'Écran beta', PLUS_LABEL]);
    expect(query('[data-testid="body-alpha"]')).not.toBeNull();

    await go('#plus');
    expect(query('h1')?.textContent).toBe(PLUS_LABEL);
    expect([...document.querySelectorAll('main .plus a')].map((link) => link.getAttribute('href'))).toEqual(['#aleph']);

    await go('#aleph');
    expect(query('[data-testid="body-aleph"]')).not.toBeNull();
    expect(query('a[aria-current="page"]')?.textContent).toBe(PLUS_LABEL);
  });

  it('montre le premier écran de la barre quand l’ancre est vide, même s’il n’est pas premier par ordre', () => {
    mount(undefined, ['alpha']);

    expect(query('[data-testid="body-alpha"]')).not.toBeNull();
    expect(query('a[aria-current="page"]')?.getAttribute('href')).toBe('#alpha');
  });

  it('sans écran de la barre, montre le premier par ordre et tout passe par « Plus »', () => {
    mount(undefined, []);

    expect(query('[data-testid="body-beta"]')).not.toBeNull();
    expect([...document.querySelectorAll('nav a')].map((link) => link.textContent)).toEqual([PLUS_LABEL]);
    expect(query('a[aria-current="page"]')?.textContent).toBe(PLUS_LABEL);
  });

  it('donne aux onglets connus un libellé court et une icône décorative', () => {
    const verdict = { ...beta.screen, id: 'verdict', label: 'Verdict' };
    mount([verdict], ['verdict']);

    const tab = query('nav a');
    expect(tab?.textContent).toBe(TAB_LABELS.verdict);
    expect(tab?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('montre le premier écran par ordre quand l’ancre est vide', () => {
    mount();

    expect(query('[data-testid="body-beta"]')).not.toBeNull();
    expect(query('a[aria-current="page"]')?.getAttribute('href')).toBe('#beta');
    expect(document.title).toBe('Écran beta · Namib 121');
  });

  it('ramène l’onglet courant dans la barre quand elle défile (beaucoup d’écrans sur un téléphone)', async () => {
    const original = HTMLElement.prototype.scrollIntoView;
    const scrollIntoView = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrollIntoView;
    try {
      mount();

      await go('#alpha');

      expect(scrollIntoView.mock.contexts).toContain(query('a[aria-current="page"]'));
      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
    } finally {
      HTMLElement.prototype.scrollIntoView = original;
    }
  });

  it('change d’écran avec l’ancre, nettoie l’ancien et place le focus sur le titre', async () => {
    mount();

    await go('#alpha');

    expect(beta.cleanup).toHaveBeenCalledTimes(1);
    expect(query('[data-testid="body-beta"]')).toBeNull();
    expect(query('[data-testid="body-alpha"]')).not.toBeNull();
    expect(query('a[aria-current="page"]')?.getAttribute('href')).toBe('#alpha');
    expect(document.activeElement).toBe(query('h1'));
    expect(document.title).toBe('Écran alpha · Namib 121');
  });

  it('affiche « Écran introuvable » et un lien de retour pour une ancre inconnue', async () => {
    mount();

    await go('#<b>nulle-part</b>');

    expect(query('h1')?.textContent).toBe(NOT_FOUND_TITLE);
    expect(query('main b')).toBeNull();
    expect(query('main a')?.getAttribute('href')).toBe('#beta');
    expect(query('a[aria-current]')).toBeNull();
  });

  it('reste utilisable sans aucun écran', () => {
    mount([]);

    expect(query('h1')?.textContent).toBe(NOT_FOUND_TITLE);
    expect(query('main a')).toBeNull();
  });

  it('crée les emplacements nommés, vides', () => {
    mount();

    for (const name of SLOT_NAMES) {
      const slot = query(`[data-slot="${name}"]`);
      expect(slot).toBe(shell.slots[name]);
      expect(slot?.childElementCount).toBe(0);
    }
  });

  it('choisit le mode d’après l’heure et le suit avec l’horloge', () => {
    mount();
    expect(document.documentElement.dataset.mode).toBe('day');
    expect(query('[data-testid="mode"]')?.textContent).toBe('Jour');
    expect(query('header')?.textContent).toContain('14:05');

    clock = NIGHT;
    tick();

    expect(document.documentElement.dataset.mode).toBe('night');
    expect(query('[data-testid="mode"]')?.textContent).toBe('Nuit');
    expect(query('header')?.textContent).toContain('22:30');
  });

  it('passe en mode fatigue quand un score de vigilance tombe', async () => {
    mount();

    await store.send({ method: 'POST', path: '/vigilance/reflexes', body: { score: '20' } });

    expect(document.documentElement.dataset.mode).toBe('fatigue');
    expect(query('[data-testid="mode"]')?.textContent).toBe('Fatigue');
  });

  it('se démonte proprement : écran nettoyé, minuteur arrêté, ancre ignorée', async () => {
    mount();
    shell.destroy();

    expect(beta.cleanup).toHaveBeenCalledTimes(1);
    expect(stopTicker).toHaveBeenCalledTimes(1);
    expect(document.body.childElementCount).toBe(0);
    await go('#alpha');
    expect(query('[data-testid="body-alpha"]')).toBeNull();
  });
});

describe('découverte des écrans', () => {
  /** `introuvable.ts` est le repli de la coque, pas un onglet : il n'exporte pas `screen`. */
  const screenFiles = readdirSync(join(import.meta.dirname, 'screens')).filter(
    (file) => file.endsWith('.ts') && !file.endsWith('.test.ts') && file !== 'introuvable.ts',
  );

  it('trouve un écran par fichier de src/ui/screens/, sans les tests', () => {
    const ids = discoverScreens().map((screen) => screen.id);

    expect(ids).toHaveLength(screenFiles.length);
    expect(ids).toContain('mission');
  });

  it('ajouter un fichier d’écran suffit à le faire apparaître dans la navigation (par « Plus »)', async () => {
    const modules = {
      './screens/mission.ts': { screen: discoverScreens()[0] },
      './screens/essai.ts': { screen: fakeScreen('essai', 99).screen },
    };
    const shell = mountShell({
      root: document.body,
      context: { store: createMemoryStore({ now: () => AFTERNOON }), mission: MISSION, rng: () => 0.5, now: () => AFTERNOON },
      screens: screensFrom(modules),
      ticker: () => () => undefined,
    });

    await go('#plus');
    expect(query('main a[href="#essai"]')?.textContent).toBe('Écran essai');
    shell.destroy();
    await go('');
  });

  it('ignore les modules qui n’exportent pas d’écran valide', () => {
    const screens = screensFrom({
      a: { screen: fakeScreen('first', 1).screen },
      b: { screen: fakeScreen('second', 5).screen },
      d: { other: true },
      e: { screen: { id: 'invalide' } },
      f: null,
    });

    expect(screens.map((screen) => screen.id)).toEqual(['first', 'second']);
  });
});
