/**
 * Silhouette de l'explorateur, dessinée en SVG : chaque équipement de la porte de sortie
 * a son emplacement sur le corps, vert s'il est pris, rouge s'il manque, avec sa conséquence.
 * Illustration seulement (`aria-hidden`) : la liste de l'écran reste la source lisible.
 */
import type { GateCheck, GateLine } from '../domain/gate';
import type { PackItemId } from '../domain/mission';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Point du corps où se porte l'équipement, et hauteur de son étiquette à droite. */
const SPOTS: Readonly<Record<PackItemId, { readonly x: number; readonly y: number; readonly labelY: number }>> = {
  foulard: { x: 50, y: 50, labelY: 20 },
  radio: { x: 34, y: 64, labelY: 60 },
  batterie: { x: 50, y: 88, labelY: 100 },
  eau: { x: 36, y: 122, labelY: 140 },
  trousse: { x: 64, y: 122, labelY: 180 },
  position: { x: 82, y: 132, labelY: 220 },
};

const LABEL_X = 112;
const LINE_HEIGHT = 12;

/** Contour du corps : tête, buste, bras et jambes, en traits simples. */
const BODY = [
  'M50 38 L50 100',
  'M34 58 L66 58',
  'M34 58 L22 100 L18 132',
  'M66 58 L78 100 L82 132',
  'M36 100 L64 100',
  'M40 100 L36 170 L34 236',
  'M60 100 L64 170 L66 236',
].join(' ');

function svg(tag: string, attributes: Readonly<Record<string, string | number>> = {}, ...children: (Node | string)[]): SVGElement {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  element.append(...children);
  return element;
}

/** Coupe une phrase du domaine en deux lignes courtes, après « : » ou le premier point. */
export function splitReason(reason: string): string[] {
  const match = /^(.+?(?: :|\.)) (.+)$/.exec(reason);
  return match ? [match[1], match[2]] : [reason];
}

function callout(line: GateLine): SVGElement {
  const spot = SPOTS[line.id];
  const texts = line.ok ? [`${line.label} ✓`] : splitReason(line.reason ?? line.label);
  return svg(
    'g',
    { class: 'silhouette__item', 'data-item': line.id, 'data-ok': String(line.ok) },
    svg('line', { class: 'silhouette__leader', x1: spot.x, y1: spot.y, x2: LABEL_X - 4, y2: spot.labelY - 4 }),
    svg('circle', { class: 'silhouette__marker', cx: spot.x, cy: spot.y, r: 6 }),
    ...texts.map((text, index) =>
      svg('text', { class: 'silhouette__text', x: LABEL_X, y: spot.labelY + index * LINE_HEIGHT }, text),
    ),
  );
}

/** Dessine la silhouette d'après la vérification du domaine, sans recalculer de règle. */
export function silhouette(check: GateCheck): SVGElement {
  return svg(
    'svg',
    { class: 'silhouette', viewBox: '0 0 340 244', 'aria-hidden': 'true', focusable: 'false' },
    svg('circle', { class: 'silhouette__body', cx: 50, cy: 24, r: 14 }),
    svg('path', { class: 'silhouette__body', d: BODY }),
    ...check.lines.map(callout),
  );
}
