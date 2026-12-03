// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { h, isUiScreen } from './screen';

const valid = { id: 'mission', label: 'Mission', order: 1, mount: () => () => undefined };

describe('isUiScreen', () => {
  it('accepte un écran conforme', () => {
    expect(isUiScreen(valid)).toBe(true);
  });

  it.each([
    ['null', null],
    ['un texte', 'mission'],
    ['un identifiant absent', { ...valid, id: undefined }],
    ['un identifiant non ASCII', { ...valid, id: 'Écran' }],
    ['un identifiant avec un espace', { ...valid, id: 'la mission' }],
    ['un libellé absent', { ...valid, label: 3 }],
    ['un ordre non numérique', { ...valid, order: '1' }],
    ['un ordre infini', { ...valid, order: Infinity }],
    ['un montage absent', { ...valid, mount: 'non' }],
  ])('refuse %s', (_, value) => {
    expect(isUiScreen(value)).toBe(false);
  });
});

describe('h', () => {
  it('pose les attributs et ajoute les enfants dans l’ordre', () => {
    const element = h('p', { class: 'label', 'data-testid': 'x' }, 'Air ', h('strong', {}, '47'));

    expect(element.tagName).toBe('P');
    expect(element.className).toBe('label');
    expect(element.dataset.testid).toBe('x');
    expect(element.textContent).toBe('Air 47');
    expect(element.querySelector('strong')?.textContent).toBe('47');
  });

  it('affiche une chaîne HTML comme du texte, sans l’interpréter', () => {
    const element = h('p', {}, '<img src=x onerror="alert(1)">');

    expect(element.children).toHaveLength(0);
    expect(element.textContent).toBe('<img src=x onerror="alert(1)">');
  });
});
