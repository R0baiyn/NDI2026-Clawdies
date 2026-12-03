/**
 * Le cockpit 3D (D-031) posé sur le poste de pilotage : la scène derrière, les aiguilles qui
 * suivent l'état partagé, les presses qui lancent les vraies actions, les panneaux HTML plaqués
 * sur les écrans du tableau de bord, et les commandes doublées de boutons accessibles.
 * Sans scène (WebGL absent), rien n'est monté (`null`) : le poste à panneaux reste tel quel.
 */
import type { OutingPlan } from '../../domain/risk';
import type { OutingDuration, OutingMode } from '../../domain/state';
import { intervalTicker, type Ticker } from '../../store/http-store';
import { h, type ScreenContext } from '../screen';
import { DEFAULT_PLAN } from '../screens/verdict';
import type { Shell } from '../shell';
import '../styles/cockpit3d.css';
import { type Binding, type Command, commandFor, type Inputs, type Local, readAll } from './bindings';
import type { DisplaySlot, StageFactory } from './contract';
import { attachDisplays } from './displays';
import { createProxies } from './proxies';

/** Les valeurs qui dépendent de l'heure (minutes sans signe de vie, fenêtre du verdict) sont relues à ce rythme. */
export const COCKPIT3D_TICK_MS = 30_000;

/** Les sélecteurs du formulaire « Raid envisagé » de l'écran verdict. */
const PLAN_SELECTS = { duration: 'verdict-duree', mode: 'verdict-mode' } as const;

/** La planche : ses instruments reliés à l'état, et ses écrans encastrés. */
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

const planSelect = (root: HTMLElement, field: keyof OutingPlan): HTMLSelectElement | null =>
  root.querySelector<HTMLSelectElement>(`select#${PLAN_SELECTS[field]}`);

/** Règle le formulaire du verdict, s'il est monté, comme le ferait le pilote (événement `change`). */
function showPlan(root: HTMLElement, plan: OutingPlan): void {
  for (const field of ['duration', 'mode'] as const) {
    const select = planSelect(root, field);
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

  let local: Local = { plan: DEFAULT_PLAN, sosArmed: false };
  const inputs = (): Inputs => ({ state: context.store.getState(), now: context.now(), mission: context.mission, local });

  const host = h('div', { class: 'cockpit3d__host' });
  const displays = attachDisplays(cockpit, host, panel.displays);
  const run = (command: Command | null): void => {
    if (command?.local) {
      local = command.local;
      showPlan(host, local.plan);
      render();
    }
    if (command?.send) void context.store.send(command.send);
  };
  const onPress = (instrument: string, control: string): void => run(commandFor(panel.bindings, instrument, control, inputs()));

  // Après le bandeau : l'ordre de tabulation reste bandeau, écrans, planche.
  (cockpit.querySelector('.cockpit__bar') ?? shell.slots.scenery).after(host);
  const stage = createStage({
    host,
    instruments: panel.bindings.map(({ instrument }) => instrument.spec),
    displays: panel.displays,
    now: context.now,
    reducedMotion,
    onPress,
    onDisplayMove: displays.move,
  });
  if (!stage) {
    displays.destroy();
    host.remove();
    return null;
  }

  const proxies = createProxies({ instruments: panel.bindings.map(({ instrument }) => instrument), stage, reducedMotion, onPress });
  host.after(proxies.element);
  cockpit.dataset.cockpit3d = 'on';

  const render = (): void => {
    for (const { id, pose, description } of readAll(panel.bindings, inputs())) {
      stage.setPose(id, pose);
      proxies.update(id, description);
    }
  };
  /** Le pilote change le raid envisagé dans le formulaire : les sélecteurs 3D suivent. */
  const onFormChange = (event: Event): void => {
    const select = event.target as HTMLSelectElement;
    const { plan } = local;
    if (select.id === PLAN_SELECTS.duration) local = { ...local, plan: { ...plan, duration: select.value as OutingDuration } };
    else if (select.id === PLAN_SELECTS.mode) local = { ...local, plan: { ...plan, mode: select.value as OutingMode } };
    else return;
    render();
  };

  render();
  host.addEventListener('change', onFormChange);
  const unsubscribe = context.store.subscribe((event) => {
    if (event.kind === 'state') render();
  });
  const stopTicker = ticker(render, COCKPIT3D_TICK_MS);

  return () => {
    unsubscribe();
    stopTicker();
    host.removeEventListener('change', onFormChange);
    stage.destroy();
    displays.destroy();
    proxies.element.remove();
    host.remove();
    delete cockpit.dataset.cockpit3d;
  };
}
