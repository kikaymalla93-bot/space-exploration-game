// Stellar Cartographer — tuning constants for the whole game.
// One place for every number a designer would want to tweak: world size,
// ship handling, fuel economy, scan rules and the win/lose thresholds.
export const CONFIG = {
  view: { width: 1280, height: 720 },
  world: { width: 6400, height: 4200, seed: 20261204 },

  ship: {
    radius: 16,
    thrust: 340,        // px/s^2 while a thrust key is held
    turnRate: 3.4,      // rad/s when steering with A/D or arrows
    maxSpeed: 320,      // px/s
    drag: 0.55,         // per-second velocity damping
    startX: 3200,
    startY: 2100,
  },

  fuel: {
    max: 100,
    start: 100,
    burnPerSecond: 2.6,   // while thrusting
    idlePerSecond: 0.12,  // life support
    scanPerSecond: 0.8,   // while a scan is running
    podValue: 22,         // fuel gained from a floating fuel pod
  },

  hull: { max: 100, start: 100, asteroidHit: 14, graze: 4 },

  scan: {
    range: 150,          // must be this close to a body to scan it
    planetSeconds: 2.2,
    anomalySeconds: 3.0,
    stationSeconds: 0.6,
  },

  survey: {
    planets: 6,
    anomalies: 4,
    fuelPods: 7,
    asteroids: 26,
    planetData: 120,     // survey points per planet
    anomalyData: 180,    // survey points per anomaly
    creditPerData: 2,    // credits earned per survey point at the station
  },

  station: {
    x: 3200, y: 2100, radius: 46,
    refuelRate: 34,      // fuel per second while docked
    repairRate: 18,      // hull per second while docked
  },

  // The camera never shows outside the world; the minimap shows the whole sector.
  minimap: { x: 1052, y: 16, width: 212, height: 138 },

  // Discovery log keeps the newest lines; older ones scroll away.
  log: { maxLines: 7 },

  // Bonus credits when the sector survey is complete.
  winBonus: 250,
};

// Planet palettes: each surveyed world gets a name, a colour set and a blurb
// written for the discovery log. All names are invented for this game.
export const PLANET_KINDS = [
  { kind: 'desert',  base: '#c98a4b', light: '#e8b878', dark: '#7d4f22', name: 'Dune of Kestrel' },
  { kind: 'ocean',   base: '#3f7fd0', light: '#7db4ea', dark: '#1d4a86', name: 'Pelagia Blue' },
  { kind: 'ice',     base: '#bcd8e8', light: '#eef7fc', dark: '#6f9ab5', name: 'Frostfall Reach' },
  { kind: 'jungle',  base: '#4da34d', light: '#8fd07a', dark: '#245c26', name: 'Verdant Hollow' },
  { kind: 'volcanic',base: '#b8452c', light: '#e87a4a', dark: '#5e1d10', name: 'Ember Maw' },
  { kind: 'gas',     base: '#c9a86a', light: '#ecd9a8', dark: '#8a6a34', name: 'Amber Giant' },
];

export const ANOMALY_KINDS = [
  { kind: 'signal',   label: 'Strange Signal',   text: 'A repeating pulse in an old cipher — someone counted stars here.' },
  { kind: 'wreck',    label: 'Derelict Hull',    text: 'A silent freighter, holds sealed, logbook still warm.' },
  { kind: 'nebula',   label: 'Nebula Bloom',     text: 'Ionised gas folding into colours no chart has named.' },
  { kind: 'artifact', label: 'Ancient Artifact', text: 'A perfect sphere that hums when the scanner passes over it.' },
];
