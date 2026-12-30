import { gameConfig, type GameConfig } from '../../config/gameConfig';
import {
  BALL_ID,
  canShoot,
  createMatch,
  goalScoredBy,
  kickoffPositions,
  shoot,
  swipePower,
  shotRoll,
  shotSpeed,
  shotVelocity,
  tick,
  type MatchEvent,
  type MatchState,
} from '../match';
import { isAtRest, stepWorld } from '../physics';

const FRAME = 1 / 60;

function runUntil(state: MatchState, done: (s: MatchState) => boolean, maxSeconds = 30): MatchEvent[] {
  const all: MatchEvent[] = [];
  for (let t = 0; t < maxSeconds && !done(state); t += FRAME) all.push(...tick(state, FRAME));
  return all;
}

/** Puts the ball in front of a goal and rolls it in. `goal` 0 = left net. */
function rollBallIntoGoal(state: MatchState, goal: 0 | 1, speed = 900) {
  const { ball, field } = state;
  const line = field.goalLineX[goal];
  ball.x = goal === 0 ? line + 20 : line - 20;
  ball.y = field.height / 2;
  ball.vx = goal === 0 ? -speed : speed;
  ball.vy = 0;
}

describe('field', () => {
  it('fits both goals inside the pitch, between the end walls and the goal lines', () => {
    const m = createMatch({ mode: 'goals', goalTarget: 3 }, 1234);
    const { field } = m;
    expect(field.width).toBe(1234);
    expect(field.goalLineX).toEqual([gameConfig.FIELD.goalDepth, 1234 - gameConfig.FIELD.goalDepth]);
    for (const s of field.segments) {
      for (const x of [s.ax, s.bx]) {
        expect(x - s.radius).toBeGreaterThanOrEqual(0);
        expect(x + s.radius).toBeLessThanOrEqual(field.width);
      }
    }
  });

  it('leaves room to score between two discs parked against the posts', () => {
    const { PLAYER, BALL, FIELD } = gameConfig;
    expect(FIELD.goalWidth - 4 * PLAYER.radius).toBeGreaterThan(1.4 * 2 * BALL.radius);

    const m = createMatch({ mode: 'goals', goalTarget: 3 });
    const [top, bottom] = m.world.bodies;
    top.x = bottom.x = m.field.goalLineX[0];
    top.y = m.field.height / 2 - FIELD.goalWidth / 2 + PLAYER.radius;
    bottom.y = m.field.height / 2 + FIELD.goalWidth / 2 - PLAYER.radius;
    rollBallIntoGoal(m, 0);
    m.ball.x = m.field.goalLineX[0] + 200;
    runUntil(m, (s) => s.phase === 'goal', 3);
    expect(m.score).toEqual([0, 1]);
  });

  it('does not count a ball beside the net, behind the goal line, as a goal', () => {
    const m = createMatch({ mode: 'goals', goalTarget: 3 });
    m.ball.x = m.field.goalLineX[0] / 2;
    m.ball.y = m.field.postTopY - 60;
    expect(goalScoredBy(m)).toBeNull();
    m.ball.x = (m.field.goalLineX[1] + m.field.width) / 2;
    m.ball.y = m.field.postBottomY + 60;
    expect(goalScoredBy(m)).toBeNull();
  });
});

describe('kickoff', () => {
  it('lines each team up as a triangle: two defenders back, one attacker by the ball', () => {
    const m = createMatch({ mode: 'goals', goalTarget: 3 });
    const pos = kickoffPositions(m.field);
    const ball = pos[BALL_ID];
    expect(ball).toEqual({ x: m.field.width / 2, y: m.field.height / 2 });

    for (const team of [0, 1]) {
      const [d1, d2, attacker] = pos.slice(team * 3, team * 3 + 3);
      expect(d1.x).toBe(d2.x);
      expect(d1.y).toBeLessThan(attacker.y);
      expect(d2.y).toBeGreaterThan(attacker.y);
      // Defenders are nearer their own goal than the attacker.
      const ownGoalX = m.field.goalLineX[team];
      expect(Math.abs(d1.x - ownGoalX)).toBeLessThan(Math.abs(attacker.x - ownGoalX));
      // The attacker is close to the ball but not touching it.
      const gap = Math.hypot(attacker.x - ball.x, attacker.y - ball.y);
      expect(gap).toBeGreaterThan(gameConfig.PLAYER.radius + gameConfig.BALL.radius);
      expect(gap).toBeLessThan(150);
    }
  });

  it('starts with no overlaps', () => {
    const m = createMatch({ mode: 'goals', goalTarget: 3 });
    const bodies = m.world.bodies;
    for (let i = 0; i < bodies.length; i++) {
      for (let k = i + 1; k < bodies.length; k++) {
        const d = Math.hypot(bodies[i].x - bodies[k].x, bodies[i].y - bodies[k].y);
        expect(d).toBeGreaterThan(bodies[i].radius + bodies[k].radius);
      }
    }
  });
});

describe('shooting', () => {
  it('launches towards the aim point, however far away it is, capped at full power', () => {
    const m = createMatch({ mode: 'goals', goalTarget: 3 });
    const v = shotVelocity(m, 30, 40, 1)!;
    expect(v.vx).toBeCloseTo(shotSpeed(m, 1) * 0.6);
    expect(v.vy).toBeCloseTo(shotSpeed(m, 1) * 0.8);
    const far = shotVelocity(m, 300, 400, 1)!;
    expect(far.vx).toBeCloseTo(v.vx);
    expect(far.vy).toBeCloseTo(v.vy);
    expect(shotVelocity(m, -1000, 0, 5)!.vx).toBeCloseTo(-shotSpeed(m, 1));
    // Lifted on the disc's centre: no direction to go in.
    expect(shotVelocity(m, 3, 3, 1)).toBeNull();
  });

  it('turns the swipe speed into power smoothly, from 0 at minSwipeSpeed to 1 at maxSwipeSpeed, with no steps', () => {
    const { minSwipeSpeed, maxSwipeSpeed } = gameConfig.SHOT;
    const W = gameConfig.FIELD.width;
    expect(swipePower(0, 0, W)).toBe(0);
    expect(swipePower(0, W / 2, W)).toBe(swipePower(minSwipeSpeed, W / 2, W)); // slow: length alone
    expect(swipePower(minSwipeSpeed, 0, W)).toBe(0);
    expect(swipePower((minSwipeSpeed + maxSwipeSpeed) / 2, 0, W)).toBeCloseTo(0.5);
    expect(swipePower(maxSwipeSpeed, 0, W)).toBe(1);
    expect(swipePower(maxSwipeSpeed * 3, 0, W)).toBe(1);
    // Every bit faster is a bit more power.
    let last = -1;
    for (let speed = minSwipeSpeed; speed <= maxSwipeSpeed; speed += 5) {
      const p = swipePower(speed, 0, W)!;
      expect(p).toBeGreaterThan(last);
      last = p;
    }
  });

  it('adds power for a longer swipe, measured in pitch lengths', () => {
    const { minSwipeSpeed, fullPowerSwipeLength } = gameConfig.SHOT;
    for (const W of [gameConfig.FIELD.minWidth, gameConfig.FIELD.maxWidth]) {
      expect(swipePower(minSwipeSpeed, fullPowerSwipeLength * W, W)).toBeCloseTo(1);
      expect(swipePower(minSwipeSpeed, (fullPowerSwipeLength * W) / 2, W)).toBeCloseTo(0.5);
      expect(swipePower(minSwipeSpeed, W * 5, W)).toBe(1);
      // Every bit longer is a bit more power, at the same speed.
      let last = -1;
      for (let len = 0; len <= fullPowerSwipeLength * W; len += 5) {
        const p = swipePower(minSwipeSpeed, len, W)!;
        expect(p).toBeGreaterThan(last);
        last = p;
      }
    }
  });

  it('an ordinary swipe across half the pitch sends the ball over a pitch length', () => {
    for (const W of [gameConfig.FIELD.minWidth, gameConfig.FIELD.width, gameConfig.FIELD.maxWidth]) {
      const m = createMatch({ mode: 'goals', goalTarget: 3 }, W);
      // Half the pitch in about a quarter of a second, slowing a little towards the end.
      const power = swipePower(1500, W / 2, W)!;
      expect(power).toBeGreaterThan(0.5);
      expect(power).toBeLessThan(0.8); // still room for a harder shot
      // The disc runs straight into the ball, with nothing else in the way.
      const disc = { ...m.world.bodies[0], x: 0, y: 0, vx: shotSpeed(m, power), vy: 0 };
      const ball = { ...m.ball, x: disc.radius + m.ball.radius + 1, y: 0, vx: 0, vy: 0 };
      const open = { bodies: [disc, ball], segments: [], settings: m.world.settings };
      const start = ball.x;
      for (let t = 0; t < 20 && !isAtRest(open); t += gameConfig.SIMULATION.substep) {
        stepWorld(open, gameConfig.SIMULATION.substep);
      }
      expect(ball.x - start).toBeGreaterThan(W);
    }
  });

  it('scales every shot by SHOT.speedScale', () => {
    const m = createMatch({ mode: 'goals', goalTarget: 3 }, gameConfig.FIELD.width);
    const unscaled = createMatch({ mode: 'goals', goalTarget: 3 }, gameConfig.FIELD.width, {
      ...gameConfig,
      SHOT: { ...gameConfig.SHOT, speedScale: 1 },
    } as unknown as GameConfig);
    for (const p of [0, 0.3, 1]) {
      expect(shotSpeed(m, p)).toBeCloseTo(shotSpeed(unscaled, p) * gameConfig.SHOT.speedScale);
    }
  });

  it('rolls from minRoll to maxRoll pitch lengths on open grass (before speedScale), smoothly in between', () => {
    const { minRoll, maxRoll, curve, speedScale } = gameConfig.SHOT;
    const powers = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];
    for (const width of [gameConfig.FIELD.minWidth, gameConfig.FIELD.width, gameConfig.FIELD.maxWidth]) {
      const m = createMatch({ mode: 'goals', goalTarget: 3 }, width);
      expect(shotRoll(0, width) / width).toBeCloseTo(minRoll);
      expect(shotRoll(1, width) / width).toBeCloseTo(maxRoll);
      const speeds = powers.map((p) => shotSpeed(m, p));
      speeds.forEach((speed, i) => {
        // Same disc and physics settings, but no walls or anything else in the way.
        const disc = { ...m.world.bodies[0], x: 0, y: 0, vx: speed / speedScale, vy: 0 };
        const open = { bodies: [disc], segments: [], settings: m.world.settings };
        for (let t = 0; t < 20 && disc.vx > 0; t += gameConfig.SIMULATION.substep) {
          stepWorld(open, gameConfig.SIMULATION.substep);
        }
        expect(disc.x / width).toBeCloseTo(minRoll + (maxRoll - minRoll) * powers[i] ** curve, 1);
      });
      // More power is always faster, and even the hardest is not clipped by the speed limit.
      speeds.slice(1).forEach((s, i) => expect(s).toBeGreaterThan(speeds[i]));
      expect(speeds.at(-1)!).toBeLessThan(gameConfig.SIMULATION.maxBodySpeed);
    }
  });

  it('only lets the team on turn shoot, and never the ball', () => {
    const m = createMatch({ mode: 'goals', goalTarget: 3 });
    expect(shoot(m, 3, 100, 0, 0.5)).toBe(false); // team 1 disc on team 0's turn
    expect(shoot(m, BALL_ID, 100, 0, 0.5)).toBe(false);
    expect(shoot(m, 0, 100, 0, 0.5)).toBe(true);
    expect(shoot(m, 1, 100, 0, 0.5)).toBe(false); // team 0 has had its go
  });

  it('passes the turn the moment the shot is taken, while things are still moving', () => {
    const m = createMatch({ mode: 'goals', goalTarget: 3 });
    shoot(m, 0, 0, -60, 0.2); // defender shot gently upwards
    expect(m.turn).toBe(1);
    const events = tick(m, FRAME);
    expect(events).toContainEqual({ type: 'turn', team: 1 });
    expect(isAtRest(m.world)).toBe(false);

    // Team 1 answers straight away, and then it is team 0's turn again.
    expect(shoot(m, 4, 0, 60, 0.2)).toBe(true);
    expect(m.turn).toBe(0);
    expect(isAtRest(m.world)).toBe(false);
  });

  it('lets a disc that is still rolling be shot again', () => {
    const m = createMatch({ mode: 'goals', goalTarget: 3 });
    shoot(m, 0, 0, -60, 0.2);
    shoot(m, 3, 0, -60, 0.2);
    tick(m, FRAME);
    const disc = m.world.bodies[0];
    expect(disc.vy).not.toBe(0);
    expect(canShoot(m, disc)).toBe(true);
    expect(shoot(m, 0, 0, 100, 0.4)).toBe(true);
    expect(disc.vy).toBeGreaterThan(0); // the new shot replaces the old motion
  });

  it('lets the defending team intercept a slow ball heading for goal', () => {
    // Team 1 has just shot: the ball is trickling towards team 0's goal, and
    // it is already team 0's turn.
    const setup = () => {
      const m = createMatch({ mode: 'goals', goalTarget: 3 });
      rollBallIntoGoal(m, 0, 560);
      m.ball.x += 370;
      // A team 0 defender waiting off to the side, out of the ball's path.
      const defender = m.world.bodies[0];
      defender.x = m.ball.x - 250;
      defender.y = m.ball.y - 150;
      return m;
    };
    const goals = (events: MatchEvent[]) => events.filter((e) => e.type === 'goal').length;

    // Left alone, it goes in.
    const unblocked = setup();
    expect(goals(runUntil(unblocked, (s) => s.phase !== 'play', 10))).toBe(1);

    // Team 0 doesn't wait for it to stop: the defender goes straight at it.
    const blocked = setup();
    const d = blocked.world.bodies[0];
    const aimX = blocked.ball.x - 100 - d.x;
    const aimY = blocked.ball.y - d.y;
    expect(shoot(blocked, 0, aimX, aimY, 1)).toBe(true);
    expect(goals(runUntil(blocked, (s) => isAtRest(s.world), 10))).toBe(0);
    expect(blocked.score).toEqual([0, 0]);
  });
});

describe('goals', () => {
  it('counts a ball fully inside the left net for team 1, then the conceding team kicks off', () => {
    const m = createMatch({ mode: 'goals', goalTarget: 3 });
    rollBallIntoGoal(m, 0);
    const events = runUntil(m, (s) => s.phase === 'goal');
    expect(events).toContainEqual({ type: 'goal', team: 1 });
    expect(m.score).toEqual([0, 1]);

    const after = runUntil(m, (s) => s.phase === 'play');
    expect(after).toContainEqual({ type: 'kickoff', team: 0 });
    expect(m.turn).toBe(0);
    expect(m.ball.x).toBe(m.field.width / 2);
  });

  it('keeps the ball in the net during the celebration', () => {
    const m = createMatch({ mode: 'goals', goalTarget: 3 });
    rollBallIntoGoal(m, 0);
    m.ball.vx = -2400; // a rocket that would otherwise bounce straight back out
    runUntil(m, (s) => s.phase === 'goal');
    let maxX = -Infinity;
    runUntil(m, (s) => {
      if (s.phase === 'goal') maxX = Math.max(maxX, s.ball.x);
      return s.phase !== 'goal';
    });
    expect(maxX + m.ball.radius).toBeLessThan(m.field.goalLineX[0]);
  });

  it('lets a disc park in its own goal: driven into the back of the net at full power, it stays in the mouth', () => {
    /**
     * Drives a disc straight back into its own net at full power. Returns how
     * far its back edge gets in front of the goal line as it bounces back out
     * (negative: it never fully leaves the goal mouth).
     */
    const bounceOut = (netBackDiscBounciness: number) => {
      const config = { ...gameConfig, FIELD: { ...gameConfig.FIELD, netBackDiscBounciness } } as GameConfig;
      const m = createMatch({ mode: 'goals', goalTarget: 3 }, gameConfig.FIELD.width, config);
      const disc = m.world.bodies[0];
      disc.x = m.field.goalLineX[0] + 200;
      disc.y = m.field.height / 2;
      expect(shoot(m, 0, -200, 0, 1)).toBe(true);
      let furthest = -Infinity;
      runUntil(
        m,
        (s) => {
          if (disc.vx > 0) furthest = Math.max(furthest, disc.x);
          return isAtRest(s.world);
        },
        10,
      );
      return furthest - disc.radius - m.field.goalLineX[0];
    };
    // The soft back of the net holds it in the goal mouth...
    expect(bounceOut(gameConfig.FIELD.netBackDiscBounciness)).toBeLessThan(0);
    // ...where a back as bouncy as everything else would send it straight back out.
    expect(bounceOut(gameConfig.BOUNCINESS)).toBeGreaterThan(200);
  });

  it('counts the right net for team 0', () => {
    const m = createMatch({ mode: 'goals', goalTarget: 3 });
    m.turn = 1;
    rollBallIntoGoal(m, 1);
    runUntil(m, (s) => s.phase === 'goal');
    expect(m.score).toEqual([1, 0]);
  });
});

describe('end of match', () => {
  it('first to N goals wins', () => {
    const m = createMatch({ mode: 'goals', goalTarget: 2 });
    rollBallIntoGoal(m, 1);
    runUntil(m, (s) => s.phase === 'goal');
    runUntil(m, (s) => s.phase === 'play');
    rollBallIntoGoal(m, 1);
    const events = runUntil(m, (s) => s.phase === 'finished');
    expect(m.score).toEqual([2, 0]);
    expect(m.winner).toBe(0);
    expect(events).toContainEqual({ type: 'finished', winner: 0 });
  });

  it('timed match: the team ahead when time runs out wins', () => {
    const m = createMatch({ mode: 'time', seconds: 5 });
    m.score = [0, 1];
    runUntil(m, (s) => s.phase === 'finished', 10);
    expect(m.winner).toBe(1);
    expect(m.clock).toBe(0);
  });

  it('timed match: a draw goes to golden goal, and the next goal wins', () => {
    const m = createMatch({ mode: 'time', seconds: 2 });
    const events = runUntil(m, (s) => s.goldenGoal, 5);
    expect(events).toContainEqual({ type: 'goldenGoal' });
    expect(m.phase).toBe('play');

    rollBallIntoGoal(m, 0);
    runUntil(m, (s) => s.phase === 'finished');
    expect(m.winner).toBe(1);
  });

  it('timed match: no shots after time is up, but a ball still rolling in counts', () => {
    const m = createMatch({ mode: 'time', seconds: 1 });
    runUntil(m, (s) => s.clock <= 0 || s.phase !== 'play', 2);
    // Time ran out with nothing moving and the score level: golden goal.
    expect(m.goldenGoal).toBe(true);

    const late = createMatch({ mode: 'time', seconds: 1 });
    late.clock = FRAME / 2;
    rollBallIntoGoal(late, 1, 500);
    late.ball.x -= 150; // still a little way out when the clock hits zero
    tick(late, FRAME);
    expect(late.clock).toBe(0);
    expect(late.phase).toBe('play');
    expect(canShoot(late, late.world.bodies[late.turn * 3])).toBe(false);
    expect(shoot(late, late.turn * 3, 100, 0, 0.5)).toBe(false);

    const events = runUntil(late, (s) => s.phase === 'finished', 10);
    expect(events).toContainEqual({ type: 'goal', team: 0 });
    expect(late.winner).toBe(0);
  });

  it('timed match: the clock pauses during the goal celebration', () => {
    const m = createMatch({ mode: 'time', seconds: 60 });
    rollBallIntoGoal(m, 0);
    runUntil(m, (s) => s.phase === 'goal');
    const clockAtGoal = m.clock;
    runUntil(m, (s) => s.phase === 'play');
    expect(m.clock).toBeCloseTo(clockAtGoal, 6);
  });
});
