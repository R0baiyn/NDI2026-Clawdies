/**
 * La caméra du pilote, en première personne et en calculs purs (D-032) : la tête suit la souris dans
 * des limites, se tourne vers un appareil, revient au regard libre, toujours amortie. En mouvement réduit,
 * le regard ne suit pas la souris et chaque changement de vue est immédiat.
 * Repère de la cabine (voir `cabin.ts`), en mètres et en radians.
 */
import type { Vec3 } from './contract';

/** Où est l'œil et le point qu'il regarde. */
export interface View {
  readonly eye: Vec3;
  readonly target: Vec3;
}

/** Écart du regard par rapport au repos : `yaw` vers la droite, `pitch` vers le haut. */
export interface Aim {
  readonly yaw: number;
  readonly pitch: number;
}

/** On tourne la tête, sans se retourner (±35° en lacet, ±20° en tangage) : pare-brise, planche et console. */
export const AIM_LIMITS = { yaw: 0.61, up: 0.35, down: 0.35 } as const;
/** Part du chemin vers l'objet regardé que l'œil parcourt : la tête tourne et s'avance à peine. */
export const LEAN = 0.2;
export const MIN_DISTANCE = 0.32;
/** Vitesse de l'amortissement, par seconde : environ 0,3 s pour faire l'essentiel du chemin. */
const DAMPING_RATE = 8;
/** En deçà (en mètres), la vue est arrivée : inutile de redessiner. */
const SETTLED = 1e-4;

const STILL: Aim = { yaw: 0, pitch: 0 };

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const length = (a: Vec3): number => Math.hypot(...a);
const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => add(a, scale(sub(b, a), t));

/** Le regard voulu pour un pointeur en coordonnées normalisées (-1 à 1, `y` vers le haut). */
export function aimAt(x: number, y: number, reducedMotion: boolean): Aim {
  if (reducedMotion) return STILL;
  const pointerY = clamp(y, -1, 1);
  return {
    yaw: clamp(x, -1, 1) * AIM_LIMITS.yaw,
    pitch: pointerY * (pointerY > 0 ? AIM_LIMITS.up : AIM_LIMITS.down),
  };
}

/** Direction du regard : celle du repos, tournée de `aim` (cap puis site). */
function turned(direction: Vec3, aim: Aim): Vec3 {
  const distance = length(direction);
  const yaw = Math.atan2(direction[0], -direction[2]) + aim.yaw;
  const pitch = Math.asin(direction[1] / distance) + aim.pitch;
  return [
    Math.sin(yaw) * Math.cos(pitch) * distance,
    Math.sin(pitch) * distance,
    -Math.cos(yaw) * Math.cos(pitch) * distance,
  ];
}

/**
 * La vue visée : au repos, le regard tourné de `aim` ; vers un objet (`focus`), l'œil s'en approche
 * de `LEAN` sans venir plus près que `MIN_DISTANCE`, et le regarde droit.
 */
export function goalView(home: View, aim: Aim, focus: Vec3 | null): View {
  if (focus === null) return { eye: home.eye, target: add(home.eye, turned(sub(home.target, home.eye), aim)) };
  const away = sub(home.eye, focus);
  const distance = length(away);
  const kept = Math.max(MIN_DISTANCE, distance * (1 - LEAN));
  return { eye: add(focus, scale(away, Math.min(1, kept / distance))), target: focus };
}

/** Un pas d'amortissement de `seconds` vers la vue visée ; immédiat en mouvement réduit. */
export function stepView(current: View, goal: View, seconds: number, reducedMotion: boolean): View {
  if (reducedMotion) return goal;
  const t = 1 - Math.exp(-DAMPING_RATE * Math.max(0, seconds));
  return { eye: lerp(current.eye, goal.eye, t), target: lerp(current.target, goal.target, t) };
}

/** Champ de vision vertical de la caméra, en degrés. */
export const FIELD_OF_VIEW = 62;

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => scale(a, 1 / length(a));

/**
 * Où un point de la cabine tombe dans l'image d'une vue : coordonnées normalisées (-1 à 1, `y` vers le haut,
 * comme `Vector3.project` de three), `null` derrière l'œil. `aspect` = largeur / hauteur de l'image.
 */
export function viewportOf(view: View, point: Vec3, aspect: number): readonly [x: number, y: number] | null {
  const forward = unit(sub(view.target, view.eye));
  const right = unit(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  const offset = sub(point, view.eye);
  const depth = dot(offset, forward);
  if (depth <= 0) return null;
  const half = Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
  return [dot(offset, right) / (depth * half * aspect), dot(offset, up) / (depth * half)];
}

/** Vrai quand les deux vues se confondent : la caméra est arrivée. */
export function settled(a: View, b: View): boolean {
  return length(sub(a.eye, b.eye)) < SETTLED && length(sub(a.target, b.target)) < SETTLED;
}
