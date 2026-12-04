/**
 * Table des risques : la roulette du raid prévu, puis une main contre le croupier
 * dont le score de vigilance part au QG. Les jetons sont les marges d'eau et
 * d'énergie du camp ; aucune monnaie, rien ne s'achète.
 */
import { campGauges } from '../../domain/camp';
import { CHIP_KINDS, CHIP_LABELS, placeBet, settleBet, startingChips, type Bet, type ChipKind, type ChipStack } from '../../domain/casino/chips';
import { assessRisks, OUTING_LABELS, type OutingPlan } from '../../domain/risk';
import type { SharedState } from '../../domain/state';
import { localHour } from '../../domain/tasks';
import { createCardsView } from '../casino/cards-view';
import { createWheelView } from '../casino/wheel-view';
import { h, type UiScreen } from '../screen';
import '../styles/casino.css';

/** Raid évalué tant qu'aucune sortie n'est annoncée. */
export const DEFAULT_PLAN: OutingPlan = { duration: '2h', mode: 'pied' };
const MODE_LABELS = { pied: 'à pied', qrx16: 'avec QrX16' } as const;
/** Issue sur laquelle on mise : le raid sans incident. */
const SAFE_OUTCOME = 'rien';
const STAKE = 1;

export function plannedOuting({ outing }: SharedState): OutingPlan {
  return outing.duration && outing.mode ? { duration: outing.duration, mode: outing.mode } : DEFAULT_PLAN;
}

const chipsText = (stack: ChipStack): string => CHIP_KINDS.map((kind) => `${CHIP_LABELS[kind]} ${stack[kind]}`).join(' · ');

export const screen: UiScreen = {
  id: 'casino',
  label: 'Table des risques',
  order: 70,
  mount(root, { store, mission, rng, now }) {
    const state = store.getState();
    const plan = plannedOuting(state);
    let chips = startingChips(campGauges(state, mission.gauges));

    const chipsReadout = h('p', { class: 'casino__chips readout', 'data-testid': 'casino-chips' }, chipsText(chips));
    const kindSelect = h(
      'select',
      { id: 'casino-kind', 'data-testid': 'casino-kind' },
      ...CHIP_KINDS.map((kind) => h('option', { value: kind }, `1 jeton ${CHIP_LABELS[kind].toLowerCase()}`)),
    );
    const betNote = h('p', { class: 'casino__note', role: 'status', 'data-testid': 'casino-bet' });
    const sent = h('p', { class: 'casino__note', role: 'status', 'data-testid': 'casino-sent' });

    const cards = h(
      'section',
      { class: 'casino__section', 'aria-labelledby': 'casino-cards', hidden: '' },
      h('h2', { id: 'casino-cards', class: 'casino__heading' }, 'Main contre le croupier'),
      createCardsView({
        rng,
        now,
        onFinish: (score) => {
          sent.textContent = 'Envoi du score au QG…';
          void store.send({ method: 'POST', path: '/vigilance/cartes', body: { score } }).then((result) => {
            sent.textContent = result.ok ? `Score ${score} envoyé au QG.` : `Envoi impossible : ${result.error}`;
          });
        },
      }),
      sent,
    );

    const wheel = createWheelView({
      assessments: assessRisks(mission, plan, localHour(now())),
      rng,
      onSpin: (sector) => {
        const bet: Bet = { kind: kindSelect.value as ChipKind, amount: STAKE };
        const staked = placeBet(chips, bet);
        if (staked) {
          const won = sector.outcome === SAFE_OUTCOME;
          chips = settleBet(staked, bet, won);
          betNote.textContent = won ? 'Mise doublée : le raid passe sans incident.' : 'Mise perdue : la marge reste au désert.';
        } else {
          betNote.textContent = 'Plus de jetons de cette sorte : lancer sans mise.';
        }
        chipsReadout.textContent = chipsText(chips);
        cards.hidden = false;
      },
    });

    root.append(
      h(
        'section',
        { class: 'casino__section', 'aria-labelledby': 'casino-wheel' },
        h('h2', { id: 'casino-wheel', class: 'casino__heading' }, `Raid de ${OUTING_LABELS[plan.duration]} ${MODE_LABELS[plan.mode]}`),
        h('p', { class: 'label' }, 'Jetons (marges d’eau et d’énergie du camp)'),
        chipsReadout,
        h('p', { class: 'casino__bet' }, h('label', { for: 'casino-kind' }, 'Mise sur « rien à signaler » : '), kindSelect),
        betNote,
        wheel,
      ),
      cards,
    );
    return () => undefined;
  },
};
