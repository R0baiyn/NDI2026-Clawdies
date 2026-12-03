/**
 * Écran de repli de la coque quand l'ancre de l'adresse ne désigne aucun écran : « rien ne va
 * plus », sur le ton de la table des risques. Ce n'est pas un `UiScreen` (pas d'export `screen`) :
 * la coque ne le liste donc pas dans les onglets, elle l'appelle elle-même.
 */
import { h, type UiScreen } from '../screen';
import '../styles/introuvable.css';

export const NOT_FOUND_TITLE = 'Rien ne va plus';

/** Écrit le repli dans `root` ; `home`, le premier écran, offre le chemin du retour. */
export function renderNotFound(root: HTMLElement, home?: Pick<UiScreen, 'id' | 'label'>): void {
  root.append(
    h('p', { class: 'introuvable__chip', 'aria-hidden': 'true' }, '0'),
    h('p', {}, 'Écran introuvable : la bille a quitté la table. Aucune mise perdue, le camp, lui, n’a pas bougé.'),
  );
  if (home) root.append(h('p', {}, h('a', { href: `#${home.id}` }, `Revenir à l’écran « ${home.label} »`)));
}
