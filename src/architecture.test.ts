import { existsSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..');
const SRC = join(ROOT, 'src');

/** Dossiers que le scan SonarCloud du défi Toyota exclut : y ranger du code le cacherait. */
const UNSCANNED_FOLDERS = new Set(['model', 'dto', 'entity', 'vendor']);
const IGNORED_FOLDERS = new Set(['node_modules', 'dist', 'coverage', '.git']);

function walk(dir: string): { files: string[]; folders: string[] } {
  const files: string[] = [];
  const folders: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (!entry.isDirectory()) {
      files.push(path);
    } else if (!IGNORED_FOLDERS.has(entry.name)) {
      const inner = walk(path);
      files.push(...inner.files);
      folders.push(path, ...inner.folders);
    }
  }
  return { files, folders };
}

const isModule = (file: string) =>
  file.endsWith('.ts') && !file.endsWith('.test.ts') && !file.endsWith('.d.ts');

describe('architecture', () => {
  it('chaque module de src/ a son fichier de test voisin', () => {
    const orphans = walk(SRC)
      .files.filter(isModule)
      .filter((file) => !existsSync(file.replace(/\.ts$/, '.test.ts')))
      .map((file) => relative(ROOT, file));

    expect(orphans).toEqual([]);
  });

  it('aucun dossier ne porte un nom exclu du scan qualité', () => {
    const hidden = walk(ROOT)
      .folders.filter((folder) => UNSCANNED_FOLDERS.has(folder.split(/[\\/]/).at(-1) ?? ''))
      .map((folder) => relative(ROOT, folder));

    expect(hidden).toEqual([]);
  });
});
