/**
 * Voyant sous verre : un boîtier, une lunette métal, un dôme qui s'allume et une plaque
 * étiquetée. La couleur ne porte jamais le sens seule : l'étiquette est imprimée et `describe`
 * dit l'état en toutes lettres (mots de S025, `LAMP_WORDS`).
 */
import { LAMP_WORDS, type LampState } from '../../instruments/lamp';
import type { Instrument, PartPose, PartSpec, Vec3 } from '../contract';
import { COLORS } from './geometry';

/** Éclat du dôme par état : `on` est franc, `alert` est plein, `off` est éteint. */
const GLOW: Readonly<Record<LampState, number>> = { on: 0.85, alert: 1, off: 0 };

/** Pose du dôme d'un voyant : éteint, il garde une teinte sombre. */
export function lensPose(state: LampState, color: string): PartPose {
  return state === 'off' ? { glow: GLOW.off, color: COLORS.dark } : { glow: GLOW[state], color };
}

/** Lunette et dôme (éteint au repos) d'un voyant centré en `centre` ; le dôme se nomme `${name}-lens`. */
export function lampHardware(name: string, centre: Vec3, radius: number): PartSpec[] {
  const [x, y, z] = centre;
  return [
    { name: `${name}-bezel`, shape: { kind: 'ring', inner: radius * 0.72, outer: radius, depth: 0.012 }, position: [x, y, z + 0.006], material: { color: COLORS.metal, finish: 'metal' } },
    { name: `${name}-lens`, shape: { kind: 'sphere', radius: radius * 0.72 }, position: [x, y, z + 0.004], material: { color: COLORS.dark, finish: 'lit' } },
  ];
}

export interface LampConfig {
  readonly id: string;
  readonly label: string;
  readonly position: Vec3;
  /** Couleur du dôme allumé. */
  readonly color: string;
  /** Mots qui remplacent ceux de l'état (`ouverte`, `fermée`) quand ils disent mieux la chose. */
  readonly words?: Partial<Readonly<Record<LampState, string>>>;
}

const RADIUS = 0.022;

export function lampInstrument({ id, label, position, color, words = {} }: LampConfig): Instrument<LampState> {
  const parts: PartSpec[] = [
    { name: 'housing', shape: { kind: 'cylinder', radius: RADIUS + 0.004, depth: 0.02 }, position: [0, 0.01, -0.01], material: { color: COLORS.case, finish: 'matte' } },
    ...lampHardware('lamp', [0, 0.01, 0], RADIUS),
    {
      name: 'plate',
      shape: { kind: 'box', size: [0.07, 0.016, 0.004] },
      position: [0, -0.02, 0.002],
      material: { color: COLORS.face, finish: 'matte', face: [{ kind: 'text', text: label.toUpperCase(), x: 0, y: 0, size: 0.6, color: COLORS.print }] },
    },
  ];
  const wordFor = (state: LampState): string => words[state] ?? LAMP_WORDS[state];

  return {
    spec: { id, label, position, parts },
    controls: [],
    pose: (state) => ({ 'lamp-lens': lensPose(state, color) }),
    describe: (state) => `${label} : ${wordFor(state)}.`,
  };
}
