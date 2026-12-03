/**
 * Ciel du Namib selon l'heure : calculs purs, sans `three` ni horloge (l'heure est passée en paramètre).
 * Le soleil suit la plage jour/nuit de `mode.ts` ; couleurs et lumière dérivent de sa hauteur,
 * si bien que le lever et le coucher donnent le même ciel et que la même heure donne toujours le même ciel.
 */
import { NIGHT_END_HOUR, NIGHT_START_HOUR } from '../mode';

/** Couleur CSS `#rrggbb`. */
export type Hex = `#${string}`;
export type Vector3 = readonly [number, number, number];

export type SkyPeriod = 'day' | 'twilight' | 'night';

export interface SkyState {
  /** Heure locale décimale, ramenée dans [0, 24[. */
  readonly hour: number;
  readonly period: SkyPeriod;
  /** Hauteur du soleil de -1 (minuit) à 1 (midi) ; 0 à l'horizon. */
  readonly sunAltitude: number;
  /** Où dessiner le soleil dans le ciel (vecteur unitaire, -z devant le pilote). */
  readonly sunDirection: Vector3;
  /** D'où vient la lumière : le soleil le jour, la lune la nuit (jamais sous l'horizon). */
  readonly lightDirection: Vector3;
  readonly zenith: Hex;
  readonly horizon: Hex;
  /** Brume du lointain, aussi couleur du brouillard. */
  readonly haze: Hex;
  readonly sand: Hex;
  readonly sunColor: Hex;
  readonly sunIntensity: number;
  readonly ambientColor: Hex;
  readonly ambientIntensity: number;
  /** Visibilité des étoiles, de 0 (invisibles) à 1. */
  readonly stars: number;
}

/** Le soleil passe devant le pilote : on le voit lever, culminer et se coucher dans le pare-brise. */
const SUN_ARC = (28 * Math.PI) / 180;
const SUN_MAX_ELEVATION = (60 * Math.PI) / 180;
/** Au plus bas, la lumière vient d'assez haut pour modeler les dunes. */
const MIN_LIGHT_HEIGHT = 0.3;
const DAY_PERIOD_LIMIT = 0.12;
const NIGHT_PERIOD_LIMIT = -0.12;

interface Palette {
  readonly zenith: Hex;
  readonly horizon: Hex;
  readonly haze: Hex;
  readonly sand: Hex;
  readonly sunColor: Hex;
  readonly ambientColor: Hex;
  readonly sunIntensity: number;
  readonly ambientIntensity: number;
  readonly stars: number;
}

/** Palettes repères, classées par hauteur de soleil croissante ; entre deux, on mélange. */
const PALETTE_STOPS: readonly (readonly [number, Palette])[] = [
  [
    -0.3,
    {
      zenith: '#04060f',
      horizon: '#0f1830',
      haze: '#0f1830',
      sand: '#7a82a8',
      sunColor: '#9fb4e8',
      ambientColor: '#5a6ca8',
      sunIntensity: 0.8,
      ambientIntensity: 0.9,
      stars: 1,
    },
  ],
  [
    -0.06,
    {
      zenith: '#1a2250',
      horizon: '#9a4a55',
      haze: '#8a4a58',
      sand: '#8a6a60',
      sunColor: '#ff7a50',
      ambientColor: '#6a5a8a',
      sunIntensity: 1.1,
      ambientIntensity: 0.55,
      stars: 0.5,
    },
  ],
  [
    0.1,
    {
      zenith: '#4a72b4',
      horizon: '#f2b074',
      haze: '#f0b88c',
      sand: '#e2a468',
      sunColor: '#ffbf78',
      ambientColor: '#a8a8c8',
      sunIntensity: 1.7,
      ambientIntensity: 0.55,
      stars: 0,
    },
  ],
  [
    0.6,
    {
      zenith: '#4d8ed8',
      horizon: '#d2e2ee',
      haze: '#ead9bd',
      sand: '#ebc88e',
      sunColor: '#fff3da',
      ambientColor: '#cfe0f5',
      sunIntensity: 2.4,
      ambientIntensity: 0.75,
      stars: 0,
    },
  ],
];

const HEX_PATTERN = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/;

function channels(hex: Hex): [number, number, number] {
  const [, red = '0', green = '0', blue = '0'] = HEX_PATTERN.exec(hex) ?? [];
  return [Number.parseInt(red, 16), Number.parseInt(green, 16), Number.parseInt(blue, 16)];
}

/** Mélange deux couleurs : `t` = 0 donne `from`, `t` = 1 donne `to`. */
export function mixHex(from: Hex, to: Hex, t: number): Hex {
  const start = channels(from);
  const end = channels(to);
  const mixed = start.map((value, index) => Math.round(value + ((end[index] as number) - value) * t));
  return `#${mixed.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

const mix = (from: number, to: number, t: number): number => from + (to - from) * t;

function blendPalettes(altitude: number): Palette {
  const [first] = PALETTE_STOPS as readonly [(typeof PALETTE_STOPS)[number], ...(typeof PALETTE_STOPS)[number][]];
  const last = PALETTE_STOPS[PALETTE_STOPS.length - 1] as (typeof PALETTE_STOPS)[number];
  if (altitude <= first[0]) return first[1];
  if (altitude >= last[0]) return last[1];
  const upper = PALETTE_STOPS.findIndex(([stop]) => altitude < stop);
  const [lowAltitude, low] = PALETTE_STOPS[upper - 1] as (typeof PALETTE_STOPS)[number];
  const [highAltitude, high] = PALETTE_STOPS[upper] as (typeof PALETTE_STOPS)[number];
  const t = (altitude - lowAltitude) / (highAltitude - lowAltitude);
  return {
    zenith: mixHex(low.zenith, high.zenith, t),
    horizon: mixHex(low.horizon, high.horizon, t),
    haze: mixHex(low.haze, high.haze, t),
    sand: mixHex(low.sand, high.sand, t),
    sunColor: mixHex(low.sunColor, high.sunColor, t),
    ambientColor: mixHex(low.ambientColor, high.ambientColor, t),
    sunIntensity: mix(low.sunIntensity, high.sunIntensity, t),
    ambientIntensity: mix(low.ambientIntensity, high.ambientIntensity, t),
    stars: mix(low.stars, high.stars, t),
  };
}

/** Heure ramenée dans [0, 24[. */
function wrapHour(hour: number): number {
  return ((hour % 24) + 24) % 24;
}

/** Position du soleil, de 0 (lever) à 1 (coucher) le jour ; de 0 à 1 aussi, de la nuit tombée à l'aube. */
function dayFraction(hour: number): number {
  return (hour - NIGHT_END_HOUR) / (NIGHT_START_HOUR - NIGHT_END_HOUR);
}

/** Hauteur du soleil, de -1 à 1 : une arche le jour, la même arche renversée la nuit. */
export function sunAltitudeAt(hour: number): number {
  const wrapped = wrapHour(hour);
  if (wrapped >= NIGHT_END_HOUR && wrapped <= NIGHT_START_HOUR) return Math.sin(Math.PI * dayFraction(wrapped));
  const sinceSunset = wrapped >= NIGHT_START_HOUR ? wrapped - NIGHT_START_HOUR : wrapped + 24 - NIGHT_START_HOUR;
  return -Math.sin((Math.PI * sinceSunset) / (24 - (NIGHT_START_HOUR - NIGHT_END_HOUR)));
}

/** Direction (unitaire) vers le soleil : de la droite au lever vers la gauche au coucher. */
function sunDirectionAt(hour: number, altitude: number): Vector3 {
  const wrapped = wrapHour(hour);
  const dayProgress = wrapped >= NIGHT_END_HOUR && wrapped <= NIGHT_START_HOUR ? dayFraction(wrapped) : 1.5;
  const azimuth = SUN_ARC * (1 - 2 * Math.min(1, dayProgress));
  const elevation = altitude * SUN_MAX_ELEVATION;
  return [Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), -Math.cos(azimuth) * Math.cos(elevation)];
}

function lightFrom(sun: Vector3): Vector3 {
  const height = Math.max(sun[1], MIN_LIGHT_HEIGHT);
  const flat = Math.hypot(sun[0], sun[2]) || 1;
  const scale = Math.sqrt(1 - Math.min(0.99, height * height)) / flat;
  return [sun[0] * scale, height, sun[2] * scale];
}

function periodAt(altitude: number): SkyPeriod {
  if (altitude > DAY_PERIOD_LIMIT) return 'day';
  return altitude < NIGHT_PERIOD_LIMIT ? 'night' : 'twilight';
}

/** Le ciel à une heure locale décimale (14,5 = 14 h 30). */
export function skyAt(hour: number): SkyState {
  const wrapped = wrapHour(hour);
  const sunAltitude = sunAltitudeAt(wrapped);
  const sunDirection = sunDirectionAt(wrapped, sunAltitude);
  return {
    hour: wrapped,
    period: periodAt(sunAltitude),
    sunAltitude,
    sunDirection,
    lightDirection: lightFrom(sunDirection),
    ...blendPalettes(sunAltitude),
  };
}
