import { describe, expect, it } from 'vitest';
import type { Vec3 } from './contract';
import { AIM_LIMITS, aimAt, goalView, LEAN, MIN_DISTANCE, settled, stepView, type View } from './rig';

const home: View = { eye: [0, 1.4, 0], target: [0, 1.4, -1] };
const distance = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Cap et site du regard d'une vue, en radians. */
function angles({ eye, target }: View) {
  const [x, y, z] = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]];
  return { yaw: Math.atan2(x, -z), pitch: Math.atan2(y, Math.hypot(x, z)) };
}

describe('regard qui suit la souris', () => {
  it.each([
    [0, 0, 0, 0],
    [1, 1, AIM_LIMITS.yaw, AIM_LIMITS.up],
    [-1, -1, -AIM_LIMITS.yaw, -AIM_LIMITS.down],
    [9, -9, AIM_LIMITS.yaw, -AIM_LIMITS.down],
  ])('pointeur (%s, %s) : cap %s, site %s, jamais au-delà des limites', (x, y, yaw, pitch) => {
    const aim = aimAt(x, y, false);
    expect(aim.yaw).toBeCloseTo(yaw, 10);
    expect(aim.pitch).toBeCloseTo(pitch, 10);
    const looked = angles(goalView(home, aim, null));
    expect(looked.yaw).toBeCloseTo(yaw, 10);
    expect(looked.pitch).toBeCloseTo(pitch, 10);
  });

  it('regarde vers la droite quand la souris va à droite, sans bouger l’œil', () => {
    const view = goalView(home, aimAt(0.5, 0, false), null);
    expect(view.target[0]).toBeGreaterThan(0);
    expect(view.eye).toEqual(home.eye);
    expect(distance(view.eye, view.target)).toBeCloseTo(1, 10);
  });

  it('ne bouge pas en mouvement réduit', () => {
    expect(aimAt(1, -1, true)).toEqual({ yaw: 0, pitch: 0 });
    const still = goalView(home, aimAt(0.8, 0.8, true), null);
    still.target.forEach((value, axis) => expect(value).toBeCloseTo(home.target[axis] as number, 10));
  });
});

describe('vue penchée vers un objet', () => {
  it('regarde l’objet et s’en approche de la part voulue', () => {
    const focus: Vec3 = [0.4, 1, -0.8];
    const view = goalView(home, aimAt(-1, 1, false), focus);
    expect(view.target).toEqual(focus);
    expect(distance(view.eye, focus)).toBeCloseTo(distance(home.eye, focus) * (1 - LEAN), 10);
  });

  it('ne vient jamais plus près que la distance minimale, ni ne recule', () => {
    const near: Vec3 = [0, 1.4, -0.4];
    expect(distance(goalView(home, aimAt(0, 0, false), near).eye, near)).toBeCloseTo(MIN_DISTANCE, 10);
    const close: Vec3 = [0, 1.4, -0.2];
    expect(goalView(home, aimAt(0, 0, false), close).eye).toEqual(home.eye);
  });

  it('revient à la vue d’ensemble sans objet', () => {
    expect(goalView(home, { yaw: 0, pitch: 0 }, null).target).toEqual(home.target);
  });
});

describe('amortissement', () => {
  const goal: View = { eye: [0.2, 1.2, -0.4], target: [0.4, 1, -0.8] };

  it('avance vers la vue visée sans la dépasser, puis s’y pose', () => {
    let view = home;
    let previous = distance(view.eye, goal.eye);
    for (let frame = 0; frame < 120; frame += 1) {
      view = stepView(view, goal, 1 / 60, false);
      const now = distance(view.eye, goal.eye);
      expect(now).toBeLessThanOrEqual(previous);
      previous = now;
    }
    expect(settled(view, goal)).toBe(true);
    expect(settled(home, goal)).toBe(false);
  });

  it('ne bouge pas sans temps écoulé, saute à la vue en mouvement réduit', () => {
    expect(stepView(home, goal, 0, false)).toEqual(home);
    expect(stepView(home, goal, -1, false)).toEqual(home);
    expect(stepView(home, goal, 1 / 60, true)).toBe(goal);
  });
});
