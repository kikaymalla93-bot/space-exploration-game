// All canvas drawing for Stellar Cartographer.
// One function per layer so the scene stays readable: space background,
// sector bodies, the ship, then the HUD. Everything is drawn with plain
// canvas shapes — no image assets, no external files.
import { CONFIG } from './config.js';
import { surveyProgress, nearestBody } from './world.js';

const W = CONFIG.view.width;
const H = CONFIG.view.height;

// ---------- helpers ----------

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function bar(ctx, x, y, w, h, frac, fill, back) {
  ctx.fillStyle = back;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
}

function panel(ctx, x, y, w, h, alpha = 0.72) {
  ctx.fillStyle = `rgba(8, 14, 28, ${alpha})`;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(140, 190, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
}

// ---------- space background ----------

function drawBackground(ctx, sector, camX, camY, time) {
  ctx.fillStyle = '#04060f';
  ctx.fillRect(0, 0, W, H);

  // Nebula clouds (very faint, parallax 0.15).
  for (const n of sector.nebulas) {
    const x = n.x - camX * 0.15;
    const y = n.y - camY * 0.15;
    if (x < -n.radius || x > W + n.radius || y < -n.radius || y > H + n.radius) continue;
    const g = ctx.createRadialGradient(x, y, 0, x, y, n.radius);
    g.addColorStop(0, n.color + 'cc');
    g.addColorStop(1, n.color + '00');
    ctx.globalAlpha = n.alpha * 2.4;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, n.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Stars with parallax by layer and a gentle twinkle.
  for (const s of sector.stars) {
    const par = 0.25 + s.layer * 0.25;
    const x = (((s.x - camX * par) % CONFIG.world.width) + CONFIG.world.width) % CONFIG.world.width;
    const y = (((s.y - camY * par) % CONFIG.world.height) + CONFIG.world.height) % CONFIG.world.height;
    if (x < -4 || x > W + 4 || y < -4 || y > H + 4) continue;
    const tw = 0.55 + 0.45 * Math.sin(time * 1.6 + s.twinkle);
    ctx.globalAlpha = tw;
    ctx.fillStyle = s.warm ? '#ffd9a0' : '#dfeaff';
    ctx.fillRect(x, y, s.size, s.size);
  }
  ctx.globalAlpha = 1;
}

// ---------- sector bodies ----------

function drawPlanet(ctx, p, time) {
  ctx.save();
  ctx.translate(p.x, p.y);

  // Glow halo for unscanned planets so the player spots targets.
  if (!p.surveyed) {
    const g = ctx.createRadialGradient(0, 0, p.radius * 0.8, 0, 0, p.radius * 1.9);
    g.addColorStop(0, 'rgba(120, 200, 255, 0.20)');
    g.addColorStop(1, 'rgba(120, 200, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius * 1.9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ring, drawn behind and in front of the disc.
  if (p.ring) {
    ctx.strokeStyle = 'rgba(220, 200, 160, 0.55)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.radius * 1.7, p.radius * 0.45, -0.4, 0, Math.PI * 2);
    ctx.stroke();
  }

  const g = ctx.createRadialGradient(-p.radius * 0.35, -p.radius * 0.35, p.radius * 0.1, 0, 0, p.radius);
  g.addColorStop(0, p.light);
  g.addColorStop(0.55, p.base);
  g.addColorStop(1, p.dark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
  ctx.fill();

  // Surface bands that slowly rotate, so planets read as places.
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.rotate(time * p.spin);
  ctx.fillStyle = p.dark;
  ctx.globalAlpha = 0.35;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.ellipse(0, i * p.radius * 0.42, p.radius * 1.1, p.radius * 0.16, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // Moons.
  for (let m = 0; m < p.moons; m++) {
    const a = p.moonAngle + m * 2.1 + time * 0.12 * (m + 1);
    const mx = Math.cos(a) * (p.radius + 26 + m * 14);
    const my = Math.sin(a) * (p.radius + 26 + m * 14);
    ctx.fillStyle = '#cfd6de';
    ctx.beginPath();
    ctx.arc(mx, my, 5 - m, 0, Math.PI * 2);
    ctx.fill();
  }

  // Name label and surveyed check.
  ctx.fillStyle = p.surveyed ? '#8fe6a0' : '#cfe6ff';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(p.surveyed ? `✓ ${p.name}` : p.name, 0, -p.radius - 12);
  ctx.restore();
}

function drawAnomaly(ctx, a, time) {
  const pulse = 0.5 + 0.5 * Math.sin(time * 2 + a.phase);
  ctx.save();
  ctx.translate(a.x, a.y);
  const g = ctx.createRadialGradient(0, 0, 2, 0, 0, a.radius * 2.2);
  g.addColorStop(0, `rgba(255, 120, 220, ${0.35 + 0.3 * pulse})`);
  g.addColorStop(1, 'rgba(255, 120, 220, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, a.radius * 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Rotating diamond marker.
  ctx.rotate(time * 0.8 + a.phase);
  ctx.strokeStyle = a.surveyed ? '#8fe6a0' : '#ff9fe0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -a.radius);
  ctx.lineTo(a.radius * 0.7, 0);
  ctx.lineTo(0, a.radius);
  ctx.lineTo(-a.radius * 0.7, 0);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = a.surveyed ? '#8fe6a0' : '#ffd7f2';
  ctx.beginPath();
  ctx.arc(0, 0, 4 + 2 * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = a.surveyed ? '#8fe6a0' : '#ffc4ec';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(a.surveyed ? `✓ ${a.label}` : `? ${a.label}`, a.x, a.y - a.radius - 12);
}

function drawStation(ctx, time) {
  const { x, y, radius } = CONFIG.station;
  ctx.save();
  ctx.translate(x, y);
  // Docking ring.
  ctx.strokeStyle = 'rgba(140, 220, 255, 0.5)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.arc(0, 0, radius + 60, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // Rotating station body.
  ctx.rotate(time * 0.25);
  ctx.fillStyle = '#2a4a6b';
  ctx.fillRect(-radius, -14, radius * 2, 28);
  ctx.fillStyle = '#7fb6e8';
  ctx.fillRect(-radius, -14, radius * 2, 6);
  ctx.fillStyle = '#dfeaff';
  ctx.beginPath();
  ctx.arc(0, 0, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a4a6b';
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#bfe3ff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HOME STATION — dock to refuel, repair & sell data', x, y - radius - 72);
}

function drawAsteroid(ctx, rock, time) {
  ctx.save();
  ctx.translate(rock.x, rock.y);
  ctx.rotate(rock.rot + time * rock.rotSpeed);
  ctx.fillStyle = rock.shade;
  ctx.beginPath();
  const n = rock.verts.length;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = rock.radius * rock.verts[i];
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

function drawFuelPod(ctx, pod, time) {
  if (pod.taken) return;
  const bob = Math.sin(time * 2 + pod.bob) * 3;
  ctx.save();
  ctx.translate(pod.x, pod.y + bob);
  const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 30);
  g.addColorStop(0, 'rgba(255, 200, 80, 0.5)');
  g.addColorStop(1, 'rgba(255, 200, 80, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffc850';
  ctx.beginPath();
  ctx.roundRect(-8, -11, 16, 22, 4);
  ctx.fill();
  ctx.fillStyle = '#7a4d00';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('F', 0, 4);
  ctx.restore();
}

// ---------- the ship ----------

function drawShip(ctx, ship, time) {
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);

  // Engine flame while thrusting.
  if (ship.thrusting) {
    const flick = 18 + Math.sin(time * 40) * 6 + Math.random() * 4;
    const g = ctx.createLinearGradient(-14, 0, -14 - flick, 0);
    g.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
    g.addColorStop(0.5, 'rgba(255, 140, 60, 0.8)');
    g.addColorStop(1, 'rgba(255, 80, 40, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-12, -6);
    ctx.lineTo(-14 - flick, 0);
    ctx.lineTo(-12, 6);
    ctx.closePath();
    ctx.fill();
  }

  // Hull: a survey skiff with a swept nose and twin fins.
  ctx.fillStyle = '#e8eef5';
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-8, -11);
  ctx.lineTo(-16, -14);
  ctx.lineTo(-12, -4);
  ctx.lineTo(-12, 4);
  ctx.lineTo(-16, 14);
  ctx.lineTo(-8, 11);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#3d6a94';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Cockpit and survey dish.
  ctx.fillStyle = '#59b7ff';
  ctx.beginPath();
  ctx.arc(6, 0, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c8d6e8';
  ctx.fillRect(-14, -2, 5, 4);

  // Brief blink while invulnerable after a hit.
  if (ship.invulnerable > 0 && Math.floor(time * 10) % 2 === 0) {
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = '#ff5a5a';
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // Scan ring while a scan is running.
  if (ship.scanning) {
    const s = ship.scanning;
    const frac = s.progress / s.needed;
    ctx.strokeStyle = '#7dffb0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(s.body.x, s.body.y, s.body.radius + 14, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(125, 255, 176, 0.25)';
    ctx.beginPath();
    ctx.arc(ship.x, ship.y, 26 + frac * 30, 0, Math.PI * 2);
    ctx.stroke();
  }
}

// ---------- HUD ----------

function drawHud(ctx, view) {
  const { ship, sector, log, time } = view;
  const prog = surveyProgress(sector);

  // Top-left: ship status.
  panel(ctx, 16, 16, 300, 118);
  ctx.fillStyle = '#eaf3ff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SS CARTOGRAPHER', 28, 38);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = '#9fc3e8';
  ctx.fillText('FUEL', 28, 62);
  bar(ctx, 78, 52, 180, 12, ship.fuel / CONFIG.fuel.max, ship.fuel < 25 ? '#ff6b5e' : '#ffb648', '#1c2a44');
  ctx.fillStyle = '#eaf3ff';
  ctx.fillText(`${Math.ceil(ship.fuel)}%`, 264, 62);
  ctx.fillStyle = '#9fc3e8';
  ctx.fillText('HULL', 28, 84);
  bar(ctx, 78, 74, 180, 12, ship.hull / CONFIG.hull.max, ship.hull < 30 ? '#ff6b5e' : '#6fd3ff', '#1c2a44');
  ctx.fillStyle = '#eaf3ff';
  ctx.fillText(`${Math.ceil(ship.hull)}%`, 264, 84);
  ctx.fillStyle = '#9fc3e8';
  ctx.fillText('SURVEY', 28, 106);
  bar(ctx, 78, 96, 180, 12, prog.fraction, '#7dffb0', '#1c2a44');
  ctx.fillStyle = '#eaf3ff';
  ctx.fillText(`${prog.done}/${prog.total}`, 264, 106);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(`DATA ${ship.data}   ◆  CREDITS ${ship.credits}`, 28, 128);

  // Top-right: minimap of the whole sector.
  const mm = CONFIG.minimap;
  panel(ctx, mm.x - 6, mm.y - 6, mm.width + 12, mm.height + 26);
  const sx = mm.width / CONFIG.world.width;
  const sy = mm.height / CONFIG.world.height;
  ctx.save();
  ctx.beginPath();
  ctx.rect(mm.x, mm.y, mm.width, mm.height);
  ctx.clip();
  ctx.fillStyle = '#060a18';
  ctx.fillRect(mm.x, mm.y, mm.width, mm.height);
  for (const p of sector.planets) {
    ctx.fillStyle = p.surveyed ? '#7dffb0' : p.base;
    ctx.beginPath();
    ctx.arc(mm.x + p.x * sx, mm.y + p.y * sy, p.surveyed ? 3 : 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const a of sector.anomalies) {
    ctx.fillStyle = a.surveyed ? '#7dffb0' : '#ff9fe0';
    ctx.fillRect(mm.x + a.x * sx - 3, mm.y + a.y * sy - 3, 6, 6);
  }
  ctx.fillStyle = '#7fb6e8';
  ctx.fillRect(mm.x + CONFIG.station.x * sx - 3, mm.y + CONFIG.station.y * sy - 3, 6, 6);
  // Ship marker with a white ring.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(mm.x + ship.x * sx, mm.y + ship.y * sy, 5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(mm.x + ship.x * sx, mm.y + ship.y * sy, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#9fc3e8';
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('● planet   ◆ anomaly   ■ home', mm.x, mm.y + mm.height + 16);

  // Bottom-left: discovery log.
  const logH = 24 + CONFIG.log.maxLines * 17;
  panel(ctx, 16, H - 16 - logH, 460, logH);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText('DISCOVERY LOG', 28, H - logH + 4);
  ctx.font = '12px system-ui, sans-serif';
  log.slice(-CONFIG.log.maxLines).forEach((line, i) => {
    ctx.fillStyle = line.hot ? '#ffd76a' : '#cfe0f5';
    ctx.fillText(line.text, 28, H - logH + 24 + i * 17);
  });

  // Bottom-right: controls reminder.
  ctx.fillStyle = 'rgba(8, 14, 28, 0.72)';
  ctx.fillRect(W - 332, H - 76, 316, 60);
  ctx.fillStyle = '#9fc3e8';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('WASD / arrows — fly      E or Space — scan', W - 28, H - 52);
  ctx.fillText('Mouse hold — steer & thrust      R — restart', W - 28, H - 32);

  // Compass: nearest unscanned target, as an edge arrow + distance.
  const target = nearestBody(sector, ship.x, ship.y);
  const unscanned = sector.planets.some((p) => !p.surveyed) || sector.anomalies.some((a) => !a.surveyed);
  if (target && unscanned && view.phase === 'play') {
    const dx = target.body.x - ship.x;
    const dy = target.body.y - ship.y;
    const ang = Math.atan2(dy, dx);
    const cx = W / 2 + Math.cos(ang) * 300;
    const cy = H / 2 + Math.sin(ang) * 230;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.fillStyle = 'rgba(255, 215, 106, 0.9)';
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-8, -8);
    ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255, 215, 106, 0.95)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${target.label} — ${Math.round(target.distance)}m`, cx, cy + 26);
  }

  // Scan prompt when in range.
  if (view.scannable && view.phase === 'play') {
    const s = view.scannable;
    ctx.fillStyle = '#7dffb0';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const label = s.type === 'planet' ? s.body.name : s.body.label;
    ctx.fillText(`Hold E to scan ${label}`, W / 2, H - 108);
  }

  // Scan progress bar while a scan is running.
  if (ship.scanning && view.phase === 'play') {
    const s = ship.scanning;
    const frac = s.progress / s.needed;
    const bw = 260;
    panel(ctx, W / 2 - bw / 2 - 10, H - 100, bw + 20, 30, 0.85);
    ctx.fillStyle = '#7dffb0';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const label = s.type === 'planet' ? s.body.name : s.body.label;
    ctx.fillText(`SCANNING ${label.toUpperCase()} — ${Math.floor(frac * 100)}%`, W / 2, H - 78);
    bar(ctx, W / 2 - bw / 2, H - 72, bw, 8, frac, '#7dffb0', '#1c2a44');
  }

  // Docked notice.
  if (ship.docked && view.phase === 'play') {
    ctx.fillStyle = '#7fb6e8';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DOCKED — refuelling, repairing, selling survey data…', W / 2, H - 132);
  }

  // Low fuel / hull warnings.
  if (ship.fuel < 25 && view.phase === 'play') {
    ctx.fillStyle = Math.floor(time * 3) % 2 === 0 ? '#ff6b5e' : '#ffb648';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ LOW FUEL — return to Home Station or grab a fuel pod', W / 2, 156);
  }
}

// ---------- screens ----------

function drawTitle(ctx, view) {
  ctx.fillStyle = 'rgba(3, 6, 16, 0.72)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.fillText('STELLAR CARTOGRAPHER', W / 2, 190);
  ctx.fillStyle = '#cfe6ff';
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillText('Chart every world in the sector. Bring the map home.', W / 2, 232);
  ctx.fillStyle = '#9fc3e8';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('Pilot the survey skiff SS Cartographer across a procedural star sector.', W / 2, 292);
  ctx.fillText('Scan 6 planets and 4 anomalies, mind your fuel, dodge the rocks.', W / 2, 318);
  ctx.fillText('Dock at Home Station to refuel, repair and sell your survey data.', W / 2, 344);
  ctx.fillStyle = '#eaf3ff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText('WASD / arrows — fly      E or Space — scan      Mouse hold — steer', W / 2, 408);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(view.blink ? '▶  Press any key or click to launch' : 'Press any key or click to launch', W / 2, 468);
  ctx.fillStyle = '#7d93b5';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('Win: survey every planet and anomaly.  Lose: hull or fuel runs out.', W / 2, 520);
}

function drawEnd(ctx, view) {
  const won = view.phase === 'won';
  ctx.fillStyle = won ? 'rgba(4, 20, 10, 0.78)' : 'rgba(24, 4, 8, 0.78)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#7dffb0' : '#ff8a7a';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText(won ? 'SECTOR CHARTED!' : 'MISSION LOST', W / 2, 220);
  ctx.fillStyle = '#eaf3ff';
  ctx.font = '20px system-ui, sans-serif';
  if (won) {
    ctx.fillText(`Every planet and anomaly is on the map. The Cartographers' Guild pays ${CONFIG.winBonus} bonus credits.`, W / 2, 272);
  } else if (view.loseReason === 'hull') {
    ctx.fillText('The hull gave out among the rocks. The survey skiff is scrap.', W / 2, 272);
  } else {
    ctx.fillText('Fuel gone, drifting cold between the stars. The map stays unfinished.', W / 2, 272);
  }
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 19px system-ui, sans-serif';
  const prog = surveyProgress(view.sector);
  ctx.fillText(`Surveyed ${prog.done}/${prog.total}  ·  Data ${view.ship.data}  ·  Credits ${view.ship.credits}`, W / 2, 330);
  ctx.fillStyle = '#cfe6ff';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('Press R to fly the sector again', W / 2, 392);
}

// ---------- main entry ----------

export function draw(ctx, view) {
  const { ship, sector, camX, camY, time, phase } = view;
  ctx.save();
  ctx.clearRect(0, 0, W, H);

  drawBackground(ctx, sector, camX, camY, time);

  // World layer, translated by the camera.
  ctx.save();
  ctx.translate(-camX, -camY);
  drawStation(ctx, time);
  for (const p of sector.planets) drawPlanet(ctx, p, time);
  for (const a of sector.anomalies) drawAnomaly(ctx, a, time);
  for (const pod of sector.fuelPods) drawFuelPod(ctx, pod, time);
  for (const rock of sector.asteroids) drawAsteroid(ctx, rock, time);
  drawShip(ctx, ship, time);
  ctx.restore();

  drawHud(ctx, view);

  if (phase === 'title') drawTitle(ctx, view);
  if (phase === 'won' || phase === 'lost') drawEnd(ctx, view);
  ctx.restore();
}
