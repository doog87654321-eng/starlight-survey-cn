// main.js — Starlight Survey: boot, game loop, state machine, collisions,
// win/lose, and the HUD. The game is a survey run: chart six worlds, mind
// your fuel and hull, and make it home to Meridian Gate.
import { buildWorld, planetInScanRange, stationInDockRange } from './world.js';
import {
  createShip, updateShip, clampToWorld, damageShip, refuelShip, scoopFuel,
} from './ship.js';
import { createScanner, updateScanner, applyDiscovery, logEntry } from './scan.js';
import { drawWorld, drawMinimap, followCamera } from './render.js';
import {
  createSoundBank, unlockAudio, playScanLock, playDiscovery, playDamage,
  playVictory, playDefeat, updateThrustHum, setMuted,
} from './audio.js';
import { createInput, drainActions } from './input.js';
import { stageShot } from './shots.js';
import { formatClock, clamp } from './rng.js';

const DEFAULT_SEED = 20261204;
const WIN_RETURN_RANGE = 150;
const EMBERLINE_SCOOP_RANGE = 80;

// Report page errors into the title, so a headless run can see them.
window.addEventListener('error', (event) => {
  document.title = `ERR: ${event.message}`;
});

function createState(seed) {
  const world = buildWorld(seed);
  const home = world.stations.find((s) => s.home);
  return {
    world,
    ship: createShip(home),
    scanner: createScanner(),
    particles: [],
    banner: null,
    camera: { x: home.x, y: home.y },
    view: { w: window.innerWidth, h: window.innerHeight },
    mode: 'title', // title | playing | paused | won | lost
    clock: 0,
    data: 0,
    credits: 60,
    log: [],
    shake: 0,
    flash: 0,
    endReason: '',
    endStats: null,
    muted: false,
    time: 0, // seconds since boot, drives twinkle and flame
    scanHint: false,
    dockHint: false,
    scoopHint: false,
  };
}

function resetGame(state, seed) {
  const fresh = createState(seed);
  Object.assign(state, fresh);
  state.mode = 'playing';
  syncHud(state);
  showOverlay(state, null);
}

function addLog(state, title, detail) {
  state.log.push(logEntry(state.clock, title, detail));
  if (state.log.length > 40) state.log.shift();
}

function spawnExhaust(state) {
  const ship = state.ship;
  if (!ship.thrusting) return;
  const back = ship.angle + Math.PI;
  for (let i = 0; i < 2; i++) {
    state.particles.push({
      x: ship.x + Math.cos(back) * 14 + (Math.random() - 0.5) * 6,
      y: ship.y + Math.sin(back) * 14 + (Math.random() - 0.5) * 6,
      vx: Math.cos(back) * 60 + (Math.random() - 0.5) * 30,
      vy: Math.sin(back) * 60 + (Math.random() - 0.5) * 30,
      life: 0.5,
      maxLife: 0.5,
      size: 2.5,
      color: Math.random() < 0.5 ? '#ffb36b' : '#ff7a3c',
    });
  }
}

function spawnSparks(state, x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 40 + Math.random() * 120;
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.6,
      maxLife: 0.6,
      size: 2,
      color,
    });
  }
}

function updateParticles(state, dt) {
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92;
    p.vy *= 0.92;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

function collideWithRocks(state, sound) {
  const ship = state.ship;
  for (const rock of state.world.asteroids) {
    const dx = ship.x - rock.x;
    const dy = ship.y - rock.y;
    const dist = Math.hypot(dx, dy);
    const minDist = rock.radius + 14;
    if (dist >= minDist || dist === 0) continue;
    if (state.time - (rock._hitAt || -10) < 0.8) continue;
    rock._hitAt = state.time;
    // Push out and bounce off.
    const nx = dx / dist;
    const ny = dy / dist;
    ship.x = rock.x + nx * minDist;
    ship.y = rock.y + ny * minDist;
    const into = ship.vx * nx + ship.vy * ny;
    if (into < 0) {
      ship.vx -= 2 * into * nx;
      ship.vy -= 2 * into * ny;
      ship.vx *= 0.6;
      ship.vy *= 0.6;
    }
    spawnSparks(state, ship.x, ship.y, '#ffb36b', 14);
    state.shake = 0.5;
    playDamage(sound);
    const destroyed = damageShip(ship, 12);
    addLog(state, '船体受损', `小行星撞击——船体 ${Math.round(ship.hull)}。`);
    if (destroyed) endMission(state, 'destroyed');
  }
}

function collideWithBodies(state) {
  const ship = state.ship;
  const bodies = [
    ...state.world.planets.map((p) => ({ x: p.x, y: p.y, radius: p.radius })),
    ...state.world.stations.map((s) => ({ x: s.x, y: s.y, radius: s.radius })),
  ];
  for (const body of bodies) {
    const dx = ship.x - body.x;
    const dy = ship.y - body.y;
    const dist = Math.hypot(dx, dy);
    const minDist = body.radius + 14;
    if (dist >= minDist || dist === 0) continue;
    const nx = dx / dist;
    const ny = dy / dist;
    ship.x = body.x + nx * minDist;
    ship.y = body.y + ny * minDist;
    const into = ship.vx * nx + ship.vy * ny;
    if (into < 0) {
      ship.vx -= 1.6 * into * nx;
      ship.vy -= 1.6 * into * ny;
    }
  }
}

function tryWormhole(state, sound) {
  const wormhole = state.world.wormhole;
  if (!wormhole.active) return;
  const ship = state.ship;
  const gates = [wormhole.gateA, wormhole.gateB];
  for (let i = 0; i < 2; i++) {
    const gate = gates[i];
    const other = gates[1 - i];
    if (Math.hypot(ship.x - gate.x, ship.y - gate.y) < gate.radius) {
      ship.x = other.x;
      ship.y = other.y;
      ship.vx *= 0.5;
      ship.vy *= 0.5;
      state.flash = 1;
      state.camera.x = other.x;
      state.camera.y = other.y;
      addLog(state, '虫洞穿越', '穿过虫洞门——到了星域的另一边。');
      playScanLock(sound);
      return;
    }
  }
}

function endMission(state, reason) {
  if (state.mode !== 'playing') return;
  state.mode = 'lost';
  state.endReason = reason;
  state.ship.alive = false;
  playDefeat(state.sound);
  showEndScreen(state);
}

function winMission(state) {
  if (state.mode !== 'playing') return;
  state.mode = 'won';
  const timeBonus = Math.max(0, 1800 - Math.floor(state.clock));
  const fuelBonus = Math.round(state.ship.fuel) * 2;
  state.endStats = {
    data: state.data,
    credits: state.credits,
    time: formatClock(state.clock),
    worlds: state.world.chartedCount(),
    fuelBonus,
    timeBonus,
    score: state.data + fuelBonus + timeBonus,
  };
  playVictory(state.sound);
  showEndScreen(state);
}

function updateGame(state, input, sound, dt) {
  const ship = state.ship;
  if (state.mode !== 'playing') return;

  state.clock += dt;
  state.time += dt;
  updateShip(ship, input.keys, dt);
  clampToWorld(ship, state.world.width, state.world.height);
  spawnExhaust(state);
  updateParticles(state, dt);
  collideWithRocks(state, sound);
  if (state.mode !== 'playing') return;
  collideWithBodies(state);

  // Scanning.
  const scanEvent = updateScanner(state.scanner, state.world, ship, input.scanHeld, dt);
  if (scanEvent) {
    if (scanEvent.type === 'locked') playScanLock(sound);
    if (scanEvent.type === 'complete') {
      const { planet, discovery } = scanEvent;
      const note = applyDiscovery(state.world, state, planet, discovery);
      state.banner = {
        title: discovery.title,
        sub: `+${discovery.data} 勘测数据 · +${discovery.credits} 信用点`,
        until: state.time + 4.5,
      };
      addLog(state, `${planet.name}已勘测`, `${discovery.title}——+${discovery.data} 勘测数据，+${discovery.credits} 信用点。`);
      if (note) addLog(state, '发现效果', note);
      spawnSparks(state, planet.x, planet.y, '#8dff9e', 24);
      playDiscovery(sound);
    }
  }
  state.scanHint = !!planetInScanRange(state.world, ship.x, ship.y) && !state.scanner.active;

  // Docked refuelling: slow near a station, fuel for credits.
  const station = stationInDockRange(state.world, ship.x, ship.y);
  const speed = Math.hypot(ship.vx, ship.vy);
  state.dockHint = false;
  if (station && speed < 40 && ship.fuel < 100) {
    const { fuelAdded, creditsSpent } = refuelShip(ship, state.credits, dt);
    if (fuelAdded > 0) {
      state.credits -= creditsSpent;
      state.dockHint = true;
    }
  }

  // Scooping fuel vapour at Emberline.
  const emberline = state.world.planets.find((p) => p.id === 'emberline');
  state.scoopHint = false;
  if (emberline && Math.hypot(ship.x - emberline.x, ship.y - emberline.y) < emberline.radius + EMBERLINE_SCOOP_RANGE) {
    if (ship.fuel < 100) {
      scoopFuel(ship, dt);
      state.scoopHint = true;
    }
  }

  tryWormhole(state, sound);
  followCamera(state.camera, ship, state.view, dt);
  state.shake = Math.max(0, state.shake - dt * 1.4);
  state.flash = Math.max(0, state.flash - dt * 1.8);
  updateThrustHum(sound, ship.thrusting, ship.thrustPower);

  // Win: every world charted and home again.
  const home = state.world.stations.find((s) => s.home);
  if (state.world.chartedCount() === 6 && Math.hypot(ship.x - home.x, ship.y - home.y) < WIN_RETURN_RANGE) {
    winMission(state);
    return;
  }
  // Lose: out of fuel, adrift.
  if (ship.fuel <= 0) {
    endMission(state, 'adrift');
  }
}

// ---- HUD ----

function $(id) {
  return document.getElementById(id);
}

function syncHud(state) {
  const ship = state.ship;
  $('fuel-fill').style.width = `${clamp(ship.fuel, 0, 100)}%`;
  $('fuel-text').textContent = `${Math.round(ship.fuel)} / 100`;
  $('hull-fill').style.width = `${clamp(ship.hull, 0, 100)}%`;
  $('hull-text').textContent = `${Math.round(ship.hull)} / 100`;
  $('data-text').textContent = String(state.data);
  $('credits-text').textContent = String(Math.floor(state.credits));
  $('clock-text').textContent = formatClock(state.clock);
  const charted = state.world.chartedCount();
  $('objective-text').textContent = charted < 6
    ? `勘测星域：${charted} / 6 个星球——然后返回子午线之门`
    : '全部星球已勘测——返回子午线之门完成勘测';
  $('scan-hint').hidden = !state.scanHint;
  $('dock-hint').hidden = !state.dockHint;
  $('scoop-hint').hidden = !state.scoopHint;

  const logList = $('log-list');
  const items = state.log.slice(-8).reverse();
  const html = items.map((entry) => (
    `<li><span class="log-time">${typeof entry.time === 'number' ? formatClock(entry.time) : entry.time}</span> <strong>${entry.title}</strong> — ${entry.detail}</li>`
  )).join('');
  if (logList.dataset.rendered !== html) {
    logList.innerHTML = html || '<li class="log-empty">还没有发现。飞到一个星球附近，按 E 扫描。</li>';
    logList.dataset.rendered = html;
  }
  drawMinimap($('minimap'), state);
}

function showOverlay(state, which) {
  $('title-screen').hidden = which !== 'title';
  $('pause-screen').hidden = which !== 'pause';
  $('end-screen').hidden = which !== 'end';
  $('help-panel').hidden = which !== 'help';
}

function showEndScreen(state) {
  const won = state.mode === 'won';
  $('end-title').textContent = won ? '勘测完成' : '任务失败';
  let stats;
  if (won) {
    const s = state.endStats;
    stats = `勘测数据 ${s.data} · 信用点 ${Math.floor(s.credits)} · 用时 ${s.time}\n`
      + `已勘测星球 ${s.worlds} / 6 · 燃料奖励 +${s.fuelBonus} · 时间奖励 +${s.timeBonus}\n`
      + `最终得分 ${s.score}`;
  } else if (state.endReason === 'adrift') {
    stats = `燃料耗尽，在星域中漂流。\n勘测数据 ${state.data} · 已勘测星球 ${state.world.chartedCount()} / 6\n按 R 再飞一次。`;
  } else {
    stats = `船体在小行星带中损毁。\n勘测数据 ${state.data} · 已勘测星球 ${state.world.chartedCount()} / 6\n按 R 再飞一次。`;
  }
  $('end-stats').textContent = stats;
  showOverlay(state, 'end');
}

// ---- Boot ----

function main() {
  const params = new URLSearchParams(window.location.search);
  const seedParam = params.get('seed');
  const shotName = params.get('shot');
  const seed = seedParam ? parseInt(seedParam, 10) || DEFAULT_SEED : DEFAULT_SEED;

  const canvas = $('game');
  const ctx = canvas.getContext('2d');
  const state = createState(seed);
  const sound = createSoundBank();
  state.sound = sound;
  const input = createInput(canvas);

  input.onFirstGesture = () => unlockAudio(sound);
  input.onWaypoint = (point) => {
    if (state.mode !== 'playing') return;
    state.ship.waypoint = {
      x: state.camera.x - state.view.w / 2 + point.x,
      y: state.camera.y - state.view.h / 2 + point.y,
    };
  };

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    state.view.w = w;
    state.view.h = h;
    // Assigning width/height wipes the canvas, so only do it when the
    // size actually changed — a spurious resize after load must not
    // blank a frozen screenshot scene.
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
  }
  window.addEventListener('resize', resize);
  resize();

  // Staged screenshot: freeze the world in a fixed state and keep
  // re-rendering it every frame, so a resize that wipes the canvas
  // (assigning canvas.width clears it) cannot blank the shot.
  if (shotName) {
    const staged = stageShot(state, shotName);
    if (staged) {
      state.time = 12;
      syncHud(state);
      showOverlay(state, shotName === 'title' ? 'title' : null);
      const renderShot = () => {
        drawWorld(ctx, state, state.view, state.time);
        if (state.flash > 0) {
          ctx.fillStyle = `rgba(180, 140, 255, ${state.flash * 0.4})`;
          ctx.fillRect(0, 0, state.view.w, state.view.h);
        }
      };
      renderShot();
      document.title = `星光勘测——截图 ${staged}`;
      requestAnimationFrame(function shotLoop() {
        renderShot();
        requestAnimationFrame(shotLoop);
      });
      return;
    }
  }

  showOverlay(state, 'title');
  syncHud(state);

  let last = performance.now();
  function frame(nowMs) {
    const dt = Math.min(0.05, (nowMs - last) / 1000);
    last = nowMs;
    state.time += dt;

    for (const action of drainActions(input)) {
      if (action === 'confirm') {
        if (state.mode === 'title') {
          state.mode = 'playing';
          showOverlay(state, null);
        } else if (state.mode === 'won' || state.mode === 'lost') {
          resetGame(state, (Math.random() * 100000) | 0);
        }
      } else if (action === 'restart') {
        if (state.mode !== 'title') resetGame(state, (Math.random() * 100000) | 0);
      } else if (action === 'pause') {
        if (state.mode === 'playing') {
          state.mode = 'paused';
          showOverlay(state, 'pause');
        } else if (state.mode === 'paused') {
          state.mode = 'playing';
          showOverlay(state, null);
        }
      } else if (action === 'mute') {
        state.muted = !state.muted;
        setMuted(sound, state.muted);
      } else if (action === 'help') {
        showOverlay(state, $('help-panel').hidden ? 'help' : null);
        if (state.mode === 'playing' && !$('help-panel').hidden) {
          state.mode = 'paused';
        } else if (state.mode === 'paused' && $('help-panel').hidden) {
          state.mode = 'playing';
        }
      }
    }

    if (state.mode === 'playing') updateGame(state, input, sound, dt);
    if (state.mode === 'title') {
      // Slow drift past the home station while the title shows.
      state.camera.x = 650 + Math.sin(state.time * 0.05) * 60;
      state.camera.y = 1150 + Math.cos(state.time * 0.04) * 40;
    }

    // Camera shake on damage.
    const jx = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 14 : 0;
    const jy = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 14 : 0;
    state.camera.x += jx;
    state.camera.y += jy;
    drawWorld(ctx, state, state.view, state.time);
    state.camera.x -= jx;
    state.camera.y -= jy;
    if (state.flash > 0) {
      ctx.fillStyle = `rgba(180, 140, 255, ${state.flash * 0.4})`;
      ctx.fillRect(0, 0, state.view.w, state.view.h);
    }
    syncHud(state);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

main();
