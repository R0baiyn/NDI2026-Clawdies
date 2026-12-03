import { describe, expect, it } from 'vitest';
import { RISK_ZONES } from '../../screens/verdict';
import { instrumentProblems } from './check';
import { gauge } from './gauge';
import { toRadians } from './geometry';

const risk = gauge({
  id: 'risk',
  label: 'Risque d’incident',
  position: [0, 0, 0],
  radius: 0.1,
  min: 0,
  max: 1,
  zones: RISK_ZONES,
  format: (value) => `${Math.round(value * 100)} %`,
  numbers: [
    { value: 0, text: '0' },
    { value: 1, text: '100' },
  ],
  caption: 'RISQUE',
  words: true,
});

const needleRotation = (value: number | null): number => risk.pose(value).needle.rotation?.[2] ?? Number.NaN;

describe('cadran à aiguille', () => {
  it('est fait de six pièces crédibles et respecte le contrat', () => {
    expect(risk.spec.parts.map((part) => part.name)).toEqual(['case', 'bezel', 'face', 'needle', 'hub', 'glass']);
    expect(instrumentProblems(risk, [null, 0, 0.2, 0.3, 0.5, 1, 7, -3, Number.NaN])).toEqual([]);
    expect(risk.controls).toEqual([]);
  });

  it('l’aiguille suit la valeur dans le sens horaire, de -110° à +110°', () => {
    expect(needleRotation(0)).toBeCloseTo(toRadians(110));
    expect(needleRotation(0.5)).toBeCloseTo(0);
    expect(needleRotation(1)).toBeCloseTo(toRadians(-110));
    expect(needleRotation(0.25)).toBeGreaterThan(needleRotation(0.75));
  });

  it('borne l’aiguille à la graduation et la laisse au repos sans mesure', () => {
    expect(needleRotation(9)).toBeCloseTo(needleRotation(1));
    expect(needleRotation(-9)).toBeCloseTo(needleRotation(0));
    expect(needleRotation(Number.NaN)).toBeCloseTo(needleRotation(0));
    expect(needleRotation(null)).toBeCloseTo(needleRotation(0));
  });

  it('pose l’aiguille au repos sur la valeur minimale', () => {
    const needle = risk.spec.parts.find((part) => part.name === 'needle');
    expect(needle?.position).toEqual(risk.pose(0).needle.position);
    expect(needle?.rotation).toEqual(risk.pose(0).needle.rotation);
  });

  it('imprime une zone par palier, des graduations fines, les chiffres, les mots et la légende', () => {
    const marks = risk.spec.parts.find((part) => part.name === 'face')?.material.face ?? [];
    expect(marks.filter((mark) => mark.kind === 'arc')).toHaveLength(RISK_ZONES.length);
    expect(marks.filter((mark) => mark.kind === 'tick')).toHaveLength(41);
    const texts = marks.flatMap((mark) => (mark.kind === 'text' ? [mark.text] : []));
    expect(texts).toEqual(['0', '100', 'FAIBLE', 'MOYEN', 'ÉLEVÉ', 'RISQUE']);
  });

  it('n’écrit pas les mots de zone si on ne les demande pas', () => {
    const plain = gauge({ id: 'g', label: 'Eau', position: [0, 0, 0], radius: 0.08, min: 0, max: 100, zones: RISK_ZONES, format: String, numbers: [], caption: 'EAU' });
    const texts = (plain.spec.parts[2].material.face ?? []).flatMap((mark) => (mark.kind === 'text' ? [mark.text] : []));
    expect(texts).toEqual(['EAU']);
  });

  it('dit la valeur et le mot de la zone, ou l’absence de mesure', () => {
    expect(risk.describe(0.12)).toBe('Risque d’incident : 12 %, faible.');
    expect(risk.describe(0.4)).toBe('Risque d’incident : 40 %, moyen.');
    expect(risk.describe(0.9)).toBe('Risque d’incident : 90 %, élevé.');
    expect(risk.describe(5)).toBe('Risque d’incident : 100 %, élevé.');
    expect(risk.describe(null)).toBe('Risque d’incident : aucune mesure.');
  });

  it('omet le mot quand la zone n’en a pas', () => {
    const quiet = gauge({ id: 'g', label: 'Eau', position: [0, 0, 0], radius: 0.08, min: 0, max: 100, zones: [{ from: 0, to: 100, tone: 'ok', word: '' }], format: (v) => `${v} %`, numbers: [], caption: 'EAU' });
    expect(quiet.describe(50)).toBe('Eau : 50 %.');
  });
});
