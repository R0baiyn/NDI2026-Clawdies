/**
 * Les briques du casse-site sont les composants déjà affichés. Leur boîte à l'écran
 * devient une brique du terrain ; quand elle disparaît, le composant se fend.
 */
import { FIELD, type Brick } from '../domain/breakout';

export interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Briques du terrain pour les composants visibles dans `box` (le canvas plein écran). */
export function componentBricks(box: Box, nodes: readonly HTMLElement[]): Brick[] {
  if (box.width < 2 || box.height < 2) return [];
  return nodes.flatMap((node) => {
    const id = node.dataset.breakId;
    const rect = node.getBoundingClientRect();
    if (!id || rect.width < 2 || rect.height < 2) return [];
    return [
      {
        id,
        kind: 'task' as const,
        x: ((rect.left - box.left) / box.width) * FIELD,
        y: ((rect.top - box.top) / box.height) * FIELD,
        w: (rect.width / box.width) * FIELD,
        h: (rect.height / box.height) * FIELD,
        hp: 1,
        maxHp: 1,
      },
    ];
  });
}

/** Identifiants des briques présentes avant et absentes après : elles viennent de casser. */
export function brokenIds(before: readonly Brick[], after: readonly Brick[]): string[] {
  const left = new Set(after.map((brick) => brick.id));
  return before.filter((brick) => !left.has(brick.id)).map((brick) => brick.id);
}

/** Marque les composants cassés. L'identifiant vient de l'attribut, jamais d'un texte saisi. */
export function markBroken(ids: readonly string[]): void {
  for (const id of ids) {
    document.querySelector(`[data-break-id="${id}"]`)?.classList.add('is-broken');
  }
}

let returnHash = '';

/** Mémorise l'écran d'où l'on part, pour y revenir en quittant. */
export function rememberReturn(): void {
  if (location.hash !== '#reflexes') returnHash = location.hash || '#verdict';
}

/** Rend le site intact : plus rien n'est caché, le calque de jeu part. */
export function restoreSite(): void {
  document.querySelectorAll('.is-broken').forEach((node) => node.classList.remove('is-broken'));
  document.querySelector('.device')?.classList.remove('is-breaking');
}

/** Revenir à l'écran d'avant la partie, une seule fois. */
export function returnFromBreak(): void {
  const hash = returnHash;
  returnHash = '';
  if (hash && hash !== location.hash) location.hash = hash;
}
