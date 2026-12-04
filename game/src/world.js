// Procedural sector generation for Stellar Cartographer.
// One seed builds the whole sector: background stars, nebula clouds, planets,
// anomalies, fuel pods and drifting asteroids, all placed far enough apart
// that the player can always fly between them.
import { CONFIG, PLANET_KINDS, ANOMALY_KINDS } from './config.js';
import { mulberry32, randInt, randRange, randPick, shuffle } from './rng.js';

export function buildSector(seed) {
  const rng = mulberry32(seed);
  const W = CONFIG.world.width;
  const H = CONFIG.world.height;
  const margin = 420;

  // --- background starfield (three parallax layers, drawn behind everything)
  const stars = [];
  for (let layer = 0; layer < 3; layer++) {
    const count = layer === 0 ? 340 : layer === 1 ? 220 : 120;
    for (let i = 0; i < count; i++) {
      stars.push({
        x: rng() * W,
        y: rng() * H,
        layer,
        size: randRange(rng, 0.8, layer === 2 ? 3.0 : 2.0),
        twinkle: randRange(rng, 0, Math.PI * 2),
        warm: rng() < 0.25,
      });
    }
  }

  // --- soft nebula clouds, placed by hand-ish randomness, drawn very faint
  const nebulas = [];
  const nebulaPalette = ['#274b8f', '#6b2d7a', '#1f6b5a', '#8f4a2d'];
  for (let i = 0; i < 9; i++) {
    nebulas.push({
      x: randRange(rng, margin, W - margin),
      y: randRange(rng, margin, H - margin),
      radius: randRange(rng, 320, 640),
      color: nebulaPalette[i % nebulaPalette.length],
      alpha: randRange(rng, 0.05, 0.1),
    });
  }

  // --- placement helper: keep bodies apart and away from the home station
  const placed = [{ x: CONFIG.station.x, y: CONFIG.station.y, r: 320 }];
  function freeSpot(minGap) {
    for (let tries = 0; tries < 400; tries++) {
      const x = randRange(rng, margin, W - margin);
      const y = randRange(rng, margin, H - margin);
      let ok = true;
      for (const p of placed) {
        const dx = x - p.x;
        const dy = y - p.y;
        if (dx * dx + dy * dy < (minGap + p.r) * (minGap + p.r)) { ok = false; break; }
      }
      if (ok) return { x, y };
    }
    return { x: randRange(rng, margin, W - margin), y: randRange(rng, margin, H - margin) };
  }

  // --- planets: one of each kind, shuffled so the map differs per seed
  const kinds = shuffle(rng, PLANET_KINDS);
  const planets = kinds.slice(0, CONFIG.survey.planets).map((kind, i) => {
    const spot = freeSpot(430);
    const radius = randInt(rng, 42, 78);
    placed.push({ x: spot.x, y: spot.y, r: radius + 260 });
    return {
      id: `planet-${i}`,
      name: kind.name,
      kind: kind.kind,
      base: kind.base, light: kind.light, dark: kind.dark,
      x: spot.x, y: spot.y, radius,
      ring: rng() < 0.35,
      moons: randInt(rng, 0, 2),
      moonAngle: randRange(rng, 0, Math.PI * 2),
      spin: randRange(rng, 0.05, 0.25) * (rng() < 0.5 ? -1 : 1),
      surveyed: false,
      scanProgress: 0,
    };
  });

  // --- anomalies: strange things worth a detour
  const anomalyKinds = shuffle(rng, ANOMALY_KINDS);
  const anomalies = anomalyKinds.slice(0, CONFIG.survey.anomalies).map((kind, i) => {
    const spot = freeSpot(380);
    placed.push({ x: spot.x, y: spot.y, r: 220 });
    return {
      id: `anomaly-${i}`,
      kind: kind.kind,
      label: kind.label,
      text: kind.text,
      x: spot.x, y: spot.y,
      radius: randInt(rng, 26, 40),
      phase: randRange(rng, 0, Math.PI * 2),
      surveyed: false,
      scanProgress: 0,
    };
  });

  // --- fuel pods: floating canisters that top the tank up
  const fuelPods = [];
  for (let i = 0; i < CONFIG.survey.fuelPods; i++) {
    const spot = freeSpot(260);
    placed.push({ x: spot.x, y: spot.y, r: 120 });
    fuelPods.push({ id: `pod-${i}`, x: spot.x, y: spot.y, radius: 14, taken: false, bob: randRange(rng, 0, Math.PI * 2) });
  }

  // --- asteroids: drifting rocks that dent the hull on impact
  const asteroids = [];
  for (let i = 0; i < CONFIG.survey.asteroids; i++) {
    const spot = freeSpot(200);
    placed.push({ x: spot.x, y: spot.y, r: 90 });
    const verts = [];
    const n = randInt(rng, 7, 10);
    for (let v = 0; v < n; v++) {
      verts.push(randRange(rng, 0.7, 1.15));
    }
    asteroids.push({
      id: `rock-${i}`,
      x: spot.x, y: spot.y,
      radius: randInt(rng, 18, 42),
      verts,
      rot: randRange(rng, 0, Math.PI * 2),
      rotSpeed: randRange(rng, -0.4, 0.4),
      vx: randRange(rng, -14, 14),
      vy: randRange(rng, -14, 14),
      shade: randPick(rng, ['#8a7f74', '#7a6f66', '#96887c']),
    });
  }

  return { seed, stars, nebulas, planets, anomalies, fuelPods, asteroids };
}

// How much of the sector is mapped: planets and anomalies surveyed.
export function surveyProgress(sector) {
  const total = sector.planets.length + sector.anomalies.length;
  const done = sector.planets.filter((p) => p.surveyed).length
    + sector.anomalies.filter((a) => a.surveyed).length;
  return { done, total, fraction: total === 0 ? 1 : done / total };
}

// Nearest unscanned body within scan range of a point, or null.
export function nearestScannable(sector, x, y) {
  const range = CONFIG.scan.range;
  let best = null;
  let bestDist = Infinity;
  const consider = (body, type) => {
    if (body.surveyed) return;
    const dx = body.x - x;
    const dy = body.y - y;
    const d = Math.sqrt(dx * dx + dy * dy) - body.radius;
    if (d < range && d < bestDist) { bestDist = d; best = { body, type, distance: d }; }
  };
  for (const p of sector.planets) consider(p, 'planet');
  for (const a of sector.anomalies) consider(a, 'anomaly');
  return best;
}

// Nearest unsurveyed planet or anomaly to a point, however far away —
// the autopilot's destination picker (unlike nearestScannable, which only
// sees bodies already in scan range).
export function nearestUnsurveyed(sector, x, y) {
  let best = null;
  let bestDist = Infinity;
  const consider = (body, type, label) => {
    if (body.surveyed) return;
    const dx = body.x - x;
    const dy = body.y - y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < bestDist) { bestDist = d; best = { body, type, label, distance: d }; }
  };
  for (const p of sector.planets) consider(p, 'planet', p.name);
  for (const a of sector.anomalies) consider(a, 'anomaly', a.label);
  return best;
}

// Nearest body of any kind (surveyed or not) to a point, for the compass arrow.
export function nearestBody(sector, x, y) {
  let best = null;
  let bestDist = Infinity;
  const consider = (body, type, label) => {
    const dx = body.x - x;
    const dy = body.y - y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < bestDist) { bestDist = d; best = { body, type, label, distance: d }; }
  };
  for (const p of sector.planets) consider(p, 'planet', p.name);
  for (const a of sector.anomalies) consider(a, 'anomaly', a.label);
  consider({ x: CONFIG.station.x, y: CONFIG.station.y }, 'station', 'Home Station');
  return best;
}
