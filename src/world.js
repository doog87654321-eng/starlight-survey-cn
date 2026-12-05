// world.js — the Reach: one fixed star map, built from a seed.
// Planets, stations, asteroid fields, the wormhole gates and every discovery
// live here. Nothing in this file reads the network or the clock; the same
// seed always builds the same Reach.
import { makeRng } from './rng.js';

export const WORLD_WIDTH = 3600;
export const WORLD_HEIGHT = 2600;

// Discovery text for each world. `effect` is what the discovery changes:
// none, fuel (a buried cache), reveal (chart every site), wormhole (open the gates).
const DISCOVERIES = {
  thessa: {
    title: '泰萨结晶礁',
    text: '数公里高的水晶尖塔从浅滩中生长。它们以 41 赫兹嗡鸣——和当年的老探测器唱的是同一个音符。',
    data: 120,
    credits: 40,
    effect: 'none',
  },
  varkesh: {
    title: '瓦尔凯什风暴档案',
    text: '闪电在沙漠玻璃上刻下纹路。沙丘之下：一个埋藏的燃料补给点，留给一支再也没能回家的勘测队。',
    data: 140,
    credits: 50,
    effect: 'fuel',
  },
  lumen: {
    title: '流明喷口花园',
    text: '温暖的喷口在冰架下绽放。有什么东西在黑暗中进行光合作用，而且一点也不怕生。',
    data: 150,
    credits: 60,
    effect: 'none',
  },
  emberline: {
    title: '烬线熔炉流',
    text: '熔融金属的河流在地表交织。云层里满是燃料蒸汽——小心采集。',
    data: 160,
    credits: 60,
    effect: 'none',
  },
  ark: {
    title: '空心方舟',
    text: '一艘废弃的方舟，沉寂了三个世纪。它的航图室还能用——而且已经替你把整个星域都测绘好了。',
    data: 200,
    credits: 80,
    effect: 'reveal',
  },
  whisper: {
    title: '低语异石碑',
    text: '一块不在任何航图上的黑色石板。它用一组坐标回应你的扫描：一个虫洞，开着，等着你。',
    data: 220,
    credits: 100,
    effect: 'wormhole',
  },
};

function buildPlanets() {
  return [
    {
      id: 'thessa', name: '泰萨结晶礁 (Thessa)', kind: 'planet',
      x: 950, y: 900, radius: 46, scanRange: 190,
      palette: ['#7fe7d4', '#2fae97', '#0e5f56'],
      ring: true, ringColor: 'rgba(127, 231, 212, 0.45)',
      detail: 'crystal', charted: false,
    },
    {
      id: 'varkesh', name: '瓦尔凯什风暴荒漠 (Varkesh)', kind: 'planet',
      x: 1500, y: 1750, radius: 58, scanRange: 210,
      palette: ['#ffb36b', '#d97b2f', '#7a3c14'],
      ring: false, detail: 'storm', charted: false,
    },
    {
      id: 'lumen', name: '流明冰洋喷口 (Lumen)', kind: 'planet',
      x: 2150, y: 700, radius: 42, scanRange: 185,
      palette: ['#cfeaff', '#7fb8e8', '#2e5f8f'],
      ring: false, detail: 'ice', charted: false,
    },
    {
      id: 'emberline', name: '烬线火山熔炉 (Emberline)', kind: 'planet',
      x: 2700, y: 1600, radius: 70, scanRange: 230,
      palette: ['#ff9d5c', '#e2543e', '#5c1a12'],
      ring: false, detail: 'lava', scoop: true, charted: false,
    },
    {
      id: 'ark', name: '空心方舟 (Hollow Ark)', kind: 'station-derelict',
      x: 3100, y: 500, radius: 30, scanRange: 170,
      palette: ['#c9c2d6', '#7d7391', '#3d3550'],
      ring: false, detail: 'ark', charted: false,
    },
    {
      id: 'whisper', name: '低语异石碑 (Whisper)', kind: 'anomaly',
      x: 3250, y: 2100, radius: 26, scanRange: 170,
      palette: ['#d9b8ff', '#8a5cf6', '#2e1a5e'],
      ring: false, detail: 'monolith', charted: false,
    },
  ];
}

function buildStations() {
  return [
    {
      id: 'meridian', name: '子午线之门 (Meridian Gate)', kind: 'station',
      x: 300, y: 1300, radius: 34, dockRange: 130, home: true,
    },
    {
      id: 'halcyon', name: '哈尔西恩中转站 (Waypoint Halcyon)', kind: 'station',
      x: 1900, y: 1250, radius: 30, dockRange: 120, home: false,
    },
  ];
}

function buildAsteroidFields(rng) {
  const fields = [
    { x: 1300, y: 1200, spread: 260, count: 14 },
    { x: 2400, y: 1100, spread: 220, count: 12 },
    { x: 3000, y: 1500, spread: 200, count: 10 },
  ];
  const rocks = [];
  for (const field of fields) {
    for (let i = 0; i < field.count; i++) {
      const angle = rng.range(0, Math.PI * 2);
      const dist = rng.range(40, field.spread);
      rocks.push({
        x: field.x + Math.cos(angle) * dist,
        y: field.y + Math.sin(angle) * dist,
        radius: rng.range(10, 26),
        spin: rng.range(-0.4, 0.4),
        rotation: rng.range(0, Math.PI * 2),
        craters: Math.floor(rng.range(2, 5)),
        seed: rng.int(1, 99999),
      });
    }
  }
  return rocks;
}

function buildStarfield(rng) {
  const layers = [];
  for (let layer = 0; layer < 3; layer++) {
    const stars = [];
    const count = [260, 170, 100][layer];
    for (let i = 0; i < count; i++) {
      stars.push({
        x: rng.range(0, WORLD_WIDTH),
        y: rng.range(0, WORLD_HEIGHT),
        size: rng.range(0.6, 1.4 + layer * 0.5),
        twinkle: rng.range(0, Math.PI * 2),
        warm: rng.chance(0.25),
      });
    }
    layers.push({ depth: [0.25, 0.5, 0.85][layer], stars });
  }
  const nebulae = [];
  const nebulaColors = [
    'rgba(90, 60, 160, 0.10)',
    'rgba(30, 120, 140, 0.09)',
    'rgba(160, 70, 90, 0.08)',
    'rgba(60, 90, 180, 0.09)',
  ];
  for (let i = 0; i < 7; i++) {
    nebulae.push({
      x: rng.range(200, WORLD_WIDTH - 200),
      y: rng.range(200, WORLD_HEIGHT - 200),
      radius: rng.range(220, 480),
      color: nebulaColors[i % nebulaColors.length],
    });
  }
  return { layers, nebulae };
}

// Build the whole Reach from one seed.
export function buildWorld(seed) {
  const rng = makeRng(seed);
  const planets = buildPlanets();
  return {
    seed,
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
    planets,
    stations: buildStations(),
    asteroids: buildAsteroidFields(rng),
    starfield: buildStarfield(rng),
    wormhole: {
      active: false,
      gateA: { x: 800, y: 2100, radius: 42 },
      gateB: { x: 3150, y: 1250, radius: 42 },
    },
    // Discovery text by planet id.
    discoveries: DISCOVERIES,
    chartedCount() {
      return planets.filter((p) => p.charted).length;
    },
  };
}

// The planet (or site) closest to a point, within its scan range, if any.
export function planetInScanRange(world, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const planet of world.planets) {
    if (planet.charted) continue;
    const d = Math.hypot(planet.x - x, planet.y - y) - planet.radius;
    if (d < planet.scanRange && d < bestDist) {
      best = planet;
      bestDist = d;
    }
  }
  return best;
}

// The station whose dock ring contains a point, if any.
export function stationInDockRange(world, x, y) {
  for (const station of world.stations) {
    if (Math.hypot(station.x - x, station.y - y) < station.dockRange) return station;
  }
  return null;
}
