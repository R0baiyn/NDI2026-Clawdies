import { describe, expect, it } from 'vitest';
import { initialState } from '../../domain/state';
import { buildBundle } from '../bundle';
import { CLEAR, ANIMATION_MAX_MS, renderScreen } from '../segments';
import { TERM_WIDTH, unstyled, visibleWidth } from '../layout';
import { FRAME_COUNT, FRAME_DELAY_MS, screen, veilleFrames } from './veille';

const BASE = 'https://iut.test/~moi/NuitInfo/';
const context = { now: 0, base: BASE };
const frames = screen.animation?.frames ?? [];

describe('animation de la veille', () => {
  it('dure moins de 8 secondes, sans qu’aucune image soit coupée', () => {
    expect(FRAME_COUNT * FRAME_DELAY_MS).toBeLessThan(ANIMATION_MAX_MS);
    expect(frames).toHaveLength(FRAME_COUNT);
    expect(renderScreen(screen, initialState(), context).split(CLEAR)).toHaveLength(FRAME_COUNT + 2);
  });

  it.each(frames.map((frame, index) => [index, frame] as const))('l’image %i tient en 80 colonnes, sans balise', (_, frame) => {
    for (const line of frame.split('\n')) expect(visibleWidth(line)).toBeLessThanOrEqual(TERM_WIDTH);
    expect(frame).not.toMatch(/[<>]/);
  });

  it('fait avancer QrX16 et monter le soleil, image après image', () => {
    const robotColumn = (frame: string) => unstyled(frame).split('\n')[3].indexOf('[====]');

    expect(robotColumn(frames.at(-1) ?? '')).toBeGreaterThan(robotColumn(frames[0]));
    expect(unstyled(frames[0])).not.toContain('(   )');
    expect(unstyled(frames.at(-1) ?? '')).toContain('(   )');
  });

  it('se calcule sans hasard : deux appels, mêmes images', () => {
    expect(veilleFrames()).toEqual(veilleFrames());
  });
});

describe('écran veille', () => {
  const text = unstyled(renderScreen(screen, initialState(), context).split(CLEAR).at(-1) ?? '');

  it('a son propre chemin, découvert et listé à l’accueil, mais n’anime jamais la racine', () => {
    const { screens } = buildBundle();

    expect(screen.path).toBe('/veille');
    expect(JSON.stringify(screens['/'])).toContain('veille/');
    expect(screens['/'].animation).toBeUndefined();
  });

  it.each(['VEILLE', 'QrX16', `B=${BASE}`, 'curl ${B}veille/', 'Écrans : verdict/'])('l’écran fixe contient %j', (expected) => {
    expect(text).toContain(expected);
  });

  it('l’écran fixe tient en 80 colonnes, sans balise', () => {
    for (const line of text.split('\n')) expect(visibleWidth(line)).toBeLessThanOrEqual(TERM_WIDTH);
    expect(text).not.toMatch(/[<>]/);
  });
});
