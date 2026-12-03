import { runnerImport, type Plugin } from 'vite';
import { configDefaults, defineConfig } from 'vitest/config';

// Seuil aligné sur le Quality Gate SonarCloud (couverture du nouveau code).
const COVERAGE_THRESHOLD = 80;

/** Après le site web, ajoute le terminal pré-rendu et le serveur PHP (logique testée dans src/term/bundle.ts). */
const terminalSite: Plugin = {
  name: 'namib-terminal',
  apply: 'build',
  async closeBundle() {
    const { module } = await runnerImport<typeof import('./src/term/bundle')>('./src/term/bundle.ts');
    module.writeSite('dist', 'server');
  },
};

export default defineConfig({
  // Le site vit dans un sous-dossier du serveur de l'IUT : chemins relatifs (D-013).
  base: './',
  plugins: [terminalSite],
  test: {
    // Les worktrees des sessions parallèles sont des copies du dépôt : chacun se vérifie chez lui.
    exclude: [...configDefaults.exclude, '.claude/worktrees/**'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      reporter: ['text-summary', 'lcov'],
      thresholds: {
        lines: COVERAGE_THRESHOLD,
        functions: COVERAGE_THRESHOLD,
        branches: COVERAGE_THRESHOLD,
        statements: COVERAGE_THRESHOLD,
      },
    },
  },
});
