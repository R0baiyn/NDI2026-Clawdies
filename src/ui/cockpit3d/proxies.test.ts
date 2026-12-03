// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DisplayContent, DisplaySlot, Instrument, Stage } from './contract';
import { createProxies, displayText, type Proxies } from './proxies';

const instrument = (id: string, label: string, controls: Instrument<unknown>['controls']): Instrument<unknown> => ({
  spec: { id, label, position: [0, 0, 0], parts: [] },
  controls,
  pose: () => ({}),
  describe: String,
});

const INSTRUMENTS = [
  instrument('sos', 'Appel au QG', [{ id: 'press', label: 'Envoyer un SOS', kind: 'button' }]),
  instrument('radio', 'Radio', [
    { id: 'power', label: 'Allumer la radio', kind: 'toggle' },
    { id: 'band', label: 'Changer de bande', kind: 'selector' },
  ]),
  instrument('risk', 'Risque d’incident', []),
];

const DISPLAYS: DisplaySlot[] = [{ id: 'porte', label: 'Navigateur de la porte', position: [0, 0, 0], size: [0.3, 0.2] }];

const gate = (...controls: [string, string][]): DisplayContent => ({
  title: 'Porte de sortie',
  lines: [
    { kind: 'text', text: 'Eau : pris' },
    { kind: 'meter', label: 'Radio', ratio: 0.8, text: '80 %' },
    { kind: 'rule' },
    ...controls.map(([control, label]) => ({ kind: 'button' as const, control, label })),
  ],
});

describe('texte d’un écran', () => {
  it('titre, textes et niveaux ; ni filets, ni tracés, ni boutons', () => {
    expect(displayText(gate(['go', 'Je sors']))).toBe('Porte de sortie. Eau : pris. Radio : 80 %.');
  });
});

describe('commandes accessibles de la planche', () => {
  let stage: { highlight: ReturnType<typeof vi.fn<Stage['highlight']>>; lookAt: ReturnType<typeof vi.fn<Stage['lookAt']>> };
  let onPress: ReturnType<typeof vi.fn<(instrument: string, control: string) => void>>;
  let proxies: Proxies;

  const mount = (reducedMotion = false): void => {
    proxies = createProxies({ instruments: INSTRUMENTS, displays: DISPLAYS, stage, reducedMotion, onPress });
    document.body.append(proxies.element);
  };
  const button = (label: string): HTMLButtonElement => {
    const found = [...proxies.element.querySelectorAll('button')].find((candidate) => candidate.textContent === label);
    if (!found) throw new Error(`pas de bouton « ${label} »`);
    return found;
  };
  const key = (target: HTMLElement, type: 'keydown' | 'keyup', name: string): KeyboardEvent => {
    const event = new KeyboardEvent(type, { key: name, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
  };

  beforeEach(() => {
    stage = { highlight: vi.fn<Stage['highlight']>(), lookAt: vi.fn<Stage['lookAt']>() };
    onPress = vi.fn();
  });
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('donne à chaque commande un bouton nommé, dans un groupe nommé par son instrument', () => {
    mount();
    const groups = [...proxies.element.querySelectorAll('[role="group"]')].map((group) => [
      group.getAttribute('aria-label'),
      [...group.querySelectorAll('button')].map((element) => element.textContent),
    ]);
    expect(groups).toEqual([
      ['Appel au QG', ['Envoyer un SOS']],
      ['Radio', ['Allumer la radio', 'Changer de bande']],
      ['Risque d’incident', []],
      ['Navigateur de la porte', []],
    ]);
    expect(proxies.element.querySelectorAll('button[type="button"]')).toHaveLength(3);
  });

  it('au focus, met l’instrument et la commande en avant et penche la vue ; en sortant de la planche, revient', () => {
    mount();
    button('Changer de bande').focus();
    expect(stage.highlight).toHaveBeenLastCalledWith('radio', 'band');
    expect(stage.lookAt).toHaveBeenLastCalledWith('radio');

    button('Envoyer un SOS').focus();
    expect(stage.highlight).not.toHaveBeenCalledWith(null);

    button('Envoyer un SOS').blur();
    expect(stage.highlight).toHaveBeenLastCalledWith(null);
    expect(stage.lookAt).toHaveBeenLastCalledWith(null);
  });

  it('sans animation, ne penche jamais la vue', () => {
    mount(true);
    button('Envoyer un SOS').focus();
    button('Envoyer un SOS').blur();
    expect(stage.highlight).toHaveBeenCalledWith('sos', 'press');
    expect(stage.lookAt).not.toHaveBeenCalled();
  });

  it.each([
    ['Envoyer un SOS', 'sos', 'press'],
    ['Allumer la radio', 'radio', 'power'],
    ['Changer de bande', 'radio', 'band'],
  ])('Entrée sur « %s » presse %s / %s une seule fois', (label, id, control) => {
    mount();
    const target = button(label);
    target.focus();
    expect(key(target, 'keydown', 'Enter').defaultPrevented).toBe(true);
    key(target, 'keyup', 'Enter');
    expect(onPress.mock.calls).toEqual([[id, control]]);
  });

  it('Espace presse au relâchement, une seule fois ; une autre touche ne presse pas', () => {
    mount();
    const target = button('Envoyer un SOS');
    expect(key(target, 'keydown', ' ').defaultPrevented).toBe(true);
    expect(onPress).not.toHaveBeenCalled();
    expect(key(target, 'keyup', ' ').defaultPrevented).toBe(true);
    key(target, 'keydown', 'a');
    key(target, 'keyup', 'a');
    expect(onPress.mock.calls).toEqual([['sos', 'press']]);
  });

  it('Entrée maintenue ne presse pas en rafale', () => {
    mount();
    button('Envoyer un SOS').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', repeat: true, cancelable: true }));
    expect(onPress).not.toHaveBeenCalled();
  });

  it('un clic (lecteur d’écran, pointeur) presse', () => {
    mount();
    button('Allumer la radio').click();
    expect(onPress.mock.calls).toEqual([['radio', 'power']]);
  });

  it('dit chaque valeur dans son groupe, et à voix haute seulement quand elle change', async () => {
    mount();
    const live = proxies.element.querySelector('[aria-live="polite"]');
    const reading = proxies.element.querySelector('[data-target="risk"] p');

    proxies.update('risk', 'faible, 12 %');
    expect(reading?.textContent).toBe('faible, 12 %');
    await Promise.resolve();
    expect(live?.textContent).toBe('');

    proxies.update('risk', 'faible, 12 %');
    proxies.update('inconnu', 'rien');
    await Promise.resolve();
    expect(live?.textContent).toBe('');

    proxies.update('risk', 'élevé, 61 %');
    await Promise.resolve();
    expect(live?.textContent).toBe('Risque d’incident : élevé, 61 %');
  });

  it('donne à chaque bouton d’écran son bouton accessible, qui presse l’écran', () => {
    mount();
    proxies.showDisplay('porte', gate(['go', 'Je sors']));
    button('Je sors').focus();
    expect(stage.highlight).toHaveBeenLastCalledWith('porte', 'go');
    expect(stage.lookAt).toHaveBeenLastCalledWith('porte');
    button('Je sors').click();
    expect(onPress.mock.calls).toEqual([['porte', 'go']]);
  });

  it('suit les boutons d’un écran, sans recréer ceux qui restent ; le focus d’un bouton disparu revient à la planche', () => {
    mount();
    proxies.showDisplay('porte', gate(['go', 'Je sors']));
    const kept = button('Je sors');
    kept.focus();
    proxies.showDisplay('porte', gate(['go', 'Je sors']));
    expect(button('Je sors')).toBe(kept);

    proxies.showDisplay('porte', gate(['back', 'Je suis rentré']));
    expect(() => button('Je sors')).toThrow();
    expect(document.activeElement).toBe(button('Je suis rentré'));

    proxies.showDisplay('porte', gate());
    expect(document.activeElement).toBe(proxies.element);
    proxies.showDisplay('inconnu', gate(['x', 'X']));
  });

  it('dit le nouveau contenu d’un écran quand il change', async () => {
    mount();
    const live = proxies.element.querySelector('.cockpit3d__live');
    proxies.showDisplay('porte', gate());
    await Promise.resolve();
    expect(live?.textContent).toBe('');
    proxies.showDisplay('porte', { title: 'Porte de sortie', lines: [{ kind: 'text', text: 'Sortie en cours.' }] });
    await Promise.resolve();
    expect(live?.textContent).toBe('Navigateur de la porte : Porte de sortie. Sortie en cours.');
    proxies.showDisplay('porte', { title: 'Porte', lines: [{ kind: 'text', text: 'Prête !' }] });
    proxies.update('risk', 'faible');
    proxies.update('risk', 'moyen');
    await Promise.resolve();
    expect(live?.textContent).toBe('Navigateur de la porte : Porte. Prête ! Risque d’incident : moyen');
  });
});
