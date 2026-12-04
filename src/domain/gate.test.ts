import { describe, expect, it } from 'vitest';
import { MISSION, type Mission, type PackItemId } from './mission';
import { checkGate, GATE_ITEMS, lowChargeReason } from './gate';
import type { OutingPlan } from './risk';
import { OUTING_DURATIONS, OUTING_MODES } from './state';

/** Le paquetage du scénario, avec ces niveaux changés. */
function packedWith(levels: Partial<Record<PackItemId, number>>): Mission {
  return { ...MISSION, pack: MISSION.pack.map((item) => ({ ...item, level: levels[item.id] ?? item.level })) };
}

const FULL = packedWith({ eau: 30, radio: 100, batterie: 100, foulard: 1 });
const FOUR_DAYS: OutingPlan = { duration: '4j', mode: 'qrx16' };

function lineOf(mission: Mission, plan: OutingPlan, id: PackItemId) {
  return checkGate(mission, plan).lines.find((line) => line.id === id);
}

describe('lowChargeReason', () => {
  it('reste silencieux à 20 % ou sans mesure, et alerte en dessous', () => {
    expect(lowChargeReason(null)).toBeNull();
    expect(lowChargeReason(20)).toBeNull();
    expect(lowChargeReason(19)).toBe('Batterie du téléphone à 19 %.');
    expect(lowChargeReason(19, 'Lampe')).toBe('Lampe à 19 %.');
  });
});

describe('checkGate', () => {
  it('renvoie la liste courte, dans l’ordre', () => {
    expect(checkGate(FULL, FOUR_DAYS).lines.map((line) => line.id)).toEqual([...GATE_ITEMS]);
  });

  it('paquetage complet : tout est vert et le départ est libre', () => {
    const gate = checkGate(FULL, FOUR_DAYS);

    expect(gate.blocked).toBe(false);
    gate.lines.forEach((line) => expect(line).toMatchObject({ ok: true, reason: null }));
  });

  it('radio à 18 % pour 4 jours : départ refusé, avec la raison', () => {
    const gate = checkGate(packedWith({ eau: 30, radio: 18, foulard: 1 }), FOUR_DAYS);

    expect(gate.blocked).toBe(true);
    expect(lineOf(packedWith({ radio: 18 }), FOUR_DAYS, 'radio')?.reason).toBe('Radio à 18 %. Insuffisant pour 4 jours.');
  });

  it.each([
    ['radio', 80, '4j', true],
    ['radio', 79, '4j', false],
    ['radio', 5, 'demi-journee', true],
    ['radio', 4, 'demi-journee', false],
    ['batterie', 60, '4j', true],
    ['batterie', 59, '4j', false],
    ['batterie', 2, '2h', true],
    ['batterie', 1, '2h', false],
  ] as const)('%s à %i pour un raid %s : vert = %s', (id, level, duration, ok) => {
    expect(lineOf(packedWith({ [id]: level }), { duration, mode: 'pied' }, id)?.ok).toBe(ok);
  });

  it.each([
    [24, 'pied', true],
    [23, 'pied', false],
    [4, 'qrx16', true],
    [3, 'qrx16', false],
  ] as const)('eau à %i L pour 4 jours en mode %s : vert = %s', (eau, mode, ok) => {
    expect(lineOf(packedWith({ eau }), { duration: '4j', mode }, 'eau')?.ok).toBe(ok);
  });

  it.each([
    ['eau', { eau: 1 }, '4j', 'Eau à 1 L. Insuffisant pour 4 jours.'],
    ['batterie', { batterie: 10 }, '4j', 'Batterie à 10 %. Insuffisant pour 4 jours.'],
    ['trousse', { trousse: 0 }, '2h', 'Trousse de secours absente : aucun soin possible pendant 2 heures.'],
    ['foulard', { foulard: 0 }, '2h', 'Foulard absent : risque de coup de chaleur +5 points.'],
    ['position', { position: 0 }, 'demi-journee', 'Position du camp absente : 6 heures sans repère pour rentrer.'],
  ] as const)('%s rouge : une phrase chiffrée', (id, levels, duration, reason) => {
    expect(lineOf(packedWith(levels), { duration, mode: 'pied' }, id)?.reason).toBe(reason);
  });

  it.each(GATE_ITEMS.flatMap((id) => OUTING_DURATIONS.flatMap((duration) => OUTING_MODES.map((mode) => [id, duration, mode] as const))))(
    '%s vide, raid %s en mode %s : une ligne rouge bloque toujours le départ',
    (id, duration, mode) => {
      const empty = { ...FULL, pack: FULL.pack.map((item) => (item.id === id ? { ...item, level: 0 } : item)) };
      const gate = checkGate(empty, { duration, mode });
      // Sauf pour un court raid : l'eau portée par QrX16 suffit alors.
      const muleCarries = id === 'eau' && mode === 'qrx16' && duration !== '4j';

      expect(gate.blocked).toBe(!muleCarries);
      expect(gate.blocked).toBe(gate.lines.some((line) => !line.ok));
      gate.lines.forEach((line) => expect(line.ok).toBe(line.id !== id || muleCarries));
    },
  );

  it('une charge sous 20 % bloque le départ sans changer les lignes du paquetage', () => {
    const gate = checkGate(FULL, FOUR_DAYS, [
      { label: 'Téléphone', percent: 19 },
      { label: 'Lampe', percent: 20 },
      { label: 'Radio', percent: null },
      { label: '  ', percent: 0 },
    ]);

    expect(gate.lines.map((line) => line.id)).toEqual([...GATE_ITEMS]);
    expect(gate.lines.every((line) => line.ok)).toBe(true);
    expect(gate.blocked).toBe(true);
    expect(gate.charges).toEqual([{ label: 'Téléphone', reason: 'Téléphone à 19 %.' }]);
  });

  it('sans charge passée, le contrôle reste celui du paquetage seul', () => {
    expect(checkGate(FULL, FOUR_DAYS).charges).toEqual([]);
    expect(checkGate(FULL, FOUR_DAYS).blocked).toBe(false);
  });

  it('un équipement absent du paquetage est rouge, nommé par son identifiant', () => {
    const line = lineOf({ ...FULL, pack: FULL.pack.filter((item) => item.id !== 'trousse') }, FOUR_DAYS, 'trousse');

    expect(line).toMatchObject({ label: 'trousse', ok: false });
  });
});
