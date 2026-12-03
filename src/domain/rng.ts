/**
 * Source de hasard injectable : un flottant dans [0, 1).
 * Le domaine ne tire jamais au sort lui-même, il reçoit un `Rng` en paramètre
 * (testable, rejouable, et sans `Math.random()` que SonarCloud signale).
 */
export type Rng = () => number;

const UINT32_RANGE = 2 ** 32;

/** Hasard réel, fourni par le navigateur ou Node. À brancher au point d'entrée. */
export const cryptoRng: Rng = () => {
  const [value = 0] = crypto.getRandomValues(new Uint32Array(1));
  return value / UINT32_RANGE;
};

/** Entier tiré entre `min` et `max`, bornes incluses. */
export function randomInt(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}
