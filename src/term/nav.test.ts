import { describe, expect, it } from 'vitest';
import { TERM_WIDTH, unstyled, visibleWidth } from './layout';
import { baseLine, COCKPIT_PATHS, footer } from './nav';
import { renderScreen, type Segment } from './segments';

const render = (segments: Segment[], base = 'https://127.0.0.1:8080/') =>
  unstyled(renderScreen({ path: '/x', title: 'x', segments }, {}, { now: 0, base }));

describe('navigation', () => {
  it('donne l’adresse du serveur en variable B, pour bash et pour PowerShell', () => {
    const text = render(baseLine(), 'https://exemple.test/~moi/NuitInfo/');
    expect(text).toContain('\nB=https://exemple.test/~moi/NuitInfo/\n');
    expect(text).toContain("\n$B='https://exemple.test/~moi/NuitInfo/'\n");
    expect(text).toContain('bash, puis PowerShell 7');
  });

  it.each(COCKPIT_PATHS)('mène à %s et à l’accueil', (path) => {
    const text = render([footer('/statut')]);
    expect(text).toContain(` ${path.slice(1)}/`);
    expect(text).toContain('accueil : curl $B\n');
  });

  it('ne donne que des commandes curl complètes, une adresse chacune', () => {
    const commands = render([footer('/verdict')]).match(/curl [^\n]*?(?= {3}|\n)/g) ?? [];
    expect(commands).toEqual(['curl $B', 'curl ${B}taches/']);
  });

  it.each(COCKPIT_PATHS)('tient en 80 colonnes depuis %s, même avec une adresse très longue', (path) => {
    for (const line of render([...baseLine(), footer(path)], `https://${'x'.repeat(200)}/`).split('\n')) {
      expect(visibleWidth(line)).toBeLessThanOrEqual(TERM_WIDTH);
    }
  });
});
