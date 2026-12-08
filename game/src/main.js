// main.js — one job: boot the game and run the loop on a fixed timestep.
// ?shot=play|goal|select|end stages one frozen poster frame for screenshots.
import { VIEW_H, VIEW_W } from './config.js';
import { makeRng } from './random.js';
import { makeInput } from './input.js';
import { makeAudio } from './audio.js';
import { makeMatch } from './match.js';
import { render } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

window.__errors = [];
window.addEventListener('error', (e) => window.__errors.push(String(e.message)));

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || '7');
const rng = makeRng(seed);
const audio = makeAudio();
const input = makeInput();
input.attach(window);
const game = makeMatch(rng);
window.__game = game;

const shot = params.get('shot');
if (shot) {
  // Screenshot mode: one frozen, deterministic frame. No loop, no audio.
  const frozenTime = stageShot(shot, game);
  render(ctx, game.state, frozenTime);
  document.title = `GARUDA STREET CUP — shot ${shot}`;
  window.__shotReady = true;
} else {
  const status = document.getElementById('status');
  const STEP = 1 / 60;
  let last = performance.now();
  let acc = 0;
  let time = 0;
  function frame(now) {
    const elapsed = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += elapsed;
    let guard = 0;
    while (acc >= STEP && guard < 5) {
      game.update(STEP, input, audio);
      input.endFrame();
      acc -= STEP;
      time += STEP;
      guard++;
    }
    render(ctx, game.state, time);
    if (status) {
      const s = game.state;
      status.textContent =
        s.screen === 'play'
          ? `GARUDA STREET CUP, ${s.roundName}, skor ${s.score.us}-${s.score.them}`
          : 'GARUDA STREET CUP';
    }
    requestAnimationFrame(frame);
  }
  canvas.addEventListener('pointerdown', () => audio.unlock());
  window.addEventListener('keydown', () => audio.unlock(), { once: true });
  requestAnimationFrame(frame);
}
