/**
 * Vérifie un instrument contre le contrat (`../contract.d.ts`) sans rien dessiner : renvoie la
 * liste des écarts, vide si tout va bien. Sert aux tests de chaque instrument et de la planche.
 */
import type { FaceMark, Instrument, InstrumentSpec, PartPose, PartShape } from '../contract';
import { halfExtent, specBounds, type Bounds } from './geometry';

/** Au-delà, un instrument n'est plus « juste ce qu'il faut de pièces » (plan S027). */
export const MAX_PARTS = 12;

const isUnit = (value: number): boolean => Math.abs(value) <= 1;

function markProblem(mark: FaceMark): string | null {
  switch (mark.kind) {
    case 'text':
      return isUnit(mark.x) && isUnit(mark.y) ? null : `texte « ${mark.text} » hors de la face`;
    case 'arc':
      return mark.radius <= 1 ? null : 'arc hors de la face';
    case 'tick':
      return mark.inner >= 0 && mark.outer <= 1 && mark.inner < mark.outer ? null : 'graduation hors de la face';
  }
}

function specProblems({ parts }: InstrumentSpec, controls: readonly string[]): string[] {
  const problems: string[] = [];
  const names = parts.map((part) => part.name);
  if (new Set(names).size !== names.length) problems.push('noms de pièces en double');
  if (parts.length > MAX_PARTS) problems.push(`${parts.length} pièces (maximum ${MAX_PARTS})`);
  if (new Set(controls).size !== controls.length) problems.push('commandes en double');
  for (const part of parts) {
    if (part.control !== undefined && !controls.includes(part.control)) {
      problems.push(`la pièce ${part.name} renvoie à la commande inconnue ${part.control}`);
    }
    for (const mark of part.material.face ?? []) {
      const problem = markProblem(mark);
      if (problem) problems.push(`${part.name} : ${problem}`);
    }
  }
  for (const control of controls) {
    if (!parts.some((part) => part.control === control)) problems.push(`la commande ${control} n'a aucune pièce`);
  }
  return problems;
}

/** Écarts de la pose d'une pièce : lueur bornée, centre dans l'emprise de l'instrument. */
function poseProblems(spec: InstrumentSpec, bounds: Bounds, name: string, shape: PartShape, pose: PartPose): string[] {
  const problems: string[] = [];
  if (pose.glow !== undefined && (pose.glow < 0 || pose.glow > 1)) problems.push(`lueur de ${name} hors de 0 à 1`);
  if (!pose.position) return problems;
  const [x, y] = pose.position;
  const [hx, hy] = halfExtent(shape, pose.rotation);
  const [ox, oy] = spec.position;
  const inside = ox + x - hx >= bounds.minX && ox + x + hx <= bounds.maxX && oy + y - hy >= bounds.minY && oy + y + hy <= bounds.maxY;
  if (!Number.isFinite(x + y) || !inside) problems.push(`${name} sort de l'emprise de l'instrument`);
  return problems;
}

/** Écarts d'un instrument : forme, commandes, et pour chaque valeur pose et phrase. */
export function instrumentProblems<V>(instrument: Instrument<V>, values: readonly V[]): string[] {
  const { spec, controls } = instrument;
  const problems = specProblems(spec, controls.map((control) => control.id));
  const bounds = specBounds(spec);
  const shapes = new Map(spec.parts.map((part) => [part.name, part.shape]));

  for (const value of values) {
    const at = `valeur ${JSON.stringify(value)}`;
    for (const [name, pose] of Object.entries(instrument.pose(value))) {
      const shape = shapes.get(name);
      const found = shape ? poseProblems(spec, bounds, name, shape, pose) : [`pose d'une pièce inconnue (${name})`];
      problems.push(...found.map((problem) => `${at} : ${problem}`));
    }
    const sentence = instrument.describe(value);
    if (sentence.trim() === '' || !sentence.endsWith('.')) problems.push(`${at} : phrase vide ou sans point final`);
  }
  return problems;
}
