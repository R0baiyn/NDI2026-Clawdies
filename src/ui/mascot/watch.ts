/**
 * Les yeux de Toktok : observe l'état réel (écran courant, porte de sortie, tâche réussie,
 * inactivité, alerte) et demande au domaine (`react`) s'il faut parler. Aucune règle ici :
 * seulement traduire ce qui se passe en `Situation`.
 */
import { topAlert } from '../../domain/alerts';
import { checkGate } from '../../domain/gate';
import { INITIAL_HISTORY, react, type Intervention, type MascotHistory, type MascotSettings, type Situation } from '../../domain/mascot';
import type { OutingPlan } from '../../domain/risk';
import { OUTING_DURATIONS, OUTING_MODES } from '../../domain/state';
import { nextTask } from '../../domain/tasks';
import { intervalTicker, type Ticker } from '../../store/http-store';
import type { ScreenContext } from '../screen';
import { TASK_SUCCESS_EVENT } from '../screens/tache';

/** Rythme auquel on regarde l'inactivité et les alertes (elles dépendent de l'heure). */
export const WATCH_TICK_MS = 30_000;

/** Écran de la porte de sortie (`src/ui/screens/porte.ts`) et son bouton de départ. */
export const GATE_SCREEN_ID = 'porte';
const DEPART_SELECTOR = '[data-testid="porte-depart"]';

export interface WatchOptions {
  readonly context: ScreenContext;
  readonly settings: () => MascotSettings;
  readonly onSpeak: (intervention: Intervention) => void;
  /** Vrai tant qu'une alerte occupe l'écran : Toktok s'efface. */
  readonly onAlert: (active: boolean) => void;
  readonly ticker?: Ticker;
}

const pressedValue = <T extends string>(name: string, values: readonly T[], fallback: T): T => {
  const testId = document.querySelector<HTMLElement>(`[data-testid^="${name}-"][aria-pressed="true"]`)?.dataset.testid;
  return values.find((value) => testId === `${name}-${value}`) ?? fallback;
};

/** Durée et mode choisis sur la porte (les premiers par défaut, comme l'écran). */
export function chosenPlan(): OutingPlan {
  return {
    duration: pressedValue('duree', OUTING_DURATIONS, OUTING_DURATIONS[0]),
    mode: pressedValue('mode', OUTING_MODES, OUTING_MODES[0]),
  };
}

const currentScreenId = (): string => location.hash.slice(1);

export function watch({ context, settings, onSpeak, onAlert, ticker = intervalTicker }: WatchOptions): () => void {
  const { store, mission, now } = context;
  let history: MascotHistory = INITIAL_HISTORY;

  const consider = (situation: Situation): void => {
    const alert = topAlert(store.getState(), now());
    const seen: Situation = alert ? { kind: 'alerte', alertId: alert.id } : situation;
    const intervention = react(seen, settings(), history, now());
    if (intervention === null) return;
    history = { lastAt: intervention.at };
    onSpeak(intervention);
  };

  const gate = (): ReturnType<typeof checkGate> => checkGate(mission, chosenPlan());

  const onScreen = (): void => {
    if (currentScreenId() === GATE_SCREEN_ID) consider({ kind: 'porte', check: gate() });
  };

  const onTaskSuccess = (event: Event): void => {
    const taskId: unknown = (event as CustomEvent<{ taskId?: unknown }>).detail?.taskId;
    const task = mission.tasks.find((candidate) => candidate.id === taskId);
    if (task) consider({ kind: 'tache-reussie', task, next: nextTask(store.getState(), mission.gauges) });
  };

  /** Le bouton « Je sors » est désactivé quand une ligne est rouge : on guette l'appui quand même. */
  const onPointerDown = (event: Event): void => {
    if (event.target instanceof Element && event.target.closest(DEPART_SELECTOR)) {
      consider({ kind: 'depart-bloque', check: gate() });
    }
  };

  const onTick = (): void => {
    const state = store.getState();
    onAlert(topAlert(state, now()) !== null);
    if (state.lastSignOfLife === null) return;
    consider({ kind: 'inactivite', idleMs: now() - state.lastSignOfLife, vigilance: state.vigilance });
  };

  window.addEventListener('hashchange', onScreen);
  document.addEventListener(TASK_SUCCESS_EVENT, onTaskSuccess);
  document.addEventListener('pointerdown', onPointerDown, true);
  const unsubscribe = store.subscribe((event) => {
    if (event.kind === 'state') onAlert(topAlert(event.state, now()) !== null);
  });
  const stopTicker = ticker(onTick, WATCH_TICK_MS);
  onAlert(topAlert(store.getState(), now()) !== null);
  onScreen();

  return () => {
    window.removeEventListener('hashchange', onScreen);
    document.removeEventListener(TASK_SUCCESS_EVENT, onTaskSuccess);
    document.removeEventListener('pointerdown', onPointerDown, true);
    unsubscribe();
    stopTicker();
  };
}
