// Stellar Cartographer — entry point.
// Owns the game loop, the screen phases (title → play → won/lost), the camera,
// the discovery log and the wiring between ship, world, sound and rendering.
// Everything the player sees is drawn from this state, every frame.
import { CONFIG } from './config.js';
import { buildSector, surveyProgress, nearestScannable } from './world.js';
import { Ship } from './ship.js';
import { Input } from './input.js';
import { Sound } from './sound.js';
import { draw } from './render.js';
import { runShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const W = CONFIG.view.width;
const H = CONFIG.view.height;

canvas.width = W;
canvas.height = H;

const input = new Input(canvas);
const sound = new Sound();

let sector;
let ship;
let phase = 'title';       // 'title' | 'play' | 'won' | 'lost'
let loseReason = null;     // 'hull' | 'fuel'
let log = [];
let camX = 0;
let camY = 0;
let time = 0;
let lastTick = 0;
let scanTickAcc = 0;
let startTime = performance.now();

function pushLog(text, hot = false) {
  log.push({ text, hot });
  if (log.length > 40) log = log.slice(-40);
  if (statusEl) statusEl.textContent = text;
}

function newGame(seed) {
  sector = buildSector(seed);
  ship = new Ship();
  phase = 'title';
  loseReason = null;
  log = [];
  time = 0;
  camX = clampCam(ship.x - W / 2);
  camY = clampCamY(ship.y - H / 2);
  pushLog('SS Cartographer launched from Home Station. Chart the sector!');
  pushLog('Fly to a glowing planet or anomaly, hold E to scan it.');
  pushLog('Dock at Home Station to refuel, repair and sell survey data.');
}

function clampCam(x) {
  return Math.max(0, Math.min(CONFIG.world.width - W, x));
}
function clampCamY(y) {
  return Math.max(0, Math.min(CONFIG.world.height - H, y));
}

function handleEvents(events) {
  for (const e of events) {
    if (e.type === 'scan-done') {
      const label = e.kind === 'planet' ? e.body.name : e.body.label;
      pushLog(`✓ Surveyed ${label} — +${e.data} data`, true);
      if (e.kind === 'anomaly') pushLog(`  “${e.body.text}”`);
      sound.scanDone();
      const prog = surveyProgress(sector);
      if (prog.done === prog.total) {
        phase = 'won';
        ship.credits += CONFIG.winBonus;
        pushLog(`SECTOR CHARTED! Bonus +${CONFIG.winBonus} credits.`, true);
        sound.win();
      }
    } else if (e.type === 'pod') {
      pushLog(`Fuel pod collected — +${e.fuel} fuel`, true);
      sound.pod();
    } else if (e.type === 'hit') {
      pushLog(e.hard ? '⚠ Hull hit by an asteroid! −14 hull' : 'Asteroid graze — −4 hull');
      sound.hit();
      if (ship.hull <= 0) {
        phase = 'lost';
        loseReason = 'hull';
        sound.lose();
      }
    } else if (e.type === 'docked') {
      pushLog('Docked at Home Station — refuelling and repairs.');
      sound.dock();
    } else if (e.type === 'undocked') {
      pushLog('Undocked. The sector is waiting.');
    } else if (e.type === 'sold') {
      pushLog(`Sold ${e.data} survey data — +${e.credits} credits`, true);
      sound.sold();
    } else if (e.type === 'stranded') {
      phase = 'lost';
      loseReason = 'fuel';
      pushLog('Fuel exhausted — the Cartographer drifts silent.', true);
      sound.lose();
    }
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastTick) / 1000 || 0.016);
  lastTick = now;
  time += dt;

  // Title screen: any key or click launches.
  if (phase === 'title') {
    if (input.anyKey) {
      phase = 'play';
      sound.ensure();
      pushLog('Engines online. Good hunting, Cartographer.');
    }
  } else if (phase === 'play') {
    sound.ensure();
    ship.camX = camX;
    ship.camY = camY;
    const events = ship.update(dt, input, sector, time);
    handleEvents(events);
    if (ship.scanning) {
      scanTickAcc += dt;
      if (scanTickAcc > 0.45) { scanTickAcc = 0; sound.scanTick(); }
    } else {
      scanTickAcc = 0;
    }
  } else if (phase === 'won' || phase === 'lost') {
    if (input.restart) {
      newGame(CONFIG.world.seed);
    }
  }

  // Camera follows the ship smoothly, clamped inside the world.
  const tx = clampCam(ship.x - W / 2);
  const ty = clampCamY(ship.y - H / 2);
  camX += (tx - camX) * Math.min(1, dt * 5);
  camY += (ty - camY) * Math.min(1, dt * 5);

  const view = {
    ship,
    sector,
    camX,
    camY,
    time,
    phase,
    log,
    loseReason,
    blink: Math.floor(time * 1.4) % 2 === 0,
    scannable: phase === 'play' ? nearestScannable(sector, ship.x, ship.y) : null,
  };
  draw(ctx, view);
  input.endFrame();
}

// ---- screenshot mode: ?shot=start|play|end&seed=N ----
// The autopilot flies the real rules from a fixed seed for a fixed number of
// steps, so each shot is a deterministic render of the actual game.
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || CONFIG.world.seed) || CONFIG.world.seed;

if (shot) {
  newGame(seed);
  const result = runShot(shot, { sector, ship });
  phase = result.phase;
  loseReason = result.loseReason;
  if (phase === 'won') ship.credits += CONFIG.winBonus;
  // Rebuild the log from the autopilot so the shot shows real discoveries.
  log = result.log;
  time = result.time;
  camX = clampCam(ship.x - W / 2);
  camY = clampCamY(ship.y - H / 2);
  const view = {
    ship,
    sector,
    camX,
    camY,
    time,
    phase,
    log,
    loseReason,
    blink: true,
    scannable: null,
  };
  draw(ctx, view);
  document.title = `Stellar Cartographer — shot ${shot}`;
} else {
  newGame(CONFIG.world.seed);
  lastTick = performance.now();
  requestAnimationFrame(frame);
}

// Keep the page honest about how long the session has run (used by shots).
export function sessionSeconds() {
  return (performance.now() - startTime) / 1000;
}
