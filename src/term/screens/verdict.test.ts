import { describe, expect, it } from 'vitest';
import { MISSION } from '../../domain/mission';
import { assessRisks, RISK_OUTCOME_LABELS } from '../../domain/risk';
import { initialState, OUTING_DURATIONS, OUTING_MODES, type OutingDuration, type OutingMode } from '../../domain/state';
import { decideRaid } from '../../domain/verdict';
import { unstyled } from '../layout';
import { renderScreen } from '../segments';
import { planLabel } from '../plan';
import { hourCell, REFERENCE_HOUR, screen, verdictAt } from './verdict';

function render(duration: OutingDuration | '', mode: OutingMode | '') {
  const state = initialState();
  Object.assign(state.outing, { duration, mode });
  return unstyled(renderScreen(screen, state, { now: 0, base: 'https://h/' }));
}

const plans = OUTING_DURATIONS.flatMap((duration) => OUTING_MODES.map((mode) => ({ duration, mode })));

describe('écran verdict', () => {
  it('est servi sur /verdict', () => {
    expect(screen.path).toBe('/verdict');
  });

  it.each(plans)('donne le verdict du domaine pour la sortie $duration $mode', (plan) => {
    const text = render(plan.duration, plan.mode);
    const reference = decideRaid(MISSION, plan, REFERENCE_HOUR);

    expect(text).toContain(planLabel(plan));
    expect(text).toContain(`Départ à 14 h : ${reference.decision}`);
    for (const reason of reference.reasons) expect(text).toContain(reason);
    for (let hour = 0; hour < 24; hour++) {
      const { decision } = decideRaid(MISSION, plan, hour);
      expect(text).toContain(`${String(hour).padStart(2, '0')} h ${decision}`);
    }
  });

  it.each(plans)('met les risques en tableau pour $duration $mode', (plan) => {
    const text = render(plan.duration, plan.mode);
    for (const assessment of assessRisks(MISSION, plan, REFERENCE_HOUR)) {
      expect(text).toMatch(new RegExp(`${RISK_OUTCOME_LABELS[assessment.outcome]} +${Math.round(assessment.probability * 100)} %`));
    }
  });

  it.each([
    [{ duration: '2h', mode: 'pied' } as const, 'Prochaine fenêtre : départ possible à 18 h'],
    [{ duration: '4j', mode: 'pied' } as const, 'Prochaine fenêtre : aucune dans les 24 h'],
  ])('annonce la prochaine fenêtre (%j)', (plan, text) => {
    expect(render(plan.duration, plan.mode)).toContain(text);
  });

  it('montre un départ de 2 heures à pied tant qu’aucune sortie n’est annoncée', () => {
    expect(render('', '')).toContain('2 heures à pied (aucune sortie annoncée)');
  });

  it.each([0, 6, 18, 23])('prépare le verdict d’un départ à %i h', (hour) => {
    const plan = { duration: '2h', mode: 'pied' } as const;
    const text = unstyled(verdictAt(plan, hour).join('\n'));
    expect(text).toContain(`Départ à ${String(hour).padStart(2, '0')} h : ${decideRaid(MISSION, plan, hour).decision}`);
  });

  it('donne la décision par heure avant le détail, à l’heure du Namib', () => {
    const text = render('2h', 'pied');
    expect(text.indexOf(unstyled(hourCell({ duration: '2h', mode: 'pied' }, 0)))).toBeLessThan(text.indexOf('Détail pour un départ'));
    expect(text).toContain('UTC+2');
    expect(text).toContain('pas l’heure actuelle');
  });
});
