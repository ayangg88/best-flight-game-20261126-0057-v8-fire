// Wildfire Airtanker — all drawing: smoky sky, forested mountains, lake, town,
// fire lines, smoke columns, the tanker, glass HUD and the lit 6-dial dashboard.
import { WORLD, PLANE, clamp, lerp, terrainHeight } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_OVER = 'over';

const F = 620; // focal length for the chase projection

function project(state, x, z, y) {
  const p = state.world.plane;
  const camX = p.x - Math.sin(p.hdg) * 46;
  const camZ = p.z + Math.cos(p.hdg) * 46;
  const camY = p.alt + 14;
  const dx = x - camX, dz = z - camZ;
  // Rotate into camera space: forward is -z when heading north.
  const fwd = dx * Math.sin(p.hdg) + dz * -Math.cos(p.hdg) * -1;
  const f = dx * Math.sin(p.hdg) * -1 + dz * -Math.cos(p.hdg);
  const forward = dx * Math.sin(p.hdg) + dz * Math.cos(p.hdg) * -1 * -1;
  // Simpler correct form: forward = dot((dx,dz), heading vector), right = dot with right vector.
  const hvx = Math.sin(p.hdg), hvz = -Math.cos(p.hdg);
  const fwd2 = dx * hvx + dz * hvz;
  const right = dx * Math.cos(p.hdg) + dz * Math.sin(p.hdg);
  if (fwd2 < 8) return null;
  const s = F / fwd2;
  return {
    x: state.w / 2 + right * s + state.world.plane.roll * 120 * (1 - clamp(fwd2 / 1400, 0, 1)),
    y: state.horizonY - (y - camY) * s,
    s, dist: fwd2,
  };
}

function skyGradient(ctx, w, h, horizonY, fireHeat) {
  const g = ctx.createLinearGradient(0, 0, 0, horizonY * 1.15);
  const heat = clamp(fireHeat, 0, 1);
  g.addColorStop(0, lerpColor('#2e5d8a', '#7a4a2e', heat));
  g.addColorStop(0.55, lerpColor('#7fb0d8', '#e08a4a', heat));
  g.addColorStop(1, lerpColor('#f7c98a', '#ffb35c', heat));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, horizonY * 1.15 + 2);
  // Sun, hazed by smoke.
  ctx.save();
  ctx.globalAlpha = 0.85;
  const sg = ctx.createRadialGradient(w * 0.72, horizonY * 0.28, 4, w * 0.72, horizonY * 0.28, 90);
  sg.addColorStop(0, 'rgba(255,236,180,0.95)');
  sg.addColorStop(0.4, 'rgba(255,190,110,0.55)');
  sg.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.fillStyle = sg;
  ctx.fillRect(w * 0.72 - 100, horizonY * 0.28 - 100, 200, 200);
  ctx.restore();
}

function lerpColor(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return 'rgb(' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t)).join(',') + ')';
}

function drawMountains(ctx, state) {
  const { w, horizonY } = state;
  ctx.save();
  for (let layer = 0; layer < 3; layer++) {
    const base = horizonY - layer * 26;
    const amp = 34 + layer * 26;
    ctx.beginPath();
    ctx.moveTo(0, base + 30);
    for (let x = 0; x <= w; x += 14) {
      const y = base - Math.abs(Math.sin(x * 0.004 + layer * 2.1 + state.world.plane.hdg * 2)) * amp
        - Math.abs(Math.sin(x * 0.011 + layer)) * amp * 0.4;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, base + 30);
    ctx.closePath();
    ctx.fillStyle = ['rgba(46,74,58,0.9)', 'rgba(38,62,50,0.95)', 'rgba(30,50,42,1)'][layer];
    ctx.fill();
  }
  ctx.restore();
}

function drawGround(ctx, state) {
  const { w, h, horizonY } = state;
  const g = ctx.createLinearGradient(0, horizonY, 0, h);
  g.addColorStop(0, '#5d7d43');
  g.addColorStop(0.5, '#476b35');
  g.addColorStop(1, '#2c4a26');
  ctx.fillStyle = g;
  ctx.fillRect(0, horizonY, w, h - horizonY);
  // Mown airstrip band across the ground (only when near it).
  const strip = project(state, WORLD.strip.x, WORLD.strip.z, terrainHeight(WORLD.strip.x, WORLD.strip.z) + 1);
  if (strip && strip.dist < 1600) {
    const a = project(state, WORLD.strip.x - 26, WORLD.strip.z - 420, 28);
    const b = project(state, WORLD.strip.x + 26, WORLD.strip.z - 420, 28);
    const c = project(state, WORLD.strip.x + 26, WORLD.strip.z + 420, 28);
    const d = project(state, WORLD.strip.x - 26, WORLD.strip.z + 420, 28);
    if (a && b && c && d) {
      ctx.fillStyle = '#8a6f4d';
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = Math.max(1, strip.s * 0.02);
      ctx.beginPath(); ctx.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2); ctx.lineTo((c.x + d.x) / 2, (c.y + d.y) / 2); ctx.stroke();
    }
  }
}

function drawLake(ctx, state) {
  const L = WORLD.lake;
  const c = project(state, L.x, L.z, 4);
  if (!c || c.dist > 4200) return;
  const rx = L.rx * c.s, rz = L.rz * c.s * 0.42;
  if (rx < 2) return;
  const g = ctx.createRadialGradient(c.x, c.y, 4, c.x, c.y, Math.max(rx, rz));
  g.addColorStop(0, '#5fb8e8');
  g.addColorStop(0.7, '#2f7fb8');
  g.addColorStop(1, '#1d5a8a');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(c.x, c.y, rx, Math.max(3, rz), 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.ellipse(c.x, c.y, rx * 0.82, Math.max(3, rz * 0.8), 0, 0.3, 2.4); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = 'bold ' + Math.max(11, Math.min(17, rx * 0.09)) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('◉ SCOOP LAKE — fly low & slow', c.x, c.y - rz - 8);
}

function drawTown(ctx, state) {
  const T = WORLD.town;
  const c = project(state, T.x, T.z, terrainHeight(T.x, T.z));
  if (!c || c.dist > 4200) return;
  const r = T.r * c.s;
  if (r < 4) return;
  ctx.fillStyle = '#3a3f45';
  ctx.beginPath(); ctx.ellipse(c.x, c.y, r, r * 0.36, 0, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const bx = c.x + Math.cos(a) * r * 0.62, by = c.y + Math.sin(a) * r * 0.24 - r * 0.12;
    const bw = Math.max(3, r * 0.12), bh = Math.max(5, r * 0.3);
    ctx.fillStyle = i % 3 === 0 ? '#c9a06a' : (i % 3 === 1 ? '#8a97a8' : '#b5764f');
    ctx.fillRect(bx - bw / 2, by - bh, bw, bh);
    ctx.fillStyle = 'rgba(255,214,120,0.95)';
    ctx.fillRect(bx - bw / 4, by - bh * 0.7, bw / 2, bh * 0.25);
  }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold ' + Math.max(11, Math.min(16, r * 0.12)) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PINECREST TOWN — PROTECT IT', c.x, c.y - r * 0.55);
}

function drawTrees(ctx, state) {
  const items = [];
  for (const t of state.world.trees) {
    const p = project(state, t.x, t.z, terrainHeight(t.x, t.z));
    if (!p || p.dist > 1500 || p.dist < 30) continue;
    items.push({ t, p });
  }
  items.sort((a, b) => b.p.dist - a.p.dist);
  for (const { t, p } of items) {
    const h = t.h * p.s, wdt = h * 0.55;
    if (h < 2) continue;
    ctx.fillStyle = t.scorched ? '#241d18' : 'rgba(18,52,26,' + t.shade + ')';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - h);
    ctx.lineTo(p.x - wdt / 2, p.y);
    ctx.lineTo(p.x + wdt / 2, p.y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = t.scorched ? '#171310' : 'rgba(34,84,44,' + t.shade + ')';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - h * 1.35);
    ctx.lineTo(p.x - wdt * 0.36, p.y - h * 0.45);
    ctx.lineTo(p.x + wdt * 0.36, p.y - h * 0.45);
    ctx.closePath(); ctx.fill();
  }
}

function drawFires(ctx, state, now) {
  for (const f of state.world.fires) {
    if (!f.alive) continue;
    const gy = terrainHeight(f.x, f.z);
    const c = project(state, f.x, f.z, gy);
    if (!c || c.dist > 4200) continue;
    const r = f.r * c.s;
    // Scorched earth.
    ctx.fillStyle = 'rgba(20,12,8,0.85)';
    ctx.beginPath(); ctx.ellipse(c.x, c.y, Math.max(4, r), Math.max(2, r * 0.36), 0, 0, Math.PI * 2); ctx.fill();
    // Ember glow ring.
    const glow = ctx.createRadialGradient(c.x, c.y - r * 0.2, 2, c.x, c.y - r * 0.2, r * 1.5);
    glow.addColorStop(0, 'rgba(255,120,20,0.85)');
    glow.addColorStop(0.5, 'rgba(255,60,10,0.35)');
    glow.addColorStop(1, 'rgba(255,60,10,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.ellipse(c.x, c.y - r * 0.2, r * 1.5, r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
    // Flame tongues.
    const n = Math.max(4, Math.min(14, Math.floor(r / 9)));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + now * 0.002;
      const fx = c.x + Math.cos(a) * r * 0.7, fy = c.y - r * 0.15 + Math.sin(a) * r * 0.14;
      const fh = r * (0.5 + 0.5 * Math.abs(Math.sin(now * 0.006 + i * 1.7))) * f.intensity;
      const fw = Math.max(3, r * 0.16);
      ctx.fillStyle = i % 3 === 0 ? '#ffd23e' : (i % 3 === 1 ? '#ff7a1a' : '#ff3d00');
      ctx.beginPath();
      ctx.moveTo(fx, fy - fh);
      ctx.quadraticCurveTo(fx + fw, fy - fh * 0.3, fx + fw * 0.5, fy);
      ctx.quadraticCurveTo(fx - fw * 0.5, fy, fx - fw, fy - fh * 0.3);
      ctx.closePath(); ctx.fill();
    }
    // Smoke column.
    ctx.save();
    for (let s = 0; s < 5; s++) {
      const sy = c.y - r * (0.6 + s * 0.55) - Math.sin(now * 0.001 + s) * 6;
      const sr = r * (0.5 + s * 0.34);
      ctx.fillStyle = 'rgba(52,48,46,' + (0.5 - s * 0.07) + ')';
      ctx.beginPath(); ctx.ellipse(c.x + s * 12 + Math.sin(now * 0.0007 + s * 2) * 10, sy, sr, sr * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  // Free smoke puffs.
  for (const s of state.world.smoke) {
    const p = project(state, s.x, s.z, s.y);
    if (!p) continue;
    ctx.fillStyle = 'rgba(60,56,52,' + (0.4 * s.life) + ')';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, s.size * p.s * 0.4, s.size * p.s * 0.25, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Falling water.
  for (const d of state.world.dropsFx) {
    const p = project(state, d.x, d.z, d.y);
    if (!p) continue;
    ctx.fillStyle = 'rgba(140,210,255,' + (0.85 * d.life) + ')';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, d.r * p.s * 0.5, d.r * p.s * 0.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(220,240,255,' + (0.7 * d.life) + ')';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(p.x - d.r * p.s * 0.4, p.y); ctx.lineTo(p.x + d.r * p.s * 0.4, p.y); ctx.stroke();
  }
}

function drawRings(ctx, state, now) {
  for (const ring of state.world.rings) {
    if (ring.hit) continue;
    const fire = state.world.fires.find((f) => f.id === ring.fireId);
    if (ring.fireId >= 0 && (!fire || !fire.alive)) continue;
    const gy = terrainHeight(ring.x, ring.z);
    const c = project(state, ring.x, ring.z, gy + 26 + Math.sin(now * 0.003) * 6);
    if (!c || c.dist > 3000 || c.dist < 60) continue;
    const r = ring.r * c.s;
    if (r < 3) return;
    const pulse = 0.6 + 0.4 * Math.sin(now * 0.005);
    ctx.strokeStyle = ring.fireId === -1 ? 'rgba(90,200,255,' + pulse + ')' : 'rgba(255,190,60,' + pulse + ')';
    ctx.lineWidth = Math.max(2, r * 0.05);
    ctx.beginPath(); ctx.ellipse(c.x, c.y, r, r * 0.32, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = 'bold ' + Math.max(11, Math.min(15, r * 0.1)) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(ring.fireId === -1 ? 'SCOOP ZONE' : 'DROP HERE', c.x, c.y - r * 0.36 - 6);
  }
}

function drawPlane(ctx, state) {
  const { w, h } = state;
  const cx = w / 2, cy = h * 0.66;
  const bank = state.world.plane.roll;
  const bob = Math.sin(state.time * 2.1) * 2;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.rotate(bank * 0.9);
  ctx.scale(1, 1 - Math.abs(bank) * 0.12);
  // Wings (rear chase view).
  ctx.fillStyle = '#dfe3e8';
  ctx.beginPath(); ctx.ellipse(0, 6, 190, 26, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c33';
  ctx.fillRect(-190, -2, 46, 14);
  ctx.fillRect(144, -2, 46, 14);
  // Fuselage / tail cone.
  const fg = ctx.createLinearGradient(0, -70, 0, 70);
  fg.addColorStop(0, '#f4f6f8'); fg.addColorStop(0.55, '#e8b13c'); fg.addColorStop(1, '#b3271e');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(0, -78);
  ctx.quadraticCurveTo(34, -60, 30, 10);
  ctx.quadraticCurveTo(28, 62, 0, 74);
  ctx.quadraticCurveTo(-28, 62, -30, 10);
  ctx.quadraticCurveTo(-34, -60, 0, -78);
  ctx.closePath(); ctx.fill();
  // Tail fin + stabilisers.
  ctx.fillStyle = '#b3271e';
  ctx.beginPath(); ctx.moveTo(0, -78); ctx.lineTo(-16, -108); ctx.lineTo(16, -108); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#dfe3e8';
  ctx.beginPath(); ctx.ellipse(0, -66, 52, 10, 0, 0, Math.PI * 2); ctx.fill();
  // Red cheatline + "TANKER 07" + water tank hatches.
  ctx.fillStyle = '#b3271e';
  ctx.fillRect(-30, 18, 60, 8);
  ctx.fillStyle = '#20242a';
  ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('TANKER 07', 0, 44);
  ctx.fillStyle = '#7fb8d8';
  ctx.fillRect(-18, -34, 36, 10);
  // Twin engines + prop blur.
  for (const ex of [-58, 58]) {
    ctx.fillStyle = '#3a4048';
    ctx.beginPath(); ctx.ellipse(ex, 4, 15, 20, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(200,220,235,0.35)';
    ctx.beginPath(); ctx.ellipse(ex, 4, 24, 24, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Water drop stream when dropping.
  if (state.world.plane.dropping) {
    ctx.fillStyle = 'rgba(150,215,255,0.85)';
    ctx.beginPath(); ctx.moveTo(-14, 74); ctx.lineTo(14, 74); ctx.lineTo(34, 150); ctx.lineTo(-34, 150); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // Scoop spray.
  if (state.world.plane.scooping) {
    ctx.fillStyle = 'rgba(180,225,255,0.8)';
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      ctx.beginPath(); ctx.arc(cx + Math.cos(a) * (20 + i * 6), cy + 70 + Math.sin(a) * 8, 3, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function dial(ctx, x, y, r, label, value, min, max, unit, color) {
  ctx.save();
  ctx.translate(x, y);
  const g = ctx.createRadialGradient(0, 0, 2, 0, 0, r);
  g.addColorStop(0, '#1b2b22'); g.addColorStop(1, '#060a08');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8fae9c'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1;
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (r - 4), Math.sin(a) * (r - 4));
    ctx.lineTo(Math.cos(a) * (r - 10), Math.sin(a) * (r - 10));
    ctx.stroke();
  }
  const frac = clamp((value - min) / (max - min), 0, 1);
  const a = Math.PI * 0.75 + frac * Math.PI * 1.5;
  ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * (r - 12), Math.sin(a) * (r - 12)); ctx.stroke();
  // Lit needle tip.
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(Math.cos(a) * (r - 12), Math.sin(a) * (r - 12), 3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8fff2';
  ctx.font = 'bold ' + Math.max(9, r * 0.32) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(value)), 0, r * 0.42);
  ctx.fillStyle = '#9fc4ae';
  ctx.font = Math.max(8, r * 0.24) + 'px system-ui, sans-serif';
  ctx.fillText(label + (unit ? ' ' + unit : ''), 0, r + 13);
  ctx.restore();
}

function glass(ctx, x, y, w, h, r) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,18,14,0.55)';
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawDashboard(ctx, state) {
  const { w, h } = state;
  const p = state.world.plane;
  const dh = Math.max(96, h * 0.17);
  const dy = h - dh;
  ctx.fillStyle = 'rgba(10,16,13,0.92)';
  ctx.fillRect(0, dy, w, dh);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, dy, w, 2);
  const r = Math.min(34, (dh - 34) / 2);
  const cy = dy + dh / 2 - 6;
  const xs = [0.08, 0.22, 0.36, 0.5, 0.64, 0.78].map((f) => w * f);
  dial(ctx, xs[0], cy, r, 'ALT', p.alt * 3.28, 0, 3000, 'ft', '#7fd8ff');
  dial(ctx, xs[1], cy, r, 'SPD', p.speed * 1.94, 0, 230, 'kt', '#ffd23e');
  dial(ctx, xs[2], cy, r, 'HDG', ((p.hdg * 180 / Math.PI) % 360 + 360) % 360, 0, 360, '°', '#ff9a3d');
  dial(ctx, xs[3], cy, r, 'WATER', p.water / PLANE.tankMax * 100, 0, 100, '%', '#5fb8e8');
  dial(ctx, xs[4], cy, r, 'FUEL', p.fuel, 0, 100, '%', '#7be495');
  dial(ctx, xs[5], cy, r, 'RPM', p.throttle * 100, 0, 100, '%', '#e88bb0');
  // Throttle + damage bars at the right.
  const bx = w * 0.9, bw = Math.min(110, w * 0.09);
  ctx.fillStyle = '#e8fff2'; ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('THR ' + Math.round(p.throttle * 100) + '%', bx, dy + 20);
  ctx.fillStyle = '#223028'; ctx.fillRect(bx, dy + 26, bw, 10);
  ctx.fillStyle = '#ffd23e'; ctx.fillRect(bx, dy + 26, bw * p.throttle, 10);
  ctx.fillStyle = p.damage > 60 ? '#ff5a3c' : '#e8fff2';
  ctx.fillText('DMG ' + Math.round(p.damage) + '%', bx, dy + 56);
  ctx.fillStyle = '#223028'; ctx.fillRect(bx, dy + 62, bw, 10);
  ctx.fillStyle = p.damage > 60 ? '#ff5a3c' : '#7be495'; ctx.fillRect(bx, dy + 62, bw * (p.damage / 100), 10);
  if (p.water <= 0) {
    ctx.fillStyle = '#ff8a5c'; ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('TANK EMPTY — SCOOP!', bx, dy + 88);
  }
}

function drawHUD(ctx, state) {
  const { w } = state;
  const p = state.world.plane;
  const m = state.world.mission;
  const hdgDeg = ((p.hdg * 180 / Math.PI) % 360 + 360) % 360;
  const live = state.world.fires.filter((f) => f.alive).length;
  glass(ctx, 12, 12, 250, 64, 10);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'left';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('ALT ' + Math.round(p.alt * 3.28) + ' ft', 24, 34);
  ctx.fillText('SPD ' + Math.round(p.speed * 1.94) + ' kt', 24, 56);
  ctx.fillText('HDG ' + String(Math.round(hdgDeg)).padStart(3, '0') + '°', 24, 70 - 2);
  glass(ctx, 274, 12, 210, 64, 10);
  ctx.fillStyle = '#9fd8ff';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText('WATER ' + Math.round(p.water / PLANE.tankMax * 100) + '%', 286, 34);
  ctx.fillStyle = '#ffd23e';
  ctx.fillText('SCORE ' + Math.round(state.world.score), 286, 56);
  glass(ctx, w - 222, 12, 210, 64, 10);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText('⏱ ' + fmtTime(state.world.time) + ' / ' + fmtTime(m.timeLimit), w - 210, 34);
  ctx.fillStyle = live ? '#ff8a5c' : '#7be495';
  ctx.fillText('🔥 ' + live + ' FIRE FRONT' + (live === 1 ? '' : 'S'), w - 210, 56);
  // Mission banner + message.
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(m.name + '  •  ' + m.goal, w / 2, 96);
  if (state.world.messageT > 0) {
    ctx.fillStyle = 'rgba(8,18,14,0.7)';
    const tw = ctx.measureText(state.world.message).width + 28;
    ctx.beginPath(); ctx.roundRect(w / 2 - tw / 2, 108, tw, 30, 8); ctx.fill();
    ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(state.world.message, w / 2, 128);
  }
  // Compass strip.
  ctx.fillStyle = 'rgba(8,18,14,0.5)';
  ctx.fillRect(w / 2 - 130, 12, 260, 20);
  ctx.fillStyle = '#fff'; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center';
  for (const [deg, lab] of [[0, 'N'], [90, 'E'], [180, 'S'], [270, 'W']]) {
    let off = ((deg - hdgDeg + 540) % 360) - 180;
    if (Math.abs(off) < 120) ctx.fillText(lab, w / 2 + off * 1.1, 27);
  }
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath(); ctx.moveTo(w / 2, 12); ctx.lineTo(w / 2 - 5, 4); ctx.lineTo(w / 2 + 5, 4); ctx.closePath(); ctx.fill();
}

function fmtTime(t) {
  const s = Math.max(0, Math.floor(t));
  return String(Math.floor(s / 60)).padStart(1, '0') + ':' + String(s % 60).padStart(2, '0');
}

function drawCockpitFrame(ctx, state) {
  const { w, h } = state;
  // Windshield pillars + glare for the cockpit camera.
  ctx.fillStyle = 'rgba(12,18,14,0.96)';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w * 0.16, 0); ctx.lineTo(w * 0.1, h * 0.42); ctx.lineTo(0, h * 0.42); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(w, 0); ctx.lineTo(w * 0.84, 0); ctx.lineTo(w * 0.9, h * 0.42); ctx.lineTo(w, h * 0.42); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.beginPath(); ctx.moveTo(w * 0.3, 0); ctx.lineTo(w * 0.42, 0); ctx.lineTo(w * 0.2, h * 0.4); ctx.lineTo(w * 0.12, h * 0.4); ctx.closePath(); ctx.fill();
  // Yoke.
  ctx.strokeStyle = '#20242a'; ctx.lineWidth = 10; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(w / 2 - 60, h * 0.62); ctx.quadraticCurveTo(w / 2, h * 0.56, w / 2 + 60, h * 0.62); ctx.stroke();
}

function drawTitle(ctx, state) {
  const { w, h } = state;
  ctx.fillStyle = 'rgba(6,12,9,0.55)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb35c';
  ctx.font = 'bold ' + Math.min(64, w * 0.055) + 'px system-ui, sans-serif';
  ctx.fillText('🔥 WILDFIRE AIRTANKER', w / 2, h * 0.24);
  ctx.fillStyle = '#fff';
  ctx.font = Math.min(20, w * 0.02) + 'px system-ui, sans-serif';
  ctx.fillText('Scoop the lake. Drown the fire lines. Save Pinecrest town.', w / 2, h * 0.24 + 36);
  const missions = state.world ? null : null;
  ctx.font = 'bold 17px system-ui, sans-serif';
  const rows = [
    ['1', 'FIRE LINE', 'Drop on all 5 fronts — 7:00'],
    ['2', 'LAKE SCOOP TIME TRIAL', '3 full tanks on the rings — 5:00'],
    ['3', 'TOWN DEFENCE', 'Hold the fire off Pinecrest — 4:00'],
  ];
  rows.forEach(([k, name, desc], i) => {
    const y = h * 0.42 + i * 56;
    ctx.fillStyle = i === state.missionIndex ? 'rgba(255,179,92,0.9)' : 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.roundRect(w / 2 - 300, y - 26, 600, 44, 10); ctx.fill();
    ctx.fillStyle = '#10160f';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText('[' + k + ']  ' + name + '   —   ' + desc, w / 2, y + 4);
  });
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('Arrows / WASD — fly   •   Shift — throttle up   •   Space — drop water', w / 2, h * 0.42 + 3 * 56 + 14);
  ctx.fillText('Fly low over the blue lake to scoop   •   C — chase / cockpit camera   •   P — pause   •   M — sound', w / 2, h * 0.42 + 3 * 56 + 38);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 15px system-ui, sans-serif';
  const best = state.bestText || '';
  ctx.fillText(best || 'Press 1, 2 or 3 to fly a mission — or click to start', w / 2, h * 0.42 + 3 * 56 + 72);
}

function drawOver(ctx, state) {
  const { w, h } = state;
  ctx.fillStyle = 'rgba(6,12,9,0.72)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = state.world.won ? '#7be495' : '#ff8a5c';
  ctx.font = 'bold ' + Math.min(52, w * 0.05) + 'px system-ui, sans-serif';
  ctx.fillText(state.world.won ? '🏆 MISSION COMPLETE' : '✈️ MISSION FAILED', w / 2, h * 0.36);
  ctx.fillStyle = '#fff';
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText(state.world.overReason, w / 2, h * 0.36 + 40);
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('SCORE ' + Math.round(state.world.score) + '   •   DROPS ' + state.world.drops + '   •   SCOOPS ' + state.world.scoops + '   •   TIME ' + fmtTime(state.world.time), w / 2, h * 0.36 + 84);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(state.bestText || '', w / 2, h * 0.36 + 118);
  ctx.fillStyle = '#fff';
  ctx.fillText('Press R to fly again — 1 / 2 / 3 to change mission', w / 2, h * 0.36 + 152);
}

export function drawWorld(ctx, state, now) {
  const world = state.world;
  const p = world.plane;
  const fireHeat = clamp(world.fires.filter((f) => f.alive).length / 5, 0, 1) * 0.7;
  state.horizonY = state.h * (0.42 + clamp(p.pitch * 0.4, -0.08, 0.08) - clamp((p.alt - 120) / 4000, -0.05, 0.06));
  skyGradient(ctx, state.w, state.h, state.horizonY, fireHeat);
  drawMountains(ctx, state);
  drawGround(ctx, state);
  drawLake(ctx, state);
  drawTown(ctx, state);
  drawTrees(ctx, state);
  drawRings(ctx, state, now);
  drawFires(ctx, state, now);
  if (state.camera === 'cockpit') {
    // Cockpit: plane hidden, windshield frame + bigger dashboard.
    drawCockpitFrame(ctx, state);
  } else {
    drawPlane(ctx, state);
  }
  drawHUD(ctx, state);
  drawDashboard(ctx, state);
}

export function render(ctx, state, now) {
  const { w, h } = state;
  ctx.clearRect(0, 0, w, h);
  if (state.screen === SCREEN_TITLE) {
    // Title over a live scenic backdrop.
    drawWorld(ctx, { ...state, world: state.world }, now);
    drawTitle(ctx, state);
    return;
  }
  drawWorld(ctx, state, now);
  if (state.screen === SCREEN_PAUSE) {
    ctx.fillStyle = 'rgba(6,12,9,0.6)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText('⏸ PAUSED', w / 2, h * 0.4);
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('P to resume  •  R to restart  •  1 / 2 / 3 to change mission  •  C camera  •  M sound', w / 2, h * 0.4 + 40);
  } else if (state.screen === SCREEN_OVER) {
    drawOver(ctx, state);
  }
}
