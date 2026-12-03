// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { campGauges } from '../../domain/camp';
import { startingChips } from '../../domain/casino/chips';
import { HAND_ROUNDS } from '../../domain/casino/dealer';
import { buildWheel, spin } from '../../domain/casino/wheel';
import { MISSION, type Mission } from '../../domain/mission';
import { assessRisks } from '../../domain/risk';
import { initialState } from '../../domain/state';
import { createMemoryStore } from '../../store/memory-store';
import type { StateStore } from '../../store/store';
import { isUiScreen } from '../screen';
import { DEFAULT_PLAN, plannedOuting, screen } from './casino';

const AT_14H = new Date(2026, 11, 3, 14, 5).getTime();

function mount(options: { store?: StateStore; mission?: Mission; rng?: () => number } = {}) {
  const store = options.store ?? createMemoryStore({ now: () => AT_14H });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  const cleanup = screen.mount(root, { store, mission: options.mission ?? MISSION, rng: options.rng ?? (() => 0.5), now: () => AT_14H });
  return { root, store, cleanup };
}

const byId = <T extends HTMLElement = HTMLElement>(root: HTMLElement, id: string): T =>
  root.querySelector<T>(`[data-testid="${id}"]`) as T;

function playHand(root: HTMLElement): void {
  byId(root, 'wheel-spin').click();
  for (let round = 0; round < HAND_ROUNDS; round++) byId(root, 'cards-believe').click();
}

describe('écran table des risques', () => {
  it('respecte le contrat UiScreen et se nettoie', () => {
    const { cleanup } = mount();

    expect(isUiScreen(screen)).toBe(true);
    expect(screen.id).toBe('casino');
    expect(cleanup()).toBeUndefined();
  });

  it('évalue le raid annoncé, ou deux heures à pied par défaut', () => {
    const outing = { active: true, duration: '4j', mode: 'qrx16', startedAt: null } as const;

    expect(plannedOuting(initialState())).toEqual(DEFAULT_PLAN);
    expect(plannedOuting({ ...initialState(), outing })).toEqual({ duration: '4j', mode: 'qrx16' });
    expect(mount().root.querySelector('#casino-wheel')?.textContent).toBe('Raid de 2 heures à pied');
  });

  it('affiche les jetons du camp', () => {
    const chips = startingChips(campGauges(initialState(), MISSION.gauges));

    expect(byId(mount().root, 'casino-chips').textContent).toBe(`Eau ${chips.eau} · Énergie ${chips.energie}`);
  });

  it('montre les cartes seulement après la roulette, et règle la mise', () => {
    const { root } = mount();
    const cards = root.querySelector<HTMLElement>('[aria-labelledby="casino-cards"]');
    expect(cards?.hidden).toBe(true);

    byId(root, 'wheel-spin').click();

    const sector = spin(buildWheel(assessRisks(MISSION, DEFAULT_PLAN, 14)), () => 0.5);
    const chips = startingChips(campGauges(initialState(), MISSION.gauges));
    const eau = sector.outcome === 'rien' ? chips.eau + 1 : chips.eau - 1;
    expect(cards?.hidden).toBe(false);
    expect(byId(root, 'casino-chips').textContent).toBe(`Eau ${eau} · Énergie ${chips.energie}`);
    expect(byId(root, 'casino-bet').textContent).toMatch(/^Mise (doublée|perdue)/);
  });

  it.each([
    ['gagnée', () => 0.999, 'Mise doublée : le raid passe sans incident.'],
    ['perdue', () => 0, 'Mise perdue : la marge reste au désert.'],
  ])('annonce une mise %s', (_case, rng, text) => {
    const { root } = mount({ rng });

    byId(root, 'wheel-spin').click();

    expect(byId(root, 'casino-bet').textContent).toBe(text);
  });

  it('lance sans mise quand la sorte de jeton est épuisée', () => {
    const { root } = mount({ mission: { ...MISSION, gauges: { ...MISSION.gauges, energy: 0 } } });
    byId<HTMLSelectElement>(root, 'casino-kind').value = 'energie';

    byId(root, 'wheel-spin').click();

    expect(byId(root, 'casino-bet').textContent).toBe('Plus de jetons de cette sorte : lancer sans mise.');
  });

  it('envoie le score de cartes dans l’état partagé à la fin de la main', async () => {
    const { root, store } = mount();

    playHand(root);

    await vi.waitFor(() => expect(store.getState().vigilance.cards).toBe(100));
    expect(byId(root, 'casino-sent').textContent).toBe('Score 100 envoyé au QG.');
  });

  it('dit quand l’envoi du score échoue', async () => {
    const memory = createMemoryStore({ now: () => AT_14H });
    const store: StateStore = { ...memory, send: async () => ({ ok: false, error: 'réseau coupé' }) };
    const { root } = mount({ store });

    playHand(root);

    await vi.waitFor(() => expect(byId(root, 'casino-sent').textContent).toBe('Envoi impossible : réseau coupé'));
  });

  it('n’affiche aucun symbole monétaire', () => {
    const { root } = mount();
    playHand(root);
    byId(root, 'wheel-replay').click();

    expect(root.textContent).not.toMatch(/\p{Sc}/u);
  });
});
