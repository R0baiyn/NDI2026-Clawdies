// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BRAND_TEXT, BRAND_WINDOW_MS, JACKPOT_TEXT, mountEggs, TOAST_MS } from './egg';

describe('clins d’œil casino', () => {
  let clock: number;
  let timers: { callback: () => void; delay: number; cancelled: boolean }[];
  let cleanup: () => void;
  let brand: HTMLElement;
  let field: HTMLInputElement;

  const toast = (): string => document.querySelector('[data-testid="egg"]')?.textContent ?? '';
  const press = (key: string, target: EventTarget = document.body, init: KeyboardEventInit = {}): void => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }));
  };
  const tap = (target: Element = brand): void => {
    target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  };

  beforeEach(() => {
    clock = 0;
    timers = [];
    document.body.innerHTML = '<p class="status-bar__brand">Namib 121</p><input id="champ" aria-label="Champ" /><p id="autre">autre</p>';
    brand = document.querySelector<HTMLElement>('.status-bar__brand') as HTMLElement;
    field = document.querySelector<HTMLInputElement>('#champ') as HTMLInputElement;
    cleanup = mountEggs(document, {
      now: () => clock,
      setTimer: (callback, delay) => {
        const timer = { callback, delay, cancelled: false };
        timers.push(timer);
        return () => {
          timer.cancelled = true;
        };
      },
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('crée une zone de statut vide, lue poliment', () => {
    const zone = document.querySelector('[data-testid="egg"]');

    expect(zone?.getAttribute('role')).toBe('status');
    expect(toast()).toBe('');
  });

  it('annonce le jackpot à « 777 » puis s’efface', () => {
    for (const key of ['7', '7', '7']) press(key);

    expect(toast()).toBe(JACKPOT_TEXT);
    expect(timers.at(-1)?.delay).toBe(TOAST_MS);
    timers.at(-1)?.callback();
    expect(toast()).toBe('');
  });

  it.each([
    ['une suite interrompue', ['7', '7', '8', '7']],
    ['deux sept seulement', ['7', '7']],
  ])('ne dit rien pour %s', (_, keys) => {
    for (const key of keys) press(key);

    expect(toast()).toBe('');
  });

  it('ne gêne jamais la saisie : « 777 » dans un champ ou avec Ctrl ne déclenche rien', () => {
    for (const key of ['7', '7', '7']) press(key, field);
    for (const key of ['7', '7', '7']) press(key, document.body, { ctrlKey: true });

    expect(toast()).toBe('');
  });

  it('annonce « les jeux sont faits » après trois touchers rapides de la marque', () => {
    tap();
    clock = BRAND_WINDOW_MS / 2;
    tap();
    clock = BRAND_WINDOW_MS - 1;
    tap();

    expect(toast()).toBe(BRAND_TEXT);
  });

  it('ignore les touchers trop espacés et ceux ailleurs que sur la marque', () => {
    tap();
    clock = BRAND_WINDOW_MS + 1;
    tap();
    clock = 2 * BRAND_WINDOW_MS + 2;
    tap();
    tap(document.querySelector('#autre') as Element);
    tap(document.querySelector('#autre') as Element);
    tap(document.querySelector('#autre') as Element);

    expect(toast()).toBe('');
  });

  it('un second message remplace le premier et relance le délai', () => {
    for (const key of ['7', '7', '7']) press(key);
    const first = timers.at(-1);
    for (const key of ['7', '7', '7']) press(key);

    expect(first?.cancelled).toBe(true);
    expect(timers.filter((timer) => !timer.cancelled)).toHaveLength(1);
  });

  it('se nettoie : zone retirée, plus d’écoute', () => {
    cleanup();
    for (const key of ['7', '7', '7']) press(key);

    expect(document.querySelector('[data-testid="egg"]')).toBeNull();
    cleanup = mountEggs(document);
  });

  it('utilise l’horloge et les minuteurs du navigateur par défaut', () => {
    vi.useFakeTimers();
    cleanup();
    cleanup = mountEggs(document);
    for (const key of ['7', '7', '7']) press(key);

    expect(toast()).toBe(JACKPOT_TEXT);
    vi.advanceTimersByTime(TOAST_MS);
    expect(toast()).toBe('');
    vi.useRealTimers();
  });
});
