/// <reference types="vite/client" />
/**
 * La coque : barre d'état, écran courant, onglets et emplacements réservés.
 * L'écran affiché suit l'ancre de l'adresse (`#mission`) ; les écrans sont
 * découverts dans `./screens/` (D-014, point 4).
 */
import { intervalTicker, type Ticker } from '../store/http-store';
import { chooseMode, MODE_LABELS } from './mode';
import { h, isUiScreen, type ScreenContext, type UiScreen } from './screen';

/** Emplacements remplis par les plans suivants : bouton SOS, mascotte, alerte plein écran. */
export const SLOT_NAMES = ['sos', 'mascot', 'alert'] as const;
export type SlotName = (typeof SLOT_NAMES)[number];

/** Rafraîchissement de l'horloge et du mode. */
export const CLOCK_TICK_MS = 30_000;
export const APP_TITLE = 'Namib 121';
export const NOT_FOUND_TITLE = 'Écran introuvable';

export interface ShellOptions {
  /** Élément vidé puis rempli par la coque. */
  readonly root: HTMLElement;
  readonly context: ScreenContext;
  /** Par défaut, les écrans de `./screens/` ; affichés par ordre puis identifiant. */
  readonly screens?: readonly UiScreen[];
  readonly ticker?: Ticker;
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

const pad = (value: number): string => String(value).padStart(2, '0');

function formatClock(time: number): string {
  const date = new Date(time);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function mountShell({
  root,
  context,
  screens: unsorted = discoverScreens(),
  ticker = intervalTicker,
}: ShellOptions): Shell {
  const screens = [...unsorted].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const clock = h('p', { class: 'status-bar__clock' });
  const modeLabel = h('p', { class: 'status-bar__mode', 'data-testid': 'mode' });
  const title = h('h1', { class: 'screen__title', id: 'screen-title', tabindex: '-1' });
  const body = h('div', { class: 'screen__body' });
  const links = new Map<string, HTMLAnchorElement>();
  const tabs = screens.map((screen) => {
    const link = h('a', { href: `#${screen.id}` }, screen.label);
    links.set(screen.id, link);
    return h('li', {}, link);
  });
  const slot = (name: SlotName): HTMLElement => h('div', { class: `slot slot--${name}`, 'data-slot': name });
  const slots: Record<SlotName, HTMLElement> = { sos: slot('sos'), mascot: slot('mascot'), alert: slot('alert') };

  root.replaceChildren(
    h(
      'div',
      { class: 'device' },
      h('header', { class: 'status-bar' }, h('p', { class: 'status-bar__brand' }, APP_TITLE), clock, modeLabel),
      h('main', { class: 'screen', 'aria-labelledby': 'screen-title' }, title, body),
      slots.sos,
      h('nav', { class: 'tabs', 'aria-label': 'Écrans' }, h('ul', {}, ...tabs)),
      slots.mascot,
      slots.alert,
    ),
  );

  let unmountScreen = (): void => undefined;

  const showNotFound = (): void => {
    title.textContent = NOT_FOUND_TITLE;
    body.append(h('p', {}, 'Cet écran n’existe pas.'));
    const [home] = screens;
    if (home) body.append(h('p', {}, h('a', { href: `#${home.id}` }, `Revenir à l’écran « ${home.label} »`)));
  };

  const render = (): void => {
    unmountScreen();
    unmountScreen = () => undefined;
    body.replaceChildren();
    const id = location.hash.slice(1) || screens[0]?.id;
    const screen = screens.find((candidate) => candidate.id === id);
    for (const [linkId, link] of links) {
      if (linkId === screen?.id) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    if (screen) {
      title.textContent = screen.label;
      unmountScreen = screen.mount(body, context);
    } else {
      showNotFound();
    }
    document.title = `${title.textContent} · ${APP_TITLE}`;
  };

  const updateClockAndMode = (): void => {
    const now = context.now();
    const mode = chooseMode(new Date(now).getHours(), context.store.getState().vigilance);
    document.documentElement.dataset.mode = mode;
    modeLabel.textContent = MODE_LABELS[mode];
    clock.textContent = formatClock(now);
  };

  const onHashChange = (): void => {
    render();
    title.focus();
  };

  updateClockAndMode();
  render();
  window.addEventListener('hashchange', onHashChange);
  const unsubscribe = context.store.subscribe((event) => {
    if (event.kind === 'state') updateClockAndMode();
  });
  const stopTicker = ticker(updateClockAndMode, CLOCK_TICK_MS);

  return {
    slots,
    destroy() {
      unmountScreen();
      unsubscribe();
      stopTicker();
      window.removeEventListener('hashchange', onHashChange);
      root.replaceChildren();
    },
  };
}
