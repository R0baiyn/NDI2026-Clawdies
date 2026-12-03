import { describe, expect, it } from 'vitest';
import { randomInt, type Rng } from '../domain/rng';
import { block, fit, frame, gauge, padEnd, paint, table, TERM_WIDTH, visibleWidth, wrap } from './layout';

/** Hasard rejouable (mulberry32) pour les tests de propriété. */
function seeded(seed: number): Rng {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

const PIECES = ['a', 'Z', 'é', '─', ' ', ' ', '7', paint('rouge', 'red'), '\u001b[1m', '\u001b[0m', 'mot-très-long-sans-espace'];

function randomText(rng: Rng): string {
  return Array.from({ length: randomInt(rng, 0, 60) }, () => PIECES[randomInt(rng, 0, PIECES.length - 1)]).join('');
}

const lines = (text: string) => text.split('\n');

describe('visibleWidth', () => {
  it.each([
    ['', 0],
    ['abc', 3],
    ['é─█', 3],
    [paint('vert', 'green'), 4],
    ['\u001b[1;31mok\u001b[0m', 2],
  ])('%j occupe %i colonnes', (text, width) => {
    expect(visibleWidth(text)).toBe(width);
  });
});

describe('fit et padEnd', () => {
  it.each([
    ['bonjour', 3, 'bon'],
    ['bon', 5, 'bon'],
    ['', 2, ''],
  ])('fit(%j, %i) = %j', (text, width, expected) => {
    expect(fit(text, width)).toBe(expected);
  });

  it('referme le style quand il coupe un texte coloré', () => {
    expect(fit(paint('désert', 'yellow'), 3)).toBe('\u001b[33mdés\u001b[0m');
  });

  it('garde le style fermant quand le texte tient juste', () => {
    const text = paint('dune', 'cyan');
    expect(fit(text, 4)).toBe(text);
  });

  it('complète d’espaces ou coupe à la largeur exacte', () => {
    expect(padEnd('ab', 4)).toBe('ab  ');
    expect(padEnd('abcdef', 4)).toBe('abcd');
  });
});

describe('wrap', () => {
  it('passe à la ligne entre les mots', () => {
    expect(wrap('le vent se lève sur les dunes', 10)).toEqual(['le vent se', 'lève sur', 'les dunes']);
  });

  it('coupe un mot plus long que la ligne', () => {
    expect(wrap('abcdefghij xy', 4)).toEqual(['abcd', 'xy']);
  });

  it('ne rend aucune ligne pour un texte vide', () => {
    expect(wrap('   ', 10)).toEqual([]);
  });
});

describe('frame', () => {
  it('dessine un cadre titré de la largeur demandée', () => {
    expect(frame('QG', ['ok'], 12)).toEqual(['┌─ QG ─────┐', '│ ok       │', '└──────────┘']);
  });

  it('coupe un titre trop long', () => {
    const [top = ''] = frame('titre beaucoup trop long', [], 12);
    expect(visibleWidth(top)).toBe(12);
  });
});

describe('gauge', () => {
  it.each([
    [50, 100, 12, '[█████░░░░░]'],
    [0, 100, 6, '[░░░░]'],
    [150, 100, 6, '[████]'],
    [-5, 100, 6, '[░░░░]'],
    [5, 0, 6, '[░░░░]'],
    [Number.NaN, 10, 6, '[░░░░]'],
  ])('gauge(%d, %d, %i) = %s', (value, max, width, expected) => {
    expect(gauge(value, max, width)).toBe(expected);
  });
});

describe('table et block', () => {
  it('aligne les colonnes sans compléter la dernière', () => {
    expect(
      table([
        ['citerne', 'faite'],
        ['sol', paint('à faire', 'red')],
      ]),
    ).toEqual(['citerne  faite', `sol      ${paint('à faire', 'red')}`]);
  });

  it('termine chaque ligne par un saut de ligne', () => {
    expect(block(['a', 'b'])).toBe('a\nb\n');
  });
});

describe('propriété : jamais plus de colonnes que demandé', () => {
  const rng = seeded(121);
  const cases = Array.from({ length: 200 }, () => ({
    title: randomText(rng),
    cells: Array.from({ length: randomInt(rng, 1, 4) }, () => randomText(rng)),
    width: randomInt(rng, 8, TERM_WIDTH),
    value: randomInt(rng, -50, 150),
  }));

  it('fit, padEnd, wrap, frame, gauge et table restent dans la largeur', () => {
    for (const { title, cells, width, value } of cases) {
      const rendered = [
        fit(title, width),
        padEnd(title, width),
        ...wrap(title, width),
        ...frame(title, cells, width),
        gauge(value, 100, width),
        ...table([cells, [...cells].reverse()], width),
      ].flatMap(lines);
      for (const line of rendered) expect(visibleWidth(line)).toBeLessThanOrEqual(width);
    }
  });

  it('un cadre pleine largeur ne dépasse jamais 80 colonnes', () => {
    for (const { title, cells } of cases) {
      for (const line of frame(title, cells).flatMap(lines)) expect(visibleWidth(line)).toBeLessThanOrEqual(TERM_WIDTH);
    }
  });
});
