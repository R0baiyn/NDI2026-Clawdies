// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import type { DisplaySlot } from './contract';
import { attachDisplays, DISPLAY_PX_PER_METER } from './displays';

const slot = (id: string, width: number, height: number): DisplaySlot => ({ id, position: [0, 0, 0], size: [width, height] });

describe('écrans encastrés', () => {
  let root: HTMLElement;
  const panel = (id: string): HTMLElement => {
    const element = root.querySelector<HTMLElement>(`[data-panel="${id}"]`);
    if (!element) throw new Error(id);
    return element;
  };

  beforeEach(() => {
    root = document.createElement('div');
    root.innerHTML = '<section data-panel="tache"><button>Fait</button></section><section data-panel="qg"></section>';
  });

  it('donne à chaque panneau la taille de son écran, et le plaque où la scène le dit', () => {
    const displays = attachDisplays(root, [slot('tache', 0.4, 0.25), slot('absent', 1, 1)]);
    displays.move('tache', 'matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,10,20,0,1)');
    displays.move('absent', 'none');

    expect(panel('tache').classList.contains('cockpit3d__display')).toBe(true);
    expect(panel('tache').style.width).toBe(`${0.4 * DISPLAY_PX_PER_METER}px`);
    expect(panel('tache').style.height).toBe(`${0.25 * DISPLAY_PX_PER_METER}px`);
    expect(panel('tache').style.transform).toBe('matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,10,20,0,1)');
    expect(panel('qg').getAttribute('style')).toBeNull();
  });

  it('garde le panneau en HTML : son contenu reste là, cliquable', () => {
    attachDisplays(root, [slot('tache', 0.4, 0.25)]);
    expect(panel('tache').querySelector('button')?.textContent).toBe('Fait');
  });

  it('au nettoyage, rend au panneau sa place et son style', () => {
    const displays = attachDisplays(root, [slot('tache', 0.4, 0.25)]);
    displays.move('tache', 'translate(1px, 2px)');
    displays.destroy();
    displays.move('tache', 'translate(3px, 4px)');

    expect(panel('tache').classList.contains('cockpit3d__display')).toBe(false);
    expect(panel('tache').style.cssText).toBe('');
  });
});
