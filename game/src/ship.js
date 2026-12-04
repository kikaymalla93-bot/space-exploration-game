// The survey ship: movement, fuel, hull, scanning and docking.
// The ship drifts (velocity persists, damped), so flying is about gentle
// thrust and planning a route — fuel is the real budget of every trip.
import { CONFIG } from './config.js';
import { nearestScannable } from './world.js';

export class Ship {
  constructor() {
    this.reset();
  }

  reset() {
    this.x = CONFIG.ship.startX;
    this.y = CONFIG.ship.startY;
    this.vx = 0;
    this.vy = 0;
    this.angle = -Math.PI / 2; // nose up
    this.fuel = CONFIG.fuel.start;
    this.hull = CONFIG.hull.start;
    this.data = 0;
    this.credits = 0;
    this.scanning = null;      // { body, type, progress, needed }
    this.docked = false;
    this.thrusting = false;
    this.engineTime = 0;
    this.invulnerable = 0;     // seconds of grace after a hit
    this.stranded = false;
  }

  // One physics step. Returns a list of events for the log/sound layer:
  // { type: 'scan-done' | 'pod' | 'hit' | 'docked' | 'undocked' | 'sold', ... }
  update(dt, input, sector, time) {
    const events = [];
    if (this.stranded) return events;
    const cfg = CONFIG;

    // --- steering
    if (input.turnLeft) this.angle -= cfg.ship.turnRate * dt;
    if (input.turnRight) this.angle += cfg.ship.turnRate * dt;

    // --- mouse steering: hold the button and the nose follows the cursor
    if (input.mouse.down && input.mouse.inside) {
      const wx = input.mouse.x + this.camX;
      const wy = input.mouse.y + this.camY;
      const target = Math.atan2(wy - this.y, wx - this.x);
      let diff = target - this.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.angle += Math.max(-cfg.ship.turnRate * dt, Math.min(cfg.ship.turnRate * dt, diff));
    }

    // --- thrust
    this.thrusting = false;
    const wantThrust = input.thrust || input.mouse.down;
    if (wantThrust && this.fuel > 0) {
      const ax = Math.cos(this.angle) * cfg.ship.thrust;
      const ay = Math.sin(this.angle) * cfg.ship.thrust;
      this.vx += ax * dt;
      this.vy += ay * dt;
      this.fuel = Math.max(0, this.fuel - cfg.fuel.burnPerSecond * dt);
      this.thrusting = true;
      this.engineTime += dt;
    }
    if (input.reverse && this.fuel > 0) {
      this.vx -= Math.cos(this.angle) * cfg.ship.thrust * 0.5 * dt;
      this.vy -= Math.sin(this.angle) * cfg.ship.thrust * 0.5 * dt;
      this.fuel = Math.max(0, this.fuel - cfg.fuel.burnPerSecond * 0.5 * dt);
    }

    // --- drag and speed cap
    const damp = Math.exp(-cfg.ship.drag * dt);
    this.vx *= damp;
    this.vy *= damp;
    const speed = Math.hypot(this.vx, this.vy);
    if (speed > cfg.ship.maxSpeed) {
      this.vx = (this.vx / speed) * cfg.ship.maxSpeed;
      this.vy = (this.vy / speed) * cfg.ship.maxSpeed;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    // Bounce softly off the sector edge so the player never leaves the map.
    if (this.x < 40) { this.x = 40; this.vx = Math.abs(this.vx) * 0.5; }
    if (this.x > cfg.world.width - 40) { this.x = cfg.world.width - 40; this.vx = -Math.abs(this.vx) * 0.5; }
    if (this.y < 40) { this.y = 40; this.vy = Math.abs(this.vy) * 0.5; }
    if (this.y > cfg.world.height - 40) { this.y = cfg.world.height - 40; this.vy = -Math.abs(this.vy) * 0.5; }

    // --- life support drains a trickle of fuel
    this.fuel = Math.max(0, this.fuel - cfg.fuel.idlePerSecond * dt);

    // --- docking at the home station: refuel, repair, sell survey data
    const sx = cfg.station.x;
    const sy = cfg.station.y;
    const distStation = Math.hypot(this.x - sx, this.y - sy);
    const nearStation = distStation < cfg.station.radius + 60;
    if (nearStation && !this.docked) {
      this.docked = true;
      events.push({ type: 'docked' });
    } else if (!nearStation && this.docked) {
      this.docked = false;
      events.push({ type: 'undocked' });
    }
    if (this.docked) {
      this.fuel = Math.min(cfg.fuel.max, this.fuel + cfg.station.refuelRate * dt);
      this.hull = Math.min(cfg.hull.max, this.hull + cfg.station.repairRate * dt);
      if (this.data > 0) {
        const earned = Math.floor(this.data * cfg.survey.creditPerData);
        this.credits += earned;
        events.push({ type: 'sold', data: this.data, credits: earned });
        this.data = 0;
      }
      this.vx *= Math.exp(-3 * dt);
      this.vy *= Math.exp(-3 * dt);
    }

    // --- scanning: hold E / Space near an unsurveyed planet or anomaly
    const target = nearestScannable(sector, this.x, this.y);
    if (input.scan && target && !this.docked) {
      if (!this.scanning || this.scanning.body !== target.body) {
        const needed = target.type === 'planet' ? cfg.scan.planetSeconds : cfg.scan.anomalySeconds;
        this.scanning = { body: target.body, type: target.type, progress: 0, needed };
      }
      this.scanning.progress += dt;
      this.fuel = Math.max(0, this.fuel - cfg.fuel.scanPerSecond * dt);
      if (this.scanning.progress >= this.scanning.needed) {
        const body = this.scanning.body;
        body.surveyed = true;
        body.scanProgress = 1;
        const gained = target.type === 'planet' ? cfg.survey.planetData : cfg.survey.anomalyData;
        this.data += gained;
        events.push({ type: 'scan-done', body, kind: target.type, data: gained });
        this.scanning = null;
      }
    } else {
      this.scanning = null;
    }

    // --- fuel pods
    for (const pod of sector.fuelPods) {
      if (pod.taken) continue;
      const d = Math.hypot(this.x - pod.x, this.y - pod.y);
      if (d < CONFIG.ship.radius + pod.radius + 6) {
        pod.taken = true;
        this.fuel = Math.min(cfg.fuel.max, this.fuel + cfg.fuel.podValue);
        events.push({ type: 'pod', fuel: cfg.fuel.podValue });
      }
    }

    // --- asteroid collisions (with a short grace period after each hit)
    if (this.invulnerable > 0) this.invulnerable -= dt;
    for (const rock of sector.asteroids) {
      const d = Math.hypot(this.x - rock.x, this.y - rock.y);
      if (d < CONFIG.ship.radius + rock.radius * 0.85) {
        if (this.invulnerable <= 0) {
          const hard = Math.hypot(this.vx - rock.vx, this.vy - rock.vy) > 120;
          this.hull = Math.max(0, this.hull - (hard ? cfg.hull.asteroidHit : cfg.hull.graze));
          this.invulnerable = 1.2;
          // Bounce away from the rock.
          const nx = (this.x - rock.x) / (d || 1);
          const ny = (this.y - rock.y) / (d || 1);
          this.vx = nx * 160;
          this.vy = ny * 160;
          events.push({ type: 'hit', hard });
        }
      }
    }

    // --- stranded: out of fuel and barely moving means the mission is over
    if (this.fuel <= 0 && Math.hypot(this.vx, this.vy) < 8 && !this.docked) {
      this.stranded = true;
      events.push({ type: 'stranded' });
    }

    return events;
  }

  // Camera offset for the current frame (set by main.js before drawing).
  get camX() { return this._camX ?? 0; }
  set camX(v) { this._camX = v; }
  get camY() { return this._camY ?? 0; }
  set camY(v) { this._camY = v; }
}
