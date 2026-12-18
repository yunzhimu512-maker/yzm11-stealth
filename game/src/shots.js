// Velvet Vault — deterministic screenshot scenes. Each ?shot= mode poses the
// game in a fixed, dramatic moment with cones, cover, the HUD and the
// objective all visible, so the four submitted renders are stable and readable.

import { buildLevel } from './world.js';
import { STATE } from './game.js';

// Pose a level with guards frozen in fixed positions and the burglar placed
// mid-level, for the stealth and alarm shots.
function pose(game, levelIndex, opts = {}) {
  game.level = buildLevel(levelIndex);
  game.levelIndex = levelIndex;
  game.level.gem.taken = false;
  game.gemTaken = false;
  game.coins = game.level.coins.map((c) => ({ x: c.x, y: c.y, taken: false }));
  game.coinsLeft = game.coins.length;
  game.decoys = [];
  game.noiseRings = [];
  game.elapsed = 42;
  game.spots = 0;
  game.detection = opts.detection != null ? opts.detection : 0;
  game.alarm = opts.alarm || false;
  game.alarmTime = 0;
  game.spottedTime = 0;
  game.lockpick = null;
  game.finished = false;
  game.status = game.level.sub;
  game.time = opts.time || 5;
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
  if (shot === 'title') {
    game.state = STATE.TITLE;
    game.titleButtons = [];
    return;
  }
  if (shot === 'stealth') {
    // Mid-level: the burglar crouched in shadow, one nearby guard starting to
    // notice them (orange cone), the rest patrolling amber.
    pose(game, 1, { playerX: 640, playerY: 470, detection: 60, crouching: true, time: 3 });
    game.guards[3].detect = 60;
    game.guards[3].mode = 'investigate';
    game.guards[3].investigateX = 640;
    game.guards[3].investigateY = 470;
    game.guards[3].facing = -Math.PI / 2;
    // A decoy coin mid-air with its landing ping ring, so the throw reads in
    // the screenshot: a dashed arc from the burglar to the ping.
    game.decoys = [{ x: 400, y: 300, r: 5, life: 2.4, max: 3.5 }];
    game.noiseRings = [{ x: 400, y: 300, r: 10, life: 0.32, max: 0.5, strong: true, ping: true }];
    game.state = STATE.PLAY;
    game.status = 'Rotunda — stay in the shadow';
    game.tagline = 'STEAL THE SAPPHIRE. STAY OUT OF THE LIGHT.';
    return;
  }
  if (shot === 'alarm') {
    // Alarm: the burglar dead-centre with a chasing guard directly behind,
    // its red cone thrown across the burglar, so the frame reads as a full
    // alarm the moment it is seen.
    const px = 640, py = 300;
    pose(game, 0, { playerX: px, playerY: py, detection: 100, alarm: true, time: 6.2, sprinting: true });
    const g0 = game.guards[0];
    g0.x = px; g0.y = py - 100;
    g0.facing = Math.PI / 2;
    g0.mode = 'chase';
    g0.detect = 100;
    g0.alert = 3;
    g0.lastKnown = { x: px, y: py };
    game.state = STATE.PLAY;
    game.spots = 1;
    game.status = 'Gallery — they have seen you';
    return;
  }
  if (shot === 'vault') {
    // Vault: the burglar crouched at the vault door, lockpicking it open with
    // the progress ring, while the Star Sapphire gleams just beyond and the
    // green EXIT glows in the top corner — the goal reads in one second.
    pose(game, 2, { playerX: 640, playerY: 288, detection: 6, crouching: true, time: 4 });
    if (game.level.vaultDoor) game.level.vaultDoor.open = false;
    game.lockpick = { t: 1.5, total: 3.0 };
    // Keep the bottom-centre clear of guards so the HUD detection meter reads.
    game.guards[3].x = 420; game.guards[3].y = 640;
    game.state = STATE.PLAY;
    game.status = 'Vault — pick the lock, take the sapphire';
    return;
  }
  if (shot === 'victory') {
    // Victory screen with the score breakdown and rank.
    pose(game, 2, { playerX: 640, playerY: 120, time: 9 });
    game.state = STATE.VICTORY;
    game.score = 1138;
    game.elapsed = 71;
    game.spots = 0;
    game.coinsLeft = 1;
    game.gemTaken = true;
    return;
  }
  // Unknown shot: fall back to the title.
  game.state = STATE.TITLE;
  game.titleButtons = [];
}
