// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { browserCompass, compassWith, headingOf } from './compass';

function orientation(type: string, reading: Record<string, unknown>): Event {
  return Object.assign(new Event(type), reading);
}

describe('headingOf', () => {
  it.each([
    [{ alpha: 10, absolute: false, webkitCompassHeading: 200 }, 0, 200],
    [{ alpha: 90, absolute: true }, 0, 270],
    [{ alpha: 90, absolute: true }, 90, 0],
    [{ alpha: 0, absolute: true }, 0, 0],
    [{ alpha: 30, absolute: false }, 0, null],
    [{ alpha: null, absolute: true }, 0, null],
  ])('lit le cap de %o (écran tourné de %s°) : %s', (reading, screenAngle, heading) => {
    expect(headingOf(reading, screenAngle)).toBe(heading);
  });
});

describe('boussole', () => {
  it('suit le cap absolu quand le navigateur le donne à part, puis s’arrête', () => {
    const target = Object.assign(new EventTarget(), { ondeviceorientationabsolute: null, screen: { orientation: { angle: 0 } } });
    const onHeading = vi.fn();

    const stop = compassWith(target, {}).watch(onHeading);
    target.dispatchEvent(orientation('deviceorientationabsolute', { alpha: 90, absolute: true }));
    target.dispatchEvent(orientation('deviceorientationabsolute', { alpha: null, absolute: true }));
    stop();
    target.dispatchEvent(orientation('deviceorientationabsolute', { alpha: 45, absolute: true }));

    expect(onHeading.mock.calls).toEqual([[270]]);
  });

  it('lit le cap de Safari dans l’événement ordinaire', () => {
    const target = new EventTarget();
    const onHeading = vi.fn();

    compassWith(target, {}).watch(onHeading);
    target.dispatchEvent(orientation('deviceorientation', { alpha: 0, absolute: false, webkitCompassHeading: 15 }));

    expect(onHeading).toHaveBeenCalledWith(15);
  });

  it.each([
    ['sans capteur', undefined, false],
    ['sans permission à demander', {}, true],
    ['permission accordée', { requestPermission: () => Promise.resolve('granted') }, true],
    ['permission refusée', { requestPermission: () => Promise.resolve('denied') }, false],
    ['demande hors geste', { requestPermission: () => Promise.reject(new Error('geste requis')) }, false],
  ])('demande l’accès : %s', async (_case, OrientationEvent, granted) => {
    await expect(compassWith(new EventTarget(), OrientationEvent).request()).resolves.toBe(granted);
  });

  it('existe pour le navigateur', () => {
    expect(typeof browserCompass.watch).toBe('function');
  });
});
