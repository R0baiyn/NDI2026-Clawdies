/**
 * Porte de sortie : « ai-je tout pris ? ». Une ligne par équipement, verte ou
 * rouge ; une seule ligne rouge bloque le départ et dit pourquoi en une phrase.
 */
import type { Mission, PackItemId } from './mission';
import {
  batteryNeeded,
  NO_SCARF_RISK,
  OUTING_LABELS,
  packLevel,
  radioNeeded,
  waterAvailable,
  waterNeeded,
  type OutingPlan,
} from './risk';

export const GATE_ITEMS: readonly PackItemId[] = ['eau', 'radio', 'batterie', 'trousse', 'foulard', 'position'];

export interface GateLine {
  readonly id: PackItemId;
  readonly label: string;
  readonly ok: boolean;
  /** Pourquoi la ligne est rouge, en une phrase ; `null` si elle est verte. */
  readonly reason: string | null;
}

export interface GateCheck {
  readonly lines: readonly GateLine[];
  /** Vrai dès qu'une ligne est rouge. */
  readonly blocked: boolean;
}

/** Conséquence chiffrée d'un équipement absent, pour la durée du raid. */
const MISSING_CONSEQUENCES: Readonly<Record<'trousse' | 'foulard' | 'position', (duration: string) => string>> = {
  trousse: (duration) => `Trousse de secours absente : aucun soin possible pendant ${duration}.`,
  foulard: () => `Foulard absent : risque de coup de chaleur +${Math.round(NO_SCARF_RISK * 100)} points.`,
  position: (duration) => `Position du camp absente : ${duration} sans repère pour rentrer.`,
};

const UNITS: Readonly<Partial<Record<PackItemId, string>>> = { eau: 'L', radio: '%', batterie: '%' };

function measured(mission: Mission, plan: OutingPlan, id: 'eau' | 'radio' | 'batterie'): { level: number; needed: number } {
  if (id === 'eau') return { level: waterAvailable(mission, plan), needed: waterNeeded(plan) };
  if (id === 'radio') return { level: packLevel(mission, 'radio'), needed: radioNeeded(plan) };
  return { level: packLevel(mission, 'batterie'), needed: batteryNeeded(plan) };
}

function reasonFor(mission: Mission, plan: OutingPlan, id: PackItemId, label: string): string | null {
  const duration = OUTING_LABELS[plan.duration];
  if (id === 'eau' || id === 'radio' || id === 'batterie') {
    const { level, needed } = measured(mission, plan, id);
    return level >= needed ? null : `${label} à ${level} ${UNITS[id]}. Insuffisant pour ${duration}.`;
  }
  return packLevel(mission, id) > 0 ? null : MISSING_CONSEQUENCES[id](duration);
}

/** Liste courte avant un raid ; l'eau compte celle que porte QrX16 si on part avec lui. */
export function checkGate(mission: Mission, plan: OutingPlan): GateCheck {
  const lines = GATE_ITEMS.map((id) => {
    const label = mission.pack.find((item) => item.id === id)?.label ?? id;
    const reason = reasonFor(mission, plan, id, label);
    return { id, label, ok: reason === null, reason };
  });
  return { lines, blocked: lines.some((line) => !line.ok) };
}
