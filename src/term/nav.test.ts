import { describe, expect, it } from 'vitest';
import { TERM_WIDTH, visibleWidth } from './layout';
import { baseLine, COCKPIT_PATHS, footer } from './nav';
import { renderScreen, type Segment } from './segments';

const render = (segments: Segment[], base = 'http://127.0.0.1:8080/') =>
  renderScreen({ path: '/x', title: 'x', segments }, {}, { now: 0, base });

describe('navigation', () => {
  it('donne l’adresse de base du serveur en variable B', () => {
    expect(render(baseLine(), 'https://exemple.test/~moi/NuitInfo/')).toBe('B=https://exemple.test/~moi/NuitInfo/\n');
  });

  it.each(COCKPIT_PATHS)('mène à %s et à l’accueil', (path) => {
    const text = render([footer('/statut')]);
    expect(text).toContain(`${path.slice(1)}/`);
    expect(text).toContain('curl $B)');
  });

  it.each(COCKPIT_PATHS)('tient en 80 colonnes depuis %s, même avec une adresse très longue', (path) => {
    for (const line of render([...baseLine(), footer(path)], `https://${'x'.repeat(200)}/`).split('\n')) {
      expect(visibleWidth(line)).toBeLessThanOrEqual(TERM_WIDTH);
    }
  });
});
