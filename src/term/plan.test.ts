import { describe, expect, it } from 'vitest';
import { initialState } from '../domain/state';
import { byPlan, DEFAULT_PLAN, OUTING_PLANS, planLabel } from './plan';
import { renderScreen } from './segments';

const segment = byPlan((plan, announced) => `${plan.duration}/${plan.mode}/${announced}`);
const render = (duration: string, mode: string) => {
  const state = initialState();
  Object.assign(state.outing, { duration, mode });
  return renderScreen({ path: '/x', title: 'x', segments: [segment] }, state, { now: 0, base: '/' });
};

describe('byPlan', () => {
  it.each(OUTING_PLANS.map(({ duration, mode }) => [duration, mode]))(
    'choisit la variante de la sortie annoncée %s %s',
    (duration, mode) => {
      expect(render(duration, mode)).toBe(`${duration}/${mode}/true`);
    },
  );

  it.each([
    ['', ''],
    ['4j', ''],
  ])('retombe sur le plan par défaut sans annonce complète (%j, %j)', (duration, mode) => {
    expect(render(duration, mode)).toBe(`${DEFAULT_PLAN.duration}/${DEFAULT_PLAN.mode}/false`);
  });
});

describe('planLabel', () => {
  it.each([
    [{ duration: '2h', mode: 'pied' } as const, '2 heures à pied'],
    [{ duration: '4j', mode: 'qrx16' } as const, '4 jours avec QrX16'],
  ])('nomme %j', (plan, label) => {
    expect(planLabel(plan)).toBe(label);
  });
});
