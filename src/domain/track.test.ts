import { describe, expect, it } from 'vitest';
import { MISSION, type GeoPoint } from './mission';
import { buildTrack, DEFAULT_PACE, fromLocal, stateAt, toLocal, type Elevation, type PaceOptions } from './track';

const ORIGIN: GeoPoint = { lat: 0, lon: 0 };
const flat: Elevation = () => 100;
/** Pente : un mètre de plus par kilomètre vers l'est. */
const eastSlope: Elevation = ({ x }) => 100 + x * 10;
/** 1 km/h, pause de 10 min dès 50 min de marche (donc après chaque kilomètre), 1 L/h en marche et 0,5 L/h à l'arrêt. */
const PACE: PaceOptions = { speedKmh: 1, pauseEveryMin: 50, pauseMin: 10, waterWalkingLph: 1, waterRestingLph: 0.5 };

/** Points espacés d'un kilomètre vers l'est. */
const KM = 1 / 111.32;
const eastward = (count: number): GeoPoint[] => Array.from({ length: count }, (_, i) => ({ lat: 0, lon: i * KM }));

describe('toLocal', () => {
  it('place l’origine en zéro, l’est en x positif et le nord en z négatif', () => {
    expect(toLocal(ORIGIN, ORIGIN)).toEqual({ x: 0, z: -0 });
    const point = toLocal(ORIGIN, { lat: 1 / 110.574, lon: KM });
    expect(point.x).toBeCloseTo(1, 6);
    expect(point.z).toBeCloseTo(-1, 6);
  });

  it('se défait avec fromLocal, même loin de l’équateur', () => {
    const origin = { lat: 43.61, lon: 3.87 };
    const back = fromLocal(origin, toLocal(origin, { lat: 43.62, lon: 3.85 }));
    expect(back.lat).toBeCloseTo(43.62, 9);
    expect(back.lon).toBeCloseTo(3.85, 9);
  });
});

describe('buildTrack', () => {
  it('rend une trace vide sans point', () => {
    expect(buildTrack(ORIGIN, [], flat)).toEqual({ points: [], keyframes: [], durationMin: 0 });
    expect(stateAt(buildTrack(ORIGIN, [], flat), 10)).toBeUndefined();
  });

  it('additionne la distance et le temps de marche', () => {
    const track = buildTrack(ORIGIN, eastward(2), flat, PACE);

    expect(track.durationMin).toBeCloseTo(60, 6);
    expect(track.keyframes.at(-1)?.distanceKm).toBeCloseTo(1, 6);
    expect(track.keyframes.at(-1)?.waterL).toBeCloseTo(1, 6);
  });

  it('compte montée et descente séparément', () => {
    const outAndBack = [...eastward(3), ...eastward(2).reverse()];
    const last = buildTrack(ORIGIN, outAndBack, eastSlope, PACE).keyframes.at(-1);

    expect(last?.climbM).toBeCloseTo(20, 6);
    expect(last?.descentM).toBeCloseTo(20, 6);
  });

  it('marque une pause après la marche prévue, jamais à l’arrivée', () => {
    const track = buildTrack(ORIGIN, eastward(3), flat, PACE);
    const pauses = track.keyframes.filter((frame) => frame.resting);

    expect(pauses).toHaveLength(1);
    expect(pauses[0]?.minute).toBeCloseTo(70, 6);
    expect(track.durationMin).toBeCloseTo(130, 6);
    expect(track.keyframes.at(-1)?.pauses).toBe(1);
    expect(track.keyframes.at(-1)?.waterL).toBeCloseTo(2 + 10 / 60 * 0.5, 6);
  });

  it('donne au raid de la mission des chiffres plausibles', () => {
    const track = buildTrack(MISSION.camp.position, MISSION.gpsTrace, flat);
    const last = track.keyframes.at(-1);

    expect(track.points).toHaveLength(MISSION.gpsTrace.length);
    expect(last?.distanceKm).toBeGreaterThan(8);
    expect(last?.distanceKm).toBeLessThan(14);
    expect(last?.pauses).toBeGreaterThan(0);
    expect(last?.waterL).toBeGreaterThan(2);
    expect(DEFAULT_PACE.speedKmh).toBeGreaterThan(0);
  });
});

describe('stateAt', () => {
  const track = buildTrack(ORIGIN, eastward(3), eastSlope, PACE);

  it.each([
    [-5, 0, 0, false],
    [0, 0, 0, false],
    [30, 0.5, 0, false],
    [65, 1, 0, true],
    [100, 1.5, 1, false],
    [999, 2, 1, false],
  ])('à la minute %d, %d km parcourus et %d pause finie', (minute, km, pauses, resting) => {
    const state = stateAt(track, minute);

    expect(state?.distanceKm).toBeCloseTo(km, 6);
    expect(state?.position.x).toBeCloseTo(km, 6);
    expect(state?.pauses).toBe(pauses);
    expect(state?.resting).toBe(resting);
  });

  it('interpole l’altitude, la montée et l’eau', () => {
    const state = stateAt(track, 30);

    expect(state?.altitude).toBeCloseTo(105, 6);
    expect(state?.climbM).toBeCloseTo(5, 6);
    expect(state?.waterL).toBeCloseTo(0.5, 6);
    expect(state?.minute).toBe(30);
  });

  it('reste immobile pendant une pause, en buvant moins', () => {
    const start = stateAt(track, 61);
    const end = stateAt(track, 69);

    expect(end?.position).toEqual(start?.position);
    expect((end?.waterL ?? 0) - (start?.waterL ?? 0)).toBeCloseTo((8 / 60) * 0.5, 6);
  });
});
