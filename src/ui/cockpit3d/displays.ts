/**
 * Les écrans encastrés du tableau de bord : les panneaux HTML du poste de S023 (verdict, tâche,
 * QG…) restent du vrai HTML, lisible et cliquable. Chacun passe dans l'hôte de la scène, à la
 * taille de son écran (1 m = `pxPerMeter` px), et la scène dit à chaque image la transformation
 * CSS qui l'y plaque (`onDisplayMove`). Le panneau d'un écran est `[data-panel="<id de l'écran>"]`.
 */
import type { DisplaySlot } from './contract';

/** Pixels CSS d'un mètre d'écran, convention de la scène (S026). */
export const DISPLAY_PX_PER_METER = 1000;

export interface Displays {
  /** Plaque le panneau de l'écran `display` avec cette transformation CSS. */
  move(display: string, cssTransform: string): void;
  /** Rend chaque panneau à sa place dans le poste à panneaux, sans style ajouté. */
  destroy(): void;
}

interface Attached {
  readonly element: HTMLElement;
  /** Marque laissée à la place d'origine du panneau. */
  readonly anchor: Comment;
}

export function attachDisplays(
  root: HTMLElement,
  host: HTMLElement,
  slots: readonly DisplaySlot[],
  pxPerMeter: number = DISPLAY_PX_PER_METER,
): Displays {
  const sizes = new Map(slots.map(({ id, size }) => [id, size]));
  const attached = new Map<string, Attached>();
  // Ordre du document : l'ordre de lecture et de tabulation du poste est gardé.
  for (const element of root.querySelectorAll<HTMLElement>('[data-panel]')) {
    const id = element.dataset.panel ?? '';
    const size = sizes.get(id);
    if (!size || attached.has(id)) continue;
    const anchor = document.createComment(`écran ${id}`);
    element.replaceWith(anchor);
    element.classList.add('cockpit3d__display');
    element.style.width = `${size[0] * pxPerMeter}px`;
    element.style.height = `${size[1] * pxPerMeter}px`;
    host.append(element);
    attached.set(id, { element, anchor });
  }
  return {
    move(display, cssTransform) {
      const element = attached.get(display)?.element;
      if (element) element.style.transform = cssTransform;
    },
    destroy() {
      for (const { element, anchor } of attached.values()) {
        element.classList.remove('cockpit3d__display');
        element.style.removeProperty('width');
        element.style.removeProperty('height');
        element.style.removeProperty('transform');
        for (const name of ['class', 'style']) if (!element.getAttribute(name)) element.removeAttribute(name);
        anchor.replaceWith(element);
      }
      attached.clear();
    },
  };
}
