/** Jauges du camp (énergie, eau, abri) : composant accessible, une jauge basse est annoncée. */
import { GAUGE_IDS, lowGauges, type GaugeId } from '../domain/camp';
import type { CampGauges } from '../domain/mission';
import { h } from './screen';

export const GAUGE_LABELS: Readonly<Record<GaugeId, string>> = {
  energy: 'Énergie',
  water: 'Eau',
  shelter: 'Abri',
};

/** Une jauge : rôle `meter`, valeur de 0 à 100, libellé lisible. */
export function gauge(label: string, value: number, low: boolean): HTMLElement {
  const bar = h('span', { class: 'gauge__bar', 'aria-hidden': 'true' });
  bar.style.setProperty('--level', `${value}%`);
  return h(
    'div',
    {
      class: 'gauge',
      role: 'meter',
      'aria-label': label,
      'aria-valuemin': '0',
      'aria-valuemax': '100',
      'aria-valuenow': String(value),
      'aria-valuetext': `${value} %${low ? ', bas' : ''}`,
      'data-low': String(low),
    },
    h('span', { class: 'gauge__label label' }, label),
    h('span', { class: 'gauge__value readout' }, `${value} %`),
    bar,
  );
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
