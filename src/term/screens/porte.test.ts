import { describe, expect, it } from 'vitest';
import { checkGate } from '../../domain/gate';
import { MISSION } from '../../domain/mission';
import { initialState, OUTING_DURATIONS, OUTING_MODES, type OutingDuration, type OutingMode } from '../../domain/state';
import { unstyled } from '../layout';
import { renderScreen } from '../segments';
import { gateLines, screen } from './porte';

function render(duration: OutingDuration | '', mode: OutingMode | '') {
  const state = initialState();
  Object.assign(state.outing, { duration, mode });
  return unstyled(renderScreen(screen, state, { now: 0, base: 'https://h/' }));
}

const plans = OUTING_DURATIONS.flatMap((duration) => OUTING_MODES.map((mode) => ({ duration, mode })));

describe('écran porte', () => {
  it('est servi sur /porte', () => {
    expect(screen.path).toBe('/porte');
  });

  it.each(plans)('a une ligne par équipement, rouge seulement si checkGate la refuse ($duration $mode)', (plan) => {
    const text = render(plan.duration, plan.mode);
    const check = checkGate(MISSION, plan);

    for (const line of check.lines) expect(text).toMatch(new RegExp(`${line.ok ? '✔' : '✘'} ${line.label}`));
    expect(text.match(/✘/g)?.length ?? 0).toBe(check.lines.filter((line) => !line.ok).length);
    expect(text).toContain(check.blocked ? 'DÉPART BLOQUÉ' : 'DÉPART POSSIBLE');
  });

  it('dit pourquoi une ligne est rouge', () => {
    expect(render('2h', 'pied')).toContain('Foulard absent');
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
});
