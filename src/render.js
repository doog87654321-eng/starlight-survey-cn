// render.js — everything the player sees: the Reach, the ship, the scan and
// the discovery banner, plus the minimap. All art is drawn in code —
// gradients, shapes and particles — so the game ships no image files.
import { clamp, lerp } from './rng.js';

// Deterministic 0..1 hash from two integers, for surface detail that must
// look the same every run.
function hash2(a, b) {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function drawNebulae(ctx, world, camera, view) {
  for (const nebula of world.starfield.nebulae) {
    const sx = nebula.x - camera.x + view.w / 2;
    const sy = nebula.y - camera.y + view.h / 2;
    if (sx < -nebula.radius || sx > view.w + nebula.radius) continue;
    if (sy < -nebula.radius || sy > view.h + nebula.radius) continue;
    const gradient = ctx.createRadialGradient(sx, sy, 0, sx, sy, nebula.radius);
    gradient.addColorStop(0, nebula.color);
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(sx, sy, nebula.radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStarfield(ctx, world, camera, view, now) {
  for (const layer of world.starfield.layers) {
    const ox = view.w / 2 - camera.x * layer.depth;
    const oy = view.h / 2 - camera.y * layer.depth;
    for (const star of layer.stars) {
      const sx = ((star.x * layer.depth + ox) % (view.w + 40) + view.w + 40) % (view.w + 40) - 20;
      const sy = ((star.y * layer.depth + oy) % (view.h + 40) + view.h + 40) % (view.h + 40) - 20;
      const twinkle = 0.65 + 0.35 * Math.sin(now * 1.4 + star.twinkle);
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = star.warm ? '#ffe6b8' : '#dfe9ff';
      ctx.fillRect(sx, sy, star.size, star.size);
    }
  }
  ctx.globalAlpha = 1;
}

function drawPlanet(ctx, planet, camera, view, now) {
  const sx = planet.x - camera.x + view.w / 2;
  const sy = planet.y - camera.y + view.h / 2;
  const r = planet.radius;
  if (sx < -r - 80 || sx > view.w + r + 80 || sy < -r - 80 || sy > view.h + r + 80) return;

  if (planet.detail === 'ark') {
    drawArk(ctx, sx, sy, planet, now);
    return;
  }
  if (planet.detail === 'monolith') {
    drawMonolith(ctx, sx, sy, planet, now);
    return;
  }

  const gradient = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.4, r * 0.1, sx, sy, r);
  gradient.addColorStop(0, planet.palette[0]);
  gradient.addColorStop(0.55, planet.palette[1]);
  gradient.addColorStop(1, planet.palette[2]);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fill();

  // Surface detail, seeded by the planet's position so it never moves.
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.clip();
  const seedBase = Math.floor(planet.x) + Math.floor(planet.y);
  if (planet.detail === 'crystal') {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 7; i++) {
      const px = sx - r + hash2(seedBase, i * 3 + 1) * r * 2;
      const py = sy - r + hash2(seedBase, i * 3 + 2) * r * 2;
      const h = 6 + hash2(seedBase, i * 3 + 3) * 12;
      ctx.beginPath();
      ctx.moveTo(px, py + h / 2);
      ctx.lineTo(px + 3, py - h / 2);
      ctx.lineTo(px + 6, py + h / 2);
      ctx.closePath();
      ctx.stroke();
    }
  } else if (planet.detail === 'storm') {
    ctx.strokeStyle = 'rgba(255, 220, 160, 0.5)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 5; i++) {
      const py = sy - r * 0.6 + i * r * 0.3;
      ctx.beginPath();
      ctx.arc(sx, py, r * 0.55, 0.3 + i * 0.5, 1.8 + i * 0.5);
      ctx.stroke();
    }
  } else if (planet.detail === 'ice') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.ellipse(sx, sy - r * 0.78, r * 0.62, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(sx, sy + r * 0.78, r * 0.55, r * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(180, 220, 255, 0.6)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      const py = sy - r * 0.4 + i * r * 0.28;
      ctx.beginPath();
      ctx.moveTo(sx - r * 0.7, py);
      ctx.lineTo(sx + r * 0.7, py + 4);
      ctx.stroke();
    }
  } else if (planet.detail === 'lava') {
    ctx.strokeStyle = 'rgba(255, 190, 90, 0.85)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const x0 = sx - r + hash2(seedBase, i * 5 + 1) * r * 2;
      const y0 = sy - r + hash2(seedBase, i * 5 + 2) * r * 2;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + 14, y0 + 8);
      ctx.lineTo(x0 + 26, y0 + 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255, 120, 40, 0.5)';
    ctx.beginPath();
    ctx.arc(sx + r * 0.3, sy + r * 0.25, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Atmosphere rim.
  ctx.strokeStyle = planet.palette[0];
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx, sy, r + 1.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  if (planet.ring) {
    ctx.strokeStyle = planet.ringColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(sx, sy, r * 1.7, r * 0.42, -0.35, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Charted marker: a small survey tick above the planet.
  if (planet.charted) {
    ctx.fillStyle = '#8dff9e';
    ctx.font = 'bold 13px system-ui, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✓ 已勘测', sx, sy - r - 14);
  } else if (planet.revealed) {
    ctx.fillStyle = '#ffd76b';
    ctx.font = 'bold 12px system-ui, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('◇ ' + planet.name.toUpperCase(), sx, sy - r - 14);
  }
}

function drawArk(ctx, sx, sy, planet, now) {
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(Math.sin(now * 0.2) * 0.05);
  ctx.fillStyle = '#4a4260';
  ctx.fillRect(-26, -12, 52, 24);
  ctx.fillStyle = '#6f658c';
  ctx.fillRect(-34, -6, 14, 12);
  ctx.fillRect(20, -6, 14, 12);
  ctx.fillStyle = '#c9c2d6';
  ctx.fillRect(-8, -18, 16, 6);
  const blink = 0.5 + 0.5 * Math.sin(now * 2.2);
  ctx.fillStyle = `rgba(255, 214, 107, ${0.4 + 0.6 * blink})`;
  for (let i = -2; i <= 2; i++) {
    ctx.fillRect(i * 9 - 1.5, -2, 3, 3);
  }
  ctx.restore();
  ctx.fillStyle = '#c9c2d6';
  ctx.font = 'bold 12px system-ui, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(planet.charted ? '✓ 已勘测' : '◇ 空心方舟', sx, sy - 34);
}

function drawMonolith(ctx, sx, sy, planet, now) {
  const pulse = 0.5 + 0.5 * Math.sin(now * 1.1);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(0.12);
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 60);
  glow.addColorStop(0, `rgba(138, 92, 246, ${0.25 + 0.2 * pulse})`);
  glow.addColorStop(1, 'rgba(138, 92, 246, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 60, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#120a24';
  ctx.strokeStyle = '#8a5cf6';
  ctx.lineWidth = 2;
  ctx.fillRect(-9, -24, 18, 48);
  ctx.strokeRect(-9, -24, 18, 48);
  ctx.restore();
  ctx.strokeStyle = `rgba(217, 184, 255, ${0.4 + 0.4 * pulse})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(sx, sy, 44, 12, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#d9b8ff';
  ctx.font = 'bold 12px system-ui, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(planet.charted ? '✓ 已勘测' : '◇ 低语异石碑', sx, sy - 38);
}

function drawStation(ctx, station, camera, view, now) {
  const sx = station.x - camera.x + view.w / 2;
  const sy = station.y - camera.y + view.h / 2;
  const r = station.radius;
  if (sx < -r - 90 || sx > view.w + r + 90 || sy < -r - 90 || sy > view.h + r + 90) return;
  ctx.strokeStyle = station.home ? '#8dff9e' : '#ffd76b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.6;
  ctx.beginPath();
  ctx.arc(sx, sy, r + 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#1c2438';
  ctx.beginPath();
  ctx.arc(sx, sy, r * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#dfe9ff';
  ctx.beginPath();
  ctx.arc(sx, sy, r * 0.55, 0, Math.PI * 2);
  ctx.stroke();
  const blink = 0.5 + 0.5 * Math.sin(now * 3 + station.x);
  ctx.fillStyle = `rgba(141, 255, 158, ${0.5 + 0.5 * blink})`;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + now * 0.1;
    ctx.beginPath();
    ctx.arc(sx + Math.cos(a) * r, sy + Math.sin(a) * r, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#dfe9ff';
  ctx.font = 'bold 12px system-ui, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText((station.home ? '⌂ ' : '◈ ') + station.name.toUpperCase(), sx, sy - r - 22);
  // Dock ring.
  ctx.strokeStyle = 'rgba(223, 233, 255, 0.25)';
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.arc(sx, sy, station.dockRange, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawAsteroid(ctx, rock, camera, view, now) {
  const sx = rock.x - camera.x + view.w / 2;
  const sy = rock.y - camera.y + view.h / 2;
  if (sx < -40 || sx > view.w + 40 || sy < -40 || sy > view.h + 40) return;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(rock.rotation + now * rock.spin);
  ctx.fillStyle = '#6b5d4f';
  ctx.strokeStyle = '#8a7a66';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  const points = 8;
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const rr = rock.radius * (0.78 + hash2(rock.seed, i) * 0.4);
    const px = Math.cos(a) * rr;
    const py = Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  for (let i = 0; i < rock.craters; i++) {
    const cx = (hash2(rock.seed, 100 + i) - 0.5) * rock.radius;
    const cy = (hash2(rock.seed, 200 + i) - 0.5) * rock.radius;
    ctx.beginPath();
    ctx.arc(cx, cy, 2 + hash2(rock.seed, 300 + i) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawShip(ctx, ship, camera, view, now) {
  const sx = ship.x - camera.x + view.w / 2;
  const sy = ship.y - camera.y + view.h / 2;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle);
  // Engine flame, flickering with thrust.
  if (ship.thrusting) {
    const flicker = 0.75 + 0.25 * Math.sin(now * 42);
    const flame = 16 + 8 * ship.thrustPower * flicker;
    const gradient = ctx.createLinearGradient(-12, 0, -12 - flame, 0);
    gradient.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
    gradient.addColorStop(0.5, 'rgba(255, 140, 60, 0.8)');
    gradient.addColorStop(1, 'rgba(255, 80, 40, 0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(-12, -4);
    ctx.lineTo(-12 - flame, 0);
    ctx.lineTo(-12, 4);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a dart with swept wings — a silhouette you can know at a glance.
  ctx.fillStyle = '#e8eefc';
  ctx.strokeStyle = '#8fa8d8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-8, -7);
  ctx.lineTo(-13, -13);
  ctx.lineTo(-9, -2);
  ctx.lineTo(-9, 2);
  ctx.lineTo(-13, 13);
  ctx.lineTo(-8, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Cockpit and wing lights.
  ctx.fillStyle = '#59d6ff';
  ctx.beginPath();
  ctx.arc(7, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff5c5c';
  ctx.beginPath();
  ctx.arc(-11, -11, 1.8, 0, Math.PI * 2);
  ctx.arc(-11, 11, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawParticles(ctx, particles, camera, view) {
  for (const p of particles) {
    const sx = p.x - camera.x + view.w / 2;
    const sy = p.y - camera.y + view.h / 2;
    if (sx < -10 || sx > view.w + 10 || sy < -10 || sy > view.h + 10) continue;
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(sx, sy, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawWaypoint(ctx, ship, camera, view, now) {
  if (!ship.waypoint) return;
  const sx = ship.waypoint.x - camera.x + view.w / 2;
  const sy = ship.waypoint.y - camera.y + view.h / 2;
  const pulse = 6 + 2 * Math.sin(now * 4);
  ctx.strokeStyle = '#8dff9e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sx, sy - pulse - 4);
  ctx.lineTo(sx + pulse + 4, sy);
  ctx.lineTo(sx, sy + pulse + 4);
  ctx.lineTo(sx - pulse - 4, sy);
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([4, 6]);
  ctx.strokeStyle = 'rgba(141, 255, 158, 0.4)';
  ctx.beginPath();
  ctx.moveTo(ship.x - camera.x + view.w / 2, ship.y - camera.y + view.h / 2);
  ctx.lineTo(sx, sy);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawScanRing(ctx, scanner, camera, view, now) {
  if (!scanner.active || !scanner.target) return;
  const planet = scanner.target;
  const sx = planet.x - camera.x + view.w / 2;
  const sy = planet.y - camera.y + view.h / 2;
  const r = planet.radius + 26;
  ctx.strokeStyle = 'rgba(89, 214, 255, 0.5)';
  ctx.setLineDash([5, 7]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(sx, sy, planet.scanRange, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#59d6ff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(sx, sy, r, -Math.PI / 2, -Math.PI / 2 + scanner.progress * Math.PI * 2);
  ctx.stroke();
  const pulse = 0.5 + 0.5 * Math.sin(now * 6);
  ctx.strokeStyle = `rgba(89, 214, 255, ${0.3 + 0.4 * pulse})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx, sy, r + 10 + pulse * 8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#bfeaff';
  ctx.font = 'bold 13px system-ui, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`正在扫描 ${planet.name.toUpperCase()} ${Math.floor(scanner.progress * 100)}%`, sx, sy - r - 16);
}

function drawBanner(ctx, banner, view, now) {
  if (!banner || now > banner.until) return;
  const remaining = banner.until - now;
  const alpha = clamp(Math.min(remaining, 0.6) / 0.6, 0, 1);
  const width = Math.min(view.w - 80, 640);
  const x = (view.w - width) / 2;
  const y = 76;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(10, 16, 32, 0.88)';
  ctx.strokeStyle = '#ffd76b';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, width, 86, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffd76b';
  ctx.font = 'bold 13px system-ui, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('✦ 新发现', view.w / 2, y + 22);
  ctx.fillStyle = '#f2f5ff';
  ctx.font = 'bold 19px system-ui, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';
  ctx.fillText(banner.title, view.w / 2, y + 48);
  ctx.fillStyle = '#bfeaff';
  ctx.font = '13px system-ui, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';
  ctx.fillText(banner.sub, view.w / 2, y + 70);
  ctx.globalAlpha = 1;
}

function drawWormhole(ctx, gate, camera, view, now) {
  const sx = gate.x - camera.x + view.w / 2;
  const sy = gate.y - camera.y + view.h / 2;
  if (sx < -80 || sx > view.w + 80 || sy < -80 || sy > view.h + 80) return;
  const spin = now * 0.9;
  ctx.save();
  ctx.translate(sx, sy);
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = `rgba(138, 92, 246, ${0.55 - i * 0.15})`;
    ctx.lineWidth = 3 - i * 0.7;
    ctx.beginPath();
    ctx.arc(0, 0, gate.radius - i * 9, spin + i, spin + i + Math.PI * 1.4);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(20, 8, 40, 0.9)';
  ctx.beginPath();
  ctx.arc(0, 0, gate.radius - 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#d9b8ff';
  ctx.font = 'bold 11px system-ui, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('虫洞', sx, sy - gate.radius - 10);
}

// Draw one frame of the game world.
export function drawWorld(ctx, state, view, now) {
  const { world, ship, scanner, particles, banner, camera } = state;
  ctx.fillStyle = '#05070f';
  ctx.fillRect(0, 0, view.w, view.h);
  drawNebulae(ctx, world, camera, view);
  drawStarfield(ctx, world, camera, view, now);
  if (world.wormhole.active) {
    drawWormhole(ctx, world.wormhole.gateA, camera, view, now);
    drawWormhole(ctx, world.wormhole.gateB, camera, view, now);
  }
  for (const station of world.stations) drawStation(ctx, station, camera, view, now);
  for (const planet of world.planets) drawPlanet(ctx, planet, camera, view, now);
  for (const rock of world.asteroids) drawAsteroid(ctx, rock, camera, view, now);
  drawWaypoint(ctx, ship, camera, view, now);
  drawParticles(ctx, particles, camera, view);
  if (ship.alive) drawShip(ctx, ship, camera, view, now);
  drawScanRing(ctx, scanner, camera, view, now);
  drawBanner(ctx, banner, view, now);
}

// Draw the minimap into a small canvas: the whole Reach at a glance.
export function drawMinimap(canvas, state) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const scaleX = w / state.world.width;
  const scaleY = h / state.world.height;
  ctx.fillStyle = 'rgba(6, 10, 22, 0.95)';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(120, 140, 190, 0.35)';
  ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
  for (const planet of state.world.planets) {
    const x = planet.x * scaleX;
    const y = planet.y * scaleY;
    ctx.fillStyle = planet.charted ? planet.palette[0] : 'rgba(160, 170, 200, 0.55)';
    ctx.beginPath();
    ctx.arc(x, y, planet.charted ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
    if (planet.charted) {
      ctx.strokeStyle = planet.palette[0];
      ctx.beginPath();
      ctx.arc(x, y, 6.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  for (const station of state.world.stations) {
    ctx.fillStyle = station.home ? '#8dff9e' : '#ffd76b';
    ctx.fillRect(station.x * scaleX - 3, station.y * scaleY - 3, 6, 6);
  }
  if (state.world.wormhole.active) {
    ctx.fillStyle = '#8a5cf6';
    for (const gate of [state.world.wormhole.gateA, state.world.wormhole.gateB]) {
      ctx.beginPath();
      ctx.arc(gate.x * scaleX, gate.y * scaleY, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Ship.
  const sx = state.ship.x * scaleX;
  const sy = state.ship.y * scaleY;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(sx, sy - 5);
  ctx.lineTo(sx + 4, sy + 4);
  ctx.lineTo(sx - 4, sy + 4);
  ctx.closePath();
  ctx.fill();
  // Viewport rectangle.
  const vw = state.view.w * scaleX;
  const vh = state.view.h * scaleY;
  const vx = (state.camera.x - state.view.w / 2) * scaleX;
  const vy = (state.camera.y - state.view.h / 2) * scaleY;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.strokeRect(vx, vy, vw, vh);
}

// Interpolate the camera toward the ship with a little velocity lookahead.
export function followCamera(camera, ship, view, dt) {
  const lookX = ship.x + ship.vx * 0.35;
  const lookY = ship.y + ship.vy * 0.35;
  const k = 1 - Math.pow(0.02, dt);
  camera.x = lerp(camera.x, lookX, k);
  camera.y = lerp(camera.y, lookY, k);
  camera.x = clamp(camera.x, view.w / 2 - 400, 3600 - view.w / 2 + 400);
  camera.y = clamp(camera.y, view.h / 2 - 400, 2600 - view.h / 2 + 400);
}
