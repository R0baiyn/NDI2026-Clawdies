import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ACTIONS, type ActionSpec } from '../domain/actions';
import { initialState } from '../domain/state';
import { API_STATE_PATH, buildBundle, routeStub, writeSite } from './bundle';
import type { TermScreen } from './segments';

const VERDICT: TermScreen = { path: '/verdict', title: 'Verdict de raid', segments: [{ text: 'GO\n' }] };

const action = (path: string, key: string): ActionSpec => ({
  method: 'POST',
  path,
  params: {},
  set: { [key]: { const: true } },
});

describe('buildBundle', () => {
  const bundle = buildBundle([VERDICT]);

  it('place l’accueil à la racine et chaque écran à son chemin', () => {
    expect(Object.keys(bundle.screens)).toEqual(['/', '/verdict']);
    expect(bundle.screens['/verdict']).toEqual({ title: 'Verdict de raid', segments: [{ text: 'GO\n' }] });
  });

  it('remplace le paramètre de chemin par chaque valeur permise, dans le chemin et les clés', () => {
    expect(bundle.actions['/taches/citerne/valeur']).toEqual({
      'taskValues.citerne': { field: 'valeur', min: 0, max: 9999 },
      'tasksDone.citerne': { const: true },
    });
    expect(bundle.actions['/taches/panneaux/valeur']).toBeUndefined();
  });

  it('a une entrée par combinaison permise de chaque action', () => {
    const expected = Object.values(ACTIONS).reduce(
      (count, spec) => count + Object.values(spec.params).reduce((n, values) => n * values.length, 1),
      0,
    );
    expect(Object.keys(bundle.actions)).toHaveLength(expected);
  });

  it('embarque l’état initial et reste sérialisable', () => {
    expect(bundle.initialState).toEqual(initialState());
    expect(JSON.parse(JSON.stringify(bundle))).toEqual(bundle);
  });

  it('trouve les écrans de screens/ par défaut, sans leurs tests', () => {
    expect(buildBundle().screens['/']?.title).toBe('Accueil');
  });

  it.each<[string, TermScreen[], Record<string, ActionSpec>, string]>([
    ['un chemin d’écran en double', [VERDICT, VERDICT], {}, 'Chemin en double : /verdict'],
    ['un écran sur le chemin de l’API', [{ ...VERDICT, path: API_STATE_PATH }], {}, 'Chemin en double : /api/etat'],
    ['un chemin mal formé', [{ ...VERDICT, path: '/Verdict/' }], {}, 'Chemin non permis : /Verdict/'],
    ['un paramètre sans liste', [], { a: action('/a/{id}', 'sos.active') }, 'Chemin non permis : /a/{id}'],
    ['une clé d’état inconnue', [], { a: action('/a', 'sos.inconnu') }, "Clé d'état inconnue : sos.inconnu (/a)"],
    ['une clé sous une valeur simple', [], { a: action('/a', 'hqMessage.x') }, "Clé d'état inconnue : hqMessage.x (/a)"],
  ])('refuse %s', (_, screens, actions, message) => {
    expect(() => buildBundle(screens, actions)).toThrow(message);
  });
});

describe('routeStub', () => {
  it.each([
    ['/verdict', "<?php const ROUTE = '/verdict'; require __DIR__ . '/../index.php';\n"],
    ['/taches/citerne/fait', "<?php const ROUTE = '/taches/citerne/fait'; require __DIR__ . '/../../../index.php';\n"],
  ])('%s', (path, expected) => {
    expect(routeStub(path)).toBe(expected);
  });
});

describe('writeSite', () => {
  let root = '';
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('ajoute term.json, le serveur sans ses tests, app.html et un dossier par chemin', () => {
    root = mkdtempSync(join(tmpdir(), 'namib-site-'));
    const out = join(root, 'dist');
    const server = join(root, 'server');
    mkdirSync(out);
    mkdirSync(join(server, 'etat'), { recursive: true });
    writeFileSync(join(out, 'index.html'), '<!doctype html>');
    writeFileSync(join(server, 'index.php'), '<?php');
    writeFileSync(join(server, 'etat', '.htaccess'), 'Require all denied');
    writeFileSync(join(server, 'server.test.ts'), '');
    const bundle = buildBundle([VERDICT]);

    writeSite(out, server, bundle);

    const read = (...parts: string[]) => readFileSync(join(out, ...parts), 'utf8');
    expect(JSON.parse(read('term.json'))).toEqual(bundle);
    expect(read('app.html')).toBe('<!doctype html>');
    expect(existsSync(join(out, 'index.html'))).toBe(false);
    expect(read('index.php')).toBe('<?php');
    expect(read('etat', '.htaccess')).toBe('Require all denied');
    expect(existsSync(join(out, 'server.test.ts'))).toBe(false);
    expect(read('verdict', 'index.php')).toBe(routeStub('/verdict'));
    expect(read('taches', 'citerne', 'fait', 'index.php')).toBe(routeStub('/taches/citerne/fait'));
    expect(read('api', 'etat', 'index.php')).toBe(routeStub(API_STATE_PATH));
  });
});
