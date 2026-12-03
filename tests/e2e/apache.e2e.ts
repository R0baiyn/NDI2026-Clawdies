import { describe, expect, it } from 'vitest';
import { call } from './support';

// Ce que le vrai Apache de l'IUT fait et que `php -S` ne montre pas (D-017, D-021).
describe('serveur Apache de l’IUT', () => {
  it('interdit la lecture directe de l’état stocké', async () => {
    expect((await call('etat/etat.json')).status).toBe(403);
  });

  it.each(['api/etat', 'sos', 'taches/citerne/fait'])(
    'redirige %s vers le chemin à « / » final',
    async (path) => {
      const reply = await call(path);
      expect(reply.status).toBe(301);
      expect(reply.location.endsWith(`/${path}/`)).toBe(true);
    },
  );
});
