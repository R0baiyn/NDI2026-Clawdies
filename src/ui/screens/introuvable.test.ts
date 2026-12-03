// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { discoverScreens } from '../shell';
import { NOT_FOUND_TITLE, renderNotFound } from './introuvable';

describe('écran introuvable', () => {
  it('dit « rien ne va plus » et renvoie vers l’écran d’accueil', () => {
    const root = document.createElement('div');

    renderNotFound(root, { id: 'tache', label: 'Tâche' });

    expect(NOT_FOUND_TITLE).toBe('Rien ne va plus');
    expect(root.textContent).toContain('Écran introuvable');
    expect(root.querySelector('a')?.getAttribute('href')).toBe('#tache');
    expect(root.querySelector('a')?.textContent).toBe('Revenir à l’écran « Tâche »');
  });

  it('cache le zéro décoratif aux lecteurs d’écran', () => {
    const root = document.createElement('div');

    renderNotFound(root);

    expect(root.querySelector('[aria-hidden="true"]')?.textContent).toBe('0');
  });

  it('sans écran à proposer, ne met aucun lien', () => {
    const root = document.createElement('div');

    renderNotFound(root);

    expect(root.querySelector('a')).toBeNull();
  });

  it('n’est pas un onglet de la coque', () => {
    expect(discoverScreens().map((screen) => screen.id)).not.toContain('introuvable');
  });
});
