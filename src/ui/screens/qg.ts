/**
 * Ce que voit Star Command : OK, RALENTI ou SILENCE, le dernier point GPS, le dernier
 * signe de vie, le message du QG et le journal des tâches. Lecture seule.
 */
import type { GeoPoint } from '../../domain/mission';
import type { SharedState } from '../../domain/state';
import { localHour, taskResult } from '../../domain/tasks';
import { hqReport, SILENCE_AFTER_MS, SLOW_AFTER_MS, type HqStatus } from '../../domain/vigilance';
import { dial, type DialZone } from '../instruments/dial';
import { lamp, type LampState } from '../instruments/lamp';
import { h, type UiScreen } from '../screen';
import '../styles/qg.css';

const coordinate = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 4, maximumFractionDigits: 4 });

/** `24,7275° S 15,3418° E`. */
export function formatPoint({ lat, lon }: GeoPoint): string {
  return `${coordinate.format(Math.abs(lat))}° ${lat < 0 ? 'S' : 'N'} ${coordinate.format(Math.abs(lon))}° ${lon < 0 ? 'O' : 'E'}`;
}

/** `HH:MM` à l'heure du Namib, ou « aucun ». */
export function formatTime(at: number | null): string {
  if (at === null) return 'aucun';
  const minutes = String(Math.floor(at / 60_000) % 60).padStart(2, '0');
  return `${String(localHour(at)).padStart(2, '0')}:${minutes}`;
}

const row = (label: string, value: string, testId: string): HTMLElement =>
  h('div', { class: 'facts__item' }, h('dt', { class: 'label' }, label), h('dd', { class: 'readout', 'data-testid': testId }, value));

const MINUTE_MS = 60_000;
export const STATUSES: readonly HqStatus[] = ['OK', 'RALENTI', 'SILENCE'];
export const STATUS_LABELS: Readonly<Record<HqStatus, string>> = { OK: 'OK', RALENTI: 'Ralenti', SILENCE: 'Silence' };

/** Cadran du silence : ses paliers sont ceux de `hqReport` (RALENTI dès 30 min, SILENCE dès 2 h). */
export const SILENCE_MAX_MIN = (SILENCE_AFTER_MS * 1.5) / MINUTE_MS;
export const SILENCE_ZONES: readonly DialZone[] = [
  { from: 0, to: SLOW_AFTER_MS / MINUTE_MS, tone: 'ok', word: 'liaison normale' },
  { from: SLOW_AFTER_MS / MINUTE_MS, to: SILENCE_AFTER_MS / MINUTE_MS, tone: 'warn', word: 'ralenti' },
  { from: SILENCE_AFTER_MS / MINUTE_MS, to: SILENCE_MAX_MIN, tone: 'danger', word: 'silence' },
];

/** Position partagée par l'explorateur si elle existe (centièmes de degré), sinon le dernier point de la trace. */
export function lastKnownPoint(state: SharedState, fallback: GeoPoint): { point: GeoPoint; shared: boolean } {
  const { lat100, lon100 } = state.position;
  if (lat100 === null || lon100 === null) return { point: fallback, shared: false };
  return { point: { lat: lat100 / 100, lon: lon100 / 100 }, shared: true };
}

/** Un voyant par statut : seul le statut courant est allumé (vert si OK, alerte sinon). */
export function statusLamps(status: HqStatus): HTMLElement[] {
  return STATUSES.map((id, index) => lamp(STATUS_LABELS[id], statusLampStates(status)[index]));
}

/** État de chaque voyant de `STATUSES`, dans le même ordre : seul le statut courant s'allume. */
export function statusLampStates(status: HqStatus): LampState[] {
  const lit: LampState = status === 'OK' ? 'on' : 'alert';
  return STATUSES.map((id) => (id === status ? lit : 'off'));
}

/** Cadran du temps écoulé sans signe de vie, ou `null` si aucun signe n'a jamais été reçu. */
export function silenceDial(silentForMs: number | null): HTMLElement | null {
  if (silentForMs === null) return null;
  return dial({
    label: 'Sans signe de vie',
    value: Math.floor(silentForMs / MINUTE_MS),
    min: 0,
    max: SILENCE_MAX_MIN,
    zones: SILENCE_ZONES,
    format: (minutes) => `${minutes} min`,
  });
}

export const screen: UiScreen = {
  id: 'qg',
  label: 'Statut QG',
  order: 90,
  mount(root, { store, mission, now }) {
    const view = h('div', { class: 'qg' });
    root.append(view);

    const render = (state: SharedState): void => {
      const report = hqReport(state, now());
      const last = lastKnownPoint(state, mission.gpsTrace.at(-1) ?? mission.camp.position);
      view.replaceChildren(
        state.sos.active
          ? h('p', { class: 'card card--alert qg__sos', role: 'alert', 'data-testid': 'hq-sos' }, `SOS reçu à ${formatTime(state.sos.at)}`)
          : '',
        h(
          'p',
          { class: 'figure figure--xl qg__minutes', 'data-testid': 'hq-minutes' },
          report.silentForMs === null ? '—' : `${Math.floor(report.silentForMs / 60_000)} MIN`,
        ),
        h('p', { class: 'label' }, 'Depuis le dernier signe'),
        h(
          'p',
          { class: 'qg__status', 'data-status': report.status, 'data-testid': 'hq-status', role: 'status' },
          report.status,
        ),
        h(
          'a',
          { class: 'card qg__card', href: '#reflexes' },
          h('span', { class: 'label' }, 'Test'),
          h('span', { class: 'qg__card-title' }, 'Jeu des réflexes'),
          h('span', {}, 'Trente secondes pour rester éveillé.'),
        ),
        h(
          'button',
          { type: 'button', class: 'button button--primary', 'data-testid': 'hq-sign' },
          'Envoyer un signe de vie',
        ),
        h('div', { class: 'qg__lamps', 'data-testid': 'hq-lamps' }, ...statusLamps(report.status)),
        silenceDial(report.silentForMs) ?? '',
        h('ul', { class: 'qg__reasons', 'data-detail': '' }, ...report.reasons.map((reason) => h('li', {}, reason))),
        h(
          'dl',
          { class: 'facts' },
          row(last.shared ? 'Position partagée' : 'Dernier point GPS', formatPoint(last.point), 'hq-gps'),
          row('Dernier signe de vie', formatTime(state.lastSignOfLife), 'hq-life'),
        ),
        state.hqMessage
          ? h(
              'section',
              { class: 'qg__message', 'aria-label': 'Message du QG' },
              h('p', { class: 'label' }, `Message de ${mission.hq}`),
              h('p', { class: 'qg__message-text', 'data-testid': 'hq-message' }, state.hqMessage),
            )
          : '',
        h(
          'section',
          { 'aria-labelledby': 'qg-journal', 'data-detail': '' },
          h('h2', { id: 'qg-journal', class: 'qg__heading' }, 'Journal des tâches'),
          h(
            'ul',
            { class: 'qg__journal', 'data-testid': 'hq-journal' },
            ...mission.tasks.map((task) =>
              h('li', { 'data-done': String(Boolean(state.tasksDone[task.id])) }, `${task.title} : ${taskResult(state, task)}`),
            ),
          ),
        ),
      );
    };

    view.addEventListener('click', (event) => {
      const target = event.target;
      if (target instanceof HTMLElement && target.dataset.testid === 'hq-sign') {
        void store.send({ method: 'POST', path: '/qg/signe', body: {} });
      }
    });
    render(store.getState());
    return store.subscribe((event) => {
      if (event.kind === 'state') render(event.state);
    });
  },
};
