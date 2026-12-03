/**
 * Le pendant accessible de la planche 3D : pour chaque instrument, un groupe nommé qui dit sa
 * valeur, et pour chaque commande un vrai bouton HTML, masqué à l'œil mais pas aux lecteurs
 * d'écran. Le focus clavier met l'instrument en avant dans la scène ; Entrée ou Espace presse.
 */
import { h } from '../screen';
import type { Instrument, Stage } from './contract';

export interface ProxyOptions {
  readonly instruments: readonly Instrument<unknown>[];
  readonly stage: Pick<Stage, 'highlight' | 'lookAt'>;
  /** Vrai : la vue ne se penche pas vers l'instrument visé. */
  readonly reducedMotion: boolean;
  readonly onPress: (instrument: string, control: string) => void;
}

export interface Proxies {
  readonly element: HTMLElement;
  /** Nouvelle valeur d'un instrument, en mots ; dite à voix haute si elle a changé. */
  update(instrument: string, description: string): void;
}

const isActivation = (event: KeyboardEvent): boolean => event.key === 'Enter' || event.key === ' ';

function proxyButton(label: string, press: () => void): HTMLButtonElement {
  const button = h('button', { type: 'button', class: 'cockpit3d__control' }, label);
  // Le clavier est traité ici (et le clic natif empêché) pour que chaque appui presse une seule fois.
  button.addEventListener('keydown', (event) => {
    if (!isActivation(event)) return;
    event.preventDefault();
    if (event.key === 'Enter' && !event.repeat) press();
  });
  button.addEventListener('keyup', (event) => {
    if (event.key !== ' ') return;
    event.preventDefault();
    press();
  });
  // Clic d'un lecteur d'écran ou d'un pointeur (le clavier n'en produit plus).
  button.addEventListener('click', press);
  return button;
}

export function createProxies({ instruments, stage, reducedMotion, onPress }: ProxyOptions): Proxies {
  const readings = new Map<string, HTMLElement>();
  const live = h('p', { class: 'cockpit3d__live', 'aria-live': 'polite' });
  const groups = instruments.map(({ spec, controls }) => {
    const reading = h('p', { class: 'cockpit3d__reading' });
    readings.set(spec.id, reading);
    const buttons = controls.map((control) => {
      const button = proxyButton(control.label, () => onPress(spec.id, control.id));
      button.addEventListener('focus', () => {
        stage.highlight(spec.id, control.id);
        if (!reducedMotion) stage.lookAt(spec.id);
      });
      return button;
    });
    return h('div', { role: 'group', 'aria-label': spec.label, 'data-instrument': spec.id }, reading, ...buttons);
  });

  const element = h('section', { class: 'cockpit3d__proxies', 'aria-label': 'Tableau de bord' }, ...groups, live);
  element.addEventListener('focusout', (event) => {
    if (element.contains(event.relatedTarget as Node | null)) return;
    stage.highlight(null);
    if (!reducedMotion) stage.lookAt(null);
  });

  return {
    element,
    update(instrument, description) {
      const reading = readings.get(instrument);
      if (!reading || reading.textContent === description) return;
      const label = instruments.find(({ spec }) => spec.id === instrument)?.spec.label;
      if (reading.textContent) live.textContent = `${label} : ${description}`;
      reading.textContent = description;
    },
  };
}
