// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { HAND_ROUNDS } from '../../domain/casino/dealer';
import type { Rng } from '../../domain/rng';
import { createCardsView } from './cards-view';

/** Horloge qui avance de `stepMs` à chaque lecture. */
function steppingClock(stepMs: number): () => number {
  let time = 0;
  return () => (time += stepMs);
}

/** Rejoue une suite de tirages, puis 0,5. */
function sequence(...values: number[]): Rng {
  return () => values.shift() ?? 0.5;
}

const byId = <T extends HTMLElement = HTMLElement>(root: HTMLElement, id: string): T =>
  root.querySelector<T>(`[data-testid="${id}"]`) as T;

function setup(rng: Rng = () => 0.5, stepMs = 500) {
  const onFinish = vi.fn();
  const root = createCardsView({ rng, now: steppingClock(stepMs), onFinish });
  document.body.replaceChildren(root);
  return { root, onFinish };
}

describe('createCardsView', () => {
  it('montre l’annonce du croupier et le numéro du tour', () => {
    const { root } = setup();

    expect(byId(root, 'cards-round').textContent).toBe(`Tour 1 sur ${HAND_ROUNDS}`);
    expect(byId(root, 'cards-announce').textContent).toBe('Le croupier annonce : 6');
  });

  it.each([
    ['croire une annonce vraie', 'cards-believe', 'Bien vu : il disait vrai, c’était bien 6.'],
    ['défier une annonce vraie', 'cards-challenge', 'Raté : il disait vrai, c’était bien 6.'],
  ])('juge le fait de %s', (_case, button, text) => {
    const { root } = setup();

    byId(root, button).click();

    expect(byId(root, 'cards-feedback').textContent).toBe(text);
    expect(byId(root, 'cards-round').textContent).toBe(`Tour 2 sur ${HAND_ROUNDS}`);
  });

  it('démasque un bluff défié', () => {
    // Carte 3 (0,2), bluff (0), annonce 10 (0,9).
    const { root } = setup(sequence(0.2, 0, 0.9));

    expect(byId(root, 'cards-announce').textContent).toBe('Le croupier annonce : 10');
    byId(root, 'cards-challenge').click();

    expect(byId(root, 'cards-feedback').textContent).toBe('Bien vu : il bluffait, sa carte était 3.');
  });

  it.each([
    ['vite et juste', 'cards-believe', 500, 100],
    ['vite mais faux', 'cards-challenge', 500, 30],
    // Le croupier profite de l'hésitation : il bluffe aux trois derniers tours.
    ['lente et crédule', 'cards-believe', 6000, 28],
  ])('termine la main %s avec le score de vigilance', (_case, button, stepMs, score) => {
    const { root, onFinish } = setup(() => 0.5, stepMs);

    for (let round = 0; round < HAND_ROUNDS; round++) byId(root, button).click();

    expect(onFinish).toHaveBeenCalledExactlyOnceWith(score);
    expect(byId(root, 'cards-announce').textContent).toBe(`Vigilance : ${score} / 100`);
    expect(byId(root, 'cards-feedback').textContent).toContain(`vigilance ${score} sur 100`);
    expect(byId<HTMLButtonElement>(root, 'cards-believe').disabled).toBe(true);
    expect(document.activeElement).toBe(byId(root, 'cards-again'));
  });

  it('rejoue une main au clavier, avec le croupier qui se souvient', () => {
    const { root, onFinish } = setup();
    for (let round = 0; round < HAND_ROUNDS; round++) byId(root, 'cards-believe').click();

    byId(root, 'cards-again').click();

    expect(byId<HTMLButtonElement>(root, 'cards-again').hidden).toBe(true);
    expect(byId<HTMLButtonElement>(root, 'cards-believe').disabled).toBe(false);
    expect(document.activeElement).toBe(byId(root, 'cards-believe'));
    expect(byId(root, 'cards-round').textContent).toBe(`Tour 1 sur ${HAND_ROUNDS}`);
    expect(byId(root, 'cards-feedback').textContent).toBe('');
    expect(onFinish).toHaveBeenCalledOnce();
  });
});
