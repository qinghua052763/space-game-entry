// Keyboard and pointer input. Held keys give a thrust vector; one-shot
// presses (start or restart, pause) are queued as bit flags and taken once
// by the loop, so a press between two frames is never lost and never
// counted twice. Clicking the canvas sets a waypoint the ship steers to.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const BOOST = new Set(['ShiftLeft', 'ShiftRight']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

/**
 * `toWorld(clientX, clientY)` converts a click to star-map coordinates (or
 * null off the map); `getShip()` returns the ship's current position so a
 * click waypoint can steer it.
 */
export function createInput(target, toWorld, getShip) {
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  let boost = false;
  let actions = 0;
  let waypoint = null;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (BOOST.has(event.code)) boost = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (BOOST.has(event.code)) boost = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    up = false;
    down = false;
    boost = false;
    waypoint = null;
  });
  target.addEventListener('pointerdown', (event) => {
    actions |= ACTION_CONFIRM;
    if (toWorld) {
      const point = toWorld(event.clientX, event.clientY);
      if (point) waypoint = point;
    }
  });

  return {
    /** The thrust vector for this frame: {ax, ay} in [-1, 1], plus boost. */
    thrust() {
      let ax = (right ? 1 : 0) - (left ? 1 : 0);
      let ay = (down ? 1 : 0) - (up ? 1 : 0);
      if (waypoint && getShip) {
        const ship = getShip();
        const dx = waypoint.x - ship.x;
        const dy = waypoint.y - ship.y;
        const length = Math.sqrt(dx * dx + dy * dy);
        if (length < 24) waypoint = null;
        else {
          ax = dx / length;
          ay = dy / length;
        }
      }
      return { ax, ay, boost };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    clearWaypoint() {
      waypoint = null;
    },
  };
}
