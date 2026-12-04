/**
 * Accueil « Cockpit » (D-035) : la carte héros du verdict de raid (PARTIR, ATTENDRE ou RENTRER,
 * le risque sur 100, deux raisons au plus, la prochaine fenêtre favorable) puis la météo
 * des 24 h. L'écran affiche ce que `decideRaid` a décidé.
 */
import { HEAT_AIR_TEMP_THRESHOLD } from '../../domain/alerts';
import { forecastAt, type HourlyForecast, type Mission } from '../../domain/mission';
import { OUTING_LABELS, type OutingPlan } from '../../domain/risk';
import { OUTING_DURATIONS, OUTING_MODES, type OutingDuration, type OutingMode } from '../../domain/state';
import { localHour } from '../../domain/tasks';
import { decideRaid, GO_MAX_RISK, RETURN_MIN_RISK, type RaidDecision, type RaidVerdict } from '../../domain/verdict';
import { h, type UiScreen } from '../screen';
import '../styles/verdict.css';

/** Forme de chaque verdict : il se lit sans la couleur. */
export const DECISION_SHAPES: Readonly<Record<RaidDecision, string>> = {
  PARTIR: '▲',
  ATTENDRE: '❚❚',
  RENTRER: '■',
};

export const MODE_LABELS: Readonly<Record<OutingMode, string>> = {
  pied: 'À pied',
  qrx16: 'Avec QrX16',
};

export const DEFAULT_PLAN: OutingPlan = { duration: '2h', mode: 'pied' };

const NBSP = String.fromCodePoint(0xa0);

export type RiskTone = 'ok' | 'warn' | 'danger';

/** Palier du risque, comme le domaine : on part jusqu'à `GO_MAX_RISK` inclus, on rentre dès `RETURN_MIN_RISK`. */
export function riskZone(risk: number): { readonly tone: RiskTone; readonly word: string } {
  if (risk <= GO_MAX_RISK) return { tone: 'ok', word: 'faible' };
  if (risk < RETURN_MIN_RISK) return { tone: 'warn', word: 'moyen' };
  return { tone: 'danger', word: 'élevé' };
}

/** Le risque sur 100, en gros chiffre et en barre plate, avec son palier en toutes lettres. */
export function riskMeter(risk: number): HTMLElement {
  const score = Math.round(risk * 100);
  const { tone, word } = riskZone(risk);
  return h(
    'div',
    {
      class: 'verdict__risk',
      role: 'meter',
      'aria-label': 'Risque d’incident',
      'aria-valuemin': '0',
      'aria-valuemax': '1',
      'aria-valuenow': String(risk),
      'aria-valuetext': `${score} sur 100, ${word}`,
      'data-tone': tone,
    },
    h(
      'p',
      { class: 'figure figure--xl figure--accent' },
      String(score),
      h('span', { class: 'figure__unit' }, `/${NBSP}100 · `, h('span', { class: 'verdict__risk-word' }, word)),
    ),
    h('div', { class: 'meter', 'aria-hidden': 'true' }, h('div', { class: 'meter__fill', style: `width: ${score}%` })),
  );
}

/** Une case de relevé : étiquette au-dessus, valeur dessous. */
function reading(label: string, value: string): HTMLElement {
  return h('div', { class: 'verdict__reading' }, h('p', { class: 'label' }, label), h('p', { class: 'figure' }, value));
}

const degrees = (value: number): string => `${Math.round(value)}°`;

/** Relevés de l'heure en cours : sol, air, hygrométrie. */
export function readings(now: HourlyForecast): HTMLElement {
  return h(
    'div',
    { class: 'verdict__readings', 'data-detail': '' },
    reading('Sol', degrees(now.groundTemp)),
    reading('Air', degrees(now.airTemp)),
    reading('Hygro', `${Math.round(now.humidity)}${NBSP}%`),
  );
}

/** Heures de prévision montrées en cases sous les barres. */
export const NEXT_HOURS = 5;

/**
 * Météo des 24 h (le sujet demande la météo en temps réel et prévisionnelle) : une barre par
 * heure de l'air, les heures de chaleur en accent, l'heure en cours marquée, puis les prochaines heures.
 */
export function weatherCard(mission: Mission, hour: number): HTMLElement {
  const hottest = mission.forecast.reduce((best, entry) => (entry.airTemp > best.airTemp ? entry : best));
  const coldest = Math.min(...mission.forecast.map((entry) => entry.airTemp));
  const span = Math.max(1, hottest.airTemp - coldest);
  const bars = mission.forecast.map((entry) =>
    h('li', {
      class: 'weather__bar',
      style: `height: ${20 + (80 * (entry.airTemp - coldest)) / span}%`,
      'data-hot': String(entry.airTemp >= HEAT_AIR_TEMP_THRESHOLD),
      'data-now': String(entry.hour === hour),
    }),
  );
  const next = Array.from({ length: NEXT_HOURS }, (_, offset) => forecastAt((hour + offset) % 24));
  return h(
    'section',
    { class: 'card weather', 'aria-labelledby': 'weather-title', 'data-testid': 'weather' },
    h(
      'div',
      { class: 'weather__head' },
      h('h2', { class: 'label', id: 'weather-title' }, 'Météo · air 24 h'),
      h('p', { class: 'label' }, `Max ${degrees(hottest.airTemp)} · ${hottest.hour}${NBSP}h`),
    ),
    h(
      'ol',
      {
        class: 'weather__bars',
        role: 'img',
        'aria-label': `Air de ${degrees(coldest)} à ${degrees(hottest.airTemp)}, le plus chaud à ${hottest.hour}${NBSP}h.`,
      },
      ...bars,
    ),
    h(
      'ol',
      { class: 'weather__next', 'aria-label': 'Prochaines heures' },
      ...next.map((entry, offset) =>
        h(
          'li',
          { class: 'weather__hour', 'data-hot': String(entry.airTemp >= HEAT_AIR_TEMP_THRESHOLD) },
          h('span', { class: 'label' }, offset === 0 ? 'Maint.' : `${entry.hour}${NBSP}h`),
          h('span', { class: 'figure' }, degrees(entry.airTemp)),
        ),
      ),
    ),
  );
}

export function windowText({ decision, nextWindow }: RaidVerdict, hour: number): string {
  if (nextWindow === null) return 'Aucune fenêtre favorable dans les 24 h.';
  if (decision === 'PARTIR' && nextWindow === hour) return 'Fenêtre favorable : maintenant.';
  return `Prochaine fenêtre favorable : ${nextWindow}${NBSP}h.`;
}

function select<T extends string>(
  id: string,
  label: string,
  values: readonly T[],
  labels: Readonly<Record<T, string>>,
  selected: T,
): HTMLSelectElement {
  const options = values.map((value) => h('option', { value }, labels[value]));
  const element = h('select', { id, name: id, 'aria-label': label }, ...options);
  element.value = selected;
  return element;
}

function verdictView(verdict: RaidVerdict, hour: number, plan: OutingPlan): HTMLElement {
  return h(
    'section',
    {
      class: 'card card--hero verdict',
      'data-decision': verdict.decision,
      'data-testid': 'verdict',
      'aria-live': 'polite',
    },
    h('p', { class: 'label' }, 'Verdict · aide à la décision'),
    h(
      'p',
      { class: 'verdict__decision' },
      h('span', { class: 'verdict__shape', 'aria-hidden': 'true' }, DECISION_SHAPES[verdict.decision]),
      h('span', { class: 'verdict__word', 'data-testid': 'verdict-word' }, verdict.decision),
    ),
    riskMeter(verdict.risk),
    readings(forecastAt(hour)),
    h(
      'ul',
      { class: 'verdict__reasons', 'data-testid': 'verdict-reasons' },
      ...verdict.reasons.map((reason) => h('li', {}, reason)),
    ),
    h('p', { class: 'verdict__window', 'data-testid': 'verdict-window' }, windowText(verdict, hour)),
    h(
      'a',
      { class: 'button button--primary', href: '#porte', 'data-testid': 'verdict-go' },
      `Je sors · ${OUTING_LABELS[plan.duration]} ${MODE_LABELS[plan.mode].toLowerCase()}`,
    ),
  );
}

export const screen: UiScreen = {
  id: 'verdict',
  label: 'Cockpit',
  order: 20,
  mount(root, { store, mission, now }) {
    const { outing } = store.getState();
    const duration = select<OutingDuration>(
      'verdict-duree',
      'Durée du raid',
      OUTING_DURATIONS,
      OUTING_LABELS,
      outing.duration || DEFAULT_PLAN.duration,
    );
    const mode = select<OutingMode>(
      'verdict-mode',
      'Moyen du raid',
      OUTING_MODES,
      MODE_LABELS,
      outing.mode || DEFAULT_PLAN.mode,
    );
    const slot = h('div', { class: 'verdict__slot' });
    const weather = h('div', { class: 'verdict__weather' });
    const render = (): void => {
      const hour = localHour(now());
      const plan: OutingPlan = { duration: duration.value as OutingDuration, mode: mode.value as OutingMode };
      slot.replaceChildren(verdictView(decideRaid(mission, plan, hour), hour, plan));
      weather.replaceChildren(weatherCard(mission, hour));
    };
    duration.addEventListener('change', render);
    mode.addEventListener('change', render);
    root.append(slot, h('form', { class: 'verdict__plan', 'aria-label': 'Raid envisagé' }, duration, mode), weather);
    render();
    return () => undefined;
  },
};
