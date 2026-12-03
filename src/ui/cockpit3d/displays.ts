/**
 * Les écrans encastrés du tableau de bord : les panneaux HTML du poste de S023 (tâche, mission,
 * QG…) restent du vrai HTML, lisible et cliquable ; la scène dit à chaque image la
 * transformation CSS qui les plaque sur leur écran (`onDisplayMove`).
 */
import type { DisplaySlot } from './contract';

/** Pixels CSS d'un mètre d'écran : la taille de l'élément avant transformation (convention de la scène). */
export const DISPLAY_PX_PER_METER = 1000;

export interface Displays {
  /** Plaque l'élément de l'écran `display` avec cette transformation CSS. */
  move(display: string, cssTransform: string): void;
  /** Rend aux panneaux leur place dans le poste à panneaux. */
  destroy(): void;
}

/**
 * Trouve, sous `root`, le panneau de chaque écran (`[data-panel="<id de l'écran>"]`) et le
 * prépare à être plaqué ; un écran sans panneau reste vide.
 */
export function attachDisplays(root: HTMLElement, slots: readonly DisplaySlot[]): Displays {
  const elements = new Map<string, HTMLElement>();
  for (const { id, size } of slots) {
    const element = root.querySelector<HTMLElement>(`[data-panel="${CSS.escape(id)}"]`);
    if (!element) continue;
    elements.set(id, element);
    element.classList.add('cockpit3d__display');
    element.style.width = `${size[0] * DISPLAY_PX_PER_METER}px`;
    element.style.height = `${size[1] * DISPLAY_PX_PER_METER}px`;
  }
  return {
    move(display, cssTransform) {
      const element = elements.get(display);
      if (element) element.style.transform = cssTransform;
    },
    destroy() {
      for (const element of elements.values()) {
        element.classList.remove('cockpit3d__display');
        element.style.removeProperty('width');
        element.style.removeProperty('height');
        element.style.removeProperty('transform');
      }
      elements.clear();
    },
  };
}
