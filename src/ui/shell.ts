/// <reference types="vite/client" />
/**
 * La coque, la même à toutes les tailles (D-035) : barre d'état, un écran à la fois, onglets en bas.
 * L'écran affiché suit l'ancre de l'adresse (`#mission`) ; les écrans sont découverts dans
 * `./screens/` (D-014, point 4).
 */
import { intervalTicker, type Ticker } from '../store/http-store';
import { localHour } from '../domain/tasks';
import { chooseMode, MODE_LABELS } from './mode';
import { h, isUiScreen, type ScreenContext, type UiScreen } from './screen';
import { rememberReturn } from './site-break';
import { NOT_FOUND_TITLE, renderNotFound } from './screens/introuvable';
import { PLUS_ID, plusScreen } from './plus';
import { tabIcon } from './tab-icons';

/** Emplacements remplis hors de la coque : bouton SOS, mascotte, alerte plein écran. */
export const SLOT_NAMES = ['sos', 'mascot', 'alert'] as const;
export type SlotName = (typeof SLOT_NAMES)[number];

/** Rafraîchissement de l'horloge et du mode. */
export const CLOCK_TICK_MS = 30_000;
export const APP_TITLE = 'Namib 121';

/** Les écrans de la barre du bas, dans l'ordre (D-035) ; les autres passent par « Plus ». */
export const MAIN_TABS: readonly string[] = ['verdict', 'porte', 'qg', 'carte'];

/** Libellés courts de la barre, là où celui de l'écran est trop long pour un téléphone. */
export const TAB_LABELS: Readonly<Record<string, string>> = { verdict: 'Cockpit', porte: 'Sac', qg: 'QG' };
export { NOT_FOUND_TITLE };

export interface ShellOptions {
  /** Élément vidé puis rempli par la coque. */
  readonly root: HTMLElement;
  readonly context: ScreenContext;
  /** Par défaut, les écrans de `./screens/` ; affichés par ordre puis identifiant. */
  readonly screens?: readonly UiScreen[];
  readonly ticker?: Ticker;
  /** Écrans de la barre du bas ; par défaut `MAIN_TABS`. */
  readonly tabs?: readonly string[];
}

export interface Shell {
  readonly slots: Readonly<Record<SlotName, HTMLElement>>;
  destroy(): void;
}

/** Écrans valides d'un lot de modules (chacun exporte `screen`). */
export function screensFrom(modules: Readonly<Record<string, unknown>>): UiScreen[] {
  return Object.values(modules)
    .map((module) => (module as { screen?: unknown } | null)?.screen)
    .filter(isUiScreen);
}

/** Tous les écrans de `src/ui/screens/` : y ajouter un fichier suffit à créer un écran. */
export function discoverScreens(): UiScreen[] {
  return screensFrom(import.meta.glob(['./screens/*.ts', '!./screens/*.test.ts'], { eager: true }));
}

export const sortScreens = (screens: readonly UiScreen[]): UiScreen[] =>
  [...screens].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));

/** Identifiant demandé par l'ancre de l'adresse (vide : écran d'accueil). */
export const currentHashId = (): string => location.hash.slice(1);

export function createSlots(): Record<SlotName, HTMLElement> {
  const slot = (name: SlotName): HTMLElement => h('div', { class: `slot slot--${name}`, 'data-slot': name });
  return { sos: slot('sos'), mascot: slot('mascot'), alert: slot('alert') };
}

/** Liens de navigation, un par écran, avec icône et libellé court ; `markCurrent` marque celui de l'écran affiché. */
export function createNavLinks(screens: readonly UiScreen[]): {
  readonly items: HTMLLIElement[];
  markCurrent(id: string | undefined): void;
} {
  const link = (screen: UiScreen): HTMLAnchorElement => {
    const anchor = h(
      'a',
      { href: `#${screen.id}`, 'data-breakable': '', 'data-break-id': `onglet-${screen.id}` },
      h('span', { class: 'tabs__label' }, TAB_LABELS[screen.id] ?? screen.label),
    );
    const icon = tabIcon(screen.id);
    if (icon) anchor.prepend(icon);
    return anchor;
  };
  const links = new Map(screens.map((screen) => [screen.id, link(screen)]));
  return {
    items: [...links.values()].map((link) => h('li', {}, link)),
    markCurrent(id) {
      for (const [linkId, link] of links) {
        if (linkId === id) {
          link.setAttribute('aria-current', 'page');
          link.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
        } else link.removeAttribute('aria-current');
      }
    },
  };
}

const pad = (value: number): string => String(value).padStart(2, '0');

/** Heure du Namib, comme le verdict et le terminal (le décalage est en heures entières : les minutes sont celles d'UTC). */
function formatClock(time: number): string {
  return `${pad(localHour(time))}:${pad(new Date(time).getUTCMinutes())}`;
}

/** Bandeau : marque, horloge et mode ; suit l'horloge et le store, pose `data-mode` sur <html>. */
export function mountStatusBar(context: ScreenContext, ticker: Ticker): { readonly element: HTMLElement; destroy(): void } {
  const clock = h('p', { class: 'status-bar__clock' });
  const modeLabel = h('p', { class: 'status-bar__mode', 'data-testid': 'mode' });
  const day = h('p', { class: 'status-bar__day' }, `Jour ${context.mission.day} / ${context.mission.totalDays}`);
  const update = (): void => {
    const now = context.now();
    const mode = chooseMode(localHour(now), context.store.getState().vigilance);
    document.documentElement.dataset.mode = mode;
    modeLabel.textContent = MODE_LABELS[mode];
    clock.textContent = formatClock(now);
  };
  update();
  const unsubscribe = context.store.subscribe((event) => {
    if (event.kind === 'state') update();
  });
  const stopTicker = ticker(update, CLOCK_TICK_MS);
  return {
    element: h(
      'header',
      { class: 'status-bar', 'data-breakable': '', 'data-break-id': 'bandeau' },
      h('p', { class: 'status-bar__brand' }, APP_TITLE),
      clock,
      modeLabel,
      day,
    ),
    destroy() {
      unsubscribe();
      stopTicker();
    },
  };
}

export interface ScreenView {
  /** Zone principale : `<main>` nommé par son titre `h1#screen-title`. */
  readonly main: HTMLElement;
  readonly title: HTMLElement;
  /** Monte `screen` (démonte le précédent) ; sans écran, le repli « introuvable » renvoie vers `home`. */
  show(screen: UiScreen | undefined, home: UiScreen | undefined): void;
  destroy(): void;
}

/** La zone où passent les écrans un par un. */
export function createScreenView(context: ScreenContext, className: string): ScreenView {
  const title = h('h1', { class: 'screen__title', id: 'screen-title', tabindex: '-1', 'data-breakable': '', 'data-break-id': 'titre-ecran' });
  const body = h('div', { class: 'screen__body' });
  let shown: UiScreen | undefined;
  let unmount = (): void => undefined;
  return {
    main: h('main', { class: className, 'aria-labelledby': 'screen-title' }, title, body),
    title,
    show(screen, home) {
      if (screen && screen === shown) return;
      unmount();
      unmount = () => undefined;
      body.replaceChildren();
      shown = screen;
      if (screen) {
        title.textContent = screen.label;
        unmount = screen.mount(body, context);
      } else {
        title.textContent = NOT_FOUND_TITLE;
        renderNotFound(body, home);
      }
      document.title = `${title.textContent} · ${APP_TITLE}`;
    },
    destroy() {
      unmount();
    },
  };
}

/** Demande à l'écran Réflexes de lancer le casse-site. Le bouton vit dans la coque, pas dans le jeu. */
export function requestSiteBreak(): void {
  const start = (): void => {
    window.dispatchEvent(new Event('namib-casser'));
  };
  if (location.hash === '#reflexes') {
    start();
    return;
  }
  rememberReturn();
  window.addEventListener('hashchange', start, { once: true });
  location.hash = '#reflexes';
}

function breakLauncher(): HTMLElement {
  const start = h('button', { type: 'button', class: 'site-break', 'data-testid': 'site-break' }, 'Casser');
  const quit = h('button', { type: 'button', class: 'site-quit', 'data-testid': 'site-quit' }, 'Quitter');
  start.addEventListener('click', requestSiteBreak);
  quit.addEventListener('click', () => window.dispatchEvent(new Event('namib-quitter')));
  return h('div', { class: 'site-break-controls' }, start, quit);
}

export function mountShell({
  root,
  context,
  screens: unsorted = discoverScreens(),
  ticker = intervalTicker,
  tabs = MAIN_TABS,
}: ShellOptions): Shell {
  const sorted = sortScreens(unsorted);
  const bar = tabs.flatMap((id) => sorted.find((screen) => screen.id === id) ?? []);
  const others = sorted.filter((screen) => !bar.includes(screen));
  const plus = others.length > 0 ? [plusScreen(others)] : [];
  const screens = [...bar, ...others, ...plus];
  const home = bar[0] ?? sorted[0];
  const statusBar = mountStatusBar(context, ticker);
  const view = createScreenView(context, 'screen');
  const nav = createNavLinks([...bar, ...plus]);
  const slots = createSlots();

  root.replaceChildren(
    h(
      'div',
      { class: 'device' },
      statusBar.element,
      slots.sos,
      breakLauncher(),
      view.main,
      h('nav', { class: 'tabs', 'aria-label': 'Écrans' }, h('ul', {}, ...nav.items)),
      slots.mascot,
      slots.alert,
    ),
  );

  const render = (): void => {
    const id = currentHashId() || home?.id;
    const screen = screens.find((candidate) => candidate.id === id);
    const inBar = screen && (bar.includes(screen) || screen.id === PLUS_ID);
    nav.markCurrent(inBar ? screen.id : screen && PLUS_ID);
    view.show(screen, home);
  };

  const onHashChange = (): void => {
    render();
    view.title.focus();
  };

  render();
  window.addEventListener('hashchange', onHashChange);

  return {
    slots,
    destroy() {
      view.destroy();
      statusBar.destroy();
      window.removeEventListener('hashchange', onHashChange);
      root.replaceChildren();
    },
  };
}
