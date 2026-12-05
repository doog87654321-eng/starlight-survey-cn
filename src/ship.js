// ship.js — the survey ship Kestrel: thrust, drift, fuel, hull and waypoint
// autopilot. The ship has inertia: thrust changes velocity, it never snaps
// to a direction, and every burn costs fuel. That is the game's central
// decision — a route is a fuel budget.
import { clamp, wrapAngle } from './rng.js';

export const SHIP_START_FUEL = 100;
export const SHIP_START_HULL = 100;
export const SHIP_THRUST = 240; // pixels per second squared at full thrust
export const SHIP_MAX_SPEED = 340;
export const SHIP_FUEL_BURN = 1.15; // fuel per second at full thrust
export const SHIP_RADIUS = 14;

export function createShip(home) {
  return {
    x: home.x + 70,
    y: home.y,
    vx: 0,
    vy: 0,
    angle: 0, // facing, radians; 0 is east
    thrusting: false,
    thrustPower: 0,
    fuel: SHIP_START_FUEL,
    hull: SHIP_START_HULL,
    waypoint: null, // {x, y} set by mouse click, or null
    alive: true,
  };
}

// Steer the ship for one step (dt seconds). `keys` holds the held movement
// keys; `waypoint` is the autopilot target, if one is set.
export function updateShip(ship, keys, dt) {
  if (!ship.alive) return;

  let ax = 0;
  let ay = 0;
  if (keys.up) ay -= 1;
  if (keys.down) ay += 1;
  if (keys.left) ax -= 1;
  if (keys.right) ax += 1;

  // Mouse waypoint autopilot: steer toward the point, ease off as we arrive.
  if ((ax === 0 && ay === 0) && ship.waypoint) {
    const dx = ship.waypoint.x - ship.x;
    const dy = ship.waypoint.y - ship.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 26) {
      ship.waypoint = null;
    } else {
      const power = clamp(dist / 220, 0.25, 1);
      ax = (dx / dist) * power;
      ay = (dy / dist) * power;
    }
  }

  const magnitude = Math.hypot(ax, ay);
  ship.thrusting = magnitude > 0.01 && ship.fuel > 0;
  if (ship.thrusting) {
    const nx = ax / magnitude;
    const ny = ay / magnitude;
    const power = Math.min(1, magnitude);
    ship.thrustPower = power;
    ship.vx += nx * SHIP_THRUST * power * dt;
    ship.vy += ny * SHIP_THRUST * power * dt;
    ship.angle = Math.atan2(ship.vy, ship.vx);
    ship.fuel = Math.max(0, ship.fuel - SHIP_FUEL_BURN * power * dt);
  } else {
    ship.thrustPower = 0;
  }

  // Gentle drag so the ship settles; drift never fully stops on its own.
  const drag = Math.pow(0.35, dt);
  ship.vx *= drag;
  ship.vy *= drag;

  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP_MAX_SPEED) {
    ship.vx = (ship.vx / speed) * SHIP_MAX_SPEED;
    ship.vy = (ship.vy / speed) * SHIP_MAX_SPEED;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
}

// Keep the ship inside the Reach; it bounces softly off the edge.
export function clampToWorld(ship, width, height) {
  const margin = 30;
  if (ship.x < margin) { ship.x = margin; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > width - margin) { ship.x = width - margin; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < margin) { ship.y = margin; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > height - margin) { ship.y = height - margin; ship.vy = -Math.abs(ship.vy) * 0.5; }
}

// Damage the hull; returns true if the ship was destroyed.
export function damageShip(ship, amount) {
  ship.hull = Math.max(0, ship.hull - amount);
  if (ship.hull <= 0) ship.alive = false;
  return !ship.alive;
}

// Refuel at a station: 1 credit buys 2 fuel, up to the tank's brim.
export function refuelShip(ship, credits, dt) {
  const rate = 14; // fuel per second while docked
  const want = Math.min(rate * dt, 100 - ship.fuel);
  if (want <= 0 || credits <= 0) return { fuelAdded: 0, creditsSpent: 0 };
  const affordable = Math.min(want, credits * 2);
  const spent = affordable / 2;
  ship.fuel += affordable;
  return { fuelAdded: affordable, creditsSpent: spent };
}

// Scoop fuel vapour from Emberline's clouds: slow, free, and only close in.
export function scoopFuel(ship, dt) {
  const gained = 6 * dt;
  const actual = Math.min(gained, 100 - ship.fuel);
  ship.fuel += actual;
  return actual;
}

// Turn the ship toward a target angle without snapping.
export function turnToward(ship, targetAngle, dt) {
  const diff = wrapAngle(targetAngle - ship.angle);
  const step = clamp(diff, -3.2 * dt, 3.2 * dt);
  ship.angle += step;
}
