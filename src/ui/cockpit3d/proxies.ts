/**
 * Le pendant accessible du cockpit 3D : pour chaque instrument et chaque écran, un groupe nommé
 * qui dit ce qu'il montre, et pour chaque commande (pièce cliquable ou bouton dessiné sur un
 * écran) un vrai bouton HTML, masqué à l'œil mais pas aux lecteurs d'écran. Le focus clavier
 * met la cible en avant dans la scène ; Entrée ou Espace presse ; un changement est dit à voix haute.
 */
import { h } from '../screen';
import type { DisplayContent, DisplaySlot, Instrument, Stage } from './contract';

export interface ProxyOptions {
  readonly instruments: readonly Instrument<unknown>[];
  readonly displays: readonly DisplaySlot[];
  readonly stage: Pick<Stage, 'highlight' | 'lookAt'>;
  /** Vrai : la vue ne se tourne pas vers la cible. */
  readonly reducedMotion: boolean;
  readonly onPress: (target: string, control: string) => void;
}

export interface Proxies {
  readonly element: HTMLElement;
  /** Nouvelle valeur d'un instrument, en mots ; dite à voix haute si `key` (par défaut, les mots) a changé. */
  update(instrument: string, description: string, key?: string): void;
  /** Nouveau contenu d'un écran : ses boutons suivent, son texte est dit si `key` (par défaut, le texte) a changé. */
  showDisplay(display: string, content: DisplayContent, key?: string): void;
}

interface ProxyControl {
  readonly id: string;
  readonly label: string;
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

/** Le texte d'un écran tel qu'un lecteur d'écran le dit : titre, puis lignes de texte et de niveau, en phrases. */
export function displayText({ title, lines }: DisplayContent): string {
  const parts = lines.flatMap((line) => {
    if (line.kind === 'text') return [line.text];
    if (line.kind === 'meter') return [`${line.label} : ${line.text}`];
    return [];
  });
  return [title, ...parts].map((part) => (/[.!?…:]$/.test(part) ? part : `${part}.`)).join(' ');
}

export function createProxies({ instruments, displays, stage, reducedMotion, onPress }: ProxyOptions): Proxies {
  const live = h('p', { class: 'cockpit3d__live', 'aria-live': 'polite' });
  /** Les changements d'un même rendu sont dits ensemble, dans l'ordre de la planche. */
  let pending: string[] = [];
  const announce = (message: string): void => {
    if (pending.length === 0) {
      queueMicrotask(() => {
        live.textContent = pending.join(' ');
        pending = [];
      });
    }
    pending.push(message);
  };

  const group = (target: string, label: string) => {
    const reading = h('p', { class: 'cockpit3d__reading' });
    const buttons = h('div', { class: 'cockpit3d__buttons' });
    const element = h('div', { role: 'group', 'aria-label': label, 'data-target': target }, reading, buttons);
    let shown = '';
    let said: string | null = null;
    return {
      element,
      /** Change les boutons seulement si la liste change : le focus d'un bouton gardé n'est pas perdu. */
      setControls(controls: readonly ProxyControl[]): void {
        const key = JSON.stringify(controls.map(({ id, label: name }) => [id, name]));
        if (key === shown) return;
        const hadFocus = buttons.contains(document.activeElement);
        shown = key;
        buttons.replaceChildren(
          ...controls.map((control) => {
            const button = proxyButton(control.label, () => onPress(target, control.id));
            button.addEventListener('focus', () => {
              stage.highlight(target, control.id);
              if (!reducedMotion) stage.lookAt(target);
            });
            return button;
          }),
        );
        if (hadFocus) (buttons.querySelector('button') ?? element.closest('section'))?.focus();
      },
      say(description: string, key: string): void {
        if (said !== null && said !== key) announce(`${label} : ${description}`);
        said = key;
        reading.textContent = description;
      },
    };
  };

  const groups = new Map<string, ReturnType<typeof group>>();
  for (const { spec, controls } of instruments) {
    const created = group(spec.id, spec.label);
    created.setControls(controls);
    groups.set(spec.id, created);
  }
  for (const { id, label } of displays) groups.set(id, group(id, label));

  const element = h(
    'section',
    { class: 'cockpit3d__proxies', 'aria-label': 'Tableau de bord', tabindex: '-1' },
    ...[...groups.values()].map(({ element: groupElement }) => groupElement),
    live,
  );
  element.addEventListener('focusout', (event) => {
    if (element.contains(event.relatedTarget as Node | null)) return;
    stage.highlight(null);
    if (!reducedMotion) stage.lookAt(null);
  });

  return {
    element,
    update(instrument, description, key = description) {
      groups.get(instrument)?.say(description, key);
    },
    showDisplay(display, content, key) {
      const target = groups.get(display);
      if (!target) return;
      target.setControls(content.lines.flatMap((line) => (line.kind === 'button' ? [{ id: line.control, label: line.label }] : [])));
      const description = displayText(content);
      target.say(description, key ?? description);
    },
  };
}
