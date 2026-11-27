// Wildfire Airtanker — shared constants, mission definitions and a seeded RNG.
// Everything deterministic from a seed so screenshots reproduce exactly.
export const STEP = 1 / 60;
export const WORLD = {
  size: 5200,          // world is a square, x and z in [-size/2, size/2]
  lake: { x: -1150, z: 900, rx: 520, rz: 380 },
  town: { x: 1250, z: -700, r: 300 },
  strip: { x: 0, z: 1900, heading: 0 }, // dirt airstrip near the start
  wind: { dir: 0.9, speed: 14 },        // wind pushes fire roughly eastward
};
export const MISSIONS = [
  { id: 1, key: 'fireline', name: 'FIRE LINE', short: 'Fire Line',
    goal: 'Drop water on all 5 fire fronts before they merge. Tank holds 3 drops — scoop the lake to refill.',
    target: 5, timeLimit: 420 },
  { id: 2, key: 'scoop', name: 'LAKE SCOOP TIME TRIAL', short: 'Lake Scoop',
    goal: 'Scoop 3 full tanks from the lake and drop them on the test rings as fast as you can.',
    target: 3, timeLimit: 300 },
  { id: 3, key: 'town', name: 'TOWN DEFENCE', short: 'Town Defence',
    goal: 'Hold the fire back for 4 minutes. If flames reach the town, it is lost.',
    target: 240, timeLimit: 240 },
];
export const PLANE = {
  minSpeed: 42, maxSpeed: 118, climbRate: 26, turnRate: 0.55,
  tankMax: 3000, dropRate: 1400, scoopRate: 1500, fuelMax: 100, fuelBurn: 0.12,
};
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Rolling forested-mountain terrain height (metres) at world (x, z).
export function terrainHeight(x, z) {
  const s = Math.sin(x * 0.0011 + 1.7) * Math.cos(z * 0.0009 - 0.6);
  const s2 = Math.sin(x * 0.0031 - z * 0.0023) * 0.5;
  const s3 = Math.sin((x + z) * 0.00045) * 0.5;
  let h = 34 + s * 46 + s2 * 26 + s3 * 30;
  // Flatten the lake basin and the airstrip so both read clearly.
  const dl = Math.hypot((x - WORLD.lake.x) / WORLD.lake.rx, (z - WORLD.lake.z) / WORLD.lake.rz);
  if (dl < 1.3) h = h * Math.max(0, (dl - 0.7) / 0.6) + 2 * Math.min(1, (1.3 - dl) / 0.6);
  const ds = Math.hypot(x - WORLD.strip.x, z - WORLD.strip.z);
  if (ds < 320) h = h * Math.min(1, ds / 320) + 26 * (1 - Math.min(1, ds / 320));
  return Math.max(2, h);
}
export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function angDiff(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
