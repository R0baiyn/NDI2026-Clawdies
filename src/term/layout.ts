/**
 * Mise en page texte pour `curl` : fonctions pures qui ne rendent jamais une
 * ligne plus large que demandé (80 colonnes par défaut), codes ANSI exclus.
 * Une colonne = un point de code : réservé au texte latin et aux traits de cadre.
 */
export const TERM_WIDTH = 80;

const ESC = '\u001b';
const RESET = `${ESC}[0m`;
const ANSI = new RegExp(`${ESC}\\[[\\d;]*m`, 'g');
/** Un code ANSI de style, ou un seul point de code. */
const TOKEN = new RegExp(`${ESC}\\[[\\d;]*m|[^]`, 'gu');

const COLORS = {
  bold: 1,
  dim: 2,
  red: 31,
  green: 32,
  yellow: 33,
  blue: 34,
  magenta: 35,
  cyan: 36,
  gray: 90,
} as const;

export type Color = keyof typeof COLORS;

/** Entoure `text` d'un style ANSI, refermé juste après. */
export function paint(text: string, color: Color): string {
  return `${ESC}[${COLORS[color]}m${text}${RESET}`;
}

/** `text` sans ses codes ANSI de style. */
export function unstyled(text: string): string {
  return text.replaceAll(ANSI, '');
}

/** Nombre de colonnes occupées, codes ANSI exclus. */
export function visibleWidth(text: string): number {
  return [...text.replaceAll(ANSI, '')].length;
}

/** Coupe `text` à `width` colonnes visibles ; referme le style s'il a fallu couper. */
export function fit(text: string, width: number): string {
  let out = '';
  let visible = 0;
  let styled = false;
  for (const [token] of text.matchAll(TOKEN)) {
    if (token.length > 1 && token.startsWith(ESC)) {
      out += token;
      styled = true;
    } else if (visible < width) {
      out += token;
      visible += 1;
    } else {
      return styled ? out + RESET : out;
    }
  }
  return out;
}

/** `text` coupé ou complété d'espaces pour occuper exactement `width` colonnes. */
export function padEnd(text: string, width: number): string {
  const cut = fit(text, width);
  return cut + ' '.repeat(Math.max(0, width - visibleWidth(cut)));
}

/** Découpe `text` en lignes de `width` colonnes au plus, aux espaces ; un mot trop long est coupé. */
export function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ').filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word;
    if (visibleWidth(candidate) <= width) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = fit(word, width);
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Cadre titré de `width` colonnes (8 au moins) autour des lignes `body`. */
export function frame(title: string, body: readonly string[], width = TERM_WIDTH): string[] {
  const label = fit(title, width - 6);
  const top = `┌─ ${label} ${'─'.repeat(width - 5 - visibleWidth(label))}┐`;
  const rows = body.map((line) => `│ ${padEnd(line, width - 4)} │`);
  return [top, ...rows, `└${'─'.repeat(width - 2)}┘`];
}

/** Barre de jauge de `width` colonnes, crochets compris, remplie selon `value / max`. */
export function gauge(value: number, max: number, width: number): string {
  const inner = Math.max(0, width - 2);
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const filled = Math.round((Number.isFinite(ratio) ? ratio : 0) * inner);
  return `[${'█'.repeat(filled)}${'░'.repeat(inner - filled)}]`;
}

/** Tableau aligné en colonnes séparées de deux espaces, chaque ligne coupée à `width`. */
export function table(rows: readonly (readonly string[])[], width = TERM_WIDTH): string[] {
  const columns: number[] = [];
  for (const row of rows) {
    row.forEach((cell, index) => {
      columns[index] = Math.max(columns[index] ?? 0, visibleWidth(cell));
    });
  }
  return rows.map((row) => {
    const cells = row.map((cell, index) => (index < row.length - 1 ? padEnd(cell, columns[index] ?? 0) : cell));
    return fit(cells.join('  '), width);
  });
}

/** Lignes réunies en un bloc de texte, chaque ligne terminée par un saut de ligne. */
export function block(lines: readonly string[]): string {
  return lines.map((line) => `${line}\n`).join('');
}
