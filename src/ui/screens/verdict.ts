/**
 * Verdict de raid en plein écran : PARTIR, ATTENDRE ou RENTRER, deux raisons au plus
 * et la prochaine fenêtre favorable. L'écran affiche ce que `decideRaid` a décidé.
 */
import { OUTING_LABELS, type OutingPlan } from '../../domain/risk';
import { OUTING_DURATIONS, OUTING_MODES, type OutingDuration, type OutingMode } from '../../domain/state';
import { localHour } from '../../domain/tasks';
import { decideRaid, GO_MAX_RISK, RETURN_MIN_RISK, type RaidDecision, type RaidVerdict } from '../../domain/verdict';
import { dial, type DialZone } from '../instruments/dial';
import { h, type UiScreen } from '../screen';
import '../styles/verdict.css';

/** Forme de chaque verdict : il se lit sans la couleur. */
export const DECISION_SHAPES: Readonly<Record<RaidDecision, string>> = {
  PARTIR: '▲',
  ATTENDRE: '❚❚',
  RENTRER: '■',
};

export const MODE_LABELS: Readonly<Record<OutingMode, string>> = {
  pied: 'À pied',
  qrx16: 'Avec QrX16',
};

export const DEFAULT_PLAN: OutingPlan = { duration: '2h', mode: 'pied' };

const NBSP = String.fromCodePoint(0xa0);

/** Cadran du risque, de 0 à 1 comme le domaine : il part jusqu'à `GO_MAX_RISK` inclus, rentre dès `RETURN_MIN_RISK`. */
export const RISK_ZONES: readonly DialZone[] = [
  { from: 0, to: GO_MAX_RISK, tone: 'ok', word: 'faible', inclusive: true },
  { from: GO_MAX_RISK, to: RETURN_MIN_RISK, tone: 'warn', word: 'moyen' },
  { from: RETURN_MIN_RISK, to: 1, tone: 'danger', word: 'élevé' },
];

export function riskDial(risk: number): HTMLElement {
  return dial({
    label: 'Risque d’incident',
    value: risk,
    min: 0,
    max: 1,
    zones: RISK_ZONES,
    format: (value) => `${Math.round(value * 100)}${NBSP}%`,
    className: 'verdict__dial',
  });
}

export function windowText({ decision, nextWindow }: RaidVerdict, hour: number): string {
  if (nextWindow === null) return 'Aucune fenêtre favorable dans les 24 h.';
  if (decision === 'PARTIR' && nextWindow === hour) return 'Fenêtre favorable : maintenant.';
  return `Prochaine fenêtre favorable : ${nextWindow}${NBSP}h.`;
}

function select<T extends string>(
  id: string,
  label: string,
  values: readonly T[],
  labels: Readonly<Record<T, string>>,
  selected: T,
): HTMLSelectElement {
  const options = values.map((value) => h('option', { value }, labels[value]));
  const element = h('select', { id, name: id, 'aria-label': label }, ...options);
  element.value = selected;
  return element;
}

function verdictView(verdict: RaidVerdict, hour: number): HTMLElement {
  return h(
    'section',
    { class: 'verdict', 'data-decision': verdict.decision, 'data-testid': 'verdict', 'aria-live': 'polite' },
    riskDial(verdict.risk),
    h('p', { class: 'verdict__shape', 'aria-hidden': 'true' }, DECISION_SHAPES[verdict.decision]),
    h('p', { class: 'verdict__word', 'data-testid': 'verdict-word' }, verdict.decision),
    h(
      'ul',
      { class: 'verdict__reasons', 'data-testid': 'verdict-reasons' },
      ...verdict.reasons.map((reason) => h('li', {}, reason)),
    ),
    h('p', { class: 'verdict__window readout', 'data-testid': 'verdict-window' }, windowText(verdict, hour)),
  );
}

export const screen: UiScreen = {
  id: 'verdict',
  label: 'Verdict',
  order: 20,
  mount(root, { store, mission, now }) {
    const { outing } = store.getState();
    const duration = select<OutingDuration>(
      'verdict-duree',
      'Durée du raid',
      OUTING_DURATIONS,
      OUTING_LABELS,
      outing.duration || DEFAULT_PLAN.duration,
    );
    const mode = select<OutingMode>(
      'verdict-mode',
      'Moyen du raid',
      OUTING_MODES,
      MODE_LABELS,
      outing.mode || DEFAULT_PLAN.mode,
    );
    const slot = h('div', { class: 'verdict__slot' });
    const render = (): void => {
      const hour = localHour(now());
      const plan: OutingPlan = { duration: duration.value as OutingDuration, mode: mode.value as OutingMode };
      slot.replaceChildren(verdictView(decideRaid(mission, plan, hour), hour));
    };
    duration.addEventListener('change', render);
    mode.addEventListener('change', render);
    root.append(slot, h('form', { class: 'verdict__plan', 'aria-label': 'Raid envisagé' }, duration, mode));
    render();
    return () => undefined;
  },
};
