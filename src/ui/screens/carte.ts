/**
 * Carte (D-035) : par défaut, le vrai relief autour de la position réelle de l'appareil, en
 * voxels, chargé depuis des tuiles d'altitude publiques ; la carte suit l'explorateur et peut
 * tourner avec la boussole du téléphone. « Simulation Namib » affiche le désert du raid : le
 * premier relevé GPS est posé sur le camp et chaque mètre marché y déplace la position.
 * Sans GPS ni réseau, la carte du Namib reste affichée. Le dernier raid se rejoue au curseur.
 * La 3D (`three`) n'est chargée qu'ici et à la demande ; sans WebGL, ou quand l'utilisateur
 * demande moins d'animations, une vue 2D en SVG la remplace.
 */
import { forecastAt, type GeoPoint, type Mission } from '../../domain/mission';
import { buildTrack, stateAt, toLocal, type Elevation, type LocalPoint, type TrackState } from '../../domain/track';
import { localHour } from '../../domain/tasks';
import {
  boundsOf,
  cameraAround,
  cameraPose,
  createDunes,
  gridFor,
  heightGrid,
  pathVertices,
  toScene,
  toView,
  VERTICAL_EXAGGERATION,
  voxelColumns,
  voxelSize,
  type Bounds,
} from '../map/terrain';
import { loadRelief } from '../map/tiles';
import { browserCompass, type Compass } from '../compass';
import { browserGeo, type Fix, type GeoWatch } from '../geo';
import type { MapView } from '../map/scene';
import { h, type ScreenContext, type UiScreen } from '../screen';
import '../styles/carte.css';

const NBSP = String.fromCodePoint(0xa0);
const decimal = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const integer = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });

/** Marge autour de la trace, en km. */
const MAP_MARGIN_KM = 0.8;
/** Définition du relief : voxels sur le plus long côté en 3D, points du repli 2D. */
const CELLS_3D = 60;
const CELLS_2D = 36;
/** Recul de la caméra qui suit la position, en km. */
const FOLLOW_SPAN_KM = 2.5;
/** Demi-côté du vrai relief chargé autour de l'explorateur, en km. */
export const REAL_HALF_KM = 1.5;
/** Au-delà de cette distance au centre du relief chargé, on le recharge autour de la position. */
export const RECENTER_KM = 0.75;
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

/** Ce que la carte dessine : un relief dans un cadre, une trace éventuelle, le camp ou non. */
interface MapSource {
  readonly elevation: Elevation;
  readonly bounds: Bounds;
  readonly path: readonly LocalPoint[];
  readonly camp: boolean;
  /** Début de la légende : où l'on est. */
  readonly caption: string;
}

interface MapDrawing {
  readonly element: Element;
  /** Légende propre à la vue. */
  readonly legend: string;
  /**
   * Pose le marqueur. Avec `heading`, la vue le suit et tourne pour regarder vers ce cap
   * (0 : nord en haut) ; sans, elle revient à la vue d'ensemble, nord en haut.
   */
  place(placement: Placement, heading?: number): void;
  dispose(): void;
}

/** Vue 2D : relief en aplats (plus sombre = plus haut), trace, camp et position. */
function draw2D(source: MapSource): MapDrawing {
  const { bounds } = source;
  const [columns, rows] = gridFor(bounds, CELLS_2D);
  const grid = heightGrid(source.elevation, bounds, columns, rows);
  const range = grid.maxAltitude - grid.minAltitude || 1;
  const view = (point: { x: number; z: number }) => toView(point, bounds, VIEW_WIDTH, VIEW_HEIGHT);
  const [left, top] = view(grid.points[0] as LocalPoint);
  const cellWidth = view(grid.points[1] as LocalPoint)[0] - left;
  const cellHeight = view(grid.points[columns] as LocalPoint)[1] - top;

  const root = svg('svg', { viewBox: `0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`, class: 'carte__svg', 'data-testid': 'carte-2d' });
  root.setAttribute('role', 'img');
  root.setAttribute('aria-label', source.camp ? 'Carte en 2D : relief des dunes, trace du raid et position' : 'Carte en 2D : relief autour de vous et position');
  const content = svg('g', {});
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
  content.append(relief);
  if (source.path.length > 0) {
    content.append(svg('polyline', { class: 'carte__path', points: source.path.map((point) => view(point).map(toFixed).join(',')).join(' ') }));
  }
  const [campX, campY] = view({ x: 0, z: 0 });
  if (source.camp) content.append(svg('rect', { class: 'carte__camp', x: toFixed(campX - 5), y: toFixed(campY - 5), width: 10, height: 10 }));
  const marker = svg('circle', { class: 'carte__marker', r: 6, cx: toFixed(campX), cy: toFixed(campY) });
  content.append(marker);
  root.append(content);
  return {
    element: root,
    legend: source.camp ? 'carré : camp · rond : position' : 'rond : position',
    place(state, heading = 0) {
      const [x, y] = view(state.position);
      marker.setAttribute('cx', toFixed(x));
      marker.setAttribute('cy', toFixed(y));
      if (heading) content.setAttribute('transform', `rotate(${toFixed(-heading)} ${toFixed(x)} ${toFixed(y)})`);
      else content.removeAttribute('transform');
    },
    dispose: () => undefined,
  };
}

function cssColor(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** Vue 3D : charge `three` à la demande ; rejette si le chargement ou WebGL échoue. */
async function draw3D(canvas: HTMLCanvasElement, source: MapSource): Promise<MapDrawing> {
  const { createMapView } = await import('../map/scene');
  const { bounds, elevation } = source;
  const [columns, rows] = gridFor(bounds, CELLS_3D);
  const grid = heightGrid(elevation, bounds, columns, rows);
  const mapView: MapView = createMapView(canvas, {
    voxels: voxelColumns(grid),
    voxelSize: voxelSize(bounds, columns, rows),
    path: pathVertices(source.path, elevation, grid.minAltitude),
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
  let following = false;
  return {
    element: canvas,
    legend: `rond : position · relief en voxels exagéré ×${VERTICAL_EXAGGERATION}`,
    place(placement, heading) {
      const point = toScene(placement.position, placement.altitude, grid.minAltitude);
      if (heading !== undefined) mapView.setCamera(cameraAround(point, FOLLOW_SPAN_KM, heading));
      else if (following) mapView.setCamera(cameraPose(bounds));
      following = heading !== undefined;
      mapView.setPosition(...point);
    },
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
 * « Simulation Namib ». `onFix` reçoit chaque relevé, `onSimulate` l'état du bouton.
 */
function positionCard(
  watch: GeoWatch,
  context: Pick<ScreenContext, 'store' | 'now'>,
  handlers: { onFix: (fix: Fix) => void; onSimulate: (on: boolean) => void },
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
  toggle.addEventListener('click', () => {
    const on = toggle.getAttribute('aria-pressed') !== 'true';
    toggle.setAttribute('aria-pressed', String(on));
    handlers.onSimulate(on);
  });
  const stop = watch(
    (fix) => {
      coordinates.textContent = formatFix(fix);
      coordinates.dataset.state = 'fix';
      const heading = fix.heading === null ? '' : ' · cap ' + integer.format(fix.heading) + '°';
      accuracy.textContent = `Précision ±${NBSP}${integer.format(fix.accuracy)}${NBSP}m${heading}`;
      toggle.removeAttribute('disabled');
      share.update(fix);
      handlers.onFix(fix);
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

export const NORTH_UP_TEXT = 'Nord en haut.';
export const COMPASS_REFUSED_TEXT = 'Boussole refusée ou absente : nord en haut.';

/**
 * Bouton « Boussole » : la carte tourne avec le téléphone. L'accès se demande au clic (exigé
 * par l'iPhone) ; un second clic remet le nord en haut. `onTurn` reçoit le cap, en degrés entiers.
 */
function compassControl(compass: Compass, onTurn: (heading: number) => void) {
  const button = h('button', { type: 'button', class: 'button', 'aria-pressed': 'false', 'data-testid': 'carte-compass' }, 'Boussole');
  const status = h('p', { class: 'label', 'data-testid': 'carte-compass-status' }, NORTH_UP_TEXT);
  let stopWatch: (() => void) | null = null;
  let last = 0;
  const stop = (): void => {
    stopWatch?.();
    stopWatch = null;
  };
  button.addEventListener('click', () => {
    if (stopWatch) {
      stop();
      button.setAttribute('aria-pressed', 'false');
      status.textContent = NORTH_UP_TEXT;
      onTurn(0);
      return;
    }
    void compass.request().then((granted) => {
      if (!granted) {
        status.textContent = COMPASS_REFUSED_TEXT;
        return;
      }
      button.setAttribute('aria-pressed', 'true');
      status.textContent = 'Boussole : en attente du capteur…';
      stopWatch = compass.watch((heading) => {
        const rounded = Math.round(heading) % 360;
        if (rounded === last && status.dataset.heading) return;
        last = rounded;
        status.dataset.heading = String(rounded);
        status.textContent = `Boussole : cap ${rounded}°`;
        onTurn(rounded);
      });
    });
  });
  return { element: h('div', { class: 'carte__tools' }, button, status), stop };
}

/** Le vrai relief chargé et le relevé autour duquel il l'a été. */
interface RealSource extends MapSource {
  readonly origin: Fix;
}

export type ReliefLoader = (origin: GeoPoint, bounds: Bounds) => Promise<Elevation>;

const REAL_BOUNDS: Bounds = { minX: -REAL_HALF_KM, maxX: REAL_HALF_KM, minZ: -REAL_HALF_KM, maxZ: REAL_HALF_KM };

export const SOURCE_TEXT = {
  waiting: 'Carte du Namib en attendant le GPS.',
  loading: 'Chargement du vrai relief autour de vous…',
  real: 'Vrai relief autour de vous.',
  failed: 'Vrai relief indisponible (pas de réseau ?) : carte du Namib.',
  simulation: 'Simulation : désert du Namib.',
} as const;

export function carteScreen(watch: GeoWatch, relief: ReliefLoader = loadRelief, compass: Compass = browserCompass): UiScreen {
  return {
    id: 'carte',
    label: 'Carte',
    order: 60,
    mount(root, { mission, now, store }) {
      const dunes = createDunes();
      const track = buildTrack(mission.camp.position, mission.gpsTrace, dunes);
      const namib: MapSource = {
        elevation: dunes,
        bounds: boundsOf(track.points, MAP_MARGIN_KM),
        path: track.points,
        camp: true,
        caption: `${mission.camp.name} · ${formatCoordinate(mission.camp.position)}`,
      };
      const end = Math.round(track.durationMin);

      const figure = h('figure', { class: 'carte__map' });
      const north = h('span', { class: 'carte__north', 'aria-hidden': 'true', 'data-testid': 'carte-north' }, 'N');
      const sourceStatus = h('p', { class: 'label carte__source', role: 'status', 'data-testid': 'carte-source' }, SOURCE_TEXT.waiting);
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
      const use3D = canShow3D(document.createElement('canvas'));
      let drawing: MapDrawing | undefined;
      let shown: MapSource | undefined;
      let disposed = false;
      let last: Fix | null = null;
      let simulation: Fix | null = null;
      let real: RealSource | null = null;
      let loading = false;
      let failed = false;
      let heading = 0;

      /** Position suivie : réelle sur le vrai relief, simulée sur le Namib, sinon aucune (rejeu). */
      const followed = (): Placement | null => {
        if (!last) return null;
        if (shown === real && real) {
          const position = toLocal(real.origin, last);
          return { position, altitude: real.elevation(position) };
        }
        if (shown !== namib || !simulation) return null;
        const position = clampTo(namib.bounds, toLocal(simulation, last));
        return { position, altitude: dunes(position) };
      };

      const placeMarker = (): void => {
        const here = followed();
        north.style.transform = here && heading ? `rotate(${-heading}deg)` : '';
        if (here) drawing?.place(here, heading);
        else {
          const state = stateAt(track, Number(slider.value));
          if (state) drawing?.place(state);
        }
      };

      const update = (): void => {
        const state = stateAt(track, Number(slider.value));
        if (state) {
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
        }
        placeMarker();
      };

      const show = (next: MapSource): void => {
        if (next === shown) return;
        shown = next;
        drawing?.dispose();
        drawing = undefined;
        const done = (view: MapDrawing): void => {
          if (disposed || shown !== next) {
            view.dispose();
            return;
          }
          drawing = view;
          figure.replaceChildren(view.element, north, h('figcaption', { class: 'label' }, `${next.caption} · ${view.legend}`));
          placeMarker();
        };
        if (!use3D) {
          done(draw2D(next));
          return;
        }
        figure.replaceChildren(h('p', { class: 'label' }, 'Chargement du relief…'));
        const canvas = h('canvas', { class: 'carte__canvas', 'data-testid': 'carte-3d' });
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', next.camp ? 'Carte en 3D : relief des dunes, trace du raid et position' : 'Carte en 3D : relief autour de vous et position');
        draw3D(canvas, next)
          .then(done)
          .catch(() => {
            if (!disposed && shown === next) done(draw2D(next));
          });
      };

      /** Choisit la carte : le Namib en simulation ou faute de vrai relief, sinon le vrai relief. */
      const choose = (): void => {
        if (simulation) sourceStatus.textContent = SOURCE_TEXT.simulation;
        else if (real) sourceStatus.textContent = SOURCE_TEXT.real;
        else if (loading) sourceStatus.textContent = SOURCE_TEXT.loading;
        else sourceStatus.textContent = failed ? SOURCE_TEXT.failed : SOURCE_TEXT.waiting;
        show(!simulation && real ? real : namib);
        placeMarker();
      };

      /** Charge le vrai relief autour du relevé, une fois, puis à nouveau quand on s'éloigne du centre. */
      const loadAround = (fix: Fix): void => {
        if (loading || failed) return;
        if (real) {
          const { x, z } = toLocal(real.origin, fix);
          if (Math.max(Math.abs(x), Math.abs(z)) < RECENTER_KM) return;
        }
        loading = true;
        relief(fix, REAL_BOUNDS)
          .then((elevation) => {
            real = { elevation, bounds: REAL_BOUNDS, path: [], camp: false, caption: 'Autour de vous', origin: fix };
          })
          .catch(() => {
            failed = true;
          })
          .finally(() => {
            loading = false;
            if (!disposed) choose();
          });
      };

      const position = positionCard(
        watch,
        { store, now },
        {
          onFix(fix) {
            last = fix;
            if (!simulation) loadAround(fix);
            choose();
          },
          onSimulate(on) {
            simulation = on ? last : null;
            failed = false;
            if (!on && last) loadAround(last);
            choose();
          },
        },
      );
      const turning = compassControl(compass, (next) => {
        heading = next;
        placeMarker();
      });

      slider.addEventListener('input', update);
      choose();

      root.append(
        position.element,
        weatherLine(mission, localHour(now())),
        sourceStatus,
        figure,
        turning.element,
        h('p', { class: 'label', 'data-detail': '' }, 'Le vrai relief vient de tuiles d’altitude publiques (AWS) : votre zone, à quelques km près, leur est demandée.'),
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
        turning.stop();
        drawing?.dispose();
      };
    },
  };
}

export const screen: UiScreen = carteScreen(browserGeo);
