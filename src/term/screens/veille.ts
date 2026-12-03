/**
 * Veille (`curl ADRESSE/veille/`) : le robot mule QrX16 traverse les dunes
 * pendant que le soleil se lève, en moins de 8 secondes. Seul écran animé :
 * la racine et les écrans du cockpit répondent sans attendre.
 */
import { MISSION } from '../../domain/mission';
import { duneRule, ROBOT_TRAVEL, scene, SUN_RISE, tone } from '../art';
import { block, gauge, paint } from '../layout';
import { baseLine, footer } from '../nav';
import type { TermScreen } from '../segments';

export const FRAME_COUNT = 32;
export const FRAME_DELAY_MS = 150;

const PROGRESS_WIDTH = 24;

/** Images de la traversée : QrX16 va de gauche à droite, le soleil passe de couché à levé. */
export function veilleFrames(count = FRAME_COUNT): string[] {
  return Array.from({ length: count }, (_, index) => {
    const progress = index / (count - 1);
    const rows = scene({ sunRow: Math.round(SUN_RISE * (1 - progress)), robotX: Math.round(ROBOT_TRAVEL * progress) });
    const caption = `QrX16 traverse les dunes au lever du jour  ${gauge(index, count - 1, PROGRESS_WIDTH)}`;
    return `${rows.join('\n')}\n${caption}\n`;
  });
}

const mule = MISSION.robots.find((robot) => robot.id === 'QrX16');

export const screen: TermScreen = {
  path: '/veille',
  title: `Veille : QrX16 au lever du jour (animation de ${(FRAME_COUNT * FRAME_DELAY_MS) / 1000} s)`,
  animation: { delayMs: FRAME_DELAY_MS, frames: veilleFrames() },
  segments: [
    {
      text: block([
        duneRule(),
        `${paint('VEILLE', 'bold')} · le robot mule rentre à l'aube`,
        '',
        tone('QrX16 a traversé les dunes : le camp est en vue.', 'ocre'),
        `${mule?.id ?? 'QrX16'}, ${mule?.role.toLowerCase() ?? ''} (batterie ${mule?.battery ?? 0} %)`,
        `Ce chemin est le seul animé (${(FRAME_COUNT * FRAME_DELAY_MS) / 1000} s) ; les autres répondent tout de suite.`,
        '',
      ]),
    },
    ...baseLine(),
    { text: block(['Rejouer la traversée :', '  curl ${B}veille/', 'Voir ce que le QG lit :', '  curl ${B}statut/', '']) },
    footer('/veille'),
  ],
};
