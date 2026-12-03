/**
 * Morceaux communs des écrans du cockpit : l'adresse du site en variable `B`
 * (les commandes affichées s'écrivent `${B}chemin/`, sans adresse codée en
 * dur) et la ligne de navigation vers les autres écrans.
 */
import { paint, TERM_WIDTH } from './layout';
import { BASE_ADDRESS, type Segment } from './segments';

/** Écrans du cockpit, dans l'ordre de la ligne de navigation. */
export const COCKPIT_PATHS = ['/verdict', '/porte', '/taches', '/statut'] as const;

const BASE_PREFIX = 'B=';

/** Ligne `B=<adresse>` à coller dans le terminal (bash) avant les commandes de l'écran. */
export function baseLine(): Segment[] {
  return [{ text: BASE_PREFIX }, { insert: BASE_ADDRESS, width: TERM_WIDTH - BASE_PREFIX.length }, { text: '\n' }];
}

/** Lien de navigation : l'écran courant en gras, les autres tels qu'on les tape. */
function link(path: string, current: string): string {
  const typed = `${path.slice(1)}/`;
  return path === current ? paint(typed, 'bold') : typed;
}

/** Séparateur, puis les écrans du cockpit et l'accueil. */
export function footer(current: string): Segment {
  const links = COCKPIT_PATHS.map((path) => link(path, current)).join(' ');
  return { text: `${'─'.repeat(TERM_WIDTH)}\nÉcrans : curl \${B}${links}  (accueil : curl $B)\n` };
}
