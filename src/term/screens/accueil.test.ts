import { describe, expect, it } from 'vitest';
import { ACTIONS } from '../../domain/actions';
import { initialState } from '../../domain/state';
import { TERM_WIDTH, unstyled, visibleWidth } from '../layout';
import { renderScreen, type TermScreen } from '../segments';
import { homeScreen } from './accueil';

const VERDICT: TermScreen = { path: '/verdict', title: 'Verdict de raid', segments: [] };
const BASE = 'https://webinfo.iutmontp.univ-montp2.fr/~login/NuitInfo/';

const render = (base = BASE) => renderScreen(homeScreen([VERDICT]), initialState(), { now: 0, base });

describe('accueil', () => {
  it('est servi à la racine', () => {
    expect(homeScreen([]).path).toBe('/');
  });

  it.each(['NAMIB 121', 'désert du Namib', 'Star Command', BASE, 'verdict/', 'Verdict de raid', 'api/etat/'])(
    'contient %j',
    (text) => {
      expect(render()).toContain(text);
    },
  );

  it.each(Object.values(ACTIONS).map((spec) => spec.path))('liste l’action %s', (path) => {
    expect(render()).toContain(`${path.slice(1)}/`);
  });

  it.each([
    ['les champs à liste blanche', 'duree=2h|demi-journee|4j'],
    ['les champs entiers', 'valeur=0..9999'],
    ['les champs texte', 'texte=(texte, 60 car. max)'],
    ['les actions sans champ', '(sans champ : curl -X POST)'],
    ['les identifiants permis', '{id} : citerne, panneaux, toile, sol, qrx16, ch2019, journal'],
  ])('décrit %s', (_, text) => {
    expect(render()).toContain(text);
  });

  it('reste lisible sans couleurs : bandeau, nom, propos et commandes y sont encore', () => {
    const bare = unstyled(render());

    expect(bare).not.toContain('');
    for (const text of ['QrX16', 'NAMIB 121 · cockpit de poche', 'ÉCRANS', 'ACTIONS', 'curl -d champ=valeur']) {
      expect(bare).toContain(text);
    }
  });

  it('ne joue aucune animation sur la racine', () => {
    expect(homeScreen([VERDICT]).animation).toBeUndefined();
  });

  it('ne contient aucune balise', () => {
    expect(render()).not.toMatch(/[<>]/);
  });

  it('ne dépasse jamais 80 colonnes, même avec une adresse très longue', () => {
    for (const line of render(`https://${'x'.repeat(200)}/`).split('\n')) {
      expect(visibleWidth(line)).toBeLessThanOrEqual(TERM_WIDTH);
    }
  });
});
