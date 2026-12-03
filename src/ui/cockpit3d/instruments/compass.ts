/**
 * Compas réaliste : une rose imprimée tourne sous un repère de cap fixe (le cap à suivre arrive
 * en haut) et la distance se lit sur une rampe de cinq voyants gradués en kilomètres.
 * Cap et distance viennent de `bearingTo` (S025) ; rien n'est inventé.
 */
import { frNumber } from '../../../domain/risk';
import { cardinal, type Bearing } from '../../instruments/compass';
import type { FaceMark, Instrument, PartSpec, Vec3 } from '../contract';
import { COLORS, onCircle, toRadians } from './geometry';

export interface CompassConfig {
  readonly id: string;
  readonly label: string;
  readonly position: Vec3;
  /** Rayon de la rose, en mètres. */
  readonly radius: number;
}

/** Paliers de la rampe de distance (échelle imprimée, pas une règle métier). */
export const DISTANCE_STEPS_KM = [0.5, 1, 2, 5, 10] as const;

const LETTERS: readonly (readonly [text: string, degrees: number, color: string])[] = [
  ['N', 0, COLORS.danger],
  ['E', 90, COLORS.print],
  ['S', 180, COLORS.print],
  ['O', 270, COLORS.print],
];

/** Rose des vents : un trait tous les 10°, plus long tous les 30°, les quatre lettres. */
function roseMarks(): FaceMark[] {
  const ticks = Array.from({ length: 36 }, (_, index): FaceMark => ({
    kind: 'tick',
    angle: toRadians(index * 10),
    inner: index % 3 === 0 ? 0.76 : 0.84,
    outer: 0.94,
    width: index % 9 === 0 ? 0.045 : 0.02,
    color: COLORS.print,
  }));
  const letters = LETTERS.map<FaceMark>(([text, degrees, color]) => {
    const [x, y] = onCircle(toRadians(degrees), 0.56);
    return { kind: 'text', text, x, y, size: 0.24, color };
  });
  return [...ticks, ...letters];
}

/** Échelle de la plaque de distance : un chiffre sous chaque voyant, en `km`. */
function plateMarks(): FaceMark[] {
  const step = 2 / DISTANCE_STEPS_KM.length;
  const numbers = DISTANCE_STEPS_KM.map<FaceMark>((km, index) => ({
    kind: 'text',
    text: frNumber(km),
    x: -1 + step / 2 + index * step,
    y: -0.45,
    size: 0.38,
    color: COLORS.print,
  }));
  return [...numbers, { kind: 'text', text: 'KM', x: 0.92, y: 0.4, size: 0.3, color: COLORS.print }];
}

/** Voyants de la rampe allumés pour `distanceKm` : un par palier atteint. */
export const litSteps = (distanceKm: number): number => DISTANCE_STEPS_KM.filter((km) => distanceKm >= km).length;

const segmentName = (index: number): string => `step${index + 1}`;

export function compass({ id, label, position, radius }: CompassConfig): Instrument<Bearing | null> {
  const roseRadius = radius * 0.88;
  const plateY = -(radius + 0.02);
  const caseTop = radius * 1.05;
  const caseBottom = plateY - 0.025;
  const plateWidth = radius * 1.7;
  const segmentWidth = plateWidth / DISTANCE_STEPS_KM.length;
  const segmentX = (index: number): number => -plateWidth / 2 + segmentWidth * (index + 0.5);

  const segments = DISTANCE_STEPS_KM.map<PartSpec>((_, index) => ({
    name: segmentName(index),
    shape: { kind: 'box', size: [segmentWidth * 0.72, 0.008, 0.004] },
    position: [segmentX(index), plateY + 0.007, 0.004],
    material: { color: COLORS.warn, finish: 'lit' },
  }));

  const parts: PartSpec[] = [
    { name: 'case', shape: { kind: 'box', size: [radius * 2.1, caseTop - caseBottom, 0.03] }, position: [0, (caseTop + caseBottom) / 2, -0.015], material: { color: COLORS.case, finish: 'matte' } },
    { name: 'bezel', shape: { kind: 'ring', inner: roseRadius, outer: radius, depth: 0.014 }, position: [0, 0, 0.007], material: { color: COLORS.metal, finish: 'metal' } },
    { name: 'rose', shape: { kind: 'disc', radius: roseRadius }, position: [0, 0, 0.002], material: { color: COLORS.face, finish: 'matte', face: roseMarks() } },
    { name: 'lubber', shape: { kind: 'box', size: [0.006, radius * 0.2, 0.004] }, position: [0, roseRadius * 0.9, 0.012], material: { color: COLORS.needle, finish: 'matte' } },
    { name: 'hub', shape: { kind: 'cylinder', radius: radius * 0.08, depth: 0.008 }, position: [0, 0, 0.008], material: { color: COLORS.steel, finish: 'metal' } },
    { name: 'glass', shape: { kind: 'disc', radius: roseRadius }, position: [0, 0, 0.016], material: { color: COLORS.glass, finish: 'glass' } },
    { name: 'plate', shape: { kind: 'box', size: [plateWidth, 0.03, 0.004] }, position: [0, plateY, 0.002], material: { color: COLORS.face, finish: 'matte', face: plateMarks() } },
    ...segments,
  ];

  return {
    spec: { id, label, position, parts },
    controls: [],
    pose(value) {
      const lit = value === null ? 0 : litSteps(value.distanceKm);
      const rotation: Vec3 = [0, 0, value === null ? 0 : toRadians(value.heading)];
      return {
        rose: { rotation },
        ...Object.fromEntries(DISTANCE_STEPS_KM.map((_, index) => [segmentName(index), { glow: index < lit ? 1 : 0 }])),
      };
    },
    describe(value) {
      if (value === null) return `${label} : aucun trajet connu.`;
      const km = frNumber(Math.round(value.distanceKm * 10) / 10);
      return `${label} : cap ${Math.round(value.heading)}° ${cardinal(value.heading)}, à ${km} km.`;
    },
  };
}
