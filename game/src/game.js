// Velvet Vault — the game state and every system that mutates it:
// movement, guard patrols and chases, vision cones and detection, decoy
// coins, the alarm state, lockpicking, scoring and the win/caught paths.

import {
  PALETTE, PLAYER, DETECT, GUARD, CAMERA, COIN_SCORE, TRACE, LASER, ALARM, RATING,
} from './config.js';
import {
  lineClear, collideCircle, floorLighting, buildLevel, floorSurface,
} from './world.js';
import { sfx } from './audio.js';

export const STATE = {
  TITLE: 'title', PLAY: 'play', PAUSED: 'paused', CAUGHT: 'caught', VICTORY: 'victory',
};

export function createGame() {
  const g = {
    state: STATE.TITLE,
    levelIndex: 0,
    level: buildLevel(0),
    player: { x: 0, y: 0, dir: 1, moving: false, sprinting: false, crouching: false },
    guards: [],
    cameras: [],
    coins: [],
    decoys: [],
    noiseRings: [],
    detection: 0,
    alarm: false,
    alarmTime: 0,
    spottedTime: 0,
    lockpick: null,
    gemTaken: false,
    score: 0,
    spots: 0,
    coinsLeft: 0,
    elapsed: 0,
    finished: false,
    status: '',
    time: 0,
    footprints: [],
    laserTrip: 0,
    alarmStage: 0,
    chaseMul: 1,
    noise: 0,
    tutorial: 0,
  };
  reset(g, 0);
  g.state = STATE.TITLE;
  return g;
}

function reset(g, levelIndex) {
  g.level = buildLevel(levelIndex);
  g.levelIndex = levelIndex;
  g.player = {
    x: g.level.start.x, y: g.level.start.y, dir: 1,
    moving: false, sprinting: false, crouching: false,
  };
  g.guards = g.level.guards.map((gg) => ({
    x: gg.x, y: gg.y, facing: 0, wp: 0, pause: 0,
    path: gg.path, pauseBase: gg.pause || 1.2,
    mode: 'patrol', detect: 0, lastKnown: null, alert: 0,
  }));
  g.cameras = g.level.cameras.map((c) => ({ x: c.x, y: c.y, base: c.base, sweep: c.sweep, angle: c.base }));
  g.coins = g.level.coins.map((c) => ({ x: c.x, y: c.y, taken: false }));
  g.decoys = [];
  g.noiseRings = [];
  g.detection = 0;
  g.alarm = false;
  g.alarmTime = 0;
  g.spottedTime = 0;
  g.lockpick = null;
  g.gemTaken = false;
  g.level.gem.taken = false;
  g.spots = 0;
  g.coinsLeft = g.coins.length;
  g.elapsed = 0;
  g.finished = false;
  g.status = g.level.sub;
  g.state = STATE.PLAY;
  g.footprints = [];
  g.laserTrip = 0;
  g.alarmStage = 0;
  g.chaseMul = 1;
  g.noise = 0;
  g.tutorial = 7;
}

export function startLevel(g, index) {
  reset(g, index);
}

export function backToTitle(g) {
  g.state = STATE.TITLE;
}

// ---- movement ----

export function updatePlayer(g, input, dt) {
  const p = g.player;
  let mx = input.moveX, my = input.moveY;
  const len = Math.hypot(mx, my);
  if (len > 1) { mx /= len; my /= len; }
  const crouch = input.crouch && !input.sprint;
  const sprint = input.sprint && !input.crouch && len > 0;
  const speed = sprint ? PLAYER.sprint : crouch ? PLAYER.crouch : PLAYER.walk;

  p.sprinting = sprint;
  p.crouching = crouch;
  p.moving = len > 0.0001;

  let nx = p.x + mx * speed * dt;
  let ny = p.y + my * speed * dt;
  const res = collideCircle(nx, ny, PLAYER.radius, g.level.blockers);
  nx += res.x; ny += res.y;
  p.x = Math.max(PLAYER.radius, Math.min(g.level.w - PLAYER.radius, nx));
  p.y = Math.max(PLAYER.radius, Math.min(g.level.h - PLAYER.radius, ny));
  if (Math.abs(mx) > 0.1) p.dir = mx > 0 ? 1 : -1;

  if (p.moving) {
    const surface = floorSurface(p.x, p.y, g.level);
    if (surface === 'velvet') {
      // Velvet is silent: no noise ring, but it takes a trace.
      layFootprint(g, p.x, p.y);
      g.noise = Math.max(0, g.noise - dt * 1.5);
    } else if (sprint) {
      g.noiseRings.push({ x: p.x, y: p.y, r: 6, life: 0.55, max: 0.55, strong: true, ping: false });
      sfx.footstep(false);
      g.noise = 1;
    } else if (!crouch) {
      g.noiseRings.push({ x: p.x, y: p.y, r: 4, life: 0.4, max: 0.4, strong: false, ping: false });
      sfx.footstep(true);
      g.noise = 0.55;
    }
  } else {
    g.noise = Math.max(0, g.noise - dt * 2.5);
  }
}

// ---- footprints: marble is noisy, velvet is silent but takes a trace ----

function layFootprint(g, x, y) {
  const last = g.footprints.length ? g.footprints[g.footprints.length - 1] : null;
  if (last && !last.fake && Math.hypot(last.x - x, last.y - y) < TRACE.spacing) return;
  g.footprints.push({ x, y, life: TRACE.life, max: TRACE.life, fake: false });
  if (g.footprints.length > TRACE.maxPrints) g.footprints.shift();
}

function plantFakePrints(g) {
  const p = g.player;
  const dir = p.dir >= 0 ? 1 : -1;
  for (let i = 0; i < TRACE.plantCount; i++) {
    g.footprints.push({
      x: p.x + dir * (i + 1) * TRACE.plantSpacing,
      y: p.y,
      life: TRACE.fakeLife,
      max: TRACE.fakeLife,
      fake: true,
    });
  }
  sfx.coinPing();
}

// The freshest print a guard can see, real or planted: guards cannot tell a
// real trail from a planted lure, which is what makes the lure work.
function nearestTrackedPrint(g, grd) {
  let best = null, bd = Infinity;
  for (const fp of g.footprints) {
    const age = 1 - fp.life / (fp.max || TRACE.life);
    if (age > TRACE.trackAge / (fp.max || TRACE.life)) continue;
    const d = Math.hypot(fp.x - grd.x, fp.y - grd.y);
    if (d > TRACE.trackRange || d >= bd) continue;
    if (!lineClear(grd.x, grd.y, fp.x, fp.y, g.level.blockers)) continue;
    best = fp; bd = d;
  }
  return best;
}

function distToSeg(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + t * dx, cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

// A laser beam crossed: the alarm rises a stage and the meter jumps.
function tripLaser(g) {
  escalateAlarm(g);
  g.detection = Math.min(DETECT.catchAt, g.detection + 40);
  sfx.alarm();
  g.status = 'Laser tripped! The alarm rises.';
}

function escalateAlarm(g) {
  if (!g.alarm) {
    g.alarm = true;
    g.alarmTime = 0;
    g.spottedTime = 0;
    g.spots++;
  }
  g.alarmStage = Math.min(ALARM.stages.length - 1, g.alarmStage + 1);
}

// ---- guards ----

export function updateGuards(g, dt) {
  const blockers = g.level.blockers;
  for (const grd of g.guards) {
    grd.alert = Math.max(0, grd.alert - dt);
    grd.detect = Math.max(0, grd.detect - DETECT.decay * dt * 0.35);

    // A decoy ping nearby pulls a patrol/investigate guard toward it, and a
    // fresh footprint pulls one onto your trail. A ping overrides a print.
    let lured = false;
    if (grd.mode !== 'chase') {
      for (const d of g.decoys) {
        if (Math.hypot(d.x - grd.x, d.y - grd.y) < GUARD.hearRange) {
          grd.mode = 'investigate';
          grd.investigateX = d.x; grd.investigateY = d.y;
          grd.alert = 3;
          lured = true;
          break;
        }
      }
    }
    if (!lured && grd.mode !== 'chase' && grd.detect < DETECT.catchAt * 0.6) {
      const fp = nearestTrackedPrint(g, grd);
      if (fp) {
        grd.mode = 'investigate';
        grd.investigateX = fp.x; grd.investigateY = fp.y;
        grd.alert = Math.max(grd.alert, 1.6);
      }
    }

    if (grd.mode === 'chase') {
      const t = grd.lastKnown || { x: g.player.x, y: g.player.y };
      moveToward(grd, t.x, t.y, GUARD.chase * (g.chaseMul || 1), dt, blockers);
      if (Math.hypot(t.x - grd.x, t.y - grd.y) < 16 && !lineClear(grd.x, grd.y, g.player.x, g.player.y, blockers)) {
        grd.mode = 'investigate';
        grd.investigateX = t.x; grd.investigateY = t.y;
        grd.alert = 2.5;
      }
    } else if (grd.mode === 'investigate') {
      const t = { x: grd.investigateX, y: grd.investigateY };
      moveToward(grd, t.x, t.y, GUARD.investigate, dt, blockers);
      if (grd.alert <= 0 || Math.hypot(t.x - grd.x, t.y - grd.y) < 12) {
        grd.mode = 'patrol';
      }
    } else {
      patrol(grd, dt, blockers);
    }

    // Sight: fill this guard's own meter while the cone covers the burglar.
    const seen = guardSees(g, grd, dt);
    if (seen > 0) {
      grd.detect += seen;
      grd.lastKnown = { x: g.player.x, y: g.player.y };
      if (grd.detect >= DETECT.catchAt) {
        grd.mode = 'chase';
      } else if (grd.mode === 'patrol') {
        grd.mode = 'investigate';
        grd.investigateX = g.player.x; grd.investigateY = g.player.y;
        grd.alert = 2;
      }
    }
  }
}

function patrol(grd, dt, blockers) {
  const path = grd.path;
  if (!path || path.length < 2) return;
  if (grd.pause > 0) { grd.pause -= dt; return; }
  const cur = path[grd.wp];
  moveToward(grd, cur[0], cur[1], GUARD.walk, dt, blockers);
  if (Math.hypot(cur[0] - grd.x, cur[1] - grd.y) < 4) {
    grd.pause = grd.pauseBase;
    grd.wp = (grd.wp + 1) % path.length;
  }
}

function moveToward(grd, tx, ty, speed, dt, blockers) {
  const dx = tx - grd.x, dy = ty - grd.y;
  const d = Math.hypot(dx, dy) || 1;
  grd.facing = Math.atan2(dy, dx);
  const mx = (dx / d) * speed * dt, my = (dy / d) * speed * dt;
  const res = collideCircle(grd.x + mx, grd.y + my, GUARD.radius, blockers);
  grd.x += mx + res.x;
  grd.y += my + res.y;
}

// Degrees-per-second this guard's meter fills this frame; 0 when hidden.
function guardSees(g, grd, dt) {
  const p = g.player;
  const d = Math.hypot(p.x - grd.x, p.y - grd.y);
  if (d > DETECT.guardRange) return 0;
  const aim = Math.atan2(p.y - grd.y, p.x - grd.x);
  const diff = Math.abs(normalizeAngle(aim - grd.facing));
  if (diff > (DETECT.guardFovDeg * Math.PI) / 360) return 0;
  if (!lineClear(grd.x, grd.y, p.x, p.y, g.level.blockers)) return 0;
  const light = floorLighting(p.x, p.y, g.level);
  let rate = DETECT.rateBase;
  if (p.crouching) rate = DETECT.rateCrouch;
  if (p.sprinting) rate = DETECT.rateSprint;
  if (light === 'shadow') rate *= DETECT.shadowMul;
  if (light === 'moon') rate *= DETECT.moonMul;
  const edge = 1 - diff / (Math.PI / 2);
  rate *= 0.55 + edge * 0.45;
  rate *= 1 - (d / DETECT.guardRange) * 0.55;
  return rate * dt;
}

function normalizeAngle(a) {
  a = a % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// ---- cameras ----

export function updateCameras(g, dt) {
  for (const c of g.cameras) {
    c.angle = c.base + Math.sin(g.time * 0.9) * (c.sweep / 2) * (Math.PI / 180);
  }
  const p = g.player;
  for (const c of g.cameras) {
    const d = Math.hypot(p.x - c.x, p.y - c.y);
    if (d > CAMERA.range) continue;
    const aim = Math.atan2(p.y - c.y, p.x - c.x);
    const diff = Math.abs(normalizeAngle(aim - c.angle));
    if (diff > (CAMERA.fovDeg * Math.PI) / 360) continue;
    if (!lineClear(c.x, c.y, p.x, p.y, g.level.blockers)) continue;
    const light = floorLighting(p.x, p.y, g.level);
    let rate = DETECT.rateBase * 0.6;
    if (p.crouching) rate = DETECT.rateCrouch * 0.6;
    if (light === 'shadow') rate *= DETECT.shadowMul;
    if (light === 'moon') rate *= DETECT.moonMul;
    g.detection += rate * dt;
  }
}

// ---- the burglar's global detection and the alarm state ----

export function updateDetection(g, dt) {
  // Global meter tracks the strongest guard's attention plus camera pressure.
  const maxGuard = g.guards.reduce((m, gr) => Math.max(m, gr.detect), 0);
  const target = Math.max(maxGuard, g.detection > 0 ? g.detection * 0.5 : 0);
  g.detection = Math.max(0, Math.min(DETECT.catchAt, Math.max(target, g.detection - DETECT.decay * dt)));

  const anyChasing = g.guards.some((gr) => gr.mode === 'chase');
  const fullySpotted = maxGuard >= DETECT.catchAt * 0.99 || g.detection >= DETECT.catchAt * 0.99;

  if (!g.alarm && (anyChasing || fullySpotted)) {
    g.alarm = true;
    g.alarmTime = 0;
    g.spottedTime = 0;
    g.spots++;
    g.alarmStage = 1;
    sfx.alarm();
  }

  const stage = ALARM.stages[Math.min(g.alarmStage, ALARM.stages.length - 1)];
  g.chaseMul = g.alarm ? stage.chaseMul : 1;

  if (g.alarm) {
    g.alarmTime += dt;
    const seenNow = g.guards.some((gr) => gr.detect > DETECT.catchAt * 0.5);
    if (seenNow || fullySpotted) {
      g.spottedTime += dt;
    } else {
      g.spottedTime = 0;
      // Breaking line of sight begins recovery: leave alarm once the guards lose you.
      g.detection = Math.max(0, g.detection - DETECT.decay * 1.5 * dt);
    }
    // Caught if kept fully in sight for the whole escape window, or a chasing
    // guard closes to melee range.
    if (g.spottedTime >= stage.escape) {
      catchPlayer(g);
      return;
    }
    for (const gr of g.guards) {
      if (gr.mode === 'chase' && Math.hypot(gr.x - g.player.x, gr.y - g.player.y) < 26) {
        catchPlayer(g);
        return;
      }
    }
    // Escaped: the meter has drained and no one is chasing.
    if (!seenNow && !anyChasing && g.detection <= 2 && g.alarmTime > 0.6) {
      endAlarm(g);
    }
  }
}

function endAlarm(g) {
  g.alarm = false;
  g.alarmTime = 0;
  g.spottedTime = 0;
  g.detection = 0;
  g.alarmStage = 0;
  g.chaseMul = 1;
  for (const gr of g.guards) { gr.mode = 'patrol'; gr.detect = 0; }
  g.status = 'They lost you. Slip away.';
}

export function catchPlayer(g) {
  if (g.finished) return;
  g.finished = true;
  g.state = STATE.CAUGHT;
  sfx.caught();
}

function winPlayer(g) {
  if (g.finished) return;
  g.finished = true;
  const gained = Math.max(0, Math.round(1000 - g.elapsed - g.spots * 40 + g.coinsLeft * 30));
  g.score = gained;
  saveBest(g.levelIndex, gained);
  saveBestRank(g.levelIndex, rankName(g));
  g.state = STATE.VICTORY;
  sfx.victory();
}

const BEST_KEY = 'velvet-vault-best';

function saveBest(levelIndex, score) {
  try {
    const key = `${BEST_KEY}-${levelIndex}`;
    const prev = Number(localStorage.getItem(key) || '0');
    if (score > prev) localStorage.setItem(key, String(score));
  } catch {
    // localStorage can be unavailable in a locked-down frame; the game still plays.
  }
}

export function bestScore(levelIndex) {
  try {
    return Number(localStorage.getItem(`${BEST_KEY}-${levelIndex}`) || '0');
  } catch {
    return 0;
  }
}

const RANK_ORDER = { Tourist: 0, Shadow: 1, Ghost: 2, S: 3 };

export function rankName(g) {
  const allCoins = g.coinsLeft === 0;
  const secs = g.elapsed;
  if (g.spots === 0 && allCoins && secs < RATING.parTime) return 'S';
  if (g.spots === 0) return 'Ghost';
  if (g.spots <= 1) return 'Shadow';
  return 'Tourist';
}

const BEST_RANK_KEY = 'velvet-vault-rank';

function saveBestRank(levelIndex, rank) {
  try {
    const key = `${BEST_RANK_KEY}-${levelIndex}`;
    const prev = localStorage.getItem(key) || 'Tourist';
    if ((RANK_ORDER[rank] || 0) > (RANK_ORDER[prev] || 0)) localStorage.setItem(key, rank);
  } catch {
    // localStorage can be unavailable in a locked-down frame; the game still plays.
  }
}

export function bestRank(levelIndex) {
  try {
    return localStorage.getItem(`${BEST_RANK_KEY}-${levelIndex}`) || '';
  } catch {
    return '';
  }
}

// ---- decoy coin and interact ----

export function throwCoin(g, input) {
  if (g.state !== STATE.PLAY) return;
  const p = g.player;
  const dx = input.mouse.x - p.x, dy = input.mouse.y - p.y;
  const d = Math.hypot(dx, dy) || 1;
  const tx = p.x + (dx / d) * 170, ty = p.y + (dy / d) * 170;
  const res = collideCircle(tx, ty, 4, g.level.blockers);
  const land = { x: tx + res.x, y: ty + res.y, r: 5, life: 3.5, max: 3.5 };
  g.decoys.push(land);
  g.noiseRings.push({ x: land.x, y: land.y, r: 8, life: 0.5, max: 0.5, strong: true, ping: true });
  sfx.coinPing();
}

function canInteract(g) {
  const p = g.player;
  const door = g.level.vaultDoor;
  if (door && !door.open) {
    if (Math.hypot(p.x - (door.x + door.w / 2), p.y - (door.y + door.h / 2)) < 46) return 'door';
  }
  const gem = g.level.gem;
  if (door && !door.open && gem.inVault && !gem.taken) {
    if (Math.hypot(p.x - door.x - door.w / 2, p.y - door.y - door.h / 2) < 46) return 'door';
  }
  if (!gem.taken && Math.hypot(p.x - gem.x, p.y - gem.y) < 32) return 'gem';
  const ex = g.level.exit;
  if (Math.hypot(p.x - (ex.x + ex.w / 2), p.y - (ex.y + ex.h / 2)) < 46) return 'exit';
  return null;
}

export function interact(g) {
  const what = canInteract(g);
  const gem = g.level.gem;
  if (what === 'door') {
    startLockpick(g);
  } else if (what === 'gem') {
    if (gem.inVault && g.level.vaultDoor && !g.level.vaultDoor.open) { startLockpick(g); return; }
    gem.taken = true;
    g.gemTaken = true;
    g.score += 250;
    sfx.gemSparkle();
    g.status = 'The Star Sapphire is yours. Reach the exit unseen.';
  } else if (what === 'exit') {
    if (g.gemTaken) winPlayer(g);
    else g.status = 'The sapphire first. The vault holds it.';
  }
}

function startLockpick(g) {
  g.lockpick = { t: 0, total: PLAYER.lockpickMs };
  sfx.lockpick();
}

// ---- the per-frame step ----

export function step(g, input, dt) {
  g.time += dt;
  if (g.state !== STATE.PLAY) return;

  g.elapsed += dt;
  g.status = g.level.sub;

  updatePlayer(g, input, dt);
  updateGuards(g, dt);
  updateCameras(g, dt);
  updateDetection(g, dt);
  if (g.state !== STATE.PLAY) return;

  for (const d of g.decoys) d.life -= dt;
  g.decoys = g.decoys.filter((d) => d.life > 0);
  for (const n of g.noiseRings) n.life -= dt;
  g.noiseRings = g.noiseRings.filter((n) => n.life > 0);

  // Footprints age and fade; holding F sweeps the prints near the burglar.
  for (const fp of g.footprints) fp.life -= dt;
  g.footprints = g.footprints.filter((fp) => fp.life > 0);
  if (input.erase) {
    const er2 = TRACE.eraseRadius * TRACE.eraseRadius;
    g.footprints = g.footprints.filter((fp) => {
      const dx = fp.x - g.player.x, dy = fp.y - g.player.y;
      return dx * dx + dy * dy > er2;
    });
  }
  // A laser beam crossed escalates the alarm.
  if (g.laserTrip > 0) g.laserTrip -= dt;
  if (g.laserTrip <= 0) {
    for (const L of g.level.lasers || []) {
      if (distToSeg(g.player.x, g.player.y, L.x1, L.y1, L.x2, L.y2) < LASER.detectDist) {
        g.laserTrip = LASER.tripCooldown;
        tripLaser(g);
        break;
      }
    }
  }

  if (g.lockpick) {
    g.lockpick.t += dt;
    if (Math.floor(g.lockpick.t / 0.22) > Math.floor((g.lockpick.t - dt) / 0.22)) sfx.lockpick();
    if (g.lockpick.t >= g.lockpick.total) {
      if (g.level.vaultDoor) { g.level.vaultDoor.open = true; sfx.lockpickGood(); g.status = 'The vault door swings open.'; }
      g.lockpick = null;
    }
    if (g.player.moving && g.lockpick) g.lockpick = null;
  }

  const p = g.player;
  for (const c of g.coins) {
    if (!c.taken && Math.hypot(p.x - c.x, p.y - c.y) < PLAYER.radius + 9) {
      c.taken = true;
      g.coinsLeft--;
      g.score += COIN_SCORE;
      sfx.coinPickup();
    }
  }

  if (input.interact) interact(g);
  if (input.throwCoin) throwCoin(g, input);
  if (input.plantPrint) plantFakePrints(g);
  if (g.tutorial > 0) g.tutorial -= dt;
}
