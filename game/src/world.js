// Velvet Vault — geometry, cover and the three hand-built levels.

import { PALETTE, mulberry32 } from './config.js';

// An axis-aligned rectangle the burglar cannot walk through and guards cannot
// see through. `kind` decides how it is drawn and whether it counts as cover.
//   case     glass display case  — blocks movement AND line of sight
//   pillar   stone column        — blocks movement AND line of sight
//   statue   tall sculpture      — blocks movement AND line of sight
//   plant    broad potted plant  — blocks movement, softens sight
//   wall     level boundary      — blocks movement AND line of sight
export function rect(x, y, w, h, kind = 'case') {
  return { x, y, w, h, kind, left: x, top: y, right: x + w, bottom: y + h };
}

export function pointInRect(px, py, r) {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

// Line segment a-b against rectangle r: true when the segment clips the box.
export function segHitsRect(ax, ay, bx, by, r) {
  const minx = Math.min(ax, bx), maxx = Math.max(ax, bx);
  const miny = Math.min(ay, by), maxy = Math.max(ay, by);
  if (maxx < r.x || minx > r.x + r.w || maxy < r.y || miny > r.y + r.h) return false;
  const dx = bx - ax, dy = by - ay;
  // Liang-Barsky clip against the box; any t in [0,1] that survives is a hit.
  let t0 = 0, t1 = 1;
  const clip = (p, q) => {
    if (p === 0) return q >= 0;
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
    else { if (t < t0) return false; if (t < t1) t1 = t; }
    return true;
  };
  if (!clip(-dx, ax - r.x)) return false;
  if (!clip(dx, r.x + r.w - ax)) return false;
  if (!clip(-dy, ay - r.y)) return false;
  if (!clip(dy, r.y + r.h - ay)) return false;
  return true;
}

// Whether the straight line between two points is clear of every `blockers`
// rectangle except those in `skip` (the mover's own soft cover is not skipped).
export function lineClear(ax, ay, bx, by, blockers, skip = null) {
  for (const r of blockers) {
    if (r === skip) continue;
    if (segHitsRect(ax, ay, bx, by, r)) return false;
  }
  return true;
}

// Collide a circle (cx, cy, radius) against every blocker, returning the
// closest resolution vector so the player slides along walls instead of through.
export function collideCircle(cx, cy, radius, blockers, skip = null) {
  let ox = 0, oy = 0;
  for (const r of blockers) {
    if (r === skip) continue;
    const nearX = Math.max(r.x, Math.min(cx, r.x + r.w));
    const nearY = Math.max(r.y, Math.min(cy, r.y + r.h));
    const dx = cx - nearX, dy = cy - nearY;
    const d2 = dx * dx + dy * dy;
    if (d2 >= radius * radius) continue;
    let d = Math.sqrt(d2);
    if (d < 0.0001) {
      // Centre inside the box: push out along the smallest overlap axis.
      const left = cx - r.x, right = r.x + r.w - cx;
      const top = cy - r.y, bottom = r.y + r.h - cy;
      const m = Math.min(left, right, top, bottom);
      if (m === left) { ox += left - radius; }
      else if (m === right) { ox -= right - radius; }
      else if (m === top) { oy += top - radius; }
      else { oy -= bottom - radius; }
      continue;
    }
    const push = (radius - d) / d;
    ox += dx * push; oy += dy * push;
  }
  return { x: ox, y: oy };
}

// Which detection multiplier the floor patch under (x, y) carries.
// Shadow zones slow detection; moonlight pools speed it up.
export function floorLighting(x, y, level) {
  for (const z of level.shadows) {
    if (pointInRect(x, y, z)) return 'shadow';
  }
  for (const z of level.moon) {
    if (pointInRect(x, y, z)) return 'moon';
  }
  return 'lit';
}

// Which surface a floor point is: 'velvet' on a carpet (silent but takes a
// trace), 'marble' otherwise (noisy, no trace). Shadows and moonlight are
// lighting modifiers on top, handled by floorLighting.
export function floorSurface(x, y, level) {
  for (const c of level.carpets || []) {
    if (pointInRect(x, y, c)) return 'velvet';
  }
  return 'marble';
}

// ---- levels ----

function gallery(rng) {
  return {
    name: 'Gallery',
    sub: 'Slip past the evening watch',
    w: 1280, h: 720,
    start: { x: 80, y: 360 },
    gem: { x: 640, y: 190, taken: false, inVault: false, color: 'topaz' },
    vaultDoor: null,
    exit: { x: 1210, y: 640, w: 58, h: 58 },
    blockers: [
      rect(0, 0, 1280, 46, 'wall'), rect(0, 674, 1280, 46, 'wall'),
      rect(0, 46, 46, 628, 'wall'), rect(1234, 46, 46, 628, 'wall'),
      // Display cases dotted around the room.
      rect(200, 150, 130, 64, 'case'), rect(480, 140, 120, 60, 'case'),
      rect(760, 150, 130, 64, 'case'), rect(1010, 150, 96, 60, 'case'),
      rect(170, 470, 120, 64, 'case'), rect(430, 480, 120, 60, 'case'),
      rect(700, 470, 130, 64, 'case'), rect(960, 470, 120, 64, 'case'),
      // A broken statue in the middle and a few pillars.
      rect(618, 330, 44, 60, 'statue'),
      rect(330, 300, 46, 46, 'pillar'), rect(900, 300, 46, 46, 'pillar'),
      rect(300, 560, 40, 40, 'plant'), rect(940, 560, 40, 40, 'plant'),
      rect(560, 560, 42, 42, 'plant'),
    ],
    shadows: [
      rect(250, 250, 150, 150, 'shadow'), rect(880, 240, 150, 150, 'shadow'),
      rect(380, 560, 120, 90, 'shadow'),
    ],
    moon: [
      rect(560, 200, 170, 130, 'moon'), rect(600, 540, 120, 90, 'moon'),
    ],
    carpets: [
      carpet(590, 40, 100, 282), carpet(120, 250, 140, 80), carpet(1020, 250, 140, 80),
    ],
    guards: [
      { x: 350, y: 250, path: [[240, 180], [240, 430], [520, 430], [520, 180]], pause: 1.4 },
      { x: 930, y: 250, path: [[1040, 180], [1040, 430], [760, 430], [760, 180]], pause: 1.2 },
      { x: 640, y: 500, path: [[520, 560], [520, 620], [760, 620], [760, 560]], pause: 1.6 },
    ],
    cameras: [
      { x: 128, y: 160, sweep: 90, base: -35 },
      { x: 1152, y: 470, sweep: 90, base: 145 },
    ],
    coins: [
      { x: 290, y: 205 }, { x: 455, y: 205 }, { x: 830, y: 205 },
      { x: 300, y: 520 }, { x: 985, y: 520 }, { x: 610, y: 585 },
    ],
  };
}

function rotunda(rng) {
  return {
    name: 'Rotunda',
    sub: 'The cameras sweep in pairs',
    w: 1280, h: 720,
    start: { x: 90, y: 90 },
    gem: { x: 640, y: 360, taken: false, inVault: false, color: 'emerald' },
    vaultDoor: null,
    exit: { x: 640, y: 120, w: 58, h: 58 },
    blockers: [
      rect(0, 0, 1280, 46, 'wall'), rect(0, 674, 1280, 46, 'wall'),
      rect(0, 46, 46, 628, 'wall'), rect(1234, 46, 46, 628, 'wall'),
      // A ring of pillars around a central open floor.
      rect(430, 150, 56, 56, 'pillar'), rect(794, 150, 56, 56, 'pillar'),
      rect(430, 500, 56, 56, 'pillar'), rect(794, 500, 56, 56, 'pillar'),
      rect(200, 250, 120, 60, 'case'), rect(960, 250, 120, 60, 'case'),
      rect(200, 430, 120, 60, 'case'), rect(960, 430, 120, 60, 'case'),
      // Two tall statues flanking the centre, and plants in the corners.
      rect(560, 320, 46, 66, 'statue'), rect(674, 320, 46, 66, 'statue'),
      rect(150, 140, 44, 44, 'plant'), rect(1086, 140, 44, 44, 'plant'),
      rect(150, 540, 44, 44, 'plant'), rect(1086, 540, 44, 44, 'plant'),
    ],
    shadows: [
      rect(300, 200, 120, 110, 'shadow'), rect(860, 200, 120, 110, 'shadow'),
      rect(300, 420, 120, 110, 'shadow'), rect(860, 420, 120, 110, 'shadow'),
      rect(560, 210, 160, 90, 'shadow'),
    ],
    moon: [
      rect(560, 300, 160, 120, 'moon'),
    ],
    carpets: [
      carpet(604, 178, 72, 422),
      carpet(180, 300, 130, 80), carpet(970, 300, 130, 80),
    ],
    guards: [
      { x: 640, y: 200, path: [[640, 200], [640, 520]], pause: 1.0 },
      { x: 250, y: 360, path: [[250, 280], [250, 440]], pause: 0.8 },
      { x: 1030, y: 360, path: [[1030, 280], [1030, 440]], pause: 0.8 },
      { x: 640, y: 600, path: [[300, 600], [300, 640], [980, 640], [980, 600]], pause: 1.5 },
    ],
    cameras: [
      { x: 320, y: 360, sweep: 90, base: 0 },
      { x: 960, y: 360, sweep: 90, base: 180 },
    ],
    coins: [
      { x: 640, y: 260 }, { x: 250, y: 350 }, { x: 1030, y: 350 },
      { x: 640, y: 460 }, { x: 480, y: 130 }, { x: 800, y: 130 },
    ],
  };
}

function atrium(rng) {
  return {
    name: 'Atrium',
    sub: 'The skybridge wing, under glass',
    w: 1280, h: 720,
    start: { x: 90, y: 90 },
    gem: { x: 640, y: 360, taken: false, inVault: false, color: 'ruby' },
    vaultDoor: null,
    exit: { x: 1210, y: 640, w: 58, h: 58 },
    blockers: [
      rect(0, 0, 1280, 46, 'wall'), rect(0, 674, 1280, 46, 'wall'),
      rect(0, 46, 46, 628, 'wall'), rect(1234, 46, 46, 628, 'wall'),
      // A double row of pillars framing a wide centre lane.
      rect(300, 130, 50, 50, 'pillar'), rect(930, 130, 50, 50, 'pillar'),
      rect(300, 540, 50, 50, 'pillar'), rect(930, 540, 50, 50, 'pillar'),
      rect(430, 200, 110, 56, 'case'), rect(740, 200, 110, 56, 'case'),
      rect(430, 470, 110, 56, 'case'), rect(740, 470, 110, 56, 'case'),
      // Statues flanking the central moonlight pool.
      rect(560, 300, 44, 60, 'statue'), rect(676, 300, 44, 60, 'statue'),
      rect(150, 300, 44, 44, 'plant'), rect(1086, 300, 44, 44, 'plant'),
      rect(150, 200, 40, 40, 'plant'), rect(1090, 500, 40, 40, 'plant'),
    ],
    shadows: [
      rect(250, 250, 130, 120, 'shadow'), rect(900, 250, 130, 120, 'shadow'),
      rect(560, 480, 160, 90, 'shadow'),
    ],
    moon: [
      rect(560, 300, 160, 120, 'moon'),
      rect(150, 480, 120, 90, 'moon'), rect(1010, 180, 120, 90, 'moon'),
    ],
    carpets: [
      carpet(590, 40, 100, 282), carpet(590, 420, 100, 240),
      carpet(120, 300, 140, 80), carpet(1020, 300, 140, 80),
    ],
    guards: [
      { x: 350, y: 200, path: [[250, 180], [250, 420], [500, 420], [500, 180]], pause: 1.2 },
      { x: 930, y: 200, path: [[1030, 180], [1030, 420], [780, 420], [780, 180]], pause: 1.2 },
      { x: 640, y: 600, path: [[540, 620], [540, 560], [740, 560], [740, 620]], pause: 1.4 },
      { x: 400, y: 540, path: [[400, 480], [400, 560]], pause: 1.0 },
    ],
    cameras: [
      { x: 128, y: 160, sweep: 90, base: -35 },
      { x: 1152, y: 470, sweep: 90, base: 145 },
      { x: 640, y: 120, sweep: 90, base: 90 },
    ],
    // Two laser beams guarding the centre lane near the gem.
    lasers: [
      { x1: 500, y1: 430, x2: 500, y2: 560 },
      { x1: 780, y1: 430, x2: 780, y2: 560 },
    ],
    coins: [
      { x: 300, y: 205 }, { x: 455, y: 205 }, { x: 980, y: 205 },
      { x: 640, y: 260 }, { x: 300, y: 520 }, { x: 980, y: 520 },
    ],
  };
}

function vault(rng) {
  return {
    name: 'Vault',
    sub: 'The sapphire waits in the heart',
    w: 1280, h: 720,
    start: { x: 90, y: 360 },
    gem: { x: 640, y: 360, taken: false, inVault: true, color: 'sapphire' },
    vaultDoor: { x: 580, y: 230, w: 120, h: 26, open: false },
    exit: { x: 1210, y: 120, w: 58, h: 58 },
    blockers: [
      rect(0, 0, 1280, 46, 'wall'), rect(0, 674, 1280, 46, 'wall'),
      rect(0, 46, 46, 628, 'wall'), rect(1234, 46, 46, 628, 'wall'),
      // A vault room separated by an inner wall with a lockable door gap.
      rect(0, 256, 560, 26, 'wall'),
      rect(720, 256, 514, 26, 'wall'),
      // The central pedestal holding the sapphire, and cover around it.
      rect(620, 340, 40, 40, 'pedestal'),
      rect(300, 120, 110, 60, 'case'), rect(870, 120, 110, 60, 'case'),
      rect(300, 560, 110, 60, 'case'), rect(870, 560, 110, 60, 'case'),
      rect(430, 420, 48, 48, 'pillar'), rect(802, 420, 48, 48, 'pillar'),
      rect(160, 400, 44, 44, 'plant'), rect(1076, 400, 44, 44, 'plant'),
    ],
    shadows: [
      rect(80, 300, 120, 110, 'shadow'), rect(1080, 300, 120, 110, 'shadow'),
      rect(500, 130, 120, 90, 'shadow'),
    ],
    moon: [
      rect(560, 300, 160, 120, 'moon'),
    ],
    carpets: [
      carpet(560, 40, 160, 150), carpet(598, 282, 84, 360), carpet(60, 40, 150, 90), carpet(1070, 40, 150, 90),
      carpet(90, 560, 150, 90), carpet(1040, 560, 150, 90),
    ],
    guards: [
      { x: 200, y: 400, path: [[160, 340], [160, 460]], pause: 1.0 },
      { x: 1080, y: 400, path: [[1120, 340], [1120, 460]], pause: 1.0 },
      { x: 640, y: 100, path: [[400, 100], [400, 150], [880, 150], [880, 100]], pause: 1.4 },
      { x: 640, y: 620, path: [[400, 620], [400, 570], [880, 570], [880, 620]], pause: 1.4 },
      { x: 500, y: 470, path: [[470, 470], [470, 560], [810, 560], [810, 470]], pause: 1.2 },
    ],
    cameras: [
      { x: 640, y: 380, sweep: 70, base: 0 },
      { x: 150, y: 120, sweep: 90, base: 45 },
    ],
    // A laser trip-grid guarding the sapphire: cross a beam and the alarm
    // escalates. Emitters sit at each end of each beam.
    lasers: [
      { x1: 586, y1: 300, x2: 586, y2: 640 },
      { x1: 694, y1: 300, x2: 694, y2: 640 },
      { x1: 560, y1: 640, x2: 720, y2: 640 },
    ],
    coins: [
      { x: 360, y: 320 }, { x: 920, y: 320 }, { x: 640, y: 250 },
      { x: 360, y: 480 }, { x: 920, y: 480 },
    ],
  };
}

const BUILDERS = [gallery, rotunda, atrium, vault];

export function levelCount() {
  return BUILDERS.length;
}

// A rug laid between two points on the floor (used to fill empty corridors).
function carpet(x, y, w, h) {
  return { x, y, w, h, kind: 'carpet' };
}

export function buildLevel(index, seed = 1) {
  const rng = mulberry32(seed * 1000 + index * 77);
  const level = BUILDERS[index % BUILDERS.length](rng);
  level.index = index;
  // Give each display case a cycled artefact so neighbours do not all show the
  // same vase; pure decoration, no gameplay.
  const cycle = ['vase', 'chalice', 'crown', 'gem'];
  let ci = 0;
  for (const b of level.blockers) {
    if (b.kind === 'case') { b.artefact = cycle[ci % cycle.length]; ci++; }
  }
  if (!level.gem.color) level.gem.color = 'sapphire';
  return level;
}
