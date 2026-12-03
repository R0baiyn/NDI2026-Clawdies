/**
 * Cadran à aiguille en SVG : une valeur entre deux bornes, des zones (vert, ocre, rouge)
 * dont chacune porte un mot, et la valeur écrite en toutes lettres. Le cadran est un
 * `meter` : il se lit au lecteur d'écran comme à l'œil, sans que la couleur porte seule le sens.
 */
import { h } from '../screen';
import '../styles/instruments.css';
import { arcPath, polar, svg } from './svg';

export type Tone = 'ok' | 'warn' | 'danger';

export interface DialZone {
  readonly from: number;
  readonly to: number;
  readonly tone: Tone;
  /** Mot qui double la couleur ; vide si la zone n'a pas besoin d'être nommée. */
  readonly word: string;
  /** Vrai si `to` appartient à la zone (par défaut, `to` ouvre la zone suivante). */
  readonly inclusive?: boolean;
}

export interface DialOptions {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly zones: readonly DialZone[];
  /** Texte de la valeur (`23 %`) ; le nombre brut par défaut. */
  readonly format?: (value: number) => string;
  /** Cadran réduit : pas de mot de zone écrit, pensé pour une rangée de jauges. */
  readonly compact?: boolean;
  /** Classe supplémentaire de l'élément racine. */
  readonly className?: string;
}

/** Balayage de l'aiguille, en degrés de part et d'autre de la verticale. */
export const SWEEP = 110;
const CENTRE = 100;
const ARC_RADIUS = 78;
const TICK_COUNT = 10;

const clamp = (value: number, min: number, max: number): number =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;

/** Zone qui contient `value` (borne haute incluse pour la dernière zone). */
export function zoneAt(zones: readonly DialZone[], value: number): DialZone | undefined {
  const inside = (zone: DialZone): boolean => value >= zone.from && (zone.inclusive ? value <= zone.to : value < zone.to);
  return zones.find(inside) ?? zones.find((zone) => value === zone.to);
}

/** Angle de l'aiguille pour `value`, borné à la graduation. */
export function needleAngle(value: number, min: number, max: number): number {
  const fraction = max > min ? (clamp(value, min, max) - min) / (max - min) : 0;
  return -SWEEP + fraction * 2 * SWEEP;
}

function face({ min, max, zones }: DialOptions, angle: number): SVGElement {
  const angleOf = (value: number): number => needleAngle(value, min, max);
  const arcs = zones.map((zone) =>
    svg('path', {
      class: `dial__zone dial__zone--${zone.tone}`,
      d: arcPath(CENTRE, CENTRE, ARC_RADIUS, angleOf(zone.from), angleOf(zone.to)),
    }),
  );
  const ticks = Array.from({ length: TICK_COUNT + 1 }, (_, index) => {
    const tickAngle = -SWEEP + (index / TICK_COUNT) * 2 * SWEEP;
    const outer = polar(CENTRE, CENTRE, ARC_RADIUS - 11, tickAngle);
    const inner = polar(CENTRE, CENTRE, ARC_RADIUS - (index % 5 === 0 ? 24 : 18), tickAngle);
    return svg('line', { class: 'dial__tick', x1: outer.x, y1: outer.y, x2: inner.x, y2: inner.y });
  });
  const needle = svg(
    'g',
    { class: 'dial__needle', 'data-angle': Math.round(angle), style: `--angle:${angle}deg` },
    svg('line', { class: 'dial__hand', x1: CENTRE, y1: CENTRE + 10, x2: CENTRE, y2: 34 }),
  );
  return svg(
    'svg',
    { class: 'dial__face', viewBox: '0 0 200 130', 'aria-hidden': 'true', focusable: 'false' },
    ...arcs,
    ...ticks,
    needle,
    svg('circle', { class: 'dial__hub', cx: CENTRE, cy: CENTRE, r: 7 }),
  );
}

export function dial(options: DialOptions): HTMLElement {
  const { label, min, max, zones, compact = false, className = '' } = options;
  const value = clamp(options.value, min, max);
  const zone = zoneAt(zones, value);
  const text = (options.format ?? String)(value);
  const spoken = zone?.word ? `${text}, ${zone.word}` : text;
  const classes = ['dial', compact ? 'dial--compact' : '', className].filter(Boolean).join(' ');
  return h(
    'div',
    {
      class: classes,
      role: 'meter',
      'aria-label': label,
      'aria-valuemin': String(min),
      'aria-valuemax': String(max),
      'aria-valuenow': String(value),
      'aria-valuetext': spoken,
      'data-tone': zone?.tone ?? 'ok',
    },
    face(options, needleAngle(value, min, max)),
    h('span', { class: 'dial__label label' }, label),
    h('span', { class: 'dial__value readout' }, text),
    !compact && zone?.word ? h('span', { class: 'dial__word' }, zone.word) : '',
  );
}
