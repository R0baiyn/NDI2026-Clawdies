import { afterAll, describe, expect, it } from 'vitest';
import { call, lineWidths } from './support';

const TEN_SECONDS = 10_000;
const TERMINAL_WIDTH = 80;

/** Écrans du cockpit et un texte que chacun doit montrer (D-022 : l'heure locale utilisée). */
const SCREENS = [
  ['verdict/', 'heure du Namib'],
  ['porte/', 'PORTE'],
  ['taches/', 'au Namib (UTC+2)'],
  ['statut/', 'heure du Namib'],
] as const;

describe('écrans curl du cockpit', () => {
  it.each(SCREENS)('%s répond en texte, sans balise, en moins de 10 s, sur 80 colonnes', async (path, marker) => {
    const reply = await call(path);
    expect(reply.status).toBe(200);
    expect(reply.type).toContain('text/plain');
    expect(reply.ms).toBeLessThan(TEN_SECONDS);
    expect(reply.text).not.toContain('<');
    expect(reply.text).toContain(marker);
    expect(Math.max(...lineWidths(reply.text))).toBeLessThanOrEqual(TERMINAL_WIDTH);
  });
});

describe('une tâche marquée par curl se voit sur taches/ et dans api/etat/', () => {
  const TASK = 'ch2019';
  const done = async () => (JSON.parse((await call('api/etat/')).text) as { tasksDone: Record<string, boolean> }).tasksDone[TASK];
  let before = false;

  afterAll(async () => {
    // L'état du site en ligne appartient à l'équipe : la tâche reprend l'état d'avant.
    await call(`taches/${TASK}/${before ? 'fait' : 'defait'}/`, {});
  });

  it('POST taches/ch2019/fait/ coche la tâche, POST defait/ la décoche', async () => {
    before = await done();
    expect((await call(`taches/${TASK}/fait/`, {})).status).toBe(200);
    expect(await done()).toBe(true);
    expect((await call('taches/')).text).toMatch(/\[x\][^\n]*Capteur CH2019/);

    expect((await call(`taches/${TASK}/defait/`, {})).status).toBe(200);
    expect(await done()).toBe(false);
    expect((await call('taches/')).text).toMatch(/\[ \][^\n]*Capteur CH2019/);
  });
});
