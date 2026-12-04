/**
 * Actions qui modifient l'état partagé (D-014, point 2) : une table de données
 * pures, relue à l'identique par le serveur PHP. Chaque action associe un
 * chemin `POST` à des clés d'état en chemin pointé ; `{id}` dans une clé est
 * remplacé par le paramètre du chemin, lui-même pris dans une liste blanche.
 */
import { ALERT_IDS, TASK_IDS, VALUE_TASK_IDS } from './mission';
import { OUTING_DURATIONS, OUTING_MODES, type SharedState } from './state';

/** D'où vient la valeur écrite dans une clé d'état. */
export type ValueSource =
  /** Une constante. */
  | { readonly const: boolean | null }
  /** L'heure de la requête (`now`). */
  | { readonly now: true }
  /** Un champ du corps, pris dans une liste blanche. */
  | { readonly field: string; readonly values: readonly string[] }
  /** Un champ du corps, entier entre deux bornes incluses. */
  | { readonly field: string; readonly min: number; readonly max: number }
  /** Un champ du corps, texte nettoyé des caractères de contrôle. */
  | { readonly field: string; readonly maxLength: number };

export interface ActionSpec {
  readonly method: 'POST';
  /** Chemin, avec au plus un paramètre `{id}`. */
  readonly path: string;
  /** Valeurs permises pour chaque paramètre du chemin. */
  readonly params: Readonly<Record<string, readonly string[]>>;
  /** Clé d'état en chemin pointé → source de la valeur. */
  readonly set: Readonly<Record<string, ValueSource>>;
}

export const HQ_MESSAGE_MAX_LENGTH = 60;
export const TASK_VALUE_MAX = 9999;
export const SCORE_MAX = 100;
/** Bornes de la position partagée, en centièmes de degré. */
export const LAT100_MAX = 9000;
export const LON100_MAX = 18000;

const NOW = { now: true } as const;
const score = { field: 'score', min: 0, max: SCORE_MAX } as const;

export const ACTIONS: Readonly<Record<string, ActionSpec>> = {
  taskDone: {
    method: 'POST',
    path: '/taches/{id}/fait',
    params: { id: TASK_IDS },
    set: { 'tasksDone.{id}': { const: true } },
  },
  taskUndone: {
    method: 'POST',
    path: '/taches/{id}/defait',
    params: { id: TASK_IDS },
    set: { 'tasksDone.{id}': { const: false } },
  },
  taskValue: {
    method: 'POST',
    path: '/taches/{id}/valeur',
    params: { id: VALUE_TASK_IDS },
    set: {
      'taskValues.{id}': { field: 'valeur', min: 0, max: TASK_VALUE_MAX },
      'tasksDone.{id}': { const: true },
    },
  },
  alertAcknowledge: {
    method: 'POST',
    path: '/alertes/{id}/acquitter',
    params: { id: ALERT_IDS },
    set: { 'alertsAcknowledged.{id}': { const: true } },
  },
  outingStart: {
    method: 'POST',
    path: '/sortie/depart',
    params: {},
    set: {
      'outing.active': { const: true },
      'outing.duration': { field: 'duree', values: OUTING_DURATIONS },
      'outing.mode': { field: 'mode', values: OUTING_MODES },
      'outing.startedAt': NOW,
    },
  },
  outingEnd: {
    method: 'POST',
    path: '/sortie/retour',
    params: {},
    set: { 'outing.active': { const: false } },
  },
  hqMessage: {
    method: 'POST',
    path: '/qg/message',
    params: {},
    set: { hqMessage: { field: 'texte', maxLength: HQ_MESSAGE_MAX_LENGTH } },
  },
  /** Ne change aucune clé : applyAction pose quand même le signe de vie. */
  signOfLife: {
    method: 'POST',
    path: '/qg/signe',
    params: {},
    set: {},
  },
  sos: {
    method: 'POST',
    path: '/sos',
    params: {},
    set: { 'sos.active': { const: true }, 'sos.at': NOW },
  },
  sosCancel: {
    method: 'POST',
    path: '/sos/annuler',
    params: {},
    set: { 'sos.active': { const: false } },
  },
  positionShare: {
    method: 'POST',
    path: '/qg/position',
    params: {},
    set: {
      'position.lat100': { field: 'lat', min: -LAT100_MAX, max: LAT100_MAX },
      'position.lon100': { field: 'lon', min: -LON100_MAX, max: LON100_MAX },
      'position.at': NOW,
    },
  },
  positionStop: {
    method: 'POST',
    path: '/qg/position/retirer',
    params: {},
    set: { 'position.lat100': { const: null }, 'position.lon100': { const: null }, 'position.at': { const: null } },
  },
  reflexesScore: {
    method: 'POST',
    path: '/vigilance/reflexes',
    params: {},
    set: { 'vigilance.reflexes': score },
  },
  cardsScore: {
    method: 'POST',
    path: '/vigilance/cartes',
    params: {},
    set: { 'vigilance.cards': score },
  },
};

export interface ActionRequest {
  readonly method: string;
  readonly path: string;
  /** Champs reçus : texte d'un formulaire (`curl -d`) ou valeurs JSON. */
  readonly body: Readonly<Record<string, unknown>>;
}

export type ActionResult = { readonly ok: true; readonly state: SharedState } | { readonly ok: false; readonly error: string };

type Resolved = { readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly error: string };

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

/** Retire les caractères de contrôle (C0, DEL, C1) d'un texte reçu. */
export function stripControlChars(text: string): string {
  return [...text]
    .filter((char) => {
      const code = char.codePointAt(0) ?? 0;
      return code >= 0x20 && (code < 0x7f || code > 0x9f);
    })
    .join('');
}

const INTEGER = /^-?\d{1,9}$/;

function toInteger(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isInteger(raw) ? raw : null;
  return typeof raw === 'string' && INTEGER.test(raw) ? Number(raw) : null;
}

function resolveValue(source: ValueSource, body: ActionRequest['body'], now: number): Resolved {
  if ('const' in source) return { ok: true, value: source.const };
  if ('now' in source) return { ok: true, value: now };
  const raw = body[source.field];
  if (raw === undefined) return fail(`Champ manquant : ${source.field}.`);
  if ('values' in source) {
    return typeof raw === 'string' && source.values.includes(raw)
      ? { ok: true, value: raw }
      : fail(`Valeur non permise pour ${source.field} : ${source.values.join(', ')}.`);
  }
  if ('min' in source) {
    const value = toInteger(raw);
    return value !== null && value >= source.min && value <= source.max
      ? { ok: true, value }
      : fail(`${source.field} doit être un entier entre ${source.min} et ${source.max}.`);
  }
  const text = typeof raw === 'string' ? stripControlChars(raw).trim() : null;
  return text !== null && [...text].length <= source.maxLength
    ? { ok: true, value: text }
    : fail(`${source.field} doit être un texte de ${source.maxLength} caractères au plus.`);
}

const PARAM = /^\{(\w+)\}$/;

/** Paramètres du chemin si `path` suit le modèle `template`, sinon `null`. */
function matchPath(template: string, path: string): Record<string, string> | null {
  const expected = template.split('/');
  const actual = path.split('/');
  if (expected.length !== actual.length) return null;
  const params: Record<string, string> = {};
  for (const [index, segment] of expected.entries()) {
    const name = PARAM.exec(segment)?.[1];
    const value = actual[index] ?? '';
    if (name) params[name] = value;
    else if (segment !== value) return null;
  }
  return params;
}

/** Écrit `value` à la clé pointée `key`, seulement si cette clé existe déjà. */
function writeKey(state: SharedState, key: string, value: unknown): boolean {
  const parts = key.split('.');
  const last = parts.pop() ?? '';
  let target: unknown = state;
  for (const part of parts) {
    target = typeof target === 'object' && target !== null ? (target as Record<string, unknown>)[part] : undefined;
  }
  if (typeof target !== 'object' || target === null || !Object.hasOwn(target, last)) return false;
  (target as Record<string, unknown>)[last] = value;
  return true;
}

/**
 * Applique une requête à l'état, sans le modifier : renvoie le nouvel état
 * (dernier signe de vie mis à `now`) ou une erreur lisible.
 */
export function applyAction(
  state: SharedState,
  request: ActionRequest,
  now: number,
  actions: Readonly<Record<string, ActionSpec>> = ACTIONS,
): ActionResult {
  const path = request.path.length > 1 && request.path.endsWith('/') ? request.path.slice(0, -1) : request.path;
  for (const spec of Object.values(actions)) {
    const params = matchPath(spec.path, path);
    if (!params) continue;
    if (request.method !== spec.method) return fail(`Méthode non permise : utiliser ${spec.method}.`);
    for (const [name, value] of Object.entries(params)) {
      if (!spec.params[name]?.includes(value)) return fail(`Paramètre ${name} inconnu.`);
    }
    return applySpec(state, spec, params, request.body, now);
  }
  return fail('Chemin inconnu.');
}

function applySpec(
  state: SharedState,
  spec: ActionSpec,
  params: Record<string, string>,
  body: ActionRequest['body'],
  now: number,
): ActionResult {
  const next = structuredClone(state);
  for (const [template, source] of Object.entries(spec.set)) {
    const resolved = resolveValue(source, body, now);
    if (!resolved.ok) return resolved;
    const key = template.replace(/\{(\w+)\}/g, (_, name: string) => params[name] ?? '');
    if (!writeKey(next, key, resolved.value)) return fail(`Clé d'état inconnue : ${key}.`);
  }
  next.lastSignOfLife = now;
  return { ok: true, state: next };
}
