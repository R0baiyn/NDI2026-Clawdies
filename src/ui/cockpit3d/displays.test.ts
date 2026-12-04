import { describe, expect, it } from 'vitest';
import { checkGate } from '../../domain/gate';
import { MISSION } from '../../domain/mission';
import { initialState, type SharedState } from '../../domain/state';
import { localHour, nextTask } from '../../domain/tasks';
import { decideRaid } from '../../domain/verdict';
import { hqReport, SILENCE_AFTER_MS } from '../../domain/vigilance';
import { VALUE_STEPS } from '../screens/tache';
import { windowText } from '../screens/verdict';
import { RETURN_TEXT, SOS_SENT_TEXT } from '../sos';
import { TASK_VALUE_MAX } from '../../domain/actions';
import type { Inputs, Local } from './bindings';
import type { DisplayContent, DisplayLine } from './contract';
import { DISPLAY_ANNOUNCE_KEYS, DISPLAY_COMMANDS, DISPLAY_CONTENTS } from './displays';
import { DISPLAYS } from './panel';
import { drawScreen, screenSize, type ScreenContext } from './screen';

const NOW = Date.UTC(2026, 11, 4, 6, 0);
const LOCAL: Local = { plan: { duration: '2h', mode: 'pied' }, sosArmed: false, draft: null, skipped: [], error: null, offline: null };
const inputs = (state: SharedState = initialState(), local: Local = LOCAL, now = NOW): Inputs => ({ state, now, mission: MISSION, local });

/** Mission au paquetage complet pour un raid de 2 h : la porte s'ouvre. */
const PACKED = { ...MISSION, pack: MISSION.pack.map((item) => (item.id === 'foulard' ? { ...item, level: 1 } : item)) };

const texts = ({ lines }: DisplayContent): string[] => lines.flatMap((line) => (line.kind === 'text' ? [line.text] : []));
const buttons = ({ lines }: DisplayContent): string[] => lines.flatMap((line) => (line.kind === 'button' ? [line.control] : []));
const press = (display: string, control: string, given: Inputs) => DISPLAY_COMMANDS[display]?.[control]?.(given) ?? null;

/** Tâches faites jusqu'à ce que la prochaine soit de cette preuve. */
function stateWithNext(proof: 'done' | 'value'): SharedState {
  const state = initialState();
  for (let next = nextTask(state, MISSION.gauges); next; next = nextTask(state, MISSION.gauges)) {
    if (next.task.proof === proof) return state;
    state.tasksDone[next.task.id] = true;
  }
  throw new Error(`aucune tâche ${proof}`);
}

describe('contenu des écrans', () => {
  it('chaque écran de la planche a un contenu, avec un titre', () => {
    for (const id of ['center', 'tache', 'carte', 'porte', 'qg']) expect(DISPLAY_CONTENTS[id](inputs()).title).not.toBe('');
  });

  it('verdict : les raisons et la fenêtre, pas le risque ni la décision (instruments)', () => {
    const verdict = decideRaid(MISSION, LOCAL.plan, localHour(NOW));
    const content = DISPLAY_CONTENTS.center(inputs());
    expect(texts(content)).toEqual([...verdict.reasons, windowText(verdict, localHour(NOW))]);
  });

  it('tâche faite d’un geste : son titre, son geste, « Fait » et « Pas fait »', () => {
    const state = stateWithNext('done');
    const task = nextTask(state, MISSION.gauges)?.task;
    const content = DISPLAY_CONTENTS.tache(inputs(state));
    expect(content.title).toBe(task?.title);
    expect(texts(content)).toContain(task?.gesture);
    expect(buttons(content)).toEqual(['done', 'skip']);
  });

  it('tâche à valeur : la valeur en cours et les boutons − + Valider', () => {
    const state = stateWithNext('value');
    const task = nextTask(state, MISSION.gauges)?.task;
    const start = (VALUE_STEPS[task?.unit ?? ''] ?? { start: 0 }).start;
    const content = DISPLAY_CONTENTS.tache(inputs(state));
    expect(texts(content)).toContain(`${start} ${task?.unit ?? ''}`.trim());
    expect(buttons(content)).toEqual(['submit', 'minus', 'plus']);
  });

  it.each(['done', 'value'] as const)('tâche (%s) en retard : chaque bouton tient sur l’écran du carnet et y est dessiné', (proof) => {
    const slot = DISPLAYS.find((display) => display.id === 'tache');
    if (!slot) throw new Error('écran tache attendu');
    // Contexte 2D muet : seule compte la place réservée à chaque ligne.
    const context = { measureText: (text: string) => ({ width: text.length * 8 }) };
    const silent = new Proxy(context, { get: (target, key) => (key in target ? target[key as 'measureText'] : () => undefined) });
    const content = DISPLAY_CONTENTS.tache(inputs(stateWithNext(proof), LOCAL, Date.UTC(2026, 11, 4, 20, 0)));
    const drawn = drawScreen(silent as unknown as ScreenContext, screenSize(...slot.size), content).map((rect) => rect.control);
    expect(drawn).toEqual(buttons(content));
  });

  it('tâches : en retard en fin de journée, toutes faites à la fin', () => {
    const late = DISPLAY_CONTENTS.tache(inputs(initialState(), LOCAL, Date.UTC(2026, 11, 4, 20, 0)));
    expect(texts(late).some((line) => /^En retard : \d+ tâches?\.$/.test(line))).toBe(true);
    const done = { ...initialState(), tasksDone: Object.fromEntries(MISSION.tasks.map((task) => [task.id, true])) };
    expect(texts(DISPLAY_CONTENTS.tache(inputs(done)))).toEqual(['Toutes les tâches du jour sont faites.']);
  });

  it('carte : la trace entière, dans le carré de 0 à 1, camp marqué', () => {
    const plot = DISPLAY_CONTENTS.carte(inputs()).lines.find((line): line is Extract<DisplayLine, { kind: 'plot' }> => line.kind === 'plot');
    expect(plot?.path).toHaveLength(MISSION.gpsTrace.length);
    for (const [x, y] of plot?.path ?? []) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(1);
    }
    expect(plot?.marks?.[0].label).toBe(MISSION.camp.name);
  });

  it('porte : ce qui manque et pourquoi, ou « Je sors » si la porte est ouverte', () => {
    const plans = [
      { duration: '2h', mode: 'pied' },
      { duration: '4j', mode: 'pied' },
    ] as const;
    for (const plan of plans) {
      const content = DISPLAY_CONTENTS.porte({ ...inputs(initialState(), { ...LOCAL, plan }), mission: PACKED });
      const check = checkGate(PACKED, plan);
      const missing = check.lines.filter((line) => !line.ok).length;
      expect(texts(content)).toHaveLength(check.blocked ? missing + 1 : 1);
      expect(buttons(content)).toEqual(check.blocked ? [] : ['go']);
    }
    expect(buttons(DISPLAY_CONTENTS.porte({ ...inputs(), mission: PACKED }))).toEqual(['go']);
  });

  it('porte pendant une sortie : « Je suis rentré »', () => {
    const away: SharedState = { ...initialState(), outing: { active: true, duration: '2h', mode: 'pied', startedAt: NOW } };
    expect(buttons(DISPLAY_CONTENTS.porte(inputs(away)))).toEqual(['back']);
  });

  it('QG : raisons du statut, dernier signe, message', () => {
    const state: SharedState = { ...initialState(), lastSignOfLife: NOW - SILENCE_AFTER_MS, hqMessage: 'Tempête au nord' };
    const lines = texts(DISPLAY_CONTENTS.qg(inputs(state)));
    expect(lines[0]).toBe(RETURN_TEXT);
    expect(lines[1]).toMatch(/^Aucun signe de vie depuis/);
    const slow: SharedState = { ...initialState(), lastSignOfLife: null, vigilance: { reflexes: 10, cards: 10 } };
    const report = hqReport(slow, Date.UTC(2026, 11, 4, 20, 0));
    expect(report.reasons.length).toBeGreaterThan(2);
    expect(texts(DISPLAY_CONTENTS.qg(inputs(slow, LOCAL, Date.UTC(2026, 11, 4, 20, 0))))).toHaveLength(2 + 3);
    expect(lines.at(-1)).toBe('Message : Tempête au nord');
    expect(texts(DISPLAY_CONTENTS.qg(inputs())).at(-1)).toBe('Aucun message du QG.');
  });
});

describe('boutons des écrans', () => {
  it('« Fait » envoie l’action de la tâche ; rien sur une tâche à valeur', () => {
    const state = stateWithNext('done');
    const id = nextTask(state, MISSION.gauges)?.task.id;
    expect(press('tache', 'done', inputs(state))).toEqual({ send: { method: 'POST', path: `/taches/${id}/fait`, body: {} } });
    expect(press('tache', 'done', inputs(stateWithNext('value')))).toBeNull();
  });

  it('« Pas fait » envoie l’action « défait » et passe à la tâche « Fait » suivante ; toutes passées, on repart du début', () => {
    const doneTasks = MISSION.tasks.filter((task) => task.proof === 'done');
    const state = stateWithNext('done');
    let local = LOCAL;
    const seen: string[] = [];
    for (let turn = 0; turn < doneTasks.length; turn += 1) {
      const title = DISPLAY_CONTENTS.tache(inputs(state, local)).title;
      const task = MISSION.tasks.find((candidate) => candidate.title === title);
      if (task?.proof !== 'done') break;
      seen.push(task.id);
      const result = press('tache', 'skip', inputs(state, local));
      expect(result?.send).toEqual({ method: 'POST', path: `/taches/${task.id}/defait`, body: {} });
      local = result?.local ?? local;
    }
    expect(seen.length).toBeGreaterThan(1);
    expect(new Set(seen).size).toBe(seen.length);
    expect(local.skipped).toEqual(seen);
  });

  it('« Pas fait » repart du début quand la tâche montrée était déjà passée', () => {
    const state = stateWithNext('done');
    const first = nextTask(state, MISSION.gauges)?.task.id ?? '';
    const everything = { ...LOCAL, skipped: MISSION.tasks.map((task) => task.id) };
    expect(DISPLAY_CONTENTS.tache(inputs(state, everything)).title).toBe(DISPLAY_CONTENTS.tache(inputs(state)).title);
    expect(press('tache', 'skip', inputs(state, everything))?.local?.skipped).toEqual([first]);
  });

  it('« Pas fait » ne fait rien sur une tâche à valeur ni quand tout est fait', () => {
    const done = { ...initialState(), tasksDone: Object.fromEntries(MISSION.tasks.map((task) => [task.id, true])) };
    expect(press('tache', 'skip', inputs(done))).toBeNull();
    expect(press('tache', 'skip', inputs(stateWithNext('value')))).toBeNull();
  });

  it('− et + changent la valeur en cours, Valider l’envoie et la remet à zéro', () => {
    const state = stateWithNext('value');
    const task = nextTask(state, MISSION.gauges)?.task;
    const { step, start } = VALUE_STEPS[task?.unit ?? ''] ?? { step: 1, start: 0 };
    const plus = press('tache', 'plus', inputs(state));
    expect(plus?.local?.draft).toEqual({ taskId: task?.id, value: start + step });
    const minus = press('tache', 'minus', inputs(state, plus?.local));
    expect(minus?.local?.draft?.value).toBe(start);
    expect(press('tache', 'submit', inputs(state, plus?.local))).toEqual({
      local: { ...LOCAL, draft: null },
      send: { method: 'POST', path: `/taches/${task?.id}/valeur`, body: { valeur: start + step } },
    });
    expect(press('tache', 'plus', inputs(stateWithNext('done')))).toBeNull();
    expect(press('tache', 'submit', inputs(stateWithNext('done')))).toBeNull();
  });

  it('« Je sors » envoie le départ du raid envisagé si la porte est ouverte ; « Je suis rentré » le retour', () => {
    expect(checkGate(PACKED, LOCAL.plan).blocked).toBe(false);
    expect(press('porte', 'go', { ...inputs(), mission: PACKED })).toEqual({
      send: { method: 'POST', path: '/sortie/depart', body: { duree: '2h', mode: 'pied' } },
    });
    expect(press('porte', 'go', inputs())).toBeNull();
    expect(press('porte', 'back', inputs())).toBeNull();
    const away: SharedState = { ...initialState(), outing: { active: true, duration: '2h', mode: 'pied', startedAt: NOW } };
    expect(press('porte', 'back', inputs(away))).toEqual({ send: { method: 'POST', path: '/sortie/retour', body: {} } });
    expect(press('porte', 'go', inputs(away))).toBeNull();
  });
});

describe('régressions de la relecture', () => {
  it('constat 1 : la radio du QG montre le SOS envoyé et la proposition de retour (textes du bouton SOS)', () => {
    const at = NOW - 10 * 60_000;
    const state: SharedState = { ...initialState(), sos: { active: true, at }, lastSignOfLife: at };
    const lines = texts(DISPLAY_CONTENTS.qg(inputs(state)));
    expect(lines.slice(0, 2)).toEqual([SOS_SENT_TEXT, RETURN_TEXT]);
  });

  it('constat 2 : une action refusée s’affiche en tête de l’écran pressé, la liaison perdue sur la radio', () => {
    const local: Local = { ...LOCAL, error: { display: 'porte', message: 'Porte fermée.' }, offline: 'réseau coupé' };
    expect(texts(DISPLAY_CONTENTS.porte(inputs(initialState(), local)))[0]).toBe('Porte fermée.');
    expect(texts(DISPLAY_CONTENTS.tache(inputs(initialState(), local)))[0]).not.toBe('Porte fermée.');
    expect(texts(DISPLAY_CONTENTS.qg(inputs(initialState(), local)))[0]).toBe('Liaison perdue : réseau coupé');
  });

  it('constat 5 : « + » s’arrête à la borne du poste classique (TASK_VALUE_MAX)', () => {
    const state = stateWithNext('value');
    const taskId = nextTask(state, MISSION.gauges)?.task.id ?? '';
    const plus = press('tache', 'plus', inputs(state, { ...LOCAL, draft: { taskId, value: TASK_VALUE_MAX } }));
    expect(plus?.local?.draft?.value).toBe(TASK_VALUE_MAX);
  });

  it('constat 3 : la clé d’annonce de la radio ne bouge pas avec les minutes, mais bouge avec le statut', () => {
    const state: SharedState = { ...initialState(), lastSignOfLife: NOW };
    const key = (now: number) => DISPLAY_ANNOUNCE_KEYS.qg({ ...inputs(state), now });
    expect(key(NOW + 60_000)).toBe(key(NOW + 5 * 60_000));
    expect(texts(DISPLAY_CONTENTS.qg({ ...inputs(state), now: NOW + SILENCE_AFTER_MS + 60_000 }))).not.toEqual(
      texts(DISPLAY_CONTENTS.qg({ ...inputs(state), now: NOW + SILENCE_AFTER_MS + 120_000 })),
    );
    expect(key(NOW + SILENCE_AFTER_MS + 60_000)).toBe(key(NOW + SILENCE_AFTER_MS + 120_000));
    expect(key(NOW + 60_000)).not.toBe(key(NOW + SILENCE_AFTER_MS));
  });
});
