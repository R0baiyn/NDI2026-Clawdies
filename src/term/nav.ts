/**
 * Morceaux communs des écrans du cockpit : l'adresse du site en variable `B`
 * (les commandes affichées s'écrivent `${B}chemin/`, sans adresse codée en
 * dur) et la ligne de navigation vers les autres écrans.
 */
import { paint, TERM_WIDTH } from './layout';
import { BASE_ADDRESS, type Segment } from './segments';

/** Écrans du cockpit, dans l'ordre de la ligne de navigation. */
export const COCKPIT_PATHS = ['/verdict', '/porte', '/taches', '/statut'] as const;

const BASH_PREFIX = 'B=';
const POWERSHELL_PREFIX = "$B='";

/**
 * En-tête des commandes : la variable `B` à coller d'abord, en bash puis en
 * PowerShell 7 (où `${B}chemin/` s'écrit pareil), avec l'adresse du serveur.
 */
export function baseLine(): Segment[] {
  return [
    { text: 'Collez d’abord l’adresse en variable B (bash, puis PowerShell 7) :\n' + BASH_PREFIX },
    { insert: BASE_ADDRESS, width: TERM_WIDTH - BASH_PREFIX.length },
    { text: `\n${POWERSHELL_PREFIX}` },
    { insert: BASE_ADDRESS, width: TERM_WIDTH - POWERSHELL_PREFIX.length - 1 },
    { text: "'\n\n" },
  ];
}

/** Lien de navigation : l'écran courant en gras, les autres tels qu'on les tape. */
function link(path: string, current: string): string {
  const typed = `${path.slice(1)}/`;
  return path === current ? paint(typed, 'bold') : typed;
}

/** Séparateur, les écrans du cockpit, puis une commande complète pour en ouvrir un. */
export function footer(current: string): Segment {
  const links = COCKPIT_PATHS.map((path) => link(path, current)).join(' ');
  return {
    text: `${'─'.repeat(TERM_WIDTH)}\nÉcrans : ${links}   accueil : curl $B\nOuvrir un écran : curl \${B}taches/   (remplacer taches/ par l’écran voulu)\n`,
  };
}
