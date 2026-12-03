/**
 * La scène du cockpit 3D (D-031) : la cabine vue du siège, le tableau de bord et ses instruments,
 * le Namib derrière le pare-brise. Seul module de `cockpit3d/` qui dessine : il assemble les pièces
 * de `build.ts`, la cabine de `cabin.ts`, la caméra de `rig.ts`, le ciel de `cockpit/sky.ts` et les
 * dunes de `map/terrain.ts`. Le moteur WebGL, la boucle et le dessin des faces sont injectés
 * (`mountStage`) : le test les remplace, `createStage` branche les vrais.
 */
import {
  BackSide,
  CanvasTexture,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Fog,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  BoxGeometry,
  BufferGeometry,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  Raycaster,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
  type Object3D,
} from 'three';
import { animationLoop, starPositions, type FrameLoop } from '../cockpit/scenery';
import { skyAt, type SkyState } from '../cockpit/sky';
import { webglRenderer, type MapRenderer, type RendererFactory } from '../map/scene';
import { createDunes, gridTriangles, gridVertices, heightGrid, toScene, type Bounds } from '../map/terrain';
import { buildInstrument, type BuiltInstrument, type FacePainter, type PartTag } from './build';
import { CABIN, DASH_MOUNT, EYE, HOME_TARGET } from './cabin';
import type { DisplaySlot, InstrumentPose, Stage, StageFactory, StageOptions, Vec3 } from './contract';
import { drawFace, faceFrame } from './face';
import { aimAt, goalView, settled, stepView, type Aim, type View } from './rig';

/** Pixels CSS par mètre d'écran encastré : l'élément HTML d'un écran mesure `size × 1000` px. */
export const DISPLAY_PIXELS_PER_METER = 1000;

const FIELD_OF_VIEW = 62;
const NEAR = 0.03;
const FAR = 4000;
const HOME: View = { eye: EYE, target: HOME_TARGET };
/** Un pas de temps trop long (onglet revenu) ne doit pas téléporter la caméra. */
const MAX_STEP_SECONDS = 0.1;

/** Le désert de `terrain.ts` est en kilomètres de carte : on l'agrandit en mètres de cabine. */
const WORLD_SCALE = 120;
/** Les dunes vues du sol sont moins exagérées que sur la carte : des croupes, pas des pointes. */
const DUNE_RELIEF = 0.4;
const DUNES_BOUNDS: Bounds = { minX: -16, maxX: 16, minZ: -18, maxZ: 6 };
const DUNES_COLUMNS = 128;
const DUNES_ROWS = 96;
/** Hauteur du sable sous le véhicule, dans la cabine (le plancher est à 0). */
const GROUND_LEVEL = -8;
const FOG_NEAR = 120;
const FOG_FAR = 2000;
const SKY_RADIUS = 3000;
const STAR_RADIUS = 2800;
const STAR_COUNT = 600;
const STARS_SEED = 2026;
const SUN_DISTANCE = 2600;
const SUN_RADIUS = 45;
const CABIN_FILL = 0.7;
const CABIN_FILL_COLOR = '#ffe2bf';

/** Le moteur de rendu, remplaçable par un double dans les tests (celui de la carte suffit). */
export type StageRenderer = MapRenderer;

export interface StageDeps {
  /** Lève une erreur sans WebGL. */
  readonly createRenderer: RendererFactory;
  readonly loop: FrameLoop;
  readonly paintFace: FacePainter;
}

/** Heure locale décimale d'un instant (14,5 = 14 h 30). */
export function localHour(timeMs: number): number {
  const date = new Date(timeMs);
  return date.getHours() + date.getMinutes() / 60;
}

type Point = readonly [x: number, y: number];
export type Quad = readonly [Point, Point, Point, Point];

/**
 * Homographie (matrice 4 × 4, colonnes à la suite comme `matrix3d`) qui envoie le rectangle
 * `width` × `height` (coins haut gauche, haut droit, bas droit, bas gauche) sur le quadrilatère `quad`.
 */
export function homography(width: number, height: number, quad: Quad): number[] {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = quad;
  const sx = x0 - x1 + x2 - x3;
  const sy = y0 - y1 + y2 - y3;
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = det === 0 ? 0 : (sx * dy2 - dx2 * sy) / det;
  const h = det === 0 ? 0 : (dx1 * sy - sx * dy1) / det;
  const a = x1 - x0 + g * x1;
  const b = x3 - x0 + h * x3;
  const d = y1 - y0 + g * y1;
  const e = y3 - y0 + h * y3;
  // Carré unité → quadrilatère, précédé de la mise à l'échelle du rectangle vers le carré unité.
  return [a / width, d / width, 0, g / width, b / height, e / height, 0, h / height, 0, 0, 1, 0, x0, y0, 0, 1];
}

/** Transformation qui fait disparaître un écran (derrière la caméra). */
const HIDDEN_MATRIX = 'matrix3d(0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,1)';

export function cssMatrix(values: readonly number[]): string {
  return values.every(Number.isFinite) ? `matrix3d(${values.join(',')})` : HIDDEN_MATRIX;
}

/** Dessine les faces imprimées au canevas du document. */
export function canvasFacePainter(doc: Document): FacePainter {
  return (marks, background, aspect) => {
    const frame = faceFrame(aspect);
    const canvas = doc.createElement('canvas');
    canvas.width = frame.width;
    canvas.height = frame.height;
    const context = canvas.getContext('2d');
    if (context) drawFace(context, frame, background, marks);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    return texture;
  };
}

/** Dégradé du ciel et halo du soleil, calculés au pixel : un dôme lisse, sans bandes de facettes. */
const SKY_VERTEX = `
varying vec3 vDirection;
void main() {
  vDirection = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const SKY_FRAGMENT = `
uniform vec3 horizon;
uniform vec3 zenith;
uniform vec3 haze;
uniform vec3 sunColor;
uniform vec3 sunDirection;
varying vec3 vDirection;
void main() {
  vec3 direction = normalize(vDirection);
  float height = max(direction.y, 0.0);
  vec3 color = mix(horizon, zenith, pow(height, 0.5));
  color = mix(haze, color, smoothstep(-0.02, 0.04, direction.y));
  float facing = max(dot(direction, normalize(sunDirection)), 0.0);
  color += sunColor * (0.5 * pow(facing, 220.0) + 0.18 * pow(facing, 12.0));
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}`;

interface World {
  readonly objects: readonly Object3D[];
  applySky(sky: SkyState): void;
  dispose(): void;
}

/** Le Namib dehors : dunes, ciel, soleil, étoiles et lumières, d'après l'heure. */
function createWorld(scene: Scene): World {
  const disposables: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const elevation = createDunes();
  const grid = heightGrid(elevation, DUNES_BOUNDS, DUNES_COLUMNS, DUNES_ROWS);
  const ground = own(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(gridVertices(grid), 3)));
  ground.setIndex(gridTriangles(DUNES_COLUMNS, DUNES_ROWS));
  ground.computeVertexNormals();
  const sand = own(new MeshStandardMaterial({ roughness: 1, metalness: 0 }));
  // Le sable sous le véhicule se pose à `GROUND_LEVEL` ; le relief garde sa forme, aplati.
  const below = toScene({ x: 0, z: 0 }, elevation({ x: 0, z: 0 }), grid.minAltitude)[1];
  const dunes = new Group();
  dunes.scale.set(WORLD_SCALE, WORLD_SCALE * DUNE_RELIEF, WORLD_SCALE);
  dunes.position.set(0, GROUND_LEVEL - below * WORLD_SCALE * DUNE_RELIEF, 0);
  dunes.add(new Mesh(ground, sand));

  const uniforms = {
    horizon: { value: new Color() },
    zenith: { value: new Color() },
    haze: { value: new Color() },
    sunColor: { value: new Color() },
    sunDirection: { value: new Vector3(0, 1, 0) },
  };
  const dome = new Mesh(
    own(new SphereGeometry(SKY_RADIUS, 32, 16)),
    own(
      new ShaderMaterial({
        uniforms,
        vertexShader: SKY_VERTEX,
        fragmentShader: SKY_FRAGMENT,
        side: BackSide,
        depthWrite: false,
        fog: false,
      }),
    ),
  );
  dome.renderOrder = -1;

  const starMaterial = own(
    new PointsMaterial({ color: new Color('#ffffff'), size: 2, sizeAttenuation: false, transparent: true, fog: false }),
  );
  const stars = new Points(
    own(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(starPositions(STARS_SEED, STAR_COUNT, STAR_RADIUS), 3))),
    starMaterial,
  );
  const sunMaterial = own(new MeshBasicMaterial({ color: new Color('#ffffff'), fog: false }));
  const sun = new Mesh(own(new SphereGeometry(SUN_RADIUS, 16, 12)), sunMaterial);
  const sunLight = new DirectionalLight(new Color('#ffffff'), 1);
  const skyLight = new HemisphereLight(new Color('#ffffff'), new Color('#ffffff'), 1);
  const fog = new Fog('#ffffff', FOG_NEAR, FOG_FAR);
  scene.fog = fog;

  return {
    objects: [dome, stars, sun, dunes, sunLight, skyLight],
    applySky(sky) {
      uniforms.horizon.value.set(sky.horizon);
      uniforms.zenith.value.set(sky.zenith);
      uniforms.haze.value.set(sky.haze);
      uniforms.sunColor.value.set(sky.sunColor);
      uniforms.sunDirection.value.set(...sky.sunDirection);
      fog.color.set(sky.haze);
      sand.color.set(sky.sand);
      sunMaterial.color.set(sky.sunColor);
      const [x, y, z] = sky.sunDirection;
      sun.position.set(x * SUN_DISTANCE, y * SUN_DISTANCE, z * SUN_DISTANCE);
      sun.visible = sky.sunDirection[1] > -0.05;
      sunLight.color.set(sky.sunColor);
      sunLight.intensity = sky.sunIntensity;
      sunLight.position.set(...sky.lightDirection);
      skyLight.color.set(sky.ambientColor);
      skyLight.groundColor.set(sky.sand);
      skyLight.intensity = sky.ambientIntensity;
      starMaterial.opacity = sky.stars;
      stars.visible = sky.stars > 0.01;
    },
    dispose() {
      for (const item of disposables) item.dispose();
    },
  };
}

/** Le cadre d'un écran encastré : un fond sombre derrière le HTML, et le repère de ses coins. */
function createDisplay(slot: DisplaySlot, geometries: BoxGeometry[], material: MeshStandardMaterial) {
  const [width, height] = slot.size;
  const anchor = new Group();
  anchor.position.set(...slot.position);
  anchor.rotation.set(...(slot.rotation ?? [0, 0, 0]));
  const bezel = new BoxGeometry(width + 0.02, height + 0.02, 0.012);
  geometries.push(bezel);
  const back = new Mesh(bezel, material);
  back.position.set(0, 0, -0.007);
  anchor.add(back);
  // Coins dans l'ordre de `homography` : haut gauche, haut droit, bas droit, bas gauche.
  const corners: Vec3[] = [
    [-width / 2, height / 2, 0],
    [width / 2, height / 2, 0],
    [width / 2, -height / 2, 0],
    [-width / 2, -height / 2, 0],
  ];
  return { slot, anchor, corners };
}

/** `renderer.dispose()` garde le contexte WebGL ; le navigateur en limite le nombre. */
function releaseContext(canvas: HTMLCanvasElement): void {
  const context = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
  context?.getExtension('WEBGL_lose_context')?.loseContext();
}

export function mountStage(options: StageOptions, deps: StageDeps): Stage | null {
  const { host, now, reducedMotion, onPress, onDisplayMove } = options;
  const doc = host.ownerDocument;
  const canvas = doc.createElement('canvas');
  let renderer: StageRenderer;
  try {
    renderer = deps.createRenderer(canvas);
  } catch {
    return null;
  }
  canvas.className = 'cockpit3d';
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none';
  canvas.setAttribute('aria-hidden', 'true');
  host.prepend(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, NEAR, FAR);
  const world = createWorld(scene);

  const dash = new Group();
  dash.position.set(...DASH_MOUNT.position);
  dash.rotation.set(...DASH_MOUNT.rotation);
  const cabin = CABIN.map((piece) => buildInstrument(piece, deps.paintFace));
  const instruments = new Map<string, BuiltInstrument>(
    options.instruments.map((spec) => [spec.id, buildInstrument(spec, deps.paintFace)]),
  );
  const bezels: BoxGeometry[] = [];
  const bezelMaterial = new MeshStandardMaterial({ color: new Color('#0b0c0d'), roughness: 0.6, metalness: 0 });
  const displays = options.displays.map((slot) => createDisplay(slot, bezels, bezelMaterial));
  for (const built of [...cabin, ...instruments.values()]) dash.add(built.root);
  for (const display of displays) dash.add(display.anchor);
  // Lumière d'appoint venue de derrière le siège : le soleil est devant, la planche serait à contre-jour.
  const fill = new DirectionalLight(new Color(CABIN_FILL_COLOR), CABIN_FILL);
  fill.position.set(0, 2.2, 1.6);
  scene.add(...world.objects, dash, camera, fill);

  // Le verre ne se vise pas : un clic sur la vitre d'un cadran vise ce qu'il y a derrière.
  const pickable = [...cabin, ...instruments.values()].flatMap((built) =>
    [...built.parts.values()].filter((part) => part.spec.material.finish !== 'glass').map((part) => part.mesh),
  );
  const raycaster = new Raycaster();

  let width = 0;
  let height = 0;
  let aim: Aim = aimAt(0, 0, reducedMotion);
  let focus: Vec3 | null = null;
  let view: View = HOME;
  let dirty = true;
  let shownMinute = Number.NaN;
  let lastFrame: number | null = null;

  const placeCamera = (): void => {
    camera.position.set(...view.eye);
    camera.lookAt(...view.target);
    camera.updateMatrixWorld();
  };

  const moveDisplays = (): void => {
    for (const { slot, anchor, corners } of displays) {
      const quad = corners.map((corner): Point => {
        const point = new Vector3(...corner).applyMatrix4(anchor.matrixWorld).project(camera);
        // Un coin derrière la caméra rend la projection fausse : l'écran disparaît.
        return point.z > 1 ? [Number.NaN, Number.NaN] : [(point.x + 1) * width * 0.5, (1 - point.y) * height * 0.5];
      }) as unknown as Quad;
      const pixels = slot.size.map((size) => size * DISPLAY_PIXELS_PER_METER);
      onDisplayMove(slot.id, cssMatrix(homography(pixels[0] as number, pixels[1] as number, quad)));
    }
  };

  const frame = (timeMs: number): void => {
    const seconds = lastFrame === null ? 0 : Math.min(MAX_STEP_SECONDS, (timeMs - lastFrame) / 1000);
    lastFrame = timeMs;
    if (width === 0 || height === 0) return;
    const hour = localHour(now());
    const minute = Math.round(hour * 60);
    if (minute !== shownMinute) {
      world.applySky(skyAt(hour));
      shownMinute = minute;
      dirty = true;
    }
    const goal = goalView(HOME, aim, focus);
    const moving = !settled(view, goal);
    if (moving) view = stepView(view, goal, seconds, reducedMotion);
    if (!moving && !dirty) return;
    placeCamera();
    scene.updateMatrixWorld();
    moveDisplays();
    renderer.render(scene, camera);
    dirty = false;
  };

  /** Coordonnées normalisées (-1 à 1, `y` vers le haut) d'un évènement de pointeur. */
  const pointer = (event: MouseEvent): Vector2 => {
    const rect = canvas.getBoundingClientRect();
    return new Vector2(
      ((event.clientX - rect.left) / (rect.width || 1)) * 2 - 1,
      -((event.clientY - rect.top) / (rect.height || 1)) * 2 + 1,
    );
  };
  const pick = (event: MouseEvent): PartTag | null => {
    raycaster.setFromCamera(pointer(event), camera);
    const hit = raycaster.intersectObjects(pickable, false).find(({ object }) => object.visible);
    return hit ? (hit.object.userData as unknown as PartTag) : null;
  };
  const onMove = (event: PointerEvent): void => {
    const at = pointer(event);
    aim = aimAt(at.x, at.y, reducedMotion);
    canvas.style.cursor = pick(event)?.control ? 'pointer' : '';
  };
  const onLeave = (): void => {
    aim = aimAt(0, 0, reducedMotion);
    canvas.style.cursor = '';
  };
  const onClick = (event: MouseEvent): void => {
    const tag = pick(event);
    if (tag?.control) onPress(tag.instrument, tag.control);
  };

  const measure = (): void => {
    width = host.clientWidth;
    height = host.clientHeight;
    if (width === 0 || height === 0) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    dirty = true;
  };

  let stop: (() => void) | null = null;
  const sync = (): void => {
    if (doc.hidden && stop) {
      stop();
      stop = null;
      lastFrame = null;
    } else if (!doc.hidden && !stop) {
      stop = deps.loop(frame);
    }
  };

  const observer = new ResizeObserver(measure);
  observer.observe(host);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('click', onClick);
  doc.addEventListener('visibilitychange', sync);
  placeCamera();
  measure();
  sync();

  return {
    setPose(id: string, pose: InstrumentPose) {
      instruments.get(id)?.pose(pose);
      dirty = true;
    },
    highlight(id, control) {
      const target = control === undefined ? {} : { control };
      for (const [key, built] of instruments) built.highlight(key === id ? target : null);
      dirty = true;
    },
    lookAt(target) {
      const anchor =
        instruments.get(target ?? '')?.root ?? displays.find((display) => display.slot.id === target)?.anchor;
      if (!anchor) {
        focus = null;
        return;
      }
      scene.updateMatrixWorld();
      const point = anchor.getWorldPosition(new Vector3());
      focus = [point.x, point.y, point.z];
    },
    destroy() {
      stop?.();
      stop = null;
      observer.disconnect();
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('click', onClick);
      doc.removeEventListener('visibilitychange', sync);
      for (const built of [...cabin, ...instruments.values()]) built.dispose();
      for (const geometry of bezels) geometry.dispose();
      bezelMaterial.dispose();
      world.dispose();
      renderer.dispose();
      releaseContext(canvas);
      canvas.remove();
    },
  };
}

/** La scène réelle : WebGL, `requestAnimationFrame` et faces dessinées au canevas. */
export const createStage: StageFactory = (options) =>
  mountStage(options, {
    createRenderer: webglRenderer,
    loop: animationLoop,
    paintFace: canvasFacePainter(options.host.ownerDocument),
  });
