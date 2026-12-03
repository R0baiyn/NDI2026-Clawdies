// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MISSION } from '../../domain/mission';
import { initialState, OUTING_DURATIONS, OUTING_MODES } from '../../domain/state';
import { createMemoryStore } from '../../store/memory-store';
import type { StateStore } from '../../store/store';
import { h, type ScreenContext } from '../screen';
import { screen as verdictScreen } from '../screens/verdict';
import { createSlots, type Shell } from '../shell';
import { mountSos, SOS_CANCEL_REQUEST } from '../sos';
import { type Binding, type Inputs, nextOf, send, sos } from './bindings';
import type { Instrument, InstrumentPose, Stage, StageFactory, StageOptions } from './contract';
import { COCKPIT3D_TICK_MS, type Dashboard, mountCockpit3d } from './mount';

const NOW = Date.UTC(2026, 11, 4, 8, 0);

/** Doublure d'instrument : un voyant SOS qui a deux commandes. */
const sosLamp: Instrument<boolean> = {
  spec: { id: 'sos', label: 'Appel au QG', position: [0, 0, 0], parts: [] },
  controls: [
    { id: 'press', label: 'SOS', kind: 'button' },
    { id: 'cancel', label: 'Annuler le SOS', kind: 'button' },
  ],
  pose: (on) => ({ bulb: { glow: on ? 1 : 0 } }),
  describe: (on) => (on ? 'SOS envoyé' : 'aucun SOS'),
};

const clockDial: Instrument<number> = {
  spec: { id: 'clock', label: 'Horloge', position: [0, 0, 0], parts: [] },
  controls: [],
  pose: (now) => ({ hand: { rotation: [0, 0, now] } }),
  describe: (now) => `${now}`,
};

/** Doublure du sélecteur de raid : montre le raid envisagé, deux commandes rotatives. */
const planKnob: Instrument<string> = {
  spec: { id: 'plan', label: 'Raid envisagé', position: [0, 0, 0], parts: [] },
  controls: [
    { id: 'duration', label: 'Durée', kind: 'selector' },
    { id: 'mode', label: 'Moyen', kind: 'selector' },
  ],
  pose: (text) => ({ knob: { color: text } }),
  describe: (text) => text,
};

const PANEL: Dashboard = {
  bindings: [
    { instrument: sosLamp, value: ({ state }: Inputs) => state.sos.active, commands: { press: sos, cancel: send(SOS_CANCEL_REQUEST) } },
    { instrument: clockDial, value: ({ now }: Inputs) => now },
    {
      instrument: planKnob,
      value: ({ plan }: Inputs) => `${plan.duration} ${plan.mode}`,
      commands: {
        duration: ({ plan }: Inputs) => ({ kind: 'plan', plan: { ...plan, duration: nextOf(OUTING_DURATIONS, plan.duration) } }),
        mode: ({ plan }: Inputs) => ({ kind: 'plan', plan: { ...plan, mode: nextOf(OUTING_MODES, plan.mode) } }),
      },
    },
  ] as Binding<unknown>[],
  displays: [
    { id: 'tache', position: [0, 0, 0], size: [0.4, 0.25] },
    { id: 'center', position: [0, 0, 0], size: [0.6, 0.4] },
  ],
};

/** Doublure de scène : retient les poses et les appels. */
function fakeStage() {
  const poses = new Map<string, InstrumentPose>();
  const stage = {
    setPose: vi.fn((id: string, pose: InstrumentPose) => void poses.set(id, pose)),
    highlight: vi.fn<Stage['highlight']>(),
    lookAt: vi.fn<Stage['lookAt']>(),
    destroy: vi.fn<Stage['destroy']>(),
  };
  let options: StageOptions | undefined;
  const create = vi.fn((given: StageOptions) => {
    options = given;
    return stage;
  });
  return { stage, poses, create, options: () => options as StageOptions };
}

describe('cockpit 3D', () => {
  let clock: number;
  let store: StateStore;
  let context: ScreenContext;
  let shell: Shell;
  let cockpit: HTMLElement;
  let tick: () => void;
  let stopTicker: ReturnType<typeof vi.fn<() => void>>;
  let stopSos: () => void;
  let stopVerdict: () => void;

  const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
  const mount = (create: StageFactory): (() => void) =>
    mountCockpit3d(shell, context, {
      createStage: create,
      panel: PANEL,
      reducedMotion: false,
      ticker: (callback, period) => {
        expect(period).toBe(COCKPIT3D_TICK_MS);
        tick = callback;
        return stopTicker;
      },
    });
  const proxy = (label: string): HTMLButtonElement => {
    const found = [...cockpit.querySelectorAll<HTMLButtonElement>('.cockpit3d__proxies button')].find(
      (button) => button.textContent === label,
    );
    if (!found) throw new Error(label);
    return found;
  };

  beforeEach(() => {
    clock = NOW;
    store = createMemoryStore({ now: () => clock, initial: { ...initialState(), lastSignOfLife: NOW } });
    context = { store, mission: MISSION, rng: () => 0.5, now: () => clock };
    const slots = createSlots();
    const panel = h('section', { class: 'panel', 'data-panel': 'tache' }, h('h2', {}, 'Tâche'));
    const center = h('main', { 'data-panel': 'center' });
    cockpit = h(
      'div',
      { class: 'cockpit', 'data-layout': 'cockpit' },
      slots.scenery,
      h('div', { class: 'cockpit__bar' }, slots.sos),
      panel,
      center,
    );
    document.body.append(cockpit);
    shell = { layout: 'cockpit', slots, destroy: () => cockpit.remove() };
    stopSos = mountSos(slots.sos, context, () => () => undefined);
    stopVerdict = verdictScreen.mount(center, context);
    stopTicker = vi.fn<() => void>();
  });
  afterEach(() => {
    stopSos();
    stopVerdict();
    document.body.replaceChildren();
  });

  it('sans scène (fabrique null), ne monte rien : le poste à panneaux reste intact', () => {
    const before = cockpit.outerHTML;
    const create = vi.fn(() => null);
    const unmount = mount(create);

    expect(create).toHaveBeenCalledOnce();
    expect(cockpit.outerHTML).toBe(before);
    expect(stopTicker).not.toHaveBeenCalled();
    unmount();
    expect(cockpit.outerHTML).toBe(before);
  });

  it('en coque compacte, ne demande même pas de scène', () => {
    const create = vi.fn(() => null);
    shell = { ...shell, layout: 'compact' };
    mount(create)();
    expect(create).not.toHaveBeenCalled();
  });

  it('donne à la scène son hôte, ses instruments, ses écrans et l’heure', () => {
    const fake = fakeStage();
    mount(fake.create);
    const options = fake.options();

    expect(options.host.parentElement).toBe(cockpit);
    expect(options.host.previousElementSibling?.className).toBe('cockpit__bar');
    expect([...options.host.children].map((element) => (element as HTMLElement).dataset.panel)).toEqual(['tache', 'center']);
    expect(options.instruments.map(({ id }) => id)).toEqual(['sos', 'clock', 'plan']);
    expect(options.displays).toBe(PANEL.displays);
    expect(options.now()).toBe(NOW);
    expect(cockpit.dataset.cockpit3d).toBe('on');
  });

  it('pose chaque instrument au montage, puis à chaque changement d’état et à chaque battement', async () => {
    const fake = fakeStage();
    mount(fake.create);
    expect(fake.poses.get('sos')).toEqual({ bulb: { glow: 0 } });
    expect(fake.poses.get('clock')).toEqual({ hand: { rotation: [0, 0, NOW] } });

    await store.send({ method: 'POST', path: '/sos', body: {} });
    expect(fake.poses.get('sos')).toEqual({ bulb: { glow: 1 } });
    expect(cockpit.querySelector('.cockpit3d__live')?.textContent).toBe('Appel au QG : SOS envoyé');

    clock = NOW + 60_000;
    tick();
    expect(fake.poses.get('clock')).toEqual({ hand: { rotation: [0, 0, NOW + 60_000] } });
  });

  it('une presse sur le SOS passe par le bouton de la coque : la première demande confirmation, la seconde envoie', async () => {
    const fake = fakeStage();
    mount(fake.create);
    const press = fake.options().onPress;

    press('sos', 'press');
    await settle();
    expect(store.getState().sos.active).toBe(false);
    expect(shell.slots.sos.querySelector('[data-testid="sos-confirm"]')).not.toBeNull();

    press('sos', 'press');
    await settle();
    expect(store.getState().sos.active).toBe(true);

    press('sos', 'press');
    await settle();
    expect(store.getState().sos.active).toBe(true);
  });

  it('une presse sur une commande d’action envoie l’action au store ; une commande inconnue ne fait rien', async () => {
    const fake = fakeStage();
    await store.send({ method: 'POST', path: '/sos', body: {} });
    mount(fake.create);
    const sendSpy = vi.spyOn(store, 'send');

    fake.options().onPress('clock', 'press');
    expect(sendSpy).not.toHaveBeenCalled();

    proxy('Annuler le SOS').click();
    expect(sendSpy).toHaveBeenCalledWith(SOS_CANCEL_REQUEST);
    await settle();
    expect(store.getState().sos.active).toBe(false);
  });

  it('plaque les panneaux sur leurs écrans quand la scène bouge', () => {
    const fake = fakeStage();
    mount(fake.create);
    fake.options().onDisplayMove('tache', 'matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,5,6,0,1)');
    expect(cockpit.querySelector<HTMLElement>('[data-panel="tache"]')?.style.transform).toBe(
      'matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,5,6,0,1)',
    );
  });

  it('un sélecteur de raid règle le formulaire du verdict, qui recalcule ; le formulaire règle le sélecteur', () => {
    const fake = fakeStage();
    mount(fake.create);
    const durationSelect = cockpit.querySelector<HTMLSelectElement>('#verdict-duree');
    const modeSelect = cockpit.querySelector<HTMLSelectElement>('#verdict-mode');
    const verdictBefore = cockpit.querySelector('[data-testid="verdict"]');
    expect(fake.poses.get('plan')).toEqual({ knob: { color: '2h pied' } });

    fake.options().onPress('plan', 'duration');
    expect(durationSelect?.value).toBe('demi-journee');
    expect(cockpit.querySelector('[data-testid="verdict"]')).not.toBe(verdictBefore);
    expect(fake.poses.get('plan')).toEqual({ knob: { color: 'demi-journee pied' } });

    if (modeSelect) modeSelect.value = 'qrx16';
    modeSelect?.dispatchEvent(new Event('change', { bubbles: true }));
    expect(fake.poses.get('plan')).toEqual({ knob: { color: 'demi-journee qrx16' } });

    fake.options().onPress('plan', 'mode');
    expect(modeSelect?.value).toBe('pied');
  });

  it('pendant une sortie, le raid montré est la sortie en cours', async () => {
    const fake = fakeStage();
    mount(fake.create);
    await store.send({ method: 'POST', path: '/sortie/depart', body: { duree: '4j', mode: 'qrx16' } });
    expect(fake.poses.get('plan')).toEqual({ knob: { color: '4j qrx16' } });
  });

  it('le focus sur un bouton accessible met l’instrument en avant', () => {
    const fake = fakeStage();
    mount(fake.create);
    proxy('SOS').focus();
    expect(fake.stage.highlight).toHaveBeenLastCalledWith('sos', 'press');
    expect(fake.stage.lookAt).toHaveBeenLastCalledWith('sos');
  });

  it('le nettoyage retire abonnements, battement, scène, boutons et transformations', async () => {
    const fake = fakeStage();
    const unmount = mount(fake.create);
    fake.options().onDisplayMove('tache', 'translate(1px, 1px)');
    unmount();

    expect(fake.stage.destroy).toHaveBeenCalledOnce();
    expect(stopTicker).toHaveBeenCalledOnce();
    expect(cockpit.querySelector('.cockpit3d__proxies, .cockpit3d__host, .cockpit3d__display')).toBeNull();
    expect(cockpit.querySelector<HTMLElement>('[data-panel="tache"]')?.style.cssText).toBe('');
    expect(cockpit.dataset.cockpit3d).toBeUndefined();

    fake.stage.setPose.mockClear();
    await store.send({ method: 'POST', path: '/sos', body: {} });
    expect(fake.stage.setPose).not.toHaveBeenCalled();
  });
});
