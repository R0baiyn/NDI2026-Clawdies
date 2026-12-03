/**
 * Compas : une rose des vents et une aiguille vers un cap, avec la distance écrite.
 * Le cap et la distance se calculent depuis deux points GPS du domaine, rien n'est inventé.
 */
import type { GeoPoint } from '../../domain/mission';
import { frNumber } from '../../domain/risk';
import { toLocal } from '../../domain/track';
import { h } from '../screen';
import '../styles/instruments.css';
import { polar, svg } from './svg';

export interface Bearing {
  /** Cap en degrés, 0 au nord, sens horaire, de 0 inclus à 360 exclu. */
  readonly heading: number;
  readonly distanceKm: number;
}

const CARDINALS = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'] as const;

/** Cap et distance de `from` vers `to` (projection locale du domaine). */
export function bearingTo(from: GeoPoint, to: GeoPoint): Bearing {
  const { x, z } = toLocal(from, to);
  const heading = (Math.atan2(x, -z) * 180) / Math.PI;
  return { heading: (heading + 360) % 360, distanceKm: Math.hypot(x, z) };
}

/** Point le plus éloigné de `origin` dans `trace`, ou `undefined` si la trace est vide. */
export function farthestPoint(origin: GeoPoint, trace: readonly GeoPoint[]): GeoPoint | undefined {
  let best: GeoPoint | undefined;
  let bestKm = -1;
  for (const point of trace) {
    const { distanceKm } = bearingTo(origin, point);
    if (distanceKm > bestKm) {
      best = point;
      bestKm = distanceKm;
    }
  }
  return best;
}

/** Nom du point cardinal le plus proche du cap (`est`, `sud-ouest`…). */
export function cardinal(heading: number): string {
  return CARDINALS[Math.round((((heading % 360) + 360) % 360) / 45) % CARDINALS.length];
}

const CENTRE = 100;
const RING_RADIUS = 84;
const LETTERS: readonly (readonly [string, number])[] = [
  ['N', 0],
  ['E', 90],
  ['S', 180],
  ['O', 270],
];

function rose(heading: number): SVGElement {
  const ticks = Array.from({ length: 16 }, (_, index) => {
    const angle = index * 22.5;
    const outer = polar(CENTRE, CENTRE, RING_RADIUS, angle);
    const inner = polar(CENTRE, CENTRE, RING_RADIUS - (index % 4 === 0 ? 14 : 8), angle);
    return svg('line', { class: 'compass__tick', x1: outer.x, y1: outer.y, x2: inner.x, y2: inner.y });
  });
  const letters = LETTERS.map(([letter, angle]) => {
    const spot = polar(CENTRE, CENTRE, RING_RADIUS - 26, angle);
    return svg('text', { class: 'compass__letter', x: spot.x, y: spot.y, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, letter);
  });
  const needle = svg(
    'g',
    { class: 'compass__needle', 'data-angle': Math.round(heading), style: `--angle:${heading}deg` },
    svg('path', { class: 'compass__point', d: 'M100 28 L108 100 L92 100 Z' }),
    svg('path', { class: 'compass__tail', d: 'M100 172 L108 100 L92 100 Z' }),
  );
  return svg(
    'svg',
    { class: 'compass__face', viewBox: '0 0 200 200', 'aria-hidden': 'true', focusable: 'false' },
    svg('circle', { class: 'compass__ring', cx: CENTRE, cy: CENTRE, r: RING_RADIUS }),
    ...ticks,
    ...letters,
    needle,
    svg('circle', { class: 'compass__hub', cx: CENTRE, cy: CENTRE, r: 6 }),
  );
}

export function compass(label: string, { heading, distanceKm }: Bearing): HTMLElement {
  const km = frNumber(Math.round(distanceKm * 10) / 10);
  const readout = `Cap ${Math.round(heading)}° ${cardinal(heading)} · ${km} km`;
  return h(
    'div',
    { class: 'compass', role: 'group', 'aria-label': label },
    rose(heading),
    h('span', { class: 'compass__label label' }, label),
    h('span', { class: 'compass__readout readout' }, readout),
  );
}
