/**
 * Trace du raid : distance, dénivelé, pauses et eau bue, et l'état à un instant du rejeu.
 * La trace GPS n'a ni horodatage ni altitude : la marche est simulée à allure constante,
 * avec une pause dès qu'on a marché `pauseEveryMin` d'affilée, et l'altitude est lue
 * sur le relief passé en paramètre (le domaine ne connaît pas la carte).
 */
import type { GeoPoint } from './mission';

/** Point en kilomètres autour d'une origine : x vers l'est, z vers le sud. */
export interface LocalPoint {
  readonly x: number;
  readonly z: number;
}

/** Altitude en mètres d'un point local. */
export type Elevation = (point: LocalPoint) => number;

export interface PaceOptions {
  /** Allure de marche dans le sable, en km/h. */
  readonly speedKmh: number;
  /** Marche d'affilée avant une pause, en minutes. */
  readonly pauseEveryMin: number;
  /** Durée d'une pause, en minutes. */
  readonly pauseMin: number;
  /** Eau bue en marchant et à l'arrêt, en litres par heure. */
  readonly waterWalkingLph: number;
  readonly waterRestingLph: number;
}

/** Simulation par défaut : allure lente du sable, pause à l'ombre toutes les heures. */
export const DEFAULT_PACE: PaceOptions = {
  speedKmh: 3.5,
  pauseEveryMin: 60,
  pauseMin: 15,
  waterWalkingLph: 0.8,
  waterRestingLph: 0.3,
};

/** État du raid à un instant : chiffres cumulés depuis le départ. */
export interface TrackState {
  readonly minute: number;
  readonly position: LocalPoint;
  readonly altitude: number;
  readonly distanceKm: number;
  readonly climbM: number;
  readonly descentM: number;
  /** Pauses terminées. */
  readonly pauses: number;
  readonly waterL: number;
  /** Vrai pendant une pause. */
  readonly resting: boolean;
}

export interface Track {
  /** Points de la trace en coordonnées locales, dans l'ordre. */
  readonly points: readonly LocalPoint[];
  /** États aux bornes de chaque marche et de chaque pause, par minute croissante. */
  readonly keyframes: readonly TrackState[];
  readonly durationMin: number;
}

const KM_PER_DEGREE_LAT = 110.574;
const KM_PER_DEGREE_LON_AT_EQUATOR = 111.32;

/** Projection locale (équirectangulaire), exacte à quelques mètres sur une dizaine de km. */
export function toLocal(origin: GeoPoint, point: GeoPoint): LocalPoint {
  const lonScale = KM_PER_DEGREE_LON_AT_EQUATOR * Math.cos((origin.lat * Math.PI) / 180);
  return {
    x: (point.lon - origin.lon) * lonScale,
    z: -(point.lat - origin.lat) * KM_PER_DEGREE_LAT,
  };
}

/** Inverse de `toLocal` : le point géographique d'un point de la carte. */
export function fromLocal(origin: GeoPoint, { x, z }: LocalPoint): GeoPoint {
  const lonScale = KM_PER_DEGREE_LON_AT_EQUATOR * Math.cos((origin.lat * Math.PI) / 180);
  return { lat: origin.lat - z / KM_PER_DEGREE_LAT, lon: origin.lon + x / lonScale };
}

const lerp = (from: number, to: number, t: number): number => from + (to - from) * t;

function walk(from: TrackState, to: LocalPoint, altitude: number, pace: PaceOptions): TrackState {
  const legKm = Math.hypot(to.x - from.position.x, to.z - from.position.z);
  const minutes = (legKm / pace.speedKmh) * 60;
  const rise = altitude - from.altitude;
  return {
    minute: from.minute + minutes,
    position: to,
    altitude,
    distanceKm: from.distanceKm + legKm,
    climbM: from.climbM + Math.max(0, rise),
    descentM: from.descentM + Math.max(0, -rise),
    pauses: from.pauses,
    waterL: from.waterL + (minutes / 60) * pace.waterWalkingLph,
    resting: false,
  };
}

function rest(from: TrackState, pace: PaceOptions): TrackState {
  return {
    ...from,
    minute: from.minute + pace.pauseMin,
    pauses: from.pauses + 1,
    waterL: from.waterL + (pace.pauseMin / 60) * pace.waterRestingLph,
    resting: true,
  };
}

/** Construit la trace : `origin` est le zéro des coordonnées locales (le camp). */
export function buildTrack(
  origin: GeoPoint,
  trace: readonly GeoPoint[],
  elevation: Elevation,
  pace: PaceOptions = DEFAULT_PACE,
): Track {
  const points = trace.map((point) => toLocal(origin, point));
  const [first] = points;
  if (!first) return { points, keyframes: [], durationMin: 0 };

  const keyframes: TrackState[] = [
    {
      minute: 0,
      position: first,
      altitude: elevation(first),
      distanceKm: 0,
      climbM: 0,
      descentM: 0,
      pauses: 0,
      waterL: 0,
      resting: false,
    },
  ];
  let walkedSincePause = 0;
  points.slice(1).forEach((point, index) => {
    const previous = keyframes.at(-1) as TrackState;
    const next = walk(previous, point, elevation(point), pace);
    keyframes.push(next);
    walkedSincePause += next.minute - previous.minute;
    const isLast = index === points.length - 2;
    if (walkedSincePause >= pace.pauseEveryMin && !isLast) {
      keyframes.push(rest(next, pace));
      walkedSincePause = 0;
    }
  });
  return { points, keyframes, durationMin: (keyframes.at(-1) as TrackState).minute };
}

/** État du raid à la minute donnée du rejeu (bornée au départ et à l'arrivée). */
export function stateAt(track: Track, minute: number): TrackState | undefined {
  const { keyframes } = track;
  const nextIndex = keyframes.findIndex((frame) => frame.minute > minute);
  if (nextIndex === -1) return keyframes.at(-1);
  if (nextIndex === 0) return keyframes[0];
  const from = keyframes[nextIndex - 1] as TrackState;
  const to = keyframes[nextIndex] as TrackState;
  const t = (minute - from.minute) / (to.minute - from.minute);
  return {
    minute,
    position: { x: lerp(from.position.x, to.position.x, t), z: lerp(from.position.z, to.position.z, t) },
    altitude: lerp(from.altitude, to.altitude, t),
    distanceKm: lerp(from.distanceKm, to.distanceKm, t),
    climbM: lerp(from.climbM, to.climbM, t),
    descentM: lerp(from.descentM, to.descentM, t),
    pauses: from.pauses,
    waterL: lerp(from.waterL, to.waterL, t),
    resting: to.resting,
  };
}
