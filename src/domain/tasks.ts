/**
 * Les tâches du jour : la prochaine à faire, celles en retard, et le journal
 * envoyé au QG. L'heure est passée par l'appelant (millisecondes Unix).
 */
import { priorityTaskIds } from './camp';
import { MISSION, type CampGauges, type Task } from './mission';
import type { SharedState } from './state';

/** Le Namib vit à l'heure de la Namibie, UTC+2 toute l'année. */
export const NAMIB_UTC_OFFSET_HOURS = 2;

const HOUR_MS = 3_600_000;

/** Heure locale décimale du Namib (de 0 à 24 exclu, 14,5 = 14 h 30) à l'instant `now`. */
export function localTime(now: number): number {
  return (((now / HOUR_MS + NAMIB_UTC_OFFSET_HOURS) % 24) + 24) % 24;
}

/** Heure locale du Namib (0 à 23) à l'instant `now`. */
export function localHour(now: number): number {
  return Math.floor(localTime(now));
}

/** Heure locale à partir de laquelle une tâche pas faite est en retard. */
export const TASK_DUE_HOUR: Readonly<Record<string, number>> = {
  citerne: 8,
  panneaux: 9,
  toile: 10,
  sol: 12,
  qrx16: 14,
  ch2019: 16,
  journal: 20,
};

export interface NextTask {
  readonly task: Task;
  /** `gauge` : une jauge basse l'a fait passer devant ; `order` : l'ordre de la journée. */
  readonly reason: 'gauge' | 'order';
}

/** La prochaine tâche : celle d'une jauge basse d'abord, sinon la première pas faite ; `null` si tout est fait. */
export function nextTask(state: SharedState, gauges: CampGauges = MISSION.gauges): NextTask | null {
  const [priorityId] = priorityTaskIds(state, gauges);
  const priority = MISSION.tasks.find((task) => task.id === priorityId);
  if (priority) return { task: priority, reason: 'gauge' };
  const first = MISSION.tasks.find((task) => !state.tasksDone[task.id]);
  return first ? { task: first, reason: 'order' } : null;
}

/** Tâches pas faites dont l'heure est passée, dans l'ordre de la journée. */
export function overdueTasks(state: SharedState, now: number): Task[] {
  const hour = localHour(now);
  return MISSION.tasks.filter((task) => !state.tasksDone[task.id] && hour >= (TASK_DUE_HOUR[task.id] ?? 24));
}

export interface JournalEntry {
  readonly at: number;
  readonly taskId: string;
  readonly title: string;
  /** `fait`, `pas fait`, ou la valeur relevée avec son unité. */
  readonly result: string;
}

/** Résultat d'une tâche tel que le QG le lit. */
export function taskResult(state: SharedState, task: Task): string {
  const value = state.taskValues[task.id];
  if (task.proof === 'value' && value !== null && value !== undefined) return `${value} ${task.unit ?? ''}`.trim();
  return state.tasksDone[task.id] ? 'fait' : 'pas fait';
}

/** Ligne du journal envoyée au QG pour la tâche `taskId` à l'instant `now` ; `null` si la tâche est inconnue. */
export function journalEntry(state: SharedState, taskId: string, now: number): JournalEntry | null {
  const task = MISSION.tasks.find((candidate) => candidate.id === taskId);
  return task ? { at: now, taskId, title: task.title, result: taskResult(state, task) } : null;
}

/** `HH:MM Titre : résultat`, à l'heure du Namib. */
export function formatJournalEntry(entry: JournalEntry): string {
  const minutes = Math.floor(entry.at / 60_000) % 60;
  const time = `${String(localHour(entry.at)).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  return `${time} ${entry.title} : ${entry.result}`;
}
