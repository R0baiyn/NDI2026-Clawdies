/**
 * Décor 3D du poste de pilotage : le Namib vu à travers le pare-brise (D-030).
 * Dunes de `terrain.ts`, ciel et lumière de `sky.ts`, étoiles à graine fixe, montants du pare-brise.
 * Chargé à la demande (`import()`), jamais sur téléphone. Le rendu WebGL passe par la fabrique injectée
 * (`createRenderer`), comme `map/scene.ts` : le reste est testé avec un moteur factice.
 */
import {
  AmbientLight,
  BackSide,
  BoxGeometry,
  BufferGeometry,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Fog,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  Scene,
  SphereGeometry,
} from 'three';
import { webglRenderer, type MapRenderer, type RendererFactory } from '../map/scene';
import { createDunes, gridTriangles, gridVertices, heightGrid, seededRng, toScene, type Bounds } from '../map/terrain';
import '../styles/scenery.css';
import { skyAt, type SkyState, type Vector3 } from './sky';

/** Graine des étoiles : le même ciel étoilé à chaque visite. */
export const STARS_SEED = 2026;

const DUNES_BOUNDS: Bounds = { minX: -16, maxX: 16, minZ: -16, maxZ: 3 };
const DUNES_COLUMNS = 128;
const DUNES_ROWS = 96;
/** Du plus sombre (creux) au plus clair (crête) : relief lu par la couleur des sommets. */
const SHADE_TROUGH = 0.7;
const SHADE_CREST = 1;

/** Les dunes du poste sont moins exagérées que celles de la carte : des croupes, pas des pointes. */
const DUNE_RELIEF = 0.65;
const EYE_HEIGHT = 0.15;
const LOOK_DISTANCE = 8;
/** Légère inclinaison vers le haut : plus de ciel, l'horizon sous le tiers haut de l'image. */
const LOOK_RISE = 0.9;
const FIELD_OF_VIEW = 55;
const FOG_NEAR = 1.5;
const FOG_FAR = 16;

const SKY_RADIUS = 40;
const STAR_RADIUS = 35;
const STAR_COUNT = 450;
const SUN_DISTANCE = 30;
const SUN_RADIUS = 1.6;
/** Rotation du champ d'étoiles, en radians par seconde. */
const STAR_SPIN = 0.003;

/** Profondeur des montants dans le repère de la caméra, et leur épaisseur. */
const PILLAR_DEPTH = 0.4;
const PILLAR_THICKNESS = 0.02;
const PILLAR_TILT = 0.12;

/** Au plus une image toutes les 33 ms (≈ 30 par seconde) : un décor de fond n'a pas besoin de plus. */
const MIN_FRAME_MS = 33;

export interface Sway {
  readonly x: number;
  readonly y: number;
  readonly yaw: number;
  readonly pitch: number;
}

/** Léger roulis du poste : quelques sinusoïdes lentes, en unités de scène (km) et en radians. */
export function cameraSway(seconds: number, motion: number): Sway {
  return {
    x: 0.015 * Math.sin(seconds * 0.23) * motion,
    y: 0.006 * Math.sin(seconds * 0.41 + 1) * motion,
    yaw: 0.02 * Math.sin(seconds * 0.17) * motion,
    pitch: 0.008 * Math.sin(seconds * 0.29 + 2) * motion,
  };
}

/** Étoiles réparties sur la demi-sphère du ciel (x, y, z à plat), à graine fixe. */
export function starPositions(seed: number, count: number, radius: number): number[] {
  const rng = seededRng(seed);
  return Array.from({ length: count }, () => {
    const height = 0.04 + rng() * 0.96;
    const angle = rng() * 2 * Math.PI;
    const flat = Math.sqrt(1 - height * height);
    return [flat * Math.cos(angle) * radius, height * radius, flat * Math.sin(angle) * radius];
  }).flat();
}

export interface SceneryView {
  /** Couleurs, lumière, soleil et étoiles du ciel donné. */
  applySky(sky: SkyState): void;
  resize(width: number, height: number): void;
  /** Dessine une image ; `motion` de 0 (image fixe) à 1 règle le roulis et la rotation des étoiles. */
  draw(seconds: number, motion: number): void;
  dispose(): void;
}

/** Abaisse la hauteur (y) de sommets à plat : l'échelle verticale propre au décor. */
const flattened = (vertices: readonly number[]): number[] =>
  vertices.map((value, index) => (index % 3 === 1 ? value * DUNE_RELIEF : value));

const scaled = (direction: Vector3, length: number): Vector3 => [
  direction[0] * length,
  direction[1] * length,
  direction[2] * length,
];

function terrainShades(altitudes: readonly number[], min: number, max: number): number[] {
  return altitudes.flatMap((altitude) => {
    const shade = SHADE_TROUGH + (SHADE_CREST - SHADE_TROUGH) * ((altitude - min) / (max - min));
    return [shade, shade, shade];
  });
}

/** Dôme du ciel : dégradé horizon → zénith porté par la couleur des sommets, recalculé selon l'heure. */
function createDome() {
  const geometry = new SphereGeometry(SKY_RADIUS, 24, 16);
  const positions = geometry.getAttribute('position')?.array ?? new Float32Array();
  const heights = Array.from({ length: positions.length / 3 }, (_, vertex) =>
    Math.max(0, (positions[vertex * 3 + 1] as number) / SKY_RADIUS),
  );
  const colors = new Float32BufferAttribute(new Float32Array(heights.length * 3), 3);
  geometry.setAttribute('color', colors);
  const material = new MeshBasicMaterial({
    vertexColors: true,
    side: BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new Mesh(geometry, material);
  mesh.renderOrder = -1;

  const paint = ({ horizon, zenith }: SkyState): void => {
    const low = new Color(horizon);
    const high = new Color(zenith);
    heights.forEach((height, vertex) => {
      // Le bleu monte vite au-dessus de l'horizon : une bande de brume fine, un ciel profond.
      const t = Math.pow(height, 0.55);
      colors.array[vertex * 3] = low.r + (high.r - low.r) * t;
      colors.array[vertex * 3 + 1] = low.g + (high.g - low.g) * t;
      colors.array[vertex * 3 + 2] = low.b + (high.b - low.b) * t;
    });
    colors.needsUpdate = true;
  };
  return { mesh, geometry, material, paint };
}

/** Montants du pare-brise, collés à la caméra : le décor tremble derrière eux. */
function createPillars(camera: PerspectiveCamera) {
  const halfHeight = PILLAR_DEPTH * Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
  const material = new MeshBasicMaterial({
    color: new Color('#0d0b09'),
    fog: false,
  });
  const post = new BoxGeometry(PILLAR_THICKNESS, halfHeight * 3, 0.01);
  const header = new BoxGeometry(halfHeight * 16, PILLAR_THICKNESS * 0.8, 0.01);
  const left = new Mesh(post, material);
  const right = new Mesh(post, material);
  const top = new Mesh(header, material);
  left.rotation.set(0, 0, -PILLAR_TILT);
  right.rotation.set(0, 0, PILLAR_TILT);
  top.position.set(0, halfHeight, -PILLAR_DEPTH);
  camera.add(left, right, top);

  const layout = (aspect: number): void => {
    const edge = halfHeight * aspect - PILLAR_THICKNESS * 0.6;
    left.position.set(-edge, 0, -PILLAR_DEPTH);
    right.position.set(edge, 0, -PILLAR_DEPTH);
  };
  return { layout, geometries: [post, header], material };
}

export function createSceneryView(renderer: MapRenderer, seed: number = STARS_SEED): SceneryView {
  const scene = new Scene();
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.05, 100);
  const disposables: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Dunes : couleur propre des sommets (ombrage du relief), teinte du sable donnée par la matière.
  const elevation = createDunes();
  const grid = heightGrid(elevation, DUNES_BOUNDS, DUNES_COLUMNS, DUNES_ROWS);
  const ground = own(
    new BufferGeometry().setAttribute('position', new Float32BufferAttribute(flattened(gridVertices(grid)), 3)),
  );
  ground.setIndex(gridTriangles(DUNES_COLUMNS, DUNES_ROWS));
  ground.setAttribute(
    'color',
    new Float32BufferAttribute(terrainShades(grid.altitudes, grid.minAltitude, grid.maxAltitude), 3),
  );
  ground.computeVertexNormals();
  const sand = own(new MeshLambertMaterial({ vertexColors: true }));

  const dome = createDome();
  own(dome.geometry);
  own(dome.material);

  const starShape = own(
    new BufferGeometry().setAttribute(
      'position',
      new Float32BufferAttribute(starPositions(seed, STAR_COUNT, STAR_RADIUS), 3),
    ),
  );
  const starMaterial = own(
    new PointsMaterial({
      color: new Color('#ffffff'),
      size: 2.5,
      sizeAttenuation: false,
      transparent: true,
      fog: false,
      depthWrite: false,
    }),
  );
  const stars = new Points(starShape, starMaterial);

  const sunShape = own(new SphereGeometry(SUN_RADIUS, 16, 12));
  const sunMaterial = own(new MeshBasicMaterial({ color: new Color('#ffffff'), fog: false }));
  const sunDisc = new Mesh(sunShape, sunMaterial);
  const sunLight = new DirectionalLight(new Color('#ffffff'), 1);
  const ambient = new AmbientLight(new Color('#ffffff'), 0.5);

  const pillars = createPillars(camera);
  pillars.geometries.forEach(own);
  own(pillars.material);

  scene.add(dome.mesh, new Mesh(ground, sand), stars, sunDisc, sunLight, ambient, camera);
  scene.fog = new Fog('#ffffff', FOG_NEAR, FOG_FAR);

  // L'œil du pilote : au-dessus du sable, au centre du relief, le regard vers le nord.
  const origin = { x: 0, z: 0 };
  const eye = toScene(origin, elevation(origin), grid.minAltitude);
  eye[1] = eye[1] * DUNE_RELIEF + EYE_HEIGHT;

  return {
    applySky(sky) {
      const fog = scene.fog as Fog;
      fog.color.set(sky.haze);
      sand.color.set(sky.sand);
      sunMaterial.color.set(sky.sunColor);
      sunLight.color.set(sky.sunColor);
      sunLight.intensity = sky.sunIntensity;
      ambient.color.set(sky.ambientColor);
      ambient.intensity = sky.ambientIntensity;
      const [lx, ly, lz] = scaled(sky.lightDirection, 10);
      sunLight.position.set(lx, ly, lz);
      const [sx, sy, sz] = scaled(sky.sunDirection, SUN_DISTANCE);
      sunDisc.position.set(sx, sy, sz);
      sunDisc.visible = sky.sunDirection[1] > -0.1;
      starMaterial.opacity = sky.stars;
      stars.visible = sky.stars > 0.01;
      dome.paint(sky);
    },
    resize(width, height) {
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      pillars.layout(camera.aspect);
    },
    draw(seconds, motion) {
      const sway = cameraSway(seconds, motion);
      camera.position.set(eye[0] + sway.x, eye[1] + sway.y, eye[2]);
      camera.lookAt(
        eye[0] + sway.x + sway.yaw * LOOK_DISTANCE,
        eye[1] + LOOK_RISE + sway.pitch * LOOK_DISTANCE,
        eye[2] - LOOK_DISTANCE,
      );
      stars.rotation.set(0, seconds * STAR_SPIN * motion, 0);
      renderer.render(scene, camera);
    },
    dispose() {
      for (const item of disposables) item.dispose();
      renderer.dispose();
    },
  };
}

/** Boucle d'animation : appelle `frame` avec l'heure (ms) à chaque image ; rend l'arrêt. */
export type FrameLoop = (frame: (timeMs: number) => void) => () => void;

export const animationLoop: FrameLoop = (frame) => {
  let id = requestAnimationFrame(function tick(time) {
    frame(time);
    id = requestAnimationFrame(tick);
  });
  return () => cancelAnimationFrame(id);
};

const prefersReducedMotion = (): boolean =>
  globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

export interface SceneryOptions {
  /** Heure locale décimale (14,5 = 14 h 30), lue à chaque image : le ciel suit l'heure du désert. */
  readonly hour: () => number;
  /** Intensité du mouvement de caméra, de 0 (aucun) à 1 (défaut). */
  readonly motion?: number;
  readonly createRenderer?: RendererFactory;
  readonly loop?: FrameLoop;
  readonly reducedMotion?: () => boolean;
}

const nothing = (): void => undefined;

/** `renderer.dispose()` garde le contexte WebGL : chaque bascule de coque en laisserait un de plus (le navigateur en limite le nombre). */
function releaseContext(canvas: HTMLCanvasElement): void {
  const context = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
  context?.getExtension('WEBGL_lose_context')?.loseContext();
}

/**
 * Monte le décor dans `host` (l'emplacement doit être positionné et dimensionné par la coque).
 * Rend le nettoyage. Sans WebGL : rien n'est monté, le repli CSS de l'emplacement reste visible.
 */
export function mountScenery(host: HTMLElement, options: SceneryOptions): () => void {
  const {
    hour,
    motion = 1,
    createRenderer = webglRenderer,
    loop = animationLoop,
    reducedMotion = prefersReducedMotion,
  } = options;
  const doc = host.ownerDocument;
  const canvas = doc.createElement('canvas');
  let renderer: MapRenderer;
  try {
    renderer = createRenderer(canvas);
  } catch {
    return nothing;
  }
  canvas.className = 'scenery';
  canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);
  const view = createSceneryView(renderer);

  let sized = false;
  let shownMinute = Number.NaN;
  let lastFrame = -Infinity;
  let stop: (() => void) | null = null;

  const paint = (timeMs: number, intensity: number): void => {
    if (!sized) return;
    const now = hour();
    const minute = Math.round(now * 60);
    if (minute !== shownMinute) {
      view.applySky(skyAt(now));
      shownMinute = minute;
    }
    view.draw(timeMs / 1000, intensity);
  };
  const frame = (timeMs: number): void => {
    if (timeMs - lastFrame < MIN_FRAME_MS) return;
    lastFrame = timeMs;
    paint(timeMs, motion);
  };
  /** Image fixe : en mouvement réduit, et à chaque retour de l'onglet ou changement de taille. */
  const paintStill = (): void => {
    if (stop === null && !doc.hidden) paint(0, 0);
  };
  const measure = (): void => {
    sized = host.clientWidth > 0 && host.clientHeight > 0;
    if (sized) view.resize(host.clientWidth, host.clientHeight);
  };
  const sync = (): void => {
    const animated = !reducedMotion() && !doc.hidden;
    if (animated && stop === null) stop = loop(frame);
    if (!animated && stop !== null) {
      stop();
      stop = null;
    }
    paintStill();
  };
  const onResize = (): void => {
    measure();
    paintStill();
  };

  const observer = new ResizeObserver(onResize);
  observer.observe(host);
  doc.addEventListener('visibilitychange', sync);
  measure();
  sync();

  return () => {
    stop?.();
    stop = null;
    observer.disconnect();
    doc.removeEventListener('visibilitychange', sync);
    view.dispose();
    releaseContext(canvas);
    canvas.remove();
  };
}
