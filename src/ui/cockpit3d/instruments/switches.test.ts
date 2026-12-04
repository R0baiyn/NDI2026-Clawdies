import { describe, expect, it } from 'vitest';
import { instrumentProblems } from './check';
import { COLORS, halfExtent } from './geometry';
import { pushButton, rotarySelector, sosButton, toggleSwitch, type SosState } from './switches';

const mode = toggleSwitch<'pied' | 'qrx16'>({
  id: 'mode',
  label: 'Mode',
  position: [0, 0, 0],
  choices: [
    { value: 'pied', label: 'À pied', tag: 'À PIED' },
    { value: 'qrx16', label: 'Avec QrX16', tag: 'QRX16' },
  ],
});

const duration = rotarySelector<'2h' | 'demi-journee' | '4j'>({
  id: 'duration',
  label: 'Durée',
  position: [0, 0, 0],
  choices: [
    { value: '2h', label: '2 h', tag: '2 H' },
    { value: 'demi-journee', label: 'Demi-journée', tag: '½ JOUR' },
    { value: '4j', label: '4 jours', tag: '4 JOURS' },
  ],
});

const sos = sosButton({ id: 'sos', label: 'SOS', position: [0, 0, 0] });
const SOS_STATES: SosState[] = ['ready', 'armed', 'sent'];

const controlsOf = (instrument: { spec: { parts: readonly { name: string; control?: string }[] } }) =>
  Object.fromEntries(instrument.spec.parts.filter((part) => part.control).map((part) => [part.name, part.control]));

describe('interrupteur à bascule', () => {
  it('respecte le contrat et nomme ses trois commandes', () => {
    expect(instrumentProblems(mode, ['pied', 'qrx16'])).toEqual([]);
    expect(mode.controls.map((control) => [control.id, control.kind])).toEqual([['toggle', 'toggle'], ['pied', 'button'], ['qrx16', 'button']]);
    expect(controlsOf(mode)).toEqual({ 'tag-up': 'pied', 'tag-down': 'qrx16', lever: 'toggle', cap: 'toggle' });
  });

  it('lève le levier pour le choix du haut et l’abaisse pour celui du bas', () => {
    const up = mode.pose('pied');
    const down = mode.pose('qrx16');
    expect(up.lever.position?.[1]).toBeGreaterThan(0);
    expect(down.lever.position?.[1]).toBeLessThan(0);
    expect(up.cap.position?.[1]).toBeGreaterThan(up.lever.position?.[1] ?? 0);
  });

  it('dit le choix courant', () => {
    expect(mode.describe('pied')).toBe('Mode : À pied.');
    expect(mode.describe('qrx16')).toBe('Mode : Avec QrX16.');
  });
});

describe('sélecteur rotatif cranté', () => {
  it('respecte le contrat : une commande par cran et une pour tourner', () => {
    expect(instrumentProblems(duration, ['2h', 'demi-journee', '4j'])).toEqual([]);
    expect(duration.controls.map((control) => control.id)).toEqual(['next', '2h', 'demi-journee', '4j']);
    expect(controlsOf(duration)).toMatchObject({ knob: 'next', pointer: 'next', 'tag-2h': '2h', 'tag-4j': '4j' });
  });

  it('pointe le cran choisi : de gauche à droite, 2 h puis demi-journée puis 4 jours', () => {
    const rotation = (value: '2h' | 'demi-journee' | '4j') => duration.pose(value).pointer.rotation?.[2] ?? Number.NaN;
    expect(rotation('2h')).toBeGreaterThan(rotation('demi-journee'));
    expect(rotation('demi-journee')).toBeCloseTo(0);
    expect(rotation('demi-journee')).toBeGreaterThan(rotation('4j'));
  });

  it('place les plaques de crans sur l’arc, de gauche à droite', () => {
    const xs = ['tag-2h', 'tag-demi-journee', 'tag-4j'].map((name) => duration.spec.parts.find((part) => part.name === name)?.position?.[0] ?? 0);
    expect(xs[0]).toBeLessThan(xs[1]);
    expect(xs[1]).toBeLessThan(xs[2]);
  });

  it('un sélecteur à un seul cran reste au centre', () => {
    const single = rotarySelector<'a'>({ id: 's', label: 'S', position: [0, 0, 0], choices: [{ value: 'a', label: 'A', tag: 'A' }] });
    expect(single.pose('a').pointer.rotation?.[2]).toBeCloseTo(0);
  });

  it('dit le cran courant', () => {
    expect(duration.describe('demi-journee')).toBe('Durée : Demi-journée.');
  });
});

describe('bouton SOS sous capot', () => {
  it('respecte le contrat avec trois commandes portées par trois pièces', () => {
    expect(instrumentProblems(sos, SOS_STATES)).toEqual([]);
    expect(sos.controls.map((control) => control.id)).toEqual(['cover', 'press', 'cancel']);
    expect(controlsOf(sos)).toEqual({ button: 'press', cover: 'cover', cancel: 'cancel' });
  });

  it('ferme le capot au repos et le lève quand on arme', () => {
    expect(sos.pose('ready').cover.rotation?.[0]).toBe(0);
    expect(sos.pose('armed').cover.rotation?.[0]).toBeLessThan(-1);
    expect(sos.pose('sent').cover.rotation?.[0]).toBeLessThan(-1);
    const closed = sos.spec.parts.find((part) => part.name === 'cover');
    expect(closed?.position).toEqual(sos.pose('ready').cover.position);
  });

  /** Pièces du SOS dans une pose : centre, demi-étendue vue de face et face la plus proche du pilote. */
  const placed = (state: SosState, name: 'cover' | 'button') => {
    const part = sos.spec.parts.find((candidate) => candidate.name === name);
    if (!part) throw new Error(`pièce absente : ${name}`);
    const pose = sos.pose(state);
    const at = (name === 'cover' ? pose.cover.position : pose.button.position) ?? [0, 0, 0];
    const rotation = name === 'cover' ? pose.cover.rotation : undefined;
    const [hx, hy] = halfExtent(part.shape, rotation);
    let depth = 0;
    if (part.shape.kind === 'box') depth = part.shape.size[2];
    else if (part.shape.kind === 'cylinder') depth = part.shape.depth;
    return { part, x: at[0], y: at[1], hx, hy, front: at[2] + depth / 2 };
  };

  it('capot fermé : il porte la commande cover, il est cliquable, devant le bouton et le recouvre', () => {
    const cover = placed('ready', 'cover');
    const button = placed('ready', 'button');
    expect(cover.part.control).toBe('cover');
    expect(button.part.control).toBe('press');
    // la scène ne vise pas les pièces `glass` : un capot en verre laisserait le clic au bouton
    expect(cover.part.material.finish).not.toBe('glass');
    expect(cover.front).toBeGreaterThan(button.front);
    expect(cover.x - cover.hx).toBeLessThanOrEqual(button.x - button.hx);
    expect(cover.x + cover.hx).toBeGreaterThanOrEqual(button.x + button.hx);
    expect(cover.y - cover.hy).toBeLessThanOrEqual(button.y - button.hy);
    expect(cover.y + cover.hy).toBeGreaterThanOrEqual(button.y + button.hy);
  });

  it.each(['armed', 'sent'] as const)('capot levé (%s) : le bouton est dégagé', (state) => {
    const cover = placed(state, 'cover');
    const button = placed(state, 'button');
    expect(cover.y - cover.hy).toBeGreaterThanOrEqual(button.y + button.hy);
  });

  it('allume le bouton en rouge et l’enfonce une fois envoyé, et allume Annuler', () => {
    expect(sos.pose('ready').button.glow).toBe(0);
    expect(sos.pose('armed').button.glow).toBeGreaterThan(0);
    expect(sos.pose('sent').button.glow).toBe(1);
    expect(sos.pose('sent').button.position?.[2]).toBeLessThan(sos.pose('ready').button.position?.[2] ?? 0);
    expect(sos.pose('ready').cancel).toEqual({ glow: 0, color: COLORS.steel });
    expect(sos.pose('sent').cancel).toEqual({ glow: 1, color: COLORS.warn });
  });

  it.each([
    ['ready', 'SOS : capot fermé, prêt.'],
    ['armed', 'SOS : capot levé, appuyez sur le bouton pour confirmer l’envoi.'],
    ['sent', 'SOS : envoyé au QG, appuyez sur Annuler pour le retirer.'],
  ] as const)('dit l’état %s', (state, sentence) => {
    expect(sos.describe(state)).toBe(sentence);
  });
});

describe('bouton-poussoir', () => {
  const view = pushButton({ id: 'view', label: 'Poste classique', position: [0, 0, 0], control: 'classic', sentence: 'à vous.' });

  it('respecte le contrat : une commande, portée par le bouton, étiquette imprimée', () => {
    expect(instrumentProblems(view, [null])).toEqual([]);
    expect(view.controls).toEqual([{ id: 'classic', label: 'Poste classique', kind: 'button' }]);
    expect(controlsOf(view)).toEqual({ plate: 'classic', button: 'classic' });
    const plate = view.spec.parts.find((part) => part.name === 'plate')?.material.face;
    expect(plate).toEqual([expect.objectContaining({ text: 'POSTE' }), expect.objectContaining({ text: 'CLASSIQUE' })]);
  });

  it('n’a rien à poser et dit ce qu’il fait', () => {
    expect(view.pose(null)).toEqual({});
    expect(view.describe(null)).toBe('Poste classique : à vous.');
  });
});
