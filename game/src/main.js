// Velvet Vault — the entry point. Wires the canvas, input, audio and the
// render loop together, and routes the URL ?shot= modes for deterministic
// screenshots. Default load (no query) starts at the title screen.

import { CANVAS_W, CANVAS_H } from './config.js';
import { createGame, startLevel, backToTitle, step, STATE } from './game.js';
import { render } from './render.js';
import { attachInput, pollInput } from './input.js';
import { unlockAudio, setMuted } from './audio.js';
import { runShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;

// Scale the canvas to fit the window while keeping the 16:9 frame.
function fitCanvas() {
  const scale = Math.min(window.innerWidth / CANVAS_W, window.innerHeight / CANVAS_H);
  canvas.style.width = Math.floor(CANVAS_W * scale) + 'px';
  canvas.style.height = Math.floor(CANVAS_H * scale) + 'px';
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

attachInput(canvas);
canvas.addEventListener('pointerdown', () => unlockAudio());
canvas.addEventListener('mousedown', () => unlockAudio());

const ctx = canvas.getContext('2d');
const game = createGame();
// Exposed so a headless test can drive the real loop and assert win/caught.
window.__game = game;
window.__STATE = STATE;

// Deterministic screenshot modes: ?shot=title|stealth|alarm|vault|victory
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const frozen = !!shot;
if (shot) {
  runShot(game, shot);
  render(game, ctx);
  document.getElementById('status').textContent = `Velvet Vault — ${shot} scene`;
}

// Edge-tracking for the single-tap keys (R, T, N) the input module does not
// poll, so a held key does not retrigger every frame.
const held = { r: false, t: false, n: false };
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'r' || k === 't' || k === 'n') held[k] = true;
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'r' || k === 't' || k === 'n') held[k] = false;
});
function edge(k) { const v = held[k]; held[k] = false; return v; }

function handleTitleClicks(game, input) {
  if (!input.mouse.click) return;
  const mx = input.mouse.x, my = input.mouse.y;
  for (const b of game.titleButtons || []) {
    if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) {
      unlockAudio();
      startLevel(game, b.level);
      return;
    }
  }
}

let last = performance.now();
let muted = false;

function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const input = pollInput();

  if (input.mute) {
    muted = !muted;
    setMuted(muted);
  }

  switch (game.state) {
    case STATE.TITLE:
      handleTitleClicks(game, input);
      break;
    case STATE.CAUGHT:
      if (input.interact || edge('r')) startLevel(game, game.levelIndex);
      else if (edge('t')) backToTitle(game);
      break;
    case STATE.VICTORY:
      if (input.interact || edge('n')) startLevel(game, (game.levelIndex + 1) % 3);
      else if (edge('t')) backToTitle(game);
      break;
    case STATE.PAUSED:
      if (input.pause) game.state = STATE.PLAY;
      break;
    case STATE.PLAY:
      if (input.pause) game.state = STATE.PAUSED;
      else if (edge('r')) startLevel(game, game.levelIndex);
      else if (edge('t')) backToTitle(game);
      else step(game, input, dt);
      break;
  }

  render(game, ctx);
  requestAnimationFrame(loop);
}

// Screenshot modes render one deterministic frame and stay frozen: the loop
// never steps them, so posed guards and meters cannot drift before capture.
if (!frozen) requestAnimationFrame(loop);
