// Wildfire Airtanker — entry point: canvas loop, keyboard/mouse input, screens,
// best-score saving, and the ?shot= screenshot mode (renders one staged frame).
import { MISSIONS, STEP } from './config.js';
import { createWorld, resetWorld, stepWorld, autopilotInput, bestKey, EVENT_OVER, EVENT_WIN } from './world.js';
import { render, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSE, SCREEN_OVER } from './render.js';
import { stageShot } from './shots.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const audio = createAudio();
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 20261128) || 20261128;

const state = {
  w: 1280, h: 720, horizonY: 300, time: 0,
  world: createWorld(seed, 1),
  screen: SCREEN_TITLE, camera: 'chase', missionIndex: 0,
  bestText: '',
  keys: {},
};

function readBest(missionId) {
  try {
    const raw = localStorage.getItem(bestKey(missionId));
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}
function writeBest(missionId, score, time) {
  try {
    const prev = readBest(missionId);
    if (!prev || score > prev.score) localStorage.setItem(bestKey(missionId), JSON.stringify({ score, time }));
  } catch { /* storage unavailable: bests just don't persist */ }
}
function refreshBestText() {
  const b = readBest(state.world.mission.id);
  state.bestText = b ? ('Best on ' + state.world.mission.short + ': ' + Math.round(b.score) + ' pts in ' + fmtClock(b.time)) : '';
}
function fmtClock(t) {
  const s = Math.floor(t);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
function startMission(id) {
  const fresh = createWorld(seed, id);
  Object.keys(fresh).forEach((k) => { state.world[k] = fresh[k]; });
  state.missionIndex = id - 1;
  state.screen = SCREEN_PLAY;
  refreshBestText();
  audio.unlock();
  statusEl.textContent = 'Mission started: ' + state.world.mission.name;
}
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  state.w = window.innerWidth; state.h = window.innerHeight;
  canvas.width = Math.floor(state.w * dpr);
  canvas.height = Math.floor(state.h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function readInput() {
  const k = state.keys;
  const turn = (k.ArrowLeft || k.KeyA ? -1 : 0) + (k.ArrowRight || k.KeyD ? 1 : 0);
  const pitch = (k.ArrowUp || k.KeyW ? -1 : 0) + (k.ArrowDown || k.KeyS ? 1 : 0);
  // Note: ArrowUp/W = nose down (climb) in this arcade model is inverted on
  // purpose — Up climbs, Down descends, matching the on-screen prompt.
  const climb = (k.ArrowUp || k.KeyW ? 1 : 0) + (k.ArrowDown || k.KeyS ? -1 : 0);
  let throttle = state.world.plane.throttle;
  if (k.ShiftLeft || k.ShiftRight) throttle = Math.min(1, throttle + 0.35);
  if (k.ControlLeft || k.ControlRight) throttle = Math.max(0.15, throttle - 0.35);
  return { turn, pitch: climb, throttle, drop: !!k.Space, scoop: false, brake: false };
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') e.preventDefault();
  state.keys[e.code] = true;
  audio.unlock();
  const p = state.world.plane;
  if (e.code === 'KeyM') { audio.toggleMute(); return; }
  if (e.code === 'KeyC') { state.camera = state.camera === 'chase' ? 'cockpit' : 'chase'; return; }
  if (e.code === 'KeyP' && state.screen === SCREEN_PLAY) { state.screen = SCREEN_PAUSE; return; }
  if (e.code === 'KeyP' && state.screen === SCREEN_PAUSE) { state.screen = SCREEN_PLAY; return; }
  if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
    startMission(Number(e.code.slice(-1)));
    return;
  }
  if (e.code === 'KeyR' && (state.screen === SCREEN_OVER || state.screen === SCREEN_PAUSE)) {
    startMission(state.world.mission.id);
    return;
  }
  if (e.code === 'Enter' && state.screen === SCREEN_TITLE) startMission(state.missionIndex + 1);
  if (e.code === 'Space' && state.screen === SCREEN_PLAY && p.water > 0) audio.whoosh();
  if ((e.code === 'ArrowUp' || e.code === 'ArrowDown') && state.screen === SCREEN_TITLE) {
    state.missionIndex = (state.missionIndex + (e.code === 'ArrowDown' ? 1 : 2)) % 3;
  }
});
window.addEventListener('keyup', (e) => { state.keys[e.code] = false; });
canvas.addEventListener('pointerdown', () => {
  audio.unlock();
  if (state.screen === SCREEN_TITLE) startMission(state.missionIndex + 1);
  else if (state.screen === SCREEN_OVER) startMission(state.world.mission.id);
});

// --- screenshot mode: stage one frame and stop ---
if (shotName) {
  resize();
  state.w = 1280; state.h = 720;
  canvas.width = 1280; canvas.height = 720;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  stageShot(shotName, state.world, state);
  render(ctx, state, 1200 + state.world.time * 1000);
  document.title = 'shot:' + shotName;
  window.__shotReady = true;
} else {
  refreshBestText();
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    state.time += dt;
    if (state.screen === SCREEN_PLAY) {
      acc += dt;
      let ev = 0;
      while (acc >= STEP) {
        ev = stepWorld(state.world, STEP, readInput());
        acc -= STEP;
        if (ev & EVENT_OVER) break;
      }
      const p = state.world.plane;
      const nearFire = state.world.fires.some((f) => f.alive && Math.hypot(p.x - f.x, p.z - f.z) < f.r + 400);
      audio.setFlight(p.throttle, p.speed, nearFire);
      if (ev & EVENT_OVER) {
        state.screen = SCREEN_OVER;
        writeBest(state.world.mission.id, state.world.score, state.world.time);
        refreshBestText();
        if (ev & EVENT_WIN) audio.chime();
        statusEl.textContent = state.world.won ? 'Mission complete' : 'Mission failed';
      }
    } else if (state.screen === SCREEN_TITLE) {
      // Gentle scenic drift behind the title: autopilot flies the demo.
      acc += dt;
      while (acc >= STEP) { stepWorld(state.world, STEP, autopilotInput(state.world)); acc -= STEP; }
      if (state.world.over) {
        const fresh = createWorld(seed, state.missionIndex + 1);
        Object.keys(fresh).forEach((k) => { state.world[k] = fresh[k]; });
      }
    }
    render(ctx, state, now);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
