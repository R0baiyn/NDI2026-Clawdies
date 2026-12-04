// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { PLUS_ID, PLUS_LABEL, plusScreen } from './plus';
import type { ScreenContext, UiScreen } from './screen';

const screen = (id: string, label: string): UiScreen => ({ id, label, order: 0, mount: vi.fn(() => () => undefined) });

describe('écran « Plus »', () => {
  it('liste chaque autre écran en carte qui mène à son ancre', () => {
    const root = document.createElement('div');
    const plus = plusScreen([screen('tache', 'Tâche'), screen('casino', 'Table des risques')]);

    const unmount = plus.mount(root, {} as ScreenContext);

    expect([plus.id, plus.label]).toEqual([PLUS_ID, PLUS_LABEL]);
    expect([...root.querySelectorAll('a.card')].map((link) => [link.getAttribute('href'), link.textContent])).toEqual([
      ['#tache', 'Tâche'],
      ['#casino', 'Table des risques'],
    ]);
    expect(() => unmount()).not.toThrow();
  });

  it('se range après tous les écrans', () => {
    expect(plusScreen([]).order).toBe(Number.MAX_SAFE_INTEGER);
  });
});
