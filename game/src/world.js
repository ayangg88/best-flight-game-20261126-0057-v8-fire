// Wildfire Airtanker — world state, flight model, fire spread, scooping and drops.
// Pure simulation: no DOM here, so Node can run it headless for the smoke test.
import { MISSIONS, PLANE, WORLD, clamp, lerp, mulberry32, terrainHeight, angDiff } from './config.js';

export const EVENT_NONE = 0;
export const EVENT_OVER = 1;
export const EVENT_WIN = 2;

export function makeTrees(rng) {
  const trees = [];
  for (let i = 0; i < 900; i++) {
    const x = (rng() - 0.5) * WORLD.size * 0.96;
    const z = (rng() - 0.5) * WORLD.size * 0.96;
    const dl = Math.hypot((x - WORLD.lake.x) / WORLD.lake.rx, (z - WORLD.lake.z) / WORLD.lake.rz);
    const dt = Math.hypot(x - WORLD.town.x, z - WORLD.town.z);
    const ds = Math.hypot(x - WORLD.strip.x, z - WORLD.strip.z);
    if (dl < 1.05 || dt < WORLD.town.r + 60 || ds < 260) continue;
    trees.push({ x, z, h: 14 + rng() * 16, shade: 0.75 + rng() * 0.25, scorched: false });
  }
  return trees;
}

export function makeFires(rng, missionKey) {
  const spots = missionKey === 'scoop'
    ? [[-300, -300], [500, 200], [1300, 1200]]
    : [[-500, -900], [150, -1400], [750, -500], [-950, 300], [400, 1100]];
  return spots.map(([x, z], i) => ({
    id: i, x: x + (rng() - 0.5) * 160, z: z + (rng() - 0.5) * 160,
    r: 55 + rng() * 45, intensity: 0.7 + rng() * 0.3, alive: true, born: 0,
  }));
}

export function createWorld(seed, missionId) {
  const rng = mulberry32(seed);
  const mission = MISSIONS.find((m) => m.id === missionId) || MISSIONS[0];
  const world = {
    seed, mission, rng,
    time: 0, score: 0, drops: 0, scoops: 0, ringsHit: 0, areaSaved: 0,
    over: false, won: false, overReason: '',
    plane: {
      x: WORLD.strip.x, z: WORLD.strip.z + 260, alt: 120,
      hdg: 0, // 0 = north (-z)
      speed: 62, throttle: 0.62, pitch: 0, roll: 0,
      water: PLANE.tankMax, fuel: PLANE.fuelMax, damage: 0,
      dropping: false, scooping: false, onGround: false,
    },
    fires: makeFires(rng, mission.key),
    trees: makeTrees(rng),
    dropsFx: [],   // falling water splashes {x,z,y,r,life}
    smoke: [],     // smoke puffs {x,y,z,life,size}
    embers: [],
    rings: [],
    message: '', messageT: 0,
    windGust: 0,
  };
  // Drop rings: glowing target rings hover over each live fire front (and
  // over the lake for the scoop trial).
  world.fires.forEach((f) => world.rings.push({ x: f.x, z: f.z, r: f.r + 40, fireId: f.id, hit: false }));
  if (mission.key === 'scoop') {
    world.rings.push({ x: WORLD.lake.x, z: WORLD.lake.z, r: 200, fireId: -1, hit: false });
  }
  for (let i = 0; i < 40; i++) world.embers.push({ x: 0, z: 0, y: 0, life: 0, vx: 0, vy: 0 });
  return world;
}

export function resetWorld(world) {
  const fresh = createWorld(world.seed, world.mission.id);
  Object.keys(fresh).forEach((k) => { world[k] = fresh[k]; });
}

function fireCentre(world) {
  const live = world.fires.filter((f) => f.alive);
  if (!live.length) return null;
  return live[0];
}

export function autopilotInput(world) {
  // Simple steered pilot used by screenshots and the Node smoke test.
  const p = world.plane;
  let target = null;
  const live = world.fires.filter((f) => f.alive);
  if (world.mission.key === 'scoop' && p.water < PLANE.tankMax * 0.4 && world.scoops < 3) {
    target = { x: WORLD.lake.x, z: WORLD.lake.z, low: true };
  } else if (live.length) {
    target = { x: live[0].x, z: live[0].z, low: false };
  } else if (world.mission.key === 'town') {
    target = { x: WORLD.town.x, z: WORLD.town.z, low: false };
  } else {
    target = { x: WORLD.lake.x, z: WORLD.lake.z, low: true };
  }
  const dx = target.x - p.x, dz = target.z - p.z;
  const dist = Math.hypot(dx, dz);
  const wantHdg = Math.atan2(dx, -dz);
  const turn = clamp(angDiff(p.hdg, wantHdg) * 1.6, -1, 1);
  const ground = terrainHeight(p.x, p.z);
  const wantAlt = target.low && dist < 500 ? Math.max(ground + 8, 18) : ground + 110;
  const pitch = clamp((wantAlt - p.alt) / 60, -1, 1);
  const drop = live.length > 0 && dist < 260 && p.water > 200 && p.alt < ground + 190;
  const scoop = target.low && dist < 320 && p.alt < ground + 26 && p.water < PLANE.tankMax;
  return { turn, pitch, throttle: 0.72, drop, scoop, brake: false };
}

export function stepWorld(world, dt, input) {
  const p = world.plane;
  if (world.over) return EVENT_OVER | (world.won ? EVENT_WIN : 0);
  world.time += dt;
  world.windGust = Math.sin(world.time * 0.11) * 0.4 + Math.sin(world.time * 0.031) * 0.6;

  // --- flight model ---
  p.throttle = clamp(p.throttle + ((input.throttle ?? 0.62) - p.throttle) * dt * 1.2, 0, 1);
  const targetSpeed = lerp(PLANE.minSpeed, PLANE.maxSpeed, p.throttle);
  p.speed = lerp(p.speed, targetSpeed, dt * 0.5);
  p.roll = lerp(p.roll, (input.turn || 0) * 0.65, dt * 3);
  p.hdg += (input.turn || 0) * PLANE.turnRate * dt * (0.5 + p.speed / PLANE.maxSpeed);
  p.pitch = lerp(p.pitch, (input.pitch || 0) * 0.5, dt * 3);
  p.alt += p.pitch * PLANE.climbRate * dt * (0.6 + p.speed / 120);
  const ground = terrainHeight(p.x, p.z);
  p.alt = clamp(p.alt, 4, 900);
  const fx = Math.sin(p.hdg), fz = -Math.cos(p.hdg);
  p.x += fx * p.speed * dt;
  p.z += fz * p.speed * dt;
  // Soft world edge: steer back in.
  if (Math.abs(p.x) > WORLD.size / 2 - 120 || Math.abs(p.z) > WORLD.size / 2 - 120) {
    p.hdg += angDiff(p.hdg, Math.atan2(-p.x, p.z)) * dt * 0.8;
  }
  p.fuel = Math.max(0, p.fuel - PLANE.fuelBurn * dt * (0.4 + p.throttle));
  if (p.fuel <= 0 && p.speed > PLANE.minSpeed) p.speed = Math.max(38, p.speed - 12 * dt);

  // Terrain strike.
  if (p.alt <= ground + 4) {
    p.damage += 14 * dt;
    p.alt = ground + 4;
    if (p.damage >= 100) { endGame(world, false, 'Terrain strike — the tanker went down.'); return EVENT_OVER; }
  }
  // Smoke / flame damage when skimming a live fire.
  for (const f of world.fires) {
    if (!f.alive) continue;
    const d = Math.hypot(p.x - f.x, p.z - f.z);
    if (d < f.r + 30 && p.alt < ground + 60) p.damage += 10 * dt * f.intensity;
  }
  if (p.damage >= 100) { endGame(world, false, 'Smoke and flame damage brought the tanker down.'); return EVENT_OVER; }

  // --- scooping: skimming the lake at low altitude refills the tank ---
  const inLake = Math.hypot((p.x - WORLD.lake.x) / WORLD.lake.rx, (p.z - WORLD.lake.z) / WORLD.lake.rz) < 0.95;
  p.scooping = false;
  if (inLake && p.alt < 30 && p.water < PLANE.tankMax) {
    p.scooping = true;
    const before = p.water;
    p.water = Math.min(PLANE.tankMax, p.water + PLANE.scoopRate * dt);
    if (before < PLANE.tankMax && p.water >= PLANE.tankMax) {
      world.scoops += 1;
      world.score += 150;
      setMessage(world, 'TANK FULL — ' + world.scoops + (world.scoops === 1 ? ' scoop' : ' scoops') + ' this run');
    }
  }

  // --- dropping water ---
  p.dropping = false;
  if ((input.drop || world._forceDrop) && p.water > 0) {
    p.dropping = true;
    p.water = Math.max(0, p.water - PLANE.dropRate * dt);
    const dropX = p.x + fx * 150, dropZ = p.z + fz * 150;
    world.dropsFx.push({ x: dropX, z: dropZ, y: p.alt, r: 26, life: 1 });
    if (world.dropsFx.length > 60) world.dropsFx.shift();
    // Extinguish fires under the drop.
    for (const f of world.fires) {
      if (!f.alive) continue;
      const d = Math.hypot(dropX - f.x, dropZ - f.z);
      if (d < f.r + 130) {
        f.intensity -= dt * 2.2;
        world.areaSaved += dt * 40;
        if (f.intensity <= 0) {
          f.alive = false;
          world.score += 500;
          world.drops += 1;
          setMessage(world, 'FIRE FRONT OUT — +' + 500 + ' pts');
          const ring = world.rings.find((r) => r.fireId === f.id);
          if (ring) ring.hit = true;
          if (world.mission.key === 'scoop') {
            world.ringsHit += 1;
            if (world.scoops >= 3 && world.ringsHit >= 1) { endGame(world, true, 'Time trial complete!'); return EVENT_OVER | EVENT_WIN; }
          }
        }
      }
    }
    if (p.water <= 0) setMessage(world, 'TANK EMPTY — scoop the lake (fly low over the blue water)');
  }

  // --- wind-driven fire spread ---
  for (const f of world.fires) {
    if (!f.alive) continue;
    f.r += dt * (0.55 + WORLD.wind.speed * 0.02) * f.intensity;
    f.x += Math.cos(WORLD.wind.dir) * WORLD.wind.speed * 0.25 * dt;
    f.z += Math.sin(WORLD.wind.dir) * WORLD.wind.speed * 0.18 * dt;
    f.intensity = Math.min(1.4, f.intensity + dt * 0.004);
    // Scorched trees near the front.
    for (const t of world.trees) {
      if (!t.scorched && Math.hypot(t.x - f.x, t.z - f.z) < f.r) t.scorched = true;
    }
    // Fire reaches the town?
    const dtown = Math.hypot(f.x - WORLD.town.x, f.z - WORLD.town.z);
    if (dtown < f.r + WORLD.town.r * 0.55) {
      endGame(world, false, 'The fire reached Pinecrest town.');
      return EVENT_OVER;
    }
  }
  // New spot fires downwind of big fronts.
  if (world.fires.filter((f) => f.alive).length < 5 && world.rng() < dt * 0.01) {
    const src = fireCentre(world);
    if (src && src.r > 130) {
      world.fires.push({ id: 100 + world.fires.length, x: src.x + 260 + world.rng() * 200, z: src.z + (world.rng() - 0.5) * 300, r: 30, intensity: 0.6, alive: true, born: world.time });
      world.rings.push({ x: world.fires[world.fires.length - 1].x, z: world.fires[world.fires.length - 1].z, r: 70, fireId: world.fires[world.fires.length - 1].id, hit: false });
    }
  }

  // --- fx: smoke puffs and embers ---
  for (const f of world.fires) {
    if (!f.alive) continue;
    if (world.rng() < dt * 8) {
      world.smoke.push({ x: f.x + (world.rng() - 0.5) * f.r, z: f.z + (world.rng() - 0.5) * f.r, y: ground + 40 + world.rng() * 30, life: 1, size: 30 + world.rng() * 40 });
    }
  }
  if (world.smoke.length > 120) world.smoke.splice(0, world.smoke.length - 120);
  for (const s of world.smoke) { s.life -= dt * 0.12; s.y += dt * 22; s.x += dt * 8; }
  world.smoke = world.smoke.filter((s) => s.life > 0);
  for (const d of world.dropsFx) d.life -= dt * 1.4;
  world.dropsFx = world.dropsFx.filter((d) => d.life > 0);
  if (world.messageT > 0) world.messageT -= dt;

  // --- mission win / lose ---
  const liveCount = world.fires.filter((f) => f.alive).length;
  if (world.mission.key === 'fireline' && liveCount === 0) {
    endGame(world, true, 'All fire fronts out — the forest is safe!');
    return EVENT_OVER | EVENT_WIN;
  }
  if (world.mission.key === 'town' && world.time >= world.mission.timeLimit) {
    endGame(world, true, 'Town held for 4 minutes — Pinecrest is safe!');
    return EVENT_OVER | EVENT_WIN;
  }
  if (world.mission.key !== 'town' && world.time >= world.mission.timeLimit) {
    endGame(world, false, 'Time up — ' + liveCount + ' fire front' + (liveCount === 1 ? '' : 's') + ' still burning.');
    return EVENT_OVER;
  }
  // Score trickles for keeping the town safe and for flight time.
  world.score += dt * 2;
  return EVENT_NONE;
}

function endGame(world, won, reason) {
  world.over = true;
  world.won = won;
  world.overReason = reason;
  if (won) world.score += Math.max(0, Math.round((world.mission.timeLimit - world.time) * 5));
}

function setMessage(world, text) {
  world.message = text;
  world.messageT = 3.5;
}

export function bestKey(missionId) { return 'wildfire-airtanker-best-' + missionId; }
