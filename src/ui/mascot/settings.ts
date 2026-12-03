/**
 * Réglages de Toktok côté interface : le panneau (présence, bavardage, mode Clippy)
 * et leur mémorisation dans `localStorage`. Les règles qu'ils pilotent restent dans
 * `src/domain/mascot.ts` ; sans stockage (navigation privée, refus), on garde les défauts.
 */
import { DEFAULT_SETTINGS, MASCOT_LEVELS, MASCOT_MODES, type MascotLevel, type MascotMode, type MascotSettings } from '../../domain/mascot';
import { h } from '../screen';

export const SETTINGS_KEY = 'namib121.toktok';

/** Le curseur va de la plus discrète à la plus bavarde ; Clippy est une case à part. */
export const SLIDER_LEVELS = ['discrete', 'moderee', 'bavarde'] as const satisfies readonly MascotLevel[];

export const MODE_LABELS: Readonly<Record<MascotMode, string>> = {
  normale: 'Présente',
  reduite: 'Réduite',
  muette: 'Muette',
};

export const LEVEL_LABELS: Readonly<Record<MascotLevel, string>> = {
  discrete: 'Discrète',
  moderee: 'Modérée',
  bavarde: 'Bavarde',
  clippy: 'Clippy',
};

const isOneOf = <T extends string>(values: readonly T[], value: unknown): value is T =>
  typeof value === 'string' && (values as readonly string[]).includes(value);

/** `localStorage`, ou `null` si le navigateur le refuse. */
export function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Réglages mémorisés, ou les défauts si rien de valide n'est lisible. */
export function loadSettings(storage: Storage | null): MascotSettings {
  try {
    const saved: unknown = JSON.parse(storage?.getItem(SETTINGS_KEY) ?? 'null');
    const { mode, level } = (saved ?? {}) as Record<string, unknown>;
    if (isOneOf(MASCOT_MODES, mode) && isOneOf(MASCOT_LEVELS, level)) return { mode, level };
  } catch {
    // Stockage illisible : les défauts suffisent.
  }
  return DEFAULT_SETTINGS;
}

/** Mémorise les réglages ; un stockage plein ou refusé n'empêche pas de continuer. */
export function saveSettings(storage: Storage | null, settings: MascotSettings): void {
  try {
    storage?.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Rien à faire : les réglages restent valables jusqu'au rechargement.
  }
}

export interface SettingsPanel {
  readonly element: HTMLElement;
  /** Remet les contrôles sur ces réglages. */
  show(settings: MascotSettings): void;
}

/** Panneau de réglages ; `onChange` reçoit les réglages complets à chaque modification. */
export function settingsPanel(id: string, onChange: (settings: MascotSettings) => void): SettingsPanel {
  const modeInputs = MASCOT_MODES.map((mode) => ({
    mode,
    input: h('input', { type: 'radio', name: `${id}-mode`, value: mode, 'data-testid': `toktok-mode-${mode}` }),
  }));
  const slider = h('input', {
    type: 'range',
    id: `${id}-level`,
    min: '0',
    max: String(SLIDER_LEVELS.length - 1),
    step: '1',
    'data-testid': 'toktok-level',
  });
  const levelName = h('output', { for: `${id}-level`, 'data-testid': 'toktok-level-name' });
  const clippy = h('input', { type: 'checkbox', id: `${id}-clippy`, 'data-testid': 'toktok-clippy' });

  const read = (): MascotSettings => ({
    mode: modeInputs.find(({ input }) => input.checked)?.mode ?? DEFAULT_SETTINGS.mode,
    level: clippy.checked ? 'clippy' : (SLIDER_LEVELS[Number(slider.value)] ?? DEFAULT_SETTINGS.level),
  });

  const show = ({ mode, level }: MascotSettings): void => {
    for (const choice of modeInputs) choice.input.checked = choice.mode === mode;
    const sliderIndex = SLIDER_LEVELS.indexOf(level as (typeof SLIDER_LEVELS)[number]);
    slider.value = String(sliderIndex === -1 ? SLIDER_LEVELS.length - 1 : sliderIndex);
    slider.disabled = level === 'clippy';
    const name = LEVEL_LABELS[level];
    slider.setAttribute('aria-valuetext', name);
    levelName.textContent = name;
    clippy.checked = level === 'clippy';
  };

  const element = h(
    'div',
    { class: 'toktok__settings', id, role: 'group', 'aria-label': 'Réglages de Toktok', 'data-testid': 'toktok-settings' },
    h(
      'fieldset',
      { class: 'toktok__field' },
      h('legend', {}, 'Présence'),
      ...modeInputs.map(({ mode, input }) => h('label', {}, input, ` ${MODE_LABELS[mode]}`)),
    ),
    h('p', { class: 'toktok__field' }, h('label', { for: `${id}-level` }, 'Discrète ↔ bavarde '), slider, ' ', levelName),
    h('p', { class: 'toktok__field' }, clippy, h('label', { for: `${id}-clippy` }, ' Mode Clippy (très insistant)')),
  );
  element.addEventListener('change', () => {
    const settings = read();
    show(settings);
    onChange(settings);
  });
  return { element, show };
}
