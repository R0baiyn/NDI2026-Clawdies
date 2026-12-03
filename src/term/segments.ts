/**
 * Écran terminal = liste de segments pré-rendus (D-014, point 3). À la
 * construction, chaque écran devient des données de `dist/term.json` ; à
 * chaque requête, `server/index.php` choisit et concatène les segments selon
 * l'état, exactement comme `renderScreen` ici (le test du serveur les compare).
 *
 * Une clé d'état est un chemin pointé (`outing.active`, `tasksDone.citerne`).
 */

/** Texte déjà mis en page, ou d'autres segments à rendre. */
export type Variant = string | readonly Segment[];

/** Palier : `show` s'applique dès que la valeur atteint `atLeast`. */
export interface Step {
  readonly atLeast: number;
  readonly show: Variant;
}

export type Segment =
  /** Texte fixe. */
  | { readonly text: string }
  /** Variante selon la valeur d'une clé (`true`, `false`, `null`, nombre ou texte). */
  | { readonly match: string; readonly cases: Readonly<Record<string, Variant>>; readonly otherwise: Variant }
  /** Variante du dernier palier atteint par une clé numérique ; `otherwise` sinon. */
  | { readonly range: string; readonly steps: readonly Step[]; readonly otherwise: Variant }
  /** Comme `range`, sur l'âge en millisecondes d'une heure de l'état. */
  | { readonly age: string; readonly steps: readonly Step[]; readonly otherwise: Variant }
  /** Variante du premier identifiant (ordre de `cases`) dont `<first>.<id>` vaut `equals`. */
  | {
      readonly first: string;
      readonly equals: boolean | number | string | null;
      readonly cases: Readonly<Record<string, Variant>>;
      readonly otherwise: Variant;
    }
  /**
   * Variante de l'heure locale (0 à 23) à l'instant du rendu, au décalage entier
   * `utcOffset` heures (D-022) ; une heure sans variante ne rend rien.
   */
  | { readonly hours: readonly Variant[]; readonly utcOffset: number }
  /** Valeur d'une clé (ou l'adresse de base `@base`), nettoyée, coupée à `width` et complétée si `pad`. */
  | { readonly insert: string; readonly width: number; readonly pad?: boolean };

export interface Animation {
  readonly delayMs: number;
  /** Images jouées avant l'écran, chacune après un effacement. */
  readonly frames: readonly string[];
}

export interface TermScreen {
  /** Chemin de l'écran : `/` pour l'accueil, `/verdict` sinon. */
  readonly path: string;
  readonly title: string;
  readonly segments: readonly Segment[];
  readonly animation?: Animation;
}

export interface RenderContext {
  /** Heure de la requête, en millisecondes Unix. */
  readonly now: number;
  /** Adresse de base du site, terminée par `/`. */
  readonly base: string;
}

export const BASE_ADDRESS = '@base';
export const ANIMATION_MAX_MS = 8000;
/** Curseur en haut à gauche, puis écran effacé. */
export const CLEAR = '\u001b[H\u001b[2J';

/** Tout ce qui sort des caractères latins imprimables d'une colonne devient `?`. */
const UNPRINTABLE = /[^\x20-\x7e\xa0-\u024f]/gu;

/** Valeur à la clé pointée `key`, `null` si le chemin n'existe pas. */
function lookup(state: unknown, key: string): unknown {
  let value = state;
  for (const part of key.split('.')) {
    if (typeof value !== 'object' || value === null || !Object.hasOwn(value, part)) return null;
    value = (value as Record<string, unknown>)[part];
  }
  return value;
}

/** Texte d'une valeur d'état : un texte tel quel, le reste en JSON (`true`, `null`, `42`). */
function scalarText(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value ?? null);
}

function pickStep(value: unknown, steps: readonly Step[], otherwise: Variant): Variant {
  if (typeof value !== 'number') return otherwise;
  let chosen = otherwise;
  for (const step of steps) {
    if (value >= step.atLeast) chosen = step.show;
  }
  return chosen;
}

const HOUR_MS = 3_600_000;

/** Heure (0 à 23) à l'instant `now`, au décalage `utcOffset` heures. */
export function localHourAt(now: number, utcOffset: number): number {
  return (((Math.floor(now / HOUR_MS) + utcOffset) % 24) + 24) % 24;
}

function insertText(value: unknown, width: number, pad: boolean): string {
  const text = value === null ? '' : scalarText(value);
  const chars = [...text.replaceAll(UNPRINTABLE, '?')].slice(0, width);
  return chars.join('') + (pad ? ' '.repeat(width - chars.length) : '');
}

function pick(segment: Segment, state: unknown, context: RenderContext): Variant {
  if ('text' in segment) return segment.text;
  if ('match' in segment) {
    const key = scalarText(lookup(state, segment.match));
    return Object.hasOwn(segment.cases, key) ? segment.cases[key] : segment.otherwise;
  }
  if ('range' in segment) return pickStep(lookup(state, segment.range), segment.steps, segment.otherwise);
  if ('age' in segment) {
    const at = lookup(state, segment.age);
    return pickStep(typeof at === 'number' ? context.now - at : null, segment.steps, segment.otherwise);
  }
  if ('first' in segment) {
    const found = Object.keys(segment.cases).find((id) => lookup(state, `${segment.first}.${id}`) === segment.equals);
    return found === undefined ? segment.otherwise : segment.cases[found];
  }
  if ('hours' in segment) return segment.hours[localHourAt(context.now, segment.utcOffset)] ?? '';
  const value = segment.insert === BASE_ADDRESS ? context.base : lookup(state, segment.insert);
  return insertText(value, segment.width, segment.pad ?? false);
}

function renderSegments(segments: readonly Segment[], state: unknown, context: RenderContext): string {
  return segments
    .map((segment) => {
      const variant = pick(segment, state, context);
      return typeof variant === 'string' ? variant : renderSegments(variant, state, context);
    })
    .join('');
}

/** Réponse complète d'un écran : images d'animation (8 s au plus), puis l'écran rendu pour cet état. */
export function renderScreen(screen: TermScreen, state: unknown, context: RenderContext): string {
  const body = renderSegments(screen.segments, state, context);
  const { delayMs = 1, frames = [] } = screen.animation ?? {};
  const played = frames.slice(0, Math.floor(ANIMATION_MAX_MS / Math.max(1, delayMs)));
  return played.length === 0 ? body : `${played.map((image) => CLEAR + image).join('')}${CLEAR}${body}`;
}

function variantsOf(segment: Segment): readonly Variant[] {
  if ('match' in segment || 'first' in segment) return [...Object.values(segment.cases), segment.otherwise];
  if ('range' in segment || 'age' in segment) return [...segment.steps.map((step) => step.show), segment.otherwise];
  return [];
}

/**
 * `segment` tel quel, ou le texte qu'il rend toujours quand toutes ses
 * variantes sont ce même texte : un pré-rendu plus léger, au rendu identique.
 */
export function collapse(segment: Segment): Variant {
  const [first, ...others] = variantsOf(segment);
  return typeof first === 'string' && others.every((variant) => variant === first) ? first : [segment];
}
