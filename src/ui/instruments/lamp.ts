/**
 * Voyant d'état : allumé, éteint ou en alerte. Chaque état a sa forme (disque plein,
 * anneau, triangle) et son mot ; la couleur ne porte jamais le sens seule.
 */
import { h } from '../screen';
import '../styles/instruments.css';
import { svg } from './svg';

export const LAMP_STATES = ['on', 'off', 'alert'] as const;
export type LampState = (typeof LAMP_STATES)[number];

export const LAMP_WORDS: Readonly<Record<LampState, string>> = {
  on: 'allumé',
  off: 'éteint',
  alert: 'alerte',
};

function bulb(state: LampState): SVGElement {
  if (state === 'alert') return svg('path', { class: 'lamp__shape', d: 'M12 3 L22 21 L2 21 Z' });
  return svg('circle', { class: 'lamp__shape', cx: 12, cy: 12, r: state === 'on' ? 9 : 8 });
}

/** `word` remplace le mot de l'état quand un autre dit mieux la chose (`ouverte`, `fermée`). */
export function lamp(label: string, state: LampState, word: string = LAMP_WORDS[state]): HTMLElement {
  return h(
    'span',
    { class: 'lamp', 'data-state': state },
    svg('svg', { class: 'lamp__glass', viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' }, bulb(state)),
    h('span', { class: 'lamp__label label' }, label),
    ' ',
    h('span', { class: 'lamp__word' }, word),
  );
}
