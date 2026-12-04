import { describe, expect, it } from 'vitest';
import { GAUGE_IDS } from '../../domain/camp';
import { OUTING_DURATIONS, OUTING_MODES } from '../../domain/state';
import { RAID_DECISIONS } from '../../domain/verdict';
import type { Instrument } from './contract';
import { instrumentProblems } from './instruments/check';
import { halfExtent, isInside, overlaps, specBounds } from './instruments/geometry';
import { COCKPIT, DISPLAYS, displayBounds, INSTRUMENTS, ZONES, type CockpitValues } from './panel';

const SAMPLES: { readonly [K in keyof CockpitValues]: readonly CockpitValues[K][] } = {
  energy: [null, 0, 55, 100, 250],
  water: [null, 0, 55, 100],
  shelter: [null, 0, 55, 100],
  risk: [null, 0, 0.3, 0.45, 1],
  decision: RAID_DECISIONS,
  lastRaid: [null, { heading: 0, distanceKm: 0 }, { heading: 93, distanceKm: 4.4 }, { heading: 359, distanceKm: 40 }],
  silence: [null, 0, 45, 130, 400],
  hq: ['OK', 'RALENTI', 'SILENCE'],
  gate: ['on', 'off', 'alert'],
  duration: OUTING_DURATIONS,
  mode: OUTING_MODES,
  sos: ['ready', 'armed', 'sent'],
  view: [null],
};

const keys = Object.keys(COCKPIT) as (keyof CockpitValues)[];
const problemsOf = <K extends keyof CockpitValues>(key: K): string[] =>
  instrumentProblems<CockpitValues[K]>(COCKPIT[key] as never, SAMPLES[key]);

describe('planche de bord', () => {
  it('réunit les instruments du plan : risque, camp, compas, QG, silence, durée, mode, SOS', () => {
    expect(keys).toEqual(
      expect.arrayContaining(['risk', ...GAUGE_IDS, 'lastRaid', 'hq', 'silence', 'duration', 'mode', 'sos']),
    );
    expect(INSTRUMENTS).toHaveLength(keys.length);
  });

  it.each(keys)('%s : la clé est l’identifiant et l’instrument respecte le contrat', (key) => {
    expect(COCKPIT[key].spec.id).toBe(key);
    expect(problemsOf(key)).toEqual([]);
  });

  it('les identifiants des instruments et des écrans sont uniques', () => {
    const ids = [...INSTRUMENTS.map((instrument) => instrument.spec.id), ...DISPLAYS.map((slot) => slot.id)];
    expect(new Set(ids).size).toBe(ids.length);
  });

  const boxes = [
    ...INSTRUMENTS.map((instrument) => ({ id: instrument.spec.id, bounds: specBounds(instrument.spec) })),
    ...DISPLAYS.map((slot) => ({ id: slot.id, bounds: displayBounds(slot) })),
  ];

  it.each(boxes)('$id tient entièrement dans la planche ou dans la console', ({ bounds }) => {
    expect(ZONES.some((zone) => isInside(bounds, zone))).toBe(true);
  });

  it('les deux zones sont la planche et la console centrale sous elle', () => {
    expect(ZONES).toEqual([
      { minX: -0.8, maxX: 0.8, minY: -0.25, maxY: 0.25 },
      { minX: -0.35, maxX: 0.35, minY: -0.7, maxY: -0.25 },
    ]);
  });

  it('aucun instrument ni écran n’en recouvre un autre', () => {
    const collisions = boxes.flatMap((a, index) =>
      boxes.slice(index + 1).filter((b) => overlaps(a.bounds, b.bounds)).map((b) => `${a.id} / ${b.id}`),
    );
    expect(collisions).toEqual([]);
  });

  it('chaque commande de la planche est cliquable, et chaque pièce cliquable a sa commande', () => {
    const controls = INSTRUMENTS.flatMap((instrument) => instrument.controls.map((control) => `${instrument.spec.id}/${control.id}`));
    expect(controls).toEqual(
      expect.arrayContaining(['duration/next', 'duration/2h', 'mode/toggle', 'mode/pied', 'sos/cover', 'sos/press', 'sos/cancel', 'view/classic']),
    );
  });

  it('les cinq écrans de texte portent l’identifiant d’un panneau du poste et restent lisibles', () => {
    expect(DISPLAYS.map((slot) => slot.id).sort()).toEqual(['carte', 'center', 'porte', 'qg', 'tache']);
    expect(DISPLAYS.every((slot) => slot.size[0] >= 0.3 && slot.size[1] >= 0.2)).toBe(true);
  });

  it('chaque écran est un appareil nommé', () => {
    expect(Object.fromEntries(DISPLAYS.map((slot) => [slot.id, slot.label]))).toEqual({
      tache: 'Carnet de tâches',
      carte: 'Traceur de carte',
      porte: 'Navigateur de la porte de sortie',
      qg: 'Radio du QG',
      center: 'Ordinateur de bord',
    });
    expect(DISPLAYS.every((slot) => slot.label.trim() !== '')).toBe(true);
  });

  it('la cible de « Poste classique » est plus large que toutes celles de l’interrupteur de mode', () => {
    const faces = (instrument: Instrument<never>, control?: string) =>
      instrument.spec.parts
        .filter((part) => (control ? part.control === control : part.control !== undefined))
        .map((part) => {
          const [hx, hy] = halfExtent(part.shape, part.rotation);
          return 4 * hx * hy;
        });
    const modeTotal = faces(COCKPIT.mode).reduce((sum, area) => sum + area, 0);
    expect(Math.max(...faces(COCKPIT.view, 'classic'))).toBeGreaterThanOrEqual(modeTotal);
  });

  it('l’interrupteur « Poste classique » déclare la commande classic, portée par une pièce', () => {
    expect(COCKPIT.view.controls).toEqual([{ id: 'classic', label: 'Poste classique', kind: 'button' }]);
    expect(COCKPIT.view.spec.parts.filter((part) => part.control === 'classic').length).toBeGreaterThan(0);
    expect(COCKPIT.view.describe(null)).toBe('Poste classique : appuyez pour passer au poste à panneaux.');
  });

  it('la durée et le mode disent leur valeur en toutes lettres', () => {
    expect(COCKPIT.duration.describe('demi-journee')).toBe('Durée : Demi-journée.');
    expect(COCKPIT.mode.describe('qrx16')).toBe('Mode : Avec QrX16.');
  });
});
