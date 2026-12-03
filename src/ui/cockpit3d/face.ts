/**
 * Faces imprimées des instruments (cadrans, étiquettes) : un tracé `FaceMark[]` dessiné sur un
 * canevas 2D, que la scène plaque ensuite sur la pièce. Le contexte est injecté : le test le simule.
 *
 * Repère du tracé : de -1 à 1, `y` vers le haut ; angle 0 en haut, sens horaire.
 * Sur une face non carrée, `x` couvre la largeur et `y` la hauteur ; rayons, épaisseurs et tailles
 * de texte se mesurent sur le plus petit côté, pour que les cercles restent ronds.
 */
import type { FaceMark } from './contract';

/** Le sous-ensemble de `CanvasRenderingContext2D` dont la face a besoin. */
export type FaceContext = Pick<
  CanvasRenderingContext2D,
  | 'fillStyle'
  | 'strokeStyle'
  | 'lineWidth'
  | 'lineCap'
  | 'font'
  | 'textAlign'
  | 'textBaseline'
  | 'beginPath'
  | 'arc'
  | 'moveTo'
  | 'lineTo'
  | 'stroke'
  | 'fillRect'
  | 'fillText'
>;

/** Pixels de texture par unité de face : une face de côté 2 fait 512 px. */
export const FACE_RESOLUTION = 256;

export interface FaceFrame {
  /** Taille du canevas en pixels. */
  readonly width: number;
  readonly height: number;
}

/** Taille de canevas d'une face au rapport largeur / hauteur donné (le petit côté vaut 2 unités). */
export function faceFrame(aspect: number): FaceFrame {
  const unit = FACE_RESOLUTION;
  return aspect >= 1
    ? { width: Math.round(2 * unit * aspect), height: 2 * unit }
    : { width: 2 * unit, height: Math.round((2 * unit) / aspect) };
}

/** Angle du tracé (0 en haut, horaire) vers l'angle du canevas (0 à droite, horaire car `y` descend). */
const canvasAngle = (angle: number): number => angle - Math.PI / 2;

/** Peint le fond puis chaque tracé, dans l'ordre. */
export function drawFace(context: FaceContext, frame: FaceFrame, background: string, marks: readonly FaceMark[]): void {
  const halfWidth = frame.width / 2;
  const halfHeight = frame.height / 2;
  const unit = Math.min(halfWidth, halfHeight);
  const toX = (x: number): number => halfWidth + x * halfWidth;
  const toY = (y: number): number => halfHeight - y * halfHeight;
  /** Point à `radius` du centre dans la direction `angle`, en pixels. */
  const polar = (angle: number, radius: number): [number, number] => [
    halfWidth + Math.sin(angle) * radius * unit,
    halfHeight - Math.cos(angle) * radius * unit,
  ];

  context.fillStyle = background;
  context.fillRect(0, 0, frame.width, frame.height);
  context.lineCap = 'butt';
  context.textAlign = 'center';
  context.textBaseline = 'middle';

  for (const mark of marks) {
    if (mark.kind === 'text') {
      context.fillStyle = mark.color;
      context.font = `600 ${Math.round(mark.size * unit)}px system-ui, sans-serif`;
      context.fillText(mark.text, toX(mark.x), toY(mark.y));
      continue;
    }
    context.strokeStyle = mark.color;
    context.lineWidth = mark.width * unit;
    context.beginPath();
    if (mark.kind === 'arc') {
      context.arc(halfWidth, halfHeight, mark.radius * unit, canvasAngle(mark.from), canvasAngle(mark.to), false);
    } else {
      context.moveTo(...polar(mark.angle, mark.inner));
      context.lineTo(...polar(mark.angle, mark.outer));
    }
    context.stroke();
  }
}
