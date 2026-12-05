// shots.js — staged scenes for the entry's screenshots. Each shot rebuilds
// the same seeded Reach and places the ship, the log and the HUD in a fixed
// state, then freezes time, so the screenshots are real renders of the
// game's own code and identical on every run.
import { formatClock } from './rng.js';

function makeLogEntry(clock, title, detail) {
  return { time: formatClock(clock), title, detail };
}

// Put the ship somewhere and aim the camera at it.
function placeShip(state, x, y, vx, vy, angle) {
  state.ship.x = x;
  state.ship.y = y;
  state.ship.vx = vx;
  state.ship.vy = vy;
  state.ship.angle = angle;
  state.camera.x = x;
  state.camera.y = y;
}

function chartPlanet(state, id) {
  const planet = state.world.planets.find((p) => p.id === id);
  if (planet) planet.charted = true;
}

export function stageShot(state, name) {
  const ship = state.ship;
  if (name === 'title') {
    state.mode = 'title';
    placeShip(state, 420, 1300, 0, 0, 0);
    state.camera.x = 650;
    state.camera.y = 1150;
    return 'title';
  }

  state.mode = 'playing';
  if (name === 'cruise') {
    placeShip(state, 700, 800, 90, -30, -0.32);
    ship.fuel = 82;
    ship.hull = 100;
    state.data = 120;
    state.credits = 40;
    state.clock = 96;
    chartPlanet(state, 'thessa');
    state.log.push(makeLogEntry(96, '泰萨结晶礁已勘测', '结晶礁——+120 勘测数据，+40 信用点。'));
    return 'cruise';
  }

  if (name === 'scan') {
    // Parked just inside Lumen's scan ring, scan two-thirds done.
    placeShip(state, 2150 - 150, 700 + 40, 0, 0, 0.3);
    ship.fuel = 64;
    ship.hull = 92;
    state.data = 270;
    state.credits = 100;
    state.clock = 244;
    chartPlanet(state, 'thessa');
    chartPlanet(state, 'varkesh');
    state.world.planets.find((p) => p.id === 'varkesh').revealed = false;
    state.scanner.active = true;
    state.scanner.target = state.world.planets.find((p) => p.id === 'lumen');
    state.scanner.progress = 0.62;
    state.log.push(makeLogEntry(96, '泰萨结晶礁已勘测', '结晶礁——+120 勘测数据，+40 信用点。'));
    state.log.push(makeLogEntry(210, '瓦尔凯什风暴荒漠已勘测', '风暴档案——+140 勘测数据，+50 信用点。燃料补给点：+35 燃料。'));
    return 'scan';
  }

  if (name === 'discovery') {
    placeShip(state, 3100 - 130, 500 + 60, 20, 10, 0.5);
    ship.fuel = 48;
    ship.hull = 88;
    state.data = 830;
    state.credits = 230;
    state.clock = 512;
    chartPlanet(state, 'thessa');
    chartPlanet(state, 'varkesh');
    chartPlanet(state, 'lumen');
    chartPlanet(state, 'emberline');
    for (const p of state.world.planets) p.revealed = true;
    state.world.wormhole.active = true;
    state.banner = {
      title: '空心方舟',
      sub: '+200 勘测数据 · +80 信用点——方舟已测绘整个星域',
      until: 99999,
    };
    state.log.push(makeLogEntry(96, '泰萨结晶礁已勘测', '结晶礁——+120 勘测数据，+40 信用点。'));
    state.log.push(makeLogEntry(210, '瓦尔凯什风暴荒漠已勘测', '风暴档案——+140 勘测数据，+50 信用点。燃料补给点：+35 燃料。'));
    state.log.push(makeLogEntry(368, '流明冰洋喷口已勘测', '喷口花园——+150 勘测数据，+60 信用点。'));
    state.log.push(makeLogEntry(512, '空心方舟已勘测', '废弃方舟——+200 勘测数据，+80 信用点。方舟已测绘整个星域。'));
    return 'discovery';
  }

  return null;
}
