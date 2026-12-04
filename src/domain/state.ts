/**
 * État partagé entre le web et le terminal (D-014, point 1) : un petit objet
 * JSON, à deux niveaux au plus, stocké tel quel par le serveur. Les heures
 * sont des millisecondes depuis l'époque Unix, fournies par l'appelant.
 */
import { ALERT_IDS, TASK_IDS, VALUE_TASK_IDS } from './mission';

export const OUTING_DURATIONS = ['2h', 'demi-journee', '4j'] as const;
export const OUTING_MODES = ['pied', 'qrx16'] as const;

export type OutingDuration = (typeof OUTING_DURATIONS)[number];
export type OutingMode = (typeof OUTING_MODES)[number];

export interface Outing {
  active: boolean;
  /** Vide tant qu'aucune sortie n'a été annoncée. */
  duration: OutingDuration | '';
  mode: OutingMode | '';
  startedAt: number | null;
}

export interface SharedState {
  /** Tâches faites, par identifiant de tâche. */
  tasksDone: Record<string, boolean>;
  /** Valeurs relevées, par identifiant de tâche à preuve `value`. */
  taskValues: Record<string, number | null>;
  /** Alertes acquittées, par identifiant d'alerte. */
  alertsAcknowledged: Record<string, boolean>;
  outing: Outing;
  /** Dernier message du QG, 60 caractères au plus. */
  hqMessage: string;
  sos: { active: boolean; at: number | null };
  /** Meilleurs scores aux jeux de vigilance, sur 100. */
  vigilance: { reflexes: number | null; cards: number | null };
  /** Heure de la dernière action de l'explorateur. */
  lastSignOfLife: number | null;
  /**
   * Position partagée avec le QG, seulement avec l'accord de l'explorateur (D-035), en
   * centièmes de degré (environ 1 km) : `null` tant qu'elle n'est pas partagée.
   */
  position: { lat100: number | null; lon100: number | null; at: number | null };
}

function recordOf<T>(ids: readonly string[], value: T): Record<string, T> {
  return Object.fromEntries(ids.map((id) => [id, value]));
}

export function initialState(): SharedState {
  return {
    tasksDone: recordOf(TASK_IDS, false),
    taskValues: recordOf<number | null>(VALUE_TASK_IDS, null),
    alertsAcknowledged: recordOf(ALERT_IDS, false),
    outing: { active: false, duration: '', mode: '', startedAt: null },
    hqMessage: '',
    sos: { active: false, at: null },
    vigilance: { reflexes: null, cards: null },
    lastSignOfLife: null,
    position: { lat100: null, lon100: null, at: null },
  };
}

type Guard = (value: unknown) => boolean;

const isBoolean: Guard = (value) => typeof value === 'boolean';
const isNullableNumber: Guard = (value) => value === null || Number.isFinite(value);
const isOneOf =
  (allowed: readonly string[]): Guard =>
  (value) =>
    typeof value === 'string' && allowed.includes(value);

/** Vrai si `value` est un objet qui a exactement ces clés, chacune validée par son garde. */
function hasShape(value: unknown, guards: Record<string, Guard>): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  const entries = Object.entries(guards);
  return (
    keys.length === entries.length &&
    entries.every(([key, guard]) => Object.hasOwn(value, key) && guard((value as Record<string, unknown>)[key]))
  );
}

const recordGuard =
  (ids: readonly string[], guard: Guard): Guard =>
  (value) =>
    hasShape(value, recordOf(ids, guard));

const SHARED_STATE_SHAPE: Record<string, Guard> = {
  tasksDone: recordGuard(TASK_IDS, isBoolean),
  taskValues: recordGuard(VALUE_TASK_IDS, isNullableNumber),
  alertsAcknowledged: recordGuard(ALERT_IDS, isBoolean),
  outing: (value) =>
    hasShape(value, {
      active: isBoolean,
      duration: isOneOf(['', ...OUTING_DURATIONS]),
      mode: isOneOf(['', ...OUTING_MODES]),
      startedAt: isNullableNumber,
    }),
  hqMessage: (value) => typeof value === 'string',
  sos: (value) => hasShape(value, { active: isBoolean, at: isNullableNumber }),
  vigilance: (value) => hasShape(value, { reflexes: isNullableNumber, cards: isNullableNumber }),
  lastSignOfLife: isNullableNumber,
  position: (value) => hasShape(value, { lat100: isNullableNumber, lon100: isNullableNumber, at: isNullableNumber }),
};

/** Vrai si `value` a exactement la forme d'un `SharedState` (aucune clé en plus ni en moins). */
export function isSharedState(value: unknown): value is SharedState {
  return hasShape(value, SHARED_STATE_SHAPE);
}
