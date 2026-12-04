// Deterministic autopilot for screenshots (?shot=start|play|end).
// It plays the real game rules — the same Ship.update the player uses —
// steering toward the nearest unscanned body, scanning it, and refuelling at
// the station when the tank runs low. Fixed seed + fixed step count means
// every screenshot is a reproducible render of the actual game.
import { CONFIG } from './config.js';
import { nearestScannable, surveyProgress, nearestUnsurveyed } from './world.js';

const DT = 1 / 60;

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Build the fake input object the autopilot feeds Ship.update each step.
function pilotInput(ship, sector, camX, camY) {
  const input = {
    turnLeft: false,
    turnRight: false,
    thrust: false,
    reverse: false,
    scan: false,
    mouse: { down: false, inside: false, x: 0, y: 0 },
  };

  // Where to go: refuel first when the tank is low, else the nearest target.
  let tx;
  let ty;
  let mode = 'target';
  const lowFuel = ship.fuel < 32;
  const target = nearestScannable(sector, ship.x, ship.y);
  if (lowFuel && !ship.docked) {
    tx = CONFIG.station.x;
    ty = CONFIG.station.y;
    mode = 'station';
  } else if (target) {
    tx = target.body.x;
    ty = target.body.y;
  } else {
    // No body in scan range: head for the nearest unsurveyed one, however far.
    const next = nearestUnsurveyed(sector, ship.x, ship.y);
    if (next) {
      tx = next.body.x;
      ty = next.body.y;
    } else {
      tx = CONFIG.station.x;
      ty = CONFIG.station.y;
      mode = 'station';
    }
  }

  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  const speed = Math.hypot(ship.vx, ship.vy);

  // In scan range and holding still enough: scan instead of flying.
  if (target && dist - target.body.radius < CONFIG.scan.range * 0.6) {
    input.scan = true;
    // Kill drift while scanning: brake against velocity.
    if (speed > 25) {
      const velAngle = Math.atan2(ship.vy, ship.vx);
      const diff = angleDiff(velAngle, ship.angle);
      input.turnLeft = diff < 0;
      input.turnRight = diff > 0;
      if (Math.abs(diff) < 0.5) input.reverse = true;
    }
    return input;
  }

  // Steer the nose toward the target.
  const want = Math.atan2(dy, dx);
  const diff = angleDiff(want, ship.angle);
  input.turnLeft = diff < -0.08;
  input.turnRight = diff > 0.08;

  // Thrust when roughly on course; brake when close and fast. The arrival
  // radius hugs the body's surface so the ship always ends inside scan range.
  const arriveRadius = mode === 'station' ? 90 : (target ? target.body.radius + 70 : 170);
  if (dist > arriveRadius && Math.abs(diff) < 0.5) input.thrust = true;
  if (dist < arriveRadius && speed > 70) {
    const velAngle = Math.atan2(ship.vy, ship.vx);
    const vdiff = angleDiff(velAngle, ship.angle);
    input.turnLeft = vdiff < -0.08;
    input.turnRight = vdiff > 0.08;
    if (Math.abs(vdiff) < 0.5) input.reverse = true;
  }
  return input;
}

// Turn ship events into discovery-log lines, like the live game does.
function logEvents(events, log, sector, ship) {
  for (const e of events) {
    if (e.type === 'scan-done') {
      const label = e.kind === 'planet' ? e.body.name : e.body.label;
      log.push({ text: `✓ Surveyed ${label} — +${e.data} data`, hot: true });
      if (e.kind === 'anomaly') log.push({ text: `  “${e.body.text}”`, hot: false });
    } else if (e.type === 'pod') {
      log.push({ text: `Fuel pod collected — +${e.fuel} fuel`, hot: true });
    } else if (e.type === 'hit') {
      log.push({ text: '⚠ Hull hit by an asteroid!', hot: false });
    } else if (e.type === 'docked') {
      log.push({ text: 'Docked at Home Station — refuelling and repairs.', hot: false });
    } else if (e.type === 'sold') {
      log.push({ text: `Sold ${e.data} survey data — +${e.credits} credits`, hot: true });
    }
  }
  if (log.length > 40) log = log.slice(-40);
}

function simulate(ship, sector, steps, stopWhen, log) {
  let time = 0;
  let won = false;
  let loseReason = null;
  for (let i = 0; i < steps; i++) {
    const input = pilotInput(ship, sector, 0, 0);
    ship.camX = 0;
    ship.camY = 0;
    const events = ship.update(DT, input, sector, time);
    logEvents(events, log, sector, ship);
    time += DT;
    const prog = surveyProgress(sector);
    if (prog.done === prog.total) { won = true; break; }
    if (ship.hull <= 0) { loseReason = 'hull'; break; }
    if (ship.stranded) { loseReason = 'fuel'; break; }
    if (stopWhen && stopWhen(prog, i)) break;
  }
  return { time, won, loseReason };
}

export function runShot(shot, { sector, ship }) {
  const log = [
    { text: 'SS Cartographer launched from Home Station. Chart the sector!', hot: false },
    { text: 'Fly to a glowing planet or anomaly, hold E to scan it.', hot: false },
    { text: 'Dock at Home Station to refuel, repair and sell survey data.', hot: false },
  ];

  if (shot === 'start') {
    // Title screen over the home station: a few seconds of ambient time so
    // the stars twinkle and the planets turn.
    return { phase: 'title', log, time: 6.5, loseReason: null };
  }

  if (shot === 'play') {
    // Fly out and survey two bodies, then freeze mid-mission. If the first
    // leg takes long (a far planet), the step cap still leaves a lively frame.
    const doneAtStart = surveyProgress(sector).done;
    const result = simulate(ship, sector, 60 * 120, (prog) => prog.done >= doneAtStart + 2, log);
    return { phase: 'play', log, time: result.time, loseReason: result.loseReason };
  }

  // 'end': play until the sector is fully charted (or the step cap).
  const result = simulate(ship, sector, 60 * 420, null, log);
  if (result.won) {
    log.push({ text: `SECTOR CHARTED! Bonus +${CONFIG.winBonus} credits.`, hot: true });
    return { phase: 'won', log, time: result.time, loseReason: null };
  }
  return { phase: result.loseReason ? 'lost' : 'play', log, time: result.time, loseReason: result.loseReason };
}
