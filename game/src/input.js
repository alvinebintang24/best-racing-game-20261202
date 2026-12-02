// Keyboard + mouse snapshot. One file, one job: read the keys, nothing else.
// The game polls `keys` every frame; holding a key is the same-frame input
// the controls need. Touch is not part of this game: keyboard and mouse only.

const DOWN = new Set();
const PRESSED = new Set();

const CODE_ALIASES = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'boost',
  KeyR: 'restart',
  KeyP: 'pause',
  KeyM: 'mute',
  Enter: 'confirm',
};

let mouseClick = false;
let mouseX = 0;
let mouseY = 0;

function onKeyDown(event) {
  const action = CODE_ALIASES[event.code];
  if (!action) return;
  // Space and arrows would scroll the page; the game owns them.
  event.preventDefault();
  if (!event.repeat) PRESSED.add(action);
  DOWN.add(action);
}

function onKeyUp(event) {
  const action = CODE_ALIASES[event.code];
  if (!action) return;
  DOWN.delete(action);
}

function onMouseDown(event) {
  mouseClick = true;
  mouseX = event.clientX;
  mouseY = event.clientY;
}

export function initInput(canvas) {
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  if (canvas) canvas.addEventListener('mousedown', onMouseDown);
}

// True while the action's key is held down.
export function held(action) {
  return DOWN.has(action);
}

// True only on the frame the key went down (cleared by endFrame).
export function pressed(action) {
  return PRESSED.has(action);
}

// True only on the frame the mouse was clicked; also gives the position.
export function clicked() {
  return mouseClick;
}

export function clickPos() {
  return { x: mouseX, y: mouseY };
}

// Call once at the end of every frame: edge triggers fire exactly once.
export function endFrame() {
  PRESSED.clear();
  mouseClick = false;
}

// For tests and seeded scenes: pretend a key is held or tapped.
export function testHold(action, on) {
  if (on) DOWN.add(action);
  else DOWN.delete(action);
}

export function testPress(action) {
  PRESSED.add(action);
}
