/**
 * Le cockpit 3D (D-031) posé sur le poste de pilotage : la scène derrière, les aiguilles qui
 * suivent l'état partagé, les presses qui lancent les vraies actions, les panneaux HTML plaqués
 * sur les écrans du tableau de bord, et les commandes doublées de boutons accessibles.
 * Sans scène (WebGL absent), rien n'est monté : le poste à panneaux reste tel quel.
 */
import { intervalTicker, type Ticker } from '../../store/http-store';
import { h, type ScreenContext } from '../screen';
import type { Shell } from '../shell';
import '../styles/cockpit3d.css';
import { type Binding, type Command, commandFor, readAll } from './bindings';
import type { DisplaySlot, StageFactory } from './contract';
import { attachDisplays } from './displays';
import { createProxies } from './proxies';

/** Les valeurs qui dépendent de l'heure (minutes sans signe de vie, fenêtre du verdict) sont relues à ce rythme. */
export const COCKPIT3D_TICK_MS = 30_000;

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

/** Le SOS passe par le bouton de la coque : un appui ouvre la confirmation, le suivant confirme. */
function pressSos(slot: HTMLElement): void {
  slot.querySelector<HTMLButtonElement>('[data-testid="sos-open"], [data-testid="sos-confirm"]')?.click();
}

export function mountCockpit3d(
  shell: Shell,
  context: ScreenContext,
  { createStage, panel, reducedMotion, ticker = intervalTicker }: Cockpit3dOptions,
): () => void {
  const cockpit = shell.slots.scenery.parentElement;
  if (shell.layout !== 'cockpit' || !cockpit) return () => undefined;

  const run = (command: Command | null): void => {
    if (command?.kind === 'send') void context.store.send(command.request);
    else if (command?.kind === 'sos') pressSos(shell.slots.sos);
  };
  const onPress = (instrument: string, control: string): void =>
    run(commandFor(panel.bindings, instrument, control, context.store.getState(), context.now()));

  const host = h('div', { class: 'cockpit3d__host', 'aria-hidden': 'true' });
  cockpit.prepend(host);
  const displays = attachDisplays(cockpit, panel.displays);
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
    return () => undefined;
  }

  const proxies = createProxies({ instruments: panel.bindings.map(({ instrument }) => instrument), stage, reducedMotion, onPress });
  cockpit.append(proxies.element);
  cockpit.dataset.cockpit3d = 'on';

  const render = (): void => {
    for (const { id, pose, description } of readAll(panel.bindings, context.store.getState(), context.now())) {
      stage.setPose(id, pose);
      proxies.update(id, description);
    }
  };
  render();
  const unsubscribe = context.store.subscribe((event) => {
    if (event.kind === 'state') render();
  });
  const stopTicker = ticker(render, COCKPIT3D_TICK_MS);

  return () => {
    unsubscribe();
    stopTicker();
    stage.destroy();
    displays.destroy();
    proxies.element.remove();
    host.remove();
    delete cockpit.dataset.cockpit3d;
  };
}
