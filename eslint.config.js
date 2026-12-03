import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import sonarjs from 'eslint-plugin-sonarjs';
import tseslint from 'typescript-eslint';

/** Interdit à une couche d'importer les dossiers donnés (sens des dépendances, AGENTS.md §3). */
const forbidImports = (files, folders, message) => ({
  files,
  rules: {
    'no-restricted-imports': [
      'error',
      { patterns: [{ group: folders.map((folder) => `**/${folder}/**`), message }] },
    ],
  },
});

export default defineConfig(
  { ignores: ['dist/', 'coverage/', 'node_modules/', '.claude/worktrees/'] },
  js.configs.recommended,
  tseslint.configs.strict,
  sonarjs.configs.recommended,
  {
    rules: {
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Passe par le hasard injecté de src/domain/rng.ts (hotspot SonarCloud).',
        },
      ],
    },
  },
  forbidImports(
    ['src/domain/**'],
    ['ui', 'term', 'store'],
    'Le domaine reste pur : il ne dépend ni de l’affichage ni du stockage.',
  ),
  forbidImports(['src/term/**'], ['ui'], 'Le rendu terminal ne dépend pas du rendu web.'),
  forbidImports(['src/ui/**'], ['term'], 'Le rendu web ne dépend pas du rendu terminal.'),
);
