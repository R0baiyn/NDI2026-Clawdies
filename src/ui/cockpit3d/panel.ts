/**
 * La planche de bord de Namib 121 : quels instruments, où, et où s'encastrent les écrans de texte.
 * Tout est dans le repère du contrat (`contract.d.ts`) : origine au centre, `x` à droite, `y` en
 * haut, planche utile de -0,8 à 0,8 en `x` et de -0,25 à 0,25 en `y`, mètres.
 *
 *   haut  : jauges du camp · voyants du verdict · risque · compas · silence radio · voyants du QG · porte
 *   milieu: écrans de texte (tâches à gauche, verdict au centre, porte et QG à droite)
 *   bas   : commandes sous le verdict (durée, mode, SOS)
 *
 * Les seuils, les zones et les libellés viennent de `src/domain/` et des calculs de S025 ; rien
 * n'est inventé ici.
 */
import { GAUGE_FULL, GAUGE_IDS, type GaugeId } from '../../domain/camp';
import { OUTING_DURATIONS, OUTING_MODES, type OutingDuration, type OutingMode } from '../../domain/state';
import { RAID_DECISIONS, type RaidDecision } from '../../domain/verdict';
import type { HqStatus } from '../../domain/vigilance';
import { GAUGE_LABELS, GAUGE_ZONES } from '../gauge';
import type { Bearing } from '../instruments/compass';
import type { LampState } from '../instruments/lamp';
import { DURATION_LABELS, MODE_LABELS } from '../screens/porte';
import { SILENCE_MAX_MIN, SILENCE_ZONES, STATUS_LABELS, STATUSES, statusLampStates } from '../screens/qg';
import { RISK_ZONES } from '../screens/verdict';
import { annunciator } from './instruments/annunciator';
import { compass } from './instruments/compass';
import { COLORS, slotBounds, type Bounds } from './instruments/geometry';
import { gauge } from './instruments/gauge';
import { lampInstrument } from './instruments/lamp';
import { rotarySelector, sosButton, toggleSwitch, type Choice, type SosState } from './instruments/switches';
import type { DisplaySlot, Instrument } from './contract';

/** Planche utile : rien ne dépasse de ce rectangle. */
export const USABLE_AREA: Bounds = { minX: -0.8, maxX: 0.8, minY: -0.25, maxY: 0.25 };

const NBSP = String.fromCodePoint(0xa0);

// ── Jauges et compas (rangée du haut) ─────────────────────────────────────

const CAMP_X: Readonly<Record<GaugeId, number>> = { energy: -0.69, water: -0.52, shelter: -0.35 };

/** Les trois jauges du camp : valeur de 0 à 100, zone basse rouge sous le seuil du domaine. */
const campGauges = Object.fromEntries(
  GAUGE_IDS.map((id) => [
    id,
    gauge({
      id,
      label: GAUGE_LABELS[id],
      position: [CAMP_X[id], 0.145, 0],
      radius: 0.08,
      min: 0,
      max: GAUGE_FULL,
      zones: GAUGE_ZONES,
      format: (value) => `${value}${NBSP}%`,
      numbers: [
        { value: 0, text: '0' },
        { value: 50, text: '50' },
        { value: GAUGE_FULL, text: '100' },
      ],
      caption: GAUGE_LABELS[id].toUpperCase(),
    }),
  ]),
) as Record<GaugeId, Instrument<number | null>>;

/** Risque d'incident du raid, de 0 à 1 ; le verdict en découle (`RISK_ZONES`). */
const risk = gauge({
  id: 'risk',
  label: 'Risque d’incident',
  position: [0, 0.15, 0],
  radius: 0.095,
  min: 0,
  max: 1,
  zones: RISK_ZONES,
  format: (value) => `${Math.round(value * 100)}${NBSP}%`,
  numbers: [
    { value: 0, text: '0' },
    { value: 0.25, text: '25' },
    { value: 0.5, text: '50' },
    { value: 0.75, text: '75' },
    { value: 1, text: '100' },
  ],
  caption: 'RISQUE %',
  words: true,
});

/** Minutes sans signe de vie ; `null` tant qu'aucun signe n'est connu. */
const silence = gauge({
  id: 'silence',
  label: 'Sans signe de vie',
  position: [0.36, 0.145, 0],
  radius: 0.08,
  min: 0,
  max: SILENCE_MAX_MIN,
  zones: SILENCE_ZONES,
  format: (value) => `${Math.floor(value)} min`,
  numbers: [0, 60, 120, 180].map((value) => ({ value, text: value === 0 ? '0' : `${value / 60} h` })),
  caption: 'SANS SIGNE',
});

/** Cap et distance du point le plus lointain du dernier raid (`bearingTo`, S025). */
const lastRaid = compass({ id: 'lastRaid', label: 'Dernier raid, point le plus loin', position: [0.19, 0.1715, 0], radius: 0.07 });

// ── Voyants ───────────────────────────────────────────────────────────────

const DECISION_COLORS: Readonly<Record<RaidDecision, string>> = { PARTIR: COLORS.ok, ATTENDRE: COLORS.warn, RENTRER: COLORS.danger };
const STATUS_COLORS: Readonly<Record<HqStatus, string>> = { OK: COLORS.ok, RALENTI: COLORS.warn, SILENCE: COLORS.danger };

const decision = annunciator<RaidDecision>({
  id: 'decision',
  label: 'Verdict du raid',
  position: [-0.185, 0.15, 0],
  lamps: RAID_DECISIONS.map((decision) => ({ id: decision.toLowerCase(), label: decision, color: DECISION_COLORS[decision] })),
  states: (value) => RAID_DECISIONS.map((decision) => (decision === value ? 'on' : 'off')),
  describe: (value) => `Verdict du raid : ${value}.`,
});

const hq = annunciator<HqStatus>({
  id: 'hq',
  label: 'Liaison avec le QG',
  position: [0.54, 0.15, 0],
  lamps: STATUSES.map((status) => ({ id: status.toLowerCase(), label: STATUS_LABELS[status], color: STATUS_COLORS[status] })),
  states: statusLampStates,
  describe: (value) => `Liaison avec le QG : ${STATUS_LABELS[value]}.`,
});

/** `on` : porte ouverte (la sortie est permise), `off` : fermée. */
const gate = lampInstrument({
  id: 'gate',
  label: 'Porte',
  position: [0.68, 0.15, 0],
  color: COLORS.ok,
  words: { on: 'ouverte', off: 'fermée' },
});

// ── Commandes (rangée du bas) ─────────────────────────────────────────────

const DURATION_TAGS: Readonly<Record<OutingDuration, string>> = { '2h': '2 H', 'demi-journee': '½ JOUR', '4j': '4 JOURS' };
const MODE_TAGS: Readonly<Record<OutingMode, string>> = { pied: 'À PIED', qrx16: 'QRX16' };

const choice = <V extends string>(value: V, label: string, tag: string): Choice<V> => ({ value, label, tag });

/** Durée de la sortie : un cran par `OUTING_DURATIONS`. */
const duration = rotarySelector<OutingDuration>({
  id: 'duration',
  label: 'Durée',
  position: [-0.14, -0.19, 0],
  choices: OUTING_DURATIONS.map((value) => choice(value, DURATION_LABELS[value], DURATION_TAGS[value])),
});

/** Mode de la sortie : levier en haut à pied, en bas avec QrX16. */
const mode = toggleSwitch<OutingMode>({
  id: 'mode',
  label: 'Mode',
  position: [0, -0.19, 0],
  choices: [
    choice(OUTING_MODES[0], MODE_LABELS[OUTING_MODES[0]], MODE_TAGS[OUTING_MODES[0]]),
    choice(OUTING_MODES[1], MODE_LABELS[OUTING_MODES[1]], MODE_TAGS[OUTING_MODES[1]]),
  ],
});

const sos = sosButton({ id: 'sos', label: 'SOS', position: [0.16, -0.19, 0] });

/**
 * Les instruments de la planche, par identifiant, avec le type de leur valeur :
 * jauges de 0 à 100 (`energy`, `water`, `shelter`), risque de 0 à 1, minutes de silence,
 * cap et distance, décision du verdict, statut du QG, voyant de porte, durée, mode, état du SOS.
 * `null` dit « pas de mesure » (aiguille au repos, voyants éteints).
 */
export const COCKPIT = {
  energy: campGauges.energy,
  water: campGauges.water,
  shelter: campGauges.shelter,
  risk,
  decision,
  lastRaid,
  silence,
  hq,
  gate,
  duration,
  mode,
  sos,
} satisfies Record<string, Instrument<never>>;

export type CockpitValues = {
  readonly energy: number | null;
  readonly water: number | null;
  readonly shelter: number | null;
  readonly risk: number | null;
  readonly decision: RaidDecision;
  readonly lastRaid: Bearing | null;
  readonly silence: number | null;
  readonly hq: HqStatus;
  readonly gate: LampState;
  readonly duration: OutingDuration;
  readonly mode: OutingMode;
  readonly sos: SosState;
};

/** Tous les instruments, dans l'ordre de la planche. */
export const INSTRUMENTS: readonly Instrument<never>[] = Object.values(COCKPIT);

// ── Écrans de texte encastrés ─────────────────────────────────────────────

/** Un écran par panneau permanent du poste (`PANELS` de S023) : le HTML de l'écran du même nom. */
export const DISPLAYS: readonly DisplaySlot[] = [
  { id: 'tache', position: [-0.52, -0.1, 0], size: [0.5, 0.3] },
  { id: 'verdict', position: [0, -0.04, 0], size: [0.46, 0.18] },
  { id: 'porte', position: [0.385, -0.1, 0], size: [0.24, 0.3] },
  { id: 'qg', position: [0.64, -0.1, 0], size: [0.25, 0.3] },
];

export const displayBounds = (slot: DisplaySlot): Bounds => slotBounds(slot.position, slot.size);
