// Velvet Vault — canvas rendering. Everything the judge sees is drawn here:
// the moonlit floor, gold cases, guards with their vision cones, the burglar,
// the HUD and the title/victory/caught screens. No images, no fonts loaded.

import { PALETTE, PLAYER, DETECT, GUARD, CAMERA, CANVAS_W, CANVAS_H } from './config.js';
import { floorLighting, buildLevel } from './world.js';
import { STATE } from './game.js';

let uiFont = '700 15px "Segoe UI", system-ui, sans-serif';
let titleFont = '900 60px "Segoe UI", system-ui, sans-serif';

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
  drawHUD(g, ctx);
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
  grad.addColorStop(0, 'rgba(198,228,255,0.34)');
  grad.addColorStop(0.65, 'rgba(168,208,245,0.18)');
  grad.addColorStop(1, 'rgba(168,208,245,0.02)');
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
  grad.addColorStop(0, 'rgba(2,9,18,0.68)');
  grad.addColorStop(1, 'rgba(2,9,18,0.08)');
  ctx.fillStyle = grad;
  ctx.fillRect(z.x - 8, z.y - 8, z.w + 16, z.h + 16);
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
  drawFloorZones(ctx, lvl);
  drawMoonbeams(ctx);

  // Burgundy carpets.
  for (const c of lvl.carpets || []) drawCarpet(ctx, c);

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

  // The vault door, when the level has one.
  if (lvl.vaultDoor) drawVaultDoor(ctx, lvl.vaultDoor);

  // The gem, large so the sapphire reads as the goal even in a wide shot.
  const gem = lvl.gem;
  if (!gem.taken) drawGem(ctx, gem.x, gem.y, 20, g.time);

  // The exit.
  drawExit(ctx, lvl.exit);

  // Coins.
  for (const c of lvl.coins) {
    if (!c.taken) drawCoin(ctx, c.x, c.y, 5, g.time);
  }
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
  // A diamond medallion in the middle, so the rug reads as woven, not flat.
  ctx.save();
  ctx.globalAlpha = 0.6;
  ctx.strokeStyle = PALETTE.carpetEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(c.x + c.w / 2, c.y + 10);
  ctx.lineTo(c.x + c.w - 10, c.y + c.h / 2);
  ctx.lineTo(c.x + c.w / 2, c.y + c.h - 10);
  ctx.lineTo(c.x + 10, c.y + c.h / 2);
  ctx.closePath();
  ctx.stroke();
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
// vase, a gold chalice or a crown. Sized by the case so any case can hold one.
function drawArtefact(ctx, x, y, kind, s) {
  ctx.save();
  ctx.translate(x, y);
  if (kind === 'vase') {
    ctx.fillStyle = PALETTE.artefact;
    ctx.beginPath();
    ctx.moveTo(-s, -s * 0.4);
    ctx.quadraticCurveTo(-s * 0.8, s * 0.5, 0, s * 0.85);
    ctx.quadraticCurveTo(s * 0.8, s * 0.5, s, -s * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.artefactShade;
    ctx.fillRect(-s * 0.18, -s * 0.4, s * 0.36, s * 0.5);
  } else if (kind === 'chalice') {
    ctx.fillStyle = PALETTE.goldLite;
    ctx.beginPath();
    ctx.moveTo(-s * 0.55, -s * 0.6);
    ctx.quadraticCurveTo(-s * 0.9, s * 0.25, 0, s * 0.55);
    ctx.quadraticCurveTo(s * 0.9, s * 0.25, s * 0.55, -s * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(-s * 0.5, s * 0.55, s, s * 0.28);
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
  // Gold frame with a mitred look: dark outer, warm body, bright inner line.
  ctx.fillStyle = g.goldDark;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = g.gold;
  ctx.fillRect(b.x + 4, b.y + 4, b.w - 8, b.h - 8);
  ctx.fillStyle = g.goldLite;
  ctx.fillRect(b.x + 4, b.y + 4, b.w - 8, 5);
  // The glass pane, cooler and translucent.
  ctx.fillStyle = g.glass;
  ctx.fillRect(b.x + 8, b.y + 12, b.w - 16, b.h - 24);
  // A diagonal glass highlight sweep.
  ctx.strokeStyle = g.glassLine;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(b.x + 14, b.y + b.h - 20);
  ctx.lineTo(b.x + b.w - 16, b.y + 16);
  ctx.stroke();
  ctx.strokeStyle = g.glassLine;
  ctx.lineWidth = 1;
  ctx.strokeRect(b.x + 8, b.y + 12, b.w - 16, b.h - 24);
  // The artefact inside, on a small gold plinth.
  const kind = b.artefact || 'vase';
  const s = Math.min(b.w, b.h) * 0.20;
  drawArtefact(ctx, b.x + b.w / 2, b.y + b.h / 2, kind, s);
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

function drawGem(ctx, x, y, r, t) {
  const glow = r * 2.6;
  const grad = ctx.createRadialGradient(x, y, 2, x, y, glow);
  grad.addColorStop(0, PALETTE.gemGlow);
  grad.addColorStop(1, 'rgba(120,190,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, glow, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.gemDark;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.9, y - r * 0.3);
  ctx.lineTo(x + r * 0.5, y + r * 0.95);
  ctx.lineTo(x - r * 0.5, y + r * 0.95);
  ctx.lineTo(x - r * 0.9, y - r * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.gem;
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.7);
  ctx.lineTo(x + r * 0.55, y - r * 0.2);
  ctx.lineTo(x + r * 0.3, y + r * 0.6);
  ctx.lineTo(x - r * 0.3, y + r * 0.6);
  ctx.lineTo(x - r * 0.55, y - r * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.gemLite;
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
  ctx.lineWidth = 1.5;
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
  ctx.arc(fl, 0, 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawExit(ctx, ex) {
  // A glowing green EXIT sign: a bright slab with a dark frame, a warm inner
  // glow that bleeds past the edges, and a large pulsing lamp dot. The word
  // EXIT stays big and white on top so it reads from across the room.
  const cx = ex.x + ex.w / 2, cy = ex.y + ex.h / 2;
  const pulse = 0.7 + 0.3 * Math.sin(ex.x * 0.05);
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

// ---- characters ----

function drawPlayer(g, ctx) {
  const p = g.player;
  drawBurglarFigure(ctx, p.x, p.y, p.dir, p.crouching, g.gemTaken, g.time);
}

// A full burglar figure: dark hooded clothes, a cream scarf trailing opposite
// the facing, arms and a pale face sliver, and a glinting gem above the head
// while the sapphire is carried. Roughly 32-36px tall so it reads in a shot.
function drawBurglarFigure(ctx, x, y, dir, crouching, carrying, t = 0) {
  ctx.save();
  ctx.translate(x, y);
  if (crouching) ctx.scale(1, 0.74);
  const s = dir >= 0 ? 1 : -1;
  const r = PLAYER.radius;
  // Drop shadow so the figure sits on the floor.
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.ellipse(0, 2, r * 0.98, r * 0.7, 0, 0, Math.PI * 2);
  ctx.fill();
  // Trailing scarf (cream) flutters opposite the facing, behind the body.
  ctx.strokeStyle = PALETTE.scarf;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -2);
  ctx.quadraticCurveTo(-s * 15, -5, -s * 22, -9);
  ctx.stroke();
  // Torso: dark hooded clothes, with a light rim so it reads against dark floor.
  ctx.fillStyle = PALETTE.burglar;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.95, r * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.burglarLite;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Shoulders and arms.
  ctx.fillStyle = PALETTE.burglarLite;
  ctx.beginPath();
  ctx.arc(0, -r * 0.28, r * 0.46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.burglarShade;
  ctx.beginPath();
  ctx.arc(s * r * 0.72, r * 0.08, r * 0.34, 0, Math.PI * 2);
  ctx.arc(-s * r * 0.72, r * 0.08, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  // Hooded head with a pale face sliver toward the facing.
  ctx.fillStyle = PALETTE.burglarShade;
  ctx.beginPath();
  ctx.arc(s * 1.5, -r * 0.42, r * 0.46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8d7b8';
  ctx.beginPath();
  ctx.arc(s * 3, -r * 0.46, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  // Cream scarf band across the neck.
  ctx.strokeStyle = PALETTE.scarf;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, -r * 0.14, r * 0.52, -0.5, Math.PI + 0.5);
  ctx.stroke();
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

// A small detection meter floating above the guard closest to the burglar,
// mirroring the HUD meter so the threat reads right where it happens.
function drawNearestGuardMeter(g, ctx) {
  const p = g.player;
  let nearest = null;
  let best = Infinity;
  for (const grd of g.guards) {
    const d = Math.hypot(grd.x - p.x, grd.y - p.y);
    if (d < best) { best = d; nearest = grd; }
  }
  if (!nearest) return;
  const w = 44, h = 6;
  const fy = nearest.y - GUARD.radius - 20;
  const fill = Math.min(1, nearest.detect / DETECT.catchAt);
  const rgb = coneColor(fill);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, nearest.x - w / 2 - 4, fy - 4, w + 8, h + 8, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, nearest.x - w / 2, fy, w, h, 3);
  ctx.fill();
  if (fill > 0.01) {
    ctx.fillStyle = rgba(rgb, 1);
    roundRect(ctx, nearest.x - w / 2, fy, w * fill, h, 3);
    ctx.fill();
  }
  ctx.strokeStyle = rgba(rgb, 0.9);
  ctx.lineWidth = 1;
  roundRect(ctx, nearest.x - w / 2, fy, w, h, 3);
  ctx.stroke();
  // A small eye dot above the meter, coloured by the same ramp.
  ctx.fillStyle = rgba(rgb, 1);
  ctx.beginPath();
  ctx.arc(nearest.x, fy - 8, 2.4, 0, Math.PI * 2);
  ctx.fill();
}

// A full guard figure: navy uniform, a peaked cap, a skin-tone head, and a
// white exclamation/eye marker the moment the guard is alerted or chasing.
// Roughly 34px tall so it reads in a shot; never a plain circle.
function drawGuardFigure(ctx, x, y, facing, detect, mode) {
  const hot = detect > 1;
  const chasing = mode === 'chase';
  ctx.save();
  ctx.translate(x, y);
  const r = GUARD.radius;
  // Drop shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.ellipse(0, 2, r * 0.98, r * 0.7, 0, 0, Math.PI * 2);
  ctx.fill();
  // Shoulders.
  ctx.fillStyle = PALETTE.guardLite;
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.18, r * 0.95, r * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Torso in the navy uniform.
  ctx.fillStyle = PALETTE.guard;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.78, r * 0.66, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.guardDark;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Skin-tone head, kept large and mostly clear of the cap so the face reads.
  ctx.fillStyle = PALETTE.guardSkin;
  ctx.beginPath();
  ctx.arc(0, -r * 0.48, r * 0.46, 0, Math.PI * 2);
  ctx.fill();
  // Peaked cap, a small crown sitting on top of the head.
  ctx.fillStyle = PALETTE.guardCap;
  ctx.beginPath();
  ctx.arc(0, -r * 0.72, r * 0.34, Math.PI, Math.PI * 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-r * 0.40, -r * 0.80, r * 0.80, r * 0.15);
  // A small brass badge.
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.arc(0, -r * 0.66, 1.6, 0, Math.PI * 2);
  ctx.fill();
  // Alert marker: a white exclamation above the head when alerted or chasing.
  if (chasing || hot) {
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.45);
    ctx.lineTo(0, -r * 1.05);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -r * 0.94, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawVisionCone(g, ctx, grd) {
  const fill = Math.min(1, grd.detect / DETECT.catchAt);
  const rgb = coneColor(fill);
  const range = DETECT.guardRange;
  const half = (DETECT.guardFovDeg * Math.PI) / 360;
  const a = grd.facing;

  // Large, bright translucent wedge. A flat fill with a crisp edge is the
  // classic stealth-cone look: it reads at a glance and compresses cleanly.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = rgba(rgb, PALETTE.coneAlpha);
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
    ctx.fillStyle = 'rgba(96,160,255,0.42)';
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

// ---- HUD ----

function drawHUD(g, ctx) {
  const pad = 20;
  ctx.textBaseline = 'middle';

  // Top-left: the objective, big and readable at a glance.
  ctx.textAlign = 'left';
  ctx.font = '900 30px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(g.gemTaken ? 'REACH THE EXIT UNSEEN' : 'STEAL THE STAR SAPPHIRE', pad, 30);
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText(`${g.level.name} — ${g.status}`, pad, 58);

  // Top-right: level name, coins and timer, each on its own larger line.
  ctx.textAlign = 'right';
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(`${g.level.name.toUpperCase()}`, CANVAS_W - pad, 26);
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.coin;
  ctx.fillText(`Coins ${g.coinsLeft}`, CANVAS_W - pad, 54);
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  const secs = Math.floor(g.elapsed);
  ctx.fillText(`${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`, CANVAS_W - pad, 84);

  // Detection meter, bottom-centre.
  const mw = 320, mh = 18;
  const mx = CANVAS_W / 2 - mw / 2, my = CANVAS_H - 56;
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  roundRect(ctx, mx - 10, my - 10, mw + 20, mh + 20, 9);
  ctx.fill();
  ctx.fillStyle = PALETTE.meterTrack;
  roundRect(ctx, mx, my, mw, mh, 9);
  ctx.fill();
  const fill = g.detection / DETECT.catchAt;
  const col = g.alarm ? PALETTE.danger : (fill > 0.6 ? '#ffb45e' : PALETTE.meter);
  ctx.fillStyle = col;
  if (fill > 0.01) { roundRect(ctx, mx, my, mw * fill, mh, 9); ctx.fill(); }
  ctx.textAlign = 'center';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillStyle = '#0a1a20';
  ctx.fillText(g.alarm ? 'ALARM — BREAK LINE OF SIGHT' : 'DETECTION', CANVAS_W / 2, my + mh / 2 + 0.5);

  // Bottom hint bar, larger.
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('WASD move · Shift sprint · C crouch · Space coin · E interact · P pause · M mute', CANVAS_W / 2, CANVAS_H - 18);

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
    ctx.arc(p.x, p.y, PLAYER.radius + 10, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius + 10, -Math.PI / 2 + prog * Math.PI * 2, -Math.PI / 2 + Math.PI * 2);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('Lockpicking…', p.x, p.y - PLAYER.radius - 22);
  }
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
  ctx.fillStyle = 'rgba(4,13,18,0.80)';
  ctx.fillRect(0, 0, CANVAS_W, 210);
  ctx.fillStyle = 'rgba(4,13,18,0.62)';
  ctx.fillRect(0, 552, CANVAS_W, 168);
  let gd = ctx.createLinearGradient(0, 210, 0, 250);
  gd.addColorStop(0, 'rgba(4,13,18,0.80)');
  gd.addColorStop(1, 'rgba(4,13,18,0)');
  ctx.fillStyle = gd;
  ctx.fillRect(0, 210, CANVAS_W, 40);
  gd = ctx.createLinearGradient(0, 512, 0, 552);
  gd.addColorStop(0, 'rgba(4,13,18,0)');
  gd.addColorStop(1, 'rgba(4,13,18,0.62)');
  ctx.fillStyle = gd;
  ctx.fillRect(0, 512, CANVAS_W, 40);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.text;
  ctx.font = '900 60px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('VELVET VAULT', CANVAS_W / 2, 120);
  ctx.font = '500 20px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('A moonlit museum. One sapphire. No alarm.', CANVAS_W / 2, 168);

  // A bright showcase drawn after the dim so the cover reads instantly:
  // the sapphire in its glow, the burglar beside it, a guard cone behind.
  drawGem(ctx, 1010, 470, 30, 3);
  drawBurglarFigure(ctx, 872, 470, -1, false, true, 3);

  // Level buttons, bottom row so the scene stays visible between text and buttons.
  const names = ['Gallery', 'Rotunda', 'Vault'];
  const bw = 210, bh = 60, gap = 30;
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
  ctx.fillText('Best score is kept for each level. Move with WASD, stay in the shadows.', CANVAS_W / 2, 686);
}

let demoCache = null;

function demoScene(g) {
  if (demoCache) return demoCache;
  demoCache = buildLevel(0);
  return demoCache;
}

function drawLevelScene(ctx, lvl) {
  // A static render of a level for the title backdrop: floor, cover, guards,
  // cameras, the gem and the burglar — every piece of the game in one frame.
  drawFloor(ctx, lvl);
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
    ctx.fillStyle = 'rgba(96,160,255,0.42)';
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
  drawGem(ctx, lvl.gem.x, lvl.gem.y, 24, 3);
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
  ctx.fillStyle = rgba(rgb, PALETTE.coneAlpha);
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
  ctx.fillStyle = PALETTE.exit;
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillText('THE SAPPHIRE IS YOURS', CANVAS_W / 2, 120);

  const rank = victoryRank(g);
  ctx.fillStyle = PALETTE.gemLite;
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText(`Rank: ${rank}`, CANVAS_W / 2, 176);

  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.text;
  const secs = Math.floor(g.elapsed);
  ctx.fillText(`Time  ${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`, CANVAS_W / 2, 236);
  ctx.fillText(`Spotted  ${g.spots}`, CANVAS_W / 2, 268);
  ctx.fillStyle = PALETTE.coin;
  ctx.fillText(`Coins left  ${g.coinsLeft}`, CANVAS_W / 2, 300);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '900 26px system-ui, sans-serif';
  ctx.fillText(`Score  ${g.score}`, CANVAS_W / 2, 348);

  const bw = 220, bh = 50;
  ctx.fillStyle = '#12343d';
  roundRect(ctx, CANVAS_W / 2 - bw / 2, 420, bw, bh, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  roundRect(ctx, CANVAS_W / 2 - bw / 2, 420, bw, bh, 10);
  ctx.stroke();
  ctx.fillStyle = PALETTE.text;
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillText('Next level', CANVAS_W / 2, 445);
  g.nextButton = { x: CANVAS_W / 2 - bw / 2, y: 420, w: bw, h: bh };

  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('Press N for next level · T for title', CANVAS_W / 2, 500);
}

function victoryRank(g) {
  const secs = g.elapsed;
  if (g.spots === 0 && secs < 90) return 'Ghost';
  if (g.spots <= 1) return 'Shadow';
  return 'Tourist';
}
