/**
 * Porte de sortie (`curl ADRESSE/porte/`) : « ai-je tout pris ? » pour la
 * sortie annoncée, une ligne verte ou rouge par équipement (`checkGate`).
 */
import { checkGate, type GateLine } from '../../domain/gate';
import { MISSION } from '../../domain/mission';
import type { OutingPlan } from '../../domain/risk';
import { block, frame, padEnd, paint, TERM_WIDTH, wrap } from '../layout';
import { baseLine, footer } from '../nav';
import { ANNOUNCE_HELP, byPlan, planLabel } from '../plan';
import type { TermScreen } from '../segments';

const LABEL_WIDTH = 20;
/** Colonnes laissées à la raison dans le cadre : bords, marque et libellé ôtés. */
const REASON_WIDTH = TERM_WIDTH - 4 - 2 - LABEL_WIDTH - 1;
const REASON_INDENT = ' '.repeat(2 + LABEL_WIDTH + 1);

/** Ligne verte, ou rouge avec sa raison repliée sous le libellé. */
export function gateLines(line: GateLine): string[] {
  if (line.reason === null) return [`${paint('✔', 'green')} ${padEnd(line.label, LABEL_WIDTH)} ${paint('OK', 'green')}`];
  const [first = '', ...rest] = wrap(line.reason, REASON_WIDTH);
  return [
    `${paint('✘', 'red')} ${padEnd(line.label, LABEL_WIDTH)} ${paint(first, 'red')}`,
    ...rest.map((text) => REASON_INDENT + paint(text, 'red')),
  ];
}

function gate(plan: OutingPlan, announced: boolean): string {
  const check = checkGate(MISSION, plan);
  const missing = check.lines.filter((line) => !line.ok).length;
  const title = `PORTE DE SORTIE · ${planLabel(plan)}${announced ? '' : ' (aucune sortie annoncée)'}`;
  const plural = missing > 1 ? 's' : '';
  const outcome = check.blocked
    ? paint(`DÉPART BLOQUÉ : ${missing} ligne${plural} rouge${plural}.`, 'red')
    : paint('DÉPART POSSIBLE : tout est pris.', 'green');
  return block([...frame(title, check.lines.flatMap(gateLines)), outcome, '']);
}

export const screen: TermScreen = {
  path: '/porte',
  title: 'Porte de sortie : le paquetage',
  segments: [byPlan(gate), ...baseLine(), { text: block(ANNOUNCE_HELP) }, footer('/porte')],
};
