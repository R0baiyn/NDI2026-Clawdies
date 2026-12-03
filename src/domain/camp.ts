/**
 * Les trois jauges du camp (énergie, eau, abri), d'après la mission et les
 * tâches faites. Une jauge sous son seuil rend sa tâche prioritaire.
 */
import { MISSION, type CampGauges } from './mission';
import type { SharedState } from './state';

export type GaugeId = keyof CampGauges;

export const GAUGE_IDS: readonly GaugeId[] = ['energy', 'water', 'shelter'];

/** Sous ce niveau (en %), une jauge est basse et sa tâche passe devant. */
export const GAUGE_LOW_THRESHOLD = 60;

/** Niveau d'une jauge dont la tâche d'entretien est faite. */
export const GAUGE_FULL = 100;

/** Contenance de la citerne, en litres : le relevé de `citerne` donne la jauge d'eau. */
export const CISTERN_CAPACITY_L = 200;

/** Tâche qui entretient chaque jauge. */
export const GAUGE_TASK: Readonly<Record<GaugeId, string>> = {
  energy: 'panneaux',
  water: 'citerne',
  shelter: 'toile',
};

/**
 * Niveau des jauges : celui de la mission, remis à plein quand la tâche
 * d'entretien est faite ; l'eau suit le relevé de la citerne s'il existe.
 */
export function campGauges(state: SharedState, base: CampGauges = MISSION.gauges): CampGauges {
  const level = (id: GaugeId): number => (state.tasksDone[GAUGE_TASK[id]] ? GAUGE_FULL : base[id]);
  const cistern = state.taskValues[GAUGE_TASK.water];
  const water =
    cistern === null || cistern === undefined
      ? level('water')
      : Math.min(GAUGE_FULL, Math.round((cistern / CISTERN_CAPACITY_L) * 100));
  return { energy: level('energy'), water, shelter: level('shelter') };
}

/** Jauges sous le seuil, de la plus basse à la plus haute. */
export function lowGauges(gauges: CampGauges): GaugeId[] {
  return GAUGE_IDS.filter((id) => gauges[id] < GAUGE_LOW_THRESHOLD).sort((a, b) => gauges[a] - gauges[b]);
}

/** Tâches rendues prioritaires par une jauge basse et pas encore faites, la plus urgente d'abord. */
export function priorityTaskIds(state: SharedState, base: CampGauges = MISSION.gauges): string[] {
  return lowGauges(campGauges(state, base))
    .map((id) => GAUGE_TASK[id])
    .filter((taskId) => !state.tasksDone[taskId]);
}
