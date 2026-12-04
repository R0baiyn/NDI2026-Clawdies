/**
 * Test de réflexes : un casse-briques de 30 secondes dont les briques sont la journée
 * (heures et tâches en retard). L'écran lit les commandes, appelle `step`, dessine,
 * puis envoie le score au QG par le store. Aucune règle de jeu ici.
 */
import { createGame, FIELD, GAME_DURATION_MS, reflexScore, step, type Game } from '../../domain/breakout';
import { overdueTasks } from '../../domain/tasks';
import {
  animationFrameLoop,
  createBreakoutView,
  readPalette,
  type AnimationLoop,
  type BreakoutView,
  type Canvas2D,
} from '../breakout-view';
import { h, type ScreenContext, type UiScreen } from '../screen';
import { brokenIds, componentBricks, markBroken, restoreSite, returnFromBreak } from '../site-break';
import '../styles/reflexes.css';

/** Résolution interne du canvas, en pixels (le CSS l'étire à la largeur de l'écran). */
export const CANVAS_SIZE = 600;
/** Écart (unités du terrain) au-delà duquel la raquette suit le pointeur à pleine vitesse. */
export const POINTER_GAIN = 4;

const LEFT_KEYS = new Set(['ArrowLeft', 'a', 'A']);
const RIGHT_KEYS = new Set(['ArrowRight', 'd', 'D']);

export interface ReflexesDeps {
  /** Boucle d'animation : réelle dans l'app, simulée dans les tests. */
  readonly loop: AnimationLoop;
  readonly reducedMotion: () => boolean;
  readonly canvasContext: (canvas: HTMLCanvasElement) => Canvas2D | null;
}

type Phase = 'intro' | 'playing' | 'paused' | 'done';

function button(testId: string, text: string): HTMLButtonElement {
  return h('button', { type: 'button', class: 'reflexes__button', 'data-testid': testId }, text);
}

function mountReflexes(root: HTMLElement, { store, mission, rng, now }: ScreenContext, deps: ReflexesDeps): () => void {
  const start = button('reflexes-start', 'Casser');
  const skip = button('reflexes-skip', 'Passer le test sans jouer');
  const pause = button('reflexes-pause', 'Pause');
  const restart = button('reflexes-restart', 'Rejouer');
  const hud = h('p', { class: 'reflexes__hud readout', 'data-testid': 'reflexes-hud' });
  const status = h('p', { class: 'reflexes__status', role: 'status', 'data-testid': 'reflexes-status' });
  const canvas = h('canvas', {
    class: 'reflexes__field',
    width: String(CANVAS_SIZE),
    height: String(CANVAS_SIZE),
    role: 'img',
    'aria-label': 'Terrain du casse-briques : un mur de briques, une raquette en bas, une balle.',
    'data-testid': 'reflexes-field',
  });
  const intro = h(
    'section',
    { class: 'reflexes__intro', 'aria-labelledby': 'reflexes-why' },
    h('h2', { id: 'reflexes-why', class: 'reflexes__heading' }, 'À quoi sert ce test'),
    h(
      'p',
      {},
      `Trente secondes pour casser les composants du site : boutons, cartes, chiffres, onglets. Chaque coup fend la pièce pour de vrai. Le score dit à ${mission.hq} si vos réflexes tiennent ; sous 50, l'écran passe en mode fatigue.`,
    ),
    h('p', { 'data-detail': '' }, 'Flèches ou A et D, souris ou doigt sur le terrain. Échap : pause.'),
    h('div', { class: 'reflexes__actions' }, start, skip),
  );
  const pieces = h(
    'div',
    { class: 'reflexes__pieces', 'aria-label': 'Composants du site' },
    h('button', { type: 'button', class: 'button button--primary', 'data-breakable': '', 'data-break-id': 'bouton-depart' }, 'Je sors'),
    h('p', { class: 'figure figure--xl', 'data-breakable': '', 'data-break-id': 'chiffre-qg' }, '4 MIN'),
    h('p', { class: 'card card--alert', 'data-breakable': '', 'data-break-id': 'ligne-sac' }, 'Foulard'),
  );
  const play = h('section', { class: 'reflexes__play', 'aria-label': 'Partie en cours', hidden: '' }, pieces, hud, canvas, pause);
  const result = h('div', { class: 'reflexes__actions', hidden: '' }, restart);
  root.append(intro, play, status, result);

  let phase: Phase = 'intro';
  let game: Game | null = null;
  let view: BreakoutView | null = null;
  let stopLoop = (): void => undefined;
  let pointerX: number | null = null;
  const keys = { left: false, right: false };

  function show(next: Phase): void {
    phase = next;
    intro.hidden = next !== 'intro';
    play.hidden = next !== 'playing' && next !== 'paused';
    result.hidden = next !== 'done';
    pause.textContent = next === 'paused' ? 'Reprendre' : 'Pause';
  }

  function move(paddleX: number): number {
    if (keys.left !== keys.right) return keys.left ? -1 : 1;
    if (keys.left || pointerX === null) return 0;
    return Math.max(-1, Math.min(1, (pointerX - paddleX) / POINTER_GAIN));
  }

  function drawHud(current: Game): void {
    const seconds = Math.ceil((GAME_DURATION_MS - current.elapsedMs) / 1000);
    const text = `${seconds} s · ${current.broken}/${current.totalBricks} briques · ${current.lost} balles perdues`;
    if (hud.textContent !== text) hud.textContent = text;
  }

  async function finish(current: Game): Promise<void> {
    stopLoop();
    restoreSite();
    show('done');
    const score = reflexScore(current);
    const summary = `Partie finie : ${current.broken} briques sur ${current.totalBricks}, ${current.lost} balles perdues. Score de réflexes : ${score} sur 100.`;
    status.textContent = summary;
    const sent = await store.send({ method: 'POST', path: '/vigilance/reflexes', body: { score } });
    const outcome = sent.ok ? `Score envoyé à ${mission.hq}.` : `Envoi impossible : ${sent.error}`;
    status.textContent = `${summary} ${outcome}`;
  }

  function frame(dtMs: number): void {
    if (phase !== 'playing' || !game) return;
    const before = game.bricks;
    game = step(game, { move: move(game.paddleX) }, dtMs);
    markBroken(brokenIds(before, game.bricks));
    view?.draw(game, dtMs);
    drawHud(game);
    if (game.status !== 'playing') void finish(game);
  }

  function overlay(on: boolean): void {
    document.querySelector('.device')?.classList.toggle('is-breaking', on);
  }

  function quit(): void {
    if (phase !== 'playing' && phase !== 'paused') return;
    stopLoop();
    game = null;
    restoreSite();
    show('intro');
    status.textContent = 'Partie quittée. Le site est intact.';
    returnFromBreak();
  }

  function begin(): void {
    restoreSite();
    overlay(true);
    play.hidden = false;
    const box = canvas.getBoundingClientRect();
    const bricks = componentBricks(box, [...document.querySelectorAll<HTMLElement>('[data-breakable]')]);
    const onSite = bricks.length > 0;
    if (!onSite) overlay(false);
    const late = overdueTasks(store.getState(), now()).map((task) => task.id);
    game = createGame(mission, rng, onSite ? { bricks } : { lateTaskIds: late });
    const reducedMotion = deps.reducedMotion();
    const context = deps.canvasContext(canvas);
    view = context && createBreakoutView(context, { mission, palette: readPalette(canvas), reducedMotion, showBricks: !onSite });
    view?.draw(game, 0);
    drawHud(game);
    keys.left = keys.right = false;
    pointerX = null;
    status.textContent = 'Partie lancée : 30 secondes.';
    show('playing');
    stopLoop = deps.loop(frame);
    pause.focus();
  }

  function setPaused(paused: boolean): void {
    if (phase !== 'playing' && phase !== 'paused') return;
    show(paused ? 'paused' : 'playing');
    status.textContent = paused ? 'En pause. Échap ou « Reprendre » pour continuer.' : 'Reprise.';
  }

  function onKey(event: KeyboardEvent): void {
    if (phase !== 'playing' && phase !== 'paused') return;
    const down = event.type === 'keydown';
    if (event.key === 'Escape') {
      if (down) setPaused(phase === 'playing');
      return;
    }
    const side = (LEFT_KEYS.has(event.key) && 'left') || (RIGHT_KEYS.has(event.key) && 'right');
    if (!side) return;
    event.preventDefault();
    keys[side] = down;
    pointerX = null;
  }

  function onPointer(event: PointerEvent): void {
    const box = canvas.getBoundingClientRect();
    if (box.width > 0) pointerX = ((event.clientX - box.left) / box.width) * FIELD;
  }

  const onBlur = (): void => setPaused(true);
  const onVisibility = (): void => {
    if (document.hidden) setPaused(true);
  };

  const onBreak = (): void => begin();
  const onQuit = (): void => quit();
  start.addEventListener('click', begin);
  window.addEventListener('namib-casser', onBreak);
  window.addEventListener('namib-quitter', onQuit);
  restart.addEventListener('click', begin);
  skip.addEventListener('click', () => {
    show('done');
    status.textContent = `Test passé sans jouer : aucun score envoyé à ${mission.hq}.`;
  });
  pause.addEventListener('click', () => setPaused(phase === 'playing'));
  canvas.addEventListener('pointermove', onPointer);
  canvas.addEventListener('pointerdown', onPointer);
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);
  window.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', onVisibility);

  return () => {
    stopLoop();
    restoreSite();
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKey);
    window.removeEventListener('blur', onBlur);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('namib-casser', onBreak);
    window.removeEventListener('namib-quitter', onQuit);
  };
}

export function createReflexesScreen(deps: ReflexesDeps): UiScreen {
  return {
    id: 'reflexes',
    label: 'Réflexes',
    order: 60,
    mount: (root, context) => mountReflexes(root, context, deps),
  };
}

export const screen = createReflexesScreen({
  loop: animationFrameLoop,
  reducedMotion: () => matchMedia('(prefers-reduced-motion: reduce)').matches,
  canvasContext: (canvas) => canvas.getContext('2d'),
});
