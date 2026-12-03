/**
 * Accueil du terminal (`curl ADRESSE`) : nom, propos et commandes, tirées
 * des autres écrans et de la table des actions pour ne jamais se périmer.
 */
import { ACTIONS, type ActionSpec, type ValueSource } from '../../domain/actions';
import { banner } from '../art';
import { block, frame, paint, table, TERM_WIDTH, wrap } from '../layout';
import { BASE_ADDRESS, type TermScreen } from '../segments';

const PURPOSE = [
  "Le cockpit de poche d'un explorateur seul dans le désert du Namib.",
  'Il aide à décider de partir ou non, à vérifier le paquetage, à enchaîner',
  'les tâches, et garde le QG Star Command informé, même épuisé.',
];

const INDENT = '  ';
const PARAM_INDENT = '      ';
const BASE_WIDTH = TERM_WIDTH - 'Adresse : '.length;

/** Chemin tel qu'on le tape après l'adresse : sans `/` initial, avec `/` final. */
const typed = (path: string) => `${path.slice(1)}/`;

function fieldHint(source: ValueSource): string | null {
  if (!('field' in source)) return null;
  if ('values' in source) return `${source.field}=${source.values.join('|')}`;
  if ('min' in source) return `${source.field}=${source.min}..${source.max}`;
  return `${source.field}=(texte, ${source.maxLength} car. max)`;
}

function fieldHints(spec: ActionSpec): string {
  const hints = Object.values(spec.set)
    .map(fieldHint)
    .filter((hint) => hint !== null);
  return hints.join('  ') || '(sans champ : curl -X POST)';
}

function paramLines(spec: ActionSpec): string[] {
  return Object.entries(spec.params).flatMap(([name, values]) =>
    wrap(`{${name}} : ${values.join(', ')}`, TERM_WIDTH - PARAM_INDENT.length).map((line) => PARAM_INDENT + line),
  );
}

/** Écran d'accueil listant `screens` (les autres écrans) et `actions`. */
export function homeScreen(screens: readonly TermScreen[], actions = ACTIONS): TermScreen {
  const screenRows = screens.map((screen) => [typed(screen.path), screen.title]);
  const specs = Object.values(actions);
  const actionRows = table(
    specs.map((spec) => [typed(spec.path), fieldHints(spec)]),
    TERM_WIDTH - INDENT.length,
  );
  const commands = [
    '',
    paint('ÉCRANS', 'bold') + '   curl ADRESSE+CHEMIN',
    ...table([...screenRows, ['api/etat/', 'État partagé, en JSON']], TERM_WIDTH - INDENT.length).map((line) => INDENT + line),
    '',
    paint('ACTIONS', 'bold') + '  curl -d champ=valeur ADRESSE+CHEMIN',
    ...specs.flatMap((spec, index) => [INDENT + actionRows[index], ...paramLines(spec)]),
    '',
    'Chaque chemin finit par « / ». Mêmes données que le site web.',
  ];
  return {
    path: '/',
    title: 'Accueil',
    segments: [
      { text: block(banner()) },
      { text: block(frame('NAMIB 121 · cockpit de poche', PURPOSE)) },
      { text: 'Adresse : ' },
      { insert: BASE_ADDRESS, width: BASE_WIDTH },
      { text: `\n${block(commands)}` },
    ],
  };
}
