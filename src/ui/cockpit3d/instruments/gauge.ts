/**
 * Cadran à aiguille réaliste : boîtier, lunette métal, cadran imprimé (zones colorées,
 * graduations fines, chiffres, mots de zone), aiguille, axe et verre. La pose tourne l'aiguille,
 * bornée à la graduation ; les angles et les zones sont ceux de S025 (`src/ui/instruments/dial.ts`).
 */
import { needleAngle, SWEEP, zoneAt, type DialZone } from '../../instruments/dial';
import type { FaceMark, Instrument, PartSpec, Vec3 } from '../contract';
import { clampTo, COLORS, onCircle, swing, TONE_COLORS, toRadians } from './geometry';

export interface GaugeNumber {
  readonly value: number;
  readonly text: string;
}

export interface GaugeConfig {
  readonly id: string;
  readonly label: string;
  readonly position: Vec3;
  /** Rayon du boîtier, en mètres. */
  readonly radius: number;
  readonly min: number;
  readonly max: number;
  readonly zones: readonly DialZone[];
  /** Valeur écrite (`23 %`). */
  readonly format: (value: number) => string;
  /** Chiffres imprimés sur la graduation. */
  readonly numbers: readonly GaugeNumber[];
  /** Légende imprimée sous l'axe (`RISQUE`). */
  readonly caption: string;
  /** Écrit aussi le mot de chaque zone sur le cadran (cadrans assez grands). */
  readonly words?: boolean;
}

/** Profondeurs (m) : le boîtier va de -0,03 à 0 ; la lunette et le verre dépassent. */
const Z = { case: -0.015, face: 0.002, needle: 0.006, hub: 0.008, bezel: 0.007, glass: 0.016 } as const;
/** Longueur de l'aiguille côté pointe et côté contrepoids, en fraction du rayon du boîtier. */
const TIP = 0.74;
const TAIL = 0.18;
const MAJOR_TICKS = 10;
const MINOR_PER_MAJOR = 4;

const FACE_RATIO = 0.88;
const angleOf = (value: number, min: number, max: number): number => toRadians(needleAngle(value, min, max));

/** Tracé du cadran, en coordonnées de -1 à 1 sur le disque (contrat `FaceMark`). */
function faceMarks({ min, max, zones, numbers, caption, words = false }: GaugeConfig): FaceMark[] {
  const arcs = zones.map<FaceMark>((zone) => ({
    kind: 'arc',
    radius: 0.86,
    from: angleOf(zone.from, min, max),
    to: angleOf(zone.to, min, max),
    width: 0.07,
    color: TONE_COLORS[zone.tone],
  }));
  const steps = MAJOR_TICKS * MINOR_PER_MAJOR;
  const ticks = Array.from({ length: steps + 1 }, (_, index): FaceMark => {
    const major = index % MINOR_PER_MAJOR === 0;
    return {
      kind: 'tick',
      angle: toRadians(-SWEEP + (index / steps) * 2 * SWEEP),
      inner: major ? 0.68 : 0.74,
      outer: 0.79,
      width: major ? 0.03 : 0.013,
      color: COLORS.print,
    };
  });
  const digits = numbers.map<FaceMark>(({ value, text }) => {
    const [x, y] = onCircle(angleOf(value, min, max), 0.54);
    return { kind: 'text', text, x, y, size: 0.13, color: COLORS.print };
  });
  const zoneWords = words
    ? zones
        .filter((zone) => zone.word !== '')
        .map<FaceMark>((zone) => {
          const middle = angleOf((zone.from + zone.to) / 2, min, max);
          const [x, y] = onCircle(middle, 0.34);
          return { kind: 'text', text: zone.word.toUpperCase(), x, y, size: 0.075, color: TONE_COLORS[zone.tone] };
        })
    : [];
  const printedCaption: FaceMark = { kind: 'text', text: caption, x: 0, y: -0.52, size: 0.1, color: COLORS.print };
  return [...arcs, ...ticks, ...digits, ...zoneWords, printedCaption];
}

/** Phrase lue pour une valeur : `Risque d'incident : 23 %, faible.` ; `null` = pas de mesure. */
function sentence({ label, min, max, zones, format }: GaugeConfig, value: number | null): string {
  if (value === null) return `${label} : aucune mesure.`;
  const shown = clampTo(value, min, max);
  const word = zoneAt(zones, shown)?.word;
  const suffix = word ? `, ${word}` : '';
  return `${label} : ${format(shown)}${suffix}.`;
}

export function gauge(config: GaugeConfig): Instrument<number | null> {
  const { id, label, position, radius, min, max } = config;
  const faceRadius = radius * FACE_RATIO;
  const needleLength = (TIP + TAIL) * radius;
  const offset = ((TIP - TAIL) / 2) * radius;

  const needlePose = (value: number | null) =>
    swing([0, 0, Z.needle], angleOf(value ?? min, min, max), offset);

  const parts: PartSpec[] = [
    { name: 'case', shape: { kind: 'cylinder', radius, depth: 0.03 }, position: [0, 0, Z.case], material: { color: COLORS.case, finish: 'matte' } },
    { name: 'bezel', shape: { kind: 'ring', inner: faceRadius, outer: radius, depth: 0.014 }, position: [0, 0, Z.bezel], material: { color: COLORS.metal, finish: 'metal' } },
    {
      name: 'face',
      shape: { kind: 'disc', radius: faceRadius },
      position: [0, 0, Z.face],
      material: { color: COLORS.face, finish: 'matte', face: faceMarks(config) },
    },
    { name: 'needle', shape: { kind: 'box', size: [radius * 0.045, needleLength, 0.004] }, ...needlePose(min), material: { color: COLORS.needle, finish: 'matte' } },
    { name: 'hub', shape: { kind: 'cylinder', radius: radius * 0.1, depth: 0.008 }, position: [0, 0, Z.hub], material: { color: COLORS.steel, finish: 'metal' } },
    { name: 'glass', shape: { kind: 'disc', radius: faceRadius }, position: [0, 0, Z.glass], material: { color: COLORS.glass, finish: 'glass' } },
  ];

  return {
    spec: { id, label, position, parts },
    controls: [],
    pose: (value) => ({ needle: needlePose(value) }),
    describe: (value) => sentence(config, value),
  };
}
