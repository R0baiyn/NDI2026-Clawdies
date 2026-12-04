// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { checkGate } from '../../domain/gate';
import { CHARGE_STORAGE_KEY, GEAR_STORAGE_KEY, PACK_STORAGE_KEY } from '../power';
import { MISSION, type Mission } from '../../domain/mission';
import { OUTING_DURATIONS, OUTING_MODES } from '../../domain/state';
import { createMemoryStore } from '../../store/memory-store';
import type { StateStore, StoreListener } from '../../store/store';
import { isUiScreen } from '../screen';
import { BATTERY_UNREADABLE, BLUETOOTH_MISSING, BLUETOOTH_SILENT, GEAR_INVALID, blockingReason, lastRaidCompass, screen } from './porte';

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
  beforeEach(() => {
    localStorage.removeItem(CHARGE_STORAGE_KEY);
    localStorage.removeItem(GEAR_STORAGE_KEY);
    localStorage.removeItem(PACK_STORAGE_KEY);
    Reflect.deleteProperty(navigator, 'getBattery');
    Reflect.deleteProperty(navigator, 'bluetooth');
  });

  it('respecte le contrat UiScreen', () => {
    expect(isUiScreen(screen)).toBe(true);
    expect(screen.id).toBe('porte');
  });

  it('garde une case cochée quand on quitte puis rouvre le sac', () => {
    const first = mount();
    first.get('porte-ligne-foulard').querySelector('button')?.click();
    first.cleanup();

    const again = mount();
    expect(again.get('porte-ligne-foulard').getAttribute('data-ok')).toBe('true');
    expect(again.get('porte-score').textContent).toBe('Sac · 6 / 6');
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

  it('coche un élément manquant, puis le départ devient possible', async () => {
    const { store, get, button } = mount();

    expect(get('porte-ligne-foulard').querySelector('button')?.getAttribute('aria-pressed')).toBe('false');
    get('porte-ligne-foulard').querySelector('button')?.click();

    expect(get('porte-ligne-foulard').getAttribute('data-ok')).toBe('true');
    expect(get('porte-score').textContent).toBe('Sac · 6 / 6');
    expect(button('porte-depart').disabled).toBe(false);

    button('porte-depart').click();
    await flush();
    expect(store.getState().outing.active).toBe(true);

    button('porte-retour').click();
    await flush();
    get('porte-ligne-foulard').querySelector('button')?.click();
    expect(get('porte-ligne-foulard').getAttribute('data-ok')).toBe('false');
    expect(button('porte-depart').disabled).toBe(true);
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

  it('titre le sac et dit quand la batterie du téléphone ne se mesure pas', () => {
    const { root, get } = mount();
    const check = checkGate(MISSION, { duration: '2h', mode: 'pied' });
    const ready = check.lines.filter((line) => line.ok).length;

    expect(get('porte-score').textContent).toBe(`Sac · ${ready} / ${check.lines.length}`);
    expect(get('porte-segments').getAttribute('aria-label')).toBe(`${ready} sur ${check.lines.length}`);
    expect(get('porte-batterie').textContent).toBe(BATTERY_UNREADABLE);
    expect(get('porte-associer').hasAttribute('hidden')).toBe(true);
    expect(get('porte-equipement').textContent).toBe(BLUETOOTH_MISSING);
    expect(root.querySelector('[data-testid="porte-etiquette-libre"]')?.hasAttribute('hidden')).toBe(true);
  });

  it('une charge sous 20 % devient une ligne rouge et bloque un paquetage vert', async () => {
    localStorage.setItem(CHARGE_STORAGE_KEY, '12');
    const { store, get, button } = mount(PACKED);

    expect(get('porte-charge-telephone')?.getAttribute('data-ok')).toBe('false');
    expect(get('porte-charge-telephone')?.textContent).toContain('Téléphone à 12 %.');
    expect(get('porte-blocage').textContent).toBe('Téléphone à 12 %.');
    expect(button('porte-depart').disabled).toBe(true);
    expect(button('porte-depart').getAttribute('aria-describedby')).toBe('porte-blocage');

    button('porte-depart').disabled = false;
    button('porte-depart').click();
    await flush();
    expect(store.getState().outing.active).toBe(false);
  });

  it('une saisie manuelle d’équipement sous 20 % s’ajoute au sac', () => {
    const { get } = mount(PACKED);
    const select = get<HTMLSelectElement>('porte-etiquette');
    select.value = '';
    select.dispatchEvent(new Event('change'));
    const name = get<HTMLInputElement>('porte-etiquette-libre');
    expect(name.hasAttribute('hidden')).toBe(false);
    name.value = 'Gourde';
    const percent = get<HTMLInputElement>('porte-equipement-charge');
    percent.value = '5';
    percent.dispatchEvent(new Event('change'));

    expect(get('porte-charge-gourde')?.textContent).toContain('Gourde à 5 %.');
    expect(JSON.parse(localStorage.getItem(GEAR_STORAGE_KEY) ?? '[]')).toEqual([{ label: 'Gourde', percent: 5 }]);
  });

  it('sans Bluetooth (iPhone), le bouton Ajouter garde l’équipement saisi', () => {
    const { get, button } = mount(PACKED);
    button('porte-ajouter').click();
    expect(get('porte-equipement').textContent).toBe(GEAR_INVALID);

    get<HTMLInputElement>('porte-equipement-charge').value = '10';
    button('porte-ajouter').click();

    expect(get('porte-charge-radio')?.textContent).toContain('Radio à 10 %.');
    expect(get('porte-equipement').textContent).toBe('');
  });

  it('dit quoi faire quand l’appareil Bluetooth ne donne pas sa charge', async () => {
    Object.defineProperty(navigator, 'bluetooth', {
      configurable: true,
      value: { requestDevice: async () => Promise.reject(new Error('annulé')) },
    });
    const { get, button } = mount(PACKED);
    button('porte-associer').click();
    await flush();
    await flush();

    expect(get('porte-equipement').textContent).toBe(BLUETOOTH_SILENT);
  });

  it('lit la batterie du navigateur quand elle existe', async () => {
    Object.defineProperty(navigator, 'getBattery', { configurable: true, value: async () => ({ level: 0.5 }) });
    const { get, button } = mount(PACKED);
    await flush();

    expect(get('porte-batterie').textContent).toBe('Téléphone : 50 %.');
    expect(get('porte-charge-telephone')).toBeNull();
    expect(button('porte-depart').disabled).toBe(false);
  });

  it('associe un équipement Bluetooth et cache le bouton s’il manque', async () => {
    const view = new DataView(new Uint8Array([15]).buffer);
    Object.defineProperty(navigator, 'bluetooth', {
      configurable: true,
      value: {
        requestDevice: async () => ({
          gatt: {
            connect: async () => ({
              getPrimaryService: async () => ({
                getCharacteristic: async () => ({ readValue: async () => view }),
              }),
            }),
          },
        }),
      },
    });
    const { get, button } = mount(PACKED);

    expect(button('porte-associer').hasAttribute('hidden')).toBe(false);
    button('porte-associer').click();
    await flush();

    expect(get('porte-charge-radio')?.textContent).toContain('Radio à 15 %.');
  });

  it('n’affiche pas de compas sans trace GPS', () => {
    expect(lastRaidCompass({ ...MISSION, gpsTrace: [] })).toBeNull();
    const { root } = mount({ ...MISSION, gpsTrace: [] });

    expect(root.querySelector('.compass')).toBeNull();
  });
});
