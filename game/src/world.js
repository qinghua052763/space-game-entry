// The game's rules and state, with no drawing and no browser in it: the
// ship's physics, the star chart of planets, drifting resource shards,
// fuel, the discovery log and the win condition. step() advances one fixed
// step and returns what happened as bit flags, so the caller can react
// without the world knowing about screens or sound.
import { FIELD, PLANET_COUNT, PLANET_KINDS, PLANET_NAMES, SHARD, SHIP, WIN_VISITS } from './config.js';

export const EVENT_VISIT = 1;
export const EVENT_COLLECT = 2;
export const EVENT_WIN = 4;
export const EVENT_EMPTY = 8;

const HOME = { x: FIELD.width / 2, y: FIELD.height / 2 };

function distance(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

export function createWorld(random) {
  const ship = { x: HOME.x, y: HOME.y + 120, vx: 0, vy: 0, angle: -Math.PI / 2, fuel: SHIP.fuelMax };
  const planets = [];
  const shards = [];
  const state = {
    ship,
    home: { x: HOME.x, y: HOME.y },
    planets,
    shards,
    crystals: 0,
    ore: 0,
    score: 0,
    visited: 0,
    elapsed: 0,
    log: [],
    won: false,
    emptyWarned: false,
  };

  function buildChart() {
    planets.length = 0;
    for (let index = 0; index < PLANET_COUNT; index += 1) {
      let x = 0;
      let y = 0;
      let placed = false;
      for (let attempt = 0; attempt < 200 && !placed; attempt += 1) {
        x = 260 + random() * (FIELD.width - 520);
        y = 260 + random() * (FIELD.height - 520);
        placed = distance(x, y, HOME.x, HOME.y) > 700;
        for (let other = 0; other < planets.length && placed; other += 1) {
          if (distance(x, y, planets[other].x, planets[other].y) < 620) placed = false;
        }
      }
      const kind = PLANET_KINDS[index % PLANET_KINDS.length];
      planets.push({
        name: PLANET_NAMES[index % PLANET_NAMES.length],
        type: kind.type,
        color: kind.color,
        ring: kind.ring,
        resource: kind.resource,
        yield: kind.yield,
        x,
        y,
        radius: 34 + random() * 26,
        visited: false,
        scanned: false,
      });
    }
  }

  function buildShards() {
    shards.length = 0;
    const kinds = ['crystal', 'ore', 'fuel'];
    for (let index = 0; index < SHARD.count; index += 1) {
      shards.push({
        kind: kinds[index % kinds.length],
        x: 120 + random() * (FIELD.width - 240),
        y: 120 + random() * (FIELD.height - 240),
        radius: SHARD.minRadius + random() * (SHARD.maxRadius - SHARD.minRadius),
        driftAngle: random() * Math.PI * 2,
        driftSpeed: SHARD.drift * (0.5 + random()),
        active: true,
      });
    }
  }

  function reset() {
    ship.x = HOME.x;
    ship.y = HOME.y + 120;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = -Math.PI / 2;
    ship.fuel = SHIP.fuelMax;
    state.crystals = 0;
    state.ore = 0;
    state.score = 0;
    state.visited = 0;
    state.elapsed = 0;
    state.won = false;
    state.emptyWarned = false;
    state.log.length = 0;
    buildChart();
    buildShards();
    addLog('Mission start. Chart the seven worlds of the Aurelia sector.');
    addLog('Home station beacon locked at the sector centre.');
  }

  function addLog(message) {
    const minutes = Math.floor(state.elapsed / 60);
    const seconds = Math.floor(state.elapsed % 60);
    const stamp = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    state.log.push(`[${stamp}] ${message}`);
    if (state.log.length > 24) state.log.shift();
  }

  function awardResource(resource, amount) {
    if (resource === 'crystals') state.crystals += amount;
    else if (resource === 'ore') state.ore += amount;
    else ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + amount);
  }

  function visitPlanet(planet) {
    planet.visited = true;
    state.visited += 1;
    awardResource(planet.resource, planet.yield);
    state.score += 100 + planet.yield;
    addLog(`Reached ${planet.name} (${planet.type}). Recovered ${planet.yield} ${planet.resource}.`);
    if (state.visited >= WIN_VISITS) {
      addLog('Chart complete. Return to home station to file the survey.');
    }
  }

  function collectShard(shard) {
    shard.active = false;
    if (shard.kind === 'crystal') {
      state.crystals += SHARD.crystalValue;
      state.score += SHARD.crystalValue;
      addLog(`Collected a crystal shard (+${SHARD.crystalValue} crystals).`);
    } else if (shard.kind === 'ore') {
      state.ore += SHARD.oreValue;
      state.score += SHARD.oreValue;
      addLog(`Collected an ore shard (+${SHARD.oreValue} ore).`);
    } else {
      ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + SHARD.fuelAmount);
      state.score += SHARD.fuelValue;
      addLog(`Collected a fuel cell (+${SHARD.fuelAmount} fuel).`);
    }
  }

  /**
   * One fixed step. `input` carries the thrust vector ({ax, ay} in [-1, 1])
   * and `boost`. With `harmless` set (the title screen's backdrop) the ship
   * drifts and nothing is collected, visited or scored.
   */
  function step(dt, input, harmless) {
    let events = 0;
    state.elapsed += dt;

    const ax = input ? input.ax : 0;
    const ay = input ? input.ay : 0;
    const boost = input ? input.boost : false;
    const thrusting = (ax !== 0 || ay !== 0) && ship.fuel > 0;
    if (thrusting) {
      const power = SHIP.thrust * (boost ? SHIP.boostMultiplier : 1);
      ship.vx += ax * power * dt;
      ship.vy += ay * power * dt;
      ship.angle = Math.atan2(ay, ax);
      ship.fuel = Math.max(0, ship.fuel - (boost ? SHIP.boostFuelPerSecond : SHIP.fuelPerSecond) * dt);
      if (ship.fuel === 0 && !state.emptyWarned) {
        state.emptyWarned = true;
        addLog('Fuel tanks empty. Drift to a fuel shard or a fuel world.');
      }
    }
    ship.vx *= Math.max(0, 1 - SHIP.drag * dt);
    ship.vy *= Math.max(0, 1 - SHIP.drag * dt);
    const speed = Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x = Math.min(FIELD.width - 20, Math.max(20, ship.x + ship.vx * dt));
    ship.y = Math.min(FIELD.height - 20, Math.max(20, ship.y + ship.vy * dt));

    for (const shard of shards) {
      if (!shard.active) continue;
      shard.x += Math.cos(shard.driftAngle) * shard.driftSpeed * dt;
      shard.y += Math.sin(shard.driftAngle) * shard.driftSpeed * dt;
      if (shard.x < 60 || shard.x > FIELD.width - 60) shard.driftAngle = Math.PI - shard.driftAngle;
      if (shard.y < 60 || shard.y > FIELD.height - 60) shard.driftAngle = -shard.driftAngle;
      if (!harmless && distance(ship.x, ship.y, shard.x, shard.y) < SHIP.collectRadius + shard.radius) {
        collectShard(shard);
        events |= EVENT_COLLECT;
      }
    }

    for (const planet of planets) {
      if (planet.visited) continue;
      if (!harmless && distance(ship.x, ship.y, planet.x, planet.y) < planet.radius + SHIP.dockRadius) {
        visitPlanet(planet);
        events |= EVENT_VISIT;
      }
    }

    if (!harmless && !state.won && state.visited >= WIN_VISITS
      && distance(ship.x, ship.y, HOME.x, HOME.y) < SHIP.dockRadius + 40) {
      state.won = true;
      state.score += 500;
      addLog('Survey filed at home station. Sector chart complete.');
      events |= EVENT_WIN;
    }
    return events;
  }

  reset();
  return { state, reset, step, addLog };
}
