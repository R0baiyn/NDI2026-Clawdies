/**
 * Porte de sortie : choisir durée et mode, voir d'un regard ce qui manque,
 * et ne partir que si tout est vert. Les règles et les phrases viennent de `checkGate`.
 */
import { checkGate, type ChargeAlert, type DeviceCharge, type GateCheck, type GateLine } from '../../domain/gate';
import {
  batteryPercent,
  bluetoothPort,
  pairBattery,
  readGear,
  readPackChecks,
  readStoredCharge,
  storeCharge,
  storeGear,
  storePackChecks,
} from '../power';
import type { Mission, PackItemId } from '../../domain/mission';
import { batteryNeeded, OUTING_LABELS, radioNeeded, waterNeeded, type OutingPlan } from '../../domain/risk';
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
    const button = h('button', { type: 'button', class: 'button porte__choice', 'data-testid': `${name}-${value}` }, labels[value]);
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

const GEAR_PRESETS = ['Radio', 'Lampe', 'Batterie'] as const;

function slug(label: string): string {
  const ascii = label.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return ascii.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'equipement';
}

function cleanLabel(value: string): string {
  return value.replace(/[^\p{L}\p{N} .'-]/gu, '').trim().slice(0, 40);
}

export const BATTERY_UNREADABLE = 'Batterie non lisible sur ce navigateur : saisissez le % à la main.';
export const BLUETOOTH_MISSING = 'Bluetooth indisponible sur ce navigateur (iPhone, Firefox) : saisissez la charge puis Ajouter.';
export const BLUETOOTH_SILENT = 'Charge non lue par Bluetooth : saisissez le % puis Ajouter.';
export const GEAR_INVALID = 'Indiquez une étiquette et un pourcentage de 0 à 100.';

function batteryCaption(phone: number | null, settled: boolean): string {
  if (phone !== null) return `Téléphone : ${phone} %.`;
  return settled ? BATTERY_UNREADABLE : 'Mesure en cours.';
}

function chargeItem(alert: ChargeAlert): HTMLElement {
  return h(
    'li',
    { class: 'porte__line card card--alert', 'data-ok': 'false', 'data-testid': `porte-charge-${slug(alert.label)}` },
    h('span', { class: 'porte__mark', 'aria-hidden': 'true' }, '✕'),
    h('span', { class: 'porte__item' }, alert.label),
    h('span', { class: 'porte__sr' }, ' : charge basse.'),
    h('span', { class: 'porte__reason' }, alert.reason),
  );
}

/** Niveau qui rend la ligne verte pour ce raid ; 1 pour un équipement pris ou non. */
function takenLevel(id: PackItemId, plan: OutingPlan): number {
  if (id === 'eau') return waterNeeded(plan);
  if (id === 'radio') return radioNeeded(plan);
  if (id === 'batterie') return batteryNeeded(plan);
  return 1;
}

/** Le scénario, avec les cases cochées ou décochées par l'explorateur. */
function missionWithChecks(mission: Mission, plan: OutingPlan, checks: ReadonlyMap<PackItemId, boolean>): Mission {
  if (checks.size === 0) return mission;
  return {
    ...mission,
    pack: mission.pack.map((item) => {
      const checked = checks.get(item.id);
      if (checked === undefined) return item;
      return { ...item, level: checked ? Math.max(item.level, takenLevel(item.id, plan)) : 0 };
    }),
  };
}

function gateItem(line: GateLine, onToggle: (id: PackItemId) => void): HTMLElement {
  const button = h(
    'button',
    { type: 'button', class: 'porte__check', 'aria-pressed': String(line.ok) },
    h('span', { class: 'porte__mark', 'aria-hidden': 'true' }, line.ok ? '✓' : '✕'),
    h('span', { class: 'porte__item' }, line.label),
    h('span', { class: 'porte__sr' }, line.ok ? ' : pris.' : ' : manquant.'),
    line.reason ? h('span', { class: 'porte__reason' }, line.reason) : '',
  );
  button.addEventListener('click', () => onToggle(line.id));
  return h(
    'li',
    { class: line.ok ? 'porte__line' : 'porte__line card card--alert', 'data-ok': String(line.ok), 'data-testid': `porte-ligne-${line.id}` },
    button,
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

    const heading = h('h2', { id: 'porte-liste', class: 'figure figure--xl', 'data-testid': 'porte-score' }, 'Sac');
    const batteryNote = h('p', { class: 'porte__battery', 'data-testid': 'porte-batterie' });
    const list = h('ul', { class: 'porte__list', 'aria-labelledby': 'porte-liste' });
    const checks = readPackChecks(globalThis.localStorage, mission.pack.map((item) => item.id));
    let phone = readStoredCharge(globalThis.localStorage);
    let gear = readGear(globalThis.localStorage);
    const batteryApi = (navigator as Navigator & { getBattery?: () => Promise<{ level: number }> }).getBattery;
    let batterySettled = typeof batteryApi !== 'function';
    const deviceCharges = (): DeviceCharge[] => [
      { label: 'Téléphone', percent: phone },
      ...gear.map((item) => ({ label: item.label, percent: item.percent })),
    ];
    const segments = h('div', { class: 'segments', 'data-testid': 'porte-segments', role: 'img' });
    const figure = h('figure', { class: 'porte__figure', 'data-detail': '' });
    const blocking = h('p', { id: 'porte-blocage', class: 'porte__blocking', 'data-testid': 'porte-blocage' });
    const message = h('p', { class: 'porte__message', role: 'status', 'data-testid': 'porte-message' });
    const go = h('button', { type: 'button', class: 'button button--primary', 'data-testid': 'porte-depart' }, 'Je sors');
    const back = h('button', { type: 'button', class: 'button button--primary', 'data-testid': 'porte-retour' }, 'Je suis rentré');
    const lights = h('div', { class: 'porte__lights', 'data-testid': 'porte-voyant' });
    const summary = h('p', { class: 'porte__summary readout', 'data-testid': 'porte-en-sortie' });

    const update = (): void => {
      durations.select(plan.duration);
      modes.select(plan.mode);
      const gateMission = missionWithChecks(mission, plan, checks);
      const check = checkGate(gateMission, plan satisfies OutingPlan, deviceCharges());
      const reason = blockingReason(check) ?? check.charges?.[0]?.reason ?? null;
      list.replaceChildren(
        ...check.lines.map((line) => gateItem(line, (id) => {
          checks.set(id, !line.ok);
          storePackChecks(globalThis.localStorage, checks);
          update();
        })),
        ...(check.charges ?? []).map(chargeItem),
      );
      const ready = check.lines.filter((line) => line.ok).length;
      heading.textContent = `Sac · ${ready} / ${check.lines.length}`;
      batteryNote.textContent = batteryCaption(phone, batterySettled);
      segments.replaceChildren(
        ...check.lines.map((line) => h('span', { class: 'segments__cell', 'data-ok': String(line.ok) })),
      );
      segments.setAttribute('aria-label', `${ready} sur ${check.lines.length}`);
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
      heading,
      segments,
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
      if (!checkGate(missionWithChecks(mission, plan, checks), plan, deviceCharges()).blocked) {
        void send('/sortie/depart', { duree: plan.duration, mode: plan.mode });
      }
    });
    back.addEventListener('click', () => void send('/sortie/retour', {}));

    const unsubscribe = store.subscribe((event) => {
      if (event.kind === 'state') show(event.state.outing);
      else message.textContent = event.message;
    });

    const raidCompass = lastRaidCompass(mission);
    if (raidCompass) raidCompass.setAttribute('data-detail', '');
    const manual = h('input', {
      type: 'number',
      min: '0',
      max: '100',
      inputmode: 'numeric',
      'aria-label': 'Charge du téléphone, en pourcentage',
      'data-testid': 'porte-charge-input',
    });
    manual.addEventListener('change', () => {
      const percent = Number(manual.value);
      if (!Number.isInteger(percent) || percent < 0 || percent > 100) return;
      phone = percent;
      storeCharge(globalThis.localStorage, percent);
      update();
    });
    const labelSelect = h(
      'select',
      { 'aria-label': 'Étiquette de l’équipement', 'data-testid': 'porte-etiquette' },
      ...GEAR_PRESETS.map((name) => h('option', { value: name }, name)),
      h('option', { value: '' }, 'Autre'),
    );
    const custom = h('input', {
      type: 'text',
      maxlength: '40',
      'aria-label': 'Nom de l’équipement',
      'data-testid': 'porte-etiquette-libre',
      hidden: '',
    });
    labelSelect.addEventListener('change', () => {
      if (labelSelect.value === '') custom.removeAttribute('hidden');
      else custom.setAttribute('hidden', '');
    });
    const gearPercent = h('input', {
      type: 'number',
      min: '0',
      max: '100',
      inputmode: 'numeric',
      'aria-label': 'Pourcentage de l’équipement',
      'data-testid': 'porte-equipement-charge',
    });
    const gearStatus = h('p', { class: 'porte__message', role: 'status', 'data-testid': 'porte-equipement' });
    const remember = (label: string, percent: number): void => {
      gear = [...gear.filter((item) => item.label !== label), { label, percent }].slice(-8);
      storeGear(globalThis.localStorage, gear);
      update();
    };
    const chosenLabel = (): string => (labelSelect.value === '' ? cleanLabel(custom.value) : labelSelect.value);
    const typedPercent = (): number | null => {
      const percent = Number(gearPercent.value);
      return gearPercent.value !== '' && Number.isInteger(percent) && percent >= 0 && percent <= 100 ? percent : null;
    };
    /** Saisie à la main, le chemin qui marche sur tous les navigateurs ; `true` si l'équipement est gardé. */
    const addTyped = (): boolean => {
      const label = chosenLabel();
      const percent = typedPercent();
      if (!label || percent === null) return false;
      gearStatus.textContent = '';
      remember(label, percent);
      return true;
    };
    gearPercent.addEventListener('change', () => void addTyped());
    const add = h('button', { type: 'button', class: 'button', 'data-testid': 'porte-ajouter' }, 'Ajouter');
    add.addEventListener('click', () => {
      if (!addTyped()) gearStatus.textContent = GEAR_INVALID;
    });
    const pair = h('button', { type: 'button', class: 'button', 'data-testid': 'porte-associer' }, 'Associer un équipement');
    const port = bluetoothPort(navigator);
    if (!port) {
      pair.setAttribute('hidden', '');
      gearStatus.textContent = BLUETOOTH_MISSING;
    }
    pair.addEventListener('click', () => {
      const label = chosenLabel();
      if (!port || !label) {
        gearStatus.textContent = label ? '' : 'Choisissez une étiquette.';
        return;
      }
      void pairBattery(port).then((measured) => {
        const percent = measured ?? typedPercent();
        if (percent === null) {
          gearStatus.textContent = BLUETOOTH_SILENT;
          return;
        }
        gearStatus.textContent = '';
        remember(label, percent);
      });
    });
    if (typeof batteryApi === 'function') {
      void batteryPercent(batteryApi.bind(navigator)).then((percent) => {
        batterySettled = true;
        if (percent !== null) {
          phone = percent;
          storeCharge(globalThis.localStorage, percent);
        }
        update();
      });
    }
    list.after(
      h(
        'fieldset',
        { class: 'porte__group' },
        h('legend', { class: 'label' }, 'Charges'),
        batteryNote,
        h('label', { class: 'label' }, 'Téléphone', manual),
        labelSelect,
        custom,
        gearPercent,
        add,
        pair,
        gearStatus,
      ),
    );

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
