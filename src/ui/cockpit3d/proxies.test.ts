// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Instrument, Stage } from './contract';
import { createProxies, type Proxies } from './proxies';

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

describe('commandes accessibles de la planche', () => {
  let stage: { highlight: ReturnType<typeof vi.fn<Stage['highlight']>>; lookAt: ReturnType<typeof vi.fn<Stage['lookAt']>> };
  let onPress: ReturnType<typeof vi.fn<(instrument: string, control: string) => void>>;
  let proxies: Proxies;

  const mount = (reducedMotion = false): void => {
    proxies = createProxies({ instruments: INSTRUMENTS, stage, reducedMotion, onPress });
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

  it('dit chaque valeur dans son groupe, et à voix haute seulement quand elle change', () => {
    mount();
    const live = proxies.element.querySelector('[aria-live="polite"]');
    const reading = proxies.element.querySelector('[data-instrument="risk"] p');

    proxies.update('risk', 'faible, 12 %');
    expect(reading?.textContent).toBe('faible, 12 %');
    expect(live?.textContent).toBe('');

    proxies.update('risk', 'faible, 12 %');
    proxies.update('inconnu', 'rien');
    expect(live?.textContent).toBe('');

    proxies.update('risk', 'élevé, 61 %');
    expect(live?.textContent).toBe('Risque d’incident : élevé, 61 %');
  });
});
