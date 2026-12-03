import { describe, expect, it } from 'vitest';
import { banner, duneRule, QRX16, ROBOT_TRAVEL, scene, SUN_RISE, tone } from './art';
import { TERM_WIDTH, unstyled, visibleWidth } from './layout';

const plain = (rows: readonly string[]) => rows.map(unstyled);

describe('tone', () => {
  it.each(['sand', 'ocre', 'alert', 'ink'] as const)('entoure le texte d’un style %s refermé', (name) => {
    const text = tone('abc', name);

    expect(text.startsWith('\u001b[')).toBe(true);
    expect(text.endsWith('abc\u001b[0m')).toBe(true);
    expect(unstyled(text)).toBe('abc');
  });
});

describe('scene', () => {
  const positions = [
    { sunRow: 0, robotX: 0 },
    { sunRow: 3, robotX: 20 },
    { sunRow: SUN_RISE, robotX: ROBOT_TRAVEL },
  ];

  it.each(positions)('tient en 80 colonnes pour %j', (options) => {
    for (const row of scene(options)) expect(visibleWidth(row)).toBe(TERM_WIDTH);
  });

  it.each(positions)('n’a ni balise ni caractère de contrôle pour %j', (options) => {
    const text = plain(scene(options)).join('');

    expect(text).not.toMatch(/[<>]/);
    expect([...text].every((char) => char >= ' ')).toBe(true);
  });

  it('dessine QrX16 et le soleil levé', () => {
    const text = plain(scene({ sunRow: 0, robotX: 6 })).join('\n');

    expect(text).toContain('QrX16');
    expect(text).toContain('(   )');
  });

  it('cache le soleil sous les dunes quand il est couché', () => {
    expect(plain(scene({ sunRow: SUN_RISE, robotX: 0 })).join('\n')).not.toContain('(   )');
  });

  it('déplace le robot vers la droite', () => {
    const at = (robotX: number) => plain(scene({ sunRow: 0, robotX }))[3].indexOf('[====]');

    expect(at(30)).toBeGreaterThan(at(0));
  });

  it('a un robot dont chaque rangée a la même largeur', () => {
    expect(new Set(QRX16.map((line) => line.length)).size).toBe(1);
  });
});

describe('banner et duneRule', () => {
  it('le bandeau tient en 80 colonnes et montre QrX16', () => {
    expect(banner().every((row) => visibleWidth(row) <= TERM_WIDTH)).toBe(true);
    expect(plain(banner()).join('\n')).toContain('QrX16');
  });

  it.each([TERM_WIDTH, 10, 3])('la ligne de dunes de %i colonnes en occupe exactement autant', (width) => {
    expect(visibleWidth(duneRule(width))).toBe(width);
  });
});
