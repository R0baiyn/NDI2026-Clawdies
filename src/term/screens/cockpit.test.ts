/**
 * Règles communes aux écrans du cockpit, pour une palette d'états qui
 * touche chaque variante : 80 colonnes, aucune balise, navigation en pied.
 */
import { describe, expect, it } from 'vitest';
import { initialState, type SharedState } from '../../domain/state';
import { TERM_WIDTH, unstyled, visibleWidth } from '../layout';
import { COCKPIT_PATHS } from '../nav';
import { OUTING_PLANS } from '../plan';
import { renderScreen } from '../segments';
import { screen as porte } from './porte';
import { screen as statut } from './statut';
import { screen as taches } from './taches';
import { screen as verdict } from './verdict';

const NOW = Date.UTC(2026, 11, 3, 12);
const MINUTE = 60_000;

function stateWith(change: (state: SharedState) => void): SharedState {
  const state = initialState();
  change(state);
  return state;
}

/** États du cockpit : vierge, chaque plan de sortie, tâches et relevés, âges et scores. */
const COCKPIT_STATES: readonly [string, SharedState][] = [
  ['initial', initialState()],
  ...OUTING_PLANS.map(({ duration, mode }): [string, SharedState] => [
    `sortie ${duration} ${mode}`,
    stateWith((state) => {
      state.outing = { active: true, duration, mode, startedAt: NOW };
    }),
  ]),
  [
    'tout fait, relevés maximaux, SOS, message long',
    stateWith((state) => {
      for (const id of Object.keys(state.tasksDone)) state.tasksDone[id] = true;
      for (const id of Object.keys(state.taskValues)) state.taskValues[id] = 9999;
      state.sos = { active: true, at: NOW };
      state.hqMessage = 'é'.repeat(60);
      state.vigilance = { reflexes: 100, cards: 0 };
      state.lastSignOfLife = NOW;
    }),
  ],
  [
    'citerne basse, ralenti',
    stateWith((state) => {
      state.tasksDone.citerne = true;
      state.taskValues.citerne = 0;
      state.lastSignOfLife = NOW - 40 * MINUTE;
      state.vigilance.reflexes = 10;
    }),
  ],
  ['silence', stateWith((state) => (state.lastSignOfLife = NOW - 3 * 60 * MINUTE))],
];

const SCREENS = [verdict, porte, taches, statut];
const LONG_BASE = `https://${'x'.repeat(200)}/`;

const cases = SCREENS.flatMap((screen) => COCKPIT_STATES.map(([name, state]) => [screen.path, name, screen, state] as const));

describe('écrans du cockpit', () => {
  it('sont les écrans que la navigation annonce', () => {
    expect(SCREENS.map((screen) => screen.path)).toEqual([...COCKPIT_PATHS]);
  });

  it.each(cases)('%s (%s) tient en 80 colonnes, sans balise, et finit par la navigation', (_, __, screen, state) => {
    const text = renderScreen(screen, state, { now: NOW, base: LONG_BASE });
    for (const line of text.split('\n')) expect(visibleWidth(line)).toBeLessThanOrEqual(TERM_WIDTH);
    expect(text).not.toMatch(/[<>]/);
    expect(unstyled(text).trimEnd().split('\n').at(-2)).toMatch(/^Écrans : verdict\/ porte\/ taches\/ statut\//);
  });

  it.each(cases)('%s (%s) définit B avant toute commande, et chaque commande se copie telle quelle', (_, __, screen, state) => {
    const text = unstyled(renderScreen(screen, state, { now: NOW, base: 'https://iut.test/~moi/NuitInfo/' }));
    expect(text.indexOf('\nB=https://iut.test/~moi/NuitInfo/\n')).toBeLessThan(text.indexOf('${B}'));
    for (const command of text.match(/curl [^\n]*?(?= {3}|\n)/g) ?? []) {
      const words = command.replaceAll(/"[^"]*"/g, '"…"').split(' ');
      expect(words.filter((word) => word.startsWith('$')), command).toHaveLength(1);
      expect(words.at(-1)?.startsWith('$'), command).toBe(true);
      expect(command, command).not.toMatch(/\b(ID|N|CHEMIN)\b/);
    }
  });
});
