// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { MISSION, type Mission } from '../../domain/mission';
import { initialState, type SharedState } from '../../domain/state';
import { createMemoryStore } from '../../store/memory-store';
import type { StateStore } from '../../store/store';
import { isUiScreen } from '../screen';
import { screen, TASK_SUCCESS_EVENT } from './tache';

const AT_14H = new Date(2026, 11, 3, 14, 5).getTime();
const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

function setup(options: { mission?: Mission; initial?: SharedState; store?: StateStore } = {}) {
  const store = options.store ?? createMemoryStore({ now: () => AT_14H, initial: options.initial });
  const root = document.createElement('div');
  const cleanup = screen.mount(root, { store, mission: options.mission ?? MISSION, rng: () => 0.5, now: () => AT_14H });
  const get = (testId: string): HTMLElement | null => root.querySelector(`[data-testid="${testId}"]`);
  const shownTask = (): string | undefined => get('task')?.dataset.taskId;
  const click = async (testId: string): Promise<void> => {
    get(testId)?.click();
    await flush();
  };
  return { store, root, cleanup, get, shownTask, click };
}

function stateWithDone(...ids: string[]): SharedState {
  const state = initialState();
  for (const id of ids) state.tasksDone[id] = true;
  return state;
}

describe('écran tâche', () => {
  it('respecte le contrat UiScreen et passe avant la fiche mission', () => {
    expect(isUiScreen(screen)).toBe(true);
    expect(screen.order).toBeLessThan(10);
  });

  it('montre une seule tâche, son geste et sa preuve', () => {
    const { root, shownTask, get } = setup();

    expect(root.querySelectorAll('[data-testid="task"]')).toHaveLength(1);
    expect(shownTask()).toBe('citerne');
    expect(root.querySelector('.task__gesture')?.textContent).toBe('Lire la jauge de la citerne.');
    expect(get('task-value')?.textContent).toBe('100 L');
  });

  it('saisit une valeur avec les boutons puis passe à la suivante', async () => {
    const { store, get, shownTask, click } = setup();

    await click('task-plus');
    await click('task-plus');
    await click('task-minus');
    expect(get('task-value')?.textContent).toBe('110 L');
    await click('task-submit');

    expect(store.getState().taskValues.citerne).toBe(110);
    expect(shownTask()).toBe('panneaux');
  });

  it('ne descend pas sous zéro', async () => {
    const { get, click } = setup({ initial: { ...initialState(), taskValues: { ...initialState().taskValues, citerne: 5 } } });

    await click('task-minus');
    expect(get('task-value')?.textContent).toBe('0 L');
  });

  it('enchaîne les tâches « fait » et annonce la réussite', async () => {
    const { root, store, shownTask, click } = setup({ initial: stateWithDone('citerne') });
    const listener = vi.fn();
    root.addEventListener(TASK_SUCCESS_EVENT, listener);

    expect(shownTask()).toBe('panneaux');
    await click('task-done');

    expect(store.getState().tasksDone.panneaux).toBe(true);
    expect(shownTask()).toBe('toile');
    expect(listener).toHaveBeenCalledOnce();
    expect((listener.mock.calls[0]?.[0] as CustomEvent).detail).toEqual({ taskId: 'panneaux' });
  });

  it('« pas fait » montre la suivante sans marquer la tâche faite, puis revient à elle', async () => {
    const all = MISSION.tasks.map((task) => task.id);
    const { store, shownTask, click } = setup({ initial: stateWithDone(...all.filter((id) => !['toile', 'journal'].includes(id))) });

    expect(shownTask()).toBe('toile');
    await click('task-skip');
    expect(shownTask()).toBe('journal');
    expect(store.getState().tasksDone.toile).toBe(false);
    expect(store.getState().lastSignOfLife).toBe(AT_14H);
    await click('task-skip');
    expect(shownTask()).toBe('toile');
  });

  it('fait passer devant la tâche d’une jauge basse', () => {
    const mission: Mission = { ...MISSION, gauges: { energy: 90, water: 90, shelter: 30 } };
    const { get, shownTask } = setup({ mission });

    expect(shownTask()).toBe('toile');
    expect(get('task')?.dataset.reason).toBe('gauge');
    expect(get('gauges-status')?.textContent).toBe('Jauge basse : Abri.');
  });

  it('fait disparaître une tâche marquée faite dans le store, sans recharger', async () => {
    const { store, shownTask } = setup();

    expect(shownTask()).toBe('citerne');
    await store.send({ method: 'POST', path: '/taches/citerne/valeur', body: { valeur: '150' } });

    expect(shownTask()).toBe('panneaux');
  });

  it('dit quand tout est fait', () => {
    const { get } = setup({ initial: stateWithDone(...MISSION.tasks.map((task) => task.id)) });

    expect(get('task')).toBeNull();
    expect(get('task-none')?.textContent).toBe('Tout est fait pour aujourd’hui.');
  });

  it('affiche le refus du store et garde la tâche', async () => {
    const memory = createMemoryStore({ now: () => AT_14H, initial: stateWithDone('citerne') });
    const store: StateStore = { ...memory, send: () => Promise.resolve({ ok: false, error: 'Réseau indisponible.' }) };
    const { get, shownTask, click } = setup({ store });

    await click('task-done');

    expect(get('task-error')?.textContent).toBe('Réseau indisponible.');
    expect(shownTask()).toBe('panneaux');
  });

  it('en mode fatigue, ne garde que la tâche et son bouton', () => {
    const { get, root } = setup({ initial: stateWithDone('citerne') });

    expect(get('task-done')?.hasAttribute('data-detail')).toBe(false);
    expect(get('task-skip')?.hasAttribute('data-detail')).toBe(true);
    expect(get('gauges')?.closest('[data-detail]')).not.toBeNull();
    expect(root.querySelectorAll('input, textarea')).toHaveLength(0);
  });

  it('se désabonne au démontage', async () => {
    const { store, cleanup, shownTask } = setup();

    cleanup();
    await store.send({ method: 'POST', path: '/taches/citerne/valeur', body: { valeur: '150' } });

    expect(shownTask()).toBe('citerne');
  });
});
