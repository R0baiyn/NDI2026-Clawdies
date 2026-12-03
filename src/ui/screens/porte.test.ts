// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { checkGate } from '../../domain/gate';
import { MISSION, type Mission } from '../../domain/mission';
import { OUTING_DURATIONS, OUTING_MODES } from '../../domain/state';
import { createMemoryStore } from '../../store/memory-store';
import type { StateStore, StoreListener } from '../../store/store';
import { isUiScreen } from '../screen';
import { blockingReason, lastRaidCompass, screen } from './porte';

const AT_14H = new Date(2026, 11, 3, 14, 5).getTime();
/** Mission où tout est pris : le départ à pied pour 2 h est vert. */
const PACKED: Mission = { ...MISSION, pack: MISSION.pack.map((item) => ({ ...item, level: Math.max(item.level, 1) })) };

function mount(mission: Mission = MISSION, store: StateStore = createMemoryStore({ now: () => AT_14H })) {
  const root = document.createElement('div');
  const cleanup = screen.mount(root, { store, mission, rng: () => 0.5, now: () => AT_14H });
  const get = <T extends Element = HTMLElement>(testId: string) =>
    root.querySelector(`[data-testid="${testId}"]`) as T;
  return { root, store, cleanup, get, button: (testId: string) => get<HTMLButtonElement>(testId) };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const combinations = OUTING_DURATIONS.flatMap((duration) => OUTING_MODES.map((mode) => [duration, mode] as const));

describe('écran porte de sortie', () => {
  it('respecte le contrat UiScreen', () => {
    expect(isUiScreen(screen)).toBe(true);
    expect(screen.id).toBe('porte');
  });

  it.each(combinations)('suit le domaine pour %s, %s', (duration, mode) => {
    const { root, get, button } = mount();
    button(`duree-${duration}`).click();
    button(`mode-${mode}`).click();
    const check = checkGate(MISSION, { duration, mode });

    const lines = [...root.querySelectorAll('.porte__line')].map((line) => line.getAttribute('data-ok'));
    expect(lines).toEqual(check.lines.map((line) => String(line.ok)));
    expect(button(`duree-${duration}`).getAttribute('aria-pressed')).toBe('true');
    expect(button(`mode-${mode}`).getAttribute('aria-pressed')).toBe('true');
    expect(button('porte-depart').disabled).toBe(check.blocked);
    expect(get('porte-blocage').textContent).toBe(blockingReason(check));
  });

  it('bloque le départ avec la phrase du domaine, mot pour mot', () => {
    const { root, get, button } = mount();
    const reason = checkGate(MISSION, { duration: '2h', mode: 'pied' }).lines.find((line) => !line.ok)?.reason;

    expect(button('porte-depart').disabled).toBe(true);
    expect(button('porte-depart').getAttribute('aria-describedby')).toBe('porte-blocage');
    expect(get('porte-blocage').textContent).toBe(reason);
    expect(get('porte-ligne-foulard').textContent).toContain(reason);
    expect(root.dataset.blocked).toBe('true');
  });

  it('ne part pas quand on force le clic sur un départ bloqué', async () => {
    const { store, button } = mount();
    button('porte-depart').disabled = false;
    button('porte-depart').click();
    await flush();

    expect(store.getState().outing.active).toBe(false);
  });

  it('part par le store quand tout est vert, puis propose seulement le retour', async () => {
    const { root, store, get, button } = mount(PACKED);
    expect(get('porte-blocage').textContent).toBe('Tout est vert : départ possible.');
    expect(button('porte-depart').hasAttribute('aria-describedby')).toBe(false);

    button('porte-depart').click();
    await flush();

    expect(store.getState().outing).toMatchObject({ active: true, duration: '2h', mode: 'pied', startedAt: AT_14H });
    expect(root.dataset.outing).toBe('true');
    expect(get('porte-en-sortie').textContent).toBe('Sortie en cours : 2 heures, à pied.');
    expect(root.querySelectorAll('section:not([hidden]) button')).toHaveLength(1);

    button('porte-retour').click();
    await flush();

    expect(store.getState().outing.active).toBe(false);
    expect(root.dataset.outing).toBe('false');
  });

  it('affiche un refus du store et une panne réseau', async () => {
    const listeners: StoreListener[] = [];
    const memory = createMemoryStore({ now: () => AT_14H });
    const failing: StateStore = {
      ...memory,
      send: async () => ({ ok: false, error: 'Serveur injoignable.' }),
      subscribe: (listener) => {
        listeners.push(listener);
        return () => undefined;
      },
    };
    const { get, button } = mount(PACKED, failing);

    button('porte-depart').click();
    await flush();
    expect(get('porte-message').textContent).toBe('Serveur injoignable.');

    for (const listener of listeners) listener({ kind: 'error', message: 'Hors ligne.' });
    expect(get('porte-message').textContent).toBe('Hors ligne.');
  });

  it('résume une sortie dont le plan est inconnu', () => {
    const store = createMemoryStore({
      now: () => AT_14H,
      initial: { ...createMemoryStore({ now: () => AT_14H }).getState(), outing: { active: true, duration: '', mode: '', startedAt: null } },
    });
    const { get } = mount(MISSION, store);

    expect(get('porte-en-sortie').textContent).toBe('Sortie en cours.');
  });

  it('dessine une silhouette cohérente avec la liste', () => {
    const { root } = mount();
    const listed = [...root.querySelectorAll('.porte__line')].map((line) => [
      line.getAttribute('data-testid')?.replace('porte-ligne-', ''),
      line.getAttribute('data-ok'),
    ]);
    const drawn = [...root.querySelectorAll('.silhouette__item')].map((item) => [
      item.getAttribute('data-item'),
      item.getAttribute('data-ok'),
    ]);

    expect(drawn).toEqual(listed);
    expect(root.querySelector('.porte__figure')?.hasAttribute('data-detail')).toBe(true);
  });

  it('se désabonne au nettoyage', async () => {
    const { root, store, cleanup } = mount(PACKED);
    cleanup();
    await store.send({ method: 'POST', path: '/sortie/depart', body: { duree: '2h', mode: 'pied' } });

    expect(root.dataset.outing).toBe('false');
  });

  it.each([
    ['bloquée', MISSION, 'alert', 'Porte fermée'],
    ['ouverte', PACKED, 'on', 'Porte ouverte'],
  ])('un voyant dit la porte %s, en forme et en mot', (_name, mission, state, text) => {
    const { get } = mount(mission);
    const light = get('porte-voyant').querySelector('.lamp');

    expect(light?.getAttribute('data-state')).toBe(state);
    expect(light?.textContent).toBe(text);
  });

  it('le voyant suit le choix de durée', () => {
    const { get, button } = mount(PACKED);
    expect(get('porte-voyant').querySelector('.lamp')?.getAttribute('data-state')).toBe('on');

    button('duree-4j').click();

    expect(get('porte-voyant').querySelector('.lamp')?.getAttribute('data-state')).toBe('alert');
  });

  it('pose le compas du dernier raid, secondaire en mode fatigue', () => {
    const { root } = mount();
    const compassElement = root.querySelector('.compass');

    expect(compassElement?.hasAttribute('data-detail')).toBe(true);
    expect(compassElement?.querySelector('.compass__readout')?.textContent).toMatch(/^Cap \d+° est/);
  });

  it('n’affiche pas de compas sans trace GPS', () => {
    expect(lastRaidCompass({ ...MISSION, gpsTrace: [] })).toBeNull();
    const { root } = mount({ ...MISSION, gpsTrace: [] });

    expect(root.querySelector('.compass')).toBeNull();
  });
});
