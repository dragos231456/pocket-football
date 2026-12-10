import { gameConfig, type GameConfig } from '../config/gameConfig';
import { buildField, type Field } from './field';
import { isAtRest, speedToRoll, stepWorld } from './physics';
import type { Body, Contact, TeamIndex, World } from './types';

export type MatchRules = { mode: 'goals'; goalTarget: number } | { mode: 'time'; seconds: number };

/**
 * play: the team on turn may shoot, even while things are still rolling.
 * goal: celebrating, nobody may shoot.
 */
export type Phase = 'play' | 'goal' | 'finished';

export type MatchState = {
  config: GameConfig;
  rules: MatchRules;
  field: Field;
  world: World;
  ball: Body;
  score: [number, number];
  /**
   * Team whose turn it is. The turn passes the moment a shot is taken, so the
   * other team can answer while the ball is still rolling.
   */
  turn: TeamIndex;
  phase: Phase;
  /** Seconds spent in the current phase. */
  phaseTime: number;
  /** Time mode: seconds left. Goals mode: seconds played. */
  clock: number;
  goldenGoal: boolean;
  lastScorer: TeamIndex | null;
  winner: TeamIndex | null;
  /** Unsimulated time carried to the next tick. */
  accumulator: number;
  /** Events raised by `shoot`, handed out by the next `tick`. */
  pending: MatchEvent[];
};

export type MatchEvent =
  | { type: 'hit'; kind: 'ball' | 'player' | 'wall' | 'post' | 'net'; impulse: number }
  | { type: 'goal'; team: TeamIndex }
  | { type: 'kickoff'; team: TeamIndex }
  | { type: 'turn'; team: TeamIndex }
  | { type: 'goldenGoal' }
  | { type: 'finished'; winner: TeamIndex };

export const BALL_ID = 6;

/**
 * Team 0 defends the left goal; team 1 the right goal. `fieldWidth` is the
 * pitch width in world units (see FIELD in the game config).
 */
export function createMatch(
  rules: MatchRules,
  fieldWidth: number = gameConfig.FIELD.width,
  config: GameConfig = gameConfig,
): MatchState {
  const field = buildField({ ...config.FIELD, width: fieldWidth });
  const bodies: Body[] = [];
  for (let i = 0; i < 6; i++) {
    bodies.push(makeBody(i, 'player', i < 3 ? 0 : 1, config));
  }
  const ball = makeBody(BALL_ID, 'ball', null, config);
  bodies.push(ball);

  const state: MatchState = {
    config,
    rules,
    field,
    world: {
      bodies,
      segments: field.segments,
      settings: {
        restitution: config.BOUNCINESS,
        maxBodySpeed: config.SIMULATION.maxBodySpeed,
        restSpeed: config.SIMULATION.restSpeed,
      },
    },
    ball,
    score: [0, 0],
    turn: 0,
    phase: 'play',
    phaseTime: 0,
    clock: rules.mode === 'time' ? rules.seconds : 0,
    goldenGoal: false,
    lastScorer: null,
    winner: null,
    accumulator: 0,
    pending: [],
  };
  placeKickoff(state);
  return state;
}

function makeBody(id: number, kind: Body['kind'], team: TeamIndex | null, config: GameConfig): Body {
  const spec = kind === 'ball' ? config.BALL : config.PLAYER;
  return {
    id,
    kind,
    team,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: spec.radius,
    invMass: 1 / spec.mass,
    damping: spec.damping,
    rollingFriction: spec.rollingFriction,
  };
}

/**
 * Kickoff formation: the ball on the centre spot and each team in a
 * triangle — two defenders back towards their own goal, one attacker
 * just off the ball.
 */
export function kickoffPositions(field: Field, config: GameConfig = gameConfig): { x: number; y: number }[] {
  const { width: W, height: H, goalLineX } = field;
  const cx = W / 2;
  const cy = H / 2;
  // Attacker's distance from the ball, centre to centre: back outside the centre circle.
  const attackerGap = config.PLAYER.radius + config.BALL.radius + 85;
  const defenderX = goalLineX[0] + (goalLineX[1] - goalLineX[0]) * 0.17;
  const defenderSpread = H * 0.23;
  const left = [
    { x: defenderX, y: cy - defenderSpread },
    { x: defenderX, y: cy + defenderSpread },
    { x: cx - attackerGap, y: cy },
  ];
  const right = left.map((p) => ({ x: W - p.x, y: p.y }));
  return [...left, ...right, { x: cx, y: cy }];
}

function placeKickoff(state: MatchState): void {
  const positions = kickoffPositions(state.field, state.config);
  state.world.bodies.forEach((b, i) => {
    b.x = positions[i].x;
    b.y = positions[i].y;
    b.vx = 0;
    b.vy = 0;
  });
}

/** Whether anyone may shoot right now: in play, and not waiting out the final whistle. */
export function shootingAllowed(state: MatchState): boolean {
  return state.phase === 'play' && !isTimeUp(state);
}

/** Whether `body` may be launched right now. It may still be moving. */
export function canShoot(state: MatchState, body: Body): boolean {
  return shootingAllowed(state) && body.kind === 'player' && body.team === state.turn;
}

/**
 * Timed match whose clock has run out, before the result is decided. No more
 * shots are allowed; whatever is still rolling may still go in.
 */
export function isTimeUp(state: MatchState): boolean {
  return state.rules.mode === 'time' && state.clock <= 0 && !state.goldenGoal;
}

/**
 * Launches `bodyId` towards a point. `aimX/aimY` is the vector from the disc
 * centre to where the finger was lifted, in world units; `power` (0..1) is how
 * hard, from `swipePower`. The new motion replaces whatever the disc was doing
 * before. The turn passes to the other team straight away. Returns false if
 * the shot is not allowed or the aim is too close to the disc's centre.
 */
export function shoot(state: MatchState, bodyId: number, aimX: number, aimY: number, power: number): boolean {
  const body = state.world.bodies.find((b) => b.id === bodyId);
  if (!body || !canShoot(state, body)) return false;
  const shot = shotVelocity(state, aimX, aimY, power);
  if (!shot) return false;
  body.vx = shot.vx;
  body.vy = shot.vy;
  state.turn = other(state.turn);
  state.pending.push({ type: 'turn', team: state.turn });
  return true;
}

/**
 * How hard a swipe shoots, 0 (gentlest) to 1 (hardest). Two parts add up:
 * the finger's speed as it lifted (world units per second), from 0 at
 * minSwipeSpeed to 1 at maxSwipeSpeed, and the swipe's length (world units,
 * disc centre to finger) on a pitch `fieldWidth` wide, from 0 to 1 at
 * fullPowerSwipeLength pitch lengths. Both rise smoothly. null if the swipe
 * is too slow to count, however long it is.
 */
export function swipePower(
  speed: number,
  length: number,
  fieldWidth: number,
  config: GameConfig = gameConfig,
): number | null {
  const { minSwipeSpeed, maxSwipeSpeed, fullPowerSwipeLength } = config.SHOT;
  if (!(speed >= minSwipeSpeed)) return null;
  const fromSpeed = (speed - minSwipeSpeed) / (maxSwipeSpeed - minSwipeSpeed);
  const fromLength = Math.max(0, length) / (fullPowerSwipeLength * fieldWidth);
  return Math.min(1, fromSpeed + fromLength);
}

/**
 * How far a shot of `power` (0..1) rolls on open grass, in world units, on a
 * pitch `fieldWidth` wide: from SHOT.minRoll to SHOT.maxRoll pitch lengths,
 * along SHOT.curve.
 */
export function shotRoll(power: number, fieldWidth: number, config: GameConfig = gameConfig): number {
  const { minRoll, maxRoll, curve } = config.SHOT;
  return (minRoll + (maxRoll - minRoll) * Math.pow(power, curve)) * fieldWidth;
}

/**
 * Launch speed of a shot of `power` (0..1) in this match: the speed that rolls
 * `shotRoll`, times SHOT.speedScale.
 */
export function shotSpeed(state: MatchState, power: number): number {
  const { PLAYER, SHOT } = state.config;
  const base = speedToRoll(shotRoll(power, state.field.width, state.config), PLAYER.damping, PLAYER.rollingFriction);
  return base * SHOT.speedScale;
}

/**
 * Launch velocity towards the aim vector at `power` (0..1, clamped), or null
 * if the aim is too close to the disc's centre to give a direction.
 */
export function shotVelocity(
  state: MatchState,
  aimX: number,
  aimY: number,
  power: number,
): { vx: number; vy: number } | null {
  const dist = Math.hypot(aimX, aimY);
  if (!(dist >= state.config.SHOT.minAim)) return null;
  const speed = shotSpeed(state, Math.max(0, Math.min(1, power)));
  return { vx: (aimX / dist) * speed, vy: (aimY / dist) * speed };
}

/** Advances the match by `dt` real seconds. Returns what happened. */
export function tick(state: MatchState, dt: number): MatchEvent[] {
  const events = state.pending.splice(0);
  if (state.phase === 'finished') return events;

  // Never simulate a huge jump (e.g. after the tab was in the background).
  dt = Math.min(dt, 0.1);
  state.phaseTime += dt;

  // The clock stops during goal celebrations.
  if (state.phase === 'play') {
    if (state.rules.mode === 'time') {
      if (!state.goldenGoal) state.clock = Math.max(0, state.clock - dt);
    } else {
      state.clock += dt;
    }
  }

  const contacts: Contact[] = [];
  const step = state.config.SIMULATION.substep;
  state.accumulator += dt;
  while (state.accumulator >= step) {
    state.accumulator -= step;
    stepWorld(state.world, step, contacts);
    if (state.phase === 'play') {
      const scorer = goalScoredBy(state);
      if (scorer !== null) {
        // The net catches the ball, so it stays in during the celebration.
        state.ball.vx = 0;
        state.ball.vy = 0;
        state.score[scorer] += 1;
        state.lastScorer = scorer;
        setPhase(state, 'goal');
        events.push({ type: 'goal', team: scorer });
      }
    }
  }
  events.push(...summariseContacts(contacts));

  if (state.phase === 'play') {
    // Time is up: let everything stop rolling (a slow shot may still go in), then decide.
    if (isTimeUp(state) && isAtRest(state.world)) checkEnd(state, events);
  } else if (state.phase === 'goal' && state.phaseTime >= state.config.MATCH.goalCelebrationSeconds) {
    if (!checkEnd(state, events)) {
      // The team that conceded kicks off.
      state.turn = other(state.lastScorer ?? state.turn);
      placeKickoff(state);
      setPhase(state, 'play');
      events.push({ type: 'kickoff', team: state.turn });
    }
  }
  return events;
}

/**
 * Which team just scored: the ball must be completely over a goal line,
 * between the posts. (Beside the net, behind the goal line, is still pitch.)
 */
export function goalScoredBy(state: MatchState): TeamIndex | null {
  const { ball, field } = state;
  if (ball.y <= field.postTopY || ball.y >= field.postBottomY) return null;
  if (ball.x + ball.radius < field.goalLineX[0]) return 1; // in the left net, defended by team 0
  if (ball.x - ball.radius > field.goalLineX[1]) return 0;
  return null;
}

/** Ends the match if the rules say so. Returns true if it is now over. */
function checkEnd(state: MatchState, events: MatchEvent[]): boolean {
  const [a, b] = state.score;
  let winner: TeamIndex | null = null;
  if (state.rules.mode === 'goals') {
    if (a >= state.rules.goalTarget) winner = 0;
    else if (b >= state.rules.goalTarget) winner = 1;
  } else if (state.clock <= 0) {
    if (a !== b) {
      winner = a > b ? 0 : 1;
    } else if (!state.goldenGoal) {
      state.goldenGoal = true;
      events.push({ type: 'goldenGoal' });
    }
  }
  if (winner === null) return false;
  state.winner = winner;
  setPhase(state, 'finished');
  events.push({ type: 'finished', winner });
  return true;
}

/** Collapses this tick's contacts into at most one event per kind, keeping the hardest hit. */
function summariseContacts(contacts: Contact[]): MatchEvent[] {
  const strongest = new Map<string, number>();
  for (const c of contacts) {
    let kind: 'ball' | 'player' | 'wall' | 'post' | 'net';
    if (c.type === 'body') kind = c.a.kind === 'ball' || c.b.kind === 'ball' ? 'ball' : 'player';
    else kind = c.segment.kind;
    strongest.set(kind, Math.max(strongest.get(kind) ?? 0, c.impulse));
  }
  return [...strongest].map(([kind, impulse]) => ({ type: 'hit', kind, impulse }) as MatchEvent);
}

function setPhase(state: MatchState, phase: Phase): void {
  state.phase = phase;
  state.phaseTime = 0;
}

export function other(team: TeamIndex): TeamIndex {
  return team === 0 ? 1 : 0;
}
