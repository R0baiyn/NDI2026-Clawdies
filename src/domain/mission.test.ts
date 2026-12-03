import { describe, expect, it } from 'vitest';
import { ALERT_IDS, forecastAt, MISSION, TASK_IDS, VALUE_TASK_IDS } from './mission';

const ASCII_ID = /^[a-z0-9]+$/;

describe('MISSION', () => {
  it('se situe au jour 47 sur 121', () => {
    expect([MISSION.day, MISSION.totalDays]).toEqual([47, 121]);
  });

  it('prévoit les 24 heures de la journée, dans l’ordre', () => {
    expect(MISSION.forecast.map((entry) => entry.hour)).toEqual(Array.from({ length: 24 }, (_, hour) => hour));
  });

  it('a de 6 à 8 tâches aux identifiants ASCII uniques', () => {
    expect(TASK_IDS.length).toBeGreaterThanOrEqual(6);
    expect(TASK_IDS.length).toBeLessThanOrEqual(8);
    expect(new Set(TASK_IDS).size).toBe(TASK_IDS.length);
    expect(TASK_IDS.every((id) => ASCII_ID.test(id))).toBe(true);
  });

  it('donne une unité à chaque tâche dont la preuve est une valeur', () => {
    const valueTasks = MISSION.tasks.filter((task) => task.proof === 'value');

    expect(valueTasks.map((task) => task.id)).toEqual(VALUE_TASK_IDS);
    expect(valueTasks.every((task) => task.unit)).toBe(true);
  });

  it('a des alertes aux identifiants ASCII uniques', () => {
    expect(new Set(ALERT_IDS).size).toBe(ALERT_IDS.length);
    expect(ALERT_IDS.every((id) => ASCII_ID.test(id))).toBe(true);
  });

  it('couvre les six éléments du paquetage', () => {
    expect(MISSION.pack.map((item) => item.id)).toEqual(['eau', 'radio', 'batterie', 'trousse', 'foulard', 'position']);
  });

  it('suit une trace GPS d’une vingtaine de points qui part du camp et y revient', () => {
    const trace = MISSION.gpsTrace;

    expect(trace).toHaveLength(20);
    expect(trace[0]).toEqual(MISSION.camp.position);
    expect(trace.at(-1)?.lat).toBeCloseTo(MISSION.camp.position.lat, 5);
    expect(trace.at(-1)?.lon).toBeCloseTo(MISSION.camp.position.lon, 5);
  });
});

describe('forecastAt', () => {
  it('culmine à 14 h avec les chiffres du sujet : sol à 70 °C, air à 47 °C', () => {
    expect(forecastAt(14)).toMatchObject({ groundTemp: 70, airTemp: 47 });
  });

  it.each(Array.from({ length: 24 }, (_, hour) => hour))('reste plausible pour le Namib à %i h', (hour) => {
    const entry = forecastAt(hour);

    expect(entry.groundTemp).toBeGreaterThanOrEqual(entry.airTemp);
    expect(entry.airTemp).toBeGreaterThanOrEqual(12);
    expect(entry.humidity).toBeGreaterThanOrEqual(0);
    expect(entry.humidity).toBeLessThanOrEqual(100);
    expect(entry.stormRisk).toBeGreaterThanOrEqual(0);
    expect(entry.stormRisk).toBeLessThanOrEqual(100);
  });

  it('place le risque d’orage maximal en fin d’après-midi', () => {
    const peak = MISSION.forecast.reduce((best, entry) => (entry.stormRisk > best.stormRisk ? entry : best));

    expect(peak.hour).toBe(17);
  });
});
