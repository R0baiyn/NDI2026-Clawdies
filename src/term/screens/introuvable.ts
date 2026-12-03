/**
 * Chemin introuvable (`curl ADRESSE/introuvable/`) : « rien ne va plus », sur le ton de la table
 * des risques. Écran ordinaire, utile tel quel : il renvoie vers l'accueil et les écrans du cockpit.
 */
import { duneRule, tone } from '../art';
import { block, frame } from '../layout';
import { baseLine, footer } from '../nav';
import type { TermScreen } from '../segments';

export const screen: TermScreen = {
  path: '/introuvable',
  title: 'Rien ne va plus : chemin introuvable',
  segments: [
    {
      text: block([
        duneRule(),
        ...frame(tone('RIEN NE VA PLUS', 'alert'), [
          'Ce chemin n’existe pas : la bille a quitté la table.',
          'Aucune mise perdue, et le camp n’a pas bougé.',
        ]),
        '',
      ]),
    },
    ...baseLine(),
    {
      text: block([
        'Revenir à la table :',
        'curl $B   # l’accueil : tous les écrans et toutes les actions',
        'curl ${B}verdict/   # partir ou rester ?',
        '',
      ]),
    },
    footer('/introuvable'),
  ],
};
