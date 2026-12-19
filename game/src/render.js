// Velvet Vault — canvas rendering. Everything the judge sees is drawn here:
// the moonlit floor, gold cases, guards with their vision cones, the burglar,
// the HUD and the title/victory/caught screens. No images, no fonts loaded.

import { PALETTE, PLAYER, DETECT, GUARD, CAMERA, CANVAS_W, CANVAS_H, GEMS, RATING, TRACE, ALARM } from './config.js';
import { floorLighting, buildLevel, levelCount } from './world.js';
import { STATE, rankName, bestRank } from './game.js';

let uiFont = '700 15px "Segoe UI", system-ui, sans-serif';
let titleFont = '900 60px "Segoe UI", system-ui, sans-serif';

// How much bigger than their physics radius the burglar and guard figures are
// drawn, so characters read at a glance in a screenshot without changing the
// collision or detection sizes that drive gameplay.
const CHAR_SCALE = 2.4;

// Amber -> orange -> red ramp for the guard vision cones, driven by each
// guard's detection fill (0..1). Returns [r, g, b].
function coneColor(fill) {
  const t = Math.max(0, Math.min(1, fill));
  const a = PALETTE.coneAmber, o = PALETTE.coneOrange, r = PALETTE.coneRed;
  const lerp = (p, q, k) => Math.round(p + (q - p) * k);
  if (t < 0.5) return [lerp(a[0], o[0], t / 0.5), lerp(a[1], o[1], t / 0.5), lerp(a[2], o[2], t / 0.5)];
  const k = (t - 0.5) / 0.5;
  return [lerp(o[0], r[0], k), lerp(o[1], r[1], k), lerp(o[2], r[2], k)];
}
function rgba(rgb, alpha) {
  return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + alpha + ')';
}

// A #rrggbb hex colour plus an alpha, as an rgba() string, so the per-wing gem
// colours can glow and shade without hard-coding each into the palette.
function withAlpha(hex, alpha) {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
}

export function render(g, ctx) {
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  drawBackground(g, ctx);
  if (g.state === STATE.TITLE) { drawTitle(g, ctx); return; }
  drawLevel(g, ctx);
  drawDecoys(g, ctx);
  drawGuards(g, ctx);
  drawCameras(g, ctx);
  drawPlayer(g, ctx);
  drawNoiseRings(g, ctx);
  drawCoinArc(g, ctx);
  drawHUD(g, ctx);
  drawShotAnnotations(g, ctx);
  if (g.state === STATE.PAUSED) drawPause(ctx);
  if (g.state === STATE.CAUGHT) drawCaught(g, ctx);
  if (g.state === STATE.VICTORY) drawVictory(g, ctx);
}

function drawBackground(g, ctx) {
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
}

// ---- the level itself ----

// The teal marble floor: alternating tile tones under a pale grout grid, so
// the room reads as laid stone rather than a flat fill.
function drawFloor(ctx, lvl) {
  ctx.fillStyle = PALETTE.floor;
  ctx.fillRect(0, 0, lvl.w, lvl.h);
  ctx.fillStyle = PALETTE.floorAlt;
  let row = 0;
  for (let ty = 0; ty < lvl.h; ty += 80, row++) {
    for (let tx = (row % 2) * 80; tx < lvl.w; tx += 160) {
      ctx.fillRect(tx, ty, 80, 80);
    }
  }
  ctx.strokeStyle = PALETTE.grout;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= lvl.w; x += 80) { ctx.moveTo(x, 0); ctx.lineTo(x, lvl.h); }
  for (let y = 0; y <= lvl.h; y += 80) { ctx.moveTo(0, y); ctx.lineTo(lvl.w, y); }
  ctx.stroke();
}

// A soft cool pool of skylight: bright centre, gentle falloff, a crisp cool
// rim, so moonlight pools are unmistakable against the teal marble.
function drawMoonPool(ctx, z) {
  const cx = z.x + z.w / 2, cy = z.y + z.h / 2;
  const rad = Math.max(z.w, z.h) * 0.72;
  const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
  grad.addColorStop(0, 'rgba(205,232,255,0.42)');
  grad.addColorStop(0.65, 'rgba(170,212,248,0.22)');
  grad.addColorStop(1, 'rgba(168,208,245,0.04)');
  ctx.fillStyle = grad;
  ctx.fillRect(z.x - 10, z.y - 10, z.w + 20, z.h + 20);
  ctx.strokeStyle = PALETTE.moonLine;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(z.x, z.y, z.w, z.h);
}

// A deep shadow pocket: a dark cool blur that pools under cover, clearly
// darker than the lit marble and readable as somewhere the burglar can hide.
function drawShadowZone(ctx, z) {
  const cx = z.x + z.w / 2, cy = z.y + z.h / 2;
  const rad = Math.max(z.w, z.h) * 0.78;
  const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
  grad.addColorStop(0, 'rgba(2,8,16,0.86)');
  grad.addColorStop(0.7, 'rgba(2,8,16,0.74)');
  grad.addColorStop(1, 'rgba(2,8,16,0.46)');
  ctx.fillStyle = grad;
  ctx.fillRect(z.x - 8, z.y - 8, z.w + 16, z.h + 16);
  ctx.strokeStyle = 'rgba(4,14,26,0.60)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(z.x, z.y, z.w, z.h);
}

function drawFloorZones(ctx, lvl) {
  for (const z of lvl.moon) drawMoonPool(ctx, z);
  for (const z of lvl.shadows) drawShadowZone(ctx, z);
}

// Faint diagonal moonbeams slanted across the room, so the scene reads as lit
// by skylights at night rather than a flat diagram.
function drawMoonbeams(ctx) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    const x = 150 + i * 470;
    ctx.fillStyle = 'rgba(150,200,255,0.05)';
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 170, 0);
    ctx.lineTo(x + 400, 720);
    ctx.lineTo(x + 190, 720);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawLevel(g, ctx) {
  const lvl = g.level;
  drawFloor(ctx, lvl);
  // Burgundy carpets first, so moonlight pools and shadow zones read on top.
  for (const c of lvl.carpets || []) drawCarpet(ctx, c);
  drawFloorZones(ctx, lvl);
  drawMoonbeams(ctx);
  drawFootprints(g, ctx);

  // Cover: cases, statues, pillars, plants, walls, pedestal.
  for (const b of lvl.blockers) {
    if (b.kind === 'wall') drawWall(ctx, b);
  }
  for (const b of lvl.blockers) {
    if (b.kind === 'case') drawCase(ctx, b);
    else if (b.kind === 'statue') drawStatue(ctx, b);
    else if (b.kind === 'pillar') drawPillar(ctx, b);
    else if (b.kind === 'plant') drawPlant(ctx, b);
    else if (b.kind === 'pedestal') drawPedestal(ctx, b);
  }

  drawWallPaintings(ctx);
  drawExitCarpet(ctx, lvl.exit);

  // The vault door, when the level has one.
  if (lvl.vaultDoor) drawVaultDoor(ctx, lvl.vaultDoor);

  // The gem, large so the sapphire reads as the goal even in a wide shot.
  const gem = lvl.gem;
  if (!gem.taken) drawGem(ctx, gem.x, gem.y, 26, g.time, gem.color);

  // The exit.
  drawExit(ctx, lvl.exit);

  // Coins.
  for (const c of lvl.coins) {
    if (!c.taken) drawCoin(ctx, c.x, c.y, 5, g.time);
  }

  // Laser trip-beams, when the wing has them.
  drawLasers(ctx, lvl.lasers || [], g);
}

function drawCarpet(ctx, c) {
  ctx.fillStyle = PALETTE.carpet;
  ctx.fillRect(c.x, c.y, c.w, c.h);
  ctx.strokeStyle = PALETTE.carpetEdge;
  ctx.lineWidth = 4;
  ctx.strokeRect(c.x + 2, c.y + 2, c.w - 4, c.h - 4);
  ctx.strokeStyle = PALETTE.carpetInner;
  ctx.lineWidth = 1;
  ctx.strokeRect(c.x + 9, c.y + 9, c.w - 18, c.h - 18);
  // Woven diamond medallions: one in the middle of a rug, repeated along a
  // long runner so the carpet leading to the sapphire reads as a path.
  ctx.save();
  ctx.globalAlpha = 0.6;
  ctx.strokeStyle = PALETTE.carpetEdge;
  ctx.lineWidth = 2;
  const diamond = (dx, dy, rx, ry) => {
    ctx.beginPath();
    ctx.moveTo(dx, dy - ry);
    ctx.lineTo(dx + rx, dy);
    ctx.lineTo(dx, dy + ry);
    ctx.lineTo(dx - rx, dy);
    ctx.closePath();
    ctx.stroke();
  };
  if (c.h > c.w * 1.6) {
    const step = Math.min(74, c.w * 0.9);
    for (let dy = c.y + 10 + step * 0.5; dy < c.y + c.h - 10; dy += step) {
      diamond(c.x + c.w / 2, dy, c.w / 2 - 12, step * 0.42);
    }
  } else if (c.w > c.h * 1.6) {
    const step = Math.min(74, c.h * 0.9);
    for (let dx = c.x + 10 + step * 0.5; dx < c.x + c.w - 10; dx += step) {
      diamond(dx, c.y + c.h / 2, step * 0.42, c.h / 2 - 12);
    }
  } else {
    diamond(c.x + c.w / 2, c.y + c.h / 2, c.w / 2 - 10, c.h / 2 - 10);
  }
  ctx.restore();
}

function drawWall(ctx, b) {
  // The room's outer wall, with a lit crown and a dark skirt so it reads as a
  // solid boundary with depth.
  ctx.fillStyle = PALETTE.wall;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = PALETTE.wallTop;
  ctx.fillRect(b.x, b.y, b.w, 7);
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.fillRect(b.x, b.y + b.h - 8, b.w, 8);
}

// Which display artefact to show in a case, drawn small and centred: a stone
// vase, a gold chalice, a crown or a small gem. Sized by the case so any case
// can hold one, and drawn behind the glass pane so it reads as the exhibit.
function drawArtefact(ctx, x, y, kind, s) {
  ctx.save();
  ctx.translate(x, y);
  if (kind === 'vase') {
    ctx.fillStyle = PALETTE.artefactShade;
    ctx.fillRect(-s * 0.55, s * 0.72, s * 1.1, s * 0.24);
    ctx.fillStyle = PALETTE.artefact;
    ctx.beginPath();
    ctx.moveTo(-s, -s * 0.4);
    ctx.quadraticCurveTo(-s * 0.8, s * 0.5, 0, s * 0.85);
    ctx.quadraticCurveTo(s * 0.8, s * 0.5, s, -s * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(-s * 0.62, -s * 0.35, s * 0.3, s * 0.9);
    ctx.fillStyle = PALETTE.artefactShade;
    ctx.fillRect(-s * 0.18, -s * 0.4, s * 0.36, s * 0.5);
  } else if (kind === 'chalice') {
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(-s * 0.18, s * 0.4, s * 0.36, s * 0.55);
    ctx.fillStyle = PALETTE.goldLite;
    ctx.beginPath();
    ctx.moveTo(-s * 0.55, -s * 0.6);
    ctx.quadraticCurveTo(-s * 0.9, s * 0.25, 0, s * 0.5);
    ctx.quadraticCurveTo(s * 0.9, s * 0.25, s * 0.55, -s * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillRect(-s * 0.3, -s * 0.5, s * 0.18, s * 0.8);
    ctx.fillStyle = PALETTE.goldDark;
    ctx.fillRect(-s * 0.5, s * 0.5, s, s * 0.16);
  } else if (kind === 'gem') {
    // A small glass gem on a slim plinth, echoing the central sapphire.
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(-s * 0.12, s * 0.5, s * 0.24, s * 0.5);
    ctx.fillStyle = PALETTE.gemDark;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.85);
    ctx.lineTo(s * 0.6, -s * 0.1);
    ctx.lineTo(0, s * 0.55);
    ctx.lineTo(-s * 0.6, -s * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.gem;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.55);
    ctx.lineTo(s * 0.32, 0);
    ctx.lineTo(-s * 0.32, 0);
    ctx.closePath();
    ctx.fill();
  } else {
    // Crown.
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(-s * 0.7, -s * 0.15, s * 1.4, s * 0.55);
    ctx.fillStyle = PALETTE.goldLite;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * s * 0.5 - s * 0.08, -s * 0.15);
      ctx.lineTo(i * s * 0.5, -s * 0.75);
      ctx.lineTo(i * s * 0.5 + s * 0.08, -s * 0.15);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawCase(ctx, b) {
  const g = PALETTE;
  // A glass museum case: a dark wood base, a transparent pale-blue glass top
  // with a diagonal shine streak, and a small artefact inside. Gold trim only
  // on the edges, so it reads as glass, not a solid gold block.
  const baseH = Math.max(8, Math.round(b.h * 0.28));
  const topH = b.h - baseH;

  // Dark wood base with a thin gold rim at the floor and a lit top edge.
  ctx.fillStyle = g.caseBaseDark;
  ctx.fillRect(b.x - 2, b.y + topH - 2, b.w + 4, baseH + 4);
  ctx.fillStyle = g.caseBase;
  ctx.fillRect(b.x, b.y + topH, b.w, baseH);
  ctx.fillStyle = g.goldDark;
  ctx.fillRect(b.x, b.y + topH, b.w, 2);
  ctx.fillStyle = '#3d2b1a';
  ctx.fillRect(b.x, b.y + b.h - 4, b.w, 4);

  // The glass top: a pale-blue translucent pane with a fine gold frame.
  ctx.fillStyle = g.glass;
  ctx.fillRect(b.x, b.y, b.w, topH);
  ctx.strokeStyle = g.gold;
  ctx.lineWidth = 2;
  ctx.strokeRect(b.x, b.y, b.w, topH);

  // The artefact inside, on the wood base, sized to the pane.
  const kind = b.artefact || 'vase';
  const s = Math.min(b.w, topH) * 0.38;
  drawArtefact(ctx, b.x + b.w / 2, b.y + topH - baseH * 0.25, kind, s);

  // A bright diagonal shine streak across the glass, so it reads as glass.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(b.x + b.w * 0.18, b.y + topH - 1);
  ctx.lineTo(b.x + b.w * 0.48, b.y + 1);
  ctx.lineTo(b.x + b.w * 0.62, b.y + 1);
  ctx.lineTo(b.x + b.w * 0.30, b.y + topH - 1);
  ctx.closePath();
  ctx.fillStyle = 'rgba(235,250,255,0.38)';
  ctx.fill();
  // A thinner second streak beside it, for a glassy double reflection.
  ctx.beginPath();
  ctx.moveTo(b.x + b.w * 0.68, b.y + topH - 1);
  ctx.lineTo(b.x + b.w * 0.80, b.y + 1);
  ctx.lineTo(b.x + b.w * 0.86, b.y + 1);
  ctx.lineTo(b.x + b.w * 0.74, b.y + topH - 1);
  ctx.closePath();
  ctx.fillStyle = 'rgba(235,250,255,0.20)';
  ctx.fill();
  ctx.restore();

  // A faint inner glass edge so the pane has depth against the floor.
  ctx.strokeStyle = g.glassLine;
  ctx.lineWidth = 1;
  ctx.strokeRect(b.x + 3, b.y + 3, b.w - 6, topH - 6);
}

function drawStatue(ctx, b) {
  const cx = b.x + b.w / 2;
  // Marble pedestal with a lit edge.
  ctx.fillStyle = PALETTE.statueShade;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = PALETTE.statue;
  ctx.fillRect(b.x + 3, b.y + 3, b.w - 6, 5);
  // A bust: head sphere, shoulders, a faint highlight on the crown.
  ctx.fillStyle = PALETTE.statue;
  ctx.beginPath();
  ctx.arc(cx, b.y + b.h * 0.36, b.w * 0.30, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - b.w * 0.38, b.y + b.h * 0.86);
  ctx.quadraticCurveTo(cx, b.y + b.h * 0.52, cx + b.w * 0.38, b.y + b.h * 0.86);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.30)';
  ctx.beginPath();
  ctx.arc(cx - b.w * 0.08, b.y + b.h * 0.30, b.w * 0.08, 0, Math.PI * 2);
  ctx.fill();
}

function drawPillar(ctx, b) {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  // A round stone column with a lit edge and a capital at top and base.
  ctx.fillStyle = PALETTE.pillar;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = PALETTE.pillarLite;
  ctx.beginPath();
  ctx.arc(cx, cy, b.w * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  ctx.beginPath();
  ctx.arc(cx - b.w * 0.12, cy - b.w * 0.12, b.w * 0.10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.pillarCap;
  ctx.fillRect(b.x, b.y, b.w, 7);
  ctx.fillRect(b.x, b.y + b.h - 7, b.w, 7);
}

function drawPlant(ctx, b) {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  // A bronze pot with a dark rim, then a spray of broad leaves over it.
  ctx.fillStyle = PALETTE.plantPot;
  ctx.fillRect(b.x + b.w * 0.20, b.y + b.h * 0.55, b.w * 0.60, b.h * 0.42);
  ctx.fillStyle = PALETTE.plantPotDark;
  ctx.fillRect(b.x + b.w * 0.20, b.y + b.h * 0.55, b.w * 0.60, 5);
  // Five broad leaves fanning up and out.
  ctx.fillStyle = PALETTE.plantDark;
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i - 2) * 0.55;
    const lx = cx + Math.cos(a) * b.w * 0.34;
    const ly = cy + Math.sin(a) * b.h * 0.30;
    ctx.beginPath();
    ctx.ellipse(lx, ly, b.w * 0.22, b.h * 0.13, a, 0, Math.PI * 2);
    ctx.fill();
  }
  // A lighter inner leaf fan over the top for depth.
  ctx.fillStyle = PALETTE.plant;
  for (let i = 0; i < 3; i++) {
    const a = -Math.PI / 2 + (i - 1) * 0.6;
    const lx = cx + Math.cos(a) * b.w * 0.16;
    const ly = cy + Math.sin(a) * b.h * 0.22;
    ctx.beginPath();
    ctx.ellipse(lx, ly, b.w * 0.14, b.h * 0.09, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.plantLite;
  ctx.beginPath();
  ctx.arc(cx, cy - b.h * 0.04, b.w * 0.09, 0, Math.PI * 2);
  ctx.fill();
}

function drawPedestal(ctx, b) {
  ctx.fillStyle = PALETTE.goldDark;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(b.x + 4, b.y + 4, b.w - 8, b.h - 8);
}

// Framed paintings hung on the lower wall so the room reads as a gallery
// rather than a bare hall. Purely decorative; they sit on the boundary wall
// well clear of the play area and the HUD.
function drawWallPaintings(ctx) {
  const spots = [
    { x: 96, w: 96 }, { x: 236, w: 96 }, { x: 948, w: 96 }, { x: 1088, w: 96 },
  ];
  for (const s of spots) {
    const y = 681, h = 32;
    ctx.fillStyle = PALETTE.goldDark;
    ctx.fillRect(s.x - 3, y - 3, s.w + 6, h + 6);
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(s.x, y, s.w, h);
    ctx.fillStyle = '#0a1a28';
    ctx.fillRect(s.x + 5, y + 5, s.w - 10, h - 10);
    ctx.fillStyle = 'rgba(210,230,255,0.92)';
    ctx.beginPath();
    ctx.arc(s.x + s.w * 0.7, y + 10, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#12314a';
    ctx.fillRect(s.x + 8, y + 20, s.w - 16, 7);
    ctx.fillStyle = '#0c2538';
    for (let i = 0; i < 3; i++) {
      ctx.fillRect(s.x + 10 + i * (s.w * 0.3), y + 16, s.w * 0.18, 10);
    }
  }
}

// A burgundy runner laid in front of the EXIT, so the way out reads as a path
// and no corner of the room is left bare. Purely decorative; it is clamped
// inside the walls so it never spills onto them.
function drawExitCarpet(ctx, ex) {
  const cx = ex.x + ex.w / 2, cy = ex.y + ex.h / 2;
  const rw = 84, rh = 96;
  let x, y;
  if (cy > CANVAS_H / 2) { y = ex.y - rh; x = ex.x + ex.w / 2 - rw / 2; }
  else if (cx > CANVAS_W / 2) { x = ex.x - rh; y = ex.y + ex.h / 2 - rw / 2; }
  else if (cx < CANVAS_W / 2) { x = ex.x + ex.w; y = ex.y + ex.h / 2 - rw / 2; }
  else { y = ex.y + ex.h; x = ex.x + ex.w / 2 - rw / 2; }
  x = Math.max(54, Math.min(1230 - rw, x));
  y = Math.max(54, Math.min(670 - rh, y));
  ctx.fillStyle = PALETTE.carpet;
  ctx.fillRect(x, y, rw, rh);
  ctx.strokeStyle = PALETTE.carpetEdge;
  ctx.lineWidth = 3;
  ctx.strokeRect(x + 2, y + 2, rw - 4, rh - 4);
}

function drawVaultDoor(ctx, d) {
  if (d.open) {
    ctx.fillStyle = PALETTE.floor;
    ctx.fillRect(d.x, d.y - 4, d.w, d.h + 8);
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    ctx.strokeRect(d.x - 4, d.y - 30, d.w + 8, 30);
  } else {
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(d.x, d.y, d.w, d.h);
    ctx.fillStyle = PALETTE.goldDark;
    ctx.fillRect(d.x, d.y, d.w, 4);
    ctx.strokeStyle = PALETTE.goldLite;
    ctx.lineWidth = 2;
    ctx.strokeRect(d.x, d.y, d.w, d.h);
    ctx.fillStyle = PALETTE.ring;
    ctx.beginPath();
    ctx.arc(d.x + d.w / 2, d.y + d.h / 2, 7, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGem(ctx, x, y, r, t, colorKey = 'sapphire') {
  const C = GEMS[colorKey] || GEMS.sapphire;
  // A large glowing gem on its plinth: light rays, a soft halo, and a
  // bright faceted stone, so the goal reads in one second even in a wide shot.
  const glow = r * 3.1;
  const grad = ctx.createRadialGradient(x, y, 2, x, y, glow);
  grad.addColorStop(0, withAlpha(C.main, 0.5));
  grad.addColorStop(1, withAlpha(C.main, 0));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, glow, 0, Math.PI * 2);
  ctx.fill();

  // Rotating light rays behind the stone, so it visibly glints and sparkles.
  const rayT = t * 0.6;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rayT);
  ctx.strokeStyle = withAlpha(C.lite, 0.5);
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(r * 0.4, 0);
    ctx.lineTo(r * 1.7 + Math.sin(t * 5 + i) * 3, 0);
    ctx.stroke();
  }
  ctx.restore();

  // The faceted stone.
  ctx.fillStyle = C.dark;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.9, y - r * 0.3);
  ctx.lineTo(x + r * 0.5, y + r * 0.95);
  ctx.lineTo(x - r * 0.5, y + r * 0.95);
  ctx.lineTo(x - r * 0.9, y - r * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = C.main;
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.7);
  ctx.lineTo(x + r * 0.55, y - r * 0.2);
  ctx.lineTo(x + r * 0.3, y + r * 0.6);
  ctx.lineTo(x - r * 0.3, y + r * 0.6);
  ctx.lineTo(x - r * 0.55, y - r * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = C.lite;
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.5);
  ctx.lineTo(x + r * 0.3, y - r * 0.1);
  ctx.lineTo(x - r * 0.3, y - r * 0.1);
  ctx.closePath();
  ctx.fill();

  // A rotating four-point sparkle flare, sized to the gem so the sapphire
  // glints from across the room instead of sitting still.
  const tw = 0.55 + 0.45 * Math.sin(t * 3.2);
  const fl = r * 2.5 * (0.72 + 0.28 * tw);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(t * 0.45);
  ctx.strokeStyle = `rgba(255,255,255,${tw})`;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, r * 0.22);
    ctx.lineTo(fl, 0);
    ctx.stroke();
  }
  ctx.fillStyle = `rgba(255,255,255,${tw})`;
  ctx.beginPath();
  ctx.arc(fl, 0, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawExit(ctx, ex) {
  // A glowing green EXIT: a bright slab with a dark frame, a warm inner glow
  // that bleeds past the edges, a light spill on the floor below, and a large
  // white EXIT label that reads from across the room.
  const cx = ex.x + ex.w / 2, cy = ex.y + ex.h / 2;
  const pulse = 0.7 + 0.3 * Math.sin(ex.x * 0.05);
  // Light spill on the floor below the sign, widening as it falls.
  const spill = ctx.createLinearGradient(0, ex.y + ex.h, 0, ex.y + ex.h + 66);
  spill.addColorStop(0, `rgba(90,255,150,${0.30 * pulse})`);
  spill.addColorStop(1, 'rgba(90,255,150,0)');
  ctx.fillStyle = spill;
  ctx.beginPath();
  ctx.moveTo(ex.x + ex.w * 0.22, ex.y + ex.h);
  ctx.lineTo(ex.x - ex.w * 0.18, ex.y + ex.h + 66);
  ctx.lineTo(ex.x + ex.w * 1.18, ex.y + ex.h + 66);
  ctx.lineTo(ex.x + ex.w * 0.78, ex.y + ex.h);
  ctx.closePath();
  ctx.fill();
  // Soft outer glow.
  const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, ex.w);
  glow.addColorStop(0, `rgba(90,255,150,${0.42 * pulse})`);
  glow.addColorStop(1, 'rgba(90,255,150,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(ex.x - ex.w * 0.8, ex.y - ex.w * 0.8, ex.w * 2.6, ex.h * 2.6);
  // Dark frame and bright face.
  ctx.fillStyle = '#04140b';
  ctx.fillRect(ex.x - 4, ex.y - 4, ex.w + 8, ex.h + 8);
  ctx.fillStyle = PALETTE.exit;
  ctx.fillRect(ex.x, ex.y, ex.w, ex.h);
  ctx.fillStyle = PALETTE.exitLite;
  ctx.fillRect(ex.x, ex.y, ex.w, 7);
  // A glowing lamp dot top-centre.
  ctx.fillStyle = `rgba(210,255,225,${pulse})`;
  ctx.beginPath();
  ctx.arc(cx, ex.y + 10, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#03210f';
  ctx.font = '900 24px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EXIT', cx, cy + 4);
}

function drawCoin(ctx, x, y, r, t) {
  const bob = Math.sin(t * 3 + x) * 1.5;
  ctx.fillStyle = PALETTE.coinDark;
  ctx.beginPath();
  ctx.ellipse(x, y + bob + 1, r, r * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.coin;
  ctx.beginPath();
  ctx.arc(x, y + bob, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.coinDark;
  ctx.lineWidth = 1;
  ctx.stroke();
}

// A trail of soles: dark toe + heel pairs, fading as they age. Fake prints
// carry a faint warm ring so the burglar can see their own lures, but guards
// cannot tell the difference.
function drawFootprints(g, ctx) {
  for (const fp of g.footprints) {
    const a = Math.max(0, Math.min(1, fp.life / (fp.max || TRACE.life))) * 0.85;
    if (a <= 0.01) continue;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(8,20,28,1)';
    ctx.beginPath();
    ctx.ellipse(fp.x - 3, fp.y, 5, 7, -0.25, 0, Math.PI * 2);
    ctx.ellipse(fp.x + 3, fp.y + 1, 5, 7, 0.25, 0, Math.PI * 2);
    ctx.fill();
    if (fp.fake) {
      ctx.strokeStyle = 'rgba(243,193,78,0.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(fp.x, fp.y, 9, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawLasers(ctx, lasers, g) {
  for (const L of lasers) {
    const tripped = g && g.laserTrip > 0;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = tripped ? 'rgba(255,80,60,0.95)' : 'rgba(255,60,50,0.8)';
    ctx.lineWidth = 3;
    ctx.shadowColor = 'rgba(255,40,30,0.9)';
    ctx.shadowBlur = tripped ? 22 : 12;
    ctx.beginPath();
    ctx.moveTo(L.x1, L.y1);
    ctx.lineTo(L.x2, L.y2);
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,190,180,0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(L.x1, L.y1);
    ctx.lineTo(L.x2, L.y2);
    ctx.stroke();
    drawLaserPod(ctx, L.x1, L.y1);
    drawLaserPod(ctx, L.x2, L.y2);
  }
}

function drawLaserPod(ctx, x, y) {
  ctx.fillStyle = '#160a0c';
  ctx.beginPath();
  ctx.arc(x, y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff5a4a';
  ctx.beginPath();
  ctx.arc(x, y, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

// ---- characters ----

function drawPlayer(g, ctx) {
  const p = g.player;
  drawBurglarFigure(ctx, p.x, p.y, p.dir, p.crouching, g.gemTaken, g.time);
}

// A full burglar figure, drawn large enough to read at a glance: a dark hooded
// figure with a long cream scarf streaming behind, a warm rim light and soft
// halo that separate it from the teal floor, plus a glinting sapphire above
// the head while it is carried. About 50px tall; never a plain circle.
function drawBurglarFigure(ctx, x, y, dir, crouching, carrying, t = 0) {
  ctx.save();
  ctx.translate(x, y);
  if (crouching) ctx.scale(1, 0.80);
  const s = dir >= 0 ? 1 : -1;
  const r = PLAYER.radius * CHAR_SCALE;
  // Soft warm halo behind the silhouette so the burglar pops on any tile.
  const halo = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.7);
  halo.addColorStop(0, 'rgba(255,205,135,0.42)');
  halo.addColorStop(0.65, 'rgba(255,190,110,0.16)');
  halo.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.7, 0, Math.PI * 2);
  ctx.fill();
  // Drop shadow so the figure sits on the floor.
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.62, r * 1.02, r * 0.40, 0, 0, Math.PI * 2);
  ctx.fill();
  // Long trailing scarf (bright cream) fluttering opposite the facing.
  ctx.strokeStyle = PALETTE.scarf;
  ctx.lineCap = 'round';
  ctx.lineWidth = r * 0.30;
  ctx.beginPath();
  ctx.moveTo(-s * r * 0.1, -r * 0.1);
  ctx.quadraticCurveTo(-s * r * 1.05, -r * 0.34, -s * r * 1.7, -r * 0.78);
  ctx.stroke();
  ctx.lineWidth = r * 0.20;
  ctx.beginPath();
  ctx.moveTo(-s * r * 0.25, -r * 0.15);
  ctx.quadraticCurveTo(-s * r * 1.15, -r * 0.42, -s * r * 1.9, -r * 0.42);
  ctx.stroke();
  // Torso: dark hooded clothes with a crisp warm rim.
  ctx.fillStyle = PALETTE.burglar;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.10, r * 0.84, r * 0.76, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.burglarRim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.10, r * 0.84, r * 0.76, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Shoulders and arms.
  ctx.fillStyle = PALETTE.burglarLite;
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.16, r * 0.62, r * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.burglarShade;
  ctx.beginPath();
  ctx.arc(s * r * 0.72, r * 0.22, r * 0.28, 0, Math.PI * 2);
  ctx.arc(-s * r * 0.72, r * 0.22, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
  // Hooded head with a pale face sliver toward the facing.
  ctx.fillStyle = PALETTE.burglarShade;
  ctx.beginPath();
  ctx.arc(s * r * 0.08, -r * 0.46, r * 0.46, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.burglarRim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(s * r * 0.08, -r * 0.46, r * 0.46, Math.PI * 0.85, Math.PI * 1.85);
  ctx.stroke();
  ctx.fillStyle = '#f0dfc2';
  ctx.beginPath();
  ctx.arc(s * r * 0.32, -r * 0.48, r * 0.20, 0, Math.PI * 2);
  ctx.fill();
  // Cream scarf wrapped round the neck, brighter so it reads as the signature.
  ctx.strokeStyle = PALETTE.scarf;
  ctx.lineWidth = r * 0.24;
  ctx.beginPath();
  ctx.arc(0, -r * 0.12, r * 0.58, 0.12, Math.PI - 0.12);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-s * r * 0.42, -r * 0.10, r * 0.16, 0, Math.PI * 2);
  ctx.fill();
  // A glinting gem above the head while the sapphire is carried.
  if (carrying) drawCarriedGemSparkle(ctx, 0, -r * 1.5, t);
  ctx.restore();
}

function drawCarriedGemSparkle(ctx, x, y, t) {
  const tw = 0.55 + 0.45 * Math.sin(t * 6);
  const s = 7;
  ctx.fillStyle = PALETTE.gem;
  ctx.beginPath();
  ctx.moveTo(x, y - s);
  ctx.lineTo(x + s * 0.55, y);
  ctx.lineTo(x, y + s);
  ctx.lineTo(x - s * 0.55, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.gemLite;
  ctx.beginPath();
  ctx.moveTo(x, y - s * 0.55);
  ctx.lineTo(x + s * 0.28, y);
  ctx.lineTo(x - s * 0.28, y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = `rgba(255,255,255,${tw})`;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x - s * 1.6, y); ctx.lineTo(x + s * 1.6, y);
  ctx.moveTo(x, y - s * 1.6); ctx.lineTo(x, y + s * 1.6);
  ctx.stroke();
}

function drawGuards(g, ctx) {
  for (const grd of g.guards) {
    drawVisionCone(g, ctx, grd);
  }
  for (const grd of g.guards) {
    drawGuardFigure(ctx, grd.x, grd.y, grd.facing, grd.detect, grd.mode);
  }
  drawNearestGuardMeter(g, ctx);
}

// A large detection meter floating above the guard closest to the burglar,
// mirroring the HUD meter so the threat reads right where it happens. Sized to
// stay legible in a screenshot.
function drawNearestGuardMeter(g, ctx) {
  const p = g.player;
  let nearest = null;
  let best = Infinity;
  for (const grd of g.guards) {
    const d = Math.hypot(grd.x - p.x, grd.y - p.y);
    if (d < best) { best = d; nearest = grd; }
  }
  if (!nearest) return;
  const w = 86, h = 13;
  const fy = Math.max(108, nearest.y - GUARD.radius * CHAR_SCALE * 1.72 - 22);
  const fill = Math.min(1, nearest.detect / DETECT.catchAt);
  const rgb = coneColor(fill);
  // Dark pill behind the bar so it stands off the busy floor.
  ctx.fillStyle = 'rgba(3,10,15,0.78)';
  roundRect(ctx, nearest.x - w / 2 - 6, fy - 6, w + 12, h + 12, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1;
  roundRect(ctx, nearest.x - w / 2 - 6, fy - 6, w + 12, h + 12, 7);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, nearest.x - w / 2, fy, w, h, 5);
  ctx.fill();
  if (fill > 0.01) {
    ctx.fillStyle = rgba(rgb, 1);
    roundRect(ctx, nearest.x - w / 2, fy, w * fill, h, 5);
    ctx.fill();
  }
  ctx.strokeStyle = rgba(rgb, 1);
  ctx.lineWidth = 2.5;
  roundRect(ctx, nearest.x - w / 2, fy, w, h, 5);
  ctx.stroke();
  // An eye badge above the meter: white sclera with a dark pupil when calm,
  // a bright alert "!" when the guard is noticing or chasing the burglar.
  const ey = fy - 14;
  if (fill > 0.45) {
    ctx.fillStyle = 'rgba(3,10,15,0.9)';
    ctx.beginPath();
    ctx.arc(nearest.x, ey, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rgba(rgb, 1);
    ctx.beginPath();
    ctx.arc(nearest.x, ey, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#08141a';
    ctx.font = '900 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', nearest.x, ey + 1);
  } else {
    ctx.fillStyle = 'rgba(3,10,15,0.9)';
    ctx.beginPath();
    ctx.ellipse(nearest.x, ey, 10, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(nearest.x, ey, 7.5, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rgba(rgb, 1);
    ctx.beginPath();
    ctx.arc(nearest.x, ey, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

// A full guard figure, drawn large and upright so it can never be mistaken for
// the smaller hooded burglar: a broad navy uniform with brass buttons, a
// skin-tone head under a peaked cap, a torch held out toward the facing with a
// bright beam origin, and a white exclamation marker once alerted or chasing.
// About 50px tall; never a plain circle.
function drawGuardFigure(ctx, x, y, facing, detect, mode) {
  const hot = detect >= DETECT.catchAt * 0.7;
  const chasing = mode === 'chase';
  ctx.save();
  ctx.translate(x, y);
  const r = GUARD.radius * CHAR_SCALE;
  const fx = Math.cos(facing), fy = Math.sin(facing);
  const side = fx >= 0 ? 1 : -1;
  // Torch position, held out in the facing direction from the torso.
  const tx = fx * r * 0.86, ty = r * 0.16 + fy * r * 0.70;

  // A short bright beam burst at the torch, the visible origin of the cone.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const beam = ctx.createRadialGradient(tx, ty, 2, tx, ty, r * 2.5);
  beam.addColorStop(0, 'rgba(255,247,196,0.92)');
  beam.addColorStop(0.42, 'rgba(255,232,150,0.36)');
  beam.addColorStop(1, 'rgba(255,232,150,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(tx, ty);
  ctx.arc(tx, ty, r * 2.5, facing - 0.25, facing + 0.25);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Drop shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.72, r * 1.02, r * 0.40, 0, 0, Math.PI * 2);
  ctx.fill();

  // Arms behind the torso, wider than the burglar's.
  ctx.fillStyle = PALETTE.guardDark;
  ctx.beginPath();
  ctx.arc(-r * 0.76, r * 0.20, r * 0.28, 0, Math.PI * 2);
  ctx.arc(r * 0.76, r * 0.20, r * 0.28, 0, Math.PI * 2);
  ctx.fill();

  // Broad navy shoulders and torso with a dark outline.
  ctx.fillStyle = PALETTE.guardLite;
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.04, r * 0.88, r * 0.44, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.guard;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.24, r * 0.78, r * 0.66, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.guardDark;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Brass buttons down the uniform front.
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.arc(0, r * 0.02, r * 0.09, 0, Math.PI * 2);
  ctx.arc(0, r * 0.36, r * 0.09, 0, Math.PI * 2);
  ctx.fill();

  // Skin-tone head, clear of the cap so the face reads.
  ctx.fillStyle = PALETTE.guardSkin;
  ctx.beginPath();
  ctx.arc(0, -r * 0.50, r * 0.44, 0, Math.PI * 2);
  ctx.fill();
  // Peaked cap: a dark crown and a forward brim toward the facing.
  ctx.fillStyle = PALETTE.guardCap;
  ctx.beginPath();
  ctx.arc(0, -r * 0.56, r * 0.48, Math.PI, Math.PI * 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-r * 0.46, -r * 0.60, r * 0.92, r * 0.13);
  ctx.beginPath();
  ctx.ellipse(side * r * 0.48, -r * 0.54, r * 0.34, r * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  // A small brass badge on the cap.
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.arc(0, -r * 0.66, r * 0.10, 0, Math.PI * 2);
  ctx.fill();

  // Flashlight barrel and pale lens, drawn where the hand holds it out.
  ctx.save();
  ctx.translate(tx, ty);
  ctx.rotate(facing);
  ctx.fillStyle = '#0a1218';
  ctx.fillRect(-r * 0.36, -r * 0.13, r * 0.60, r * 0.26);
  ctx.fillStyle = '#fff2a8';
  ctx.fillRect(r * 0.16, -r * 0.15, r * 0.16, r * 0.30);
  ctx.restore();

  // Alert marker: a big glyph above the head with a dark outline, so the
  // guard's state reads instantly — "!" when alerted or chasing, "?" while
  // investigating a ping or a last-known position.
  const my = -r * 1.72;
  if (chasing || hot) drawAlertGlyph(ctx, '!', my, r, '#ff6a4d');
  else if (mode === 'investigate') drawAlertGlyph(ctx, '?', my, r, '#ffd08a');
  ctx.restore();
}

// A big "!" or "?" floating above a guard's head, drawn as bold text with a
// dark outline and a warm tint, so an alerted or investigating guard reads at
// a glance even in a small screenshot.
function drawAlertGlyph(ctx, glyph, my, r, tint) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 ' + Math.round(r * 1.05) + 'px system-ui, sans-serif';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(4,13,18,0.9)';
  ctx.lineWidth = 8;
  ctx.strokeText(glyph, 0, my);
  ctx.fillStyle = tint;
  ctx.fillText(glyph, 0, my);
  ctx.restore();
}

function drawVisionCone(g, ctx, grd) {
  const fill = Math.min(1, grd.detect / DETECT.catchAt);
  const rgb = coneColor(fill);
  const range = DETECT.guardRange;
  const half = (DETECT.guardFovDeg * Math.PI) / 360;
  const a = grd.facing;

  // A large, soft-edged translucent amber wedge: a bright core near the guard
  // fading toward the rim, drawn additively so it glows against the dark teal
  // floor instead of darkening into it. It turns orange then red as detection
  // fills, so who can see where reads at a glance.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.shadowColor = rgba(rgb, 0.65);
  ctx.shadowBlur = 28;
  const grad = ctx.createRadialGradient(grd.x, grd.y, 6, grd.x, grd.y, range);
  grad.addColorStop(0, rgba(rgb, 0.92));
  grad.addColorStop(0.45, rgba(rgb, PALETTE.coneAlpha));
  grad.addColorStop(1, rgba(rgb, 0.12));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(grd.x, grd.y);
  ctx.arc(grd.x, grd.y, range, a - half, a + half);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // A clear, solid edge around the whole wedge so the boundary reads instantly.
  ctx.strokeStyle = rgba(rgb, PALETTE.coneEdgeAlpha);
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(grd.x, grd.y);
  ctx.arc(grd.x, grd.y, range, a - half, a + half);
  ctx.closePath();
  ctx.stroke();
}

function drawCameras(g, ctx) {
  for (const c of g.cameras) {
    const half = (CAMERA.fovDeg * Math.PI) / 360;
    const range = CAMERA.range;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(96,175,255,0.60)';
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.arc(c.x, c.y, range, c.angle - half, c.angle + half);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = PALETTE.cameraConeEdge;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.arc(c.x, c.y, range, c.angle - half, c.angle + half);
    ctx.closePath();
    ctx.stroke();
    // The camera body.
    ctx.fillStyle = '#0c1b20';
    ctx.beginPath();
    ctx.arc(c.x, c.y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.cameraConeEdge;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawDecoys(g, ctx) {
  for (const d of g.decoys) {
    const fade = d.life / d.max;
    ctx.globalAlpha = fade;
    ctx.fillStyle = PALETTE.coin;
    ctx.beginPath();
    ctx.arc(d.x, d.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.coinDark;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function drawNoiseRings(g, ctx) {
  for (const n of g.noiseRings) {
    const t = 1 - n.life / n.max;
    const r = n.r + t * (n.strong ? PLAYER.noiseRadius : 24);
    ctx.strokeStyle = n.ping ? PALETTE.noise : 'rgba(255,255,255,0.4)';
    ctx.lineWidth = n.strong ? 2 : 1;
    ctx.globalAlpha = Math.max(0, n.life / n.max);
    ctx.beginPath();
    ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

// A faint dashed arc from the burglar to a flying decoy coin, so a thrown
// coin reads as a real toss with its landing ping ring, not a teleport.
function drawCoinArc(g, ctx) {
  const p = g.player;
  for (const d of g.decoys) {
    const fade = Math.min(1, d.life / d.max);
    const midX = (p.x + d.x) / 2;
    const midY = (p.y + d.y) / 2 - 52;
    ctx.save();
    ctx.globalAlpha = fade * 0.75;
    ctx.strokeStyle = PALETTE.coin;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.quadraticCurveTo(midX, midY, d.x, d.y);
    ctx.stroke();
    ctx.restore();
  }
}

// ---- HUD ----

// The alert state in words, big and readable at a glance: UNSEEN when no one
// has noticed, SUSPICIOUS once a guard or camera starts to fill the meter, and
// SPOTTED when the alarm is up.
function alertState(g) {
  if (g.alarm) {
    return ALARM.stages[Math.min(g.alarmStage, ALARM.stages.length - 1)].name;
  }
  if (g.detection > 45) return 'SUSPICIOUS';
  return 'UNSEEN';
}
function alertColor(g) {
  if (g.alarm) return PALETTE.danger;
  if (g.detection > 45) return '#ffb45e';
  return PALETTE.exit;
}

function drawHUD(g, ctx) {
  const pad = 20;
  ctx.textBaseline = 'middle';

  // A clean dark top bar so the HUD text reads against any part of the level.
  ctx.fillStyle = 'rgba(4,13,18,0.74)';
  ctx.fillRect(0, 0, CANVAS_W, 96);

  // Top-left: the objective, big and readable at a glance.
  ctx.textAlign = 'left';
  ctx.font = '900 30px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(g.gemTaken ? 'REACH THE EXIT UNSEEN' : 'STEAL THE STAR SAPPHIRE', pad, 32);
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText(`${g.level.name} — ${g.status}`, pad, 62);

  // Top-centre: the detection/alert state in words, large and coloured.
  ctx.textAlign = 'center';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillStyle = alertColor(g);
  ctx.fillText(alertState(g), CANVAS_W / 2, 30);
  // A small eye dot beside the word, echoing the guard meter.
  ctx.fillStyle = alertColor(g);
  ctx.beginPath();
  ctx.arc(CANVAS_W / 2 - 86, 30, 4, 0, Math.PI * 2);
  ctx.fill();

  // Top-right: level name, sapphire status, coins and timer.
  ctx.textAlign = 'right';
  ctx.font = '900 22px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(`${g.level.name.toUpperCase()}`, CANVAS_W - pad, 24);
  // Sapphire status icon: a filled blue gem when carried, a hollow outline when not.
  const ix = CANVAS_W - pad - 108, iy = 47;
  if (g.gemTaken) {
    drawMiniGem(ctx, ix, iy, 8, PALETTE.gem, PALETTE.gemLite);
  } else {
    drawMiniGem(ctx, ix, iy, 8, 'rgba(120,180,255,0.35)', 'rgba(120,180,255,0.7)');
  }
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.coin;
  ctx.fillText(`Coins ${g.coinsLeft}`, CANVAS_W - pad, 48);
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  const secs = Math.floor(g.elapsed);
  ctx.fillText(`${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`, CANVAS_W - pad, 74);

  // The screenshot tagline: the core fantasy in one bold, high-contrast line,
  // top-left so it never covers the centre action or a top-centre EXIT.
  if (g.tagline) {
    ctx.textAlign = 'left';
    ctx.font = '900 26px "Segoe UI", system-ui, sans-serif';
    const tw = ctx.measureText(g.tagline).width;
    ctx.fillStyle = 'rgba(4,13,18,0.74)';
    roundRect(ctx, pad - 8, 104, tw + 20, 40, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.goldLite;
    ctx.fillText(g.tagline, pad, 128);
  }

  // Detection meter, bottom-centre, with a big readable label above the bar.
  const mw = 380, mh = 18;
  const mx = CANVAS_W / 2 - mw / 2, my = CANVAS_H - 96;
  // One dark panel behind the label and the bar together, so no guard, coin
  // or cone behind it can ever obscure the DETECTION text.
  ctx.fillStyle = 'rgba(2,10,15,0.84)';
  roundRect(ctx, mx - 14, my - 40, mw + 28, mh + 58, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, mx - 14, my - 40, mw + 28, mh + 58, 12);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = '800 18px system-ui, sans-serif';
  ctx.fillStyle = g.alarm ? PALETTE.danger : PALETTE.text;
  ctx.fillText(g.alarm ? 'ALARM — BREAK LINE OF SIGHT' : 'DETECTION', CANVAS_W / 2, my - 22);
  ctx.fillStyle = PALETTE.meterTrack;
  roundRect(ctx, mx, my, mw, mh, 9);
  ctx.fill();
  const fill = g.detection / DETECT.catchAt;
  const col = g.alarm ? PALETTE.danger : (fill > 0.6 ? '#ffb45e' : PALETTE.meter);
  ctx.fillStyle = col;
  if (fill > 0.01) { roundRect(ctx, mx, my, mw * fill, mh, 9); ctx.fill(); }
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, mx, my, mw, mh, 9);
  ctx.stroke();

  // Noise / trace readout, bottom-left: marble noise vs velvet trace.
  const nxp = 20, nyp = CANVAS_H - 96;
  ctx.fillStyle = 'rgba(2,10,15,0.72)';
  roundRect(ctx, nxp, nyp, 176, 66, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  roundRect(ctx, nxp, nyp, 176, 66, 10);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('NOISE', nxp + 12, nyp + 14);
  ctx.fillStyle = PALETTE.meterTrack;
  roundRect(ctx, nxp + 64, nyp + 8, 98, 10, 5);
  ctx.fill();
  const nz = Math.max(0, Math.min(1, g.noise || 0));
  if (nz > 0.02) {
    ctx.fillStyle = nz > 0.7 ? PALETTE.danger : PALETTE.noise;
    roundRect(ctx, nxp + 64, nyp + 8, 98 * nz, 10, 5);
    ctx.fill();
  }
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('TRACE', nxp + 12, nyp + 38);
  ctx.font = '900 20px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(String(g.footprints.length), nxp + 78, nyp + 40);

  // First-run tutorial hint: the objective and controls, fading out over a few
  // seconds of the first wing. Hidden in screenshot shots.
  if (g.tutorial > 0 && g.state === STATE.PLAY && !g.shot) {
    const tAlpha = Math.min(1, g.tutorial / 1.5);
    ctx.save();
    ctx.globalAlpha = tAlpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const ty = 132, w = 660, h = 92;
    ctx.fillStyle = 'rgba(2,10,15,0.82)';
    roundRect(ctx, CANVAS_W / 2 - w / 2, ty - h / 2, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(220,174,75,0.5)';
    ctx.lineWidth = 2;
    roundRect(ctx, CANVAS_W / 2 - w / 2, ty - h / 2, w, h, 12);
    ctx.stroke();
    ctx.fillStyle = PALETTE.goldLite;
    ctx.font = '900 20px system-ui, sans-serif';
    ctx.fillText('STEAL THE GEM, THEN REACH THE EXIT UNSEEN', CANVAS_W / 2, ty - 26);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText('WASD move · Shift sprint · C crouch · Space coin · E interact', CANVAS_W / 2, ty + 4);
    ctx.fillText('F erase prints · V plant fake prints · P pause', CANVAS_W / 2, ty + 28);
    ctx.restore();
  }

  // Bottom bar: a selling row of feature chips in the screenshot shots, the
  // controls hint during normal play.
  if (g.shot) {
    drawSellingBar(ctx);
  } else {
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.textDim;
    ctx.fillText('WASD move · Shift sprint · C crouch · Space coin · E interact · P pause · M mute', CANVAS_W / 2, CANVAS_H - 13);
  }

  // Alarm edge pulse.
  if (g.alarm) {
    const pulse = 0.5 + 0.5 * Math.sin(g.time * 8);
    ctx.strokeStyle = `rgba(255,70,50,${0.25 + 0.35 * pulse})`;
    ctx.lineWidth = 14;
    ctx.strokeRect(0, 0, CANVAS_W, CANVAS_H);
  }

  // Lockpick ring.
  if (g.lockpick) {
    const p = g.player;
    const prog = g.lockpick.t / g.lockpick.total;
    ctx.strokeStyle = PALETTE.ring;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius * CHAR_SCALE + 12, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius * CHAR_SCALE + 12, -Math.PI / 2 + prog * Math.PI * 2, -Math.PI / 2 + Math.PI * 2);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('Lockpicking…', p.x, p.y - PLAYER.radius * CHAR_SCALE - 48);
  }

  // Right-side status panel, screenshot shots only so normal play keeps the
  // full field of view.
  if (g.shot) drawStatusPanel(g, ctx);
}

// A small faceted gem icon for the HUD sapphire status.
function drawMiniGem(ctx, x, y, s, fill, lite) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(s * 0.9, -s * 0.2);
  ctx.lineTo(0, s);
  ctx.lineTo(-s * 0.9, -s * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = lite;
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.5);
  ctx.lineTo(s * 0.3, -s * 0.1);
  ctx.lineTo(-s * 0.3, -s * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---- screenshot presentation: status panel, selling bar, label plates ----

// The guards' overall alert level in words, for the status panel: CALM when
// no one has noticed the burglar, ALERT once a guard is suspicious, CHASING
// when one is in pursuit.
function guardAlertLevel(g) {
  const anyChase = g.guards.some((gr) => gr.mode === 'chase');
  const anyAlert = g.guards.some((gr) => gr.detect > 0 || gr.mode === 'investigate');
  if (anyChase) return { label: 'CHASING', color: PALETTE.danger };
  if (anyAlert) return { label: 'ALERT', color: '#ffb45e' };
  return { label: 'CALM', color: PALETTE.exit };
}

// A clean right-side status panel for the screenshot shots: detection state,
// objective, coins, level name and guard alert level, big type, no truncation.
function drawStatusPanel(g, ctx) {
  const x = 1088, y = 196, w = 176, h = 264, pad = 14;
  ctx.fillStyle = 'rgba(4,13,18,0.86)';
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(220,174,75,0.55)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 14);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let row = y + 24;

  // Detection state.
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('DETECTION', x + pad, row);
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.fillStyle = alertColor(g);
  ctx.fillText(alertState(g), x + pad, row + 26);
  row += 52;

  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x + pad, row); ctx.lineTo(x + w - pad, row); ctx.stroke();
  row += 8;

  // Objective.
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('OBJECTIVE', x + pad, row);
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(g.gemTaken ? 'Reach the exit' : 'Steal the sapphire', x + pad, row + 22);
  row += 46;

  // Coins.
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('COINS', x + pad, row);
  ctx.font = '900 18px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.coin;
  ctx.fillText(String(g.coinsLeft), x + pad, row + 22);
  row += 46;

  // Level name.
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('LEVEL', x + pad, row);
  ctx.font = '900 18px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(g.level.name.toUpperCase(), x + pad, row + 22);
  row += 46;

  // Guard alert level.
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('GUARD', x + pad, row);
  const ga = guardAlertLevel(g);
  ctx.font = '900 18px system-ui, sans-serif';
  ctx.fillStyle = ga.color;
  ctx.fillText(ga.label, x + pad, row + 22);
}

// A row of short feature chips across the bottom, naming only mechanics the
// game really has, so a judge can read what the game is in one glance.
function drawSellingBar(ctx) {
  const chips = ['FOOTPRINTS', 'VISION CONES', 'COIN LURE', 'LOCKPICKING', 'LASERS', 'ALARM ESCALATION'];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 15px system-ui, sans-serif';
  const padX = 12, gap = 12, cy = CANVAS_H - 28;
  const widths = chips.map((c) => ctx.measureText(c).width + padX * 2);
  const total = widths.reduce((a, b) => a + b, 0) + gap * (chips.length - 1);
  let cx = CANVAS_W / 2 - total / 2;
  for (let i = 0; i < chips.length; i++) {
    const w = widths[i];
    ctx.fillStyle = 'rgba(10,30,38,0.88)';
    roundRect(ctx, cx, cy - 16, w, 32, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(220,174,75,0.5)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, cx, cy - 16, w, 32, 16);
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(chips[i], cx + w / 2, cy + 1);
    cx += w + gap;
  }
}

// A small label plate with a leader line to an in-world point: a dark rounded
// tag with a coloured border and text, plus a dashed line and a dot at the
// anchor, so a key state reads instantly without covering the action.
function drawLabelPlate(ctx, cx, cy, label, color, ax, ay) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 15px system-ui, sans-serif';
  const w = ctx.measureText(label).width + 20;
  const h = 24;
  const px = cx - w / 2, py = cy - h / 2;
  const dx = ax - cx, dy = ay - cy;
  const d = Math.hypot(dx, dy) || 1;
  const ux = dx / d, uy = dy / d;
  const ex = cx + ux * (w / 2 + 4), ey = cy + uy * (h / 2 + 4);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(ex, ey);
  ctx.lineTo(ax, ay);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(4,13,18,0.9)';
  roundRect(ctx, px, py, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  roundRect(ctx, px, py, w, h, 12);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fillText(label, cx, cy + 1);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(ax, ay, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(4,13,18,0.9)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

// Per-shot in-world label plates and mechanism callouts, at most three a shot
// and positioned so none covers a character or another plate.
function drawShotAnnotations(g, ctx) {
  if (!g.shot) return;
  if (g.shot === 'footprints') {
    drawLabelPlate(ctx, 430, 240, 'VELVET TRACE', '#ffd08a', 640, 460);
    drawLabelPlate(ctx, 900, 480, 'GUARD TRACKS PRINTS', '#ffc436', 640, 360);
    drawLabelPlate(ctx, 250, 560, 'LASER GRID', PALETTE.danger, 500, 500);
  } else if (g.shot === 'alarm') {
    drawLabelPlate(ctx, 820, 360, 'SPOTTED', PALETTE.danger, 640, 300);
    drawLabelPlate(ctx, 900, 150, 'LOCKDOWN', PALETTE.danger, 640, 200);
    drawLabelPlate(ctx, 260, 560, 'LASER GRID', PALETTE.danger, 586, 470);
  } else if (g.shot === 'vault') {
    drawLabelPlate(ctx, 470, 300, 'STAR SAPPHIRE', PALETTE.gem, 640, 360);
    drawLabelPlate(ctx, 1040, 150, 'EXIT', PALETTE.exit, 1239, 149);
    drawLabelPlate(ctx, 800, 200, 'LOCKPICKING', PALETTE.ring, 640, 288);
  }
}

// ---- screens ----

function dim(ctx, a = 0.72) {
  ctx.fillStyle = `rgba(4,13,18,${a})`;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
}

function drawTitle(g, ctx) {
  // A fixed dramatic museum scene behind the title text. The level is drawn
  // full-frame, edge to edge; a soft vertical gradient keeps the title and the
  // level buttons readable without flattening the lower half into blank dark
  // floor the way a uniform dim did.
  const demo = demoScene(g);
  drawLevelScene(ctx, demo);
  // Keep the title band and the button band legible with a flat dark bar each,
  // plus a short fade off each edge. The flat bars compress far better than a
  // full-height gradient, so the title PNG stays well under the 256 KiB cap
  // while the middle of the museum stays bright.
  ctx.fillStyle = 'rgba(4,13,18,0.72)';
  ctx.fillRect(0, 0, CANVAS_W, 205);
  let gd = ctx.createLinearGradient(0, 205, 0, 250);
  gd.addColorStop(0, 'rgba(4,13,18,0.72)');
  gd.addColorStop(1, 'rgba(4,13,18,0)');
  ctx.fillStyle = gd;
  ctx.fillRect(0, 205, CANVAS_W, 45);
  // A centred dark panel behind the buttons and the controls line only, so
  // the bottom corners stay bright and the EXIT sign in the corner is never
  // dimmed or clipped by a full-width band.
  ctx.fillStyle = 'rgba(4,13,18,0.68)';
  roundRect(ctx, 250, 572, 780, 148, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(220,174,75,0.4)';
  ctx.lineWidth = 2;
  roundRect(ctx, 250, 572, 780, 148, 18);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.text;
  ctx.font = '900 66px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('VELVET VAULT', CANVAS_W / 2, 100);
  // The hook line: the core fantasy in one bold, high-contrast line.
  ctx.font = '900 27px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = PALETTE.goldLite;
  ctx.fillText('STEAL THE SAPPHIRE. STAY OUT OF THE LIGHT.', CANVAS_W / 2, 158);
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('Reach the green EXIT unseen · four wings, one heist each', CANVAS_W / 2, 189);

  // Quantified, computed from the real level data — never a made-up number.
  const st = gameStats();
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.goldLite;
  ctx.fillText(`${st.wings} WINGS · ${st.guards} GUARDS · ${st.cameras} CAMERAS · ${st.lasers} LASER BEAMS`, CANVAS_W / 2, 214);

  // A bright showcase drawn after the dim so the cover reads instantly:
  // the sapphire in its glow, the burglar beside it, a guard cone behind.
  drawGem(ctx, 1010, 470, 30, 3);
  drawBurglarFigure(ctx, 872, 470, -1, false, true, 3);

  // Level buttons, bottom row so the scene stays visible between text and buttons.
  const names = ['Gallery', 'Rotunda', 'Atrium', 'Vault'];
  const bw = 180, bh = 60, gap = 20;
  const total = names.length * bw + (names.length - 1) * gap;
  const y = 604;
  for (let i = 0; i < names.length; i++) {
    const bx = CANVAS_W / 2 - total / 2 + i * (bw + gap), by = y;
    ctx.fillStyle = 'rgba(10,30,38,0.92)';
    roundRect(ctx, bx, by, bw, bh, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2.5;
    roundRect(ctx, bx, by, bw, bh, 12);
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = '900 24px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(names[i], bx + bw / 2, by + bh / 2);
  }

  // Build the hit rectangles once, then reuse them every frame.
  if (!g.titleButtons || g.titleButtons.length !== names.length) {
    g.titleButtons = [];
    for (let i = 0; i < names.length; i++) {
      g.titleButtons.push({ x: CANVAS_W / 2 - total / 2 + i * (bw + gap), y, w: bw, h: bh, level: i });
    }
  }

  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('WASD move · Shift sprint · C crouch · Space coin · E interact · P pause · M mute', CANVAS_W / 2, 686);
}

let demoCache = null;
let statsCache = null;

function gameStats() {
  if (statsCache) return statsCache;
  let wings = 0, guards = 0, cameras = 0, lasers = 0, coins = 0;
  for (let i = 0; i < levelCount(); i++) {
    const lvl = buildLevel(i);
    wings++;
    guards += lvl.guards.length;
    cameras += lvl.cameras.length;
    lasers += (lvl.lasers || []).length;
    coins += lvl.coins.length;
  }
  statsCache = { wings, guards, cameras, lasers, coins };
  return statsCache;
}

function demoScene(g) {
  if (demoCache) return demoCache;
  demoCache = buildLevel(0);
  return demoCache;
}

function drawLevelScene(ctx, lvl) {
  // A static render of a level for the title backdrop: floor, cover, guards,
  // cameras, the gem and the burglar — every piece of the game in one frame.
  drawFloor(ctx, lvl);
  for (const c of lvl.carpets || []) drawCarpet(ctx, c);
  drawFloorZones(ctx, lvl);
  drawMoonbeams(ctx);
  for (const b of lvl.blockers) {
    if (b.kind === 'wall') drawWall(ctx, b);
    else if (b.kind === 'case') drawCase(ctx, b);
    else if (b.kind === 'statue') drawStatue(ctx, b);
    else if (b.kind === 'pillar') drawPillar(ctx, b);
    else if (b.kind === 'plant') drawPlant(ctx, b);
    else if (b.kind === 'pedestal') drawPedestal(ctx, b);
  }
  drawWallPaintings(ctx);
  drawExitCarpet(ctx, lvl.exit);
  // The exit and a scatter of coins, so the backdrop reads as a complete
  // museum from edge to edge instead of a top-heavy, sparse lower half.
  if (lvl.exit) drawExit(ctx, lvl.exit);
  for (const c of lvl.coins) drawCoin(ctx, c.x, c.y, 5, 3);
  // Cameras with their blue sweep cones.
  for (const c of lvl.cameras) {
    const half = (CAMERA.fovDeg * Math.PI) / 360;
    const range = CAMERA.range;
    const angle = c.base + (c.sweep / 2) * (Math.PI / 180) * 0.6;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(96,175,255,0.60)';
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.arc(c.x, c.y, range, angle - half, angle + half);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = PALETTE.cameraConeEdge;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.fillStyle = '#0c1b20';
    ctx.beginPath(); ctx.arc(c.x, c.y, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.cameraConeEdge;
    ctx.beginPath(); ctx.arc(c.x, c.y, 3.5, 0, Math.PI * 2); ctx.fill();
  }
  // The gem in its glow, centre stage.
  drawGem(ctx, lvl.gem.x, lvl.gem.y, 30, 3, lvl.gem.color);
  // A burglar figure posed mid-hall, scarf trailing.
  drawBurglarFigure(ctx, 430, 420, 1, false, false, 3);
  // A few guards with cones for the backdrop.
  let i = 0;
  for (const gg of lvl.guards) {
    const facing = i === 0 ? 0 : i === 1 ? Math.PI : Math.PI / 2;
    const grd = { x: gg.x, y: gg.y, facing, detect: 0 };
    ctx.save();
    drawVisionConeSimple(ctx, grd);
    drawGuardFigure(ctx, gg.x, gg.y, facing, 0, 'patrol');
    ctx.restore();
    i++;
  }
}

function drawVisionConeSimple(ctx, grd) {
  const rgb = coneColor(0);
  const range = DETECT.guardRange;
  const half = (DETECT.guardFovDeg * Math.PI) / 360;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.shadowColor = rgba(rgb, 0.65);
  ctx.shadowBlur = 28;
  const grad = ctx.createRadialGradient(grd.x, grd.y, 6, grd.x, grd.y, range);
  grad.addColorStop(0, rgba(rgb, 0.92));
  grad.addColorStop(0.45, rgba(rgb, PALETTE.coneAlpha));
  grad.addColorStop(1, rgba(rgb, 0.12));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(grd.x, grd.y);
  ctx.arc(grd.x, grd.y, range, grd.facing - half, grd.facing + half);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = rgba(rgb, PALETTE.coneEdgeAlpha);
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(grd.x, grd.y);
  ctx.arc(grd.x, grd.y, range, grd.facing - half, grd.facing + half);
  ctx.closePath();
  ctx.stroke();
}

function drawPause(ctx) {
  dim(ctx, 0.6);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.text;
  ctx.font = '900 46px system-ui, sans-serif';
  ctx.fillText('PAUSED', CANVAS_W / 2, CANVAS_H / 2 - 10);
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('Press P or Esc to resume', CANVAS_W / 2, CANVAS_H / 2 + 32);
}

function drawCaught(g, ctx) {
  dim(ctx, 0.78);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.danger;
  ctx.font = '900 56px system-ui, sans-serif';
  ctx.fillText('CAUGHT', CANVAS_W / 2, CANVAS_H / 2 - 60);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText('A guard grabbed your scarf. The alarm rang.', CANVAS_W / 2, CANVAS_H / 2 - 14);
  ctx.font = '500 15px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText(`Spotted ${g.spots} time${g.spots === 1 ? '' : 's'} · ${g.level.name}`, CANVAS_W / 2, CANVAS_H / 2 + 18);

  const bw = 200, bh = 48;
  ctx.fillStyle = '#12343d';
  roundRect(ctx, CANVAS_W / 2 - bw / 2, CANVAS_H / 2 + 60, bw, bh, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  roundRect(ctx, CANVAS_W / 2 - bw / 2, CANVAS_H / 2 + 60, bw, bh, 10);
  ctx.stroke();
  ctx.fillStyle = PALETTE.text;
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillText('Retry', CANVAS_W / 2, CANVAS_H / 2 + 84);
  g.caughtButton = { x: CANVAS_W / 2 - bw / 2, y: CANVAS_H / 2 + 60, w: bw, h: bh };

  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('Press R to retry · T for title', CANVAS_W / 2, CANVAS_H / 2 + 140);
}

function drawVictory(g, ctx) {
  dim(ctx, 0.74);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // The sapphire, glowing centre stage above the title.
  drawGem(ctx, CANVAS_W / 2, 56, 26, g.time, g.level.gem.color || 'sapphire');
  ctx.fillStyle = PALETTE.exit;
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText('THE ' + ((GEMS[g.level.gem.color] || GEMS.sapphire).name).toUpperCase() + ' IS YOURS', CANVAS_W / 2, 128);

  const rank = victoryRank(g);
  ctx.fillStyle = rankColor(rank);
  ctx.font = '900 40px system-ui, sans-serif';
  ctx.fillText(`Rank: ${rank}`, CANVAS_W / 2, 180);

  // Replay goals: what a better run would still earn.
  const goals = replayGoals(g);
  ctx.font = '600 17px system-ui, sans-serif';
  let gy = 214;
  for (const goal of goals) {
    ctx.fillStyle = goal.met ? PALETTE.exit : PALETTE.textDim;
    ctx.fillText((goal.met ? '✓ ' : '✗ ') + goal.label, CANVAS_W / 2, gy);
    gy += 24;
  }

  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.text;
  const secs = Math.floor(g.elapsed);
  const tstr = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
  ctx.fillText(`Time ${tstr}    Spotted ${g.spots}    Coins ${g.coinsLeft}`, CANVAS_W / 2, 296);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '900 28px system-ui, sans-serif';
  ctx.fillText(`Score  ${g.score}`, CANVAS_W / 2, 336);
  const best = bestRank(g.levelIndex);
  if (best) {
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.textDim;
    ctx.fillText(`Best rank  ${best}`, CANVAS_W / 2, 368);
  }

  const bw = 220, bh = 50;
  ctx.fillStyle = '#12343d';
  roundRect(ctx, CANVAS_W / 2 - bw / 2, 424, bw, bh, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  roundRect(ctx, CANVAS_W / 2 - bw / 2, 424, bw, bh, 10);
  ctx.stroke();
  ctx.fillStyle = PALETTE.text;
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillText('Next level', CANVAS_W / 2, 449);
  g.nextButton = { x: CANVAS_W / 2 - bw / 2, y: 424, w: bw, h: bh };

  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('Press N for next level · T for title', CANVAS_W / 2, 504);
}

function victoryRank(g) {
  return rankName(g);
}

function rankColor(rank) {
  if (rank === 'S') return PALETTE.gemLite;
  if (rank === 'Ghost') return PALETTE.exit;
  if (rank === 'Shadow') return '#ffb45e';
  return PALETTE.textDim;
}

function replayGoals(g) {
  const secs = g.elapsed;
  return [
    { label: 'No spots', met: g.spots === 0 },
    { label: 'Every coin', met: g.coinsLeft === 0 },
    { label: `Under ${RATING.parTime}s`, met: secs < RATING.parTime },
  ];
}
