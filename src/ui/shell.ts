/// <reference types="vite/client" />
/**
 * La coque compacte (petit écran, D-030) : barre d'état, un écran à la fois, onglets en bas.
 * L'écran affiché suit l'ancre de l'adresse (`#mission`) ; les écrans sont découverts dans
 * `./screens/` (D-014, point 4). Les briques exportées ici servent aussi au poste de pilotage.
 */
import { intervalTicker, type Ticker } from '../store/http-store';
import { localHour } from '../domain/tasks';
import { chooseMode, MODE_LABELS } from './mode';
import { h, isUiScreen, type ScreenContext, type UiScreen } from './screen';
import { NOT_FOUND_TITLE, renderNotFound } from './screens/introuvable';

/**
 * Emplacements remplis hors de la coque : bouton SOS, mascotte, alerte plein écran, et le décor
 * derrière les panneaux (affiché seulement par le poste de pilotage).
 */
export const SLOT_NAMES = ['sos', 'mascot', 'alert', 'scenery'] as const;
export type SlotName = (typeof SLOT_NAMES)[number];

/** Rafraîchissement de l'horloge et du mode. */
export const CLOCK_TICK_MS = 30_000;
export const APP_TITLE = 'Namib 121';
export { NOT_FOUND_TITLE };

export interface ShellOptions {
  /** Élément vidé puis rempli par la coque. */
  readonly root: HTMLElement;
  readonly context: ScreenContext;
  /** Par défaut, les écrans de `./screens/` ; affichés par ordre puis identifiant. */
  readonly screens?: readonly UiScreen[];
  readonly ticker?: Ticker;
}

export interface Shell {
  /** `compact` : un écran à la fois ; `cockpit` : poste de pilotage à panneaux. */
  readonly layout: 'compact' | 'cockpit';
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
  return { sos: slot('sos'), mascot: slot('mascot'), alert: slot('alert'), scenery: slot('scenery') };
}

/** Liens de navigation, un par écran ; `markCurrent` marque celui de l'écran affiché. */
export function createNavLinks(screens: readonly UiScreen[]): {
  readonly items: HTMLLIElement[];
  markCurrent(id: string | undefined): void;
} {
  const links = new Map(screens.map((screen) => [screen.id, h('a', { href: `#${screen.id}` }, screen.label)]));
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
    element: h('header', { class: 'status-bar' }, h('p', { class: 'status-bar__brand' }, APP_TITLE), clock, modeLabel),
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

/** La zone où passent les écrans un par un : coque compacte, ou panneau central du poste de pilotage. */
export function createScreenView(context: ScreenContext, className: string): ScreenView {
  const title = h('h1', { class: 'screen__title', id: 'screen-title', tabindex: '-1' });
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

export function mountShell({ root, context, screens: unsorted = discoverScreens(), ticker = intervalTicker }: ShellOptions): Shell {
  const screens = sortScreens(unsorted);
  const statusBar = mountStatusBar(context, ticker);
  const view = createScreenView(context, 'screen');
  const nav = createNavLinks(screens);
  const slots = createSlots();

  root.replaceChildren(
    h(
      'div',
      { class: 'device' },
      slots.scenery,
      statusBar.element,
      view.main,
      slots.sos,
      h('nav', { class: 'tabs', 'aria-label': 'Écrans' }, h('ul', {}, ...nav.items)),
      slots.mascot,
      slots.alert,
    ),
  );

  const render = (): void => {
    const id = currentHashId() || screens[0]?.id;
    const screen = screens.find((candidate) => candidate.id === id);
    nav.markCurrent(screen?.id);
    view.show(screen, screens[0]);
  };

  const onHashChange = (): void => {
    render();
    view.title.focus();
  };

  render();
  window.addEventListener('hashchange', onHashChange);

  return {
    layout: 'compact',
    slots,
    destroy() {
      view.destroy();
      statusBar.destroy();
      window.removeEventListener('hashchange', onHashChange);
      root.replaceChildren();
    },
  };
}
