/**
 * Statut vu du QG : OK, RALENTI ou SILENCE, d'après le dernier signe de vie,
 * les tâches en retard et les scores aux jeux de vigilance. Sans réaction,
 * QrX16 propose de ramener l'explorateur au camp ou à l'hélisurface.
 */
import type { SharedState } from './state';
import { overdueTasks } from './tasks';

export type HqStatus = 'OK' | 'RALENTI' | 'SILENCE';

const MINUTE_MS = 60_000;

/** Sans signe de vie depuis ce délai, l'explorateur est RALENTI. */
export const SLOW_AFTER_MS = 30 * MINUTE_MS;

/** Sans signe de vie depuis ce délai, l'explorateur est en SILENCE. */
export const SILENCE_AFTER_MS = 2 * 60 * MINUTE_MS;

/** À partir de ce nombre de tâches en retard, l'explorateur est RALENTI. */
export const OVERDUE_SLOW_COUNT = 2;

/** Sous ce score (sur 100) aux réflexes ou aux cartes, l'explorateur est RALENTI. */
export const SCORE_SLOW_THRESHOLD = 50;

/** Après un SOS, délai sans réaction avant que QrX16 propose le retour. */
export const SOS_NO_REACTION_MS = 5 * MINUTE_MS;

export const RETURN_DESTINATIONS = ['camp', 'helisurface'] as const;

export interface HqReport {
  readonly status: HqStatus;
  /** Raisons lisibles du statut, vide quand tout va bien. */
  readonly reasons: readonly string[];
  /** Temps écoulé depuis le dernier signe de vie, `null` si aucun n'est connu. */
  readonly silentForMs: number | null;
}

const silenceReason = (silentForMs: number): string =>
  `Aucun signe de vie depuis ${Math.floor(silentForMs / MINUTE_MS)} min.`;

function slowReasons(state: SharedState, now: number, silentForMs: number | null): string[] {
  const reasons: string[] = [];
  if (silentForMs === null) reasons.push('Aucun signe de vie reçu.');
  else if (silentForMs >= SLOW_AFTER_MS) reasons.push(silenceReason(silentForMs));
  const overdue = overdueTasks(state, now).length;
  if (overdue >= OVERDUE_SLOW_COUNT) reasons.push(`${overdue} tâches en retard.`);
  const { reflexes, cards } = state.vigilance;
  if (reflexes !== null && reflexes < SCORE_SLOW_THRESHOLD) reasons.push(`Réflexes faibles : ${reflexes}/100.`);
  if (cards !== null && cards < SCORE_SLOW_THRESHOLD) reasons.push(`Mémoire faible : ${cards}/100.`);
  return reasons;
}

/**
 * Statut QG à l'instant `now`. SILENCE dès `SILENCE_AFTER_MS` sans signe de vie ;
 * RALENTI pour toute autre raison, y compris quand aucun signe n'a encore été reçu.
 */
export function hqReport(state: SharedState, now: number): HqReport {
  const silentForMs = state.lastSignOfLife === null ? null : Math.max(0, now - state.lastSignOfLife);
  if (silentForMs !== null && silentForMs >= SILENCE_AFTER_MS) {
    return { status: 'SILENCE', reasons: [silenceReason(silentForMs)], silentForMs };
  }
  const reasons = slowReasons(state, now, silentForMs);
  return { status: reasons.length > 0 ? 'RALENTI' : 'OK', reasons, silentForMs };
}

/**
 * Vrai quand QrX16 doit proposer le retour au camp ou à l'hélisurface :
 * l'explorateur est en SILENCE, ou un SOS reste sans réaction depuis `SOS_NO_REACTION_MS`.
 */
export function needsReturnProposal(state: SharedState, now: number): boolean {
  if (hqReport(state, now).status === 'SILENCE') return true;
  const { active, at } = state.sos;
  if (!active || at === null) return false;
  const reactedAfterSos = state.lastSignOfLife !== null && state.lastSignOfLife > at;
  return !reactedAfterSos && now - at >= SOS_NO_REACTION_MS;
}
