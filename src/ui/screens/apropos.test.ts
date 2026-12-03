// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { MISSION } from '../../domain/mission';
import { createMemoryStore } from '../../store/memory-store';
import { isUiScreen } from '../screen';
import { CHALLENGES, curlCommands, screen, siteAddress, TEAM } from './apropos';

const NOW = new Date(2026, 11, 3, 14, 5).getTime();

function mount(): HTMLElement {
  const root = document.createElement('div');
  const cleanup = screen.mount(root, { store: createMemoryStore({ now: () => NOW }), mission: MISSION, rng: () => 0.5, now: () => NOW });
  cleanup();
  return root;
}

describe('écran à propos', () => {
  const root = mount();
  const text = root.textContent ?? '';

  it('respecte le contrat UiScreen, en dernier onglet', () => {
    expect(isUiScreen(screen)).toBe(true);
    expect(screen.id).toBe('apropos');
    expect(screen.order).toBeGreaterThan(90);
  });

  it.each(['Namib 121', 'Star Command', 'Nuit de l’Info 2018', ...TEAM])('dit %j', (expected) => {
    expect(text).toContain(expected);
  });

  it('présente les cinq défis', () => {
    expect(CHALLENGES).toHaveLength(5);
    expect(root.querySelectorAll('.apropos__challenges li')).toHaveLength(5);
    for (const { name } of CHALLENGES) expect(text).toContain(name);
  });

  it.each([
    ['casino', 'Table des risques'],
    ['reflexes', 'Réflexes'],
  ])('renvoie vers l’écran #%s', (id, label) => {
    const link = root.querySelector(`a[href="#${id}"]`);
    expect(link?.textContent).toContain(label);
  });

  it('chaque section est nommée par son titre', () => {
    for (const section of root.querySelectorAll('section')) {
      const heading = document.createElement('div');
      heading.append(section.cloneNode(true));
      expect(heading.querySelector(`#${section.getAttribute('aria-labelledby')}`)?.textContent).not.toBe('');
    }
  });

  it('garde le projet en mode fatigue, masque le reste', () => {
    const details = [...root.querySelectorAll('section')].filter((section) => section.hasAttribute('data-detail'));
    expect(details).toHaveLength(root.querySelectorAll('section').length - 1);
  });

  it('donne les commandes curl avec l’adresse de la page, sans ancre ni fichier', () => {
    const address = siteAddress({ href: 'https://iut.test/~moi/NuitInfo/app.html#casino' });
    expect(address).toBe('https://iut.test/~moi/NuitInfo/');
    expect(curlCommands(address)).toContain('curl https://iut.test/~moi/NuitInfo/verdict/');
    expect(root.querySelector('code')?.textContent).toContain('curl ');
  });

  it.each(curlCommands('https://iut.test/'))('%s : une seule adresse', (command) => {
    expect(command.match(/https:\/\//g)).toHaveLength(1);
  });
});
