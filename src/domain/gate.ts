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

/** Charge lue hors du domaine (téléphone, Bluetooth, saisie) et passée à `checkGate`. */
export interface DeviceCharge {
  readonly label: string;
  readonly percent: number | null;
}

/** Équipement sous le seuil : une ligne rouge du sac, sans identifiant de paquetage. */
export interface ChargeAlert {
  readonly label: string;
  readonly reason: string;
}

export interface GateCheck {
  readonly lines: readonly GateLine[];
  /** Vrai dès qu'une ligne du paquetage est rouge, ou qu'une charge passée est trop basse. */
  readonly blocked: boolean;
  /** Absent quand l'appelant construit un contrôle sans charges. */
  readonly charges?: readonly ChargeAlert[];
}

/** Sous ce pourcentage, l'équipement devient une ligne rouge du sac. */
export const LOW_PHONE_CHARGE = 20;

/** `null` si la charge est inconnue, invalide ou suffisante. */
export function lowChargeReason(percent: number | null, label = 'Batterie du téléphone'): string | null {
  if (percent === null || !Number.isInteger(percent) || percent < 0 || percent >= LOW_PHONE_CHARGE) return null;
  return `${label} à ${percent} %.`;
}

function chargeAlerts(charges: readonly DeviceCharge[]): ChargeAlert[] {
  return charges.flatMap((charge) => {
    const label = charge.label.trim();
    const reason = label === '' ? null : lowChargeReason(charge.percent, label);
    return reason === null ? [] : [{ label, reason }];
  });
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

/**
 * Liste courte avant un raid ; l'eau compte celle que porte QrX16 si on part avec lui.
 * `charges` vient de l'écran : le domaine ne lit ni le navigateur ni le stockage.
 */
export function checkGate(mission: Mission, plan: OutingPlan, charges: readonly DeviceCharge[] = []): GateCheck {
  const lines = GATE_ITEMS.map((id) => {
    const label = mission.pack.find((item) => item.id === id)?.label ?? id;
    const reason = reasonFor(mission, plan, id, label);
    return { id, label, ok: reason === null, reason };
  });
  const alerts = chargeAlerts(charges);
  return { lines, charges: alerts, blocked: lines.some((line) => !line.ok) || alerts.length > 0 };
}
