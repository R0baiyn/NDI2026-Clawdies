// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { MISSION } from '../../domain/mission';
import { decideRaid, GO_MAX_RISK, RETURN_MIN_RISK } from '../../domain/verdict';
import { initialState } from '../../domain/state';
import { createMemoryStore } from '../../store/memory-store';
import { isUiScreen } from '../screen';
import { HEAT_AIR_TEMP_THRESHOLD } from '../../domain/alerts';
import { DECISION_SHAPES, NEXT_HOURS, riskZone, screen, weatherCard, windowText } from './verdict';

const NBSP = String.fromCodePoint(0xa0);
/** Heure du Namib (UTC+2) au 3 décembre 2026. */
const namibTime = (hour: number): number => Date.UTC(2026, 11, 3, hour - 2, 5);

function mount(hour: number, outing: Partial<ReturnType<typeof initialState>['outing']> = {}): HTMLElement {
  const base = initialState();
  const initial = { ...base, outing: { ...base.outing, ...outing } };
  const root = document.createElement('div');
  const now = (): number => namibTime(hour);
  screen.mount(root, { store: createMemoryStore({ now, initial }), mission: MISSION, rng: () => 0.5, now })();
  return root;
}

const text = (root: HTMLElement, testId: string): string | null | undefined =>
  root.querySelector(`[data-testid="${testId}"]`)?.textContent;

describe('écran verdict', () => {
  it('respecte le contrat UiScreen', () => {
    expect(isUiScreen(screen)).toBe(true);
  });

  it.each([
    { decision: 'PARTIR', hour: 18, outing: {}, window: 'Fenêtre favorable : maintenant.' },
    { decision: 'ATTENDRE', hour: 14, outing: {}, window: `Prochaine fenêtre favorable : 18${NBSP}h.` },
    { decision: 'RENTRER', hour: 14, outing: { duration: '4j' as const }, window: null },
  ])('affiche $decision en mot et en forme, avec la fenêtre', ({ decision, hour, outing, window }) => {
    const root = mount(hour, outing);
    const verdict = root.querySelector('[data-testid="verdict"]');

    expect(verdict?.getAttribute('data-decision')).toBe(decision);
    expect(text(root, 'verdict-word')).toBe(decision);
    expect(root.querySelector('.verdict__shape')?.textContent).toBe(DECISION_SHAPES[decision as 'PARTIR']);
    expect(root.querySelectorAll('[data-testid="verdict-reasons"] li').length).toBeLessThanOrEqual(2);
    if (window) expect(text(root, 'verdict-window')).toBe(window);
  });

  it.each([
    { hour: 18, outing: {}, tone: 'ok', word: 'faible' },
    { hour: 14, outing: { duration: '4j' as const }, tone: 'danger', word: 'élevé' },
  ])('le risque sur 100 suit le verdict ($word) et nomme son palier', ({ hour, outing, tone, word }) => {
    const root = mount(hour, outing);
    const meter = root.querySelector('[role="meter"]');
    const risk = decideRaid(
      MISSION,
      { duration: outing.duration ?? '2h', mode: 'pied' },
      hour,
    ).risk;

    expect(meter?.getAttribute('aria-label')).toBe('Risque d’incident');
    expect(meter?.getAttribute('aria-valuenow')).toBe(String(risk));
    expect(meter?.getAttribute('data-tone')).toBe(tone);
    expect(meter?.querySelector('.verdict__risk-word')?.textContent).toBe(word);
    expect(meter?.getAttribute('aria-valuetext')).toBe(`${Math.round(risk * 100)} sur 100, ${word}`);
    expect(meter?.querySelector<HTMLElement>('.meter__fill')?.style.width).toBe(`${Math.round(risk * 100)}%`);
  });

  it.each([
    [0, 'ok'],
    [GO_MAX_RISK, 'ok'],
    [0.4, 'warn'],
    [RETURN_MIN_RISK, 'danger'],
    [1, 'danger'],
  ])('le palier du risque %s suit les seuils du verdict (%s)', (risk, tone) => {
    expect(riskZone(risk).tone).toBe(tone);
  });

  it('montre les relevés de l’heure et un bouton « Je sors » vers le sac, avec le raid choisi', () => {
    const root = mount(14, { duration: 'demi-journee', mode: 'qrx16' });

    expect([...root.querySelectorAll('.verdict__reading .label')].map((label) => label.textContent)).toEqual(['Sol', 'Air', 'Hygro']);
    const go = root.querySelector('[data-testid="verdict-go"]');
    expect(go?.getAttribute('href')).toBe('#porte');
    expect(go?.textContent).toContain('avec qrx16');
  });

  it('dessine la météo des 24 h : une barre par heure, chaleur en accent, heure en cours marquée', () => {
    const card = weatherCard(MISSION, 14);
    const bars = [...card.querySelectorAll('.weather__bar')];

    expect(bars).toHaveLength(24);
    expect(bars.filter((bar) => bar.getAttribute('data-now') === 'true')).toHaveLength(1);
    const hot = MISSION.forecast.filter((entry) => entry.airTemp >= HEAT_AIR_TEMP_THRESHOLD).length;
    expect(bars.filter((bar) => bar.getAttribute('data-hot') === 'true')).toHaveLength(hot);
    expect(card.querySelector('[role="img"]')?.getAttribute('aria-label')).toContain('le plus chaud');
  });

  it('donne les prochaines heures en cases, en commençant par maintenant et en passant minuit', () => {
    const hours = [...weatherCard(MISSION, 22).querySelectorAll('.weather__hour .label')].map((label) => label.textContent);

    expect(hours).toHaveLength(NEXT_HOURS);
    expect(hours[0]).toBe('Maint.');
    expect(hours[2]).toBe(`0${NBSP}h`);
  });

  it('donne une forme différente à chaque verdict', () => {
    expect(new Set(Object.values(DECISION_SHAPES)).size).toBe(3);
  });

  it('montre au plus deux raisons, celles du domaine', () => {
    const root = mount(14, { duration: '4j' });
    const reasons = [...root.querySelectorAll('[data-testid="verdict-reasons"] li')].map((li) => li.textContent);

    expect(reasons).toHaveLength(2);
    expect(reasons.every((reason) => reason?.includes(' : '))).toBe(true);
  });

  it('recalcule le verdict quand on change la durée du raid', () => {
    const root = mount(14);
    const duration = root.querySelector<HTMLSelectElement>('#verdict-duree');
    expect(text(root, 'verdict-word')).toBe('ATTENDRE');

    if (duration) duration.value = '4j';
    duration?.dispatchEvent(new Event('change'));

    expect(text(root, 'verdict-word')).toBe('RENTRER');
  });

  it('reprend la sortie annoncée dans l’état partagé', () => {
    const root = mount(14, { duration: 'demi-journee', mode: 'qrx16' });

    expect(root.querySelector<HTMLSelectElement>('#verdict-duree')?.value).toBe('demi-journee');
    expect(root.querySelector<HTMLSelectElement>('#verdict-mode')?.value).toBe('qrx16');
  });

  it('annonce l’absence de fenêtre dans les 24 h', () => {
    expect(windowText({ decision: 'RENTRER', risk: 0.9, reasons: [], nextWindow: null }, 14)).toBe(
      'Aucune fenêtre favorable dans les 24 h.',
    );
  });
});
