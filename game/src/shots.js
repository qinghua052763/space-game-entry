// The screenshot scenes behind ?shot=start|play|end. Each one plays the
// real rules forward from a fresh world, steered by a simple autopilot
// (fly to the nearest unvisited world, detour for fuel when the tanks run
// low, then head home once the chart is complete), so the frame is what a
// real survey flight looks like and the same seed always gives the same
// frame.
import { STEP } from './config.js';
import { EVENT_WIN } from './world.js';
import { SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 19;
const END_LIMIT_SECONDS = 900;

function distance(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

function nearestUnvisited(state) {
  let best = null;
  let bestDistance = Infinity;
  for (const planet of state.planets) {
    if (planet.visited) continue;
    const d = distance(state.ship.x, state.ship.y, planet.x, planet.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = planet;
    }
  }
  return best;
}

function nearestFuelShard(state) {
  let best = null;
  let bestDistance = Infinity;
  for (const shard of state.shards) {
    if (!shard.active || shard.kind !== 'fuel') continue;
    const d = distance(state.ship.x, state.ship.y, shard.x, shard.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = shard;
    }
  }
  return best;
}

/** Steer toward (tx, ty): thrust along the velocity error, boosted when far. */
function steer(state, tx, ty) {
  const ship = state.ship;
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist < 30) return { ax: 0, ay: 0, boost: false };
  const desiredSpeed = Math.min(320, 60 + dist * 0.35);
  const wantVx = (dx / dist) * desiredSpeed;
  const wantVy = (dy / dist) * desiredSpeed;
  let ax = (wantVx - ship.vx) / 140;
  let ay = (wantVy - ship.vy) / 140;
  const length = Math.sqrt(ax * ax + ay * ay);
  if (length > 1) {
    ax /= length;
    ay /= length;
  }
  return { ax, ay, boost: dist > 700 };
}

function autopilot(state) {
  const ship = state.ship;
  if (state.visited >= 6) return steer(state, state.home.x, state.home.y);
  if (ship.fuel < 30) {
    const shard = nearestFuelShard(state);
    if (shard) return steer(state, shard.x, shard.y);
    for (const planet of state.planets) {
      if (!planet.visited && planet.resource === 'fuel') return steer(state, planet.x, planet.y);
    }
  }
  const target = nearestUnvisited(state);
  if (target) return steer(state, target.x, target.y);
  return steer(state, state.home.x, state.home.y);
}

/**
 * Set `world` to the named scene (start, play or end; any other name is
 * start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, { ax: 0, ay: 0, boost: false }, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  for (let index = 0; index < limit / STEP; index += 1) {
    const events = world.step(STEP, autopilot(world.state), false);
    if (events & EVENT_WIN) break;
  }
  if (world.state.won) return { screen: SCREEN_WIN, best: world.state.score };
  return { screen: SCREEN_PLAY, best: world.state.score };
}
