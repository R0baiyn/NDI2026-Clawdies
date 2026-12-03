/**
 * La scène du cockpit 3D (D-031, D-032) : la cabine vue du siège, le tableau de bord, ses instruments
 * et les écrans de ses appareils dessinés dans la scène, le Namib derrière les vitres. Seul module de `cockpit3d/` qui dessine : il assemble les pièces
 * de `build.ts`, la cabine de `cabin.ts`, la caméra de `rig.ts`, le ciel de `cockpit/sky.ts` et les
 * dunes de `map/terrain.ts`. Le moteur WebGL, la boucle, les faces et les canevas d'écran sont injectés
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
  PlaneGeometry,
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
  type Texture,
} from 'three';
import { animationLoop, starPositions, type FrameLoop } from '../cockpit/scenery';
import { skyAt, type SkyState } from '../cockpit/sky';
import { webglRenderer, type MapRenderer, type RendererFactory } from '../map/scene';
import { createDunes, gridTriangles, gridVertices, heightGrid, toScene, type Bounds } from '../map/terrain';
import { buildInstrument, type BuiltInstrument, type FacePainter, type PartTag } from './build';
import { CABIN, DASH_MOUNT, EYE, HOME_TARGET } from './cabin';
import type { DisplayContent, DisplaySlot, InstrumentPose, Stage, StageFactory, StageOptions, Vec3 } from './contract';
import { drawFace, faceFrame } from './face';
import { aimAt, goalView, settled, stepView, type Aim, type View } from './rig';
import { buttonAt, drawScreen, screenSize, type ButtonRect, type ScreenContext, type ScreenSize } from './screen';

const FIELD_OF_VIEW = 70;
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

/** Le canevas d'un écran d'appareil et sa texture ; `context` vaut `null` sans dessin 2D. */
export interface ScreenSurface {
  readonly context: ScreenContext | null;
  readonly texture: Texture;
}

export type ScreenFactory = (size: ScreenSize) => ScreenSurface;

export interface StageDeps {
  /** Lève une erreur sans WebGL. */
  readonly createRenderer: RendererFactory;
  readonly loop: FrameLoop;
  readonly paintFace: FacePainter;
  readonly createScreen: ScreenFactory;
}

/** Heure locale décimale d'un instant (14,5 = 14 h 30). */
export function localHour(timeMs: number): number {
  const date = new Date(timeMs);
  return date.getHours() + date.getMinutes() / 60;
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

/** Canevas d'écran du document, en texture sRGB. */
export function canvasScreen(doc: Document): ScreenFactory {
  return (size) => {
    const canvas = doc.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    return { context: canvas.getContext('2d'), texture };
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

/** Ce qu'une visée a touché : une pièce d'instrument ou un écran d'appareil, et sa commande éventuelle. */
interface Target {
  readonly target: string;
  readonly control?: string;
}

/** Épaisseur du boîtier d'un appareil, et sa marge autour de l'écran. */
const DEVICE_DEPTH = 0.03;
const DEVICE_MARGIN = 0.016;

/** Un appareil : un boîtier sombre et son écran, dont la face est un canevas redessiné à la demande. */
function createDevice(slot: DisplaySlot, createScreen: ScreenFactory) {
  const [width, height] = slot.size;
  const size = screenSize(width, height);
  const surface = createScreen(size);
  const anchor = new Group();
  anchor.position.set(...slot.position);
  anchor.rotation.set(...(slot.rotation ?? [0, 0, 0]));
  const caseShape = new BoxGeometry(width + 2 * DEVICE_MARGIN, height + 2 * DEVICE_MARGIN, DEVICE_DEPTH);
  const caseMaterial = new MeshStandardMaterial({ color: new Color('#16181a'), roughness: 0.55, metalness: 0.3 });
  const body = new Mesh(caseShape, caseMaterial);
  body.position.set(0, 0, -DEVICE_DEPTH / 2);
  const glassShape = new PlaneGeometry(width, height);
  // L'écran éclaire par lui-même : ni le soleil ni la nuit ne changent sa lecture.
  const glassMaterial = new MeshBasicMaterial({ map: surface.texture, fog: false });
  const glass = new Mesh(glassShape, glassMaterial);
  glass.position.set(0, 0, 0.001);
  glass.userData = { display: slot.id };
  anchor.add(body, glass);

  let shown = '';
  let buttons: readonly ButtonRect[] = [];
  let content: DisplayContent = { title: slot.label, lines: [] };
  let highlight: string | null = null;
  const draw = (): void => {
    const key = JSON.stringify([content, highlight]);
    if (key === shown || !surface.context) return;
    shown = key;
    buttons = drawScreen(surface.context, size, content, highlight);
    surface.texture.needsUpdate = true;
  };
  draw();

  return {
    slot,
    anchor,
    glass,
    /** Vrai si l'image de l'écran a changé. */
    show(next: DisplayContent, nextHighlight: string | null): boolean {
      content = next;
      highlight = nextHighlight;
      const before = shown;
      draw();
      return shown !== before;
    },
    get content(): DisplayContent {
      return content;
    },
    /** Le bouton sous un point de l'écran donné en coordonnées de texture (0 à 1, `v` vers le haut). */
    buttonAt(u: number, v: number): ButtonRect | null {
      return buttonAt(buttons, u * size.width, (1 - v) * size.height);
    },
    dispose(): void {
      for (const item of [caseShape, caseMaterial, glassShape, glassMaterial, surface.texture]) item.dispose();
    },
  };
}

/** `renderer.dispose()` garde le contexte WebGL ; le navigateur en limite le nombre. */
function releaseContext(canvas: HTMLCanvasElement): void {
  const context = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
  context?.getExtension('WEBGL_lose_context')?.loseContext();
}

export function mountStage(options: StageOptions, deps: StageDeps): Stage | null {
  const { host, now, reducedMotion, onPress } = options;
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
  const displays = new Map(options.displays.map((slot) => [slot.id, createDevice(slot, deps.createScreen)]));
  for (const built of [...cabin, ...instruments.values()]) dash.add(built.root);
  for (const display of displays.values()) dash.add(display.anchor);
  // Lumière d'appoint venue de derrière le siège : le soleil est devant, la planche serait à contre-jour.
  const fill = new DirectionalLight(new Color(CABIN_FILL_COLOR), CABIN_FILL);
  fill.position.set(0, 2.2, 1.6);
  scene.add(...world.objects, dash, camera, fill);

  // Le verre ne se vise pas : un clic sur la vitre d'un cadran vise ce qu'il y a derrière.
  const pickable = [
    ...[...cabin, ...instruments.values()].flatMap((built) =>
      [...built.parts.values()].filter((part) => part.spec.material.finish !== 'glass').map((part) => part.mesh),
    ),
    ...[...displays.values()].map((display) => display.glass),
  ];
  const raycaster = new Raycaster();

  let width = 0;
  let height = 0;
  let aim: Aim = aimAt(0, 0, reducedMotion);
  let focus: Vec3 | null = null;
  let view: View = HOME;
  let dirty = true;
  let highlighted: Target | null = null;
  let shownMinute = Number.NaN;
  let lastFrame: number | null = null;

  const placeCamera = (): void => {
    camera.position.set(...view.eye);
    camera.lookAt(...view.target);
    camera.updateMatrixWorld();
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
    // La visée du clic lit les matrices : elles doivent suivre chaque image, même sans moteur réel.
    scene.updateMatrixWorld();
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
  const pick = (event: MouseEvent): Target | null => {
    raycaster.setFromCamera(pointer(event), camera);
    const hit = raycaster.intersectObjects(pickable, false).find(({ object }) => object.visible);
    if (!hit) return null;
    const display = displays.get(String(hit.object.userData.display));
    if (display) {
      const control = hit.uv ? display.buttonAt(hit.uv.x, hit.uv.y)?.control : undefined;
      return { target: display.slot.id, ...(control ? { control } : {}) };
    }
    const tag = hit.object.userData as unknown as PartTag;
    return { target: tag.instrument, ...(tag.control ? { control: tag.control } : {}) };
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
    const hit = pick(event);
    if (hit?.control) onPress(hit.target, hit.control);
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
    setDisplay(id, content) {
      const display = displays.get(id);
      const own = highlighted?.target === id ? (highlighted.control ?? '') : null;
      if (display?.show(content, own)) dirty = true;
    },
    highlight(id, control) {
      highlighted = id === null ? null : { target: id, ...(control === undefined ? {} : { control }) };
      const part = control === undefined ? {} : { control };
      for (const [key, built] of instruments) built.highlight(key === id ? part : null);
      for (const [key, display] of displays) display.show(display.content, key === id ? (control ?? '') : null);
      dirty = true;
    },
    lookAt(target) {
      const anchor = instruments.get(target ?? '')?.root ?? displays.get(target ?? '')?.anchor;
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
      for (const display of displays.values()) display.dispose();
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
    createScreen: canvasScreen(options.host.ownerDocument),
  });
