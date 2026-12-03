/**
 * Tâches du camp (`curl ADRESSE/taches/`) : la prochaine mise en avant, la
 * liste avec la commande qui marque chaque tâche faite, puis les trois jauges.
 * Le serveur ne calcule rien : chaque variante est pré-rendue avec les règles
 * du domaine (`nextTask`, `campGauges`) pour les états qui la distinguent.
 */
import { TASK_VALUE_MAX } from '../../domain/actions';
import { campGauges, GAUGE_IDS, GAUGE_LOW_THRESHOLD, GAUGE_TASK, priorityTaskIds, type GaugeId } from '../../domain/camp';
import { MISSION, type Task } from '../../domain/mission';
import { initialState, type SharedState } from '../../domain/state';
import { block, gauge, padEnd, paint } from '../layout';
import { baseLine, footer } from '../nav';
import type { Segment, Step, TermScreen } from '../segments';

const TITLE_WIDTH = 24;
const GAUGE_BAR_WIDTH = 32;
const GAUGE_LABELS: Readonly<Record<GaugeId, string>> = { energy: 'Énergie', water: 'Eau', shelter: 'Abri' };

/** Commande qui marque `task` faite : avec sa valeur relevée s'il en faut une. */
export function doneCommand(task: Task): string {
  return task.proof === 'value'
    ? `curl -d valeur=N \${B}taches/${task.id}/valeur/`
    : `curl -X POST \${B}taches/${task.id}/fait/`;
}

/** Résultat d'une tâche : la valeur relevée avec son unité, `fait` ou `pas fait`. */
function result(task: Task): Segment {
  const done: Segment =
    task.proof === 'value'
      ? {
          match: `taskValues.${task.id}`,
          cases: { null: paint('fait', 'green') },
          otherwise: [{ insert: `taskValues.${task.id}`, width: 4 }, { text: ` ${task.unit ?? ''}` }],
        }
      : { text: paint('fait', 'green') };
  return { match: `tasksDone.${task.id}`, cases: { true: [done] }, otherwise: paint('pas fait', 'yellow') };
}

function taskRow(task: Task): Segment[] {
  return [
    { match: `tasksDone.${task.id}`, cases: { true: paint('[x]', 'green') }, otherwise: '[ ]' },
    { text: ` ${padEnd(task.title, TITLE_WIDTH)} ` },
    result(task),
    { text: `\n      ${doneCommand(task)}\n` },
  ];
}

/**
 * Ordre dans lequel le segment `first` cherche la prochaine tâche : celles
 * qu'une jauge basse fait passer devant, puis l'ordre de la journée. Juste
 * parce qu'une jauge ne baisse jamais (S007) : les tests le comparent à `nextTask`.
 */
export function nextTaskOrder(): { priority: string[]; order: string[] } {
  const priority = priorityTaskIds(initialState());
  return { priority, order: [...priority, ...MISSION.tasks.map((task) => task.id).filter((id) => !priority.includes(id))] };
}

function nextTaskBlock(): Segment {
  const { priority, order } = nextTaskOrder();
  const cases = Object.fromEntries(
    order.map((id) => {
      const task = MISSION.tasks.find((candidate) => candidate.id === id) as Task;
      const why = priority.includes(id) ? ' (jauge basse)' : '';
      return [id, block([`${paint('PROCHAINE TÂCHE', 'bold')} ▶ ${task.title}${why}`, `  ${task.gesture}`, `  ${doneCommand(task)}`])];
    }),
  );
  return { first: 'tasksDone', equals: false, cases, otherwise: block([paint('Toutes les tâches du jour sont faites.', 'green')]) };
}

function gaugeText(id: GaugeId, state: SharedState): string {
  const level = campGauges(state)[id];
  const low = level < GAUGE_LOW_THRESHOLD;
  const bar = paint(gauge(level, 100, GAUGE_BAR_WIDTH), low ? 'red' : 'green');
  return `${padEnd(GAUGE_LABELS[id], 8)} ${bar} ${String(level).padStart(3)} %${low ? paint('  basse', 'red') : ''}\n`;
}

/** Jauge selon que sa tâche d'entretien est faite ou non. */
function byTaskDone(id: GaugeId, base: SharedState): Segment {
  const taskId = GAUGE_TASK[id];
  const withDone = (done: boolean) => {
    const state = structuredClone(base);
    state.tasksDone[taskId] = done;
    return gaugeText(id, state);
  };
  return { match: `tasksDone.${taskId}`, cases: { true: withDone(true) }, otherwise: withDone(false) };
}

/** Paliers d'une jauge qui suit un relevé : un palier à chaque valeur où le texte change. */
function byTaskValue(id: GaugeId): Segment {
  const taskId = GAUGE_TASK[id];
  const steps: Step[] = [];
  for (let value = 0; value <= TASK_VALUE_MAX; value++) {
    const state = initialState();
    state.taskValues[taskId] = value;
    state.tasksDone[taskId] = true;
    const text = gaugeText(id, state);
    if (steps.at(-1)?.then !== text) steps.push({ atLeast: value, then: text });
  }
  return { range: `taskValues.${taskId}`, steps, otherwise: [byTaskDone(id, initialState())] };
}

function gaugeSegment(id: GaugeId): Segment {
  return GAUGE_TASK[id] in initialState().taskValues ? byTaskValue(id) : byTaskDone(id, initialState());
}

export const screen: TermScreen = {
  path: '/taches',
  title: 'Tâches du camp et jauges',
  segments: [
    { text: `${paint('TÂCHES DU CAMP', 'bold')} · jour ${MISSION.day} sur ${MISSION.totalDays}\n\n` },
    nextTaskBlock(),
    { text: '\n' },
    ...baseLine(),
    { text: '\n' },
    ...MISSION.tasks.flatMap(taskRow),
    { text: `\n${paint('JAUGES DU CAMP', 'bold')} (sous ${GAUGE_LOW_THRESHOLD} %, la tâche passe devant)\n` },
    ...GAUGE_IDS.map(gaugeSegment),
    { text: '\nAnnuler : curl -X POST ${B}taches/ID/defait/\n' },
    footer('/taches'),
  ],
};
