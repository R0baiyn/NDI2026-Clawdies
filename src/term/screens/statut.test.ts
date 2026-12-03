import { describe, expect, it } from 'vitest';
import { activeAlerts } from '../../domain/alerts';
import { MISSION } from '../../domain/mission';
import { initialState, type SharedState } from '../../domain/state';
import { overdueTasks } from '../../domain/tasks';
import { hqReport } from '../../domain/vigilance';
import { instantAtLocalHour } from '../clock';
import { unstyled } from '../layout';
import { renderScreen } from '../segments';
import { screen } from './statut';

const MINUTE = 60_000;
/** Minuit au Namib : aucune tâche en retard, seuls âge et scores jouent. */
const NOW = instantAtLocalHour(0);

const render = (state: SharedState, now = NOW) =>
  unstyled(renderScreen(screen, state, { now, base: 'https://h/' }));

function stateOf(silentMinutes: number | null, reflexes: number | null, cards: number | null): SharedState {
  const state = initialState();
  state.lastSignOfLife = silentMinutes === null ? null : NOW - silentMinutes * MINUTE;
  state.vigilance = { reflexes, cards };
  return state;
}

const AGES = [null, -5, 0, 29, 30, 119, 120, 600];
const SCORES = [null, 0, 49, 50, 100];
const grid = AGES.flatMap((age) => SCORES.flatMap((reflexes) => SCORES.map((cards) => [age, reflexes, cards] as const)));

describe('écran statut', () => {
  it('est servi sur /statut', () => {
    expect(screen.path).toBe('/statut');
  });

  it.each(grid)('donne le statut de hqReport (silence %s min, réflexes %s, cartes %s)', (age, reflexes, cards) => {
    const state = stateOf(age, reflexes, cards);
    expect(render(state)).toContain(`STAR COMMAND   ${hqReport(state, NOW).status} `);
  });

  it.each([
    [null, 'aucun reçu'],
    [0, "à l'instant"],
    [3, "il y a plus d'une minute"],
    [45, 'il y a plus de 30 min'],
    [90, "il y a plus d'une heure"],
    [300, 'il y a plus de 2 h'],
  ])('date le dernier signe de vie (%s min)', (age, text) => {
    expect(render(stateOf(age, null, null))).toContain(`Dernier signe de vie : ${text}`);
  });

  it.each([
    [null, 'Réflexes : pas encore joué'],
    [12, 'Réflexes : 12/100 (sous 50 : RALENTI)'],
    [87, 'Réflexes : 87/100\n'],
  ])('montre le score de réflexes %s', (score, text) => {
    expect(render(stateOf(0, score, null))).toContain(text);
  });

  it('montre le message du QG, nettoyé, ou « aucun »', () => {
    expect(render(initialState())).toContain('Message du QG : (aucun)');
    const state = initialState();
    state.hqMessage = 'Bien reçu ☀';
    expect(render(state)).toContain('Message du QG : Bien reçu ?');
  });

  it('signale un SOS actif et dit comment l’annuler', () => {
    const state = initialState();
    state.sos = { active: true, at: NOW };
    expect(render(state)).toContain('SOS ACTIF\nAnnuler : curl -X POST ${B}sos/annuler/');
    expect(render(initialState())).not.toContain('SOS ACTIF');
  });

  it('donne la commande pour envoyer un message', () => {
    expect(render(initialState())).toContain('curl -d "texte=Tenez bon, on vous suit" ${B}qg/message/');
  });

  it('dit l’heure locale qu’il a utilisée', () => {
    expect(render(initialState(), instantAtLocalHour(14))).toContain('à 14 h, heure du Namib (UTC+2)');
  });
});

/** État où seules les tâches de `late` restent à faire. */
function withLate(late: readonly string[], change: (state: SharedState) => void = () => undefined): SharedState {
  const state = initialState();
  for (const id of Object.keys(state.tasksDone)) state.tasksDone[id] = !late.includes(id);
  change(state);
  return state;
}

const TASK_IDS = MISSION.tasks.map((task) => task.id);
const HOURS = [0, 7, 8, 9, 10, 14, 19, 20, 23];
const LATE_SETS: readonly (readonly string[])[] = [[], ['citerne'], ['panneaux'], ['citerne', 'panneaux'], ['toile', 'journal'], ['citerne', 'sol', 'journal'], TASK_IDS];

describe('écran statut à l’heure du Namib', () => {
  it.each(HOURS.flatMap((hour) => LATE_SETS.map((late) => [hour, late] as const)))(
    'compte les tâches en retard dans le statut de hqReport (%i h, %j à faire)',
    (hour, late) => {
      const now = instantAtLocalHour(hour);
      for (const [reflexes, age] of [[null, 0], [80, 0], [10, 0], [80, 40], [80, 200]] as const) {
        const state = withLate(late, (s) => {
          s.vigilance.reflexes = reflexes;
          s.lastSignOfLife = now - age * MINUTE;
        });
        expect(render(state, now)).toContain(`STAR COMMAND   ${hqReport(state, now).status} `);
      }
    },
  );

  it.each(HOURS)('liste les tâches en retard d’overdueTasks à %i h, et « aucune » sinon', (hour) => {
    const now = instantAtLocalHour(hour);
    const state = withLate(['citerne', 'toile', 'journal']);
    const late = overdueTasks(state, now);
    const text = render(state, now);
    for (const task of MISSION.tasks) expect(text.includes(`  - ${task.title} (`)).toBe(late.includes(task));
    expect(text.includes(`Tâches en retard à ${String(hour).padStart(2, '0')} h :\n  aucune`)).toBe(late.length === 0);
  });

  it.each([3, 14, 17, 19, 21, 23])('liste les alertes d’activeAlerts à %i h, avec leur commande d’acquittement', (hour) => {
    const now = instantAtLocalHour(hour);
    const state = initialState();
    state.alertsAcknowledged.chaleur = true;
    const active = activeAlerts(state, now);
    const text = render(state, now);
    for (const alert of MISSION.alerts) {
      expect(text.includes(`curl -X POST ${'${B}'}alertes/${alert.id}/acquitter/`)).toBe(active.includes(alert));
    }
    expect(text).toContain('Alertes actives');
    expect(text.includes(`à ${String(hour).padStart(2, '0')} h :\n  aucune\n\nMessage`)).toBe(active.length === 0);
  });
});
