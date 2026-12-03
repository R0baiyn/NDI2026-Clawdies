import { configDefaults, defineConfig } from 'vitest/config';

// Seuil aligné sur le Quality Gate SonarCloud (couverture du nouveau code).
const COVERAGE_THRESHOLD = 80;

export default defineConfig({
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
