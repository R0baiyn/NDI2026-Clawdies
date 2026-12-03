import { describe, expect, it } from 'vitest';
import type { DisplayContent } from './contract';
import {
  buttonAt,
  drawScreen,
  SCREEN_COLORS,
  SCREEN_PX_PER_METER,
  screenSize,
  TONE_COLORS,
  wrapText,
  type ScreenContext,
} from './screen';

/** Contexte 2D simulé : chaque caractère mesure 0,6 fois la taille de la police. */
/** Taille en pixels d'une police CSS (« 700 20px mono » → 20). */
const pixelsOf = (font: string): number => Number.parseInt(font.split('px')[0]?.split(' ').at(-1) ?? '10', 10);

function screenRecorder() {
  const texts: { text: string; x: number; y: number; color: string; font: string }[] = [];
  const rects: { kind: 'fill' | 'stroke'; x: number; y: number; width: number; height: number; color: string }[] = [];
  const paths: string[] = [];
  const context = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '10px x',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    measureText: (text: string) => ({ width: text.length * 0.6 * pixelsOf(context.font) }),
    fillText: (text: string, x: number, y: number) => texts.push({ text, x, y, color: String(context.fillStyle), font: context.font }),
    fillRect: (x: number, y: number, width: number, height: number) =>
      rects.push({ kind: 'fill', x, y, width, height, color: String(context.fillStyle) }),
    strokeRect: (x: number, y: number, width: number, height: number) =>
      rects.push({ kind: 'stroke', x, y, width, height, color: String(context.strokeStyle) }),
    beginPath: () => paths.push('begin'),
    moveTo: () => paths.push('move'),
    lineTo: () => paths.push('line'),
    arc: () => paths.push('arc'),
    fill: () => paths.push('fill'),
    stroke: () => paths.push('stroke'),
  };
  return { context: context as unknown as ScreenContext, texts, rects, paths };
}

const size = { width: 600, height: 300 };

describe('taille du canevas', () => {
  it('suit la taille de l’écran, sans dépasser 1024 px', () => {
    expect(screenSize(0.2, 0.1)).toEqual({ width: 0.2 * SCREEN_PX_PER_METER, height: 0.1 * SCREEN_PX_PER_METER });
    expect(screenSize(1, 0.5)).toEqual({ width: 1024, height: 512 });
  });
});

describe('repli des textes', () => {
  it('coupe aux mots, et coupe un mot plus large que l’écran', () => {
    const { context } = screenRecorder();
    context.font = '10px x';
    expect(wrapText(context, 'eau radio batterie', 50)).toEqual(['eau', 'radio', 'batterie']);
    expect(wrapText(context, 'eau radio', 60)).toEqual(['eau radio']);
    expect(wrapText(context, 'abcdefghijklmnop', 36)).toEqual(['abcdef', 'ghijkl', 'mnop']);
    expect(wrapText(context, '  ', 60)).toEqual([]);
  });
});

describe('dessin d’un écran', () => {
  const content: DisplayContent = {
    title: 'Carnet',
    lines: [
      { kind: 'text', text: 'Citerne à vérifier', tone: 'warn' },
      { kind: 'meter', label: 'Eau', ratio: 0.62, text: '62 %', tone: 'ok' },
      { kind: 'rule' },
      { kind: 'plot', height: 0.2, path: [[0, 0], [0.5, 1], [1, 0.5]], marks: [{ x: 0.5, y: 1, label: 'Camp' }] },
      { kind: 'button', control: 'done', label: 'Fait', active: true },
    ],
  };

  it('dessine le fond, le titre et chaque ligne du contenu', () => {
    const { context, texts, rects, paths } = screenRecorder();
    drawScreen(context, size, content);
    expect(rects[0]).toMatchObject({ kind: 'fill', x: 0, y: 0, width: 600, height: 300, color: SCREEN_COLORS.background });
    expect(texts.map((entry) => entry.text)).toEqual(['CARNET', 'Citerne à vérifier', 'Eau', '62 %', 'Camp', 'Fait']);
    expect(texts.find((entry) => entry.text === 'Citerne à vérifier')?.color).toBe(TONE_COLORS.warn);
    // Barre à 62 % de la largeur utile, au ton de la jauge.
    const bar = rects.find((rect) => rect.color === TONE_COLORS.ok && rect.kind === 'fill');
    const track = rects.find((rect) => rect.y === bar?.y && rect.color === SCREEN_COLORS.frame);
    expect((bar?.width ?? 0) / (track?.width ?? 1)).toBeCloseTo(0.62, 6);
    expect(paths.filter((step) => step === 'line')).toHaveLength(2);
    expect(paths).toContain('arc');
  });

  it('rend le rectangle de chaque bouton, et le trouve sous un point', () => {
    const { context } = screenRecorder();
    const buttons = drawScreen(context, size, content);
    expect(buttons).toHaveLength(1);
    const [button] = buttons as [(typeof buttons)[number]];
    expect(button.control).toBe('done');
    expect(buttonAt(buttons, button.x + 1, button.y + 1)).toBe(button);
    expect(buttonAt(buttons, button.x - 1, button.y + 1)).toBeNull();
    expect(buttonAt(buttons, button.x + 1, button.y + button.height + 1)).toBeNull();
  });

  it('entoure le bouton mis en avant, ou tout l’écran', () => {
    const highlighted = screenRecorder();
    drawScreen(highlighted.context, size, content, 'done');
    expect(highlighted.rects.some((rect) => rect.kind === 'stroke' && rect.color === SCREEN_COLORS.highlight)).toBe(true);
    const whole = screenRecorder();
    drawScreen(whole.context, size, content, '');
    expect(whole.rects.at(-1)).toMatchObject({ kind: 'stroke', x: 0, y: 0, width: 600, height: 300, color: SCREEN_COLORS.highlight });
    const plain = screenRecorder();
    drawScreen(plain.context, size, content);
    expect(plain.rects.some((rect) => rect.color === SCREEN_COLORS.highlight)).toBe(false);
  });

  it('replie un texte trop long sans sortir de l’écran, et coupe ce qui ne tient plus', () => {
    const { context, texts } = screenRecorder();
    const long = 'le vent du nord pousse le sable sur la piste et efface les traces du dernier raid vers le camp '.repeat(4);
    const buttons = drawScreen(context, size, {
      title: 'Journal',
      lines: [
        { kind: 'text', text: long, align: 'right' },
        { kind: 'button', control: 'hidden', label: 'Invisible' },
      ],
    });
    const rows = texts.slice(1);
    expect(rows.length).toBeGreaterThan(3);
    for (const row of rows) {
      const fontSize = pixelsOf(row.font);
      expect(row.text.length * 0.6 * fontSize).toBeLessThanOrEqual(size.width);
      expect(row.x).toBeLessThanOrEqual(size.width);
      expect(row.y + fontSize / 2).toBeLessThanOrEqual(size.height);
    }
    expect(rows.map((row) => row.text).join(' ').length).toBeLessThan(long.trim().length);
    expect(buttons).toEqual([]);
  });

  it.each(['small', 'body', 'title', 'huge'] as const)('écrit un texte %s centré', (textSize) => {
    const { context, texts } = screenRecorder();
    drawScreen(context, size, { title: 'T', lines: [{ kind: 'text', text: 'OK', size: textSize, align: 'center' }] });
    expect(texts[1]).toMatchObject({ text: 'OK', x: 300 });
  });

  it('borne la barre de niveau entre vide et pleine', () => {
    const { context, rects } = screenRecorder();
    drawScreen(context, size, {
      title: 'T',
      lines: [
        { kind: 'meter', label: 'A', ratio: 3, text: '!', tone: 'alert' },
        { kind: 'meter', label: 'B', ratio: -1, text: '0' },
      ],
    });
    const fills = rects.filter((rect) => rect.color === TONE_COLORS.alert || (rect.color === TONE_COLORS.normal && rect.kind === 'fill'));
    expect(fills.map((rect) => rect.width)).toEqual([600 - 2 * 0.45 * 30, 0]);
  });
});
