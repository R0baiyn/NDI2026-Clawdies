/**
 * Deux clins d'œil discrets au casino (défi CGI), jamais sur le chemin de l'usage, sans argent réel :
 * taper « 777 » hors d'un champ de saisie, ou toucher trois fois la marque « Namib 121 » du bandeau.
 * Le message passe par une zone `role="status"` : lu poliment, sans voler le focus.
 */
import { h } from './screen';
import './styles/egg.css';

export const TOAST_MS = 4000;
/** Trois touches « 7 » d'affilée. */
export const JACKPOT_KEYS = '777';
/** Trois touchers de la marque dans ce délai (millisecondes). */
export const BRAND_TAPS = 3;
export const BRAND_WINDOW_MS = 1500;
export const JACKPOT_TEXT = 'Triple sept ! Aucun argent réel ici : la banque, c’est le sable.';
export const BRAND_TEXT = 'Les jeux sont faits. Rien ne va plus… sauf ce cockpit.';

const TYPING = 'input, textarea, select, [contenteditable]';

export interface EggOptions {
  readonly now?: () => number;
  readonly setTimer?: (callback: () => void, delayMs: number) => () => void;
}

const browserTimer = (callback: () => void, delayMs: number): (() => void) => {
  const handle = setTimeout(callback, delayMs);
  return () => clearTimeout(handle);
};

/** Branche les deux clins d'œil sur `doc` ; renvoie le nettoyage. */
export function mountEggs(doc: Document, { now = Date.now, setTimer = browserTimer }: EggOptions = {}): () => void {
  const toast = h('p', { class: 'egg', role: 'status', 'data-testid': 'egg' });
  doc.body.append(toast);
  let cancelHide = (): void => undefined;
  let typed = '';
  let taps: number[] = [];

  const say = (text: string): void => {
    cancelHide();
    toast.textContent = text;
    cancelHide = setTimer(() => {
      toast.textContent = '';
    }, TOAST_MS);
  };

  const onKey = (event: KeyboardEvent): void => {
    const target = event.target instanceof Element ? event.target : null;
    if (event.ctrlKey || event.altKey || event.metaKey || target?.closest(TYPING)) return;
    typed = (typed + event.key).slice(-JACKPOT_KEYS.length);
    if (typed !== JACKPOT_KEYS) return;
    typed = '';
    say(JACKPOT_TEXT);
  };

  const onClick = (event: MouseEvent): void => {
    if (!(event.target instanceof Element) || !event.target.closest('.status-bar__brand')) return;
    const at = now();
    taps = [...taps.filter((time) => at - time <= BRAND_WINDOW_MS), at];
    if (taps.length < BRAND_TAPS) return;
    taps = [];
    say(BRAND_TEXT);
  };

  doc.addEventListener('keydown', onKey);
  doc.addEventListener('click', onClick);
  return () => {
    cancelHide();
    doc.removeEventListener('keydown', onKey);
    doc.removeEventListener('click', onClick);
    toast.remove();
  };
}
