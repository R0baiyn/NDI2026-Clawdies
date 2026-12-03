/**
 * Mode d'affichage de la coque. La nuit et quand la vigilance baisse, l'écran
 * montre moins d'éléments, plus gros (PLAN.md « Coque smartphone »).
 */
import type { SharedState } from '../domain/state';
import { SCORE_SLOW_THRESHOLD } from '../domain/vigilance';

export type UiMode = 'day' | 'night' | 'fatigue';

/** Coucher et lever du soleil dans le Namib, arrondis à l'heure. */
export const NIGHT_START_HOUR = 19;
export const NIGHT_END_HOUR = 6;
/** Sous ce score de vigilance (sur 100), le QG voit l'explorateur RALENTI : la coque passe en fatigue. */
export const FATIGUE_THRESHOLD = SCORE_SLOW_THRESHOLD;

export const MODE_LABELS: Readonly<Record<UiMode, string>> = {
  day: 'Jour',
  night: 'Nuit',
  fatigue: 'Fatigue',
};

/** Choisit le mode d'après l'heure locale (0 à 23) et le plus faible score de vigilance connu. */
export function chooseMode(hour: number, vigilance: SharedState['vigilance']): UiMode {
  const scores = [vigilance.reflexes, vigilance.cards].filter((score) => score !== null);
  if (scores.length > 0 && Math.min(...scores) < FATIGUE_THRESHOLD) return 'fatigue';
  return hour >= NIGHT_START_HOUR || hour < NIGHT_END_HOUR ? 'night' : 'day';
}
