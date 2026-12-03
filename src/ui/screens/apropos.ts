/** À propos : le projet, l'équipe, les cinq défis et où les voir dans l'app, les commandes `curl` à essayer. */
import { h, type UiScreen } from '../screen';
import '../styles/apropos.css';

export const TEAM = ['Stéban', 'Dimitri', 'Lucie', 'Alexis', 'Robin'] as const;

interface Challenge {
  readonly name: string;
  readonly where: string;
  /** Écran de l'app à ouvrir, quand il y en a un. */
  readonly screen?: { readonly id: string; readonly label: string };
}

export const CHALLENGES: readonly Challenge[] = [
  {
    name: 'CGI : All in sur l’expérience utilisateur',
    where: 'La table des risques : une roulette aux vrais risques, puis une main de cartes contre un croupier qui bluffe. Aucun argent réel.',
    screen: { id: 'casino', label: 'Table des risques' },
  },
  {
    name: 'Capgemini : Casse-site',
    where: 'Un casse-briques de 30 secondes dont les briques sont les données du jour.',
    screen: { id: 'reflexes', label: 'Réflexes' },
  },
  {
    name: 'CESI : faire revenir une mascotte d’antan',
    where: 'Toktok, un ténébrion du Namib, en bas à gauche de chaque écran : un clic ouvre ses réglages (muet, discret ou bavard, mode Clippy).',
  },
  {
    name: 'Othila : curl-moi ça',
    where: 'La console de Star Command : les mêmes écrans en texte, plus bas.',
  },
  {
    name: 'Toyota : Développez façon TPS',
    where: 'Dans le dépôt GitHub : contrôles automatiques à chaque PR, qualité et couverture mesurées, commits réguliers toute la nuit.',
  },
];

/** Adresse du site, de la page courante jusqu'au dossier (sans l'ancre ni `app.html`). */
export function siteAddress(location: Pick<Location, 'href'>): string {
  return new URL('./', location.href).href;
}

export function curlCommands(address: string): string[] {
  return [
    `curl -sL ${address}`,
    `curl ${address}verdict/`,
    `curl ${address}porte/`,
    `curl ${address}taches/`,
    `curl ${address}statut/`,
    `curl -X POST ${address}taches/panneaux/fait/`,
    `curl -d "texte=Bonjour QG" ${address}qg/message/`,
  ];
}

const section = (id: string, title: string, detail: boolean, ...content: (Node | string)[]): HTMLElement =>
  h(
    'section',
    { class: 'apropos__section', 'aria-labelledby': id, ...(detail ? { 'data-detail': '' } : {}) },
    h('h2', { id, class: 'apropos__heading' }, title),
    ...content,
  );

function challengeItem({ name, where, screen }: Challenge): HTMLElement {
  const text = h('p', {}, where);
  const item = h('li', {}, h('span', { class: 'apropos__challenge-name' }, name), text);
  if (screen) item.append(h('a', { href: `#${screen.id}` }, `Ouvrir « ${screen.label} »`));
  return item;
}

export const screen: UiScreen = {
  id: 'apropos',
  label: 'À propos',
  order: 100,
  mount(root) {
    root.append(
      section(
        'apropos-projet',
        'Le projet',
        false,
        h('p', {}, 'Namib 121 est le cockpit de poche d’un explorateur seul dans le désert du Namib : il l’aide à décider de partir ou non, à vérifier son paquetage, à enchaîner ses tâches et à rester suivi par le QG Star Command, même épuisé.'),
        h('p', {}, 'Sujet de la Nuit de l’Info 2018 (« l’assistance numérique d’un explorateur en conditions extrêmes »), rejoué pour la 20e édition.'),
      ),
      section('apropos-equipe', 'L’équipe', true, h('p', {}, `Clawdies : ${TEAM.join(', ')}.`)),
      section('apropos-defis', 'Les cinq défis', true, h('ul', { class: 'apropos__challenges' }, ...CHALLENGES.map(challengeItem))),
      section(
        'apropos-curl',
        'À essayer avec curl',
        true,
        h('p', {}, 'Mêmes données que ce site, en texte de 80 colonnes, sans compte ni mot de passe :'),
        h('pre', { class: 'apropos__commands' }, h('code', {}, curlCommands(siteAddress(location)).join('\n'))),
        h('p', {}, 'Les deux dernières commandes modifient l’état partagé : le site web les voit aussi.'),
      ),
    );
    return () => undefined;
  },
};
