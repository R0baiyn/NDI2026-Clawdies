/**
 * Statut vu du QG (`curl ADRESSE/statut/`) : OK, RALENTI ou SILENCE, dernier
 * signe de vie, scores de vigilance, SOS et message du QG. Le statut est
 * pré-rendu par `hqReport` pour chaque palier d'âge et de score ; le serveur
 * ne connaît pas l'heure du Namib, donc les tâches en retard n'y comptent pas
 * (elles sont listées à part, avec leur échéance).
 */
import { HQ_MESSAGE_MAX_LENGTH } from '../../domain/actions';
import { MISSION } from '../../domain/mission';
import { initialState } from '../../domain/state';
import { TASK_DUE_HOUR } from '../../domain/tasks';
import { hqReport, OVERDUE_SLOW_COUNT, SCORE_SLOW_THRESHOLD, SILENCE_AFTER_MS, SLOW_AFTER_MS, type HqStatus } from '../../domain/vigilance';
import { block, paint, TERM_WIDTH, wrap, type Color } from '../layout';
import { baseLine, footer } from '../nav';
import type { Segment, TermScreen, Variant } from '../segments';

const MINUTE_MS = 60_000;
/** Heure de référence sans tâche en retard (minuit au Namib, UTC+2) : seuls âge et scores jouent. */
export const STATUS_REFERENCE_NOW = 22 * 60 * MINUTE_MS;
/** Un âge négatif (horloges décalées) compte comme un signe de vie à l'instant. */
const ANY_AGE = Number.MIN_SAFE_INTEGER;

const HEADING = `STATUT VU DU QG ${MISSION.hq.toUpperCase()}`;
const STATUS_COLORS: Readonly<Record<HqStatus, Color>> = { OK: 'green', RALENTI: 'yellow', SILENCE: 'red' };

type Score = number | null;

/** Paliers d'un score qui changent le statut : non joué, sous le seuil, au-dessus. */
const SCORE_STEPS: readonly number[] = [0, SCORE_SLOW_THRESHOLD];
/** Paliers d'âge du dernier signe de vie qui changent le statut. */
const SILENCE_STEPS: readonly number[] = [0, SLOW_AFTER_MS, SILENCE_AFTER_MS];

function statusText(silentForMs: number | null, reflexes: Score, cards: Score): string {
  const state = initialState();
  state.lastSignOfLife = silentForMs === null ? null : STATUS_REFERENCE_NOW - silentForMs;
  state.vigilance = { reflexes, cards };
  const { status } = hqReport(state, STATUS_REFERENCE_NOW);
  return paint(` ${status} `, STATUS_COLORS[status]);
}

function byScore(key: string, render: (score: Score) => Variant): Segment {
  return { range: key, steps: SCORE_STEPS.map((score) => ({ atLeast: score, show: render(score) })), otherwise: render(null) };
}

/** Statut QG pour chaque combinaison de paliers (âge × réflexes × cartes). */
export function statusSegment(): Segment {
  const scores = (silentForMs: number | null): Segment[] => [
    byScore('vigilance.reflexes', (reflexes) => [byScore('vigilance.cards', (cards) => statusText(silentForMs, reflexes, cards))]),
  ];
  return {
    age: 'lastSignOfLife',
    steps: SILENCE_STEPS.map((ms, index) => ({ atLeast: index === 0 ? ANY_AGE : ms, show: scores(ms) })),
    otherwise: scores(null),
  };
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

/** Espace insécable : l'heure reste collée à son unité au retour à la ligne. */
const NBSP = String.fromCodePoint(0xa0);
const dueList = MISSION.tasks.map((task) => `${task.id} ${TASK_DUE_HOUR[task.id]}${NBSP}h`).join(', ');

export const screen: TermScreen = {
  path: '/statut',
  title: 'Statut vu du QG',
  segments: [
    { text: `${paint(HEADING, 'bold')}  ` },
    statusSegment(),
    { text: ' (hors tâches en retard, voir plus bas)\n\n' },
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
    { match: 'sos.active', cases: { true: block([paint('SOS ACTIF', 'red'), 'Annuler : curl -X POST ${B}sos/annuler/', '']) }, otherwise: '' },
    { text: 'Message du QG : ' },
    { match: 'hqMessage', cases: { '': '(aucun)' }, otherwise: [{ insert: 'hqMessage', width: HQ_MESSAGE_MAX_LENGTH }] },
    { text: '\n\n' },
    {
      text: block([
        `Envoyer un message (${HQ_MESSAGE_MAX_LENGTH} caractères au plus) :`,
        '  curl -d "texte=Tenez bon, on vous suit" ${B}qg/message/',
        '',
        ...wrap(`Tâches en retard : le terminal ne connaît pas l'heure du Namib (UTC+2), donc ce statut ne les compte pas. Le web, lui, passe à RALENTI dès ${OVERDUE_SLOW_COUNT} tâches en retard sur leur échéance locale : ${dueList}. Voir taches/.`, TERM_WIDTH),
      ]),
    },
    footer('/statut'),
  ],
};
