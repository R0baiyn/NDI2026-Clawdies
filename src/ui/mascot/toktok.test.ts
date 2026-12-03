// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkGate } from '../../domain/gate';
import { MISSION } from '../../domain/mission';
import { initialState, type SharedState } from '../../domain/state';
import { createMemoryStore } from '../../store/memory-store';
import { h } from '../screen';
import { TASK_SUCCESS_EVENT } from '../screens/tache';
import { SETTINGS_KEY } from './settings';
import { helpScreen, mountToktok, TAPPING_CLASS, type ToktokOptions } from './toktok';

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

/** Morceau de l'écran porte : la durée et le mode choisis, et le bouton « Je sors ». */
function gateControls(duration: string, mode: string): HTMLButtonElement {
  const depart = h('button', { type: 'button', 'data-testid': 'porte-depart', disabled: '' }, 'Je sors');
  document.body.append(
    h('button', { 'data-testid': `duree-${duration}`, 'aria-pressed': 'true' }),
    h('button', { 'data-testid': `mode-${mode}`, 'aria-pressed': 'true' }),
    depart,
  );
  return depart;
}

describe('Toktok', () => {
  let clock: number;
  let slot: HTMLElement;
  let tick: () => void;
  let cleanup: () => void;

  const mount = (initial: SharedState = initialState(), options: ToktokOptions = {}): void => {
    const store = createMemoryStore({ now: () => clock, initial });
    cleanup = mountToktok(
      slot,
      { store, mission: MISSION, rng: () => 0.5, now: () => clock },
      {
        storage: localStorage,
        reducedMotion: () => false,
        ticker: (callback) => {
          tick = callback;
          return () => undefined;
        },
        ...options,
      },
    );
  };
  const get = <T extends HTMLElement = HTMLElement>(id: string): T => {
    const element = slot.querySelector<T>(`[data-testid="${id}"]`);
    if (element === null) throw new Error(`Élément introuvable : ${id}`);
    return element;
  };
  const bubbleText = (): string | null => (get('toktok-bubble').hidden ? null : get('toktok-text').textContent);
  const taskSuccess = (taskId: string): void => {
    document.body.dispatchEvent(new CustomEvent(TASK_SUCCESS_EVENT, { bubbles: true, detail: { taskId } }));
  };
  const pointerDown = (target: Element): void => {
    target.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  };
  const choose = (testId: string, update: (input: HTMLInputElement) => void): void => {
    const input = get<HTMLInputElement>(testId);
    update(input);
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const press = (key: string): void => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  };

  beforeEach(async () => {
    if (location.hash) await go('');
    clock = START;
    localStorage.clear();
    slot = h('div', { 'data-slot': 'mascot' });
    document.body.append(slot);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it('est dessiné par le code, décoratif pour les lecteurs d’écran, et se replie au départ', () => {
    mount();
    const drawing = slot.querySelector('svg');
    expect(drawing?.getAttribute('aria-hidden')).toBe('true');
    expect(drawing?.querySelector('.toktok__leg--tap')).not.toBeNull();
    expect(get('toktok-toggle').getAttribute('aria-label')).toContain('Toktok');
    expect(get('toktok-toggle').getAttribute('aria-expanded')).toBe('false');
    expect(get('toktok-settings').hidden).toBe(true);
    expect(get('toktok-bubble').hidden).toBe(true);
    expect(get('toktok-live').getAttribute('aria-live')).toBe('polite');
  });

  it('dit trois choses différentes dans trois situations réelles, et les annonce', async () => {
    mount({ ...initialState(), lastSignOfLife: START });
    const said: (string | null)[] = [];
    const record = (): void => {
      said.push(bubbleText());
      expect(get('toktok-live').textContent).toBe(said.at(-1));
    };
    await go('#porte');
    record();
    clock += 4 * MINUTE;
    taskSuccess('citerne');
    record();
    clock = START + 11 * MINUTE;
    tick();
    record();
    expect(said.every((text) => text !== null && text.length > 0)).toBe(true);
    expect(new Set(said).size).toBe(3);
  });

  it('mène au bon écran avec l’aide concrète d’un départ bloqué par l’eau', () => {
    const depart = gateControls('4j', 'pied');
    expect(checkGate(MISSION, { duration: '4j', mode: 'pied' }).lines[0]).toMatchObject({ id: 'eau', ok: false });
    mount();
    pointerDown(depart);
    const help = get<HTMLButtonElement>('toktok-help');
    expect(help.hidden).toBe(false);
    expect(help.textContent).toContain(MISSION.tasks.find((task) => task.id === 'citerne')?.title);
    help.click();
    expect(location.hash).toBe('#tache');
    expect(get('toktok-bubble').hidden).toBe(true);
  });

  it('explique sur place quand aucune tâche ne corrige la ligne rouge', () => {
    const depart = gateControls('2h', 'pied');
    expect(checkGate(MISSION, { duration: '2h', mode: 'pied' }).lines.find((line) => !line.ok)?.id).toBe('foulard');
    mount();
    pointerDown(depart);
    const before = bubbleText();
    get<HTMLButtonElement>('toktok-help').click();
    expect(location.hash).toBe('');
    expect(bubbleText()).not.toBe(before);
    expect(bubbleText()).toContain('foulard');
    expect(get('toktok-help').hidden).toBe(true);
  });

  it.each([
    [{ kind: 'tache', taskId: 'citerne', label: 'Citerne' }, 'tache'],
    [{ kind: 'vigilance', game: 'reflexes', label: 'Réflexes' }, 'reflexes'],
    [{ kind: 'vigilance', game: 'cartes', label: 'Cartes' }, 'casino'],
  ] as const)('envoie l’aide %o vers l’écran %s', (help, screen) => {
    expect(helpScreen(help)).toBe(screen);
  });

  it('muette, ne dit rien, quoi qu’il arrive', async () => {
    const depart = gateControls('4j', 'pied');
    mount({ ...initialState(), lastSignOfLife: START });
    choose('toktok-mode-muette', (input) => (input.checked = true));
    await go('#porte');
    taskSuccess('citerne');
    pointerDown(depart);
    clock += 60 * MINUTE;
    tick();
    expect(get('toktok-bubble').hidden).toBe(true);
    expect(get('toktok-live').textContent).toBe('');
    expect(get('toktok').dataset.mode).toBe('muette');
  });

  it('se tait dès qu’on la rend muette pendant qu’elle parle', () => {
    mount();
    taskSuccess('citerne');
    expect(bubbleText()).not.toBeNull();
    choose('toktok-mode-muette', (input) => (input.checked = true));
    expect(get('toktok-bubble').hidden).toBe(true);
  });

  it('garde le niveau de bavardage d’un chargement à l’autre', () => {
    mount({ ...initialState(), lastSignOfLife: START });
    choose('toktok-level', (input) => (input.value = '2'));
    cleanup();
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}')).toEqual({ mode: 'normale', level: 'bavarde' });

    mount({ ...initialState(), lastSignOfLife: START });
    expect(get<HTMLInputElement>('toktok-level').value).toBe('2');
    expect(get('toktok-level-name').textContent).toBe('Bavarde');
    // Bavarde remarque l'inactivité dès 5 minutes, modérée attendrait 10.
    clock = START + 6 * MINUTE;
    tick();
    expect(bubbleText()).not.toBeNull();
  });

  it('fonctionne sans stockage disponible', () => {
    mount(initialState(), { storage: null });
    expect(() => choose('toktok-mode-reduite', (input) => (input.checked = true))).not.toThrow();
    expect(get('toktok').dataset.mode).toBe('reduite');
  });

  it('tapote le sol avant de parler, puis s’arrête', () => {
    mount();
    taskSuccess('citerne');
    const root = get('toktok');
    expect(root.classList.contains(TAPPING_CLASS)).toBe(true);
    root.dispatchEvent(new Event('animationend'));
    expect(root.classList.contains(TAPPING_CLASS)).toBe(false);
  });

  it('aucune animation ne tourne avec prefers-reduced-motion', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) => ({ matches: query === '(prefers-reduced-motion: reduce)', media: query }) as MediaQueryList,
    );
    mount(initialState(), { reducedMotion: undefined });
    taskSuccess('citerne');
    expect(bubbleText()).not.toBeNull();
    expect(slot.querySelector(`.${TAPPING_CLASS}`)).toBeNull();
    expect(get('toktok').classList.contains(TAPPING_CLASS)).toBe(false);
  });

  it('s’ouvre et se ferme au clavier, Échap rend le focus au bouton', () => {
    mount();
    const toggle = get<HTMLButtonElement>('toktok-toggle');
    toggle.focus();
    toggle.click();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(get('toktok-settings').hidden).toBe(false);
    get<HTMLInputElement>('toktok-level').focus();
    press('Escape');
    expect(get('toktok-settings').hidden).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(toggle);
  });

  it('ferme sa bulle avec Échap ou le bouton de fermeture, sans réagir aux autres touches', () => {
    mount();
    taskSuccess('citerne');
    press('Enter');
    expect(bubbleText()).not.toBeNull();
    press('Escape');
    expect(bubbleText()).toBeNull();
    clock += 4 * MINUTE;
    taskSuccess('citerne');
    get<HTMLButtonElement>('toktok-close').click();
    expect(bubbleText()).toBeNull();
  });

  it('ne prend jamais le focus quand elle parle', () => {
    const outside = h('button', { type: 'button' }, 'ailleurs');
    document.body.append(outside);
    outside.focus();
    mount();
    taskSuccess('citerne');
    expect(document.activeElement).toBe(outside);
  });

  it('s’efface sous une alerte, sans voler le focus ni réagir à Échap', () => {
    clock = SNAKE_TIME;
    mount();
    const root = get('toktok');
    expect(root.hidden).toBe(true);
    taskSuccess('citerne');
    press('Escape');
    expect(get('toktok-bubble').hidden).toBe(true);
    expect(slot.contains(document.activeElement)).toBe(false);
  });

  it('vide son emplacement une fois démontée', () => {
    mount();
    cleanup();
    expect(slot.childElementCount).toBe(0);
    cleanup = () => undefined;
  });
});
