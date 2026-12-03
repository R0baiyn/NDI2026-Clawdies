/// <reference types="vite/client" />
/**
 * Pré-rendu du terminal (D-014, points 3 et 4) : rassemble les écrans de
 * `screens/`, la table des actions et l'état initial dans `dist/term.json`,
 * que `server/index.php` lit sans rien savoir des écrans.
 */
import { cpSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ACTIONS, type ActionSpec, type ValueSource } from '../domain/actions';
import { initialState, type SharedState } from '../domain/state';
import { homeScreen } from './screens/accueil';
import type { TermScreen } from './segments';

/** Écrans découverts : chaque fichier de `screens/` exporte `screen` (l'accueil, lui, les liste). */
const DISCOVERED = import.meta.glob<TermScreen>(['./screens/*.ts', '!./screens/*.test.ts', '!./screens/accueil.ts'], {
  eager: true,
  import: 'screen',
});

export const API_STATE_PATH = '/api/etat';

/** Clé d'état en chemin pointé → source de la valeur, pour un chemin d'action concret. */
export type ActionWrites = Readonly<Record<string, ValueSource>>;

export interface TermBundle {
  readonly screens: Readonly<Record<string, Omit<TermScreen, 'path'>>>;
  /** Une entrée par chemin `POST` permis, paramètres déjà remplacés par chaque valeur de leur liste blanche. */
  readonly actions: Readonly<Record<string, ActionWrites>>;
  readonly initialState: SharedState;
}

/** Chemin sûr pour un nom de dossier et un littéral PHP. */
const SAFE_PATH = /^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/;

/** Chaque combinaison de paramètres d'une action, en chemin concret avec ses clés d'état. */
function expandAction(spec: ActionSpec): [string, ActionWrites][] {
  let routes: [string, ActionWrites][] = [[spec.path, spec.set]];
  for (const [name, values] of Object.entries(spec.params)) {
    const replace = (text: string, value: string) => text.replaceAll(`{${name}}`, value);
    routes = routes.flatMap(([path, writes]) =>
      values.map((value): [string, ActionWrites] => [
        replace(path, value),
        Object.fromEntries(Object.entries(writes).map(([key, source]) => [replace(key, value), source])),
      ]),
    );
  }
  return routes;
}

function hasKey(state: unknown, key: string): boolean {
  let value = state;
  for (const part of key.split('.')) {
    if (typeof value !== 'object' || value === null || !Object.hasOwn(value, part)) return false;
    value = (value as Record<string, unknown>)[part];
  }
  return true;
}

function claim(paths: Set<string>, path: string): void {
  if (!SAFE_PATH.test(path)) throw new Error(`Chemin non permis : ${path}`);
  if (paths.has(path)) throw new Error(`Chemin en double : ${path}`);
  paths.add(path);
}

/** Écrans et actions prêts à sérialiser ; refuse un chemin en double ou mal formé, ou une clé d'état inconnue. */
export function buildBundle(
  screens: readonly TermScreen[] = Object.values(DISCOVERED),
  actions: Readonly<Record<string, ActionSpec>> = ACTIONS,
): TermBundle {
  const state = initialState();
  const paths = new Set<string>([API_STATE_PATH]);
  const bundle = { screens: {} as Record<string, Omit<TermScreen, 'path'>>, actions: {} as Record<string, ActionWrites> };
  for (const { path, ...screen } of [homeScreen(screens, actions), ...screens]) {
    claim(paths, path);
    bundle.screens[path] = screen;
  }
  for (const [path, writes] of Object.values(actions).flatMap(expandAction)) {
    claim(paths, path);
    const unknown = Object.keys(writes).find((key) => !hasKey(state, key));
    if (unknown !== undefined) throw new Error(`Clé d'état inconnue : ${unknown} (${path})`);
    bundle.actions[path] = writes;
  }
  return { ...bundle, initialState: state };
}

/** Contenu d'un `index.php` de dossier : fixe son chemin, puis inclut le routeur de la racine. */
export function routeStub(path: string): string {
  const up = '/..'.repeat(path.split('/').length - 1);
  return `<?php const ROUTE = '${path}'; require __DIR__ . '${up}/index.php';\n`;
}

/**
 * Complète le site web construit dans `outDir` : `term.json`, le serveur PHP
 * (sans ses tests), `index.html` renommé en `app.html` (Apache servirait
 * `index.html` avant `index.php`), et un dossier par chemin, sans réécriture d'URL.
 */
export function writeSite(outDir: string, serverDir: string, bundle: TermBundle = buildBundle()): void {
  writeFileSync(join(outDir, 'term.json'), JSON.stringify(bundle));
  cpSync(serverDir, outDir, { recursive: true, filter: (source) => !source.endsWith('.test.ts') });
  renameSync(join(outDir, 'index.html'), join(outDir, 'app.html'));
  const routes = [...Object.keys(bundle.screens), ...Object.keys(bundle.actions), API_STATE_PATH];
  for (const path of routes.filter((route) => route !== '/')) {
    const dir = join(outDir, ...path.split('/'));
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'index.php'), routeStub(path));
  }
}
