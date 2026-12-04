// @vitest-environment happy-dom
/**
 * Garde-fous d'accessibilité (S020) : chaque écran découvert, monté dans la vraie coque avec
 * ses emplacements, a un titre, des repères, des commandes nommées et un ordre de tabulation
 * sans piège ; les jetons de design tiennent leurs contrastes dans les trois modes.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { MISSION } from '../domain/mission';
import { createMemoryStore } from '../store/memory-store';
import { mountAlertOverlay } from './alert-overlay';
import { mountToktok } from './mascot/toktok';
import type { ScreenContext, UiScreen } from './screen';
import { discoverScreens, mountShell, type Shell } from './shell';
import { mountSos } from './sos';

/** 9 h au Namib (UTC+2) : ni orage, ni serpent, ni chaleur extrême, donc aucune alerte plein écran. */
const NOON = Date.UTC(2026, 11, 3, 7, 5);
const STYLES = join(import.meta.dirname, 'styles');
const FOCUSABLE = 'a[href], button, input, select, textarea, summary, [tabindex]';
const INTERACTIVE = `${FOCUSABLE}, [role="meter"], [role="slider"]`;

const noTicker = (): (() => void) => () => undefined;
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

async function go(hash: string): Promise<void> {
  if (location.hash === `#${hash}`) return;
  const changed = new Promise((resolve) => window.addEventListener('hashchange', resolve, { once: true }));
  location.hash = hash;
  await changed;
  await settle();
}

/** Nom accessible d'un élément : `aria-label`, `aria-labelledby`, `<label>` ou texte visible. */
function accessibleName(element: Element): string {
  const label = element.getAttribute('aria-label')?.trim();
  if (label) return label;
  const labelledby = element.getAttribute('aria-labelledby');
  if (labelledby) {
    const named = labelledby.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '');
    if (named.join('').trim()) return named.join(' ').trim();
  }
  const own = element.id ? document.querySelector(`label[for="${element.id}"]`) : null;
  const wrapping = element.closest('label');
  const labelText = (own ?? wrapping)?.textContent?.trim();
  if (labelText) return labelText;
  if (element instanceof HTMLInputElement || element instanceof HTMLSelectElement) return '';
  return element.textContent?.trim() ?? '';
}

/** Éléments réellement présents : un `hidden` n'est ni focalisable ni lu. */
const visible = (selector: string): Element[] => [...document.querySelectorAll(selector)].filter((element) => !element.closest('[hidden]'));

const describeElement = (element: Element): string => {
  const id = element.id ? `#${element.id}` : '';
  const classes = element.className ? `.${String(element.className)}` : '';
  return `<${[element.localName, id, classes].filter(Boolean).join(' ')}>`;
};

describe('accessibilité des écrans', () => {
  let shell: Shell;
  let screens: UiScreen[];
  const stops: (() => void)[] = [];

  beforeAll(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('reduce'),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    const store = createMemoryStore({ now: () => NOON });
    const context: ScreenContext = { store, mission: MISSION, rng: () => 0.5, now: () => NOON };
    screens = discoverScreens();
    shell = mountShell({ root: document.body, context, screens, ticker: noTicker });
    stops.push(
      mountSos(shell.slots.sos, context, noTicker),
      mountToktok(shell.slots.mascot, context, {
        storage: null,
        ticker: noTicker,
        reducedMotion: () => true,
      }),
      mountAlertOverlay(shell.slots.alert, context, noTicker),
    );
  });

  afterAll(() => {
    for (const stop of stops) stop();
    shell.destroy();
    vi.unstubAllGlobals();
  });

  it('découvre les écrans du cockpit', () => {
    expect(screens.map((screen) => screen.id)).toEqual(
      expect.arrayContaining(['mission', 'verdict', 'porte', 'tache', 'qg', 'casino', 'reflexes', 'carte']),
    );
  });

  it('pose les repères de la coque : bandeau, zone principale et navigation nommée', () => {
    expect(document.querySelectorAll('header')).toHaveLength(1);
    expect(document.querySelectorAll('main')).toHaveLength(1);
    expect(document.querySelector('main')?.getAttribute('aria-labelledby')).toBe('screen-title');
    expect(accessibleName(document.querySelector('nav') as Element)).not.toBe('');
  });

  it('la page déclare sa langue et s’adapte au téléphone', () => {
    const html = readFileSync(join(import.meta.dirname, '..', '..', 'index.html'), 'utf8');
    expect(html).toContain('<html lang="fr"');
    expect(html).toContain('name="viewport" content="width=device-width, initial-scale=1"');
  });

  it('chaque écran est atteignable : par un onglet ou par l’écran « Plus »', async () => {
    const reachable = new Set([...document.querySelectorAll('nav a')].map((link) => link.getAttribute('href')));
    await go('plus');
    for (const link of document.querySelectorAll('main .plus a')) reachable.add(link.getAttribute('href'));
    expect(screens.filter(({ id }) => !reachable.has(`#${id}`)).map(({ id }) => id)).toEqual([]);
  });

  it('les onglets sont nommés et atteignables au clavier', () => {
    const tabs = [...document.querySelectorAll('nav a')];
    expect(tabs.length).toBeGreaterThan(0);
    for (const tab of tabs) {
      expect(accessibleName(tab)).not.toBe('');
      expect(tab.getAttribute('tabindex')).toBeNull();
    }
  });

  it('chaque écran a un titre, des commandes nommées et un ordre de tabulation sans piège', async () => {
    for (const { id, label } of screens) {
      await go(id);
      const where = `écran « ${id} »`;

      const title = document.getElementById('screen-title');
      expect(title?.localName, where).toBe('h1');
      expect(title?.textContent, where).toBe(label);
      expect(document.title, where).toContain(label);
      expect(document.activeElement, where).toBe(title);

      const unnamed = visible(INTERACTIVE).filter((element) => accessibleName(element) === '');
      expect(unnamed.map(describeElement), `${where} : commandes sans nom`).toEqual([]);

      const positive = [...document.querySelectorAll('[tabindex]')].filter((element) => Number(element.getAttribute('tabindex')) > 0);
      expect(positive.map(describeElement), `${where} : tabindex positif`).toEqual([]);

      const trapped = visible(FOCUSABLE).filter(
        (element) => element.closest('[aria-hidden="true"], [inert]') && element.getAttribute('tabindex') !== '-1',
      );
      expect(trapped.map(describeElement), `${where} : focalisable mais caché`).toEqual([]);

      const ids = [...document.querySelectorAll('[id]')].map((element) => element.id);
      expect(ids.filter((value, index) => ids.indexOf(value) !== index), `${where} : identifiants en double`).toEqual([]);

      const headings = [...document.querySelectorAll('h1')];
      expect(headings, `${where} : un seul h1`).toHaveLength(1);
    }
  });

  it('les images et dessins décoratifs sont masqués aux lecteurs d’écran, les autres nommés', async () => {
    for (const { id } of screens) {
      await go(id);
      const unnamed = [...document.querySelectorAll('img, svg')].filter(
        (element) =>
          !element.closest('[aria-hidden="true"]') &&
          element.getAttribute('aria-hidden') !== 'true' &&
          element.getAttribute('role') !== 'presentation' &&
          accessibleName(element) === '' &&
          !element.querySelector('title'),
      );
      expect(unnamed.map(describeElement), `écran « ${id} »`).toEqual([]);
    }
  });
});

describe('coque sur téléphone', () => {
  const shellCss = readFileSync(join(STYLES, 'shell.css'), 'utf8');

  it('la barre d’onglets défile au lieu d’élargir et de rogner l’écran (neuf onglets ne tiennent pas en 375 px)', () => {
    expect(shellCss).toMatch(/\.tabs \{[^}]*overflow-x: auto/);
    expect(shellCss).toMatch(/\.tabs li \{[^}]*flex: 1 0 auto/);
    expect(shellCss).toMatch(/\.device \{[^}]*grid-template-columns: minmax\(0, 1fr\)/);
  });
});

describe('mouvement', () => {
  const css = readdirSync(STYLES)
    .filter((file) => file.endsWith('.css'))
    .map((file) => [file, readFileSync(join(STYLES, file), 'utf8')] as const);

  it('tokens.css coupe animations et transitions sous prefers-reduced-motion', () => {
    const tokens = css.find(([file]) => file === 'tokens.css')?.[1] ?? '';
    const block = /@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*)\}\s*$/.exec(tokens)?.[1] ?? '';
    expect(block).toContain('animation-duration: 0.01ms !important');
    expect(block).toContain('transition-duration: 0.01ms !important');
  });

});

/** Contrastes WCAG des jetons, lus dans tokens.css (aucune couleur recopiée ici). */
describe('contrastes des jetons', () => {
  const tokens = readFileSync(join(STYLES, 'tokens.css'), 'utf8').replaceAll(/\/\*[^*]*\*\//g, '');
  const blocks = [...tokens.matchAll(/:root(?:\[data-mode='(\w+)'\])?\s*\{([^}]*)\}/g)].map(
    ([, mode, body]) => [mode ?? 'day', body ?? ''] as const,
  );

  function declarations(mode: string): Map<string, string> {
    const values = new Map<string, string>();
    for (const [blockMode, body] of blocks) {
      if (blockMode !== 'day' && blockMode !== mode) continue;
      for (const declaration of body.split(';')) {
        const colon = declaration.indexOf(':');
        const name = declaration.slice(0, colon).trim();
        if (colon > 0 && name.startsWith('--')) values.set(name, declaration.slice(colon + 1).trim());
      }
    }
    return values;
  }

  function resolve(values: Map<string, string>, name: string): [number, number, number] {
    let value = values.get(name) ?? '';
    for (let depth = 0; depth < 4 && value.startsWith('var('); depth += 1) value = values.get(value.slice(4, -1)) ?? '';
    const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value)?.[1];
    if (!hex) throw new Error(`${name} : couleur illisible (${value})`);
    const full = hex.length === 3 ? [...hex].map((digit) => digit + digit).join('') : hex;
    return [0, 2, 4].map((start) => Number.parseInt(full.slice(start, start + 2), 16)) as [number, number, number];
  }

  function luminance([red, green, blue]: [number, number, number]): number {
    const linear = [red, green, blue].map((channel) => {
      const value = channel / 255;
      return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * (linear[0] ?? 0) + 0.7152 * (linear[1] ?? 0) + 0.0722 * (linear[2] ?? 0);
  }

  function contrast(mode: string, foreground: string, background: string): number {
    const values = declarations(mode);
    const [light, dark] = [luminance(resolve(values, foreground)), luminance(resolve(values, background))].sort((a, b) => b - a);
    return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
  }

  /** Texte courant : 4,5 ; éléments d'interface (focus) : 3. */
  const TEXT_PAIRS: readonly (readonly [string, string])[] = [
    ['--color-text', '--color-bg'],
    ['--color-text', '--color-surface'],
    ['--color-muted', '--color-bg'],
    ['--color-muted', '--color-surface'],
    ['--color-accent', '--color-bg'],
    ['--color-on-accent', '--color-accent'],
    ['--color-info', '--color-bg'],
    ['--color-info', '--color-surface'],
    ['--color-ok', '--color-bg'],
    ['--color-warn', '--color-bg'],
    ['--color-danger', '--color-bg'],
    ['--color-ok', '--color-surface'],
    ['--color-warn', '--color-surface'],
    ['--color-danger', '--color-surface'],
    ['--color-hero-text', '--color-hero-bg'],
    ['--color-hero-muted', '--color-hero-bg'],
    ['--color-hero-accent', '--color-hero-bg'],
  ];
  const cases = ['day', 'night', 'fatigue'].flatMap((mode) =>
    TEXT_PAIRS.map(([foreground, background]) => [mode, foreground, background] as const),
  );

  it.each(cases)('%s : %s sur %s ≥ 4,5', (mode, foreground, background) => {
    expect(contrast(mode, foreground, background)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['day', 'night', 'fatigue'])('%s : l’anneau de focus ressort (≥ 3)', (mode) => {
    expect(contrast(mode, '--color-focus', '--color-bg')).toBeGreaterThanOrEqual(3);
    expect(contrast(mode, '--color-focus', '--color-surface')).toBeGreaterThanOrEqual(3);
  });
});
