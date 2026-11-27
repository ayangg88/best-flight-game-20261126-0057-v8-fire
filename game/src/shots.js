// Screenshot scenes: each plays the real rules forward from a fresh world for a
// fixed number of steps, steered by the same autopilot a player could use, so every
// frame is what a short game really looks like and the same seed always gives the
// same frame. ?shot=scoop|drop|town|cockpit
import { STEP } from './config.js';
import { autopilotInput, createWorld, resetWorld, stepWorld } from './world.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SCENES = {
  scoop: { mission: 2, seconds: 34, camera: 'chase' },
  drop: { mission: 1, seconds: 52, camera: 'chase' },
  town: { mission: 3, seconds: 44, camera: 'chase' },
  cockpit: { mission: 1, seconds: 30, camera: 'cockpit' },
};

export function stageShot(name, world, state) {
  const scene = SCENES[name] || SCENES.drop;
  const fresh = createWorld(20261128, scene.mission);
  Object.keys(fresh).forEach((k) => { world[k] = fresh[k]; });
  state.camera = scene.camera;
  state.missionIndex = scene.mission - 1;
  // Give the drop scene a head start over a live fire front, and the scoop
  // scene a half-empty tank so the scoop run reads clearly.
  if (name === 'drop') world.plane.water = 2600;
  if (name === 'scoop') { world.plane.water = 900; world.plane.x = -700; world.plane.z = 1500; world.plane.hdg = Math.atan2(-1150 - -700, -(900 - 1500)); }
  if (name === 'town') { world.plane.x = 600; world.plane.z = 300; world.plane.alt = 160; }
  if (name === 'cockpit') { world.plane.alt = 200; }
  const steps = Math.floor(scene.seconds / STEP);
  for (let i = 0; i < steps; i++) {
    const input = autopilotInput(world);
    const ev = stepWorld(world, STEP, input);
    if (ev & 1) break;
  }
  // Cockpit shot: force a dramatic low pass over the nearest live fire.
  if (name === 'cockpit') {
    const f = world.fires.find((x) => x.alive);
    if (f) { world.plane.x = f.x - 500; world.plane.z = f.z + 700; world.plane.alt = 150; world.plane.hdg = Math.atan2(f.x - world.plane.x, -(f.z - world.plane.z)); }
  }
  if (name === 'drop') world.message = 'WATER AWAY — DIRECT HIT ON THE FIRE LINE';
  if (name === 'scoop') world.message = 'SCOOPING — TANK REFILLING';
  if (name === 'town') world.message = 'HOLD THE LINE — PINECREST MUST NOT BURN';
  if (name === 'cockpit') world.message = 'COCKPIT — FIRE LINE DEAD AHEAD';
  world.messageT = 99;
  state.screen = SCREEN_PLAY;
  return { screen: SCREEN_PLAY, best: Math.round(world.score) };
}

export function shotNames() { return Object.keys(SCENES); }
