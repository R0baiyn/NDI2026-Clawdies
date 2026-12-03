import { describe, expect, it } from 'vitest';
import { call, lineWidths } from './support';

const TEN_SECONDS = 10_000;
const TERMINAL_WIDTH = 80;

describe('curl sur la racine du site', () => {
  it('répond en texte, sans balise, en moins de 10 s, sur 80 colonnes', async () => {
    const reply = await call('');
    expect(reply.status).toBe(200);
    expect(reply.type).toContain('text/plain');
    expect(reply.ms).toBeLessThan(TEN_SECONDS);
    expect(reply.text).not.toContain('<');
    expect(Math.max(...lineWidths(reply.text))).toBeLessThanOrEqual(TERMINAL_WIDTH);
  });

  it('donne le nom de l’application, ses propos et la liste des commandes', async () => {
    const { text } = await call('');
    expect(text).toContain('NAMIB 121');
    expect(text).toContain('ÉCRANS');
    expect(text).toContain('ACTIONS');
  });
});
