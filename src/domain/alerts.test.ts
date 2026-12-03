import { describe, expect, it } from 'vitest';
import { applyAction } from './actions';
import {
  ALERT_PRIORITY,
  HEAT_AIR_TEMP_THRESHOLD,
  STORM_RISK_THRESHOLD,
  acknowledgeRequest,
  activeAlerts,
  topAlert,
} from './alerts';
import { ALERT_IDS, MISSION, forecastAt } from './mission';
import { initialState } from './state';
import { NAMIB_UTC_OFFSET_HOURS } from './tasks';

/** Instant où il est `hour` h au Namib, le 4 décembre 2026. */
const namibAt = (hour: number): number => Date.UTC(2026, 11, 4, hour - NAMIB_UTC_OFFSET_HOURS);
const ids = (hour: number, state = initialState()) => activeAlerts(state, namibAt(hour)).map((alert) => alert.id);

describe('activeAlerts', () => {
  it.each([
    [6, []],
    [11, []],
    [12, ['chaleur']],
    [16, ['orage', 'chaleur']],
    [17, ['orage']],
    [18, ['orage']],
    [19, ['serpent']],
    [21, ['serpent']],
    [22, []],
  ])('à %i h → %o', (hour, expected) => {
    expect(ids(hour)).toEqual(expected);
  });

  it('suit les seuils de la prévision', () => {
    for (let hour = 0; hour < 24; hour++) {
      const forecast = forecastAt(hour);
      expect(ids(hour).includes('orage')).toBe(forecast.stormRisk >= STORM_RISK_THRESHOLD);
      expect(ids(hour).includes('chaleur')).toBe(forecast.airTemp >= HEAT_AIR_TEMP_THRESHOLD);
    }
  });

  it('classe toutes les alertes de la mission', () => {
    expect([...ALERT_PRIORITY].sort()).toEqual([...ALERT_IDS].sort());
  });
});

describe('topAlert', () => {
  it('montre l’alerte la plus urgente avec sa seule action', () => {
    expect(topAlert(initialState(), namibAt(16))).toEqual(MISSION.alerts.find((alert) => alert.id === 'orage'));
  });

  it('renvoie null quand rien ne menace', () => {
    expect(topAlert(initialState(), namibAt(6))).toBeNull();
  });
});

describe('acquittement', () => {
  it.each(ALERT_IDS)('acquitter %s la retire de l’écran et compte comme signe de vie', (id) => {
    const hour = { orage: 17, serpent: 20, chaleur: 13 }[id] ?? 0;
    const now = namibAt(hour);
    const result = applyAction(initialState(), acknowledgeRequest(id), now);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(ids(hour)).toContain(id);
    expect(activeAlerts(result.state, now).map((alert) => alert.id)).not.toContain(id);
    expect(result.state.lastSignOfLife).toBe(now);
  });

  it('laisse passer l’alerte suivante une fois la première acquittée', () => {
    const state = initialState();
    state.alertsAcknowledged.orage = true;
    expect(topAlert(state, namibAt(16))?.id).toBe('chaleur');
  });
});
