// scan.js — scanning: hold still near a world, read it, log what you find.
// A scan takes a few seconds and only counts while you stay in range; drift
// out and the progress bleeds away. A finished scan is a discovery: survey
// data, credits, a log entry, and sometimes a change to the map itself.
import { planetInScanRange } from './world.js';

export const SCAN_TIME = 2.5; // seconds of steady lock to finish a scan

export function createScanner() {
  return {
    target: null, // planet being scanned
    progress: 0, // 0..1
    active: false,
  };
}

// One step of the scanner. Returns an event object when something happens:
// { type: 'locked', planet }, { type: 'complete', planet, discovery },
// { type: 'lost', planet }, or null.
export function updateScanner(scanner, world, ship, wantScan, dt) {
  const inRange = planetInScanRange(world, ship.x, ship.y);

  if (!wantScan || !inRange || !ship.alive) {
    if (scanner.active) {
      const lost = scanner.target;
      scanner.active = false;
      scanner.target = null;
      scanner.progress = 0;
      return { type: 'lost', planet: lost };
    }
    return null;
  }

  if (!scanner.active || scanner.target !== inRange) {
    scanner.active = true;
    scanner.target = inRange;
    scanner.progress = 0;
    return { type: 'locked', planet: inRange };
  }

  scanner.progress += dt / SCAN_TIME;
  if (scanner.progress >= 1) {
    const planet = scanner.target;
    const discovery = world.discoveries[planet.id];
    planet.charted = true;
    scanner.active = false;
    scanner.target = null;
    scanner.progress = 0;
    return { type: 'complete', planet, discovery };
  }
  return null;
}

// Apply a discovery's reward and map effect. Returns a note for the log.
export function applyDiscovery(world, state, planet, discovery) {
  state.data += discovery.data;
  state.credits += discovery.credits;
  if (discovery.effect === 'fuel') {
    state.ship.fuel = Math.min(100, state.ship.fuel + 35);
    return '回收燃料补给点：+35 燃料。';
  }
  if (discovery.effect === 'reveal') {
    for (const p of world.planets) p.revealed = true;
    return '方舟已测绘整个星域：所有地点都出现在你的地图上。';
  }
  if (discovery.effect === 'wormhole') {
    world.wormhole.active = true;
    return '虫洞门已开启：从子午线一侧通往最东边。';
  }
  return null;
}

// A log entry: mission time, title and detail.
export function logEntry(clock, title, detail) {
  return { time: clock, title, detail };
}
