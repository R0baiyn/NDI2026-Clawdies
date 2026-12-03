/**
 * Roulette des risques en SVG : un secteur par issue, à la taille de sa probabilité,
 * un lancer animé en CSS, le rejeu de cent raids et, dessous, la lecture en clair
 * des facteurs. Toutes les règles viennent de `domain/casino/wheel`.
 */
import { RISK_OUTCOME_LABELS, type RiskAssessment } from '../../domain/risk';
import type { Rng } from '../../domain/rng';
import { buildWheel, describeFrequencies, simulateRaids, spin, type WheelSector } from '../../domain/casino/wheel';
import { h } from '../screen';

const SVG_NS = 'http://www.w3.org/2000/svg';
const SIZE = 200;
const CENTER = SIZE / 2;
const RADIUS = 96;
/** Tours complets d'un lancer, avant de s'arrêter sur le secteur tiré. */
export const SPIN_TURNS = 4;
/** En deçà, un secteur occupe toute la roue (cercle plutôt qu'arc). */
const FULL = 1 - 1e-9;

const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 0 });

/** Point de la roue à la fraction `t` du tour, en partant du haut, sens horaire. */
function point(t: number): string {
  const angle = 2 * Math.PI * t;
  return `${(CENTER + RADIUS * Math.sin(angle)).toFixed(3)} ${(CENTER - RADIUS * Math.cos(angle)).toFixed(3)}`;
}

/** Tracé SVG d'un secteur, ou `null` pour un secteur vide. */
export function sectorPath({ start, end }: Pick<WheelSector, 'start' | 'end'>): string | null {
  const size = end - start;
  if (size <= 0) return null;
  if (size >= FULL) {
    return `M ${CENTER} ${CENTER - RADIUS} A ${RADIUS} ${RADIUS} 0 1 1 ${CENTER} ${CENTER + RADIUS} A ${RADIUS} ${RADIUS} 0 1 1 ${CENTER} ${CENTER - RADIUS} Z`;
  }
  const large = size > 0.5 ? 1 : 0;
  return `M ${CENTER} ${CENTER} L ${point(start)} A ${RADIUS} ${RADIUS} 0 ${large} 1 ${point(end)} Z`;
}

/** Rotation suivante (en degrés) qui amène le milieu du secteur sous le repère du haut. */
export function nextRotation(current: number, sector: Pick<WheelSector, 'start' | 'end'>): number {
  const target = (((-(sector.start + sector.end) / 2) * 360) % 360 + 360) % 360;
  const offset = (((target - current) % 360) + 360) % 360;
  return current + SPIN_TURNS * 360 + offset;
}

function svg(tag: string, attributes: Readonly<Record<string, string>>): SVGElement {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
}

function drawWheel(sectors: readonly WheelSector[]): SVGElement {
  const root = svg('svg', { viewBox: `0 0 ${SIZE} ${SIZE}`, class: 'wheel__disc', 'aria-hidden': 'true' });
  for (const sector of sectors) {
    const d = sectorPath(sector);
    if (d) root.append(svg('path', { d, class: `wheel__sector wheel__sector--${sector.outcome}`, 'data-outcome': sector.outcome }));
  }
  return root;
}

/** Lecture en clair : chaque issue, sa probabilité et ce qui la fait monter. */
function riskReading(assessments: readonly RiskAssessment[]): HTMLElement {
  return h(
    'dl',
    { class: 'risks', 'data-testid': 'risk-reading' },
    ...assessments.map(({ outcome, probability, factors }) =>
      h(
        'div',
        { class: 'risks__item', 'data-outcome': outcome },
        h('dt', { class: 'risks__name' }, h('span', { class: `risks__swatch wheel__sector--${outcome}`, 'aria-hidden': 'true' }), RISK_OUTCOME_LABELS[outcome]),
        h('dd', { class: 'risks__probability readout' }, percent.format(probability)),
        ...factors.map((factor) =>
          h('dd', { class: 'risks__factor', 'data-detail': '' }, `${factor.label} : +${percent.format(factor.weight)}`),
        ),
      ),
    ),
  );
}

export interface WheelViewOptions {
  readonly assessments: readonly RiskAssessment[];
  readonly rng: Rng;
  /** Appelé après chaque lancer, avec le secteur tiré. */
  readonly onSpin?: (sector: WheelSector) => void;
}

export function createWheelView({ assessments, rng, onSpin }: WheelViewOptions): HTMLElement {
  const sectors = buildWheel(assessments);
  const disc = drawWheel(sectors);
  let rotation = 0;

  const result = h('p', { class: 'wheel__result', role: 'status', 'data-testid': 'wheel-result' });
  const frequencies = h('ul', { class: 'wheel__frequencies', 'data-testid': 'wheel-frequencies' });
  const spinButton = h('button', { type: 'button', class: 'casino__button casino__button--primary', 'data-testid': 'wheel-spin' }, 'Lancer la roue');
  const replayButton = h('button', { type: 'button', class: 'casino__button', 'data-testid': 'wheel-replay' }, 'Rejouer 100 raids');

  spinButton.addEventListener('click', () => {
    const sector = spin(sectors, rng);
    rotation = nextRotation(rotation, sector);
    disc.style.setProperty('--turn', `${rotation}deg`);
    // Recréé à chaque lancer pour rejouer l'apparition différée (voir casino.css).
    result.replaceChildren(h('span', { class: 'wheel__reveal' }, `Ce raid : ${sector.label}`));
    onSpin?.(sector);
  });

  replayButton.addEventListener('click', () => {
    const lines = describeFrequencies(simulateRaids(sectors, rng));
    frequencies.replaceChildren(...lines.map((line) => h('li', {}, line)));
  });

  return h(
    'div',
    { class: 'wheel' },
    h('div', { class: 'wheel__dial' }, h('span', { class: 'wheel__pointer', 'aria-hidden': 'true' }), disc),
    result,
    h('div', { class: 'casino__actions' }, spinButton, replayButton),
    frequencies,
    h('h3', { class: 'casino__subheading' }, 'Ce qui fait monter chaque risque'),
    riskReading(assessments),
  );
}
