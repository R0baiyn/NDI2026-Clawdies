/**
 * Écrans d'appareil (D-032, D-033) : met en page et dessine un `DisplayContent` sur un canevas 2D,
 * que la scène plaque en texture sur l'écran. Le contexte est injecté : le test le simule.
 * Les lignes s'empilent de haut en bas ; une ligne qui ne tient plus en entier n'est pas dessinée.
 */
import type { DisplayContent, DisplayLine, DisplayTone } from './contract';

/** Le sous-ensemble de `CanvasRenderingContext2D` dont l'écran a besoin. */
export type ScreenContext = Pick<
  CanvasRenderingContext2D,
  | 'fillStyle'
  | 'strokeStyle'
  | 'lineWidth'
  | 'font'
  | 'textAlign'
  | 'textBaseline'
  | 'fillRect'
  | 'strokeRect'
  | 'fillText'
  | 'measureText'
  | 'beginPath'
  | 'moveTo'
  | 'lineTo'
  | 'arc'
  | 'fill'
  | 'stroke'
>;

/** Rectangle d'un bouton dessiné, en pixels du canevas (origine en haut à gauche). */
export interface ButtonRect {
  readonly control: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface ScreenSize {
  readonly width: number;
  readonly height: number;
}

/** Pixels de canevas par mètre d'écran, et plus grand côté permis (mémoire de la carte graphique). */
export const SCREEN_PX_PER_METER = 2400;
const MAX_SIDE = 1024;

/** Taille du canevas d'un écran de `width` × `height` mètres. */
export function screenSize(width: number, height: number): ScreenSize {
  const scale = Math.min(SCREEN_PX_PER_METER, MAX_SIDE / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** Couleurs d'écran à phosphore : fond presque noir, texte clair, tons nets. */
export const SCREEN_COLORS = {
  background: '#07120d',
  title: '#0e2418',
  frame: '#1d3a2a',
  highlight: '#ffb03a',
} as const;

export const TONE_COLORS: Readonly<Record<DisplayTone, string>> = {
  normal: '#d6f2df',
  dim: '#7f9f8b',
  ok: '#62e08f',
  warn: '#ffc24d',
  alert: '#ff5d4d',
};

/** Tailles de texte, en unités d'écran (un dixième de la hauteur). */
const TEXT_SIZES = { small: 0.62, body: 0.82, title: 1.1, huge: 2 } as const;
const LINE_SPACING = 1.25;
const FONT = 'ui-monospace, "Cascadia Mono", Consolas, monospace';

const fontOf = (size: number, bold = false): string => `${bold ? '700 ' : ''}${Math.round(size)}px ${FONT}`;

/** Coupe un texte en lignes qui tiennent dans `width`, aux mots (un mot trop long est coupé). */
export function wrapText(context: ScreenContext, text: string, width: number): string[] {
  const fits = (candidate: string): boolean => context.measureText(candidate).width <= width;
  const rows: string[] = [];
  let row = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const joined = row ? `${row} ${word}` : word;
    if (fits(joined)) {
      row = joined;
      continue;
    }
    if (row) rows.push(row);
    row = '';
    for (const letter of word) {
      if (row && !fits(row + letter)) {
        rows.push(row);
        row = '';
      }
      row += letter;
    }
  }
  if (row) rows.push(row);
  return rows;
}

interface Pen {
  readonly context: ScreenContext;
  readonly size: ScreenSize;
  /** Une unité d'écran, en pixels. */
  readonly unit: number;
  readonly left: number;
  readonly right: number;
  readonly bottom: number;
  readonly highlight: string | null;
  readonly buttons: ButtonRect[];
  y: number;
}

/** Réserve `height` pixels sous la plume ; faux (et rien de réservé) si l'écran est plein. */
function reserve(pen: Pen, height: number): boolean {
  if (pen.y + height > pen.bottom) return false;
  pen.y += height;
  return true;
}

function drawText(pen: Pen, line: Extract<DisplayLine, { kind: 'text' }>): void {
  const { context } = pen;
  const size = TEXT_SIZES[line.size ?? 'body'] * pen.unit;
  const align = line.align ?? 'left';
  context.font = fontOf(size, line.size === 'title' || line.size === 'huge');
  context.fillStyle = TONE_COLORS[line.tone ?? 'normal'];
  context.textAlign = align;
  context.textBaseline = 'middle';
  const x = { left: pen.left, center: (pen.left + pen.right) / 2, right: pen.right }[align];
  for (const row of wrapText(context, line.text, pen.right - pen.left)) {
    const top = pen.y;
    if (!reserve(pen, size * LINE_SPACING)) return;
    context.fillText(row, x, top + (size * LINE_SPACING) / 2);
  }
}

function drawMeter(pen: Pen, line: Extract<DisplayLine, { kind: 'meter' }>): void {
  const { context, unit } = pen;
  const size = TEXT_SIZES.body * unit;
  const bar = 0.5 * unit;
  const top = pen.y;
  if (!reserve(pen, size * LINE_SPACING + bar + 0.3 * unit)) return;
  const color = TONE_COLORS[line.tone ?? 'normal'];
  const middle = top + (size * LINE_SPACING) / 2;
  context.font = fontOf(size);
  context.textBaseline = 'middle';
  context.fillStyle = TONE_COLORS.dim;
  context.textAlign = 'left';
  context.fillText(line.label, pen.left, middle);
  context.fillStyle = color;
  context.textAlign = 'right';
  context.fillText(line.text, pen.right, middle);
  const barTop = top + size * LINE_SPACING;
  const width = pen.right - pen.left;
  context.fillStyle = SCREEN_COLORS.frame;
  context.fillRect(pen.left, barTop, width, bar);
  context.fillStyle = color;
  context.fillRect(pen.left, barTop, width * Math.min(1, Math.max(0, line.ratio)), bar);
}

function drawPlot(pen: Pen, line: Extract<DisplayLine, { kind: 'plot' }>): void {
  const { context, unit } = pen;
  const height = Math.max(0, line.height) * pen.size.height;
  const top = pen.y;
  if (!reserve(pen, height + 0.3 * unit)) return;
  const width = pen.right - pen.left;
  const toX = (x: number): number => pen.left + x * width;
  const toY = (y: number): number => top + (1 - y) * height;
  context.strokeStyle = SCREEN_COLORS.frame;
  context.lineWidth = Math.max(1, unit * 0.06);
  context.strokeRect(pen.left, top, width, height);
  context.strokeStyle = TONE_COLORS.normal;
  context.lineWidth = Math.max(1, unit * 0.1);
  context.beginPath();
  line.path.forEach(([x, y], index) => (index === 0 ? context.moveTo(toX(x), toY(y)) : context.lineTo(toX(x), toY(y))));
  context.stroke();
  context.font = fontOf(TEXT_SIZES.small * unit);
  context.textAlign = 'left';
  context.textBaseline = 'bottom';
  for (const mark of line.marks ?? []) {
    context.fillStyle = TONE_COLORS[mark.tone ?? 'normal'];
    context.beginPath();
    context.arc(toX(mark.x), toY(mark.y), unit * 0.22, 0, 2 * Math.PI);
    context.fill();
    context.fillText(mark.label, toX(mark.x) + unit * 0.3, toY(mark.y) - unit * 0.1);
  }
}

function drawRule(pen: Pen): void {
  const top = pen.y;
  if (!reserve(pen, 0.5 * pen.unit)) return;
  pen.context.fillStyle = SCREEN_COLORS.frame;
  pen.context.fillRect(pen.left, top + 0.2 * pen.unit, pen.right - pen.left, Math.max(1, 0.08 * pen.unit));
}

function drawButton(pen: Pen, line: Extract<DisplayLine, { kind: 'button' }>): void {
  const { context, unit } = pen;
  const height = 1.4 * unit;
  const top = pen.y + 0.15 * unit;
  if (!reserve(pen, height + 0.3 * unit)) return;
  const color = TONE_COLORS[line.tone ?? 'normal'];
  const rect: ButtonRect = { control: line.control, x: pen.left, y: top, width: pen.right - pen.left, height };
  pen.buttons.push(rect);
  context.fillStyle = line.active ? color : SCREEN_COLORS.title;
  context.fillRect(rect.x, rect.y, rect.width, rect.height);
  const highlighted = pen.highlight === line.control;
  context.strokeStyle = highlighted ? SCREEN_COLORS.highlight : color;
  context.lineWidth = Math.max(1, unit * (highlighted ? 0.22 : 0.08));
  context.strokeRect(rect.x, rect.y, rect.width, rect.height);
  context.font = fontOf(TEXT_SIZES.body * unit, true);
  context.fillStyle = line.active ? SCREEN_COLORS.background : color;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(line.label, rect.x + rect.width / 2, rect.y + rect.height / 2);
}

/**
 * Dessine `content` sur tout le canevas et rend le rectangle de chaque bouton dessiné.
 * `highlight` : une commande à entourer, `''` pour entourer tout l'écran, `null` pour rien.
 */
export function drawScreen(
  context: ScreenContext,
  size: ScreenSize,
  content: DisplayContent,
  highlight: string | null = null,
): ButtonRect[] {
  const unit = size.height / 10;
  const margin = 0.45 * unit;
  const titleHeight = 1.3 * unit;
  context.fillStyle = SCREEN_COLORS.background;
  context.fillRect(0, 0, size.width, size.height);
  context.fillStyle = SCREEN_COLORS.title;
  context.fillRect(0, 0, size.width, titleHeight);
  context.font = fontOf(TEXT_SIZES.small * unit, true);
  context.fillStyle = TONE_COLORS.dim;
  context.textAlign = 'left';
  context.textBaseline = 'middle';
  context.fillText(content.title.toUpperCase(), margin, titleHeight / 2);

  const pen: Pen = {
    context,
    size,
    unit,
    left: margin,
    right: size.width - margin,
    bottom: size.height - margin * 0.6,
    highlight,
    buttons: [],
    y: titleHeight + margin * 0.6,
  };
  for (const line of content.lines) {
    if (line.kind === 'text') drawText(pen, line);
    else if (line.kind === 'meter') drawMeter(pen, line);
    else if (line.kind === 'plot') drawPlot(pen, line);
    else if (line.kind === 'rule') drawRule(pen);
    else drawButton(pen, line);
  }
  if (highlight === '') {
    context.strokeStyle = SCREEN_COLORS.highlight;
    context.lineWidth = unit * 0.25;
    context.strokeRect(0, 0, size.width, size.height);
  }
  return pen.buttons;
}

/** Le bouton sous un point du canevas, en pixels. */
export function buttonAt(buttons: readonly ButtonRect[], x: number, y: number): ButtonRect | null {
  return buttons.find((button) => x >= button.x && x <= button.x + button.width && y >= button.y && y <= button.y + button.height) ?? null;
}
