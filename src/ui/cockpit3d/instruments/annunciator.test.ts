import { describe, expect, it } from 'vitest';
import type { HqStatus } from '../../../domain/vigilance';
import { statusLampStates } from '../../screens/qg';
import { annunciator } from './annunciator';
import { instrumentProblems } from './check';
import { COLORS } from './geometry';

const hq = annunciator<HqStatus>({
  id: 'hq',
  label: 'Liaison avec le QG',
  position: [0, 0, 0],
  lamps: [
    { id: 'ok', label: 'OK', color: COLORS.ok },
    { id: 'ralenti', label: 'Ralenti', color: COLORS.warn },
    { id: 'silence', label: 'Silence', color: COLORS.danger },
  ],
  states: statusLampStates,
  describe: (value) => `Liaison : ${value}.`,
});

describe('rangée de voyants', () => {
  it('a un panneau étiqueté et une lunette et un dôme par voyant', () => {
    expect(hq.spec.parts.map((part) => part.name)).toEqual(['panel', 'ok-bezel', 'ok-lens', 'ralenti-bezel', 'ralenti-lens', 'silence-bezel', 'silence-lens']);
    expect(instrumentProblems(hq, ['OK', 'RALENTI', 'SILENCE'])).toEqual([]);
    const words = hq.spec.parts[0].material.face?.flatMap((mark) => (mark.kind === 'text' ? [mark.text] : []));
    expect(words).toEqual(['OK', 'RALENTI', 'SILENCE']);
  });

  it('allume seulement le voyant du statut courant, de sa couleur', () => {
    expect(hq.pose('OK')['ok-lens']).toEqual({ glow: 0.85, color: COLORS.ok });
    expect(hq.pose('OK')['ralenti-lens'].glow).toBe(0);
    expect(hq.pose('RALENTI')['ralenti-lens']).toEqual({ glow: 1, color: COLORS.warn });
    expect(hq.pose('SILENCE')['silence-lens']).toEqual({ glow: 1, color: COLORS.danger });
    expect(hq.pose('SILENCE')['ok-lens'].glow).toBe(0);
  });

  it('étale les voyants de gauche à droite dans l’ordre', () => {
    const xs = ['ok', 'ralenti', 'silence'].map((id) => hq.spec.parts.find((part) => part.name === `${id}-lens`)?.position?.[0] ?? 0);
    expect(xs[0]).toBeLessThan(xs[1]);
    expect(xs[1]).toBeLessThan(xs[2]);
  });

  it('éteint un voyant dont l’état manque', () => {
    const short = annunciator<null>({ id: 's', label: 'S', position: [0, 0, 0], lamps: [{ id: 'a', label: 'A', color: COLORS.ok }], states: () => [], describe: () => 'S.' });
    expect(short.pose(null)['a-lens'].glow).toBe(0);
  });

  it('dit la valeur avec la phrase fournie', () => {
    expect(hq.describe('RALENTI')).toBe('Liaison : RALENTI.');
  });
});
