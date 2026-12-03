/**
 * Rangée de voyants étiquetés sous un même panneau (état du QG, verdict du raid). Chaque voyant
 * a sa couleur ET son mot imprimé dessous ; `states` dit lesquels s'allument pour une valeur.
 */
import type { LampState } from '../../instruments/lamp';
import type { FaceMark, Instrument, InstrumentPose, PartSpec, Vec3 } from '../contract';
import { COLORS } from './geometry';
import { lampHardware, lensPose } from './lamp';

export interface AnnunciatorLamp {
  readonly id: string;
  readonly label: string;
  /** Couleur du voyant allumé. */
  readonly color: string;
}

export interface AnnunciatorConfig<V> {
  readonly id: string;
  readonly label: string;
  readonly position: Vec3;
  readonly lamps: readonly AnnunciatorLamp[];
  /** État de chaque voyant (même ordre que `lamps`) pour une valeur. */
  readonly states: (value: V) => readonly LampState[];
  /** La valeur en une phrase. */
  readonly describe: (value: V) => string;
}

const PITCH = 0.052;
const LAMP_RADIUS = 0.019;

export function annunciator<V>({ id, label, position, lamps, states, describe }: AnnunciatorConfig<V>): Instrument<V> {
  const width = PITCH * lamps.length;
  const lampX = (index: number): number => -width / 2 + PITCH * (index + 0.5);
  // Les mots sont imprimés sur la face du panneau, sous chaque voyant (x de -1 à 1 sur la largeur).
  const words = lamps.map<FaceMark>((lamp, index) => ({
    kind: 'text',
    text: lamp.label.toUpperCase(),
    x: (lampX(index) / width) * 2,
    y: -0.62,
    size: 0.26,
    color: COLORS.print,
  }));

  const parts: PartSpec[] = [
    { name: 'panel', shape: { kind: 'box', size: [width, 0.056, 0.02] }, position: [0, 0, -0.01], material: { color: COLORS.case, finish: 'matte', face: words } },
    ...lamps.flatMap((lamp, index) => lampHardware(lamp.id, [lampX(index), 0.008, 0], LAMP_RADIUS)),
  ];

  return {
    spec: { id, label, position, parts },
    controls: [],
    pose(value): InstrumentPose {
      const current = states(value);
      return Object.fromEntries(lamps.map((lamp, index) => [`${lamp.id}-lens`, lensPose(current[index] ?? 'off', lamp.color)]));
    },
    describe,
  };
}
