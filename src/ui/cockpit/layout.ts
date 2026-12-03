/**
 * Le poste de pilotage (grand écran, D-030) : les instruments permanents montés ensemble, chacun
 * dans son panneau titré, devant le décor ; les autres écrans passent dans le panneau central.
 * `mountLayout` choisit la coque d'après la taille de la fenêtre et la remonte quand elle change.
 */
import { intervalTicker } from '../../store/http-store';
import { h, type UiScreen } from '../screen';
import {
  createNavLinks,
  createScreenView,
  createSlots,
  currentHashId,
  discoverScreens,
  mountShell,
  mountStatusBar,
  type Shell,
  type ShellOptions,
  sortScreens,
} from '../shell';

/** Seuil de bascule : en deçà, la coque compacte (un écran à la fois). */
export const COCKPIT_MEDIA = '(min-width: 64rem) and (min-height: 40rem)';

/** Instrument affiché au centre quand l'ancre est vide ; on y revient toujours. */
export const HOME_SCREEN_ID = 'verdict';

export type PanelZone = 'left' | 'right' | 'console';

/**
 * Instruments permanents hors du centre, dans l'ordre de lecture (et de tabulation) : colonne de
 * gauche, console sous le verdict, colonne de droite (la porte, la plus haute, a toute la hauteur).
 */
export const PANELS: readonly { readonly id: string; readonly zone: PanelZone }[] = [
  { id: 'tache', zone: 'left' },
  { id: 'qg', zone: 'left' },
  { id: 'carte', zone: 'console' },
  { id: 'porte', zone: 'right' },
];

export const panelTitleId = (id: string): string => `panel-${id}-title`;

interface MountedPanel {
  readonly element: HTMLElement;
  readonly title: HTMLElement;
  readonly unmount: () => void;
}

function mountPanel(screen: UiScreen, zone: PanelZone, context: ShellOptions['context']): MountedPanel {
  const title = h('h2', { class: 'panel__title', id: panelTitleId(screen.id), tabindex: '-1' }, screen.label);
  const body = h('div', { class: 'panel__body' });
  const element = h(
    'section',
    { class: `panel panel--${zone}`, 'data-panel': screen.id, 'aria-labelledby': panelTitleId(screen.id) },
    title,
    body,
  );
  return { element, title, unmount: screen.mount(body, context) };
}

export function mountCockpit({ root, context, screens: unsorted = discoverScreens(), ticker = intervalTicker }: ShellOptions): Shell {
  const screens = sortScreens(unsorted);
  const panels = new Map<string, MountedPanel>();
  for (const { id, zone } of PANELS) {
    const screen = screens.find((candidate) => candidate.id === id);
    if (screen) panels.set(id, mountPanel(screen, zone, context));
  }
  const centerScreens = screens.filter((screen) => !panels.has(screen.id));
  const home = centerScreens.find((screen) => screen.id === HOME_SCREEN_ID) ?? centerScreens[0];
  const commands = home ? [home, ...centerScreens.filter((screen) => screen !== home)] : [];

  const statusBar = mountStatusBar(context, ticker);
  const view = createScreenView(context, 'panel panel--center');
  view.main.dataset.panel = 'center';
  const nav = createNavLinks(commands);
  const slots = createSlots();
  slots.scenery.setAttribute('aria-hidden', 'true');
  const zone = (name: PanelZone): HTMLElement[] =>
    PANELS.filter((panel) => panel.zone === name).flatMap(({ id }) => panels.get(id)?.element ?? []);

  root.replaceChildren(
    h(
      'div',
      { class: 'cockpit', 'data-layout': 'cockpit' },
      slots.scenery,
      h(
        'div',
        { class: 'cockpit__bar' },
        statusBar.element,
        h('nav', { class: 'cockpit__commands', 'aria-label': 'Commandes' }, h('ul', {}, ...nav.items)),
        slots.sos,
      ),
      h('div', { class: 'cockpit__wing cockpit__wing--left' }, ...zone('left')),
      view.main,
      h('div', { class: 'cockpit__console' }, ...zone('console')),
      h('div', { class: 'cockpit__wing cockpit__wing--right' }, ...zone('right'), slots.mascot),
      slots.alert,
    ),
  );

  /** Montre l'écran demandé au centre ; une ancre d'instrument permanent garde l'accueil et vise son panneau. */
  const render = (): HTMLElement => {
    const id = currentHashId();
    const panel = panels.get(id);
    const screen = panel || !id ? home : centerScreens.find((candidate) => candidate.id === id);
    nav.markCurrent(screen?.id);
    view.show(screen, home);
    return panel?.title ?? view.title;
  };

  const onHashChange = (): void => render().focus();

  render();
  window.addEventListener('hashchange', onHashChange);

  return {
    layout: 'cockpit',
    slots,
    destroy() {
      for (const panel of panels.values()) panel.unmount();
      view.destroy();
      statusBar.destroy();
      window.removeEventListener('hashchange', onHashChange);
      root.replaceChildren();
    },
  };
}

/** Le sous-ensemble de `MediaQueryList` dont la coque a besoin (injecté pour les tests). */
export interface MediaQueryLike {
  readonly matches: boolean;
  addEventListener(type: 'change', listener: () => void): void;
  removeEventListener(type: 'change', listener: () => void): void;
}

export interface LayoutOptions extends ShellOptions {
  /** Vrai : poste de pilotage ; faux : coque compacte. En ligne, `matchMedia(COCKPIT_MEDIA)`. */
  readonly media: MediaQueryLike;
  /** Remplit les emplacements de chaque coque montée ; renvoie leur nettoyage. */
  readonly decorate?: (shell: Shell) => () => void;
}

export interface Layout {
  /** La coque montée en ce moment (elle change quand la fenêtre passe le seuil). */
  readonly shell: Shell;
  destroy(): void;
}

export function mountLayout({ media, decorate = () => () => undefined, ...options }: LayoutOptions): Layout {
  let shell: Shell;
  let undecorate: () => void;
  const mount = (): void => {
    shell = (media.matches ? mountCockpit : mountShell)(options);
    undecorate = decorate(shell);
  };
  const unmount = (): void => {
    undecorate();
    shell.destroy();
  };
  const onChange = (): void => {
    unmount();
    mount();
  };

  mount();
  media.addEventListener('change', onChange);
  return {
    get shell() {
      return shell;
    },
    destroy() {
      media.removeEventListener('change', onChange);
      unmount();
    },
  };
}
