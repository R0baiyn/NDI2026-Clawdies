/**
 * Icônes des onglets de la barre du bas : un trait simple, décoratif (le libellé dit tout).
 * Un onglet sans icône connue n'en affiche pas.
 */
const SVG_NS = 'http://www.w3.org/2000/svg';

/** Tracés sur une grille de 24 × 24, en trait de 2. */
const PATHS: Readonly<Record<string, string>> = {
  verdict: 'M4 16a8 8 0 0 1 16 0M12 16l4-5M3 20h18',
  porte: 'M6 8h12l1 12H5zM9 8V6a3 3 0 0 1 6 0v2M9 14l2 2 4-4',
  qg: 'M12 12v9M8 21h8M8.5 8.5a5 5 0 0 1 7 0M5.5 5.5a9 9 0 0 1 13 0M12 12h.01',
  carte: 'M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  plus: 'M5 12h.01M12 12h.01M19 12h.01',
};

export function tabIcon(id: string): SVGSVGElement | null {
  const d = PATHS[id];
  if (!d) return null;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'tab-icon');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', d);
  svg.append(path);
  return svg;
}
