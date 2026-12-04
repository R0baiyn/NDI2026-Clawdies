import { describe, expect, it, vi } from 'vitest';
import { browserGeo, GEO_ERRORS, GEO_UNAVAILABLE, watchWith } from './geo';

function fakeGeolocation() {
  let success: PositionCallback | undefined;
  let failure: PositionErrorCallback | undefined;
  const geolocation = {
    watchPosition: vi.fn((...[onSuccess, onError]: [PositionCallback, PositionErrorCallback?, PositionOptions?]) => {
      success = onSuccess;
      failure = onError;
      return 7;
    }),
    clearWatch: vi.fn(),
    getCurrentPosition: vi.fn(),
  };
  return {
    geolocation: geolocation as unknown as Geolocation,
    spies: geolocation,
    fix: (coords: Partial<GeolocationCoordinates>) => success?.({ coords, timestamp: 0 } as GeolocationPosition),
    fail: (code: number) => failure?.({ code } as GeolocationPositionError),
  };
}

describe('géolocalisation du navigateur', () => {
  it('traduit chaque relevé et s’arrête proprement', () => {
    const fake = fakeGeolocation();
    const onFix = vi.fn();

    const stop = watchWith(fake.geolocation)(onFix, vi.fn());
    fake.fix({ latitude: 43.6, longitude: 3.87, accuracy: 12, heading: null });
    stop();

    expect(onFix).toHaveBeenCalledWith({ lat: 43.6, lon: 3.87, accuracy: 12, heading: null });
    expect((fake.spies.watchPosition.mock.calls[0] as unknown[] | undefined)?.[2]).toMatchObject({ enableHighAccuracy: true });
    expect(fake.spies.clearWatch).toHaveBeenCalledWith(7);
  });

  it.each([
    [1, GEO_ERRORS[1]],
    [2, GEO_ERRORS[2]],
    [3, GEO_ERRORS[3]],
    [9, GEO_ERRORS[2]],
  ])('dit l’erreur %s en clair', (code, message) => {
    const fake = fakeGeolocation();
    const onError = vi.fn();

    watchWith(fake.geolocation)(vi.fn(), onError);
    fake.fail(code);

    expect(onError).toHaveBeenCalledWith(message);
  });

  it('prévient quand le navigateur ne donne pas la position', () => {
    const onError = vi.fn();

    watchWith(undefined)(vi.fn(), onError)();

    expect(onError).toHaveBeenCalledWith(GEO_UNAVAILABLE);
  });

  it('branche la géolocalisation du navigateur courant', () => {
    const onError = vi.fn();
    const stop = browserGeo(vi.fn(), onError);
    stop();
    expect(typeof stop).toBe('function');
  });
});
