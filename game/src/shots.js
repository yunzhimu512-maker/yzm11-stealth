// Velvet Vault — deterministic screenshot scenes. Each ?shot= mode poses the
// game in a fixed, dramatic moment with cones, cover, the HUD and the
// objective all visible, so the four submitted renders are stable and readable.

import { buildLevel } from './world.js';
import { STATE } from './game.js';

// Pose a level with guards frozen in fixed positions and the burglar placed
// mid-level, for the footprint and alarm shots.
function pose(game, levelIndex, opts = {}) {
  game.level = buildLevel(levelIndex);
  game.levelIndex = levelIndex;
  game.level.gem.taken = false;
  game.gemTaken = false;
  game.coins = game.level.coins.map((c) => ({ x: c.x, y: c.y, taken: false }));
  game.coinsLeft = game.coins.length;
  game.decoys = [];
  game.noiseRings = [];
  game.footprints = [];
  game.laserTrip = 0;
  game.alarmStage = opts.alarmStage || 0;
  game.chaseMul = 1;
  game.noise = opts.noise || 0;
  game.elapsed = opts.elapsed || 42;
  game.spots = opts.spots || 0;
  game.detection = opts.detection != null ? opts.detection : 0;
  game.alarm = opts.alarm || false;
  game.alarmTime = 0;
  game.spottedTime = 0;
  game.lockpick = null;
  game.finished = false;
  game.status = game.level.sub;
  game.time = opts.time || 5;
  game.tutorial = 0;
  game.player = {
    x: opts.playerX || 420, y: opts.playerY || 400,
    dir: 1, moving: false, sprinting: opts.sprinting || false, crouching: opts.crouching || false,
  };
  const px = opts.playerX || 420, py = opts.playerY || 400;
  game.guards = game.level.guards.map((gg, i) => ({
    x: gg.x, y: gg.y,
    facing: opts.guardFacing || (opts.alarm ? Math.atan2(py - gg.y, px - gg.x) : (i * Math.PI / 2)),
    wp: 0, pause: 0, path: gg.path, pauseBase: 1.2,
    mode: opts.alarm ? (i === 0 ? 'chase' : 'investigate') : 'patrol',
    detect: opts.alarm ? (i === 0 ? 100 : 72) : (opts.detect || 0),
    lastKnown: opts.alarm ? { x: opts.playerX || 420, y: opts.playerY || 400 } : null,
    investigateX: opts.playerX || 420, investigateY: opts.playerY || 400,
    alert: opts.alarm ? 3 : 0,
  }));
  game.cameras = game.level.cameras.map((c, i) => ({
    x: c.x, y: c.y, base: c.base, sweep: c.sweep,
    angle: c.base + (i === 0 ? -0.4 : 0.4),
  }));
  return game;
}

export function runShot(game, shot) {
  game.shot = shot;
  if (shot === 'title' || shot === 'overview') {
    game.state = STATE.TITLE;
    game.titleButtons = [];
    return;
  }
  if (shot === 'footprints') {
    // Atrium: the burglar crossing velvet, a fresh trail behind them, and a
    // guard following it — footprints, trace and a laser grid all in frame.
    pose(game, 2, { playerX: 640, playerY: 560, detection: 24, time: 4, noise: 0.2 });
    game.state = STATE.PLAY;
    game.status = 'Atrium — guards follow your trail';
    game.tagline = 'VELVET LEAVES A TRACE. MARBLE MAKES NOISE.';
    // Seed a fresh trail down the burgundy runner.
    for (let i = 0; i < 9; i++) {
      game.footprints.push({ x: 640, y: 430 + i * 15, life: 5 + i * 0.4, max: 9, fake: false });
    }
    // One guard tracking the top of the trail.
    const g0 = game.guards[0];
    g0.x = 640; g0.y = 360;
    g0.facing = Math.PI / 2;
    g0.mode = 'investigate';
    g0.investigateX = 640; g0.investigateY = 440;
    g0.detect = 40;
    g0.alert = 2;
    return;
  }
  if (shot === 'alarm') {
    // Vault: the burglar dead-centre under a chasing guard's red cone, alarm
    // escalated to LOCKDOWN, and the laser grid tripped — the escalation reads
    // in one glance.
    const px = 640, py = 300;
    pose(game, 3, { playerX: px, playerY: py, detection: 100, alarm: true, alarmStage: 2, time: 6.2, sprinting: true, spots: 1 });
    const g0 = game.guards[0];
    g0.x = px; g0.y = py - 100;
    g0.facing = Math.PI / 2;
    g0.mode = 'chase';
    g0.detect = 100;
    g0.alert = 3;
    g0.lastKnown = { x: px, y: py };
    game.laserTrip = 0.8; // a beam just tripped, still flashing
    game.state = STATE.PLAY;
    game.spots = 1;
    game.status = 'Vault — LOCKDOWN, they have seen you';
    return;
  }
  if (shot === 'vault') {
    // Vault: the burglar crouched at the vault door, lockpicking it open, the
    // Star Sapphire gleaming beyond and the green EXIT glowing in the corner.
    pose(game, 3, { playerX: 640, playerY: 288, detection: 6, crouching: true, time: 4 });
    if (game.level.vaultDoor) game.level.vaultDoor.open = false;
    game.lockpick = { t: 1.5, total: 3.0 };
    game.guards[3].x = 420; game.guards[3].y = 640;
    game.state = STATE.PLAY;
    game.status = 'Vault — pick the lock, take the sapphire';
    return;
  }
  if (shot === 'victory') {
    // Victory with the Ghost rank and the replay-goal checklist.
    pose(game, 3, { playerX: 640, playerY: 120, time: 9, elapsed: 60, spots: 0 });
    game.state = STATE.VICTORY;
    game.score = 1124;
    game.elapsed = 60;
    game.spots = 0;
    game.coinsLeft = 2;
    game.gemTaken = true;
    return;
  }
  // Unknown shot: fall back to the title.
  game.state = STATE.TITLE;
  game.titleButtons = [];
}
