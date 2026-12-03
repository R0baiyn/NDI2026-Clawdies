/**
 * Main de cartes contre le croupier : il annonce sa carte, l'explorateur le croit
 * ou le défie, et le temps de réaction est mesuré par l'horloge injectée.
 * Les règles et le score viennent de `domain/casino/dealer`.
 */
import {
  dealRound,
  FRESH_MEMORY,
  HAND_ROUNDS,
  judge,
  remember,
  vigilanceScore,
  type DealerMemory,
  type Round,
  type RoundResult,
} from '../../domain/casino/dealer';
import type { Rng } from '../../domain/rng';
import { h } from '../screen';

export interface CardsViewOptions {
  readonly rng: Rng;
  /** Heure courante, en millisecondes. */
  readonly now: () => number;
  /** Appelé une fois la main jouée, avec le score de vigilance (0 à 100). */
  readonly onFinish: (score: number) => void;
}

function verdictText(round: Round, correct: boolean): string {
  const truth = round.bluff ? `il bluffait, sa carte était ${round.card}` : `il disait vrai, c’était bien ${round.card}`;
  return `${correct ? 'Bien vu' : 'Raté'} : ${truth}.`;
}

export function createCardsView({ rng, now, onFinish }: CardsViewOptions): HTMLElement {
  let memory: DealerMemory = FRESH_MEMORY;
  let results: RoundResult[] = [];
  let round: Round = dealRound(memory, rng);
  let dealtAt = now();

  const counter = h('p', { class: 'label', 'data-testid': 'cards-round' });
  const announce = h('p', { class: 'cards__announce readout', 'data-testid': 'cards-announce' });
  const feedback = h('p', { class: 'cards__feedback', role: 'status', 'data-testid': 'cards-feedback' });
  const believe = h('button', { type: 'button', class: 'casino__button casino__button--big', 'data-testid': 'cards-believe' }, 'Je le crois');
  const challenge = h('button', { type: 'button', class: 'casino__button casino__button--big casino__button--primary', 'data-testid': 'cards-challenge' }, 'Je le défie');
  const again = h('button', { type: 'button', class: 'casino__button', 'data-testid': 'cards-again', hidden: '' }, 'Rejouer une main');

  const show = (): void => {
    counter.textContent = `Tour ${results.length + 1} sur ${HAND_ROUNDS}`;
    announce.textContent = `Le croupier annonce : ${round.announced}`;
  };

  const setPlaying = (playing: boolean): void => {
    believe.disabled = !playing;
    challenge.disabled = !playing;
    again.hidden = playing;
  };

  const decide = (challenged: boolean): void => {
    const decision = { challenge: challenged, reactionMs: now() - dealtAt };
    const result = judge(round, decision);
    results = [...results, result];
    memory = remember(memory, decision);
    if (results.length < HAND_ROUNDS) {
      feedback.textContent = verdictText(round, result.correct);
      round = dealRound(memory, rng);
      dealtAt = now();
      show();
      return;
    }
    const score = vigilanceScore(results) ?? 0;
    const right = results.filter((r) => r.correct).length;
    feedback.textContent = `${verdictText(round, result.correct)} Main terminée : ${right} sur ${HAND_ROUNDS} justes, vigilance ${score} sur 100.`;
    announce.textContent = `Vigilance : ${score} / 100`;
    setPlaying(false);
    again.focus();
    onFinish(score);
  };

  believe.addEventListener('click', () => decide(false));
  challenge.addEventListener('click', () => decide(true));
  again.addEventListener('click', () => {
    results = [];
    round = dealRound(memory, rng);
    dealtAt = now();
    feedback.textContent = '';
    show();
    setPlaying(true);
    believe.focus();
  });

  show();
  return h(
    'div',
    { class: 'cards' },
    h('p', { class: 'cards__rules', 'data-detail': '' }, 'Le croupier tire une carte de 1 à 10 et l’annonce, parfois en bluffant plus haut. Croyez-le ou défiez-le, vite et juste.'),
    counter,
    announce,
    h('div', { class: 'cards__choices' }, believe, challenge),
    feedback,
    again,
  );
}
