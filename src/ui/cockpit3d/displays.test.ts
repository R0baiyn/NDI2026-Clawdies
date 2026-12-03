// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import type { DisplaySlot } from './contract';
import { attachDisplays, DISPLAY_PX_PER_METER } from './displays';

const slot = (id: string, width: number, height: number): DisplaySlot => ({ id, position: [0, 0, 0], size: [width, height] });

describe('écrans encastrés', () => {
  let root: HTMLElement;
  let host: HTMLElement;
  let before: string;
  const panel = (id: string): HTMLElement => {
    const element = document.querySelector<HTMLElement>(`[data-panel="${id}"]`);
    if (!element) throw new Error(id);
    return element;
  };

  beforeEach(() => {
    document.body.replaceChildren();
    root = document.createElement('div');
    root.innerHTML =
      '<div class="wing"><section data-panel="tache"><button>Fait</button></section><section data-panel="qg"></section></div>' +
      '<main data-panel="center"></main>';
    host = document.createElement('div');
    root.prepend(host);
    document.body.append(root);
    before = root.innerHTML;
  });

  it('passe chaque panneau dans l’hôte, dans l’ordre du document, à la taille de son écran', () => {
    attachDisplays(root, host, [slot('center', 0.6, 0.4), slot('tache', 0.4, 0.25), slot('absent', 1, 1)]);

    expect([...host.children].map((element) => (element as HTMLElement).dataset.panel)).toEqual(['tache', 'center']);
    expect(panel('tache').classList.contains('cockpit3d__display')).toBe(true);
    expect(panel('tache').style.width).toBe(`${0.4 * DISPLAY_PX_PER_METER}px`);
    expect(panel('tache').style.height).toBe(`${0.25 * DISPLAY_PX_PER_METER}px`);
    expect(panel('qg').parentElement?.className).toBe('wing');
  });

  it('prend l’échelle donnée, et plaque le panneau où la scène le dit', () => {
    const displays = attachDisplays(root, host, [slot('tache', 0.4, 0.25)], 500);
    displays.move('tache', 'matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,10,20,0,1)');
    displays.move('absent', 'none');

    expect(panel('tache').style.width).toBe('200px');
    expect(panel('tache').style.transform).toBe('matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,10,20,0,1)');
  });

  it('garde le panneau en HTML : son contenu reste là, cliquable', () => {
    attachDisplays(root, host, [slot('tache', 0.4, 0.25)]);
    expect(host.querySelector('button')?.textContent).toBe('Fait');
  });

  it('au nettoyage, rend chaque panneau à sa place, sans style', () => {
    const displays = attachDisplays(root, host, [slot('tache', 0.4, 0.25), slot('center', 0.6, 0.4)]);
    displays.move('tache', 'translate(1px, 2px)');
    displays.destroy();
    displays.move('tache', 'translate(3px, 4px)');

    expect(root.innerHTML).toBe(before);
  });
});
