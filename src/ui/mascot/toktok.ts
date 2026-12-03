/**
 * Toktok dans l'emplacement `mascot` de la coque : le ténébrion du Namib dessiné en SVG,
 * sa bulle (texte et aide concrète), ses réglages. Il tapote le sol avant de parler,
 * annonce ses phrases sans voler le focus et s'efface sous une alerte.
 */
import type { Help, Intervention, MascotSettings } from '../../domain/mascot';
import type { Ticker } from '../../store/http-store';
import { h, type ScreenContext } from '../screen';
import '../styles/mascotte.css';
import { browserStorage, loadSettings, saveSettings, settingsPanel } from './settings';
import { watch } from './watch';

const SVG_NS = 'http://www.w3.org/2000/svg';

export interface ToktokOptions {
  readonly storage?: Storage | null;
  readonly ticker?: Ticker;
  /** Vrai si l'utilisateur demande moins d'animations. */
  readonly reducedMotion?: () => boolean;
}

const prefersReducedMotion = (): boolean => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** Classe posée le temps du tapotement : jamais sous `prefers-reduced-motion`. */
export const TAPPING_CLASS = 'toktok--tapping';

function svg(tag: string, attributes: Readonly<Record<string, string>>, ...children: SVGElement[]): SVGElement {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children);
  return element;
}

/**
 * Un ténébrion qui boit le brouillard : tête vers le sol, abdomen relevé vers le vent,
 * une goutte qui perle sur le dos. La patte avant (`toktok__leg--tap`) tapote le sable.
 */
export function drawing(): SVGElement {
  const leg = (points: string, extra = ''): SVGElement =>
    svg('polyline', { class: `toktok__leg ${extra}`.trim(), points });
  return svg(
    'svg',
    { class: 'toktok__drawing', viewBox: '0 0 64 48', 'aria-hidden': 'true', focusable: 'false' },
    svg('line', { class: 'toktok__ground', x1: '2', y1: '45', x2: '62', y2: '45' }),
    leg('40,30 46,38 50,45'),
    leg('32,32 33,39 30,45'),
    leg('24,33 20,39 14,45', 'toktok__leg--tap'),
    svg('ellipse', { class: 'toktok__shell', cx: '36', cy: '24', rx: '18', ry: '10', transform: 'rotate(-22 36 24)' }),
    svg('path', { class: 'toktok__seam', d: 'M21 31 Q37 20 52 15' }),
    svg('circle', { class: 'toktok__head', cx: '17', cy: '34', r: '5' }),
    svg('circle', { class: 'toktok__eye', cx: '15', cy: '33', r: '1.2' }),
    svg('path', { class: 'toktok__antenna', d: 'M14 31 Q8 26 6 30 M16 30 Q12 23 8 24' }),
    svg('path', { class: 'toktok__drop', d: 'M44 6 Q47 11 44 13 Q41 11 44 6 Z' }),
  );
}

/** Écran où mène une aide concrète (une explication, elle, s'affiche dans la bulle). */
export function helpScreen(help: Exclude<Help, { kind: 'explication' }>): string {
  if (help.kind === 'tache') return 'tache';
  return help.game === 'reflexes' ? 'reflexes' : 'casino';
}

const helpLabel = (help: Help): string => {
  if (help.kind === 'tache') return `Aller à : ${help.label}`;
  if (help.kind === 'vigilance') return help.label;
  return 'Pourquoi ?';
};

export function mountToktok(slot: HTMLElement, context: ScreenContext, options: ToktokOptions = {}): () => void {
  const { storage = browserStorage(), ticker, reducedMotion = prefersReducedMotion } = options;
  let settings: MascotSettings = loadSettings(storage);
  let help: Help | null = null;

  const text = h('p', { class: 'toktok__text', 'data-testid': 'toktok-text' });
  const helpButton = h('button', { type: 'button', class: 'toktok__help', 'data-testid': 'toktok-help' });
  const close = h(
    'button',
    { type: 'button', class: 'toktok__close', 'aria-label': 'Fermer la bulle', 'data-testid': 'toktok-close' },
    '×',
  );
  const bubble = h('div', { class: 'toktok__bubble', 'data-testid': 'toktok-bubble' }, text, helpButton, close);
  const live = h('p', { class: 'toktok__live', 'aria-live': 'polite', 'data-testid': 'toktok-live' });
  const panel = settingsPanel('toktok-reglages', (changed) => {
    settings = changed;
    saveSettings(storage, changed);
    root.dataset.mode = changed.mode;
    if (changed.mode === 'muette') hideBubble();
  });
  const toggle = h(
    'button',
    {
      type: 'button',
      class: 'toktok__toggle',
      'aria-expanded': 'false',
      'aria-controls': panel.element.id,
      'aria-label': 'Toktok : réglages de la mascotte',
      'data-testid': 'toktok-toggle',
    },
    drawing(),
    h('span', { class: 'toktok__name', 'aria-hidden': 'true' }, 'Toktok'),
  );
  const root = h('aside', { class: 'toktok', 'aria-label': 'Toktok, la mascotte', 'data-testid': 'toktok' });
  root.append(bubble, toggle, panel.element, live);
  root.dataset.mode = settings.mode;
  panel.show(settings);

  function hideBubble(): void {
    bubble.hidden = true;
    help = null;
    live.textContent = '';
  }

  const say = (message: string): void => {
    text.textContent = message;
    live.textContent = message;
    bubble.hidden = false;
  };

  const setPanelOpen = (open: boolean): void => {
    panel.element.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  };

  const tap = (): void => {
    if (reducedMotion()) return;
    root.classList.add(TAPPING_CLASS);
  };

  const speak = (intervention: Intervention): void => {
    help = intervention.help;
    helpButton.hidden = help === null;
    helpButton.textContent = help ? helpLabel(help) : '';
    say(intervention.text);
    tap();
  };

  helpButton.addEventListener('click', () => {
    if (help === null) return;
    if (help.kind === 'explication') {
      helpButton.hidden = true;
      say(help.text);
      return;
    }
    const target = helpScreen(help);
    hideBubble();
    location.hash = `#${target}`;
  });
  close.addEventListener('click', hideBubble);
  toggle.addEventListener('click', () => setPanelOpen(panel.element.hidden === true));
  root.addEventListener('animationend', () => root.classList.remove(TAPPING_CLASS));

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || root.hidden) return;
    if (!panel.element.hidden) {
      setPanelOpen(false);
      if (root.contains(document.activeElement)) toggle.focus();
    } else {
      hideBubble();
    }
  };
  document.addEventListener('keydown', onKeyDown);

  hideBubble();
  setPanelOpen(false);
  slot.replaceChildren(root);

  const stopWatching = watch({
    context,
    settings: () => settings,
    onSpeak: speak,
    onAlert: (active) => {
      root.hidden = active;
      if (active) {
        hideBubble();
        setPanelOpen(false);
      }
    },
    ticker,
  });

  return () => {
    stopWatching();
    document.removeEventListener('keydown', onKeyDown);
    slot.replaceChildren();
  };
}
