/**
 * Heure du Namib vue par un écran terminal (D-022) : l'écran pré-rend une
 * variante par heure locale, le segment `hours` choisit au moment du rendu.
 */
import { NAMIB_UTC_OFFSET_HOURS } from '../domain/tasks';
import type { Segment, Variant } from './segments';

const HOUR_MS = 3_600_000;

/** Un instant où il est `hour` h au Namib, à passer aux règles du domaine qui lisent l'heure. */
export function instantAtLocalHour(hour: number): number {
  return ((((hour - NAMIB_UTC_OFFSET_HOURS) % 24) + 24) % 24) * HOUR_MS;
}

/** `14 h` */
export const hourText = (hour: number): string => `${String(hour).padStart(2, '0')} h`;

/** Segment qui rend `render(heure)` pour l'heure qu'il est au Namib. */
export function byLocalHour(render: (hour: number) => Variant): Segment {
  return { hours: Array.from({ length: 24 }, (_, hour) => render(hour)), utcOffset: NAMIB_UTC_OFFSET_HOURS };
}
