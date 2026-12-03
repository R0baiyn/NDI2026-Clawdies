import { describe, expect, it } from 'vitest';
import { LAMP_STATES } from '../../instruments/lamp';
import { COLORS } from './geometry';
import { instrumentProblems } from './check';
import { lampHardware, lampInstrument, lensPose } from './lamp';

const gate = lampInstrument({ id: 'gate', label: 'Porte', position: [0, 0, 0], color: COLORS.ok, words: { on: 'ouverte', off: 'fermée' } });

describe('voyant sous verre', () => {
  it('est un boîtier, une lunette, un dôme et une plaque étiquetée', () => {
    expect(gate.spec.parts.map((part) => part.name)).toEqual(['housing', 'lamp-bezel', 'lamp-lens', 'plate']);
    expect(instrumentProblems(gate, LAMP_STATES)).toEqual([]);
    const plate = gate.spec.parts.find((part) => part.name === 'plate')?.material.face;
    expect(plate).toEqual([expect.objectContaining({ kind: 'text', text: 'PORTE' })]);
  });

  it('règle la lueur et la couleur du dôme selon l’état', () => {
    expect(gate.pose('off')['lamp-lens']).toEqual({ glow: 0, color: COLORS.dark });
    expect(gate.pose('on')['lamp-lens']).toEqual({ glow: 0.85, color: COLORS.ok });
    expect(gate.pose('alert')['lamp-lens']).toEqual({ glow: 1, color: COLORS.ok });
    expect(lensPose('on', '#123456').color).toBe('#123456');
  });

  it('fabrique lunette et dôme autour d’un centre', () => {
    const [bezel, lens] = lampHardware('x', [0.1, 0.2, 0], 0.02);
    expect([bezel.name, lens.name]).toEqual(['x-bezel', 'x-lens']);
    expect(lens.position).toEqual([0.1, 0.2, 0.004]);
    expect(lens.material.finish).toBe('lit');
  });

  it('double la couleur d’un mot, avec ceux de l’état par défaut', () => {
    expect(gate.describe('on')).toBe('Porte : ouverte.');
    expect(gate.describe('off')).toBe('Porte : fermée.');
    expect(gate.describe('alert')).toBe('Porte : alerte.');
  });
});
