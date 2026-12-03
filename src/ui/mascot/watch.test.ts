// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { acknowledgeRequest, topAlert } from '../../domain/alerts';
import { checkGate } from '../../domain/gate';
import { DEFAULT_SETTINGS, INITIAL_HISTORY, react, type Intervention, type MascotSettings } from '../../domain/mascot';
import { MISSION } from '../../domain/mission';
import { initialState, type SharedState } from '../../domain/state';
import { createMemoryStore } from '../../store/memory-store';
import type { StateStore } from '../../store/store';
import { h } from '../screen';
import { TASK_SUCCESS_EVENT } from '../screens/tache';
import { chosenPlan, watch, WATCH_TICK_MS } from './watch';

/** 10 h au Namib : aucune alerte. */
const START = Date.UTC(2026, 11, 3, 8, 0);
/** 20 h 05 au Namib : heure des serpents. */
const SNAKE_TIME = Date.UTC(2026, 11, 3, 18, 5);
const MINUTE = 60_000;

async function go(hash: string): Promise<void> {
  const changed = new Promise((resolve) => window.addEventListener('hashchange', resolve, { once: true }));
  location.hash = hash;
  await changed;
}

/** Morceau de l'écran porte : boutons choisis et bouton de départ, avec leurs identifiants de test. */
function gateControls(duration: string, mode: string): HTMLButtonElement {
  const depart = h('button', { type: 'button', 'data-testid': 'porte-depart', disabled: '' }, 'Je sors');
  document.body.append(
    h('button', { 'data-testid': `duree-${duration}`, 'aria-pressed': 'true' }),
    h('button', { 'data-testid': 'duree-2h', 'aria-pressed': 'false' }),
    h('button', { 'data-testid': `mode-${mode}`, 'aria-pressed': 'true' }),
    depart,
  );
  return depart;
}

const pointerDown = (target: Element): void => {
  target.dispatchEvent(new Event('pointerdown', { bubbles: true }));
};

const taskSuccess = (taskId: string): void => {
  document.body.dispatchEvent(new CustomEvent(TASK_SUCCESS_EVENT, { bubbles: true, detail: { taskId } }));
};

describe('chosenPlan', () => {
  afterEach(() => document.body.replaceChildren());

  it('prend la durée et le mode par défaut de la porte sans écran porte', () => {
    expect(chosenPlan()).toEqual({ duration: '2h', mode: 'pied' });
  });

  it.each([
    ['4j', 'qrx16'],
    ['demi-journee', 'pied'],
  ])('lit les boutons enfoncés de la porte (%s, %s)', (duration, mode) => {
    gateControls(duration, mode);
    expect(chosenPlan()).toEqual({ duration, mode });
  });
});

describe('watch', () => {
  let clock: number;
  let store: StateStore;
  let tick: () => void;
  let settings: MascotSettings;
  let spoken: Intervention[];
  let alerts: boolean[];
  let stop: () => void;
  const stopTicker = vi.fn<() => void>();

  const start = (initial: SharedState = initialState()): void => {
    store = createMemoryStore({ now: () => clock, initial });
    stop = watch({
      context: { store, mission: MISSION, rng: () => 0.5, now: () => clock },
      settings: () => settings,
      onSpeak: (intervention) => spoken.push(intervention),
      onAlert: (active) => alerts.push(active),
      ticker: (callback, period) => {
        expect(period).toBe(WATCH_TICK_MS);
        tick = callback;
        return stopTicker;
      },
    });
  };
  const kinds = (): string[] => spoken.map((intervention) => intervention.situation);

  beforeEach(async () => {
    if (location.hash) await go('');
    clock = START;
    settings = DEFAULT_SETTINGS;
    spoken = [];
    alerts = [];
  });

  afterEach(() => {
    stop();
    document.body.replaceChildren();
  });

  it('commence sans alerte ni parole hors de la porte', () => {
    start();
    expect(topAlert(store.getState(), clock)).toBeNull();
    expect(alerts).toEqual([false]);
    expect(spoken).toEqual([]);
  });

  it('parle de la porte quand on y arrive, avec la phrase du domaine', async () => {
    start();
    await go('#porte');
    const expected = react({ kind: 'porte', check: checkGate(MISSION, chosenPlan()) }, settings, INITIAL_HISTORY, clock);
    expect(spoken).toEqual([expected]);
  });

  it('parle aussi quand l’application s’ouvre directement sur la porte', async () => {
    await go('#porte');
    start();
    expect(kinds()).toEqual(['porte']);
  });

  it('se tait en arrivant sur un autre écran', async () => {
    start();
    await go('#qg');
    expect(spoken).toEqual([]);
  });

  it('réagit à une tâche réussie, et ignore une tâche inconnue', () => {
    start();
    taskSuccess('inconnue');
    expect(spoken).toEqual([]);
    taskSuccess('citerne');
    expect(kinds()).toEqual(['tache-reussie']);
    expect(spoken[0]?.text).toContain(MISSION.tasks.find((task) => task.id === 'citerne')?.title);
  });

  it('dit pourquoi le départ est bloqué, même juste après avoir parlé', () => {
    const depart = gateControls('4j', 'pied');
    start();
    taskSuccess('citerne');
    pointerDown(depart);
    const check = checkGate(MISSION, { duration: '4j', mode: 'pied' });
    expect(kinds()).toEqual(['tache-reussie', 'depart-bloque']);
    expect(spoken[1]?.text).toContain(check.lines.find((line) => !line.ok)?.reason);
  });

  it('ignore les appuis ailleurs que sur « Je sors »', () => {
    gateControls('4j', 'pied');
    start();
    pointerDown(document.body);
    expect(spoken).toEqual([]);
  });

  it('remarque l’inactivité depuis le dernier signe de vie', () => {
    start({ ...initialState(), lastSignOfLife: START });
    clock = START + 5 * MINUTE;
    tick();
    expect(spoken).toEqual([]);
    clock = START + 11 * MINUTE;
    tick();
    expect(kinds()).toEqual(['inactivite']);
  });

  it('ne compte pas d’inactivité sans aucun signe de vie', () => {
    start();
    clock = START + 60 * MINUTE;
    tick();
    expect(spoken).toEqual([]);
  });

  it('se tait sous une alerte, et le signale jusqu’à l’acquittement', async () => {
    clock = SNAKE_TIME;
    start({ ...initialState(), lastSignOfLife: SNAKE_TIME - 60 * MINUTE });
    const alert = topAlert(store.getState(), clock);
    expect(alert).not.toBeNull();
    taskSuccess('citerne');
    tick();
    expect(spoken).toEqual([]);
    expect(alerts).toEqual([true, true]);
    await store.send(acknowledgeRequest(alert?.id ?? ''));
    expect(alerts.at(-1)).toBe(false);
  });

  it('cesse d’observer une fois arrêté', async () => {
    start();
    stop();
    taskSuccess('citerne');
    await go('#porte');
    expect(spoken).toEqual([]);
    expect(stopTicker).toHaveBeenCalled();
  });
});
