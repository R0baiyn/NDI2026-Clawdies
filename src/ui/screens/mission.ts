/** Fiche du jour en cartes (D-035) : jour de mission en carte héros, météo de l'heure, état des robots. */
import { forecastAt, type Robot } from '../../domain/mission';
import { localHour } from '../../domain/tasks';
import { h, type UiScreen } from '../screen';
import '../styles/mission.css';

/** Sous cette charge, la batterie d'un robot passe en couleur d'alerte. */
export const LOW_BATTERY = 30;

/** Espace insécable entre un nombre et son unité. */
export const NBSP = String.fromCodePoint(0xa0);
const decimal = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const withUnit = (value: number, unit: string): string => `${decimal.format(value)}${NBSP}${unit}`;

function reading(label: string, value: string, detail = false): HTMLElement {
  const attributes: Record<string, string> = { class: 'card readings__item' };
  if (detail) attributes['data-detail'] = '';
  return h('div', attributes, h('dt', { class: 'label' }, label), h('dd', { class: 'figure' }, value));
}

function robotItem(robot: Robot): HTMLElement {
  const bar = h('span', { class: 'battery__bar', 'aria-hidden': 'true' });
  bar.style.setProperty('--level', `${robot.battery}%`);
  return h(
    'li',
    { class: 'card robots__item', 'data-testid': `robot-${robot.id}`, 'data-low': String(robot.battery < LOW_BATTERY) },
    h('p', { class: 'robots__name' }, robot.id),
    h('p', { class: 'robots__status' }, robot.status),
    h('p', { class: 'robots__role', 'data-detail': '' }, robot.role),
    h(
      'p',
      { class: 'battery', 'data-low': String(robot.battery < LOW_BATTERY) },
      h('span', { class: 'label' }, 'Batterie '),
      h('span', { class: 'readout' }, withUnit(robot.battery, '%')),
      bar,
    ),
  );
}

export const screen: UiScreen = {
  id: 'mission',
  label: 'Mission',
  order: 10,
  mount(root, { mission, now }) {
    const hour = localHour(now());
    const weather = mission.forecast.find((forecast) => forecast.hour === hour) ?? forecastAt(hour);
    root.append(
      h(
        'div',
        { class: 'card card--hero mission__day' },
        h('p', { class: 'label' }, 'Jour de mission'),
        h(
          'p',
          { class: 'figure figure--xl', 'data-testid': 'mission-day' },
          String(mission.day),
          h('span', { class: 'figure__unit' }, ` / ${mission.totalDays}`),
        ),
        h('p', { class: 'label', 'data-detail': '' }, `${mission.camp.name} · QG ${mission.hq}`),
      ),
      h(
        'section',
        { 'aria-labelledby': 'mission-weather' },
        h('h2', { id: 'mission-weather', class: 'label mission__heading' }, `Météo de ${hour}${NBSP}h`),
        h(
          'dl',
          { class: 'cards readings' },
          reading('Air', withUnit(weather.airTemp, '°C')),
          reading('Sol', withUnit(weather.groundTemp, '°C')),
          reading('Orage', withUnit(weather.stormRisk, '%')),
          reading('Vent', withUnit(weather.wind, 'km/h'), true),
          reading('Hygrométrie', withUnit(weather.humidity, '%'), true),
        ),
      ),
      h(
        'section',
        { 'aria-labelledby': 'mission-robots' },
        h('h2', { id: 'mission-robots', class: 'label mission__heading' }, 'Robots'),
        h('ul', { class: 'cards robots' }, ...mission.robots.map(robotItem)),
      ),
    );
    return () => undefined;
  },
};
