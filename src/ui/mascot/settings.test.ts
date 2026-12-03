// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type MascotSettings } from '../../domain/mascot';
import { browserStorage, loadSettings, saveSettings, SETTINGS_KEY, settingsPanel } from './settings';

/** Stockage refusé : chaque accès lève une erreur, comme en navigation privée stricte. */
const brokenStorage = {
  getItem: () => {
    throw new Error('refusé');
  },
  setItem: () => {
    throw new Error('plein');
  },
} as unknown as Storage;

describe('mémorisation des réglages', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('relit ce qui a été mémorisé', () => {
    const settings: MascotSettings = { mode: 'reduite', level: 'bavarde' };
    saveSettings(localStorage, settings);
    expect(loadSettings(localStorage)).toEqual(settings);
  });

  it.each([
    ['rien de mémorisé', null],
    ['du JSON cassé', '{pas du json'],
    ['un mode inconnu', JSON.stringify({ mode: 'hurlante', level: 'moderee' })],
    ['un niveau inconnu', JSON.stringify({ mode: 'normale', level: 'infini' })],
    ['autre chose qu’un objet', '42'],
  ])('revient aux défauts avec %s', (_, saved) => {
    if (saved !== null) localStorage.setItem(SETTINGS_KEY, saved);
    expect(loadSettings(localStorage)).toEqual(DEFAULT_SETTINGS);
  });

  it('garde les défauts sans stockage, et ne lève jamais d’erreur', () => {
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(brokenStorage)).toEqual(DEFAULT_SETTINGS);
    expect(() => saveSettings(brokenStorage, DEFAULT_SETTINGS)).not.toThrow();
    expect(() => saveSettings(null, DEFAULT_SETTINGS)).not.toThrow();
  });

  it('donne localStorage, ou null quand le navigateur le refuse', () => {
    expect(browserStorage()).toBe(localStorage);
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    expect(browserStorage()).toBeNull();
  });
});

describe('panneau de réglages', () => {
  const setup = (initial: MascotSettings = DEFAULT_SETTINGS) => {
    const onChange = vi.fn<(settings: MascotSettings) => void>();
    const panel = settingsPanel('reglages', onChange);
    panel.show(initial);
    const get = <T extends HTMLElement = HTMLElement>(id: string): T => {
    const element = panel.element.querySelector<T>(`[data-testid="${id}"]`);
    if (element === null) throw new Error(`Élément introuvable : ${id}`);
    return element;
  };
    const change = (input: HTMLInputElement): void => {
      input.dispatchEvent(new Event('change', { bubbles: true }));
    };
    return { panel, onChange, get, change };
  };

  it('montre les réglages courants, nommés pour les lecteurs d’écran', () => {
    const { get } = setup({ mode: 'reduite', level: 'discrete' });
    expect(get<HTMLInputElement>('toktok-mode-reduite').checked).toBe(true);
    expect(get<HTMLInputElement>('toktok-level').value).toBe('0');
    expect(get('toktok-level').getAttribute('aria-valuetext')).toBe('Discrète');
    expect(get('toktok-level-name').textContent).toBe('Discrète');
    expect(get<HTMLInputElement>('toktok-clippy').checked).toBe(false);
  });

  it.each([
    ['muette', { mode: 'muette', level: 'moderee' }],
    ['reduite', { mode: 'reduite', level: 'moderee' }],
  ] as const)('change la présence (%s)', (mode, expected) => {
    const { get, change, onChange } = setup();
    const radio = get<HTMLInputElement>(`toktok-mode-${mode}`);
    radio.checked = true;
    change(radio);
    expect(onChange).toHaveBeenLastCalledWith(expected);
  });

  it('va de discrète à bavarde avec le curseur', () => {
    const { get, change, onChange } = setup();
    const slider = get<HTMLInputElement>('toktok-level');
    slider.value = '2';
    change(slider);
    expect(onChange).toHaveBeenLastCalledWith({ mode: 'normale', level: 'bavarde' });
    expect(get('toktok-level-name').textContent).toBe('Bavarde');
  });

  it('le mode Clippy prend le pas sur le curseur, et le rend en bavarde', () => {
    const { get, change, onChange } = setup();
    const clippy = get<HTMLInputElement>('toktok-clippy');
    clippy.checked = true;
    change(clippy);
    expect(onChange).toHaveBeenLastCalledWith({ mode: 'normale', level: 'clippy' });
    expect(get<HTMLInputElement>('toktok-level').disabled).toBe(true);
    clippy.checked = false;
    change(clippy);
    expect(onChange).toHaveBeenLastCalledWith({ mode: 'normale', level: 'bavarde' });
    expect(get<HTMLInputElement>('toktok-level').disabled).toBe(false);
  });
});
