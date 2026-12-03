import { describe, expect, it } from 'vitest';
import { checkGate } from '../../domain/gate';
import { MISSION } from '../../domain/mission';
import type { OutingPlan } from '../../domain/risk';
import { initialState } from '../../domain/state';
import { unstyled } from '../layout';
import { OUTING_PLANS, planLabel } from '../plan';
import { renderScreen } from '../segments';
import { gateLines, screen } from './porte';

/** Porte affichée quand `plan` est annoncé, avant le départ. */
const gateFor = (plan: OutingPlan) =>
  unstyled(renderScreen(screen, { ...initialState(), outing: { active: false, ...plan, startedAt: null } }, { now: 0, base: 'https://h/' }));

describe('écran porte', () => {
  it('est servi sur /porte', () => {
    expect(screen.path).toBe('/porte');
  });

  it.each(OUTING_PLANS)('a une ligne par équipement, rouge seulement si checkGate la refuse ($duration $mode)', (plan) => {
    const text = gateFor(plan);
    const check = checkGate(MISSION, plan);

    for (const line of check.lines) expect(text).toMatch(new RegExp(`${line.ok ? '✔' : '✘'} ${line.label}`));
    expect(text.match(/✘/g)?.length ?? 0).toBe(check.lines.filter((line) => !line.ok).length);
    expect(text).toContain(check.blocked ? 'DÉPART BLOQUÉ' : 'DÉPART POSSIBLE');
  });

  it('dit pourquoi une ligne est rouge', () => {
    expect(gateFor({ duration: '2h', mode: 'pied' })).toContain('Foulard absent');
  });

  it('colore les lignes en vert et en rouge', () => {
    const raw = renderScreen(screen, initialState(), { now: 0, base: 'https://h/' });
    expect(raw).toContain('\u001b[32m✔');
    expect(raw).toContain('\u001b[31m✘');
  });

  it('montre la commande qui annonce une sortie, avec l’adresse du serveur', () => {
    const raw = renderScreen(screen, initialState(), { now: 0, base: 'https://iut.test/~moi/NuitInfo/' });
    expect(raw).toContain('B=https://iut.test/~moi/NuitInfo/\n');
    expect(raw).toContain('curl -d duree=4j -d mode=qrx16 ${B}sortie/depart/');
  });

  it('replie une raison trop longue sous le libellé, dans le cadre', () => {
    const lines = gateLines({ id: 'trousse', label: 'Trousse', ok: false, reason: 'mot '.repeat(30) });
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines.map(unstyled)) expect(line.length).toBeLessThanOrEqual(76);
    expect(unstyled(lines[1])).toMatch(/^ {23}mot/);
  });

  it.each(OUTING_PLANS)('dit qu’une sortie $duration $mode est en cours, sans juger le départ', (plan) => {
    const text = unstyled(
      renderScreen(screen, { ...initialState(), outing: { active: true, ...plan, startedAt: 0 } }, { now: 0, base: 'https://h/' }),
    );
    expect(text).toContain(`SORTIE EN COURS : ${planLabel(plan)}.`);
    expect(text).toContain('curl -X POST ${B}sortie/retour/');
    expect(text).not.toContain('DÉPART');
  });
});
