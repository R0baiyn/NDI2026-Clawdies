/**
 * Toktok, le ténébrion du Namib : le cerveau de la mascotte. Il décide quand
 * intervenir, quoi dire et quelle aide concrète proposer, et quand se taire.
 * Fonction pure : l'heure et l'historique viennent de l'appelant ; l'affichage
 * (dessin, bulle) est ailleurs. Les textes se lisent sans le son et sans l'image.
 */
import type { GateCheck, GateLine } from './gate';
import { MISSION, type PackItemId, type Task } from './mission';
import type { SharedState } from './state';
import type { NextTask } from './tasks';

export const MASCOT_NAME = 'Toktok';

/** `normale` : parle ; `reduite` : réduite à son icône, ne dit que l'essentiel ; `muette` : jamais. */
export const MASCOT_MODES = ['normale', 'reduite', 'muette'] as const;
export type MascotMode = (typeof MASCOT_MODES)[number];

/** Du plus discret au plus insistant. `clippy` est le mode volontairement envahissant. */
export const MASCOT_LEVELS = ['discrete', 'moderee', 'bavarde', 'clippy'] as const;
export type MascotLevel = (typeof MASCOT_LEVELS)[number];

export interface MascotSettings {
  readonly mode: MascotMode;
  readonly level: MascotLevel;
}

export const DEFAULT_SETTINGS: MascotSettings = { mode: 'normale', level: 'moderee' };

const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;

interface LevelRules {
  /** Délai minimal entre deux interventions. */
  readonly minGapMs: number;
  /** Inactivité à partir de laquelle Toktok la remarque. */
  readonly idleAfterMs: number;
}

export const LEVEL_RULES: Readonly<Record<MascotLevel, LevelRules>> = {
  discrete: { minGapMs: 10 * MINUTE_MS, idleAfterMs: 20 * MINUTE_MS },
  moderee: { minGapMs: 3 * MINUTE_MS, idleAfterMs: 10 * MINUTE_MS },
  bavarde: { minGapMs: MINUTE_MS, idleAfterMs: 5 * MINUTE_MS },
  clippy: { minGapMs: 20 * SECOND_MS, idleAfterMs: MINUTE_MS },
};

/** Ce que Toktok observe. L'appelant choisit : une alerte active passe toujours devant les autres. */
export type Situation =
  /** L'explorateur arrive sur la porte de sortie. */
  | { readonly kind: 'porte'; readonly check: GateCheck }
  /** L'explorateur tente de partir alors qu'une ligne est rouge. */
  | { readonly kind: 'depart-bloque'; readonly check: GateCheck }
  /** Une tâche vient d'être cochée ; `next` est la suivante (`nextTask`). */
  | { readonly kind: 'tache-reussie'; readonly task: Task; readonly next: NextTask | null }
  /** Aucune action depuis `idleMs` millisecondes. */
  | { readonly kind: 'inactivite'; readonly idleMs: number; readonly vigilance: SharedState['vigilance'] }
  /** Une alerte de CH2019 est active : Toktok se tait. */
  | { readonly kind: 'alerte'; readonly alertId: string };

export type SituationKind = Situation['kind'];

/** Aide concrète jointe à un texte. */
export type Help =
  /** Raccourci vers une tâche. */
  | { readonly kind: 'tache'; readonly taskId: string; readonly label: string }
  /** Explication ciblée. */
  | { readonly kind: 'explication'; readonly text: string }
  /** Proposition d'un jeu de vigilance. */
  | { readonly kind: 'vigilance'; readonly game: 'reflexes' | 'cartes'; readonly label: string };

export interface Intervention {
  readonly situation: SituationKind;
  /** Une ou deux phrases courtes. */
  readonly text: string;
  readonly help: Help | null;
  /** Heure de l'intervention : à garder dans l'historique. */
  readonly at: number;
}

export interface MascotHistory {
  /** Heure de la dernière intervention montrée, `null` s'il n'y en a pas eu. */
  readonly lastAt: number | null;
}

export const INITIAL_HISTORY: MascotHistory = { lastAt: null };

/** Tâche qui remet en état un équipement rouge ; les autres n'en ont pas. */
const PACK_FIX_TASK: Readonly<Partial<Record<PackItemId, string>>> = {
  eau: 'citerne',
  batterie: 'panneaux',
};

const EXPLANATIONS: Readonly<Record<PackItemId, string>> = {
  eau: "Sans eau en réserve, la soif arrive avant le retour. Passe par la citerne.",
  radio: 'La radio te relie au QG. Sans elle, personne ne sait où tu es.',
  batterie: 'Une batterie vide éteint la radio et le GPS au pire moment.',
  trousse: 'Loin du camp, une coupure sans trousse devient un vrai problème.',
  foulard: 'Le foulard protège la nuque et le visage du coup de chaleur.',
  position: 'Sans la position du camp, retrouver le chemin du retour est hasardeux.',
};

const VIGILANCE_LABELS = { reflexes: 'Jeu des réflexes', cartes: 'Jeu des cartes' } as const;

interface Content {
  readonly text: string;
  readonly help: Help | null;
}

function helpForLine(line: GateLine): Help {
  const taskId = PACK_FIX_TASK[line.id];
  const task = MISSION.tasks.find((candidate) => candidate.id === taskId);
  return task
    ? { kind: 'tache', taskId: task.id, label: task.title }
    : { kind: 'explication', text: EXPLANATIONS[line.id] };
}

/** Première ligne rouge : l'eau d'abord, comme la porte. `null` si tout est vert. */
function firstRedLine(check: GateCheck): GateLine | null {
  return check.lines.find((line) => !line.ok) ?? null;
}

function redLineContent(check: GateCheck, lead: (redCount: number) => string): Content | null {
  const line = firstRedLine(check);
  if (line === null) return null;
  const redCount = check.lines.filter((candidate) => !candidate.ok).length;
  return { text: `${lead(redCount)} ${line.reason ?? line.label}`, help: helpForLine(line) };
}

const redCountLabel = (count: number): string => `${count} ${count > 1 ? 'lignes rouges' : 'ligne rouge'}.`;

function gateContent(check: GateCheck): Content | null {
  if (check.blocked) return redLineContent(check, redCountLabel);
  return { text: 'Tout est vert. Le désert t’attend, bon vent.', help: null };
}

function taskDoneContent(task: Task, next: NextTask | null): Content {
  if (next === null) return { text: `${task.title} : fait. Plus rien à cocher aujourd’hui.`, help: null };
  const lead = next.reason === 'gauge' ? 'Une jauge du camp baisse :' : 'Ensuite :';
  return {
    text: `${task.title} : fait. ${lead} ${next.task.title}.`,
    help: { kind: 'tache', taskId: next.task.id, label: next.task.title },
  };
}

/** Le jeu pas encore joué, sinon le moins bien réussi. */
function weakestGame(vigilance: SharedState['vigilance']): 'reflexes' | 'cartes' {
  const { reflexes, cards } = vigilance;
  if (reflexes === null) return 'reflexes';
  if (cards === null) return 'cartes';
  return cards < reflexes ? 'cartes' : 'reflexes';
}

function idleContent(idleMs: number, vigilance: SharedState['vigilance'], rules: LevelRules): Content | null {
  if (idleMs < rules.idleAfterMs) return null;
  const game = weakestGame(vigilance);
  return {
    text: `${Math.floor(idleMs / MINUTE_MS)} min sans signe de toi. Un petit test de vigilance ?`,
    help: { kind: 'vigilance', game, label: VIGILANCE_LABELS[game] },
  };
}

function contentFor(situation: Situation, rules: LevelRules): Content | null {
  switch (situation.kind) {
    case 'porte':
      return gateContent(situation.check);
    case 'depart-bloque':
      return redLineContent(situation.check, () => 'Pas encore.');
    case 'tache-reussie':
      return taskDoneContent(situation.task, situation.next);
    case 'inactivite':
      return idleContent(situation.idleMs, situation.vigilance, rules);
    case 'alerte':
      return null;
  }
}

/** Le mode Clippy tambourine avant chaque phrase. */
const CLIPPY_LEAD = 'Toc toc toc !';

/**
 * Ce que Toktok dit dans cette situation, ou `null` s'il se tait : muette ; alerte
 * active (elle passe toujours devant) ; réduite (seul un départ bloqué passe) ;
 * délai minimal du niveau pas écoulé depuis `history.lastAt` (un départ bloqué y
 * échappe : l'explorateur vient de le demander) ; ou rien d'utile à dire.
 */
export function react(
  situation: Situation,
  settings: MascotSettings,
  history: MascotHistory,
  now: number,
): Intervention | null {
  if (situation.kind === 'alerte' || settings.mode === 'muette') return null;
  const urgent = situation.kind === 'depart-bloque';
  if (settings.mode === 'reduite' && !urgent) return null;
  const rules = LEVEL_RULES[settings.level];
  if (!urgent && history.lastAt !== null && now - history.lastAt < rules.minGapMs) return null;
  const content = contentFor(situation, rules);
  if (content === null) return null;
  const text = settings.level === 'clippy' ? `${CLIPPY_LEAD} ${content.text}` : content.text;
  return { situation: situation.kind, text, help: content.help, at: now };
}
