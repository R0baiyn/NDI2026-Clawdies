// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import type { Brick } from '../domain/breakout';
import { brokenIds, componentBricks, markBroken, restoreSite } from './site-break';

function brick(id: string): Brick {
  return { id, kind: 'task', x: 0, y: 0, w: 10, h: 4, hp: 1, maxHp: 1 };
}

describe('composants cassables', () => {
  it('mesure un composant visible et ignore une boîte vide', () => {
    const button = document.createElement('button');
    button.dataset.breakId = 'bouton-depart';
    button.getBoundingClientRect = () =>
      ({ left: 100, top: 50, width: 80, height: 40, right: 180, bottom: 90, x: 100, y: 50, toJSON: () => ({}) }) as DOMRect;
    const hidden = document.createElement('p');
    hidden.dataset.breakId = 'rien';

    expect(componentBricks({ left: 0, top: 0, width: 0, height: 0 }, [button])).toEqual([]);
    expect(componentBricks({ left: 0, top: 0, width: 200, height: 100 }, [button, hidden])).toEqual([
      { id: 'bouton-depart', kind: 'task', x: 50, y: 50, w: 40, h: 40, hp: 1, maxHp: 1 },
    ]);
  });

  it('retient les briques disparues et fend le composant correspondant', () => {
    const node = document.createElement('p');
    node.dataset.breakId = 'chiffre-qg';
    document.body.append(node);

    expect(brokenIds([brick('chiffre-qg'), brick('reste')], [brick('reste')])).toEqual(['chiffre-qg']);
    markBroken(['chiffre-qg']);

    expect(node.classList.contains('is-broken')).toBe(true);
    restoreSite();
    expect(node.classList.contains('is-broken')).toBe(false);
  });
});
