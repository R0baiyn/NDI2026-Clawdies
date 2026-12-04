import { describe, expect, it } from 'vitest';
import { ACTIONS, type ActionRequest, applyAction, stripControlChars } from './actions';
import { initialState, isSharedState, type SharedState } from './state';

const NOW = 1_764_800_000_000;

const post = (path: string, body: Record<string, unknown> = {}): ActionRequest => ({ method: 'POST', path, body });

function applied(request: ActionRequest, state: SharedState = initialState()): SharedState {
  const result = applyAction(state, request, NOW);
  if (!result.ok) throw new Error(result.error);
  return result.state;
}

describe('ACTIONS', () => {
  it('ne contient que des données : survit à un aller-retour JSON', () => {
    expect(JSON.parse(JSON.stringify(ACTIONS))).toEqual(ACTIONS);
  });

  it('a des chemins uniques et ASCII', () => {
    const paths = Object.values(ACTIONS).map((spec) => spec.path);

    expect(new Set(paths).size).toBe(paths.length);
    expect(paths.every((path) => /^[a-z0-9/{}]+$/.test(path))).toBe(true);
  });
});

describe('applyAction, cas valides', () => {
  const cases: [string, ActionRequest, (state: SharedState) => unknown, unknown][] = [
    ['tâche faite', post('/taches/panneaux/fait'), (s) => s.tasksDone.panneaux, true],
    ['tâche défaite', post('/taches/panneaux/defait'), (s) => s.tasksDone.panneaux, false],
    ['valeur d’une tâche (texte de formulaire)', post('/taches/citerne/valeur', { valeur: '120' }), (s) => s.taskValues.citerne, 120],
    ['valeur d’une tâche (nombre JSON)', post('/taches/sol/valeur', { valeur: 68 }), (s) => s.taskValues.sol, 68],
    ['valeur d’une tâche, qui la marque faite', post('/taches/sol/valeur', { valeur: 68 }), (s) => s.tasksDone.sol, true],
    ['acquittement d’alerte', post('/alertes/orage/acquitter'), (s) => s.alertsAcknowledged.orage, true],
    [
      'départ en sortie',
      post('/sortie/depart', { duree: 'demi-journee', mode: 'qrx16' }),
      (s) => s.outing,
      { active: true, duration: 'demi-journee', mode: 'qrx16', startedAt: NOW },
    ],
    ['retour de sortie', post('/sortie/retour'), (s) => s.outing.active, false],
    ['message du QG', post('/qg/message', { texte: '  Orage à 17 h, restez au camp.  ' }), (s) => s.hqMessage, 'Orage à 17 h, restez au camp.'],
    ['signe de vie', post('/qg/signe'), (s) => s.lastSignOfLife, NOW],
    ['SOS', post('/sos'), (s) => s.sos, { active: true, at: NOW }],
    ['annulation du SOS', post('/sos/annuler'), (s) => s.sos.active, false],
    ['score de réflexes', post('/vigilance/reflexes', { score: '87' }), (s) => s.vigilance.reflexes, 87],
    ['score de cartes', post('/vigilance/cartes', { score: 100 }), (s) => s.vigilance.cards, 100],
    ['chemin avec barre finale', post('/sos/'), (s) => s.sos.active, true],
  ];

  it.each(cases)('%s', (_label, request, read, expected) => {
    const state = applied(request);

    expect(read(state)).toEqual(expected);
    expect(state.lastSignOfLife).toBe(NOW);
    expect(isSharedState(state)).toBe(true);
  });

  it('ne modifie pas l’état reçu', () => {
    const state = initialState();

    applied(post('/taches/panneaux/fait'), state);

    expect(state).toEqual(initialState());
  });
});

describe('applyAction, cas refusés', () => {
  const cases: [string, ActionRequest, string][] = [
    ['chemin inconnu', post('/admin'), 'Chemin inconnu.'],
    ['chemin vide', post(''), 'Chemin inconnu.'],
    ['méthode GET', { method: 'GET', path: '/sos', body: {} }, 'Méthode non permise : utiliser POST.'],
    ['tâche inconnue', post('/taches/pirate/fait'), 'Paramètre id inconnu.'],
    ['valeur sur une tâche sans valeur', post('/taches/panneaux/valeur', { valeur: '3' }), 'Paramètre id inconnu.'],
    ['alerte inconnue', post('/alertes/tsunami/acquitter'), 'Paramètre id inconnu.'],
    ['valeur manquante', post('/taches/citerne/valeur'), 'Champ manquant : valeur.'],
    ['valeur négative', post('/taches/citerne/valeur', { valeur: '-1' }), 'valeur doit être un entier entre 0 et 9999.'],
    ['valeur trop grande', post('/taches/citerne/valeur', { valeur: 10_000 }), 'valeur doit être un entier entre 0 et 9999.'],
    ['valeur décimale', post('/taches/citerne/valeur', { valeur: 1.5 }), 'valeur doit être un entier entre 0 et 9999.'],
    ['valeur textuelle', post('/taches/citerne/valeur', { valeur: '12abc' }), 'valeur doit être un entier entre 0 et 9999.'],
    ['durée hors liste', post('/sortie/depart', { duree: '3j', mode: 'pied' }), 'Valeur non permise pour duree : 2h, demi-journee, 4j.'],
    ['mode manquant', post('/sortie/depart', { duree: '2h' }), 'Champ manquant : mode.'],
    ['message trop long', post('/qg/message', { texte: 'x'.repeat(61) }), 'texte doit être un texte de 60 caractères au plus.'],
    ['message non textuel', post('/qg/message', { texte: 42 }), 'texte doit être un texte de 60 caractères au plus.'],
    ['score au-dessus de 100', post('/vigilance/reflexes', { score: '101' }), 'score doit être un entier entre 0 et 100.'],
  ];

  it.each(cases)('%s', (_label, request, error) => {
    expect(applyAction(initialState(), request, NOW)).toEqual({ ok: false, error });
  });

  it('laisse l’état inchangé quand une valeur sort de la liste blanche, même après une écriture valide', () => {
    const state = initialState();

    const result = applyAction(state, post('/sortie/depart', { duree: '2h', mode: 'parapente' }), NOW);

    expect(result.ok).toBe(false);
    expect(state).toEqual(initialState());
  });

  it('refuse une clé d’état absente de l’état au lieu de l’ajouter', () => {
    const actions = { rogue: { method: 'POST', path: '/rogue', params: {}, set: { 'vigilance.admin': { const: true } } } } as const;

    const result = applyAction(initialState(), post('/rogue'), NOW, actions);

    expect(result).toEqual({ ok: false, error: "Clé d'état inconnue : vigilance.admin." });
  });

  it('refuse de descendre dans une valeur qui n’est pas un objet', () => {
    const actions = { deep: { method: 'POST', path: '/deep', params: {}, set: { 'hqMessage.length': { const: null } } } } as const;

    expect(applyAction(initialState(), post('/deep'), NOW, actions).ok).toBe(false);
  });
});

describe('textes reçus', () => {
  it('retire les caractères de contrôle du message du QG', () => {
    const state = applied(post('/qg/message', { texte: 'Ra\u0007ppel\u001b[2J\u0000 eau\u009b !' }));

    expect(state.hqMessage).toBe('Rappel[2J eau !');
  });

  it.each([
    ['tabulation et retour à la ligne', 'a\tb\nc', 'abc'],
    ['DEL', 'a\u007fb', 'ab'],
    ['accents et émoji conservés', 'Été 🌵', 'Été 🌵'],
  ])('stripControlChars : %s', (_label, input, expected) => {
    expect(stripControlChars(input)).toBe(expected);
  });

  it('compte les caractères et non les unités UTF-16', () => {
    expect(applied(post('/qg/message', { texte: '🌵'.repeat(60) })).hqMessage).toHaveLength(120);
  });
});

describe('position partagée avec le QG', () => {
  it('garde la position en centièmes de degré, avec l’heure', () => {
    const state = applied(post('/qg/position', { lat: '4361', lon: '387' }));

    expect(state.position).toEqual({ lat100: 4361, lon100: 387, at: NOW });
    expect(isSharedState(state)).toBe(true);
  });

  it.each([
    ['latitude hors du globe', { lat: 9001, lon: 0 }],
    ['longitude hors du globe', { lat: 0, lon: -18001 }],
    ['position trop précise', { lat: '43.6123', lon: 3 }],
    ['champ manquant', { lat: 1 }],
  ])('refuse une %s', (_label, body) => {
    expect(applyAction(initialState(), post('/qg/position', body), NOW).ok).toBe(false);
  });

  it('s’efface quand l’explorateur arrête le partage', () => {
    const shared = applied(post('/qg/position', { lat: -2473, lon: 1529 }));

    expect(applied(post('/qg/position/retirer'), shared).position).toEqual({ lat100: null, lon100: null, at: null });
  });
});
