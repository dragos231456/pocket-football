import type { Body, Contact, Segment, World } from './types';

/**
 * Advances the world by one fixed step of `dt` seconds.
 *
 * Every collision uses the same restitution (bounciness) `e` and the same
 * impulse formula along the contact normal:
 *
 *     j = -(1 + e) * (relative velocity · n) / (1/mA + 1/mB)
 *
 * Static segments have 1/m = 0. So a body bounces straight back off a wall
 * and the wall never moves. When a heavy disc hits the lighter ball, the
 * disc keeps a little forward speed and the ball takes the rest.
 *
 * The one exception: a segment with `discRestitution` (the back of each net)
 * uses that instead of `e` when a disc hits it.
 */
export function stepWorld(world: World, dt: number, contacts?: Contact[]): void {
  const { bodies, segments, settings } = world;

  for (const b of bodies) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
  }

  // Two passes settle clusters of touching bodies more cleanly.
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < bodies.length; i++) {
      for (let k = i + 1; k < bodies.length; k++) {
        collideBodies(bodies[i], bodies[k], settings.restitution, contacts);
      }
    }
    for (const b of bodies) {
      for (const s of segments) {
        collideSegment(b, s, settings.restitution, contacts);
      }
    }
  }

  for (const b of bodies) {
    applyFriction(b, dt, settings.restSpeed);
    clampSpeed(b, settings.maxBodySpeed);
  }
}

export function collideBodies(a: Body, b: Body, e: number, contacts?: Contact[]): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const rSum = a.radius + b.radius;
  const dist2 = dx * dx + dy * dy;
  if (dist2 >= rSum * rSum) return;

  const totalInv = a.invMass + b.invMass;
  if (totalInv === 0) return;

  const dist = Math.sqrt(dist2);
  const nx = dist > 1e-9 ? dx / dist : 1;
  const ny = dist > 1e-9 ? dy / dist : 0;

  // Separate the overlap, the lighter body moving more.
  const pen = rSum - dist;
  a.x -= nx * pen * (a.invMass / totalInv);
  a.y -= ny * pen * (a.invMass / totalInv);
  b.x += nx * pen * (b.invMass / totalInv);
  b.y += ny * pen * (b.invMass / totalInv);

  const vRel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (vRel >= 0) return; // already separating

  const j = (-(1 + e) * vRel) / totalInv;
  a.vx -= j * nx * a.invMass;
  a.vy -= j * ny * a.invMass;
  b.vx += j * nx * b.invMass;
  b.vy += j * ny * b.invMass;
  contacts?.push({ type: 'body', a, b, impulse: j });
}

export function collideSegment(b: Body, s: Segment, worldE: number, contacts?: Contact[]): void {
  const e = b.kind === 'player' ? (s.discRestitution ?? worldE) : worldE;
  const ex = s.bx - s.ax;
  const ey = s.by - s.ay;
  const len2 = ex * ex + ey * ey;
  let t = len2 > 0 ? ((b.x - s.ax) * ex + (b.y - s.ay) * ey) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = s.ax + ex * t;
  const cy = s.ay + ey * t;

  const dx = b.x - cx;
  const dy = b.y - cy;
  const reach = b.radius + s.radius;
  const dist2 = dx * dx + dy * dy;
  if (dist2 >= reach * reach) return;

  const dist = Math.sqrt(dist2);
  let nx: number;
  let ny: number;
  if (dist > 1e-9) {
    nx = dx / dist;
    ny = dy / dist;
  } else {
    // Centre exactly on the segment: push out along the segment's normal.
    const len = Math.sqrt(len2) || 1;
    nx = -ey / len;
    ny = ex / len;
  }

  const pen = reach - dist;
  b.x += nx * pen;
  b.y += ny * pen;

  const vn = b.vx * nx + b.vy * ny;
  if (vn >= 0) return;

  b.vx -= (1 + e) * vn * nx;
  b.vy -= (1 + e) * vn * ny;
  const impulse = b.invMass > 0 ? (-(1 + e) * vn) / b.invMass : 0;
  contacts?.push({ type: 'static', body: b, segment: s, impulse });
}

function applyFriction(b: Body, dt: number, restSpeed: number): void {
  const speed = Math.hypot(b.vx, b.vy);
  if (speed === 0) return;
  const next = speed * Math.exp(-b.damping * dt) - b.rollingFriction * dt;
  if (next <= restSpeed) {
    b.vx = 0;
    b.vy = 0;
    return;
  }
  const k = next / speed;
  b.vx *= k;
  b.vy *= k;
}

function clampSpeed(b: Body, max: number): void {
  const speed = Math.hypot(b.vx, b.vy);
  if (speed > max) {
    const k = max / speed;
    b.vx *= k;
    b.vy *= k;
  }
}

/**
 * How far something launched at `speed` rolls on open ground before the
 * friction in `applyFriction` stops it: dv/dt = -damping * v - rollingFriction.
 */
export function rollDistance(speed: number, damping: number, rollingFriction: number): number {
  if (damping <= 0) return rollingFriction > 0 ? (speed * speed) / (2 * rollingFriction) : Infinity;
  if (rollingFriction <= 0) return speed / damping;
  const c = rollingFriction / damping;
  return speed / damping - (c / damping) * Math.log(1 + speed / c);
}

/** The launch speed that rolls `distance` on open ground (the inverse of rollDistance). */
export function speedToRoll(distance: number, damping: number, rollingFriction: number): number {
  let lo = 0;
  let hi = 1;
  while (rollDistance(hi, damping, rollingFriction) < distance && hi < 1e7) hi *= 2;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (rollDistance(mid, damping, rollingFriction) < distance) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export function isAtRest(world: World): boolean {
  return world.bodies.every((b) => b.vx === 0 && b.vy === 0);
}
