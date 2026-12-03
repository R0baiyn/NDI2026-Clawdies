import { describe, expect, it } from 'vitest';
import type { Instrument, PartSpec } from '../contract';
import { instrumentProblems, MAX_PARTS } from './check';

const part = (name: string, extra: Partial<PartSpec> = {}): PartSpec => ({
  name,
  shape: { kind: 'disc', radius: 0.05 },
  material: { color: '#000', finish: 'matte' },
  ...extra,
});

const build = (parts: PartSpec[], over: Partial<Instrument<number>> = {}): Instrument<number> => ({
  spec: { id: 'x', label: 'X', position: [0, 0, 0], parts },
  controls: [],
  pose: () => ({}),
  describe: (value) => `Valeur ${value}.`,
  ...over,
});

describe('vérification d’un instrument', () => {
  it('ne trouve rien à redire à un instrument correct', () => {
    expect(instrumentProblems(build([part('a')]), [1, 2])).toEqual([]);
  });

  it('repère les noms de pièces en double et les pièces en trop', () => {
    expect(instrumentProblems(build([part('a'), part('a')]), [])).toContain('noms de pièces en double');
    const many = Array.from({ length: MAX_PARTS + 1 }, (_, index) => part(`p${index}`));
    expect(instrumentProblems(build(many), [])).toContain(`${MAX_PARTS + 1} pièces (maximum ${MAX_PARTS})`);
  });

  it('repère une pièce qui renvoie à une commande inconnue, et une commande sans pièce', () => {
    const problems = instrumentProblems(
      build([part('a', { control: 'ghost' })], { controls: [{ id: 'orphan', label: 'Orpheline', kind: 'button' }] }),
      [],
    );
    expect(problems).toEqual(['la pièce a renvoie à la commande inconnue ghost', "la commande orphan n'a aucune pièce"]);
  });

  it('repère les commandes en double', () => {
    const control = { id: 'c', label: 'C', kind: 'button' as const };
    expect(instrumentProblems(build([part('a', { control: 'c' })], { controls: [control, control] }), [])).toContain('commandes en double');
  });

  it('repère un tracé hors de la face', () => {
    const face = [
      { kind: 'text', text: 'Z', x: 2, y: 0, size: 0.1, color: '#fff' },
      { kind: 'arc', radius: 1.5, from: 0, to: 1, width: 0.1, color: '#fff' },
      { kind: 'tick', angle: 0, inner: 0.5, outer: 1.2, width: 0.1, color: '#fff' },
    ] as const;
    const problems = instrumentProblems(build([part('a', { material: { color: '#000', finish: 'matte', face } })]), []);
    expect(problems).toEqual(['a : texte « Z » hors de la face', 'a : arc hors de la face', 'a : graduation hors de la face']);
  });

  it('repère une pose qui nomme une pièce inconnue, sort de l’emprise ou allume trop', () => {
    const instrument = build([part('a')], {
      pose: (value) => ({ ghost: {}, a: { glow: 2, position: [value, 0, 0] } }),
    });
    const problems = instrumentProblems(instrument, [5]);
    expect(problems).toEqual([
      'valeur 5 : pose d\'une pièce inconnue (ghost)',
      'valeur 5 : lueur de a hors de 0 à 1',
      "valeur 5 : a sort de l'emprise de l'instrument",
    ]);
  });

  it('exige une phrase terminée par un point', () => {
    expect(instrumentProblems(build([part('a')], { describe: () => '' }), [1])).toHaveLength(1);
    expect(instrumentProblems(build([part('a')], { describe: () => 'sans point' }), [1])).toHaveLength(1);
  });
});
