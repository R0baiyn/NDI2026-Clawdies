/**
 * Porte de sortie : choisir durée et mode, voir d'un regard ce qui manque,
 * et ne partir que si tout est vert. Les règles et les phrases viennent de `checkGate`.
 */
import { checkGate, type GateCheck, type GateLine } from '../../domain/gate';
import type { Mission } from '../../domain/mission';
import { OUTING_LABELS, type OutingPlan } from '../../domain/risk';
import { OUTING_DURATIONS, OUTING_MODES, type Outing, type OutingDuration, type OutingMode } from '../../domain/state';
import { bearingTo, compass, farthestPoint } from '../instruments/compass';
import { lamp } from '../instruments/lamp';
import { h, type UiScreen } from '../screen';
import { silhouette } from '../silhouette';
import '../styles/porte.css';

export const DURATION_LABELS: Readonly<Record<OutingDuration, string>> = {
  '2h': '2 h',
  'demi-journee': 'Demi-journée',
  '4j': '4 jours',
};

export const MODE_LABELS: Readonly<Record<OutingMode, string>> = {
  pied: 'À pied',
  qrx16: 'Avec QrX16',
};

function choiceGroup<T extends string>(
  legend: string,
  name: string,
  values: readonly T[],
  labels: Readonly<Record<T, string>>,
  onPick: (value: T) => void,
): { element: HTMLElement; select: (value: T) => void } {
  const buttons = values.map((value) => {
    const button = h('button', { type: 'button', class: 'porte__choice', 'data-testid': `${name}-${value}` }, labels[value]);
    button.addEventListener('click', () => onPick(value));
    return button;
  });
  const select = (picked: T): void => {
    buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(values[index] === picked)));
  };
  const element = h(
    'fieldset',
    { class: 'porte__group' },
    h('legend', { class: 'label' }, legend),
    h('div', { class: 'porte__choices' }, ...buttons),
  );
  return { element, select };
}

function gateItem(line: GateLine): HTMLElement {
  return h(
    'li',
    { class: 'porte__line', 'data-ok': String(line.ok), 'data-testid': `porte-ligne-${line.id}` },
    h('span', { class: 'porte__mark', 'aria-hidden': 'true' }, line.ok ? '✓' : '✕'),
    h('span', { class: 'porte__item' }, line.label),
    h('span', { class: 'porte__sr' }, line.ok ? ' : pris.' : ' : manquant.'),
    line.reason ? h('span', { class: 'porte__reason' }, line.reason) : '',
  );
}

/** Première phrase rouge, mot pour mot, ou `null` si tout est vert. */
export const blockingReason = (check: GateCheck): string | null =>
  check.lines.find((line) => !line.ok)?.reason ?? null;

function outingSummary(outing: Outing): string {
  if (outing.duration === '' || outing.mode === '') return 'Sortie en cours.';
  return `Sortie en cours : ${OUTING_LABELS[outing.duration]}, ${MODE_LABELS[outing.mode].toLowerCase()}.`;
}

/** Compas du dernier raid : cap et distance du point le plus lointain de la trace GPS depuis le camp. */
export function lastRaidCompass(mission: Mission): HTMLElement | null {
  const far = farthestPoint(mission.camp.position, mission.gpsTrace);
  return far ? compass('Dernier raid, point le plus loin', bearingTo(mission.camp.position, far)) : null;
}

export const screen: UiScreen = {
  id: 'porte',
  label: 'Porte de sortie',
  order: 30,
  mount(root, { store, mission }) {
    const plan: { duration: OutingDuration; mode: OutingMode } = { duration: OUTING_DURATIONS[0], mode: OUTING_MODES[0] };

    const list = h('ul', { class: 'porte__list', 'aria-labelledby': 'porte-liste' });
    const figure = h('figure', { class: 'porte__figure', 'data-detail': '' });
    const blocking = h('p', { id: 'porte-blocage', class: 'porte__blocking', 'data-testid': 'porte-blocage' });
    const message = h('p', { class: 'porte__message', role: 'status', 'data-testid': 'porte-message' });
    const go = h('button', { type: 'button', class: 'porte__go', 'data-testid': 'porte-depart' }, 'Je sors');
    const back = h('button', { type: 'button', class: 'porte__go', 'data-testid': 'porte-retour' }, 'Je suis rentré');
    const lights = h('div', { class: 'porte__lights', 'data-testid': 'porte-voyant' });
    const summary = h('p', { class: 'porte__summary readout', 'data-testid': 'porte-en-sortie' });

    const update = (): void => {
      durations.select(plan.duration);
      modes.select(plan.mode);
      const check = checkGate(mission, plan satisfies OutingPlan);
      const reason = blockingReason(check);
      list.replaceChildren(...check.lines.map(gateItem));
      figure.replaceChildren(silhouette(check));
      lights.replaceChildren(
        check.blocked ? lamp('Porte', 'alert', 'fermée') : lamp('Porte', 'on', 'ouverte'),
      );
      blocking.textContent = reason ?? 'Tout est vert : départ possible.';
      blocking.dataset.blocked = String(check.blocked);
      root.dataset.blocked = String(check.blocked);
      go.disabled = check.blocked;
      if (check.blocked) go.setAttribute('aria-describedby', 'porte-blocage');
      else go.removeAttribute('aria-describedby');
    };

    const pick = (change: Partial<typeof plan>): void => {
      Object.assign(plan, change);
      update();
    };
    const durations = choiceGroup('Durée', 'duree', OUTING_DURATIONS, DURATION_LABELS, (duration) => pick({ duration }));
    const modes = choiceGroup('Mode', 'mode', OUTING_MODES, MODE_LABELS, (mode) => pick({ mode }));

    const planning = h(
      'section',
      { class: 'porte__plan', 'aria-labelledby': 'porte-liste' },
      durations.element,
      modes.element,
      h('h2', { id: 'porte-liste', class: 'porte__heading' }, 'Paquetage'),
      list,
      figure,
      blocking,
      go,
    );
    const away = h('section', { class: 'porte__away', 'aria-label': 'Sortie en cours' }, summary, back);

    const show = (outing: Outing): void => {
      planning.hidden = outing.active;
      away.hidden = !outing.active;
      summary.textContent = outingSummary(outing);
      root.dataset.outing = String(outing.active);
    };

    const send = async (path: string, body: Record<string, string>): Promise<void> => {
      const result = await store.send({ method: 'POST', path, body });
      message.textContent = result.ok ? '' : result.error;
    };
    go.addEventListener('click', () => {
      if (!checkGate(mission, plan).blocked) void send('/sortie/depart', { duree: plan.duration, mode: plan.mode });
    });
    back.addEventListener('click', () => void send('/sortie/retour', {}));

    const unsubscribe = store.subscribe((event) => {
      if (event.kind === 'state') show(event.state.outing);
      else message.textContent = event.message;
    });

    const raidCompass = lastRaidCompass(mission);
    if (raidCompass) raidCompass.setAttribute('data-detail', '');
    root.append(
      h('section', { class: 'porte__instruments', 'aria-label': 'Instruments' }, lights, raidCompass ?? ''),
      planning,
      away,
      message,
    );
    update();
    show(store.getState().outing);
    return unsubscribe;
  },
};
