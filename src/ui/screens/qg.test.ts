// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { MISSION } from '../../domain/mission';
import { initialState, type SharedState } from '../../domain/state';
import { SILENCE_AFTER_MS } from '../../domain/vigilance';
import { createMemoryStore } from '../../store/memory-store';
import { isUiScreen } from '../screen';
import { formatPoint, formatTime, screen } from './qg';

const NOW = Date.UTC(2026, 11, 3, 10, 7);
const MINUTE = 60_000;

function allDone(lastSignOfLife: number | null): SharedState {
  const state = initialState();
  for (const task of MISSION.tasks) state.tasksDone[task.id] = true;
  return { ...state, lastSignOfLife };
}

function setup(initial: SharedState) {
  const store = createMemoryStore({ now: () => NOW, initial });
  const root = document.createElement('div');
  const cleanup = screen.mount(root, { store, mission: MISSION, rng: () => 0.5, now: () => NOW });
  const text = (testId: string): string | null | undefined => root.querySelector(`[data-testid="${testId}"]`)?.textContent;
  return { store, root, cleanup, text };
}

describe('écran statut QG', () => {
  it('respecte le contrat UiScreen', () => {
    expect(isUiScreen(screen)).toBe(true);
  });

  it.each([
    ['OK', allDone(NOW - MINUTE)],
    ['RALENTI', allDone(null)],
    ['SILENCE', allDone(NOW - SILENCE_AFTER_MS)],
  ])('montre le statut %s', (status, state) => {
    const { root, text } = setup(state);

    expect(text('hq-status')).toBe(status);
    expect(root.querySelector('[data-testid="hq-status"]')?.getAttribute('data-status')).toBe(status);
  });

  it('montre le dernier point GPS et le dernier signe de vie', () => {
    const { text } = setup(allDone(NOW - MINUTE));

    expect(text('hq-gps')).toBe('24,7275° S 15,3418° E');
    expect(text('hq-life')).toBe('12:06');
  });

  it('affiche le message du QG comme du texte, jamais comme du HTML', () => {
    const { root, text } = setup({ ...allDone(NOW), hqMessage: '<b>Rentrez</b> avant 18 h' });

    expect(text('hq-message')).toBe('<b>Rentrez</b> avant 18 h');
    expect(root.querySelector('b')).toBeNull();
  });

  it('n’affiche aucun bloc de message sans message', () => {
    const { root } = setup(allDone(NOW));

    expect(root.querySelector('[data-testid="hq-message"]')).toBeNull();
  });

  it('tient le journal des tâches à jour quand l’état change', async () => {
    const { store, root, text } = setup(initialState());
    const first = (): string | null | undefined => root.querySelector('[data-testid="hq-journal"] li')?.textContent;

    expect(first()).toBe('Niveau de la citerne : pas fait');
    expect(text('hq-life')).toBe('aucun');
    await store.send({ method: 'POST', path: '/taches/citerne/valeur', body: { valeur: '120' } });

    expect(first()).toBe('Niveau de la citerne : 120 L');
    expect(text('hq-life')).toBe('12:07');
  });

  it('se désabonne au démontage', async () => {
    const { store, cleanup, text } = setup(initialState());

    cleanup();
    await store.send({ method: 'POST', path: '/qg/message', body: { texte: 'Bonjour' } });

    expect(text('hq-message')).toBeUndefined();
  });
});

describe('formats du QG', () => {
  it.each([
    [{ lat: -24.7275, lon: 15.3418 }, '24,7275° S 15,3418° E'],
    [{ lat: 1.5, lon: -2.25 }, '1,5000° N 2,2500° O'],
  ])('formatPoint(%o)', (point, expected) => {
    expect(formatPoint(point)).toBe(expected);
  });

  it.each([
    [null, 'aucun'],
    [Date.UTC(2026, 11, 3, 23, 5), '01:05'],
  ])('formatTime(%s)', (at, expected) => {
    expect(formatTime(at)).toBe(expected);
  });
});
