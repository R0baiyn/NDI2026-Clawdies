import { describe, expect, it } from 'vitest';
import { MISSION } from '../../domain/mission';
import { assessRisks, RISK_OUTCOME_LABELS } from '../../domain/risk';
import { initialState, type OutingDuration, type OutingMode } from '../../domain/state';
import { decideRaid } from '../../domain/verdict';
import { unstyled } from '../layout';
import { instantAtLocalHour } from '../clock';
import { renderScreen } from '../segments';
import { OUTING_PLANS, planLabel } from '../plan';
import { hourCell, screen, verdictAt } from './verdict';

/** Heure locale des tests qui ne la font pas varier : le pic de chaleur. */
const HOUR = 14;

function render(duration: OutingDuration | '', mode: OutingMode | '', hour = HOUR) {
  const state = initialState();
  Object.assign(state.outing, { duration, mode });
  return unstyled(renderScreen(screen, state, { now: instantAtLocalHour(hour), base: 'https://h/' }));
}

describe('écran verdict', () => {
  it('est servi sur /verdict', () => {
    expect(screen.path).toBe('/verdict');
  });

  it.each(OUTING_PLANS)('donne le verdict du domaine pour la sortie $duration $mode', (plan) => {
    const text = render(plan.duration, plan.mode);
    const reference = decideRaid(MISSION, plan, HOUR);

    expect(text).toContain(planLabel(plan));
    expect(text).toContain(`Départ à 14 h : ${reference.decision}`);
    for (const reason of reference.reasons) expect(text).toContain(reason);
    for (let hour = 0; hour < 24; hour++) {
      const { decision } = decideRaid(MISSION, plan, hour);
      expect(text).toContain(`${String(hour).padStart(2, '0')} h ${decision}`);
    }
  });

  it.each(OUTING_PLANS)('met les risques en tableau pour $duration $mode', (plan) => {
    const text = render(plan.duration, plan.mode);
    for (const assessment of assessRisks(MISSION, plan, HOUR)) {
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

  it.each(OUTING_PLANS.flatMap((plan) => [0, 6, 14, 18, 23].map((hour) => [plan, hour] as const)))(
    'donne en tête la décision de maintenant du domaine (%j, %i h au Namib) et l’heure utilisée',
    (plan, hour) => {
      const text = render(plan.duration, plan.mode, hour);
      const now = `DÉCISION DE MAINTENANT : à ${String(hour).padStart(2, '0')} h, heure du Namib (UTC+2)`;
      expect(text).toContain(now);
      expect(text.indexOf(now)).toBeLessThan(text.indexOf(unstyled(hourCell(plan, 0))));
      expect(text).toContain(`Départ à ${String(hour).padStart(2, '0')} h : ${decideRaid(MISSION, plan, hour).decision}`);
    },
  );

  it('change de décision avec l’heure locale', () => {
    expect(render('2h', 'pied', 6)).toContain('Départ à 06 h : PARTIR');
    expect(render('2h', 'pied', 14)).toContain('Départ à 14 h : ATTENDRE');
  });

  it('prévient qu’une sortie est en cours et que le verdict vaut pour la suivante', () => {
    const state = initialState();
    state.outing = { active: true, duration: '4j', mode: 'qrx16', startedAt: 0 };
    const text = unstyled(renderScreen(screen, state, { now: 0, base: 'https://h/' }));
    expect(text).toContain('SORTIE EN COURS : 4 jours avec QrX16.');
    expect(text).toContain('vaut pour la prochaine sortie');
    expect(text).toContain('curl -X POST ${B}sortie/retour/');
    expect(render('4j', 'qrx16')).not.toContain('SORTIE EN COURS');
  });
});
