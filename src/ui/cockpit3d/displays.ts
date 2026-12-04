/**
 * Le contenu des écrans du tableau de bord (D-032, D-033), sans DOM ni three : de l'état
 * partagé et de l'heure vers ce que chaque écran montre, et d'un bouton d'écran pressé vers
 * l'action du store. Textes courts ; rien de ce qu'un instrument 3D montre déjà (risque,
 * verdict, jauges, statut du QG, silence, voyant de la porte, durée et moyen du raid).
 */
import { TASK_VALUE_MAX } from '../../domain/actions';
import { checkGate } from '../../domain/gate';
import { localHour, nextTask, overdueTasks } from '../../domain/tasks';
import { hqReport, needsReturnProposal } from '../../domain/vigilance';
import { toLocal } from '../../domain/track';
import { formatPoint, formatTime } from '../screens/qg';
import { VALUE_STEPS } from '../screens/tache';
import { windowText } from '../screens/verdict';
import { RETURN_TEXT, SOS_SENT_TEXT } from '../sos';
import { type CommandOf, type Inputs, planOf, verdictOf } from './bindings';
import type { DisplayContent, DisplayLine, DisplayTone } from './contract';

const text = (value: string, options: Omit<Extract<DisplayLine, { kind: 'text' }>, 'kind' | 'text'> = {}): DisplayLine => ({
  kind: 'text',
  text: value,
  ...options,
});
const button = (control: string, label: string, tone?: DisplayTone): DisplayLine =>
  tone ? { kind: 'button', control, label, tone } : { kind: 'button', control, label };
const RULE: DisplayLine = { kind: 'rule' };

const DEFAULT_STEP = { step: 1, start: 0 };
/** Lignes d'alerte de la radio du QG (SOS, proposition de retour, raisons du statut) : l'écran tient quatre lignes de plus. */
const HQ_ALERTS_SHOWN = 2;

/** Ce qui ne va pas, en tête d'un écran : l'action refusée qui y a été pressée, et la liaison perdue sur la radio. */
function notices(id: string, { local }: Inputs): string[] {
  const shown = local.error?.display === id ? [local.error.message] : [];
  if (id === 'qg' && local.offline) shown.push(`Liaison perdue : ${local.offline}`);
  return shown;
}

function verdictScreen(inputs: Inputs): DisplayContent {
  const verdict = verdictOf(inputs);
  return {
    title: 'Verdict',
    lines: [...verdict.reasons.map((reason) => text(reason)), RULE, text(windowText(verdict, localHour(inputs.now)), { tone: 'dim' })],
  };
}

/** La valeur en cours de saisie pour cette tâche, ou sa valeur de départ. */
function draftOf({ state, local }: Inputs, taskId: string, unit: string): number {
  if (local.draft?.taskId === taskId) return local.draft.value;
  return state.taskValues[taskId] ?? (VALUE_STEPS[unit] ?? DEFAULT_STEP).start;
}

/** La tâche proposée, en sautant celles passées par « Pas fait » ; toutes passées, on repart du début (comme le poste classique). */
function currentTask({ state, mission, local }: Inputs): ReturnType<typeof nextTask> {
  const tasksDone = { ...state.tasksDone };
  for (const id of local.skipped) tasksDone[id] = true;
  return nextTask({ ...state, tasksDone }, mission.gauges) ?? nextTask(state, mission.gauges);
}

function taskScreen(inputs: Inputs): DisplayContent {
  const next = currentTask(inputs);
  const overdue = overdueTasks(inputs.state, inputs.now);
  // Le nombre seulement : la liste ne tiendrait pas sous la tâche ; le terminal et le poste classique la donnent.
  const late = overdue.length > 0 ? [text(`En retard : ${overdue.length} tâche${overdue.length > 1 ? 's' : ''}.`, { tone: 'warn', size: 'small' })] : [];
  if (!next) return { title: 'Tâches', lines: [text('Toutes les tâches du jour sont faites.', { tone: 'ok' }), ...late] };
  const { task, reason } = next;
  const unit = task.unit ?? '';
  const proof: DisplayLine[] =
    task.proof === 'value'
      ? [
          text(`${draftOf(inputs, task.id, unit)} ${unit}`.trim(), { size: 'title', align: 'center' }),
          button('submit', 'Valider', 'ok'),
          button('minus', '−'),
          button('plus', '+'),
        ]
      : // « Pas fait » seulement ici : sous une tâche à valeur, un 4e bouton ne tient plus sur l'écran du carnet.
        [button('done', 'Fait', 'ok'), button('skip', 'Pas fait')];
  return {
    title: task.title,
    lines: [
      ...(reason === 'gauge' ? [text('Jauge basse : priorité', { tone: 'warn', size: 'small' })] : []),
      text(task.gesture, { size: 'small' }),
      ...proof,
      ...late,
    ],
  };
}

/** La trace GPS du dernier raid, ramenée dans un carré de 0 à 1 (nord en haut), camp marqué. */
function mapScreen({ mission }: Inputs): DisplayContent {
  const origin = mission.camp.position;
  const points = [origin, ...mission.gpsTrace].map((point) => toLocal(origin, point));
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ z }) => -z);
  const [minX, minY] = [Math.min(...xs), Math.min(...ys)];
  const span = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY) || 1;
  const fit = (x: number, y: number): [number, number] => [(x - minX) / span, (y - minY) / span];
  const path = points.slice(1).map((_, index) => fit(xs[index + 1], ys[index + 1]));
  const [campX, campY] = fit(xs[0], ys[0]);
  return {
    title: 'Carte du raid',
    lines: [
      { kind: 'plot', height: 0.75, path, marks: [{ x: campX, y: campY, label: mission.camp.name, tone: 'ok' }] },
      text(`${mission.gpsTrace.length} points GPS`, { size: 'small', tone: 'dim' }),
    ],
  };
}

function gateScreen(inputs: Inputs): DisplayContent {
  const { outing } = inputs.state;
  if (outing.active) {
    return { title: 'Porte de sortie', lines: [text('Sortie en cours.', { tone: 'warn' }), button('back', 'Je suis rentré', 'ok')] };
  }
  const check = checkGate(inputs.mission, planOf(inputs));
  // Seulement ce qui manque : l'écran est petit, la liste complète reste au poste classique.
  const missing = check.lines.filter((line) => !line.ok).map((line) => text(`✕ ${line.label} : manquant`, { tone: 'alert' }));
  const reason = check.lines.find((line) => !line.ok)?.reason;
  return {
    title: 'Porte de sortie',
    lines: reason
      ? [...missing, text(reason, { tone: 'alert', size: 'small' })]
      : [text('✓ Paquetage complet.', { tone: 'ok' }), button('go', 'Je sors', 'ok')],
  };
}

function hqScreen({ state, now, mission }: Inputs): DisplayContent {
  const report = hqReport(state, now);
  const lastPoint = mission.gpsTrace.at(-1) ?? mission.camp.position;
  const alerts = [
    ...(state.sos.active ? [text(SOS_SENT_TEXT, { tone: 'alert' })] : []),
    ...(needsReturnProposal(state, now) ? [text(RETURN_TEXT, { tone: 'alert' })] : []),
    ...report.reasons.map((reason) => text(reason, { tone: 'warn', size: 'small' })),
  ];
  return {
    title: `Liaison ${mission.hq}`,
    lines: [
      ...alerts.slice(0, HQ_ALERTS_SHOWN),
      text(`Dernier signe de vie : ${formatTime(state.lastSignOfLife)}`),
      text(`Position : ${formatPoint(lastPoint)}`, { size: 'small' }),
      RULE,
      text(state.hqMessage ? `Message : ${state.hqMessage}` : 'Aucun message du QG.', { tone: state.hqMessage ? 'normal' : 'dim' }),
    ],
  };
}

/** Met en tête de l'écran `id` ce qui ne va pas. */
const withNotices =
  (id: string, build: (inputs: Inputs) => DisplayContent) =>
  (inputs: Inputs): DisplayContent => {
    const content = build(inputs);
    const lines = notices(id, inputs).map((message) => text(message, { tone: 'alert', size: 'small' }));
    return lines.length > 0 ? { ...content, lines: [...lines, ...content.lines] } : content;
  };

/** Le contenu de chaque écran, par identifiant (`DisplaySlot.id`). */
export const DISPLAY_CONTENTS: Readonly<Record<string, (inputs: Inputs) => DisplayContent>> = {
  center: withNotices('center', verdictScreen),
  tache: withNotices('tache', taskScreen),
  carte: withNotices('carte', mapScreen),
  porte: withNotices('porte', gateScreen),
  qg: withNotices('qg', hqScreen),
};

/**
 * Ce qui, sur un écran, mérite d'être dit à voix haute quand il change ; par défaut, son texte.
 * La radio du QG compte les minutes de silence : seuls ses changements d'état sont dits.
 */
export const DISPLAY_ANNOUNCE_KEYS: Readonly<Record<string, (inputs: Inputs) => string>> = {
  qg: (inputs) => {
    const { state, now } = inputs;
    return JSON.stringify([
      hqReport(state, now).status,
      state.sos.active,
      needsReturnProposal(state, now),
      state.hqMessage,
      state.lastSignOfLife,
      notices('qg', inputs),
    ]);
  },
};

/** Change la valeur en cours de saisie de la prochaine tâche. */
const step =
  (direction: 1 | -1): CommandOf =>
  (inputs) => {
    const task = currentTask(inputs)?.task;
    if (task?.proof !== 'value') return null;
    const unit = task.unit ?? '';
    const stepped = draftOf(inputs, task.id, unit) + direction * (VALUE_STEPS[unit] ?? DEFAULT_STEP).step;
    const value = Math.min(TASK_VALUE_MAX, Math.max(0, stepped));
    return { local: { ...inputs.local, draft: { taskId: task.id, value } } };
  };

/** Les boutons dessinés sur les écrans, par écran puis par commande. */
export const DISPLAY_COMMANDS: Readonly<Partial<Record<string, Readonly<Partial<Record<string, CommandOf>>>>>> = {
  tache: {
    done: (inputs) => {
      const task = currentTask(inputs)?.task;
      return task?.proof === 'done' ? { send: { method: 'POST', path: `/taches/${task.id}/fait`, body: {} } } : null;
    },
    skip: (inputs) => {
      const task = currentTask(inputs)?.task;
      if (task?.proof !== 'done') return null;
      const { skipped } = inputs.local;
      // Déjà passée : toutes l'étaient et l'écran est reparti du début, on recommence le tour.
      const next = skipped.includes(task.id) ? [task.id] : [...skipped, task.id];
      return { local: { ...inputs.local, skipped: next }, send: { method: 'POST', path: `/taches/${task.id}/defait`, body: {} } };
    },
    minus: step(-1),
    plus: step(1),
    submit: (inputs) => {
      const task = currentTask(inputs)?.task;
      if (task?.proof !== 'value') return null;
      const valeur = draftOf(inputs, task.id, task.unit ?? '');
      return { local: { ...inputs.local, draft: null }, send: { method: 'POST', path: `/taches/${task.id}/valeur`, body: { valeur } } };
    },
  },
  porte: {
    go: (inputs) => {
      const plan = planOf(inputs);
      if (inputs.state.outing.active || checkGate(inputs.mission, plan).blocked) return null;
      return { send: { method: 'POST', path: '/sortie/depart', body: { duree: plan.duration, mode: plan.mode } } };
    },
    back: ({ state }) => (state.outing.active ? { send: { method: 'POST', path: '/sortie/retour', body: {} } } : null),
  },
};
