/**
 * Statut vu du QG (`curl ADRESSE/statut/`) : OK, RALENTI ou SILENCE, dernier
 * signe de vie, scores de vigilance, tâches en retard et alertes actives à
 * l'heure du Namib, SOS et message du QG. Tout est pré-rendu par les règles
 * du domaine (`hqReport`, `overdueTasks`, `activeAlerts`) pour chaque heure
 * locale (D-022) et chaque palier d'âge, de score et de tâches en retard.
 */
import { HQ_MESSAGE_MAX_LENGTH } from '../../domain/actions';
import { activeAlerts } from '../../domain/alerts';
import { MISSION } from '../../domain/mission';
import { initialState } from '../../domain/state';
import { overdueTasks, TASK_DUE_HOUR } from '../../domain/tasks';
import { hqReport, OVERDUE_SLOW_COUNT, SCORE_SLOW_THRESHOLD, SILENCE_AFTER_MS, SLOW_AFTER_MS, type HqStatus } from '../../domain/vigilance';
import { byLocalHour, hourText, instantAtLocalHour } from '../clock';
import { duneRule } from '../art';
import { block, paint, type Color } from '../layout';
import { baseLine, footer } from '../nav';
import { collapse, type Segment, type TermScreen, type Variant } from '../segments';

const MINUTE_MS = 60_000;
/** Un âge négatif (horloges décalées) compte comme un signe de vie à l'instant. */
const ANY_AGE = Number.MIN_SAFE_INTEGER;

const HEADING = `STATUT VU DU QG ${MISSION.hq.toUpperCase()}`;
const STATUS_COLORS: Readonly<Record<HqStatus, Color>> = { OK: 'green', RALENTI: 'yellow', SILENCE: 'red' };

type Score = number | null;

/** Paliers d'un score qui changent le statut : non joué, sous le seuil, au-dessus. */
const SCORE_STEPS: readonly number[] = [0, SCORE_SLOW_THRESHOLD];
/** Paliers d'âge du dernier signe de vie qui changent le statut. */
const SILENCE_STEPS: readonly number[] = [0, SLOW_AFTER_MS, SILENCE_AFTER_MS];

/** Tâches qui seraient en retard à `hour` h au Namib si elles n'étaient pas faites. */
const dueAt = (hour: number): string[] => overdueTasks(initialState(), instantAtLocalHour(hour)).map((task) => task.id);

/** Statut de `hqReport` à l'instant `now`, quand seules les tâches `late` restent à faire. */
function statusText(now: number, late: readonly string[], silentForMs: number | null, reflexes: Score, cards: Score): string {
  const state = initialState();
  for (const id of Object.keys(state.tasksDone)) state.tasksDone[id] = !late.includes(id);
  state.lastSignOfLife = silentForMs === null ? null : now - silentForMs;
  state.vigilance = { reflexes, cards };
  const { status } = hqReport(state, now);
  return paint(` ${status} `, STATUS_COLORS[status]);
}

function byScore(key: string, render: (score: Score) => Variant): Variant {
  return collapse({ range: key, steps: SCORE_STEPS.map((score) => ({ atLeast: score, show: render(score) })), otherwise: render(null) });
}

/**
 * Variante selon les tâches en retard à `hour` : la première pas faite, puis
 * la suivante, jusqu'à `OVERDUE_SLOW_COUNT` (au-delà, le compte ne change plus le statut).
 */
function byLateTasks(hour: number, render: (late: readonly string[]) => Variant, late: readonly string[] = []): Variant {
  if (late.length === OVERDUE_SLOW_COUNT) return render(late);
  const cases = Object.fromEntries(
    dueAt(hour)
      .filter((id) => !late.includes(id))
      .map((id) => [id, byLateTasks(hour, render, [...late, id])]),
  );
  return collapse({ first: 'tasksDone', equals: false, cases, otherwise: render(late) });
}

/** Statut QG quand il est `hour` h au Namib : âge × tâches en retard × réflexes × cartes. */
export function statusAt(hour: number): Variant {
  const now = instantAtLocalHour(hour);
  const byAge = (silentForMs: number | null) =>
    byLateTasks(hour, (late) =>
      byScore('vigilance.reflexes', (reflexes) => byScore('vigilance.cards', (cards) => statusText(now, late, silentForMs, reflexes, cards))),
    );
  return collapse({
    age: 'lastSignOfLife',
    steps: SILENCE_STEPS.map((ms, index) => ({ atLeast: index === 0 ? ANY_AGE : ms, show: byAge(ms) })),
    otherwise: byAge(null),
  });
}

/** Tâches en retard à `hour` h, chacune effacée dès qu'elle est faite ; « aucune » sinon. */
function lateList(hour: number): Segment[] {
  const due = dueAt(hour);
  const titles = Object.fromEntries(MISSION.tasks.map((task) => [task.id, task.title]));
  return [
    { text: `Tâches en retard à ${hourText(hour)} :\n` },
    { first: 'tasksDone', equals: false, cases: Object.fromEntries(due.map((id) => [id, ''])), otherwise: '  aucune\n' },
    ...due.map((id): Segment => ({
      match: `tasksDone.${id}`,
      cases: { true: '' },
      otherwise: `  - ${titles[id]} (à faire avant ${TASK_DUE_HOUR[id]} h)\n`,
    })),
  ];
}

/** Alertes actives à `hour` h (`activeAlerts`), chacune avec la commande qui l'acquitte ; « aucune » sinon. */
function alertList(hour: number): Segment[] {
  const active = activeAlerts(initialState(), instantAtLocalHour(hour));
  return [
    { text: `Alertes actives à ${hourText(hour)} :\n` },
    { first: 'alertsAcknowledged', equals: false, cases: Object.fromEntries(active.map((alert) => [alert.id, ''])), otherwise: '  aucune\n' },
    ...active.map((alert): Segment => ({
      match: `alertsAcknowledged.${alert.id}`,
      cases: { true: '' },
      otherwise: block([
        `  ${paint(alert.title.toUpperCase(), 'red')}, signalé par ${alert.source} : ${alert.action}`,
        `    curl -X POST \${B}alertes/${alert.id}/acquitter/`,
      ]),
    })),
  ];
}

const LAST_SIGN_STEPS: readonly [number, string][] = [
  [ANY_AGE, "à l'instant"],
  [MINUTE_MS, "il y a plus d'une minute"],
  [5 * MINUTE_MS, 'il y a plus de 5 min'],
  [15 * MINUTE_MS, 'il y a plus de 15 min'],
  [SLOW_AFTER_MS, 'il y a plus de 30 min'],
  [60 * MINUTE_MS, "il y a plus d'une heure"],
  [SILENCE_AFTER_MS, 'il y a plus de 2 h'],
];

function scoreLine(label: string, key: string): Segment[] {
  return [
    { text: `  ${label} : ` },
    {
      range: key,
      steps: [
        { atLeast: 0, show: [{ insert: key, width: 3 }, { text: paint(`/100 (sous ${SCORE_SLOW_THRESHOLD} : RALENTI)`, 'red') }] },
        { atLeast: SCORE_SLOW_THRESHOLD, show: [{ insert: key, width: 3 }, { text: '/100' }] },
      ],
      otherwise: 'pas encore joué',
    },
    { text: '\n' },
  ];
}

export const screen: TermScreen = {
  path: '/statut',
  title: 'Statut vu du QG',
  segments: [
    { text: `${duneRule()}
${paint(HEADING, 'bold')}  ` },
    byLocalHour(statusAt),
    byLocalHour((hour) => `  à ${hourText(hour)}, heure du Namib (UTC+2)\n\n`),
    ...baseLine(),
    { text: 'Dernier signe de vie : ' },
    {
      age: 'lastSignOfLife',
      steps: LAST_SIGN_STEPS.map(([atLeast, text]) => ({ atLeast, show: text })),
      otherwise: 'aucun reçu',
    },
    { text: `\n  (RALENTI après ${SLOW_AFTER_MS / MINUTE_MS} min sans signe, SILENCE après ${SILENCE_AFTER_MS / 3_600_000} h)\n\n` },
    { text: 'Vigilance\n' },
    ...scoreLine('Réflexes', 'vigilance.reflexes'),
    ...scoreLine('Cartes  ', 'vigilance.cards'),
    { text: '\n' },
    byLocalHour((hour) => [...lateList(hour), { text: '\n' }, ...alertList(hour), { text: '\n' }]),
    { match: 'sos.active', cases: { true: block([paint('SOS ACTIF', 'red'), 'Annuler : curl -X POST ${B}sos/annuler/', '']) }, otherwise: '' },
    { text: 'Message du QG : ' },
    { match: 'hqMessage', cases: { '': '(aucun)' }, otherwise: [{ insert: 'hqMessage', width: HQ_MESSAGE_MAX_LENGTH }] },
    { text: '\n\n' },
    {
      text: block([
        `Envoyer un message (${HQ_MESSAGE_MAX_LENGTH} caractères au plus) :`,
        '  curl -d "texte=Tenez bon, on vous suit" ${B}qg/message/',
        '',
      ]),
    },
    footer('/statut'),
  ],
};
