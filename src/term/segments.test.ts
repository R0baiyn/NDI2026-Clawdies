import { describe, expect, it } from 'vitest';
import { initialState, type SharedState } from '../domain/state';
import { ANIMATION_MAX_MS, BASE_ADDRESS, CLEAR, renderScreen, type Segment, type TermScreen } from './segments';

const NOW = Date.UTC(2026, 11, 3, 23, 0);
const MINUTE = 60_000;
const context = { now: NOW, base: 'https://exemple.test/~moi/NuitInfo/' };

function stateWith(change: (state: SharedState) => void): SharedState {
  const state = initialState();
  change(state);
  return state;
}

const render = (segment: Segment, state: unknown = initialState()) =>
  renderScreen({ path: '/essai', title: 'Essai', segments: [segment] }, state, context);

const LAST_SIGN = {
  age: 'lastSignOfLife',
  steps: [
    { atLeast: 0, then: 'récent' },
    { atLeast: 30 * MINUTE, then: 'inquiétant' },
  ],
  otherwise: 'jamais',
} as const;

const NEXT_TASK = {
  first: 'tasksDone',
  equals: false,
  cases: { citerne: 'citerne', panneaux: 'panneaux', sol: 'sol' },
  otherwise: 'tout est fait',
} as const;

describe('renderScreen — choix des segments', () => {
  it.each<[string, Segment, unknown, string]>([
    ['texte fixe', { text: 'Namib 121\n' }, initialState(), 'Namib 121\n'],
    [
      'variante selon un booléen',
      { match: 'outing.active', cases: { true: 'dehors', false: 'au camp' }, otherwise: '?' },
      stateWith((s) => (s.outing.active = true)),
      'dehors',
    ],
    [
      'variante selon un texte',
      { match: 'outing.mode', cases: { pied: 'à pied', qrx16: 'avec QrX16' }, otherwise: 'aucun' },
      stateWith((s) => (s.outing.mode = 'qrx16')),
      'avec QrX16',
    ],
    ['variante absente → otherwise', { match: 'outing.mode', cases: { pied: 'à pied' }, otherwise: 'aucun' }, initialState(), 'aucun'],
    ['variante selon null', { match: 'sos.at', cases: { null: 'pas de SOS' }, otherwise: 'SOS' }, initialState(), 'pas de SOS'],
    ['clé inconnue lue comme null', { match: 'nulle.part', cases: { null: 'rien' }, otherwise: '?' }, initialState(), 'rien'],
    ['clé sous une valeur simple', { match: 'hqMessage.x', cases: { null: 'rien' }, otherwise: '?' }, initialState(), 'rien'],
  ])('%s', (_, segment, state, expected) => {
    expect(render(segment, state)).toBe(expected);
  });

  it.each([
    [null, 'non noté'],
    [10, 'faible'],
    [50, 'moyen'],
    [100, 'excellent'],
  ])('palier numérique : score %s → %s', (score, expected) => {
    const segment: Segment = {
      range: 'vigilance.reflexes',
      steps: [
        { atLeast: 0, then: 'faible' },
        { atLeast: 40, then: 'moyen' },
        { atLeast: 80, then: 'excellent' },
      ],
      otherwise: 'non noté',
    };
    expect(render(segment, stateWith((s) => (s.vigilance.reflexes = score)))).toBe(expected);
  });

  it.each([
    [null, 'jamais'],
    [NOW - 5 * MINUTE, 'récent'],
    [NOW - 45 * MINUTE, 'inquiétant'],
    [NOW + MINUTE, 'jamais'],
  ])('âge du dernier signe de vie %s → %s', (at, expected) => {
    expect(render(LAST_SIGN, stateWith((s) => (s.lastSignOfLife = at)))).toBe(expected);
  });

  it('prochaine tâche : la première non faite, dans l’ordre des cas', () => {
    const state = stateWith((s) => {
      s.tasksDone.citerne = true;
    });
    expect(render(NEXT_TASK, state)).toBe('panneaux');
  });

  it('prochaine tâche : otherwise quand tout est fait', () => {
    const state = stateWith((s) => {
      for (const id of Object.keys(s.tasksDone)) s.tasksDone[id] = true;
    });
    expect(render(NEXT_TASK, state)).toBe('tout est fait');
  });

  it('une variante peut contenir d’autres segments', () => {
    const segment: Segment = {
      match: 'sos.active',
      cases: { true: [{ text: 'SOS : ' }, LAST_SIGN] },
      otherwise: 'calme',
    };
    const state = stateWith((s) => {
      s.sos.active = true;
      s.lastSignOfLife = NOW;
    });
    expect(render(segment, state)).toBe('SOS : récent');
  });
});

describe('renderScreen — valeurs insérées', () => {
  it.each<[string, Segment, SharedState, string]>([
    ['texte borné', { insert: 'hqMessage', width: 5 }, stateWith((s) => (s.hqMessage = 'Bonjour')), 'Bonjo'],
    ['texte complété', { insert: 'hqMessage', width: 5, pad: true }, stateWith((s) => (s.hqMessage = 'Ok')), 'Ok   '],
    ['nombre', { insert: 'taskValues.citerne', width: 6 }, stateWith((s) => (s.taskValues.citerne = 1200)), '1200'],
    ['null vide', { insert: 'taskValues.citerne', width: 6, pad: true }, initialState(), '      '],
    ['booléen', { insert: 'sos.active', width: 6 }, initialState(), 'false'],
    ['accents gardés', { insert: 'hqMessage', width: 20 }, stateWith((s) => (s.hqMessage = 'Été à 47 °C')), 'Été à 47 °C'],
    [
      'contrôles, emoji et écritures larges remplacés',
      { insert: 'hqMessage', width: 20 },
      stateWith((s) => (s.hqMessage = 'a\u001b[31m😀砂\nb')),
      'a?[31m???b',
    ],
  ])('%s', (_, segment, state, expected) => {
    expect(render(segment, state)).toBe(expected);
  });

  it('insère l’adresse de base', () => {
    expect(render({ insert: BASE_ADDRESS, width: 70 })).toBe(context.base);
  });
});

describe('renderScreen — animation', () => {
  const screen = (delayMs: number, frames: string[]): TermScreen => ({
    path: '/anim',
    title: 'Anim',
    segments: [{ text: 'fin\n' }],
    animation: { delayMs, frames },
  });

  it('joue chaque image après un effacement, puis l’écran', () => {
    expect(renderScreen(screen(200, ['1', '2']), initialState(), context)).toBe(`${CLEAR}1${CLEAR}2${CLEAR}fin\n`);
  });

  it('n’envoie que les images qui tiennent en 8 secondes', () => {
    const frames = Array.from({ length: 100 }, (_, index) => String(index));
    const output = renderScreen(screen(1000, frames), initialState(), context);
    expect(output.split(CLEAR)).toHaveLength(ANIMATION_MAX_MS / 1000 + 2);
  });

  it('sans image, rend seulement l’écran', () => {
    expect(renderScreen(screen(0, []), initialState(), context)).toBe('fin\n');
  });
});
