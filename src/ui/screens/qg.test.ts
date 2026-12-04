// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { MISSION } from '../../domain/mission';
import { initialState, type SharedState } from '../../domain/state';
import { SILENCE_AFTER_MS } from '../../domain/vigilance';
import { createMemoryStore } from '../../store/memory-store';
import { isUiScreen } from '../screen';
import { formatPoint, formatTime, screen, silenceDial, statusLampStates, statusLamps } from './qg';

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

  it.each([
    ['OK', allDone(NOW - MINUTE), ['on', 'off', 'off']],
    ['RALENTI', allDone(null), ['off', 'alert', 'off']],
    ['SILENCE', allDone(NOW - SILENCE_AFTER_MS), ['off', 'off', 'alert']],
  ])('allume le seul voyant %s', (status, state, states) => {
    const { root } = setup(state);
    const lamps = [...root.querySelectorAll('[data-testid="hq-lamps"] .lamp')];

    expect(lamps.map((lamp) => lamp.getAttribute('data-state'))).toEqual(states);
    expect(lamps.map((lamp) => lamp.textContent?.split(' ')[0].toUpperCase())).toEqual(['OK', 'RALENTI', 'SILENCE']);
    expect(statusLamps(status as 'OK')).toHaveLength(3);
  });

  it.each([
    [10 * MINUTE, 10, 'ok', 'liaison normale'],
    [45 * MINUTE, 45, 'warn', 'ralenti'],
    [SILENCE_AFTER_MS, 120, 'danger', 'silence'],
    [10 * SILENCE_AFTER_MS, 180, 'danger', 'silence'],
  ])('le cadran de silence lit %i ms : %i min, %s', (silentFor, minutes, tone, word) => {
    const element = silenceDial(silentFor);

    expect(element?.getAttribute('aria-valuenow')).toBe(String(minutes));
    expect(element?.getAttribute('data-tone')).toBe(tone);
    expect(element?.querySelector('.dial__word')?.textContent).toBe(word);
    expect(element?.querySelector('.dial__value')?.textContent).toBe(`${minutes} min`);
  });

  it('pas de cadran de silence tant qu’aucun signe de vie n’est connu', () => {
    expect(silenceDial(null)).toBeNull();
    expect(setup(allDone(null)).root.querySelector('[role="meter"]')).toBeNull();
    expect(setup(allDone(NOW - MINUTE)).root.querySelector('[role="meter"]')).not.toBeNull();
  });

  it('montre le dernier point GPS et le dernier signe de vie', () => {
    const { text } = setup(allDone(NOW - MINUTE));

    expect(text('hq-gps')).toBe('24,7275° S 15,3418° E');
    expect(text('hq-life')).toBe('12:06');
  });

  it('montre la position partagée par l’explorateur à la place de la trace', () => {
    const state = allDone(NOW - MINUTE);
    state.position = { lat100: -2450, lon100: 1520, at: NOW };
    const { root, text } = setup(state);

    expect(text('hq-gps')).toBe('24,5000° S 15,2000° E');
    expect(root.textContent).toContain('Position partagée');
  });

  it('signale un SOS actif, et rien sans SOS', () => {
    const state = allDone(NOW - MINUTE);
    expect(setup(state).text('hq-sos')).toBeUndefined();

    state.sos = { active: true, at: NOW - MINUTE };
    expect(setup(state).text('hq-sos')).toBe('SOS reçu à 12:06');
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

  it('affiche les minutes et envoie un signe de vie', async () => {
    const { store, root, text } = setup(allDone(null));

    expect(text('hq-minutes')).toBe('—');
    expect(root.querySelector('a[href="#reflexes"]')?.textContent).toContain('Jeu des réflexes');
    root.querySelector<HTMLButtonElement>('[data-testid="hq-sign"]')?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(store.getState().lastSignOfLife).toBe(NOW);
    expect(text('hq-status')).toBe('OK');
    expect(text('hq-minutes')).toBe('0 MIN');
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

describe('états des voyants du QG', () => {
  it.each([
    ['OK', ['on', 'off', 'off']],
    ['RALENTI', ['off', 'alert', 'off']],
    ['SILENCE', ['off', 'off', 'alert']],
  ] as const)('seul le voyant du statut %s est allumé', (status, states) => {
    expect(statusLampStates(status)).toEqual(states);
  });
});
