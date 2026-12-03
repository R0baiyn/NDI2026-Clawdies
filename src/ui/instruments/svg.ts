/** Création d'éléments SVG pour les instruments : le texte devient un nœud texte, jamais du HTML. */
const SVG_NS = 'http://www.w3.org/2000/svg';

export function svg(
  tag: string,
  attributes: Readonly<Record<string, string | number>> = {},
  ...children: (Node | string)[]
): SVGElement {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  element.append(...children);
  return element;
}

/** Point à `radius` du centre, `angle` degrés dans le sens horaire à partir du haut. */
export function polar(cx: number, cy: number, radius: number, angle: number): { x: number; y: number } {
  const radians = (angle * Math.PI) / 180;
  return { x: cx + radius * Math.sin(radians), y: cy - radius * Math.cos(radians) };
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

/** Arc de cercle horaire de `from` à `to` degrés (même repère que `polar`). */
export function arcPath(cx: number, cy: number, radius: number, from: number, to: number): string {
  const start = polar(cx, cy, radius, from);
  const end = polar(cx, cy, radius, to);
  const large = Math.abs(to - from) > 180 ? 1 : 0;
  return `M${round2(start.x)} ${round2(start.y)} A${radius} ${radius} 0 ${large} 1 ${round2(end.x)} ${round2(end.y)}`;
}
