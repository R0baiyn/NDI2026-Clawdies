/**
 * Alertes de CH2019 : orage imminent, serpent près du camp, chaleur extrême.
 * Une alerte active et pas acquittée prend tout l'écran avec sa seule action ;
 * l'acquitter la retire et compte comme un signe de vie.
 */
import type { ActionRequest } from './actions';
import { MISSION, forecastAt, type Alert } from './mission';
import type { SharedState } from './state';
import { localHour } from './tasks';

/** Risque d'orage (en %) à partir duquel l'orage est imminent. */
export const STORM_RISK_THRESHOLD = 25;

/** Température de l'air (en °C) à partir de laquelle la chaleur est extrême. */
export const HEAT_AIR_TEMP_THRESHOLD = 42;

/** CH2019 détecte des serpents au crépuscule, de `SNAKE_FROM_HOUR` inclus à `SNAKE_TO_HOUR` exclu. */
export const SNAKE_FROM_HOUR = 19;
export const SNAKE_TO_HOUR = 22;

/** Ordre de priorité quand plusieurs alertes sont actives : la plus urgente d'abord. */
export const ALERT_PRIORITY: readonly string[] = ['serpent', 'orage', 'chaleur'];

const CONDITIONS: Readonly<Record<string, (hour: number) => boolean>> = {
  orage: (hour) => forecastAt(hour).stormRisk >= STORM_RISK_THRESHOLD,
  serpent: (hour) => hour >= SNAKE_FROM_HOUR && hour < SNAKE_TO_HOUR,
  chaleur: (hour) => forecastAt(hour).airTemp >= HEAT_AIR_TEMP_THRESHOLD,
};

/** Alertes dont la condition est remplie à `now` et pas encore acquittées, la plus urgente d'abord. */
export function activeAlerts(state: SharedState, now: number): Alert[] {
  const hour = localHour(now);
  return ALERT_PRIORITY.map((id) => MISSION.alerts.find((alert) => alert.id === id))
    .filter((alert): alert is Alert => alert !== undefined)
    .filter((alert) => CONDITIONS[alert.id]?.(hour) === true && !state.alertsAcknowledged[alert.id]);
}

/** L'alerte qui prend l'écran, ou `null`. */
export function topAlert(state: SharedState, now: number): Alert | null {
  return activeAlerts(state, now)[0] ?? null;
}

/** Requête d'acquittement, la même pour le web et `curl` : à passer à `applyAction`. */
export function acknowledgeRequest(alertId: string): ActionRequest {
  return { method: 'POST', path: `/alertes/${alertId}/acquitter`, body: {} };
}
