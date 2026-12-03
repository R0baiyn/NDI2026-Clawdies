import { describe, expect, it } from 'vitest';
import { campGauges } from '../../domain/camp';
import { MISSION } from '../../domain/mission';
import { initialState, type SharedState } from '../../domain/state';
import { nextTask, overdueTasks, TASK_DUE_HOUR } from '../../domain/tasks';
import { instantAtLocalHour } from '../clock';
import { unstyled } from '../layout';
import { renderScreen } from '../segments';
import { doneCommand, overdueAt, screen } from './taches';

const TASK_IDS = MISSION.tasks.map((task) => task.id);

const render = (state: SharedState) => unstyled(renderScreen(screen, state, { now: 0, base: 'https://h/' }));

/** État où les tâches marquées d'un bit de `mask` sont faites. */
function doneByMask(mask: number): SharedState {
  const state = initialState();
  TASK_IDS.forEach((id, bit) => (state.tasksDone[id] = (mask & (1 << bit)) !== 0));
  return state;
}

const gaugeLevel = (text: string, label: string) => Number(new RegExp(`${label} +\\[[█░]+\\] +(\\d+) %`).exec(text)?.[1]);

describe('écran taches', () => {
  it('est servi sur /taches', () => {
    expect(screen.path).toBe('/taches');
  });

  it.each([null, 0, 119, 120, 190, 9999])('met en avant la prochaine tâche de nextTask, pour chaque combinaison de tâches faites (citerne à %s L)', (litres) => {
    for (let mask = 0; mask < 1 << TASK_IDS.length; mask++) {
      const state = doneByMask(mask);
      state.taskValues.citerne = litres;
      const next = nextTask(state);
      const text = render(state);
      if (next === null) expect(text).toContain('Toutes les tâches du jour sont faites.');
      else expect(text).toContain(`PROCHAINE TÂCHE ▶ ${next.task.title}${next.reason === 'gauge' ? ' (jauge basse)' : '\n'}`);
    }
  });

  it.each([0, 1, 50, 119, 120, 121, 199, 200, 201, 9999])('montre la jauge d’eau de campGauges pour %i L relevés', (litres) => {
    const state = initialState();
    state.tasksDone.citerne = true;
    state.taskValues.citerne = litres;
    const text = render(state);
    expect(gaugeLevel(text, 'Eau')).toBe(campGauges(state).water);
    expect(text).toContain(`[x] Niveau de la citerne`);
    expect(text).toMatch(new RegExp(`Niveau de la citerne +${litres} L`));
  });

  it.each([
    ['vierge', initialState()],
    ['panneaux et toile faits', doneByMask(0b110)],
    ['citerne faite sans relevé', doneByMask(0b1)],
  ])('montre les trois jauges de campGauges (%s)', (_, state) => {
    const text = render(state);
    const gauges = campGauges(state);
    expect([gaugeLevel(text, 'Énergie'), gaugeLevel(text, 'Eau'), gaugeLevel(text, 'Abri')]).toEqual([
      gauges.energy,
      gauges.water,
      gauges.shelter,
    ]);
  });

  it('double la couleur d’une jauge du mot « ok » ou « basse », jamais sans mot', () => {
    const text = render(initialState());

    expect(text).toMatch(/Énergie .* 72 % {2}ok/);
    expect(text).toMatch(/Abri .* 85 % {2}ok/);
    expect(text).toMatch(/Eau .* 58 % {2}basse/);
  });

  it('signale une jauge basse', () => {
    expect(render(initialState())).toMatch(/Eau .* 58 % {2}basse/);
  });

  it.each(MISSION.tasks)('écrit la commande qui marque $id faite, à côté de la tâche', (task) => {
    expect(render(initialState())).toContain(`${task.title}`);
    expect(render(initialState())).toContain(doneCommand(task));
  });

  it.each([
    ['citerne', 'curl -d valeur=120 ${B}taches/citerne/valeur/'],
    ['panneaux', 'curl -X POST ${B}taches/panneaux/fait/'],
  ])('donne pour %s la commande %s', (id, command) => {
    expect(doneCommand(MISSION.tasks.find((task) => task.id === id) ?? MISSION.tasks[0])).toBe(command);
  });

  it('marque une tâche faite sans relevé comme « fait »', () => {
    expect(render(doneByMask(0b1001))).toMatch(/\[x\] Relevé du sol +fait/);
  });

  it('ne dit plus « jauge basse » quand un relevé a remonté la jauge, même tâche défaite', () => {
    const state = initialState();
    state.taskValues.citerne = 190;
    const text = render(state);
    expect(text).toContain('PROCHAINE TÂCHE ▶ Niveau de la citerne\n');
    expect(text).toMatch(/Eau +\[[█░]+\] +95 %/);
  });
});

describe('écran taches à l’heure du Namib', () => {
  const renderAt = (state: SharedState, hour: number) =>
    unstyled(renderScreen(screen, state, { now: instantAtLocalHour(hour), base: 'https://h/' }));
  const row = (text: string, title: string) => text.split('\n').find((line) => line.startsWith('[') && line.includes(` ${title} `)) ?? '';

  it.each(MISSION.tasks)('marque $id en retard dès son heure au Namib, pas une heure avant', (task) => {
    const due = TASK_DUE_HOUR[task.id] ?? 24;
    expect(row(renderAt(initialState(), due - 1), task.title)).not.toContain('EN RETARD');
    expect(row(renderAt(initialState(), due), task.title)).toContain('EN RETARD');
  });

  it.each([0, 9, 14, 23])('suit overdueTasks pour chaque tâche à %i h', (hour) => {
    const late = overdueTasks(initialState(), instantAtLocalHour(hour)).map((task) => task.id);
    const text = renderAt(initialState(), hour);
    for (const task of MISSION.tasks) expect(row(text, task.title).includes('EN RETARD')).toBe(late.includes(task.id));
    expect(overdueAt('journal', hour)).toBe(late.includes('journal'));
  });

  it('ne marque plus une tâche faite, et dit l’heure utilisée', () => {
    const state = initialState();
    state.tasksDone.citerne = true;
    const text = renderAt(state, 23);
    expect(row(text, 'Niveau de la citerne')).not.toContain('EN RETARD');
    expect(text).toContain('il est 23 h au Namib (UTC+2)');
  });
});
