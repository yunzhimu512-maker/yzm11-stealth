// Velvet Vault — tuning constants and the moonlit-museum palette.
// Everything the rest of the game sizes itself by lives here, so a feel
// change is one number, not a hunt through the code.

export const CANVAS_W = 1280;
export const CANVAS_H = 720;

export const PALETTE = {
  bg: '#0a2127',
  floor: '#0e2e37',
  floorAlt: '#0c2a32',
  grout: '#15505b',
  groutLit: '#1b606c',
  wall: '#07191f',
  wallTop: '#0c242b',
  carpet: '#5a2030',
  carpetEdge: '#74304a',
  carpetInner: '#6d2a3c',
  gold: '#dcae4b',
  goldDark: '#9a7424',
  goldLite: '#f0cf7e',
  caseBase: '#2a1f14',
  caseBaseDark: '#150e08',
  flash: '#fff2a8',
  glass: 'rgba(165,225,245,0.20)',
  glassLine: 'rgba(205,242,252,0.35)',
  artefact: '#cfcbbd',
  artefactShade: '#a9a492',
  statue: '#cfcbbd',
  statueShade: '#a9a492',
  pillar: '#2a4a52',
  pillarLite: '#3a626b',
  pillarCap: '#3d626b',
  plant: '#2f8a53',
  plantDark: '#1d5c36',
  plantLite: '#54b376',
  plantPot: '#6d4a2f',
  plantPotDark: '#4a2f1d',
  moon: 'rgba(185,222,255,0.13)',
  moonLine: 'rgba(220,240,255,0.28)',
  shadow: 'rgba(3,14,22,0.55)',
  burglar: '#2c3446',
  burglarShade: '#141924',
  burglarLite: '#4a5568',
  burglarRim: '#ffd08a',
  scarf: '#fff2d6',
  guard: '#1e3a5f',
  guardDark: '#12263f',
  guardCap: '#0c2340',
  guardLite: '#35608e',
  guardSkin: '#e0b185',
  // Guard vision cones: amber at rest, shading orange then red as detection
  // fills. Kept as RGB triples so the renderer can lerp the ramp smoothly.
  coneAmber: [255, 196, 54],
  coneOrange: [255, 132, 20],
  coneRed: [255, 60, 22],
  coneAlpha: 0.55,
  coneEdgeAlpha: 1,
  cameraCone: 'rgba(90,155,255,0.46)',
  cameraConeEdge: 'rgba(120,170,255,0.95)',
  gem: '#5fb4ff',
  gemLite: '#bfe3ff',
  gemDark: '#2f6fc0',
  gemGlow: 'rgba(120,190,255,0.5)',
  exit: '#41d873',
  exitDark: '#1d7a3f',
  exitLite: '#8af0ae',
  coin: '#f3c14e',
  coinDark: '#a87f1f',
  text: '#ece6d2',
  textDim: '#a8b9b1',
  danger: '#ff5a4a',
  dangerGlow: 'rgba(255,70,50,0.5)',
  meter: '#7ee2ff',
  meterTrack: 'rgba(255,255,255,0.12)',
  ring: '#f3c14e',
  noise: 'rgba(255,255,255,0.55)',
};

export const PLAYER = {
  radius: 19,
  walk: 148,
  crouch: 76,
  sprint: 262,
  noiseRadius: 46,
  lockpickMs: 3000,
};

export const DETECT = {
  guardRange: 320,
  guardFovDeg: 80,
  rateBase: 55,
  rateCrouch: 26,
  rateSprint: 88,
  shadowMul: 0.55,
  moonMul: 1.35,
  decay: 34,
  catchAt: 100,
  escapeWindow: 5,
  hiddenGrace: 1.2,
};

export const GUARD = {
  radius: 18,
  walk: 64,
  chase: 152,
  investigate: 84,
  hearRange: 150,
};

export const CAMERA = {
  range: 340,
  fovDeg: 34,
  sweepDeg: 90,
  sweepSpeed: 22,
};

export const COIN_SCORE = 5;
export const SPOT_SCORE = 10;

// ---- footprints: marble is noisy, velvet is silent but takes a trace ----

export const TRACE = {
  spacing: 26,          // px of travel between two auto-laid prints
  life: 9,              // seconds a real print stays before fading
  fakeLife: 14,         // seconds a planted fake print stays
  trackAge: 4.5,        // a guard only follows prints this fresh
  trackRange: 170,      // how far a guard can spot a print to track
  eraseRadius: 74,      // sweep radius while erasing
  plantCount: 5,        // fake prints planted at once
  plantSpacing: 22,     // gap between planted fake prints
  maxPrints: 240,
};

export const LASER = {
  detectDist: 11,       // px from the beam line that counts as a trip
  tripCooldown: 1.6,    // seconds between trips
};

export const ALARM = {
  // Escalation stages: the longer the alarm runs and the more the burglar
  // trips, the tighter the net. escape is the break-line-of-sight window;
  // chaseMul scales guard chase speed.
  stages: [
    { name: 'ALERT', escape: 6.0, chaseMul: 1.0 },
    { name: 'ALARM', escape: 5.0, chaseMul: 1.18 },
    { name: 'LOCKDOWN', escape: 4.0, chaseMul: 1.36 },
  ],
};

export const RATING = {
  parTime: 75,          // seconds: under this AND perfect = S rank
};

// Each wing's artefact: colour and name, so a four-wing campaign reads as four
// heists, each stealing a different gem, not the same sapphire four times.
export const GEMS = {
  topaz: { name: 'Sun Topaz', dark: '#b8821c', main: '#ffc93c', lite: '#ffe9a8' },
  emerald: { name: 'Emerald Heart', dark: '#1d7a4f', main: '#3fce85', lite: '#b6f0cf' },
  ruby: { name: 'Blood Ruby', dark: '#8c1f3f', main: '#e84a6a', lite: '#ffb6c4' },
  sapphire: { name: 'Star Sapphire', dark: '#2f6fc0', main: '#5fb4ff', lite: '#bfe3ff' },
};

// A tiny deterministic PRNG so screenshot scenes render identically every run.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
