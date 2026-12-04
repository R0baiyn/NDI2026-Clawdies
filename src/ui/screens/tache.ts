/**
 * Accueil du cockpit : la prochaine tâche seule (un geste, une preuve), puis la suivante,
 * et le camp en trois jauges. Aucun champ de texte : des boutons et des pas de valeur.
 */
import { TASK_VALUE_MAX } from '../../domain/actions';
import { campGauges } from '../../domain/camp';
import type { Task } from '../../domain/mission';
import type { SharedState } from '../../domain/state';
import { nextTask } from '../../domain/tasks';
import { campGaugesPanel } from '../gauge';
import { h, type UiScreen } from '../screen';
import '../styles/tache.css';

/** Pas des boutons − et + selon l'unité, et valeur de départ quand rien n'a été relevé. */
export const VALUE_STEPS: Readonly<Record<string, { readonly step: number; readonly start: number }>> = {
  L: { step: 10, start: 100 },
  '°C': { step: 1, start: 40 },
  '%': { step: 5, start: 50 },
};
const DEFAULT_STEP = { step: 1, start: 0 };

/** Événement émis (et qui remonte le DOM) quand une tâche est réussie : la mascotte peut l'écouter. */
export const TASK_SUCCESS_EVENT = 'tache-reussie';

const clamp = (value: number): number => Math.min(TASK_VALUE_MAX, Math.max(0, value));

export const screen: UiScreen = {
  id: 'tache',
  label: 'Tâche',
  order: 0,
  mount(root, { store, mission }) {
    /** Tâches passées « pas fait » pendant cette visite : on montre la suivante. */
    const skipped = new Set<string>();
    let draft: { taskId: string; value: number } | null = null;
    let error = '';
    const view = h('div', { class: 'tache' });
    root.append(view);

    const send = async (path: string, body: Record<string, unknown> = {}): Promise<boolean> => {
      const result = await store.send({ method: 'POST', path, body });
      error = result.ok ? '' : result.error;
      return result.ok;
    };

    const succeed = async (task: Task, path: string, body?: Record<string, unknown>): Promise<void> => {
      if (await send(path, body)) {
        view.dispatchEvent(new CustomEvent(TASK_SUCCESS_EVENT, { bubbles: true, detail: { taskId: task.id } }));
      } else render(store.getState());
    };

    const skip = async (task: Task): Promise<void> => {
      skipped.add(task.id);
      await send(`/taches/${task.id}/defait`);
      render(store.getState());
    };

    const button = (label: string, onClick: () => void, attributes: Record<string, string> = {}): HTMLButtonElement => {
      const element = h('button', { type: 'button', class: 'button', ...attributes }, label);
      element.addEventListener('click', onClick);
      return element;
    };

    const valueProof = (task: Task, state: SharedState): HTMLElement => {
      const { step, start } = VALUE_STEPS[task.unit ?? ''] ?? DEFAULT_STEP;
      if (draft?.taskId !== task.id) draft = { taskId: task.id, value: state.taskValues[task.id] ?? start };
      const current = draft;
      const output = h('output', { class: 'figure figure--xl stepper__value readout', 'aria-live': 'polite', 'data-testid': 'task-value' });
      const show = (): void => {
        output.textContent = `${current.value} ${task.unit ?? ''}`.trim();
      };
      const change = (delta: number) => (): void => {
        current.value = clamp(current.value + delta);
        show();
      };
      show();
      return h(
        'div',
        { class: 'stepper' },
        button('−', change(-step), { 'aria-label': `Moins ${step} ${task.unit ?? ''}`.trim(), 'data-testid': 'task-minus' }),
        output,
        button('+', change(step), { 'aria-label': `Plus ${step} ${task.unit ?? ''}`.trim(), 'data-testid': 'task-plus' }),
        button('Valider', () => void succeed(task, `/taches/${task.id}/valeur`, { valeur: current.value }), {
          class: 'button button--primary stepper__submit',
          'data-testid': 'task-submit',
        }),
      );
    };

    const taskCard = (task: Task, reason: 'gauge' | 'order', state: SharedState): HTMLElement =>
      h(
        'article',
        { class: 'task', 'data-testid': 'task', 'data-task-id': task.id, 'data-reason': reason },
        reason === 'gauge' ? h('p', { class: 'task__reason label' }, 'Jauge basse : priorité') : '',
        h('h2', { class: 'task__title' }, task.title),
        h('p', { class: 'task__gesture' }, task.gesture),
        task.proof === 'value'
          ? valueProof(task, state)
          : button('Fait', () => void succeed(task, `/taches/${task.id}/fait`), {
              class: 'button button--primary',
              'data-testid': 'task-done',
            }),
        button('Pas fait', () => void skip(task), { 'data-detail': '', 'data-testid': 'task-skip' }),
      );

    const pick = (state: SharedState): ReturnType<typeof nextTask> => {
      const tasksDone = { ...state.tasksDone };
      for (const id of skipped) tasksDone[id] = true;
      return nextTask({ ...state, tasksDone }, mission.gauges);
    };

    const render = (state: SharedState): void => {
      let next = pick(state);
      if (!next && skipped.size > 0) {
        // Toutes les tâches restantes ont été passées : on recommence par la première.
        skipped.clear();
        next = pick(state);
      }
      view.replaceChildren(
        next
          ? taskCard(next.task, next.reason, state)
          : h(
              'section',
              { class: 'card task__all-done' },
              h('p', { 'data-testid': 'task-none' }, 'Tout est fait pour aujourd’hui.'),
              h('p', { class: 'task__all-done-note' }, 'Rien d’autre à cocher avant demain.'),
            ),
        h('p', { class: 'task__error', role: 'alert', 'data-testid': 'task-error' }, error),
        h('div', { 'data-detail': '' }, campGaugesPanel(campGauges(state, mission.gauges))),
      );
    };

    render(store.getState());
    return store.subscribe((event) => {
      if (event.kind === 'state') render(event.state);
    });
  },
};
