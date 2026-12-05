// input.js — keyboard and mouse. Thrust keys are held; action keys (scan,
// restart, pause, mute, help) fire once per press and are read off a queue
// the main loop drains each frame. A mouse click sets a waypoint.
const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

const ACTIONS = {
  KeyE: 'scan',
  Space: 'scan',
  KeyR: 'restart',
  KeyP: 'pause',
  Escape: 'pause',
  KeyM: 'mute',
  KeyH: 'help',
  Enter: 'confirm',
};

export function createInput(canvas) {
  const input = {
    keys: { up: false, down: false, left: false, right: false },
    scanHeld: false,
    actions: [], // one-shot actions, drained by the main loop
    onWaypoint: null, // called with {x, y} in screen pixels on click
    onFirstGesture: null, // called once, on the first key or click
    _gestured: false,
  };

  function gesture() {
    if (input._gestured) return;
    input._gestured = true;
    if (input.onFirstGesture) input.onFirstGesture();
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    gesture();
    const move = KEYMAP[event.code];
    if (move) {
      input.keys[move] = true;
      event.preventDefault();
      return;
    }
    if (event.code === 'KeyE' || event.code === 'Space') {
      input.scanHeld = true;
      event.preventDefault();
    }
    const action = ACTIONS[event.code];
    if (action) {
      input.actions.push(action);
      if (event.code === 'Space') event.preventDefault();
    }
  });

  window.addEventListener('keyup', (event) => {
    const move = KEYMAP[event.code];
    if (move) input.keys[move] = false;
    if (event.code === 'KeyE' || event.code === 'Space') input.scanHeld = false;
  });

  window.addEventListener('blur', () => {
    input.keys.up = false;
    input.keys.down = false;
    input.keys.left = false;
    input.keys.right = false;
    input.scanHeld = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    gesture();
    const rect = canvas.getBoundingClientRect();
    if (input.onWaypoint) {
      input.onWaypoint({
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      });
    }
  });

  return input;
}

// Drain the one-shot action queue; returns the actions pressed since the
// last drain, in order.
export function drainActions(input) {
  if (input.actions.length === 0) return [];
  const drained = input.actions.slice();
  input.actions.length = 0;
  return drained;
}
