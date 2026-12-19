// Velvet Vault — keyboard and mouse input, distilled into a tiny intent object
// the game loop reads once per frame. No game logic lives here, only the keys.

const keys = new Set();
const pressed = new Set(); // edges, cleared each frame
const mouse = { x: 0, y: 0, down: false, click: false, moved: false };

export function attachInput(canvas) {
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (e.repeat) { keys.add(k); return; }
    if (!keys.has(k)) pressed.add(k);
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.key.toLowerCase());
  });
  window.addEventListener('blur', () => { keys.clear(); pressed.clear(); });

  const rect = () => canvas.getBoundingClientRect();
  canvas.addEventListener('mousemove', (e) => {
    const r = rect();
    mouse.x = e.clientX - r.left;
    mouse.y = e.clientY - r.top;
    mouse.moved = true;
  });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    const r = rect();
    mouse.x = e.clientX - r.left;
    mouse.y = e.clientY - r.top;
    mouse.down = true;
    mouse.click = true;
    mouse.moved = true;
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });
}

// A frame's worth of input, read and then cleared by the loop.
export function pollInput() {
  const out = {
    moveX: 0, moveY: 0,
    sprint: false, crouch: false,
    throwCoin: false,
    interact: false, // key edge
    pause: false,
    mute: false,
    erase: false,
    plantPrint: false,
    mouse: { x: mouse.x, y: mouse.y, down: mouse.down, click: mouse.click, moved: mouse.moved },
  };
  if (keys.has('w') || keys.has('arrowup')) out.moveY -= 1;
  if (keys.has('s') || keys.has('arrowdown')) out.moveY += 1;
  if (keys.has('a') || keys.has('arrowleft')) out.moveX -= 1;
  if (keys.has('d') || keys.has('arrowright')) out.moveX += 1;
  out.sprint = keys.has('shift');
  out.crouch = keys.has('c') || keys.has('control');
  if (pressed.has(' ')) out.throwCoin = true;
  if (pressed.has('e')) out.interact = true;
  if (pressed.has('p') || pressed.has('escape')) out.pause = true;
  if (pressed.has('m')) out.mute = true;
  out.erase = keys.has('f');
  if (pressed.has('v')) out.plantPrint = true;
  pressed.clear();
  mouse.click = false;
  mouse.moved = false;
  return out;
}

export function isAnyKeyDown() {
  return keys.size > 0;
}
