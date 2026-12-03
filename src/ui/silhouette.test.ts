// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { checkGate, GATE_ITEMS } from '../domain/gate';
import { MISSION } from '../domain/mission';
import { silhouette, splitReason } from './silhouette';

const check = checkGate(MISSION, { duration: '4j', mode: 'pied' });

describe('silhouette', () => {
  const drawing = silhouette(check);
  const item = (id: string) => drawing.querySelector(`[data-item="${id}"]`);

  it('est une illustration cachée aux lecteurs d’écran', () => {
    expect(drawing.tagName.toLowerCase()).toBe('svg');
    expect(drawing.getAttribute('aria-hidden')).toBe('true');
  });

  it.each(GATE_ITEMS.map((id) => [id]))('place l’équipement %s à son emplacement', (id) => {
    const line = check.lines.find((entry) => entry.id === id);

    expect(item(id)?.getAttribute('data-ok')).toBe(String(line?.ok));
    expect(item(id)?.querySelector('circle')).not.toBeNull();
  });

  it('écrit la conséquence chiffrée d’un équipement manquant', () => {
    const missing = check.lines.filter((line) => !line.ok);

    expect(missing.length).toBeGreaterThan(0);
    for (const line of missing) {
      expect(item(line.id)?.textContent).toBe(line.reason?.replace(/([:.]) /, '$1'));
    }
  });

  it('coche un équipement pris', () => {
    expect(item('trousse')?.textContent).toBe('Trousse de secours ✓');
  });

  it.each([
    ['Foulard absent : risque de coup de chaleur +12 points.', ['Foulard absent :', 'risque de coup de chaleur +12 points.']],
    ['Eau à 6 L. Insuffisant pour 4 jours.', ['Eau à 6 L.', 'Insuffisant pour 4 jours.']],
    ['Phrase courte', ['Phrase courte']],
  ])('coupe « %s » en lignes courtes', (reason, lines) => {
    expect(splitReason(reason)).toEqual(lines);
  });
});
