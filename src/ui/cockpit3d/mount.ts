/**
 * Le cockpit 3D (D-031, D-032) posé sur le poste de pilotage : la scène remplit la fenêtre, les
 * aiguilles et les écrans suivent l'état partagé, les presses lancent les vraies actions, et
 * chaque commande est doublée d'un bouton accessible. L'interrupteur « Poste classique » rend
 * le poste à panneaux de S023, qui offre le retour au cockpit.
 * Sans scène (WebGL absent), rien n'est monté (`null`) : le poste à panneaux reste tel quel.
 */
import type { ActionRequest } from '../../domain/actions';
import type { OutingPlan } from '../../domain/risk';
import type { OutingDuration, OutingMode } from '../../domain/state';
import { intervalTicker, type Ticker } from '../../store/http-store';
import { h, type ScreenContext } from '../screen';
import { DEFAULT_PLAN } from '../screens/verdict';
import type { Shell } from '../shell';
import '../styles/cockpit3d.css';
import {
  ANNOUNCE_KEYS,
  type Binding,
  bindCockpit,
  type Command,
  commandFor,
  type Inputs,
  type Local,
  readAll,
  settleLocal,
} from './bindings';
import type { DisplaySlot, Stage, StageFactory } from './contract';
import { DISPLAY_ANNOUNCE_KEYS, DISPLAY_COMMANDS, DISPLAY_CONTENTS } from './displays';
import { DISPLAYS, INSTRUMENTS } from './panel';
import { createProxies } from './proxies';
import { createStage } from './stage';

/** Les valeurs qui dépendent de l'heure (minutes sans signe de vie, retards, fenêtre du verdict) sont relues à ce rythme. */
export const COCKPIT3D_TICK_MS = 30_000;

export const RETURN_LABEL = 'Retour au cockpit';

/** Les sélecteurs du formulaire « Raid envisagé » de l'écran verdict. */
const PLAN_SELECTS = { duration: 'verdict-duree', mode: 'verdict-mode' } as const;

/** La planche : ses instruments reliés à l'état, et ses écrans. */
export interface Dashboard {
  readonly bindings: readonly Binding<unknown>[];
  readonly displays: readonly DisplaySlot[];
}

export interface Cockpit3dOptions {
  readonly createStage: StageFactory;
  readonly panel: Dashboard;
  readonly reducedMotion: boolean;
  readonly ticker?: Ticker;
}

/** Règle le formulaire du verdict, s'il est monté, comme le ferait le pilote (événement `change`). */
function showPlan(root: HTMLElement, plan: OutingPlan): void {
  for (const field of ['duration', 'mode'] as const) {
    const select = root.querySelector<HTMLSelectElement>(`select#${PLAN_SELECTS[field]}`);
    if (!select || select.value === plan[field]) continue;
    select.value = plan[field];
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }
}

export function mountCockpit3d(
  shell: Shell,
  context: ScreenContext,
  { createStage, panel, reducedMotion, ticker = intervalTicker }: Cockpit3dOptions,
): (() => void) | null {
  const cockpit = shell.slots.scenery.parentElement;
  if (shell.layout !== 'cockpit' || !cockpit) return null;

  let local: Local = { plan: DEFAULT_PLAN, sosArmed: false, draft: null, skipped: [], error: null, offline: null };
  const inputs = (): Inputs => {
    const state = context.store.getState();
    local = settleLocal(state, local);
    return { state, now: context.now(), mission: context.mission, local };
  };

  /** Le pilote change le raid envisagé dans le formulaire du poste classique : les sélecteurs 3D suivent. */
  const onFormChange = (event: Event): void => {
    const select = event.target as HTMLSelectElement;
    const { plan } = local;
    if (select.id === PLAN_SELECTS.duration) local = { ...local, plan: { ...plan, duration: select.value as OutingDuration } };
    else if (select.id === PLAN_SELECTS.mode) local = { ...local, plan: { ...plan, mode: select.value as OutingMode } };
    else return;
    refresh();
  };
  cockpit.addEventListener('change', onFormChange);

  const returnButton = h('button', { type: 'button', class: 'cockpit3d__return' }, RETURN_LABEL);
  let stop: (() => void) | null = null;
  /** Redessine la scène montée, s'il y en a une. */
  let refresh = (): void => undefined;

  const showClassic = (): void => {
    stop?.();
    stop = null;
    (cockpit.querySelector('.cockpit__bar') ?? cockpit).append(returnButton);
    returnButton.focus();
  };

  /** Monte la scène ; faux si elle n'a pas pu naître. */
  const start = (): boolean => {
    const host = h('div', { class: 'cockpit3d__host' });
    cockpit.prepend(host);
    let stage: Stage | null = null;
    let proxies: ReturnType<typeof createProxies> | null = null;
    const render = (): void => {
      const current = inputs();
      for (const { id, pose, description } of readAll(panel.bindings, current)) {
        stage?.setPose(id, pose);
        proxies?.update(id, description, ANNOUNCE_KEYS[id]?.(current));
      }
      for (const { id } of panel.displays) {
        const content = DISPLAY_CONTENTS[id]?.(current);
        if (!content) continue;
        stage?.setDisplay(id, content);
        proxies?.showDisplay(id, content, DISPLAY_ANNOUNCE_KEYS[id]?.(current));
      }
    };
    /** Envoie l'action ; un refus s'affiche sur l'écran pressé (la radio du QG pour un instrument), un succès l'efface. */
    const send = async (request: ActionRequest, display: string): Promise<void> => {
      const result = await context.store.send(request);
      if (result.ok && local.error?.display !== display) return;
      local = { ...local, error: result.ok ? null : { display, message: result.error } };
      refresh();
    };
    const run = (command: Command | null, display: string): void => {
      if (command?.view === 'classic') return showClassic();
      if (command?.local) {
        local = command.local;
        showPlan(cockpit, local.plan);
        render();
      }
      if (command?.send) void send(command.send, display);
    };
    const onPress = (target: string, control: string): void => {
      const current = inputs();
      const onDisplay = DISPLAY_COMMANDS[target]?.[control];
      run(onDisplay ? onDisplay(current) : commandFor(panel.bindings, target, control, current), onDisplay ? target : 'qg');
    };
    try {
      stage = createStage({
        host,
        instruments: panel.bindings.map(({ instrument }) => instrument.spec),
        displays: panel.displays,
        now: context.now,
        reducedMotion,
        onPress,
      });
    } catch {
      // Une scène qui plante à la naissance vaut une scène absente : le poste à panneaux reste.
      stage = null;
    }
    if (!stage) {
      host.remove();
      return false;
    }
    const scene = stage;
    const proxied = createProxies({
      instruments: panel.bindings.map(({ instrument }) => instrument),
      displays: panel.displays,
      stage: scene,
      reducedMotion,
      onPress,
    });
    proxies = proxied;
    host.after(proxied.element);
    returnButton.remove();
    cockpit.dataset.cockpit3d = 'on';
    render();
    refresh = render;
    // La liaison perdue s'affiche sur la radio du QG jusqu'au prochain état reçu.
    const unsubscribe = context.store.subscribe((event) => {
      const offline = event.kind === 'error' ? event.message : null;
      if (offline !== local.offline) local = { ...local, offline };
      render();
    });
    const stopTicker = ticker(render, COCKPIT3D_TICK_MS);
    stop = () => {
      refresh = () => undefined;
      unsubscribe();
      stopTicker();
      scene.destroy();
      proxied.element.remove();
      host.remove();
      delete cockpit.dataset.cockpit3d;
    };
    return true;
  };

  returnButton.addEventListener('click', () => {
    if (start()) cockpit.querySelector<HTMLElement>('.cockpit3d__proxies')?.focus();
  });

  if (!start()) {
    cockpit.removeEventListener('change', onFormChange);
    return null;
  }
  return () => {
    stop?.();
    returnButton.remove();
    cockpit.removeEventListener('change', onFormChange);
  };
}

/** Le vrai cockpit : la scène de S026, la planche de S027, le mouvement réduit du système. */
export function startCockpit3d(shell: Shell, context: ScreenContext): (() => void) | null {
  return mountCockpit3d(shell, context, {
    createStage,
    panel: { bindings: bindCockpit(INSTRUMENTS), displays: DISPLAYS },
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  });
}
