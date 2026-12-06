import { gameConfig } from '../../config/gameConfig';
import { buildField } from '../field';
import { collideBodies, stepWorld } from '../physics';
import type { Body, Segment, World } from '../types';

function body(partial: Partial<Body> = {}): Body {
  return {
    id: 0,
    kind: 'player',
    team: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: 34,
    invMass: 1,
    damping: 0,
    rollingFriction: 0,
    ...partial,
  };
}

function world(bodies: Body[], segments: Segment[], restitution: number): World {
  return { bodies, segments, settings: { restitution, maxBodySpeed: 1e9, restSpeed: 0 } };
}

function run(w: World, seconds: number, dt = 1 / 240) {
  for (let t = 0; t < seconds; t += dt) stepWorld(w, dt);
}

describe('walls', () => {
  it('send a disc straight back, scaled by the bounciness, and never move', () => {
    const wall: Segment = { kind: 'wall', ax: 500, ay: -1000, bx: 500, by: 1000, radius: 0 };
    const d = body({ x: 300, vx: 500 });
    const w = world([d], [wall], 0.8);
    run(w, 1);
    expect(d.vx).toBeCloseTo(-400, 6);
    expect(d.vy).toBeCloseTo(0, 6);
    expect(wall.ax).toBe(500);
    expect(d.x + d.radius).toBeLessThanOrEqual(500 + 1e-9);
  });

  it('use the same bounciness for any value', () => {
    for (const e of [0, 0.5, 1]) {
      const wall: Segment = { kind: 'wall', ax: 100, ay: -1000, bx: 100, by: 1000, radius: 0 };
      const d = body({ x: 0, vx: 300 });
      run(world([d], [wall], e), 1);
      expect(d.vx).toBeCloseTo(-300 * e, 6);
    }
  });
});

describe('disc hits ball', () => {
  it('keeps the disc moving forward slowly and sends the lighter ball off fast', () => {
    const e = gameConfig.BOUNCINESS;
    const mDisc = gameConfig.PLAYER.mass;
    const mBall = gameConfig.BALL.mass;
    const disc = body({ x: 0, vx: 1000, invMass: 1 / mDisc });
    const ball = body({ kind: 'ball', team: null, x: 49.9, radius: 16, invMass: 1 / mBall });

    collideBodies(disc, ball, e);

    const expectedDisc = ((mDisc - e * mBall) / (mDisc + mBall)) * 1000;
    const expectedBall = (((1 + e) * mDisc) / (mDisc + mBall)) * 1000;
    expect(disc.vx).toBeCloseTo(expectedDisc, 6);
    expect(ball.vx).toBeCloseTo(expectedBall, 6);
    expect(disc.vx).toBeGreaterThan(0); // not bounced back
    // Most of the disc's energy is gone.
    expect((disc.vx / 1000) ** 2).toBeLessThan(0.2);
    // Momentum is conserved.
    expect(mDisc * disc.vx + mBall * ball.vx).toBeCloseTo(mDisc * 1000, 6);
  });
});

describe('disc hits disc', () => {
  it('swaps speeds head-on when perfectly elastic', () => {
    const a = body({ x: 0, vx: 600 });
    const b = body({ id: 1, x: 67.9 });
    collideBodies(a, b, 1);
    expect(a.vx).toBeCloseTo(0, 6);
    expect(b.vx).toBeCloseTo(600, 6);
  });

  it('conserves momentum in a glancing hit and loses energy by the bounciness', () => {
    const a = body({ x: 0, y: 0, vx: 800, vy: 0 });
    const b = body({ id: 1, x: 60, y: 30 });
    collideBodies(a, b, 0.7);
    expect(a.vx + b.vx).toBeCloseTo(800, 6);
    expect(a.vy + b.vy).toBeCloseTo(0, 6);
    const before = 800 ** 2;
    const after = a.vx ** 2 + a.vy ** 2 + b.vx ** 2 + b.vy ** 2;
    expect(after).toBeLessThan(before);
  });
});

describe('posts', () => {
  const field = buildField(gameConfig.FIELD);
  const post = field.segments.find((s) => s.kind === 'post' && s.ax === field.goalLineX[0] && s.ay === field.postTopY)!;

  it('stop a fast ball hitting the tip head-on', () => {
    const ball = body({ kind: 'ball', radius: 16, x: 300, y: post.ay, vx: -2400 });
    const w = world([ball], [post], 0.9);
    let minX = Infinity;
    for (let i = 0; i < 240; i++) {
      stepWorld(w, 1 / 240);
      minX = Math.min(minX, ball.x);
    }
    expect(minX).toBeGreaterThanOrEqual(post.bx + post.radius + ball.radius - 1e-6);
    expect(ball.vx).toBeGreaterThan(0);
  });

  it('cannot be passed through from the side', () => {
    const x = (post.ax + post.bx) / 2;
    const ball = body({ kind: 'ball', radius: 16, x, y: post.ay - 200, vy: 2400 });
    const w = world([ball], [post], 0.9);
    let maxY = -Infinity;
    for (let i = 0; i < 240; i++) {
      stepWorld(w, 1 / 240);
      maxY = Math.max(maxY, ball.y);
    }
    expect(maxY).toBeLessThanOrEqual(post.ay - post.radius - ball.radius + 1e-6);
  });
});

describe('back of the net', () => {
  const field = buildField(gameConfig.FIELD);
  // The left net's back: the only upright net segment behind the left goal line.
  const back = field.segments.find((s) => s.kind === 'net' && s.ax === s.bx && s.ax < field.goalLineX[0])!;
  const y = (field.postTopY + field.postBottomY) / 2;

  it('soaks up a disc that runs into it', () => {
    const disc = body({ x: 200, y, vx: -1000 });
    run(world([disc], [back], gameConfig.BOUNCINESS), 1);
    expect(disc.vx).toBeCloseTo(1000 * gameConfig.FIELD.netBackDiscBounciness, 6);
    expect(gameConfig.FIELD.netBackDiscBounciness).toBeLessThan(gameConfig.BOUNCINESS);
  });

  it('still bounces the ball with the normal bounciness', () => {
    const ball = body({ kind: 'ball', team: null, radius: gameConfig.BALL.radius, x: 200, y, vx: -1000 });
    run(world([ball], [back], gameConfig.BOUNCINESS), 1);
    expect(ball.vx).toBeCloseTo(1000 * gameConfig.BOUNCINESS, 6);
  });
});

describe('friction', () => {
  it('brings everything to rest', () => {
    const d = body({ vx: 1400, damping: gameConfig.PLAYER.damping, rollingFriction: gameConfig.PLAYER.rollingFriction });
    const w = world([d], [], 0.9);
    w.settings.restSpeed = gameConfig.SIMULATION.restSpeed;
    run(w, 5);
    expect(d.vx).toBe(0);
    expect(d.vy).toBe(0);
  });
});
