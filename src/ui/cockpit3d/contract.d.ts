/**
 * Contrat du cockpit 3D (D-031, D-032, D-033), partagé par trois plans menés en parallèle :
 * S026 (la scène three.js), S027 (les instruments) et S028 (le pilotage).
 *
 * Idée directrice : un instrument est une **donnée** (des pièces) et des **fonctions pures**
 * (la pose de ses pièces pour une valeur). Seule la scène touche à three : elle fabrique les
 * pièces, les pose, et dit sur quelle commande on a cliqué. Tout le reste se teste sans WebGL.
 *
 * Le cockpit se vit en première personne (D-032) : l'affichage d'un appareil est une **donnée**
 * (`DisplayContent`) que la scène dessine sur l'écran de l'appareil, dans la scène 3D. Aucun
 * HTML n'est plaqué par-dessus le canevas.
 *
 * Repère du tableau de bord, en mètres : origine au centre de la planche, `x` vers la droite,
 * `y` vers le haut, `z` vers le pilote. La planche utile va de -0,8 à 0,8 en `x` et de -0,25 à
 * 0,25 en `y` ; la scène l'incline et la place dans la cabine. Angles en radians.
 *
 * Ce fichier appartient à S026 : pour le changer, passer par l'orchestrateur.
 */

export type Vec3 = readonly [x: number, y: number, z: number];

/**
 * Tracé imprimé sur une face (cadran, étiquette). Coordonnées de -1 à 1, `y` vers le haut ; angle 0 en haut, sens horaire.
 * Sur un `disc`, tout se mesure en fractions du rayon. Sur une `box`, `x` couvre la largeur et `y` la hauteur ;
 * rayons, épaisseurs et tailles de texte se mesurent sur le plus petit côté (la demi-hauteur d'une plaque large).
 */
export type FaceMark =
  | { readonly kind: 'arc'; readonly radius: number; readonly from: number; readonly to: number; readonly width: number; readonly color: string }
  | { readonly kind: 'tick'; readonly angle: number; readonly inner: number; readonly outer: number; readonly width: number; readonly color: string }
  | { readonly kind: 'text'; readonly text: string; readonly x: number; readonly y: number; readonly size: number; readonly color: string };

/**
 * Forme élémentaire, centrée sur son origine. Un cylindre, un anneau et un disque ont leur axe sur `z` ;
 * un cône garde celui de three, pointe vers +y. La face imprimée d'un disque, comme celle d'une boîte, regarde +z.
 */
export type PartShape =
  | { readonly kind: 'box'; readonly size: Vec3 }
  | { readonly kind: 'cylinder'; readonly radius: number; readonly depth: number }
  | { readonly kind: 'ring'; readonly inner: number; readonly outer: number; readonly depth: number }
  | { readonly kind: 'disc'; readonly radius: number }
  | { readonly kind: 'sphere'; readonly radius: number }
  | { readonly kind: 'cone'; readonly radius: number; readonly height: number };

/** Aspect d'une pièce : `lit` éclaire par elle-même (voyant, aiguille de nuit), `glass` est transparent. */
export interface PartMaterial {
  readonly color: string;
  readonly finish: 'matte' | 'metal' | 'glass' | 'lit';
  /** Tracé imprimé sur la face avant (pièces `disc` et `box`). */
  readonly face?: readonly FaceMark[];
}

export interface PartSpec {
  /** Nom unique dans l'instrument ; c'est la clé de `InstrumentPose`. */
  readonly name: string;
  readonly shape: PartShape;
  /** Position et rotation au repos, dans le repère de l'instrument. */
  readonly position?: Vec3;
  readonly rotation?: Vec3;
  readonly material: PartMaterial;
  /** Identifiant de la commande déclenchée par un clic sur cette pièce (voir `Control`). */
  readonly control?: string;
}

/**
 * Ce qui bouge sur une pièce ; tout champ absent reste au repos. `position` et `rotation` sont absolues dans le
 * repère de l'instrument (elles remplacent le repos, sans s'y ajouter) ; `rotation[2]` tourne dans le sens de three
 * (antihoraire vu de face).
 */
export interface PartPose {
  readonly position?: Vec3;
  readonly rotation?: Vec3;
  /** Intensité lumineuse de 0 à 1 (voyant, rétroéclairage). */
  readonly glow?: number;
  readonly color?: string;
  readonly hidden?: boolean;
}

export type InstrumentPose = Readonly<Record<string, PartPose>>;

export interface InstrumentSpec {
  readonly id: string;
  /** Nom lu à l'écran et par les lecteurs d'écran (« Risque d'incident »). */
  readonly label: string;
  /** Place et orientation sur le tableau de bord. */
  readonly position: Vec3;
  readonly rotation?: Vec3;
  readonly parts: readonly PartSpec[];
}

/** Commande d'un instrument : le pendant accessible d'une pièce cliquable. */
export interface Control {
  readonly id: string;
  readonly label: string;
  readonly kind: 'button' | 'toggle' | 'selector';
}

/** Un instrument complet : `V` est la valeur qu'il montre. */
export interface Instrument<V> {
  readonly spec: InstrumentSpec;
  readonly controls: readonly Control[];
  /** Pose des pièces pour cette valeur (aiguille, voyant, levier). Pure. */
  pose(value: V): InstrumentPose;
  /** La même valeur en une phrase, pour les lecteurs d'écran. Pure. */
  describe(value: V): string;
}

/** Écran d'un appareil du tableau de bord : la scène y dessine un `DisplayContent` (canevas en texture). */
export interface DisplaySlot {
  readonly id: string;
  /** Nom de l'appareil, lu par les lecteurs d'écran (« Carnet de tâches »). */
  readonly label: string;
  /** Centre et orientation de l'écran sur le tableau de bord. */
  readonly position: Vec3;
  readonly rotation?: Vec3;
  /** Largeur et hauteur en mètres. */
  readonly size: readonly [width: number, height: number];
}

/** Ton d'une ligne d'écran ; un ton porteur de sens est toujours doublé d'un mot dans le texte. */
export type DisplayTone = 'normal' | 'dim' | 'ok' | 'warn' | 'alert';

/** Une ligne d'écran. La scène empile les lignes de haut en bas et replie les textes aux mots. */
export type DisplayLine =
  | { readonly kind: 'text'; readonly text: string; readonly size?: 'small' | 'body' | 'title' | 'huge'; readonly tone?: DisplayTone; readonly align?: 'left' | 'center' | 'right' }
  /** Barre de niveau : `ratio` de 0 à 1, `text` est la valeur écrite au bout (« 62 % »). */
  | { readonly kind: 'meter'; readonly label: string; readonly ratio: number; readonly text: string; readonly tone?: DisplayTone }
  /** Tracé (carte du raid) : points de 0 à 1, `y` vers le haut ; `marks` sont des repères nommés. `height` en fraction de la hauteur de l'écran. */
  | { readonly kind: 'plot'; readonly height: number; readonly path: readonly (readonly [x: number, y: number])[]; readonly marks?: readonly { readonly x: number; readonly y: number; readonly label: string; readonly tone?: DisplayTone }[] }
  | { readonly kind: 'rule' }
  /** Bouton dessiné sur l'écran : un clic dessus appelle `onPress(écran, control)`. `active` le montre enfoncé. */
  | { readonly kind: 'button'; readonly control: string; readonly label: string; readonly tone?: DisplayTone; readonly active?: boolean };

/** Ce qu'un écran montre. Pur : même contenu, même image. Ce qui dépasse de l'écran est coupé. */
export interface DisplayContent {
  readonly title: string;
  readonly lines: readonly DisplayLine[];
}

export interface StageOptions {
  readonly host: HTMLElement;
  readonly instruments: readonly InstrumentSpec[];
  readonly displays: readonly DisplaySlot[];
  /** Heure courante, en millisecondes Unix. */
  readonly now: () => number;
  readonly reducedMotion: boolean;
  /**
   * Un clic (ou un appui tactile) sur une pièce qui porte une commande, ou sur un bouton
   * dessiné sur un écran : `target` est l'identifiant de l'instrument ou de l'écran.
   */
  readonly onPress: (target: string, control: string) => void;
}

export interface Stage {
  setPose(instrument: string, pose: InstrumentPose): void;
  /** Redessine l'écran `display` ; un contenu identique au précédent ne redessine rien. */
  setDisplay(display: string, content: DisplayContent): void;
  /** Met en avant un instrument ou un écran, ou une de ses commandes (survol, focus clavier) ; `null` retire la mise en avant. */
  highlight(target: string | null, control?: string): void;
  /** Tourne la tête vers un instrument ou un écran ; `null` rend le regard à la souris. */
  lookAt(target: string | null): void;
  /** Tout libérer : boucle, écouteurs, contexte WebGL. */
  destroy(): void;
}

/** Rend `null` quand WebGL manque : le pilotage garde alors le poste à panneaux. */
export type StageFactory = (options: StageOptions) => Stage | null;
