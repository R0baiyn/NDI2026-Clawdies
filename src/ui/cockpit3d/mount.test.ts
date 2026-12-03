// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MISSION } from '../../domain/mission';
import { initialState } from '../../domain/state';
import { createMemoryStore } from '../../store/memory-store';
import type { StateStore } from '../../store/store';
import { h, type ScreenContext } from '../screen';
import { screen as verdictScreen } from '../screens/verdict';
import { createSlots, type Shell } from '../shell';
import { mountSos, SOS_CANCEL_REQUEST, SOS_REQUEST } from '../sos';
import { bindCockpit } from './bindings';
import type { Instrument, InstrumentPose, Stage, StageFactory, StageOptions } from './contract';
import { COCKPIT3D_TICK_MS, type Dashboard, mountCockpit3d } from './mount';

const NOW = Date.UTC(2026, 11, 4, 8, 0);

type Controls = Instrument<unknown>['controls'];
const control = (id: string, label: string, kind: Controls[number]['kind'] = 'button') => ({ id, label, kind });

/** Doublure d'instrument de S027 : sa pose et sa phrase montrent la valeur reçue. */
const instrument = (id: string, label: string, controls: Controls = []): Instrument<unknown> => ({
  spec: { id, label, position: [0, 0, 0], parts: [] },
  controls,
  pose: (value) => ({ face: { color: String(value) } }),
  describe: (value) => String(value),
});

const PANEL: Dashboard = {
  bindings: bindCockpit([
    instrument('sos', 'Appel au QG', [
      control('cover', 'Capot du SOS', 'toggle'),
      control('press', 'SOS'),
      control('cancel', 'Annuler le SOS'),
    ]),
    instrument('silence', 'Sans signe de vie'),
    instrument('duration', 'Durée du raid', [control('2h', '2 h'), control('4j', '4 jours'), control('next', 'Durée suivante', 'selector')]),
    instrument('mode', 'Moyen du raid', [control('qrx16', 'Avec QrX16'), control('toggle', 'Changer de moyen', 'selector')]),
  ]),
  displays: [
    { id: 'tache', position: [0, 0, 0], size: [0.4, 0.25] },
    { id: 'center', position: [0, 0, 0], size: [0.6, 0.4] },
  ],
};
const face = (value: unknown): InstrumentPose => ({ face: { color: String(value) } });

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
  const mount = (create: StageFactory): (() => void) | null =>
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
    expect(mount(create)).toBeNull();
    expect(create).toHaveBeenCalledOnce();
    expect(cockpit.outerHTML).toBe(before);
  });

  it('en coque compacte, ne demande même pas de scène', () => {
    const create = vi.fn(() => null);
    shell = { ...shell, layout: 'compact' };
    expect(mount(create)).toBeNull();
    expect(create).not.toHaveBeenCalled();
  });

  it('donne à la scène son hôte, ses instruments, ses écrans et l’heure', () => {
    const fake = fakeStage();
    mount(fake.create);
    const options = fake.options();

    expect(options.host.parentElement).toBe(cockpit);
    expect(options.host.previousElementSibling?.className).toBe('cockpit__bar');
    expect([...options.host.children].map((element) => (element as HTMLElement).dataset.panel)).toEqual(['tache', 'center']);
    expect(options.instruments.map(({ id }) => id)).toEqual(['sos', 'silence', 'duration', 'mode']);
    expect(options.displays).toBe(PANEL.displays);
    expect(options.now()).toBe(NOW);
    expect(cockpit.dataset.cockpit3d).toBe('on');
  });

  it('pose chaque instrument au montage, puis à chaque changement d’état et à chaque battement', async () => {
    const fake = fakeStage();
    mount(fake.create);
    expect(fake.poses.get('sos')).toEqual(face('ready'));
    expect(fake.poses.get('silence')).toEqual(face(0));

    await store.send({ method: 'POST', path: '/sos', body: {} });
    expect(fake.poses.get('sos')).toEqual(face('sent'));
    expect(cockpit.querySelector('.cockpit3d__live')?.textContent).toBe('Appel au QG : sent');

    clock = NOW + 5 * 60_000;
    tick();
    expect(fake.poses.get('silence')).toEqual(face(5));
  });

  it('SOS : capot levé puis appui envoient l’action du bouton SOS ; l’annulation envoie la sienne', async () => {
    const fake = fakeStage();
    mount(fake.create);
    const sendSpy = vi.spyOn(store, 'send');
    const press = fake.options().onPress;

    press('sos', 'press');
    expect(sendSpy).not.toHaveBeenCalled();

    press('sos', 'cover');
    expect(fake.poses.get('sos')).toEqual(face('armed'));
    proxy('SOS').click();
    expect(sendSpy.mock.calls).toEqual([[SOS_REQUEST]]);
    await settle();
    expect(store.getState().sos.active).toBe(true);
    expect(fake.poses.get('sos')).toEqual(face('sent'));

    press('sos', 'cancel');
    expect(sendSpy).toHaveBeenLastCalledWith(SOS_CANCEL_REQUEST);
    await settle();
    expect(store.getState().sos.active).toBe(false);
    expect(fake.poses.get('sos')).toEqual(face('ready'));
  });

  it('une commande inconnue ne fait rien', () => {
    const fake = fakeStage();
    mount(fake.create);
    const sendSpy = vi.spyOn(store, 'send');
    fake.options().onPress('silence', 'press');
    fake.options().onPress('inconnu', 'press');
    expect(sendSpy).not.toHaveBeenCalled();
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
    expect(fake.poses.get('duration')).toEqual(face('2h'));

    fake.options().onPress('duration', 'next');
    expect(durationSelect?.value).toBe('demi-journee');
    expect(cockpit.querySelector('[data-testid="verdict"]')).not.toBe(verdictBefore);
    expect(fake.poses.get('duration')).toEqual(face('demi-journee'));

    proxy('4 jours').click();
    expect(durationSelect?.value).toBe('4j');

    if (modeSelect) modeSelect.value = 'qrx16';
    modeSelect?.dispatchEvent(new Event('change', { bubbles: true }));
    expect(fake.poses.get('mode')).toEqual(face('qrx16'));

    fake.options().onPress('mode', 'toggle');
    expect(modeSelect?.value).toBe('pied');
    expect(fake.poses.get('mode')).toEqual(face('pied'));
  });

  it('pendant une sortie, le raid montré est la sortie en cours', async () => {
    const fake = fakeStage();
    mount(fake.create);
    await store.send({ method: 'POST', path: '/sortie/depart', body: { duree: '4j', mode: 'qrx16' } });
    expect(fake.poses.get('duration')).toEqual(face('4j'));
    expect(fake.poses.get('mode')).toEqual(face('qrx16'));
  });

  it('le focus sur un bouton accessible met l’instrument en avant', () => {
    const fake = fakeStage();
    mount(fake.create);
    proxy('SOS').focus();
    expect(fake.stage.highlight).toHaveBeenLastCalledWith('sos', 'press');
    proxy('Capot du SOS').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(fake.poses.get('sos')).toEqual(face('armed'));
    expect(fake.stage.lookAt).toHaveBeenLastCalledWith('sos');
  });

  it('le nettoyage retire abonnements, battement, scène, boutons et transformations', async () => {
    const fake = fakeStage();
    const unmount = mount(fake.create);
    fake.options().onDisplayMove('tache', 'translate(1px, 1px)');
    unmount?.();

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
