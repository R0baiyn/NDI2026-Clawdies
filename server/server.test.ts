/**
 * Tests d'intégration du serveur PHP : construit le site dans un dossier
 * temporaire, lance `php -S` et compare ses réponses au TypeScript de
 * référence (`renderScreen`, `applyAction`). Ignorés seulement si `php` est
 * absent et que `REQUIRE_PHP` n'est pas défini (la CI le définit).
 * Si `PHP_COVERAGE_FILE` est défini, la couverture Xdebug du routeur y est
 * écrite au format Clover, pour SonarCloud (D-020).
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { applyAction } from '../src/domain/actions';
import { initialState, type SharedState } from '../src/domain/state';
import { buildBundle, writeSite, type TermBundle } from '../src/term/bundle';
import { TERM_WIDTH, visibleWidth } from '../src/term/layout';
import { screen as porte } from '../src/term/screens/porte';
import { screen as statut } from '../src/term/screens/statut';
import { screen as taches } from '../src/term/screens/taches';
import { screen as verdict } from '../src/term/screens/verdict';
import { BASE_ADDRESS, CLEAR, renderScreen, type TermScreen } from '../src/term/segments';

const PHP = process.env.PHP_BIN ?? 'php';
const hasPhp = spawnSync(PHP, ['-v']).status === 0;
const MINUTE = 60_000;
const APP_HTML = '<!doctype html><title>Namib 121</title>';
const COVERAGE_FILE = process.env.PHP_COVERAGE_FILE;
const ROUTER = join(import.meta.dirname, 'index.php');

/** Ajouté avant chaque requête, hors du dépôt : enregistre les lignes exécutées par Xdebug. */
const PREPEND = `<?php
xdebug_start_code_coverage(XDEBUG_CC_UNUSED | XDEBUG_CC_DEAD_CODE);
register_shutdown_function(static function (): void {
    file_put_contents(__DIR__ . '/couverture/' . uniqid('', true) . '.json', json_encode(xdebug_get_code_coverage()));
});
`;

/** Options de `php -S` pour mesurer la couverture, ou aucune si elle n'est pas demandée. */
function coverageArgs(root: string): string[] {
  if (!COVERAGE_FILE) return [];
  writeFileSync(join(root, 'prepend.php'), PREPEND);
  mkdirSync(join(root, 'couverture'));
  const probe = "echo function_exists('xdebug_start_code_coverage') ? 'oui' : 'non';";
  const xdebug = [[], ['-d', 'zend_extension=xdebug']].find(
    (extra) => spawnSync(PHP, [...extra, '-d', 'xdebug.mode=coverage', '-r', probe]).stdout?.toString() === 'oui',
  );
  if (!xdebug) throw new Error('PHP_COVERAGE_FILE est défini mais Xdebug est introuvable.');
  return [...xdebug, '-d', 'xdebug.mode=coverage', '-d', `auto_prepend_file=${join(root, 'prepend.php')}`];
}

/** Réunit les relevés de chaque requête en un rapport Clover sur `server/index.php`. */
function writeClover(root: string, served: string): void {
  const hits = new Map<number, number>();
  for (const name of readdirSync(join(root, 'couverture'))) {
    const runs = JSON.parse(readFileSync(join(root, 'couverture', name), 'utf8')) as Record<string, Record<string, number>>;
    for (const [line, status] of Object.entries(runs[served] ?? {})) {
      if (status !== -2) hits.set(Number(line), Math.max(hits.get(Number(line)) ?? 0, status === 1 ? 1 : 0));
    }
  }
  if (hits.size === 0) throw new Error(`Aucune couverture relevée pour ${served}.`);
  const lines = [...hits]
    .sort(([a], [b]) => a - b)
    .map(([num, count]) => `      <line num="${num}" type="stmt" count="${count}"/>`);
  const report = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<coverage generated="0">',
    '  <project timestamp="0">',
    `    <file name="${ROUTER}">`,
    ...lines,
    '    </file>',
    '  </project>',
    '</coverage>',
  ];
  const target = resolve(COVERAGE_FILE ?? '');
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, report.map((line) => `${line}\n`).join(''));
}

/** Écran d'essai qui emploie chaque type de segment, pour comparer le PHP au TypeScript. */
const FIXTURE: TermScreen = {
  path: '/essai',
  title: 'Essai',
  animation: { delayMs: 20, frames: ['image 1\n', 'image 2\n'] },
  segments: [
    { text: 'Essai ─ é\n' },
    { match: 'outing.active', cases: { true: 'dehors', false: 'au camp' }, otherwise: '?' },
    { match: 'outing.mode', cases: { pied: 'à pied' }, otherwise: [{ text: ' sans mode' }] },
    { text: '\n' },
    {
      range: 'vigilance.reflexes',
      steps: [
        { atLeast: 0, then: 'faible' },
        { atLeast: 50, then: [{ text: 'bon : ' }, { insert: 'vigilance.reflexes', width: 3 }] },
      ],
      otherwise: 'non noté',
    },
    { range: 'vigilance.cards', steps: [{ atLeast: 0, then: 'noté' }], otherwise: ' cartes non notées\n' },
    { age: 'lastSignOfLife', steps: [{ atLeast: 0, then: 'récent' }, { atLeast: 30 * MINUTE, then: 'ancien' }], otherwise: 'jamais' },
    { age: 'sos.at', steps: [{ atLeast: 0, then: 'SOS' }], otherwise: ' pas de SOS\n' },
    { first: 'tasksDone', equals: false, cases: { citerne: 'citerne', panneaux: 'panneaux' }, otherwise: 'fini' },
    { text: '\n[' },
    { insert: 'hqMessage', width: 20, pad: true },
    { text: ']\n' },
    { insert: 'taskValues.sol', width: 6, pad: true },
    { insert: BASE_ADDRESS, width: 70 },
    { text: '\n' },
  ],
};

/** État de référence : touche chaque segment de l'écran d'essai, avec un message à nettoyer. */
function referenceState(now: number): SharedState {
  const state = initialState();
  state.outing.active = true;
  state.vigilance.reflexes = 80;
  state.lastSignOfLife = now - 60 * MINUTE;
  state.tasksDone.citerne = true;
  state.taskValues.sol = 47;
  state.hqMessage = 'Été 47 °C ☀ / "ok"';
  return state;
}

/** Port libre choisi par le système. */
function freePort(): Promise<number> {
  return new Promise((resolve) => {
    const probe = createServer().listen(0, '127.0.0.1', () => {
      const address = probe.address();
      probe.close(() => resolve(typeof address === 'object' && address ? address.port : 0));
    });
  });
}

/** Lance `php -S` et attend qu'il annonce son démarrage. */
function startPhp(port: number, root: string, extra: string[]): Promise<ChildProcess> {
  return new Promise((done, reject) => {
    const php = spawn(PHP, [...extra, '-S', `127.0.0.1:${port}`, '-t', root]);
    const onOutput = (chunk: Buffer) => {
      if (chunk.toString().includes('started')) done(php);
    };
    php.stdout.on('data', onOutput);
    php.stderr.on('data', onOutput);
    php.on('error', reject);
  });
}

/** Corps d'une requête tel que `applyAction` le reçoit : JSON, sinon formulaire. */
const toBody = (raw: string): Record<string, unknown> =>
  raw.startsWith('{') ? JSON.parse(raw) : Object.fromEntries(new URLSearchParams(raw));

const linesOf = (text: string) => text.split(CLEAR).join('\n').split('\n');

/** Écrans du cockpit (S011), servis à côté de l'écran d'essai. */
const COCKPIT: readonly TermScreen[] = [verdict, porte, taches, statut];

describe.skipIf(!hasPhp && !process.env.REQUIRE_PHP)('serveur PHP', () => {
  let root = '';
  let site = '';
  let base = '';
  let php: ChildProcess | undefined;
  let bundle: TermBundle;

  const get = (path: string, accept = '*/*') => fetch(base + path, { headers: { accept }, redirect: 'manual' });
  const post = (path: string, raw: string, accept = '*/*') =>
    fetch(base + path, {
      method: 'POST',
      body: raw,
      headers: { accept, 'content-type': raw.startsWith('{') ? 'application/json' : 'application/x-www-form-urlencoded' },
    });
  const setState = (state: SharedState) => writeFileSync(join(site, 'etat', 'etat.json'), JSON.stringify(state));
  const readState = async (): Promise<SharedState> => (await get('api/etat/', 'application/json')).json();

  beforeAll(async () => {
    root = mkdtempSync(join(tmpdir(), 'namib-php-'));
    site = join(root, 'site');
    mkdirSync(site);
    writeFileSync(join(site, 'index.html'), APP_HTML);
    bundle = buildBundle([FIXTURE, ...COCKPIT]);
    writeSite(site, import.meta.dirname, bundle);
    const port = await freePort();
    base = `http://127.0.0.1:${port}/`;
    php = await startPhp(port, site, coverageArgs(root));
  });

  afterAll(() => {
    php?.kill();
    if (COVERAGE_FILE && php) writeClover(root, realpathSync(join(site, 'index.php')));
    rmSync(root, { recursive: true, force: true });
  });

  beforeEach(() => setState(initialState()));

  it('répond à curl sur la racine par l’accueil en texte, sans balise, identique au TypeScript', async () => {
    const started = performance.now();
    const response = await get('');
    const body = await response.text();

    expect(performance.now() - started).toBeLessThan(10_000);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(body).not.toMatch(/<[a-z!/]/i);
    const home = { path: '/', ...bundle.screens['/'] } as TermScreen;
    expect(body).toBe(renderScreen(home, initialState(), { now: 0, base }));
  });

  it('sert la page web à un navigateur, et le renvoie à la racine depuis un autre écran', async () => {
    const page = await get('', 'text/html,application/xhtml+xml');
    expect(page.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(await page.text()).toBe(APP_HTML);

    const other = await get('essai/', 'text/html');
    expect(other.status).toBe(303);
    expect(other.headers.get('location')).toBe('/');
  });

  it('rend chaque segment octet pour octet comme renderScreen, sans dépasser 80 colonnes', async () => {
    const now = Date.now();
    setState(referenceState(now));
    const body = await (await get('essai/')).text();

    expect(body).toBe(renderScreen(FIXTURE, referenceState(now), { now, base }));
    expect(body).toContain('[Été 47 °C ? / "ok"  ]');
    for (const line of linesOf(body)) expect(visibleWidth(line)).toBeLessThanOrEqual(TERM_WIDTH);
  });

  it('applique un POST valide, visible dans api/etat et dans l’écran terminal', async () => {
    const response = await post('qg/message/', 'texte=Tout+va+bien');
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('Action enregistrée.\n');

    expect((await readState()).hqMessage).toBe('Tout va bien');
    expect(await (await get('essai/')).text()).toContain('[Tout va bien        ]');
  });

  it.each([
    ['taches/citerne/fait', ''],
    ['taches/sol/valeur', 'valeur=47'],
    ['taches/qrx16/valeur', '{"valeur":12}'],
    ['sortie/depart', 'duree=4j&mode=qrx16'],
    ['qg/message', 'texte=%20%C3%89t%C3%A9%07%20ok%E2%80%83'],
    ['vigilance/cartes', '{"score":88}'],
    ['vigilance/reflexes', '{"score":12.0}'],
    ['taches/sol/valeur', '{"valeur":1e2}'],
    ['sos', ''],
    ['sos/annuler', ''],
  ])('POST %s %s : même état que applyAction', async (path, raw) => {
    const response = await post(`${path}/`, raw, 'application/json');
    const result = (await response.json()) as { ok: boolean; state: SharedState };

    expect(response.status).toBe(200);
    const expected = applyAction(initialState(), { method: 'POST', path: `/${path}`, body: toBody(raw) }, result.state.lastSignOfLife ?? 0);
    expect(expected.ok && expected.state).toEqual(result.state);
    expect(await readState()).toEqual(result.state);
  });

  it.each([
    ['vigilance/reflexes', 'score=101'],
    ['vigilance/reflexes', 'score=abc'],
    ['vigilance/reflexes', 'score=12%0A'],
    ['vigilance/reflexes', '{"score":"50.5"}'],
    ['vigilance/reflexes', '{"score":12.5}'],
    ['sortie/depart', 'duree=3j&mode=pied'],
    ['qg/message', `texte=${'x'.repeat(61)}`],
    ['qg/message', 'texte[]=a'],
    ['taches/sol/valeur', ''],
  ])('refuse POST %s %s sans changer l’état, comme applyAction', async (path, raw) => {
    const response = await post(`${path}/`, raw);

    expect(response.status).toBe(400);
    expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(applyAction(initialState(), { method: 'POST', path: `/${path}`, body: toBody(raw) }, 0).ok).toBe(false);
    expect(await readState()).toEqual(initialState());
  });

  it('répond 500 sur un état illisible, sans jamais l’écraser par l’état initial', async () => {
    const file = join(site, 'etat', 'etat.json');
    writeFileSync(file, '{"tasksDone":');

    expect((await post('sos/', '')).status).toBe(500);
    expect((await get('api/etat/', 'application/json')).status).toBe(500);
    expect((await get('essai/')).status).toBe(500);
    expect(readFileSync(file, 'utf8')).toBe('{"tasksDone":');
  });

  it.each(['etat.lock', 'etat.json.tmp'])(
    'répond 500 sans toucher à l’état quand %s ne peut pas être écrit',
    async (blocked) => {
      const blocker = join(site, 'etat', blocked);
      rmSync(blocker, { force: true });
      mkdirSync(blocker);
      try {
        const response = await post('sos/', '', 'application/json');
        expect(response.status).toBe(500);
        expect(await response.json()).toEqual({ ok: false, error: "Écriture de l'état impossible." });
      } finally {
        rmSync(blocker, { recursive: true });
      }
      expect(await readState()).toEqual(initialState());
    },
  );

  it('refuse un texte qui n’est pas de l’UTF-8 valide', async () => {
    const response = await post('qg/message/', 'texte=%FF%FE');
    expect(response.status).toBe(400);
    expect(await readState()).toEqual(initialState());
  });

  it('répond à HEAD comme à GET, sans corps', async () => {
    const response = await fetch(base, { method: 'HEAD' });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(await response.text()).toBe('');
  });

  it('refuse un corps de plus de 2 Ko, en JSON si on le demande', async () => {
    const response = await post('qg/message/', `texte=${'x'.repeat(2048)}`, 'application/json');
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ ok: false, error: 'Corps trop long : 2 Ko au plus.' });
    expect(await readState()).toEqual(initialState());
  });

  it.each([
    ['GET', 'inconnu/', 404, 'Chemin inconnu.\n'],
    ['POST', 'inconnu/', 404, 'Chemin inconnu.\n'],
    ['POST', 'essai/', 404, 'Chemin inconnu.\n'],
    ['GET', 'sos/', 405, 'Méthode non permise : utiliser POST.\n'],
  ])('%s %s → %i en texte', async (method, path, status, text) => {
    const response = await fetch(base + path, { method });
    expect(response.status).toBe(status);
    expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(await response.text()).toBe(text);
  });

  it.each(COCKPIT.map((screen) => [screen.path, screen] as const))(
    'sert l’écran %s en texte, en moins de 10 s, identique au TypeScript',
    async (path, screen) => {
      const started = performance.now();
      const response = await get(`${path.slice(1)}/`);
      const body = await response.text();

      expect(performance.now() - started).toBeLessThan(10_000);
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8');
      expect(body).toBe(renderScreen(screen, initialState(), { now: Date.now(), base }));
      expect(body).toContain(`B=${base}
`);
      for (const line of linesOf(body)) expect(visibleWidth(line)).toBeLessThanOrEqual(TERM_WIDTH);
    },
  );

  it('curl -d fait=1 sur taches/<id>/fait/ change l’écran taches et api/etat', async () => {
    expect(await (await get('taches/')).text()).toContain('[ ] Panneaux solaires');

    const response = await post('taches/panneaux/fait/', 'fait=1');
    expect(response.status).toBe(200);

    const state = await readState();
    expect(state.tasksDone.panneaux).toBe(true);
    const screen = await (await get('taches/')).text();
    expect(screen).toBe(renderScreen(taches, state, { now: state.lastSignOfLife ?? 0, base }));
    expect(screen).toMatch(/\[x\].* Panneaux solaires +\S*fait/);
  });

  it('protège etat/ de la lecture directe chez Apache', () => {
    expect(existsSync(join(site, 'etat', '.htaccess'))).toBe(true);
  });
});
