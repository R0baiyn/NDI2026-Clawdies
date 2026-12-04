/**
 * Carte du raid : la position réelle de l'appareil (D-035), le relief des dunes en voxels,
 * le camp, la météo de l'heure, et la trace du dernier raid qu'un curseur rejoue avec ses
 * chiffres utiles. « Simulation Namib » pose le premier relevé GPS sur le camp : chaque mètre
 * réellement marché déplace la position sur la carte du Namib, et la carte la suit.
 * La 3D (`three`) n'est chargée qu'ici et à la demande ; sans WebGL, ou quand l'utilisateur
 * demande moins d'animations, une vue 2D en SVG la remplace.
 */
import { forecastAt, type GeoPoint, type Mission } from '../../domain/mission';
import { buildTrack, stateAt, toLocal, type LocalPoint, type Track, type TrackState } from '../../domain/track';
import { localHour } from '../../domain/tasks';
import {
  boundsOf,
  cameraAround,
  cameraPose,
  createDunes,
  heightGrid,
  pathVertices,
  toScene,
  toView,
  VERTICAL_EXAGGERATION,
  voxelColumns,
  voxelSize,
  type Bounds,
} from '../map/terrain';
import { browserGeo, type Fix, type GeoWatch } from '../geo';
import type { MapView } from '../map/scene';
import { h, type ScreenContext, type UiScreen } from '../screen';
import '../styles/carte.css';

const NBSP = String.fromCodePoint(0xa0);
const decimal = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const integer = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });

/** Marge autour de la trace, en km. */
const MAP_MARGIN_KM = 0.8;
/** Définition du relief : colonnes de voxels par côté en 3D, points du repli 2D. */
const GRID_3D: [number, number] = [60, 40];
/** Recul de la caméra qui suit la position en simulation, en km. */
const FOLLOW_SPAN_KM = 2.5;
const GRID_2D: [number, number] = [36, 24];
/** Taille de la vue 2D, en unités SVG ; la 3D garde les mêmes proportions. */
const VIEW_WIDTH = 360;
const VIEW_HEIGHT = 240;

export function formatDuration(minutes: number): string {
  const total = Math.round(minutes);
  return `${Math.floor(total / 60)}${NBSP}h${NBSP}${String(total % 60).padStart(2, '0')}`;
}

function formatCoordinate({ lat, lon }: GeoPoint): string {
  const latitude = `${decimal.format(Math.abs(lat))}°${NBSP}${lat < 0 ? 'S' : 'N'}`;
  const longitude = `${decimal.format(Math.abs(lon))}°${NBSP}${lon < 0 ? 'O' : 'E'}`;
  return `${latitude} ${longitude}`;
}

const precise = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 5, maximumFractionDigits: 5 });

/** Coordonnées réelles, au mètre près (5 décimales). */
export function formatFix({ lat, lon }: Fix): string {
  return `${precise.format(Math.abs(lat))}°${NBSP}${lat < 0 ? 'S' : 'N'} · ${precise.format(Math.abs(lon))}°${NBSP}${lon < 0 ? 'O' : 'E'}`;
}

/** Point ramené dans le cadre de la carte : on ne sort pas du Namib dessiné. */
export function clampTo(bounds: Bounds, { x, z }: LocalPoint): LocalPoint {
  return { x: Math.min(bounds.maxX, Math.max(bounds.minX, x)), z: Math.min(bounds.maxZ, Math.max(bounds.minZ, z)) };
}

/** Chiffres du rejeu, dans l'ordre d'affichage : [libellé, valeur, détail masqué en fatigue]. */
export function trackFigures(state: TrackState): [string, string, boolean][] {
  return [
    ['Temps', formatDuration(state.minute), false],
    ['Distance', `${decimal.format(state.distanceKm)}${NBSP}km`, false],
    ['Eau bue', `${decimal.format(state.waterL)}${NBSP}L`, false],
    ['Pauses', integer.format(state.pauses), false],
    ['Montée', `${integer.format(state.climbM)}${NBSP}m`, true],
    ['Descente', `${integer.format(state.descentM)}${NBSP}m`, true],
  ];
}

/** Vrai si la 3D peut et doit s'afficher : WebGL présent et animations acceptées. */
export function canShow3D(canvas: HTMLCanvasElement): boolean {
  if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function svg(tag: string, attributes: Readonly<Record<string, string | number>>): SVGElement {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}

const toFixed = (value: number): string => value.toFixed(1);

/** Où poser le marqueur : un point de la carte et son altitude. */
type Placement = Pick<TrackState, 'position' | 'altitude'>;

interface MapDrawing {
  readonly element: Element;
  /** Légende propre à la vue. */
  readonly legend: string;
  /** Pose le marqueur ; `follow` recentre la vue sur lui (simulation). */
  place(placement: Placement, follow?: boolean): void;
  /** Revient à la vue d'ensemble du raid. */
  home(): void;
  dispose(): void;
}

/** Vue 2D : relief en aplats (plus sombre = plus haut), trace, camp et position. */
function draw2D(track: Track, bounds: Bounds, elevation: ReturnType<typeof createDunes>): MapDrawing {
  const [columns, rows] = GRID_2D;
  const grid = heightGrid(elevation, bounds, columns, rows);
  const range = grid.maxAltitude - grid.minAltitude || 1;
  const [cellWidth, cellHeight] = [VIEW_WIDTH / columns, VIEW_HEIGHT / rows];
  const view = (point: { x: number; z: number }) => toView(point, bounds, VIEW_WIDTH, VIEW_HEIGHT);

  const root = svg('svg', { viewBox: `0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`, class: 'carte__svg', 'data-testid': 'carte-2d' });
  root.setAttribute('role', 'img');
  root.setAttribute('aria-label', 'Carte en 2D : relief des dunes, trace du raid et position');
  const relief = svg('g', { class: 'carte__relief' });
  grid.points.forEach((point, index) => {
    const [x, y] = view(point);
    const height = ((grid.altitudes[index] as number) - grid.minAltitude) / range;
    relief.append(
      svg('rect', {
        x: toFixed(x - cellWidth / 2),
        y: toFixed(y - cellHeight / 2),
        width: toFixed(cellWidth + 0.5),
        height: toFixed(cellHeight + 0.5),
        'fill-opacity': (0.1 + 0.6 * height).toFixed(2),
      }),
    );
  });
  const path = svg('polyline', {
    class: 'carte__path',
    points: track.points.map((point) => view(point).map(toFixed).join(',')).join(' '),
  });
  const [campX, campY] = view({ x: 0, z: 0 });
  const camp = svg('rect', { class: 'carte__camp', x: toFixed(campX - 5), y: toFixed(campY - 5), width: 10, height: 10 });
  const marker = svg('circle', { class: 'carte__marker', r: 6, cx: toFixed(campX), cy: toFixed(campY) });
  root.append(relief, path, camp, marker);
  return {
    element: root,
    legend: 'carré : camp · rond : position',
    place(state) {
      const [x, y] = view(state.position);
      marker.setAttribute('cx', toFixed(x));
      marker.setAttribute('cy', toFixed(y));
    },
    home: () => undefined,
    dispose: () => undefined,
  };
}

function cssColor(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** Vue 3D : charge `three` à la demande ; rejette si le chargement ou WebGL échoue. */
async function draw3D(
  canvas: HTMLCanvasElement,
  track: Track,
  bounds: Bounds,
  elevation: ReturnType<typeof createDunes>,
): Promise<MapDrawing> {
  const { createMapView } = await import('../map/scene');
  const grid = heightGrid(elevation, bounds, ...GRID_3D);
  const mapView: MapView = createMapView(canvas, {
    voxels: voxelColumns(grid),
    voxelSize: voxelSize(bounds, ...GRID_3D),
    path: pathVertices(track.points, elevation, grid.minAltitude),
    camera: cameraPose(bounds),
    colors: {
      ground: cssColor('--color-terrain'),
      path: cssColor('--color-accent'),
      marker: cssColor('--color-info'),
      sky: cssColor('--color-surface'),
    },
  });
  const resize = (): void => {
    const width = canvas.clientWidth || VIEW_WIDTH;
    mapView.resize(width, Math.round((width * VIEW_HEIGHT) / VIEW_WIDTH));
  };
  resize();
  globalThis.addEventListener('resize', resize);
  return {
    element: canvas,
    legend: `rond : position · relief en voxels exagéré ×${VERTICAL_EXAGGERATION}`,
    place(placement, follow = false) {
      if (follow) mapView.setCamera(cameraAround(placement.position.x, placement.position.z, FOLLOW_SPAN_KM));
      mapView.setPosition(...toScene(placement.position, placement.altitude, grid.minAltitude));
    },
    home: () => mapView.setCamera(cameraPose(bounds)),
    dispose() {
      globalThis.removeEventListener('resize', resize);
      mapView.dispose();
    },
  };
}

function weatherLine(mission: Mission, hour: number): HTMLElement {
  const weather = mission.forecast.find((forecast) => forecast.hour === hour) ?? forecastAt(hour);
  return h(
    'p',
    { class: 'carte__weather readout', 'data-testid': 'carte-weather' },
    `${hour}${NBSP}h · air ${decimal.format(weather.airTemp)}${NBSP}°C · sol ${decimal.format(weather.groundTemp)}${NBSP}°C`,
    h('span', { 'data-detail': '' }, ` · vent ${decimal.format(weather.wind)}${NBSP}km/h`),
    ` · orage ${weather.stormRisk}${NBSP}%`,
  );
}

/** Délai minimal entre deux envois de position au QG, pendant le partage. */
export const SHARE_EVERY_MS = 60_000;
export const NOT_SHARED_TEXT = 'Le QG ne reçoit pas votre position actuelle.';
export const SHARED_TEXT = 'Position envoyée au QG, à 1 km près.';

/**
 * Partage de la position avec le QG (D-035), seulement sur accord : le bouton dit que l'envoi
 * est public ; sans accord, un texte en accent rappelle que le QG ne reçoit rien.
 */
function sharing({ store, now }: Pick<ScreenContext, 'store' | 'now'>) {
  const button = h(
    'button',
    { type: 'button', class: 'button', 'aria-pressed': 'false', disabled: '', 'data-testid': 'carte-share' },
    'Partager ma position avec le QG',
  );
  const status = h('p', { class: 'carte__share', role: 'status', 'data-shared': 'false', 'data-testid': 'carte-share-status' }, NOT_SHARED_TEXT);
  let fix: Fix | null = null;
  let sentAt = Number.NEGATIVE_INFINITY;
  const active = (): boolean => button.getAttribute('aria-pressed') === 'true';
  const say = (shared: boolean): void => {
    status.textContent = shared ? SHARED_TEXT : NOT_SHARED_TEXT;
    status.dataset.shared = String(shared);
  };
  const send = (force: boolean): void => {
    if (!active() || !fix || (!force && now() - sentAt < SHARE_EVERY_MS)) return;
    sentAt = now();
    void store.send({ method: 'POST', path: '/qg/position', body: { lat: Math.round(fix.lat * 100), lon: Math.round(fix.lon * 100) } });
    say(true);
  };
  button.addEventListener('click', () => {
    const start = !active();
    button.setAttribute('aria-pressed', String(start));
    if (start) send(true);
    else {
      void store.send({ method: 'POST', path: '/qg/position/retirer', body: {} });
      say(false);
    }
  });
  return {
    elements: [
      button,
      status,
      h('p', { class: 'label', 'data-detail': '' }, 'Le partage est public : la position (à 1 km près) se lit sur le site et par curl.'),
    ],
    update(next: Fix) {
      fix = next;
      button.removeAttribute('disabled');
      send(false);
    },
  };
}

/**
 * Carte « Ma position » : coordonnées réelles, précision, partage avec le QG et le bouton
 * « Simulation Namib ». `onMove` reçoit le point de la carte du Namib quand la simulation est active, `null` sinon.
 */
function positionCard(
  watch: GeoWatch,
  context: Pick<ScreenContext, 'store' | 'now'>,
  onMove: (point: LocalPoint | null) => void,
): { element: HTMLElement; stop: () => void } {
  const share = sharing(context);
  // `data-state` : « message » tant qu'on attend ou qu'on explique, « fix » dès un relevé.
  const coordinates = h('p', { class: 'figure carte__coordinates', 'data-state': 'message', 'data-testid': 'carte-position' }, 'Recherche du GPS…');
  const accuracy = h('p', { class: 'label', 'data-testid': 'carte-accuracy' });
  const toggle = h(
    'button',
    { type: 'button', class: 'button button--primary', 'aria-pressed': 'false', disabled: '', 'data-testid': 'carte-simulation' },
    'Simulation Namib',
  );
  let origin: Fix | null = null;
  let last: Fix | null = null;
  const simulating = (): boolean => toggle.getAttribute('aria-pressed') === 'true';
  const emit = (): void => onMove(simulating() && origin && last ? toLocal(origin, last) : null);
  toggle.addEventListener('click', () => {
    toggle.setAttribute('aria-pressed', String(!simulating()));
    origin = last;
    emit();
  });
  const stop = watch(
    (fix) => {
      last = fix;
      coordinates.textContent = formatFix(fix);
      coordinates.dataset.state = 'fix';
      const heading = fix.heading === null ? '' : ' · cap ' + integer.format(fix.heading) + '°';
      accuracy.textContent = `Précision ±${NBSP}${integer.format(fix.accuracy)}${NBSP}m${heading}`;
      toggle.removeAttribute('disabled');
      share.update(fix);
      emit();
    },
    (message) => {
      coordinates.textContent = message;
      coordinates.dataset.state = 'message';
    },
  );
  const element = h(
    'section',
    { class: 'card card--hero carte__position', 'aria-labelledby': 'carte-position-title', 'aria-live': 'polite' },
    h('h2', { class: 'label', id: 'carte-position-title' }, 'Ma position'),
    coordinates,
    accuracy,
    ...share.elements,
    toggle,
    h('p', { class: 'label', 'data-detail': '' }, 'Simulation : le camp est là où vous l’activez ; chaque mètre marché vous déplace sur la carte du Namib.'),
  );
  return { element, stop };
}

export function carteScreen(watch: GeoWatch): UiScreen {
  return {
    id: 'carte',
    label: 'Carte',
    order: 60,
    mount(root, { mission, now, store }) {
      const elevation = createDunes();
      const track = buildTrack(mission.camp.position, mission.gpsTrace, elevation);
      const bounds = boundsOf(track.points, MAP_MARGIN_KM);
      const end = Math.round(track.durationMin);

      const figure = h('figure', { class: 'carte__map' });
      const slider = h('input', {
        type: 'range',
        id: 'carte-replay',
        class: 'carte__slider',
        min: '0',
        max: String(end),
        step: '1',
        value: String(end),
      });
      const figures = h('dl', { class: 'carte__figures', 'aria-live': 'polite' });
      let drawing: MapDrawing | undefined;
      let disposed = false;
      /** Position simulée sur la carte du Namib, ou `null` hors simulation (le rejeu reprend la main). */
      let live: Placement | null = null;

      const update = (): void => {
        const state = stateAt(track, Number(slider.value));
        if (!state) return;
        slider.setAttribute('aria-valuetext', `${formatDuration(state.minute)}, ${decimal.format(state.distanceKm)} km`);
        figures.replaceChildren(
          ...trackFigures(state).map(([label, value, detail]) =>
            h(
              'div',
              detail ? { class: 'carte__figure', 'data-detail': '' } : { class: 'carte__figure' },
              h('dt', { class: 'label' }, label),
              h('dd', { class: 'readout' }, value),
            ),
          ),
          h(
            'div',
            { class: 'carte__figure carte__status' },
            h('dt', { class: 'label' }, 'Allure'),
            h('dd', { class: 'readout' }, state.resting ? 'À l’ombre' : 'En marche'),
          ),
        );
        if (live) drawing?.place(live, true);
        else drawing?.place(state);
      };

      const position = positionCard(watch, { store, now }, (point) => {
        const wasLive = live !== null;
        const clamped = point && clampTo(bounds, point);
        live = clamped && { position: clamped, altitude: elevation(clamped) };
        if (wasLive && !live) drawing?.home();
        update();
      });

      const show = (next: MapDrawing): void => {
        drawing = next;
        figure.replaceChildren(next.element, h('figcaption', { class: 'label' }, `${mission.camp.name} · ${formatCoordinate(mission.camp.position)} · ${next.legend}`));
        update();
      };
      const show2D = (): void => show(draw2D(track, bounds, elevation));

      const canvas = h('canvas', { class: 'carte__canvas', 'data-testid': 'carte-3d' });
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', 'Carte en 3D : relief des dunes, trace du raid et position');
      if (canShow3D(canvas)) {
        figure.append(h('p', { class: 'label' }, 'Chargement du relief…'));
        draw3D(canvas, track, bounds, elevation)
          .then((view) => {
            if (disposed) view.dispose();
            else show(view);
          })
          .catch(() => {
            if (!disposed) show2D();
          });
      } else {
        show2D();
      }
      slider.addEventListener('input', update);

      root.append(
        position.element,
        weatherLine(mission, localHour(now())),
        figure,
        h(
          'section',
          { class: 'carte__replay', 'aria-labelledby': 'carte-replay-title' },
          h('h2', { id: 'carte-replay-title', class: 'carte__heading' }, 'Dernier raid'),
          h('label', { class: 'label', for: 'carte-replay' }, 'Rejouer la trace'),
          slider,
          figures,
        ),
      );
      update();
      return () => {
        disposed = true;
        position.stop();
        drawing?.dispose();
      };
    },
  };
}

export const screen: UiScreen = carteScreen(browserGeo);
