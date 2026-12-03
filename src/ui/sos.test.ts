// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MISSION } from '../domain/mission';
import { initialState, type SharedState } from '../domain/state';
import { SILENCE_AFTER_MS } from '../domain/vigilance';
import { createMemoryStore } from '../store/memory-store';
import type { StateStore } from '../store/store';
import { mountSos, SOS_CANCEL_REQUEST, SOS_REQUEST, SOS_TICK_MS } from './sos';

const START = Date.UTC(2026, 11, 3, 8, 0);

describe('bouton SOS', () => {
  let clock: number;
  let store: StateStore;
  let tick: () => void;
  let stopTicker: ReturnType<typeof vi.fn<() => void>>;
  let slot: HTMLElement;
  let cleanup: () => void;

  const mount = (initial: SharedState = { ...initialState(), lastSignOfLife: START }): void => {
    store = createMemoryStore({ now: () => clock, initial });
    cleanup = mountSos(slot, { store, mission: MISSION, rng: () => 0.5, now: () => clock }, (callback, period) => {
      expect(period).toBe(SOS_TICK_MS);
      tick = callback;
      return stopTicker;
    });
  };
  const byTestId = (id: string): HTMLButtonElement | null => slot.querySelector(`[data-testid="${id}"]`);
  const press = (id: string): void => {
    const target = byTestId(id);
    target?.focus();
    target?.click();
  };
  const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

  beforeEach(() => {
    clock = START;
    stopTicker = vi.fn<() => void>();
    slot = document.createElement('div');
    document.body.append(slot);
  });

  afterEach(() => {
    cleanup();
    document.body.replaceChildren();
  });

  it('montre un seul bouton SOS, atteignable au clavier', () => {
    mount();

    const button = byTestId('sos-open');
    expect(button?.tagName).toBe('BUTTON');
    expect(button?.getAttribute('type')).toBe('button');
    expect(slot.querySelectorAll('button')).toHaveLength(1);
    expect(byTestId('sos-return')).toBeNull();
  });

  it('demande une confirmation avant d’envoyer, en gardant le focus', () => {
    mount();
    const send = vi.spyOn(store, 'send');

    press('sos-open');

    expect(send).not.toHaveBeenCalled();
    expect(byTestId('sos-confirm')).not.toBeNull();
    expect(document.activeElement).toBe(byTestId('sos-confirm'));
  });

  it('revient au bouton SOS si l’on renonce', () => {
    mount();
    const send = vi.spyOn(store, 'send');

    press('sos-open');
    press('sos-abort');

    expect(send).not.toHaveBeenCalled();
    expect(byTestId('sos-open')).not.toBeNull();
  });

  it('envoie l’action SOS après confirmation, puis permet de l’annuler', async () => {
    mount();
    const send = vi.spyOn(store, 'send');

    press('sos-open');
    press('sos-confirm');
    await settle();

    expect(send).toHaveBeenCalledWith(SOS_REQUEST);
    expect(store.getState().sos.active).toBe(true);
    expect(byTestId('sos-status')?.textContent).toBe('SOS envoyé au QG.');

    press('sos-cancel');
    await settle();

    expect(send).toHaveBeenLastCalledWith(SOS_CANCEL_REQUEST);
    expect(store.getState().sos.active).toBe(false);
    expect(byTestId('sos-open')).not.toBeNull();
  });

  it('affiche la proposition de retour par QrX16 quand le statut passe à SILENCE', () => {
    mount();
    expect(byTestId('sos-return')).toBeNull();

    clock = START + SILENCE_AFTER_MS;
    tick();

    expect(byTestId('sos-return')?.textContent).toBe('QrX16 propose le retour au camp ou à l’hélisurface.');
  });

  it('nettoie l’emplacement, l’abonnement et le minuteur', () => {
    mount();

    cleanup();

    expect(slot.childElementCount).toBe(0);
    expect(stopTicker).toHaveBeenCalledTimes(1);
  });
});
