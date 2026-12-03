import { describe, expect, it } from 'vitest';
import { initialState, type SharedState } from '../../domain/state';
import { hqReport } from '../../domain/vigilance';
import { unstyled } from '../layout';
import { renderScreen } from '../segments';
import { screen, STATUS_REFERENCE_NOW } from './statut';

const MINUTE = 60_000;
const NOW = STATUS_REFERENCE_NOW;

const render = (state: SharedState, now = NOW) =>
  unstyled(renderScreen(screen, state, { now, base: 'https://h/' }));

function stateOf(silentMinutes: number | null, reflexes: number | null, cards: number | null): SharedState {
  const state = initialState();
  state.lastSignOfLife = silentMinutes === null ? null : NOW - silentMinutes * MINUTE;
  state.vigilance = { reflexes, cards };
  return state;
}

const AGES = [null, -5, 0, 29, 30, 119, 120, 600];
const SCORES = [null, 0, 49, 50, 100];
const grid = AGES.flatMap((age) => SCORES.flatMap((reflexes) => SCORES.map((cards) => [age, reflexes, cards] as const)));

describe('écran statut', () => {
  it('est servi sur /statut', () => {
    expect(screen.path).toBe('/statut');
  });

  it.each(grid)('donne le statut de hqReport (silence %s min, réflexes %s, cartes %s)', (age, reflexes, cards) => {
    const state = stateOf(age, reflexes, cards);
    expect(render(state)).toContain(`STAR COMMAND   ${hqReport(state, NOW).status} `);
  });

  it.each([
    [null, 'aucun reçu'],
    [0, "à l'instant"],
    [3, "il y a plus d'une minute"],
    [45, 'il y a plus de 30 min'],
    [90, "il y a plus d'une heure"],
    [300, 'il y a plus de 2 h'],
  ])('date le dernier signe de vie (%s min)', (age, text) => {
    expect(render(stateOf(age, null, null))).toContain(`Dernier signe de vie : ${text}`);
  });

  it.each([
    [null, 'Réflexes : pas encore joué'],
    [12, 'Réflexes : 12/100 (sous 50 : RALENTI)'],
    [87, 'Réflexes : 87/100\n'],
  ])('montre le score de réflexes %s', (score, text) => {
    expect(render(stateOf(0, score, null))).toContain(text);
  });

  it('montre le message du QG, nettoyé, ou « aucun »', () => {
    expect(render(initialState())).toContain('Message du QG : (aucun)');
    const state = initialState();
    state.hqMessage = 'Bien reçu ☀';
    expect(render(state)).toContain('Message du QG : Bien reçu ?');
  });

  it('signale un SOS actif et dit comment l’annuler', () => {
    const state = initialState();
    state.sos = { active: true, at: NOW };
    expect(render(state)).toContain('SOS ACTIF\nAnnuler : curl -X POST ${B}sos/annuler/');
    expect(render(initialState())).not.toContain('SOS ACTIF');
  });

  it('donne la commande pour envoyer un message', () => {
    expect(render(initialState())).toContain('curl -d "texte=Tenez bon, on vous suit" ${B}qg/message/');
  });

  it('explique que le retard des tâches se lit contre l’heure locale, hors de ce statut', () => {
    const text = render(initialState());
    expect(text).toContain('(hors tâches en retard, voir plus bas)');
    expect(text).toContain("ne connaît pas l'heure du Namib (UTC+2)");
    expect(text).toContain('citerne 8 h');
  });
});
