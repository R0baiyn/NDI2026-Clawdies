import { describe, expect, it } from 'vitest';
import { GATE_ITEMS, checkGate, type GateCheck, type GateLine } from './gate';
import {
  DEFAULT_SETTINGS,
  INITIAL_HISTORY,
  LEVEL_RULES,
  MASCOT_LEVELS,
  MASCOT_MODES,
  react,
  type MascotLevel,
  type MascotSettings,
  type Situation,
} from './mascot';
import { MISSION, type PackItemId } from './mission';
import type { NextTask } from './tasks';

const NOW = 1_800_000_000_000;
const MINUTE_MS = 60_000;

/** Porte de sortie dont seules les lignes `red` sont rouges. */
function gate(red: readonly PackItemId[]): GateCheck {
  const lines: GateLine[] = GATE_ITEMS.map((id) => {
    const isRed = red.includes(id);
    return { id, label: id, ok: !isRed, reason: isRed ? `${id} manque.` : null };
  });
  return { lines, blocked: red.length > 0 };
}

const task = (id: string) => {
  const found = MISSION.tasks.find((candidate) => candidate.id === id);
  if (!found) throw new Error(`tâche inconnue : ${id}`);
  return found;
};

const nextOrder: NextTask = { task: task('toile'), reason: 'order' };
const nextGauge: NextTask = { task: task('citerne'), reason: 'gauge' };
const noScores = { reflexes: null, cards: null };

const SITUATIONS: readonly (readonly [string, Situation])[] = [
  ['porte', { kind: 'porte', check: gate([]) }],
  ['porte avec une ligne rouge', { kind: 'porte', check: gate(['foulard']) }],
  ['départ bloqué', { kind: 'depart-bloque', check: gate(['eau']) }],
  ['tâche réussie', { kind: 'tache-reussie', task: task('panneaux'), next: nextOrder }],
  ['inactivité', { kind: 'inactivite', idleMs: 60 * MINUTE_MS, vigilance: noScores }],
];

const settings = (level: MascotLevel, mode: MascotSettings['mode'] = 'normale'): MascotSettings => ({ mode, level });

describe('react : chaque situation à chaque niveau', () => {
  const cases = MASCOT_LEVELS.flatMap((level) => SITUATIONS.map(([name, situation]) => [level, name, situation] as const));

  it.each(cases)('%s · %s : un texte court, daté', (level, _name, situation) => {
    const result = react(situation, settings(level), INITIAL_HISTORY, NOW);
    expect(result).not.toBeNull();
    expect(result?.situation).toBe(situation.kind);
    expect(result?.at).toBe(NOW);
    expect(result?.text.length).toBeGreaterThan(0);
    expect(result?.text.length).toBeLessThanOrEqual(140);
  });

  it.each(MASCOT_LEVELS)('%s : une alerte active ne donne jamais d’intervention', (level) => {
    expect(react({ kind: 'alerte', alertId: 'serpent' }, settings(level), INITIAL_HISTORY, NOW)).toBeNull();
  });

  it.each(MASCOT_LEVELS)('%s : tambourine seulement en mode Clippy', (level) => {
    const situation: Situation = { kind: 'tache-reussie', task: task('panneaux'), next: null };
    const text = react(situation, settings(level), INITIAL_HISTORY, NOW)?.text ?? '';
    expect(text.startsWith('Toc toc toc')).toBe(level === 'clippy');
  });
});

describe('react : muette et réduite', () => {
  const cases = MASCOT_LEVELS.flatMap((level) => SITUATIONS.map(([name, situation]) => [level, name, situation] as const));

  it.each(cases)('muette · %s · %s : jamais d’intervention', (level, _name, situation) => {
    expect(react(situation, settings(level, 'muette'), INITIAL_HISTORY, NOW)).toBeNull();
  });

  it.each(SITUATIONS.filter(([, situation]) => situation.kind !== 'depart-bloque'))(
    'réduite · %s : se tait',
    (_name, situation) => {
      expect(react(situation, settings('bavarde', 'reduite'), INITIAL_HISTORY, NOW)).toBeNull();
    },
  );

  it('réduite : un départ bloqué passe quand même', () => {
    const result = react({ kind: 'depart-bloque', check: gate(['eau']) }, settings('discrete', 'reduite'), INITIAL_HISTORY, NOW);
    expect(result?.help).toEqual({ kind: 'tache', taskId: 'citerne', label: 'Niveau de la citerne' });
  });

  it('les modes et réglages par défaut sont cohérents', () => {
    expect(MASCOT_MODES).toContain(DEFAULT_SETTINGS.mode);
    expect(MASCOT_LEVELS).toContain(DEFAULT_SETTINGS.level);
  });
});

describe('react : délai minimal entre deux interventions', () => {
  const taskDone: Situation = { kind: 'tache-reussie', task: task('panneaux'), next: null };

  it.each(MASCOT_LEVELS)('%s : silence juste avant le délai, parole au délai', (level) => {
    const { minGapMs } = LEVEL_RULES[level];
    expect(react(taskDone, settings(level), { lastAt: NOW - minGapMs + 1 }, NOW)).toBeNull();
    expect(react(taskDone, settings(level), { lastAt: NOW - minGapMs }, NOW)?.at).toBe(NOW);
  });

  it('les délais croissent de Clippy à discrète', () => {
    const gaps = [...MASCOT_LEVELS].reverse().map((level) => LEVEL_RULES[level].minGapMs);
    expect(gaps).toEqual([...gaps].sort((a, b) => a - b));
    expect(new Set(gaps).size).toBe(MASCOT_LEVELS.length);
  });

  it('un départ bloqué échappe au délai', () => {
    const blocked: Situation = { kind: 'depart-bloque', check: gate(['eau']) };
    expect(react(blocked, settings('discrete'), { lastAt: NOW - 1000 }, NOW)).not.toBeNull();
  });

  it('une heure dans le passé (horloge reculée) reste silencieuse', () => {
    expect(react(taskDone, settings('moderee'), { lastAt: NOW + 1000 }, NOW)).toBeNull();
  });
});

describe('react : porte de sortie et départ bloqué', () => {
  it('départ bloqué par l’eau : l’aide pointe vers la tâche de la citerne', () => {
    const result = react({ kind: 'depart-bloque', check: gate(['eau']) }, DEFAULT_SETTINGS, INITIAL_HISTORY, NOW);
    expect(result?.help).toEqual({ kind: 'tache', taskId: 'citerne', label: 'Niveau de la citerne' });
    expect(result?.text).toContain('eau manque.');
  });

  it('départ bloqué par la batterie : l’aide pointe vers les panneaux', () => {
    const result = react({ kind: 'depart-bloque', check: gate(['batterie']) }, DEFAULT_SETTINGS, INITIAL_HISTORY, NOW);
    expect(result?.help).toEqual({ kind: 'tache', taskId: 'panneaux', label: 'Panneaux solaires' });
  });

  it.each(['radio', 'trousse', 'foulard', 'position'] as const)('%s rouge : une explication ciblée', (id) => {
    const result = react({ kind: 'depart-bloque', check: gate([id]) }, DEFAULT_SETTINGS, INITIAL_HISTORY, NOW);
    expect(result?.help?.kind).toBe('explication');
  });

  it('plusieurs lignes rouges : la première (l’eau) guide l’aide', () => {
    const result = react({ kind: 'depart-bloque', check: gate(['foulard', 'eau']) }, DEFAULT_SETTINGS, INITIAL_HISTORY, NOW);
    expect(result?.help).toMatchObject({ kind: 'tache', taskId: 'citerne' });
  });

  it('avec la vraie porte : 4 jours à pied bloque sur l’eau et renvoie à la citerne', () => {
    const check = checkGate(MISSION, { duration: '4j', mode: 'pied' });
    const result = react({ kind: 'depart-bloque', check }, DEFAULT_SETTINGS, INITIAL_HISTORY, NOW);
    expect(result?.help).toMatchObject({ kind: 'tache', taskId: 'citerne' });
  });

  it('départ « bloqué » sans ligne rouge : rien à dire', () => {
    expect(react({ kind: 'depart-bloque', check: gate([]) }, DEFAULT_SETTINGS, INITIAL_HISTORY, NOW)).toBeNull();
  });

  it('ligne rouge sans raison écrite : retombe sur le nom de la ligne', () => {
    const check: GateCheck = { lines: [{ id: 'eau', label: 'Eau', ok: false, reason: null }], blocked: true };
    expect(react({ kind: 'depart-bloque', check }, DEFAULT_SETTINGS, INITIAL_HISTORY, NOW)?.text).toContain('Eau');
  });

  it('porte toute verte : un mot, pas d’aide', () => {
    const result = react({ kind: 'porte', check: gate([]) }, DEFAULT_SETTINGS, INITIAL_HISTORY, NOW);
    expect(result?.help).toBeNull();
    expect(result?.text).toContain('Tout est vert');
  });

  it.each([
    [['foulard'], '1 ligne rouge.'],
    [['foulard', 'radio'], '2 lignes rouges.'],
  ] as const)('porte avec %j rouge : compte les lignes', (red, expected) => {
    const result = react({ kind: 'porte', check: gate(red) }, DEFAULT_SETTINGS, INITIAL_HISTORY, NOW);
    expect(result?.text).toContain(expected);
    expect(result?.help).not.toBeNull();
  });
});

describe('react : tâche réussie', () => {
  const done = task('panneaux');

  it('propose la suivante, dans l’ordre de la journée', () => {
    const result = react({ kind: 'tache-reussie', task: done, next: nextOrder }, DEFAULT_SETTINGS, INITIAL_HISTORY, NOW);
    expect(result?.text).toContain('Ensuite : Toile');
    expect(result?.help).toEqual({ kind: 'tache', taskId: 'toile', label: nextOrder.task.title });
  });

  it('une jauge basse passe devant et le dit', () => {
    const result = react({ kind: 'tache-reussie', task: done, next: nextGauge }, DEFAULT_SETTINGS, INITIAL_HISTORY, NOW);
    expect(result?.text).toContain('jauge du camp');
    expect(result?.help).toMatchObject({ taskId: 'citerne' });
  });

  it('plus rien à faire : pas d’aide', () => {
    const result = react({ kind: 'tache-reussie', task: done, next: null }, DEFAULT_SETTINGS, INITIAL_HISTORY, NOW);
    expect(result?.help).toBeNull();
    expect(result?.text).toContain('Plus rien');
  });
});

describe('react : inactivité', () => {
  it.each(MASCOT_LEVELS)('%s : se tait juste avant le seuil, parle au seuil', (level) => {
    const { idleAfterMs } = LEVEL_RULES[level];
    const idle = (idleMs: number): Situation => ({ kind: 'inactivite', idleMs, vigilance: noScores });
    expect(react(idle(idleAfterMs - 1), settings(level), INITIAL_HISTORY, NOW)).toBeNull();
    expect(react(idle(idleAfterMs), settings(level), INITIAL_HISTORY, NOW)).not.toBeNull();
  });

  it.each([
    [{ reflexes: null, cards: null }, 'reflexes'],
    [{ reflexes: 80, cards: null }, 'cartes'],
    [{ reflexes: 80, cards: 40 }, 'cartes'],
    [{ reflexes: 30, cards: 40 }, 'reflexes'],
  ] as const)('scores %j : propose le jeu « %s »', (vigilance, game) => {
    const situation: Situation = { kind: 'inactivite', idleMs: 30 * MINUTE_MS, vigilance };
    const result = react(situation, DEFAULT_SETTINGS, INITIAL_HISTORY, NOW);
    expect(result?.help).toMatchObject({ kind: 'vigilance', game });
    expect(result?.text).toContain('30 min');
  });
});
