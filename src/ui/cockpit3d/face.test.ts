import { describe, expect, it } from 'vitest';
import type { FaceMark } from './contract';
import { drawFace, FACE_RESOLUTION, faceFrame, type FaceContext } from './face';

/** Contexte 2D simulé : journal des appels, avec le style en vigueur à chaque tracé. */
function recorder() {
  const calls: unknown[][] = [];
  const context = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    lineCap: 'round',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    beginPath: () => calls.push(['beginPath']),
    arc: (...args: unknown[]) => calls.push(['arc', ...args]),
    moveTo: (...args: unknown[]) => calls.push(['moveTo', ...args]),
    lineTo: (...args: unknown[]) => calls.push(['lineTo', ...args]),
    stroke: () => calls.push(['stroke', context.strokeStyle, context.lineWidth]),
    fillRect: (...args: unknown[]) => calls.push(['fillRect', context.fillStyle, ...args]),
    fillText: (...args: unknown[]) => calls.push(['fillText', context.fillStyle, context.font, ...args]),
  };
  return { context: context as unknown as FaceContext, calls };
}

const near = (expected: number) => expect.closeTo(expected, 6);

describe('taille de la face', () => {
  it.each([
    [1, 512, 512],
    [2, 1024, 512],
    [0.5, 512, 1024],
  ])('au rapport %s donne %i × %i px', (aspect, width, height) => {
    expect(faceFrame(aspect)).toEqual({ width, height });
    expect(FACE_RESOLUTION).toBe(256);
  });
});

describe('dessin d’une face', () => {
  const square = { width: 200, height: 200 };

  it('peint le fond sur toute la face avant les tracés', () => {
    const { context, calls } = recorder();
    drawFace(context, square, '#101010', []);
    expect(calls).toEqual([['fillRect', '#101010', 0, 0, 200, 200]]);
  });

  it('trace un arc du haut (angle 0) dans le sens horaire', () => {
    const { context, calls } = recorder();
    const arc: FaceMark = { kind: 'arc', radius: 0.8, from: 0, to: Math.PI / 2, width: 0.05, color: '#fff' };
    drawFace(context, square, '#000', [arc]);
    expect(calls).toContainEqual(['arc', 100, 100, near(80), near(-Math.PI / 2), near(0), false]);
    expect(calls).toContainEqual(['stroke', '#fff', near(5)]);
  });

  it('place une graduation à 3 heures entre ses deux rayons', () => {
    const { context, calls } = recorder();
    const tick: FaceMark = { kind: 'tick', angle: Math.PI / 2, inner: 0.6, outer: 0.9, width: 0.02, color: '#eee' };
    drawFace(context, square, '#000', [tick]);
    expect(calls).toContainEqual(['moveTo', near(160), near(100)]);
    expect(calls).toContainEqual(['lineTo', near(190), near(100)]);
    expect(calls).toContainEqual(['stroke', '#eee', near(2)]);
  });

  it('écrit un chiffre centré, y vers le haut, taille mesurée sur le petit côté', () => {
    const { context, calls } = recorder();
    const wide = { width: 400, height: 200 };
    const text: FaceMark = { kind: 'text', text: '40', x: 0.5, y: 0.5, size: 0.2, color: '#f80' };
    drawFace(context, wide, '#000', [text]);
    expect(calls).toContainEqual(['fillText', '#f80', '600 20px system-ui, sans-serif', '40', 300, 50]);
  });

  it('garde des cercles ronds sur une face large', () => {
    const { context, calls } = recorder();
    const arc: FaceMark = { kind: 'arc', radius: 1, from: 0, to: 1, width: 0.1, color: '#fff' };
    drawFace(context, { width: 400, height: 200 }, '#000', [arc]);
    expect(calls).toContainEqual(['arc', 200, 100, near(100), near(-Math.PI / 2), near(1 - Math.PI / 2), false]);
  });
});
