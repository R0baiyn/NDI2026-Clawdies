/**
 * ASCII et palette du terminal, dessinés pour ce projet : les dunes du Namib,
 * le soleil et le robot mule QrX16. Une scène = une grille de cellules (un
 * caractère latin ou de trait par colonne) coloriée par ton ; l'accueil en
 * montre une fixe, l'écran `veille` une par image d'animation.
 */
import { TERM_WIDTH } from './layout';

const ESC = '\u001b';

/** Palette sobre : sable, ocre, alerte ; `ink` pour le gras. Codes 256 couleurs, sauf `ink`. */
const TONES = { sand: '38;5;180', ocre: '38;5;172', alert: '38;5;196', ink: '1' } as const;

export type Tone = keyof typeof TONES;

/** Entoure `text` du ton `name`, refermé juste après. */
export function tone(text: string, name: Tone): string {
  return `${ESC}[${TONES[name]}m${text}${ESC}[0m`;
}

const SCENE_ROWS = 7;
const GROUND_ROW = SCENE_ROWS - 1;
const ROBOT_TOP = 3;
const SUN_X = 62;

const SUN = [' .-. ', '(   )', " `-' "];

/** Le robot mule : un sac sur le dos, deux roues. */
export const QRX16 = [' .[====]. ', '(| QrX16|=', ' (o)--(o) '];
const ROBOT_WIDTH = QRX16[0].length;

interface Cell {
  readonly char: string;
  readonly tone: Tone | null;
}

const EMPTY: Cell = { char: ' ', tone: null };

type Grid = Cell[][];

/** Hauteur du sommet de la dune à la colonne `x` : 4, 5 ou 6 (rangées depuis le ciel). */
function duneTop(x: number): number {
  const wave = Math.sin(x / 7) + 0.6 * Math.sin(x / 2.7 + 1);
  if (wave > 0.6) return ROBOT_TOP + 1;
  return wave > -0.4 ? ROBOT_TOP + 2 : ROBOT_TOP + 3;
}

/** Dessine `art` à partir de (`left`, `top`), hors cellules vides de l'image et hors de la grille. */
function stamp(grid: Grid, art: readonly string[], left: number, top: number, name: Tone): void {
  art.forEach((line, dy) => {
    [...line].forEach((char, dx) => {
      const row = grid[top + dy];
      if (char !== ' ' && row !== undefined && left + dx >= 0 && left + dx < row.length) row[left + dx] = { char, tone: name };
    });
  });
}

function dunes(grid: Grid): void {
  for (let x = 0; x < TERM_WIDTH; x++) {
    const top = duneTop(x);
    for (let y = top; y <= GROUND_ROW; y++) grid[y][x] = y === top ? { char: '▒', tone: 'ocre' } : { char: '░', tone: 'sand' };
  }
}

/** Cellules voisines de même ton réunies sous un seul code de style. */
function renderRow(row: readonly Cell[]): string {
  let out = '';
  for (let start = 0; start < row.length; ) {
    const { tone: current } = row[start];
    let end = start;
    while (end < row.length && row[end].tone === current) end++;
    const text = row
      .slice(start, end)
      .map((cell) => cell.char)
      .join('');
    out += current === null ? text : tone(text, current);
    start = end;
  }
  return out;
}

export interface SceneOptions {
  /** Rangée du haut du soleil : sous le sol (7), il est couché ; 0, il est levé. */
  readonly sunRow: number;
  /** Colonne de gauche du robot. */
  readonly robotX: number;
}

/** Les dunes, le soleil et QrX16 : `SCENE_ROWS` lignes de 80 colonnes au plus, déjà coloriées. */
export function scene({ sunRow, robotX }: SceneOptions): string[] {
  const grid: Grid = Array.from({ length: SCENE_ROWS }, () => Array.from({ length: TERM_WIDTH }, () => EMPTY));
  stamp(grid, SUN, SUN_X, sunRow, 'ocre');
  dunes(grid);
  stamp(grid, QRX16, robotX, ROBOT_TOP, 'ink');
  return grid.map(renderRow);
}

/** Ligne de dunes d'une seule rangée, pour séparer les écrans. */
export function duneRule(width = TERM_WIDTH): string {
  const wave = '▁▂▃▄▃▂▁';
  return tone(wave.repeat(Math.ceil(width / wave.length)).slice(0, width), 'sand');
}

const BANNER_ROBOT_X = 6;

/** Bandeau de l'accueil : soleil levé, QrX16 au pied des dunes. */
export function banner(): string[] {
  return scene({ sunRow: 0, robotX: BANNER_ROBOT_X });
}

export const ROBOT_TRAVEL = TERM_WIDTH - ROBOT_WIDTH;
export const SUN_RISE = GROUND_ROW;
