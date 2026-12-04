// Starbound Pioneer — tuning, palette and star-chart data.
// The playfield is a 4000x4000 logical star map; the renderer scales a
// 1280x720 view window into it, so no rule below depends on screen size.

export const FIELD = { width: 4000, height: 4000, viewWidth: 1280, viewHeight: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

export const SHIP = {
  radius: 14,
  thrust: 260,
  boostMultiplier: 1.7,
  drag: 0.55,
  maxSpeed: 420,
  fuelMax: 100,
  fuelPerSecond: 1.6,
  boostFuelPerSecond: 3.2,
  dockRadius: 90,
  collectRadius: 30,
};

/** Asteroid shards drift slowly and carry one of three cargo types. */
export const SHARD = {
  count: 42,
  minRadius: 8,
  maxRadius: 20,
  drift: 18,
  crystalValue: 25,
  oreValue: 15,
  fuelValue: 30,
  fuelAmount: 22,
};

export const PLANET_COUNT = 7;
export const WIN_VISITS = 6;

export const PLANET_NAMES = [
  'Verdant Prime',
  'Cinderfall',
  'Glacier Reach',
  'Amber Deep',
  'Nimbus Crown',
  'Ironhollow',
  'Lumen Shores',
];

export const PLANET_KINDS = [
  { type: 'garden world', color: '#4ade80', ring: false, resource: 'crystals', yield: 40 },
  { type: 'volcanic forge', color: '#f97316', ring: true, resource: 'ore', yield: 35 },
  { type: 'ice giant', color: '#7dd3fc', ring: true, resource: 'fuel', yield: 30 },
  { type: 'desert relic', color: '#fbbf24', ring: false, resource: 'crystals', yield: 45 },
  { type: 'gas giant', color: '#c084fc', ring: true, resource: 'fuel', yield: 38 },
  { type: 'iron asteroid core', color: '#94a3b8', ring: false, resource: 'ore', yield: 42 },
  { type: 'tide-locked moon', color: '#2dd4bf', ring: true, resource: 'crystals', yield: 50 },
];

export const PALETTE = {
  backdrop: '#05070f',
  space: '#0a0f1e',
  grid: '#1c2740',
  ship: '#e2e8f0',
  shipAccent: '#38bdf8',
  engine: '#fbbf24',
  crystal: '#22d3ee',
  ore: '#f59e0b',
  fuelCell: '#4ade80',
  panel: '#111a2e',
  panelEdge: '#2b3a5c',
  text: '#e8eef7',
  muted: '#8fa3c0',
  good: '#4ade80',
  warn: '#fbbf24',
  bad: '#f87171',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best exploration score is kept between visits (this browser only). */
export const BEST_KEY = 'starbound-pioneer.best';
