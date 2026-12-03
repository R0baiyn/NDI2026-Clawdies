import { defineConfig } from 'vitest/config';

// Tests de bout en bout contre le site en ligne : `SITE_URL=… npm run e2e`.
// Hors de `npm test` (fichiers `.e2e.ts`) : ils ont besoin du réseau.
export default defineConfig({
  test: {
    include: ['tests/e2e/**/*.e2e.ts'],
    testTimeout: 15_000,
    // Un seul fichier à la fois : les flux écrivent dans l'état partagé du site.
    fileParallelism: false,
  },
});
