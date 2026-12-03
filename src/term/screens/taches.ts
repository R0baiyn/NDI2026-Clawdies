/**
 * Tâches du camp (`curl ADRESSE/taches/`) : la prochaine mise en avant, la
 * liste avec la commande qui marque chaque tâche faite et celles en retard à
 * l'heure du Namib (`overdueTasks`, une variante par heure locale), puis les trois jauges.
 * Le serveur ne calcule rien : chaque variante est pré-rendue avec les règles
 * du domaine (`nextTask`, `campGauges`) pour les états qui la distinguent.
 */
import { TASK_VALUE_MAX } from '../../domain/actions';
import { campGauges, GAUGE_IDS, GAUGE_LOW_THRESHOLD, GAUGE_TASK, priorityTaskIds, type GaugeId } from '../../domain/camp';
import { MISSION, type Task } from '../../domain/mission';
import { initialState, type SharedState } from '../../domain/state';
import { nextTask, overdueTasks } from '../../domain/tasks';
import { byLocalHour, hourText, instantAtLocalHour } from '../clock';
import { duneRule } from '../art';
import { block, gauge, padEnd, paint } from '../layout';
import { baseLine, footer } from '../nav';
import type { Segment, Step, TermScreen, Variant } from '../segments';

const TITLE_WIDTH = 24;
const GAUGE_BAR_WIDTH = 32;
const GAUGE_LABELS: Readonly<Record<GaugeId, string>> = { energy: 'Énergie', water: 'Eau', shelter: 'Abri' };

/** Relevé d'exemple écrit dans la commande, pour qu'elle se copie telle quelle. */
const EXAMPLE_VALUES: Readonly<Record<string, number>> = { citerne: 120, sol: 47, qrx16: 80 };

/** Commande qui marque `task` faite : avec un relevé d'exemple s'il en faut un. */
export function doneCommand(task: Task): string {
  return task.proof === 'value'
    ? `curl -d valeur=${EXAMPLE_VALUES[task.id] ?? 0} \${B}taches/${task.id}/valeur/`
    : `curl -X POST \${B}taches/${task.id}/fait/`;
}

/** Après la commande d'une tâche à relevé : l'unité de la valeur à remplacer. */
const valueHint = (task: Task) => (task.proof === 'value' ? `   # votre relevé, en ${task.unit ?? ''}` : '');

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

/** Vrai si `taskId`, pas faite, est en retard quand il est `hour` h au Namib (`overdueTasks`). */
export function overdueAt(taskId: string, hour: number): boolean {
  return overdueTasks(initialState(), instantAtLocalHour(hour)).some((task) => task.id === taskId);
}

/** « EN RETARD » à côté d'une tâche pas faite dont l'heure est passée au Namib. */
function lateMark(task: Task): Segment {
  return byLocalHour((hour) =>
    overdueAt(task.id, hour) ? [{ match: `tasksDone.${task.id}`, cases: { true: '' }, otherwise: paint('  EN RETARD', 'red') }] : '',
  );
}

function taskRow(task: Task): Segment[] {
  return [
    { match: `tasksDone.${task.id}`, cases: { true: paint('[x]', 'green') }, otherwise: '[ ]' },
    { text: ` ${padEnd(task.title, TITLE_WIDTH)} ` },
    result(task),
    lateMark(task),
    { text: `\n      ${doneCommand(task)}${valueHint(task)}\n` },
  ];
}

/** Un palier à chaque relevé (0 à `TASK_VALUE_MAX`) où le texte rendu change. */
function valueSteps(render: (value: number) => string): Step[] {
  const steps: Step[] = [];
  for (let value = 0; value <= TASK_VALUE_MAX; value++) {
    const text = render(value);
    if (steps.at(-1)?.show !== text) steps.push({ atLeast: value, show: text });
  }
  return steps;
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

/** Bloc de la prochaine tâche `task` pour un relevé donné : « jauge basse » seulement si `nextTask` le dit. */
function nextTaskText(task: Task, value: number | null): string {
  const state = initialState();
  for (const id of Object.keys(state.tasksDone)) state.tasksDone[id] = id !== task.id;
  if (task.id in state.taskValues) state.taskValues[task.id] = value;
  const why = nextTask(state)?.reason === 'gauge' ? ' (jauge basse)' : '';
  return block([`${paint('PROCHAINE TÂCHE', 'bold')} ▶ ${task.title}${why}`, `  ${task.gesture}`, `  ${doneCommand(task)}${valueHint(task)}`]);
}

/** Variante de la prochaine tâche ; une tâche à relevé suit sa valeur, qui peut remonter sa jauge. */
function nextTaskVariant(task: Task): Variant {
  if (!(task.id in initialState().taskValues)) return nextTaskText(task, null);
  return [{ range: `taskValues.${task.id}`, steps: valueSteps((value) => nextTaskText(task, value)), otherwise: nextTaskText(task, null) }];
}

function nextTaskBlock(): Segment {
  const { order } = nextTaskOrder();
  const cases = Object.fromEntries(
    order.map((id) => [id, nextTaskVariant(MISSION.tasks.find((candidate) => candidate.id === id) as Task)]),
  );
  return { first: 'tasksDone', equals: false, cases, otherwise: block([paint('Toutes les tâches du jour sont faites.', 'green')]) };
}

function gaugeText(id: GaugeId, state: SharedState): string {
  const level = campGauges(state)[id];
  const low = level < GAUGE_LOW_THRESHOLD;
  const bar = paint(gauge(level, 100, GAUGE_BAR_WIDTH), low ? 'red' : 'green');
  return `${padEnd(GAUGE_LABELS[id], 8)} ${bar} ${String(level).padStart(3)} %  ${low ? paint('basse', 'red') : paint('ok', 'green')}\n`;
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
  const steps = valueSteps((value) => {
    const state = initialState();
    state.taskValues[taskId] = value;
    state.tasksDone[taskId] = true;
    return gaugeText(id, state);
  });
  return { range: `taskValues.${taskId}`, steps, otherwise: [byTaskDone(id, initialState())] };
}

function gaugeSegment(id: GaugeId): Segment {
  return GAUGE_TASK[id] in initialState().taskValues ? byTaskValue(id) : byTaskDone(id, initialState());
}

export const screen: TermScreen = {
  path: '/taches',
  title: 'Tâches du camp et jauges',
  segments: [
    { text: `${duneRule()}
${paint('TÂCHES DU CAMP', 'bold')} · jour ${MISSION.day} sur ${MISSION.totalDays} · ` },
    byLocalHour((hour) => `il est ${hourText(hour)} au Namib (UTC+2)\n\n`),
    ...baseLine(),
    nextTaskBlock(),
    { text: '\n' },
    ...MISSION.tasks.flatMap(taskRow),
    { text: `\n${paint('JAUGES DU CAMP', 'bold')} (sous ${GAUGE_LOW_THRESHOLD} %, la tâche passe devant)\n` },
    ...GAUGE_IDS.map(gaugeSegment),
    { text: '\nAnnuler : curl -X POST ${B}taches/citerne/defait/   # ou une autre tâche\n' },
    footer('/taches'),
  ],
};
