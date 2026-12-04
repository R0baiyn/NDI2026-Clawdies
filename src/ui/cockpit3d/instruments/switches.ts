/**
 * Les commandes du pilote : interrupteur à bascule, sélecteur rotatif cranté et bouton SOS
 * rouge sous capot de sécurité. `pose` montre l'état (levier, repère, capot, bouton) ; `controls`
 * nomme chaque commande et chaque pièce cliquable la porte (contrat : `Control`, `PartSpec.control`).
 */
import type { Control, FaceMark, Instrument, PartSpec, Vec3 } from '../contract';
import { COLORS, flap, lever, onCircle, swing, toRadians } from './geometry';

export interface Choice<V extends string> {
  readonly value: V;
  /** Texte lu (`À pied`). */
  readonly label: string;
  /** Texte imprimé sur la plaque (`À PIED`). */
  readonly tag: string;
}

const tagFace = (text: string) => [{ kind: 'text', text, x: 0, y: 0, size: 0.62, color: COLORS.print }] as const;
const captionFace = (label: string, y: number, size: number) => ({ kind: 'text', text: label.toUpperCase(), x: 0, y, size, color: COLORS.print }) as const;

/** Plaque d'un choix : un petit panneau imprimé, cliquable. */
function tagPart(name: string, choice: Choice<string>, position: Vec3, width: number): PartSpec {
  return {
    name,
    shape: { kind: 'box', size: [width, 0.014, 0.004] },
    position,
    material: { color: COLORS.face, finish: 'matte', face: tagFace(choice.tag) },
    control: choice.value,
  };
}

// ── Interrupteur à bascule ────────────────────────────────────────────────

export interface ToggleConfig<V extends string> {
  readonly id: string;
  readonly label: string;
  readonly position: Vec3;
  /** Choix levier en haut, puis levier en bas. */
  readonly choices: readonly [up: Choice<V>, down: Choice<V>];
}

const LEVER_LENGTH = 0.03;
const LEVER_TILT = 0.55;
const LEVER_PIVOT: Vec3 = [0, 0, 0.006];

export function toggleSwitch<V extends string>({ id, label, position, choices }: ToggleConfig<V>): Instrument<V> {
  const [up, down] = choices;
  const tilt = (value: V): number => (value === up.value ? -LEVER_TILT : LEVER_TILT);
  const leverPose = (value: V) => lever(LEVER_PIVOT, LEVER_LENGTH, tilt(value));
  const capPose = (value: V) => lever(LEVER_PIVOT, LEVER_LENGTH * 2, tilt(value));

  const parts: PartSpec[] = [
    { name: 'plate', shape: { kind: 'box', size: [0.06, 0.1, 0.01] }, position: [0, 0, -0.005], material: { color: COLORS.case, finish: 'matte', face: [captionFace(label, -0.86, 0.23)] } },
    tagPart('tag-up', up, [0, 0.03, 0.002], 0.05),
    tagPart('tag-down', down, [0, -0.03, 0.002], 0.05),
    { name: 'collar', shape: { kind: 'ring', inner: 0.005, outer: 0.012, depth: 0.008 }, position: [0, 0, 0.004], material: { color: COLORS.metal, finish: 'metal' } },
    { name: 'lever', shape: { kind: 'box', size: [0.006, 0.006, LEVER_LENGTH] }, ...leverPose(up.value), material: { color: COLORS.metal, finish: 'metal' }, control: 'toggle' },
    { name: 'cap', shape: { kind: 'sphere', radius: 0.0065 }, ...capPose(up.value), material: { color: COLORS.steel, finish: 'metal' }, control: 'toggle' },
  ];
  const controls: Control[] = [
    { id: 'toggle', label: `${label} : changer`, kind: 'toggle' },
    { id: up.value, label: `${label} : ${up.label}`, kind: 'button' },
    { id: down.value, label: `${label} : ${down.label}`, kind: 'button' },
  ];

  return {
    spec: { id, label, position, parts },
    controls,
    pose: (value) => ({ lever: leverPose(value), cap: capPose(value) }),
    describe: (value) => `${label} : ${(value === up.value ? up : down).label}.`,
  };
}

// ── Sélecteur rotatif cranté ──────────────────────────────────────────────

export interface RotaryConfig<V extends string> {
  readonly id: string;
  readonly label: string;
  readonly position: Vec3;
  readonly choices: readonly Choice<V>[];
}

const DETENT_SPREAD = 55;
const KNOB_CENTRE: Vec3 = [0, -0.012, 0];
const TAG_RADIUS = 0.048;

export function rotarySelector<V extends string>({ id, label, position, choices }: RotaryConfig<V>): Instrument<V> {
  /** Angle (rad) du cran `index` : les crans se répartissent de part et d'autre de la verticale. */
  const detent = (index: number): number =>
    toRadians(choices.length < 2 ? 0 : -DETENT_SPREAD + (index / (choices.length - 1)) * 2 * DETENT_SPREAD);
  const pointerPose = (value: V) =>
    swing([KNOB_CENTRE[0], KNOB_CENTRE[1], 0.019], detent(Math.max(0, choices.findIndex((choice) => choice.value === value))), 0.013);

  const tags = choices.map((choice, index) => {
    const [x, y] = onCircle(detent(index), TAG_RADIUS);
    return tagPart(`tag-${choice.value}`, choice, [KNOB_CENTRE[0] + x, KNOB_CENTRE[1] + y, 0.002], 0.04);
  });
  const parts: PartSpec[] = [
    { name: 'plate', shape: { kind: 'box', size: [0.14, 0.1, 0.01] }, position: [0, 0, -0.005], material: { color: COLORS.case, finish: 'matte', face: [captionFace(label, -0.88, 0.14)] } },
    { name: 'skirt', shape: { kind: 'ring', inner: 0.022, outer: 0.027, depth: 0.01 }, position: [KNOB_CENTRE[0], KNOB_CENTRE[1], 0.005], material: { color: COLORS.metal, finish: 'metal' } },
    { name: 'knob', shape: { kind: 'cylinder', radius: 0.022, depth: 0.018 }, position: [KNOB_CENTRE[0], KNOB_CENTRE[1], 0.009], material: { color: COLORS.dark, finish: 'matte' }, control: 'next' },
    { name: 'pointer', shape: { kind: 'box', size: [0.005, 0.02, 0.004] }, ...pointerPose(choices[0].value), material: { color: COLORS.needle, finish: 'matte' }, control: 'next' },
    ...tags,
  ];
  const controls: Control[] = [
    { id: 'next', label: `${label} : choix suivant`, kind: 'selector' },
    ...choices.map<Control>((choice) => ({ id: choice.value, label: `${label} : ${choice.label}`, kind: 'button' })),
  ];

  return {
    spec: { id, label, position, parts },
    controls,
    pose: (value) => ({ pointer: pointerPose(value) }),
    describe: (value) => `${label} : ${(choices.find((choice) => choice.value === value) ?? choices[0]).label}.`,
  };
}

// ── Bouton SOS sous capot ─────────────────────────────────────────────────

/** `ready` : capot fermé · `armed` : capot levé, en attente de confirmation · `sent` : SOS envoyé au QG. */
export type SosState = 'ready' | 'armed' | 'sent';

export interface SosConfig {
  readonly id: string;
  readonly label: string;
  readonly position: Vec3;
}

const SOS_HINGE: Vec3 = [0, 0.038, 0.03];
const COVER_DROP = 0.03;
/** Capot levé presque à plat vers le pilote : son ombre ne recouvre plus le bouton. */
const COVER_OPEN = -1.5;
const BUTTON_Z = { up: 0.014, pressed: 0.01 } as const;
const BUTTON_COLORS: Readonly<Record<SosState, string>> = { ready: '#7a2018', armed: '#e04a38', sent: '#ff5a44' };
const BUTTON_GLOW: Readonly<Record<SosState, number>> = { ready: 0, armed: 0.4, sent: 1 };

const SOS_SENTENCES: Readonly<Record<SosState, string>> = {
  ready: 'capot fermé, prêt.',
  armed: 'capot levé, appuyez sur le bouton pour confirmer l’envoi.',
  sent: 'envoyé au QG, appuyez sur Annuler pour le retirer.',
};

export function sosButton({ id, label, position }: SosConfig): Instrument<SosState> {
  const parts: PartSpec[] = [
    {
      name: 'base',
      shape: { kind: 'box', size: [0.08, 0.11, 0.02] },
      position: [0, 0, -0.01],
      material: {
        color: COLORS.case,
        finish: 'matte',
        face: [
          { kind: 'text', text: 'SOS', x: 0, y: 0.86, size: 0.22, color: COLORS.danger },
          { kind: 'text', text: 'ANNULER', x: 0.3, y: -0.78, size: 0.14, color: COLORS.print },
        ],
      },
    },
    { name: 'ring', shape: { kind: 'ring', inner: 0.02, outer: 0.028, depth: 0.012 }, position: [0, 0.008, 0.006], material: { color: COLORS.metal, finish: 'metal' } },
    { name: 'button', shape: { kind: 'cylinder', radius: 0.02, depth: 0.016 }, position: [0, 0.008, BUTTON_Z.up], material: { color: BUTTON_COLORS.ready, finish: 'lit' }, control: 'press' },
    // Opaque : la scène ne vise pas les pièces `glass`, un capot en verre laisserait le clic au bouton.
    { name: 'cover', shape: { kind: 'box', size: [0.064, 0.06, 0.004] }, ...flap(SOS_HINGE, COVER_DROP, 0), material: { color: COLORS.danger, finish: 'matte' }, control: 'cover' },
    { name: 'cancel', shape: { kind: 'cylinder', radius: 0.008, depth: 0.01 }, position: [-0.015, -0.04, 0.005], material: { color: COLORS.steel, finish: 'lit' }, control: 'cancel' },
  ];
  const controls: Control[] = [
    { id: 'cover', label: 'Capot du SOS', kind: 'toggle' },
    { id: 'press', label: 'Envoyer le SOS', kind: 'button' },
    { id: 'cancel', label: 'Annuler le SOS', kind: 'button' },
  ];

  return {
    spec: { id, label, position, parts },
    controls,
    pose(state) {
      return {
        cover: flap(SOS_HINGE, COVER_DROP, state === 'ready' ? 0 : COVER_OPEN),
        button: {
          position: [0, 0.008, state === 'sent' ? BUTTON_Z.pressed : BUTTON_Z.up],
          glow: BUTTON_GLOW[state],
          color: BUTTON_COLORS[state],
        },
        cancel: state === 'sent' ? { glow: 1, color: COLORS.warn } : { glow: 0, color: COLORS.steel },
      };
    },
    describe: (state) => `${label} : ${SOS_SENTENCES[state]}`,
  };
}

// ── Bouton-poussoir ───────────────────────────────────────────────────────

export interface PushButtonConfig {
  readonly id: string;
  readonly label: string;
  readonly position: Vec3;
  /** Identifiant de la commande, portée par le bouton. */
  readonly control: string;
  /** Phrase lue pour dire ce que fait le bouton. */
  readonly sentence: string;
}

/**
 * Bouton-poussoir étiqueté, sans état à montrer : seule sa commande compte (« Poste classique »).
 * La plaque entière porte la commande, pas seulement le bouton : la cible est large et le mot,
 * écrit sur deux lignes, se lit de loin.
 */
export function pushButton({ id, label, position, control, sentence }: PushButtonConfig): Instrument<null> {
  const words = label.toUpperCase().split(' ');
  const lines = words.map<FaceMark>((text, index) => ({
    kind: 'text',
    text,
    x: 0.3,
    y: ((words.length - 1) / 2 - index) * 0.8,
    size: 0.4,
    color: COLORS.print,
  }));
  const parts: PartSpec[] = [
    { name: 'plate', shape: { kind: 'box', size: [0.13, 0.06, 0.01] }, position: [0, 0, -0.005], material: { color: COLORS.case, finish: 'matte', face: lines }, control },
    { name: 'ring', shape: { kind: 'ring', inner: 0.018, outer: 0.026, depth: 0.008 }, position: [-0.045, 0, 0.004], material: { color: COLORS.metal, finish: 'metal' } },
    { name: 'button', shape: { kind: 'cylinder', radius: 0.018, depth: 0.012 }, position: [-0.045, 0, 0.008], material: { color: COLORS.steel, finish: 'matte' }, control },
  ];
  return {
    spec: { id, label, position, parts },
    controls: [{ id: control, label, kind: 'button' }],
    pose: () => ({}),
    describe: () => `${label} : ${sentence}`,
  };
}
