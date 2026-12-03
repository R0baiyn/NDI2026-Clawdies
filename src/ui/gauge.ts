/** Jauges du camp (énergie, eau, abri) : composant accessible, une jauge basse est annoncée. */
import { GAUGE_FULL, GAUGE_IDS, GAUGE_LOW_THRESHOLD, lowGauges, type GaugeId } from '../domain/camp';
import type { CampGauges } from '../domain/mission';
import { dial, type DialZone } from './instruments/dial';
import { h } from './screen';

export const GAUGE_LABELS: Readonly<Record<GaugeId, string>> = {
  energy: 'Énergie',
  water: 'Eau',
  shelter: 'Abri',
};

export const GAUGE_ZONES: readonly DialZone[] = [
  { from: 0, to: GAUGE_LOW_THRESHOLD, tone: 'danger', word: 'bas' },
  { from: GAUGE_LOW_THRESHOLD, to: GAUGE_FULL, tone: 'ok', word: '' },
];

/** Une jauge : petit cadran de rôle `meter`, valeur de 0 à 100, libellé lisible. */
export function gauge(label: string, value: number, low: boolean): HTMLElement {
  const element = dial({
    label,
    value,
    min: 0,
    max: GAUGE_FULL,
    zones: GAUGE_ZONES,
    format: (current) => `${current} %`,
    compact: true,
    className: 'gauge',
  });
  element.dataset.low = String(low);
  return element;
}

/** Les trois jauges du camp, suivies d'une annonce (`role="status"`) des jauges basses. */
export function campGaugesPanel(gauges: CampGauges): HTMLElement {
  const low = lowGauges(gauges);
  const announce = low.length > 0 ? `Jauge basse : ${low.map((id) => GAUGE_LABELS[id]).join(', ')}.` : '';
  return h(
    'section',
    { class: 'gauges', 'aria-label': 'Camp', 'data-testid': 'gauges' },
    ...GAUGE_IDS.map((id) => gauge(GAUGE_LABELS[id], gauges[id], low.includes(id))),
    h('p', { class: 'gauges__status', role: 'status', 'data-testid': 'gauges-status' }, announce),
  );
}
