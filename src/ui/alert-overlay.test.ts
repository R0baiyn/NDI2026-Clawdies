// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MISSION } from '../domain/mission';
import { createMemoryStore } from '../store/memory-store';
import type { StateStore } from '../store/store';
import { ALERT_TICK_MS, mountAlertOverlay } from './alert-overlay';

/** Heure du Namib (UTC+2) au 3 décembre 2026. */
const namibTime = (hour: number): number => Date.UTC(2026, 11, 3, hour - 2, 5);

describe('alerte plein écran', () => {
  let clock: number;
  let store: StateStore;
  let tick: () => void;
  let stopTicker: ReturnType<typeof vi.fn<() => void>>;
  let screenButton: HTMLButtonElement;
  let slot: HTMLElement;
  let cleanup: () => void;

  const mount = (hour: number): void => {
    clock = namibTime(hour);
    store = createMemoryStore({ now: () => clock });
    cleanup = mountAlertOverlay(slot, { store, mission: MISSION, rng: () => 0.5, now: () => clock }, (callback, period) => {
      expect(period).toBe(ALERT_TICK_MS);
      tick = callback;
      return stopTicker;
    });
  };
  const dialog = (): HTMLElement | null => slot.querySelector('[role="alertdialog"]');
  const action = (): HTMLButtonElement | null => slot.querySelector('[data-testid="alert-action"]');
  const siblings = (): Element[] => [...(slot.parentElement?.children ?? [])].filter((element) => element !== slot);
  const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

  beforeEach(() => {
    stopTicker = vi.fn<() => void>();
    screenButton = document.createElement('button');
    slot = document.createElement('div');
    const device = document.createElement('div');
    const header = document.createElement('header');
    const main = document.createElement('main');
    main.append(screenButton);
    device.append(header, main, slot);
    document.body.append(device);
    screenButton.focus();
  });

  afterEach(() => {
    cleanup();
    document.body.replaceChildren();
  });

  it('reste vide sans alerte active', () => {
    mount(10);

    expect(slot.childElementCount).toBe(0);
    expect(siblings().some((element) => element.hasAttribute('inert'))).toBe(false);
  });

  it.each([
    { hour: 20, id: 'serpent', title: 'Serpent près du camp', label: 'Rentrer' },
    { hour: 14, id: 'chaleur', title: 'Chaleur extrême', label: 'Acquitter' },
  ])('affiche l’alerte $id avec sa seule action', ({ hour, id, title, label }) => {
    mount(hour);

    expect(dialog()?.getAttribute('data-alert')).toBe(id);
    expect(dialog()?.getAttribute('aria-modal')).toBe('true');
    expect(slot.querySelector('#alert-title')?.textContent).toBe(title);
    expect(slot.querySelectorAll('button')).toHaveLength(1);
    expect(action()?.textContent).toBe(label);
    expect(dialog()?.classList.contains(`alert--${id}`)).toBe(true);
  });

  it('rend le reste de l’écran inatteignable au clavier et piège le focus', () => {
    mount(20);

    expect(siblings().every((element) => element.hasAttribute('inert'))).toBe(true);
    expect(document.activeElement).toBe(action());
    for (const shiftKey of [false, true]) {
      const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true });
      action()?.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(action());
    }
    const other = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    action()?.dispatchEvent(other);
    expect(other.defaultPrevented).toBe(false);
  });

  it('disparaît à l’acquittement, passé par le store, et rend le focus', async () => {
    mount(20);
    const send = vi.spyOn(store, 'send');

    action()?.click();
    await settle();

    expect(send).toHaveBeenCalledWith({ method: 'POST', path: '/alertes/serpent/acquitter', body: {} });
    expect(store.getState().alertsAcknowledged.serpent).toBe(true);
    expect(dialog()).toBeNull();
    expect(siblings().some((element) => element.hasAttribute('inert'))).toBe(false);
    expect(document.activeElement).toBe(screenButton);
  });

  it('suit l’horloge : l’alerte apparaît quand son heure arrive', () => {
    mount(10);
    expect(dialog()).toBeNull();

    clock = namibTime(20);
    tick();
    tick();

    expect(dialog()?.getAttribute('data-alert')).toBe('serpent');
  });

  it('nettoie l’emplacement, l’abonnement et le minuteur', () => {
    mount(20);

    cleanup();

    expect(slot.childElementCount).toBe(0);
    expect(stopTicker).toHaveBeenCalledTimes(1);
    expect(siblings().some((element) => element.hasAttribute('inert'))).toBe(false);
  });
});
