/**
 * Contrat d'un écran web (D-014, point 4) : un fichier de `src/ui/screens/` qui exporte
 * `screen: UiScreen` apparaît tout seul dans la coque, sans toucher à un fichier central.
 */
import type { Mission } from '../domain/mission';
import type { Rng } from '../domain/rng';
import type { StateStore } from '../store/store';

/** Ce que la coque donne à chaque écran : rien d'autre n'est global. */
export interface ScreenContext {
  readonly store: StateStore;
  readonly mission: Mission;
  readonly rng: Rng;
  /** Heure courante, en millisecondes Unix. */
  readonly now: () => number;
}

export interface UiScreen {
  /** Identifiant ASCII, utilisé dans l'ancre de l'adresse (`#mission`). */
  readonly id: string;
  /** Libellé court de l'onglet et titre de l'écran. */
  readonly label: string;
  /** Rang dans la navigation, du plus petit au plus grand. */
  readonly order: number;
  /** Construit l'écran dans `root` ; renvoie le nettoyage (désabonnements, minuteurs). */
  mount(root: HTMLElement, context: ScreenContext): () => void;
}

const SCREEN_ID = /^[a-z][a-z0-9-]*$/;

/** Vrai si `value` respecte le contrat `UiScreen` (garde-fou des écrans découverts). */
export function isUiScreen(value: unknown): value is UiScreen {
  if (typeof value !== 'object' || value === null) return false;
  const { id, label, order, mount } = value as Record<string, unknown>;
  return (
    typeof id === 'string' &&
    SCREEN_ID.test(id) &&
    typeof label === 'string' &&
    Number.isFinite(order) &&
    typeof mount === 'function'
  );
}

/**
 * Crée un élément ; les enfants texte deviennent des nœuds texte (jamais du HTML interprété),
 * ce qui rend sûr l'affichage d'une saisie venue de l'état partagé.
 */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Readonly<Record<string, string>> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children);
  return element;
}
