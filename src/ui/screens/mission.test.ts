// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { MISSION, type Mission } from '../../domain/mission';
import { createMemoryStore } from '../../store/memory-store';
import { isUiScreen } from '../screen';
import { LOW_BATTERY, NBSP, screen } from './mission';

/** Instants en heure du Namib (UTC+2), celle du verdict et du terminal. */
const AT_14H = Date.UTC(2026, 11, 3, 12, 5);

function mount(mission: Mission = MISSION, now = AT_14H): HTMLElement {
  const root = document.createElement('div');
  const cleanup = screen.mount(root, {
    store: createMemoryStore({ now: () => now }),
    mission,
    rng: () => 0.5,
    now: () => now,
  });
  cleanup();
  return root;
}

const readings = (root: HTMLElement): Record<string, string> =>
  Object.fromEntries(
    [...root.querySelectorAll('.readings__item')].map((item) => [
      item.querySelector('dt')?.textContent,
      item.querySelector('dd')?.textContent,
    ]),
  );

describe('écran mission', () => {
  let root: HTMLElement;

  beforeEach(() => {
    root = mount();
  });

  it('respecte le contrat UiScreen', () => {
    expect(isUiScreen(screen)).toBe(true);
    expect(screen.id).toBe('mission');
  });

  it('affiche le jour de mission', () => {
    expect(root.querySelector('[data-testid="mission-day"]')?.textContent).toBe('47 / 121');
  });

  it('affiche la météo de l’heure courante, au format français', () => {
    expect(root.querySelector('#mission-weather')?.textContent).toBe(`Météo de 14${NBSP}h`);
    expect(readings(root)).toEqual({
      Air: `47${NBSP}°C`,
      Sol: `70${NBSP}°C`,
      Orage: `5${NBSP}%`,
      Vent: `24${NBSP}km/h`,
      Hygrométrie: `8${NBSP}%`,
    });
  });

  it('marque vent et hygrométrie comme détails, masqués en mode fatigue', () => {
    const details = [...root.querySelectorAll('.readings [data-detail] dt')].map((term) => term.textContent);

    expect(details).toEqual(['Vent', 'Hygrométrie']);
  });

  it.each(MISSION.robots.map((robot) => [robot.id, robot]))('montre l’état du robot %s', (id, robot) => {
    const item = root.querySelector(`[data-testid="robot-${id}"]`);

    expect(item?.textContent).toContain(robot.status);
    expect(item?.textContent).toContain(`${robot.battery}${NBSP}%`);
    expect(item?.querySelector('.battery')?.getAttribute('data-low')).toBe('false');
  });

  it('signale une batterie faible', () => {
    const [mule, sensor] = MISSION.robots;
    const weak = mount({ ...MISSION, robots: [{ ...mule, battery: LOW_BATTERY - 1 }, sensor] });

    expect(weak.querySelector('[data-testid="robot-QrX16"] .battery')?.getAttribute('data-low')).toBe('true');
    expect(weak.querySelector('[data-testid="robot-QrX16"]')?.getAttribute('data-low')).toBe('true');
    expect(weak.querySelector('[data-testid="robot-CH2019"]')?.getAttribute('data-low')).toBe('false');
  });

  it('calcule la météo d’une heure absente des prévisions', () => {
    const night = mount({ ...MISSION, forecast: [] }, Date.UTC(2026, 11, 3, 0, 0));

    expect(readings(night).Air).toBe(`12${NBSP}°C`);
  });
});
