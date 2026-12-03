import { afterAll, describe, expect, it } from 'vitest';
import { call, readState } from './support';

describe('une écriture curl change l’état partagé', () => {
  const marker = `e2e-${Date.now()}`;
  let before = '';

  afterAll(async () => {
    // L'état du site en ligne appartient à l'équipe : on remet le message d'avant.
    await call('qg/message/', { texte: before });
  });

  it('POST qg/message/ est lu ensuite dans api/etat/', async () => {
    before = (await readState()).hqMessage;
    const reply = await call('qg/message/', { texte: marker });
    expect(reply.status).toBe(200);
    expect(reply.text).not.toContain('<');
    expect((await readState()).hqMessage).toBe(marker);
  });

  it('refuse un GET sur une action, sans rien changer', async () => {
    const reply = await call('qg/message/');
    expect(reply.status).toBe(405);
    expect((await readState()).hqMessage).toBe(marker);
  });
});
