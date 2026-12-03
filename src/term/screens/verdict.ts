/**
 * Verdict de raid (`curl ADRESSE/verdict/`) pour la sortie annoncée :
 * décision, raisons, prochaine fenêtre et risques en tableau (`decideRaid`,
 * `assessRisks`) : d'abord la décision de maintenant, à l'heure du Namib
 * (une variante par heure locale, D-022), puis la décision pour chaque heure de départ.
 */
import { MISSION } from '../../domain/mission';
import { assessRisks, RISK_OUTCOME_LABELS, type OutingPlan } from '../../domain/risk';
import { decideRaid, type RaidDecision } from '../../domain/verdict';
import { duneRule } from '../art';
import { block, frame, paint, table, TERM_WIDTH, wrap, type Color } from '../layout';
import { byLocalHour, hourText } from '../clock';
import { baseLine, footer } from '../nav';
import { ANNOUNCE_HELP, byOuting, byPlan, planLabel, RETURN_COMMAND } from '../plan';
import type { TermScreen } from '../segments';

const HOURS_PER_COLUMN = 8;
const FACTORS_SHOWN = 2;

const DECISION_COLORS: Readonly<Record<RaidDecision, Color>> = { PARTIR: 'green', ATTENDRE: 'yellow', RENTRER: 'red' };

const percent = (probability: number) => `${Math.round(probability * 100)} %`;

function detail(plan: OutingPlan, hour: number): string[] {
  const verdict = decideRaid(MISSION, plan, hour);
  const window = verdict.nextWindow === null ? 'aucune dans les 24 h' : `départ possible à ${hourText(verdict.nextWindow)}`;
  return [
    `Départ à ${hourText(hour)} : ${paint(verdict.decision, DECISION_COLORS[verdict.decision])}  (risque d'incident ${percent(verdict.risk)})`,
    ...verdict.reasons.flatMap((reason) => wrap(`- ${reason}`, TERM_WIDTH - 4)),
    `Prochaine fenêtre : ${window}`,
  ];
}

function riskTable(plan: OutingPlan, hour: number): string[] {
  const rows = assessRisks(MISSION, plan, hour).map((assessment) => [
    RISK_OUTCOME_LABELS[assessment.outcome],
    percent(assessment.probability).padStart(5),
    [...assessment.factors]
      .sort((a, b) => b.weight - a.weight)
      .slice(0, FACTORS_SHOWN)
      .map((factor) => factor.label)
      .join(', '),
  ]);
  return table([['Issue', 'Proba', 'Facteurs principaux'], ...rows]);
}

/** Case du tableau pour un départ à `hour` : décision et risque. */
export function hourCell(plan: OutingPlan, hour: number): string {
  const { decision, risk } = decideRaid(MISSION, plan, hour);
  return `${hourText(hour)} ${paint(decision.padEnd(8), DECISION_COLORS[decision])} ${percent(risk).padStart(5)}`;
}

function hourGrid(plan: OutingPlan): string[] {
  const cells = Array.from({ length: 24 }, (_, hour) => hourCell(plan, hour));
  return Array.from({ length: HOURS_PER_COLUMN }, (_, row) =>
    [0, 1, 2].map((column) => cells[column * HOURS_PER_COLUMN + row]).join('   '),
  );
}

/** Verdict détaillé et risques pour un départ à `hour` : une variante par heure, prête pour le segment d'heure locale (D-022). */
export function verdictAt(plan: OutingPlan, hour: number): string[] {
  return [
    ...frame(`Détail pour un départ à ${hourText(hour)}`, detail(plan, hour)),
    '',
    paint(`RISQUES POUR UN DÉPART À ${hourText(hour)}`, 'bold'),
    ...riskTable(plan, hour),
  ];
}

/** Décision de maintenant pour `plan` quand il est `hour` h au Namib : celle que le web donne à la même heure. */
export function verdictNow(plan: OutingPlan, hour: number): string[] {
  return [paint(`DÉCISION DE MAINTENANT : à ${hourText(hour)}, heure du Namib (UTC+2)`, 'bold'), ...verdictAt(plan, hour), ''];
}

const gridLines = (plan: OutingPlan) =>
  block(['Décision selon l’heure du DÉPART, à l’heure du Namib (UTC+2) :', '', ...hourGrid(plan), '']);

const readyHeading = (plan: OutingPlan, announced: boolean) =>
  block([`Sortie : ${planLabel(plan)}${announced ? '' : ' (aucune sortie annoncée)'}`, '']);

/** Déjà dehors : le verdict ne vaut plus que pour la prochaine sortie. */
const outsideHeading = (plan: OutingPlan) =>
  block([
    paint(`SORTIE EN COURS : ${planLabel(plan)}.`, 'yellow'),
    'Le verdict ci-dessous vaut pour la prochaine sortie.',
    RETURN_COMMAND,
    '',
  ]);

export const screen: TermScreen = {
  path: '/verdict',
  title: 'Verdict de raid : partir ou non',
  segments: [
    { text: `${duneRule()}
${paint('VERDICT DE RAID', 'bold')} · partir ou non ?

` },
    ...baseLine(),
    byOuting(outsideHeading, readyHeading),
    byPlan((plan) => [byLocalHour((hour) => block(verdictNow(plan, hour)))]),
    byPlan(gridLines),
    byOuting(() => '', () => block(ANNOUNCE_HELP)),
    footer('/verdict'),
  ],
};
