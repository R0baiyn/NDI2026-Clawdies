import { describe, expect, it } from 'vitest';
import { initialState } from '../../domain/state';
import { buildBundle } from '../bundle';
import { TERM_WIDTH, unstyled, visibleWidth } from '../layout';
import { renderScreen } from '../segments';
import { screen } from './introuvable';

const BASE = 'https://iut.test/~moi/NuitInfo/';
const text = unstyled(renderScreen(screen, initialState(), { now: 0, base: BASE }));

describe('écran introuvable (terminal)', () => {
  it('est un écran ordinaire, servi sur /introuvable', () => {
    expect(screen.path).toBe('/introuvable');
  });

  it('est découvert par le pré-rendu du terminal, listé à l’accueil', () => {
    const { screens } = buildBundle();

    expect(Object.keys(screens)).toContain('/introuvable');
    expect(JSON.stringify(screens['/'])).toContain('introuvable/');
  });

  it.each(['RIEN NE VA PLUS', 'Ce chemin n’existe pas', `B=${BASE}`, 'curl $B', 'curl ${B}verdict/', 'Écrans : verdict/'])(
    'contient %j',
    (expected) => {
      expect(text).toContain(expected);
    },
  );

  it('tient en 80 colonnes, sans balise', () => {
    for (const line of text.split('\n')) expect(visibleWidth(line)).toBeLessThanOrEqual(TERM_WIDTH);
    expect(text).not.toMatch(/[<>]/);
  });
});
