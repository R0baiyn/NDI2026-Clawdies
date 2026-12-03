// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { lamp, LAMP_STATES, LAMP_WORDS } from './lamp';

describe('lamp', () => {
  it.each(LAMP_STATES)('suit l’état %s : attribut, mot et dessin', (state) => {
    const element = lamp('Porte', state);

    expect(element.dataset.state).toBe(state);
    expect(element.textContent).toBe(`Porte ${LAMP_WORDS[state]}`);
    expect(element.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('donne une forme différente à chaque état', () => {
    const shapes = LAMP_STATES.map((state) => lamp('x', state).querySelector('.lamp__shape')?.outerHTML);

    expect(new Set(shapes).size).toBe(LAMP_STATES.length);
    expect(lamp('x', 'alert').querySelector('path')).not.toBeNull();
  });

  it('accepte un mot qui remplace celui de l’état', () => {
    const element = lamp('Porte', 'alert', 'fermée');

    expect(element.textContent).toBe('Porte fermée');
    expect(element.dataset.state).toBe('alert');
  });

  it('écrit le libellé comme du texte, jamais comme du HTML', () => {
    const element = lamp('<b>x</b>', 'on');

    expect(element.querySelector('b')).toBeNull();
    expect(element.textContent).toBe('<b>x</b> allumé');
  });
});
