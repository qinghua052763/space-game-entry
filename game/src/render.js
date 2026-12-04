// Drawing only: the world's state and the current screen in, pixels out.
// The camera follows the ship across the 4000x4000 star map; the renderer
// scales the 1280x720 view to the window and centres it. Planets, shards
// and the ship are drawn in map space; the HUD, discovery log and minimap
// are drawn in view space on top.
import { FIELD, FONT, PALETTE, SHIP } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';

const LOG_LINES = 9;
const LOG_WIDTH = 320;
const MINIMAP_SIZE = 190;

function hashCell(cx, cy) {
  let h = (cx * 374761393 + cy * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('Score ');
  const crystalLabel = cachedLabel('Crystals ');
  const oreLabel = cachedLabel('Ore ');
  const visitedLabel = cachedLabel('Worlds ');
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.viewWidth, height / FIELD.viewHeight);
    view.x = (width - FIELD.viewWidth * view.scale) / 2;
    view.y = (height - FIELD.viewHeight * view.scale) / 2;
  }

  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  /** Convert a client point to star-map coordinates, or null off the canvas. */
  function toWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const px = (clientX - rect.left) * (canvas.width / rect.width);
    const py = (clientY - rect.top) * (canvas.height / rect.height);
    const vx = (px - view.x) / view.scale;
    const vy = (py - view.y) / view.scale;
    if (vx < 0 || vy < 0 || vx > FIELD.viewWidth || vy > FIELD.viewHeight) return null;
    const camera = currentCamera;
    return { x: vx + camera.x, y: vy + camera.y };
  }

  let currentCamera = { x: 0, y: 0 };

  function cameraFor(state) {
    const ship = state.ship;
    const halfW = FIELD.viewWidth / 2;
    const halfH = FIELD.viewHeight / 2;
    return {
      x: Math.min(FIELD.width - FIELD.viewWidth, Math.max(0, ship.x - halfW)),
      y: Math.min(FIELD.height - FIELD.viewHeight, Math.max(0, ship.y - halfH)),
    };
  }

  function drawStarfield(camera) {
    context.fillStyle = PALETTE.space;
    context.fillRect(camera.x, camera.y, FIELD.viewWidth, FIELD.viewHeight);
    context.strokeStyle = PALETTE.grid;
    context.lineWidth = 1;
    context.beginPath();
    const gridStartX = Math.floor(camera.x / 200) * 200;
    const gridStartY = Math.floor(camera.y / 200) * 200;
    for (let gx = gridStartX; gx < camera.x + FIELD.viewWidth + 200; gx += 200) {
      context.moveTo(gx, camera.y);
      context.lineTo(gx, camera.y + FIELD.viewHeight);
    }
    for (let gy = gridStartY; gy < camera.y + FIELD.viewHeight + 200; gy += 200) {
      context.moveTo(camera.x, gy);
      context.lineTo(camera.x + FIELD.viewWidth, gy);
    }
    context.stroke();
    // Deterministic stars: each 140px cell holds up to two stars.
    for (let cx = Math.floor(camera.x / 140); cx < (camera.x + FIELD.viewWidth) / 140 + 1; cx += 1) {
      for (let cy = Math.floor(camera.y / 140); cy < (camera.y + FIELD.viewHeight) / 140 + 1; cy += 1) {
        const roll = hashCell(cx, cy);
        if (roll < 0.35) continue;
        const sx = cx * 140 + hashCell(cx * 3 + 1, cy * 7 + 2) * 140;
        const sy = cy * 140 + hashCell(cx * 11 + 5, cy * 13 + 3) * 140;
        const size = 1 + hashCell(cx * 17 + 9, cy * 19 + 4) * 1.8;
        context.fillStyle = roll > 0.8 ? '#cfe6ff' : '#8fa3c0';
        context.fillRect(sx, sy, size, size);
      }
    }
  }

  function drawPlanet(planet) {
    const x = planet.x;
    const y = planet.y;
    if (planet.ring) {
      context.strokeStyle = planet.color;
      context.lineWidth = 4;
      context.beginPath();
      context.ellipse(x, y, planet.radius * 1.7, planet.radius * 0.55, -0.3, 0, Math.PI * 2);
      context.stroke();
    }
    context.fillStyle = planet.visited ? '#3f4a63' : planet.color;
    context.beginPath();
    context.arc(x, y, planet.radius, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255,255,255,0.22)';
    context.beginPath();
    context.arc(x - planet.radius * 0.3, y - planet.radius * 0.3, planet.radius * 0.35, 0, Math.PI * 2);
    context.fill();
    if (planet.visited) {
      context.strokeStyle = PALETTE.good;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(x, y, planet.radius + 10, 0, Math.PI * 2);
      context.stroke();
    }
    context.textBaseline = 'bottom';
    text(planet.name, x, y - planet.radius - 12, 20, planet.visited ? PALETTE.muted : PALETTE.text, 'center');
    text(planet.type, x, y + planet.radius + 26, 15, PALETTE.muted, 'center');
  }

  function drawHomeStation(state) {
    const home = state.home;
    context.fillStyle = PALETTE.shipAccent;
    context.fillRect(home.x - 26, home.y - 8, 52, 16);
    context.fillRect(home.x - 8, home.y - 26, 16, 52);
    context.fillStyle = PALETTE.good;
    context.beginPath();
    context.arc(home.x, home.y, 6, 0, Math.PI * 2);
    context.fill();
    text('HOME STATION', home.x, home.y - 36, 18, PALETTE.shipAccent, 'center');
  }

  function drawShard(shard) {
    if (!shard.active) return;
    const color = shard.kind === 'crystal' ? PALETTE.crystal : shard.kind === 'ore' ? PALETTE.ore : PALETTE.fuelCell;
    context.fillStyle = color;
    context.beginPath();
    context.arc(shard.x, shard.y, shard.radius, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255,255,255,0.35)';
    context.beginPath();
    context.arc(shard.x - shard.radius * 0.3, shard.y - shard.radius * 0.3, shard.radius * 0.3, 0, Math.PI * 2);
    context.fill();
  }

  function drawShip(state) {
    const ship = state.ship;
    const speed = Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.angle);
    if (speed > 12) {
      context.fillStyle = PALETTE.engine;
      context.beginPath();
      context.moveTo(-SHIP.radius, -6);
      context.lineTo(-SHIP.radius - 10 - speed * 0.03, 0);
      context.lineTo(-SHIP.radius, 6);
      context.closePath();
      context.fill();
    }
    context.fillStyle = PALETTE.ship;
    context.beginPath();
    context.moveTo(SHIP.radius + 8, 0);
    context.lineTo(-SHIP.radius, -SHIP.radius * 0.8);
    context.lineTo(-SHIP.radius * 0.6, 0);
    context.lineTo(-SHIP.radius, SHIP.radius * 0.8);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.shipAccent;
    context.beginPath();
    context.arc(2, 0, 4, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawHud(state) {
    context.textBaseline = 'top';
    const ship = state.ship;
    const speed = Math.round(Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy));
    const fuelPct = Math.round(ship.fuel);
    const coords = `X ${Math.round(ship.x)} · Y ${Math.round(ship.y)}`;
    context.fillStyle = 'rgba(10,15,30,0.78)';
    context.fillRect(0, 0, FIELD.viewWidth, 56);
    text(`Speed ${speed}`, 18, 16, 22, PALETTE.text, 'left');
    text(coords, 200, 16, 22, PALETTE.muted, 'left');
    text(scoreLabel(state.score), 430, 16, 22, PALETTE.text, 'left');
    text(crystalLabel(state.crystals), 620, 16, 22, PALETTE.crystal, 'left');
    text(oreLabel(state.ore), 820, 16, 22, PALETTE.ore, 'left');
    text(visitedLabel(`${state.visited}/7`), 960, 16, 22, PALETTE.good, 'left');
    // Fuel bar.
    const barX = 1090;
    const barW = 170;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(barX, 14, barW, 16);
    context.fillStyle = fuelPct > 25 ? PALETTE.fuelCell : PALETTE.bad;
    context.fillRect(barX + 2, 16, (barW - 4) * (fuelPct / 100), 12);
    text(`Fuel ${fuelPct}%`, barX + barW / 2, 34, 16, PALETTE.text, 'center');
  }

  function drawLog(state) {
    const x = FIELD.viewWidth - LOG_WIDTH - 14;
    const y = 70;
    const entries = state.log.slice(-LOG_LINES);
    // Wrap each entry to the panel width so no line is clipped.
    const wrapped = [];
    for (const entry of entries) {
      const words = entry.split(' ');
      let line = '';
      for (const word of words) {
        const candidate = line === '' ? word : `${line} ${word}`;
        if (candidate.length > 40 && line !== '') {
          wrapped.push(line);
          line = word;
        } else line = candidate;
      }
      if (line !== '') wrapped.push(line);
    }
    const visible = wrapped.slice(-LOG_LINES);
    const height = 30 + visible.length * 20 + 14;
    context.fillStyle = 'rgba(10,15,30,0.78)';
    context.fillRect(x, y, LOG_WIDTH, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x, y, LOG_WIDTH, height);
    context.textBaseline = 'top';
    text('DISCOVERY LOG', x + 12, y + 8, 16, PALETTE.shipAccent, 'left');
    for (let index = 0; index < visible.length; index += 1) {
      text(visible[index], x + 12, y + 32 + index * 20, 13, PALETTE.muted, 'left');
    }
  }

  function drawMinimap(state) {
    const x = 14;
    const y = FIELD.viewHeight - MINIMAP_SIZE - 14;
    const scale = MINIMAP_SIZE / FIELD.width;
    context.fillStyle = 'rgba(10,15,30,0.78)';
    context.fillRect(x, y, MINIMAP_SIZE, MINIMAP_SIZE);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x, y, MINIMAP_SIZE, MINIMAP_SIZE);
    for (const planet of state.planets) {
      context.fillStyle = planet.visited ? PALETTE.good : planet.color;
      context.beginPath();
      context.arc(x + planet.x * scale, y + planet.y * scale, 4, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = PALETTE.shipAccent;
    context.fillRect(x + state.home.x * scale - 3, y + state.home.y * scale - 3, 6, 6);
    context.fillStyle = PALETTE.ship;
    context.beginPath();
    context.arc(x + state.ship.x * scale, y + state.ship.y * scale, 3, 0, Math.PI * 2);
    context.fill();
    context.textBaseline = 'bottom';
    text('SECTOR MAP', x + 6, y + MINIMAP_SIZE - 4, 12, PALETTE.muted, 'left');
  }

  function drawPanel(title, lines, prompt) {
    const panelWidth = 640;
    const panelHeight = 170 + lines.length * 30;
    const x = (FIELD.viewWidth - panelWidth) / 2;
    const y = (FIELD.viewHeight - panelHeight) / 2;
    context.fillStyle = 'rgba(17,26,46,0.92)';
    context.fillRect(x, y, panelWidth, panelHeight);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, panelWidth, panelHeight);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.viewWidth / 2, y + 72, 44, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.viewWidth / 2, y + 130 + index * 30, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.viewWidth / 2, y + panelHeight - 24, 22, PALETTE.engine, 'center');
  }

  /** Paint one frame: the star map in map space, then HUD overlays in view space. */
  function draw(state, screen, best) {
    const camera = cameraFor(state);
    currentCamera = camera;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.save();
    context.translate(-camera.x, -camera.y);
    drawStarfield(camera);
    drawHomeStation(state);
    for (const planet of state.planets) drawPlanet(planet);
    for (const shard of state.shards) drawShard(shard);
    drawShip(state);
    context.restore();

    context.textBaseline = 'top';
    if (screen === SCREEN_TITLE) {
      drawPanel('STARBOUND PIONEER', [
        'Chart seven worlds of the Aurelia sector.',
        'Steer with WASD or arrows; click for a waypoint; Shift boosts.',
        `Best survey score: ${best}`,
      ], 'Press Space or click to launch');
      return;
    }
    drawHud(state);
    drawLog(state);
    drawMinimap(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The sector holds its breath.'], 'Press P to resume');
    } else if (screen === SCREEN_WIN) {
      drawPanel('Survey Complete', [
        `Final score ${state.score} · Crystals ${state.crystals} · Ore ${state.ore}`,
        `${state.visited} worlds charted. The Aurelia sector is mapped.`,
        `Best survey score: ${best}`,
      ], 'Press Space or click to fly again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toWorld };
}
