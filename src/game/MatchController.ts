import { Animated, PanResponder, type PanResponderInstance } from 'react-native';

import { viewBounds, type ViewBounds } from '../components/Pitch';
import type { Field } from '../engine/field';
import {
  canShoot,
  createMatch,
  shoot,
  shootingAllowed,
  shotPower,
  tick,
  type MatchEvent,
  type MatchRules,
  type MatchState,
} from '../engine/match';
import { isAtRest } from '../engine/physics';
import type { BodyKind, TeamIndex } from '../engine/types';

/** A disc being aimed: its centre and radius (world units) and the pull so far. */
export type Aim = { bodyId: number; cx: number; cy: number; radius: number; pullX: number; pullY: number };

/** What the screen shows, copied out of the engine whenever it changes. */
export type Snap = {
  score: [number, number];
  turn: TeamIndex;
  phase: MatchState['phase'];
  /** The team on turn may shoot now (false during goals and after the final whistle). */
  canShoot: boolean;
  /** Clock text: time left in a timed match, time played otherwise. */
  clock: string;
  sub: string;
  winner: TeamIndex | null;
};

export type Piece = { id: number; kind: BodyKind; team: TeamIndex | null; radius: number };

type Listeners = {
  onEvents: (events: MatchEvent[]) => void;
  onSnap: (snap: Snap) => void;
  onAim: (aim: Aim | null) => void;
  /** `power` is how hard the shot was: 0 the gentlest, 1 the hardest. */
  onShot: (power: number) => void;
};

/** How generous the touch target around a disc is, as a multiple of its radius. */
const GRAB_RADIUS = 1.6;

/**
 * Runs one match outside React: the frame loop, the physics, moving the
 * pieces on screen, and turning touches into shots. The screen only renders
 * what this reports through its listeners.
 */
export class MatchController {
  readonly field: Field;
  readonly bounds: ViewBounds;
  readonly pieces: Piece[];
  /** Top-left corner of each piece in pixels, driven every frame. */
  readonly positions: Animated.ValueXY[];
  readonly pan: PanResponderInstance;

  private match: MatchState;
  private snap: Snap;
  private scale = 0;
  private paused = false;
  private aim: Aim | null = null;
  private grab = { pageX: 0, pageY: 0 };
  private raf = 0;
  private last = 0;
  private listeners: Listeners = { onEvents: () => {}, onSnap: () => {}, onAim: () => {}, onShot: () => {} };

  constructor(
    private readonly rules: MatchRules,
    private readonly fieldWidth: number,
  ) {
    this.match = createMatch(rules, fieldWidth);
    this.field = this.match.field;
    this.bounds = viewBounds(this.field);
    this.pieces = this.match.world.bodies.map((b) => ({ id: b.id, kind: b.kind, team: b.team, radius: b.radius }));
    this.positions = this.match.world.bodies.map(() => new Animated.ValueXY());
    this.snap = makeSnap(this.match);
    this.pan = PanResponder.create({
      onStartShouldSetPanResponder: (e) => this.press(e.nativeEvent),
      onPanResponderMove: (_e, g) => this.drag(g.moveX, g.moveY),
      onPanResponderRelease: () => this.release(),
      onPanResponderTerminate: () => this.setAim(null),
      onPanResponderTerminationRequest: () => false,
    });
  }

  setListeners(listeners: Listeners) {
    this.listeners = listeners;
  }

  currentSnap(): Snap {
    return this.snap;
  }

  /** Pixels per world unit, from the pitch's laid-out size. */
  setScale(scale: number) {
    this.scale = scale;
    this.syncPositions();
  }

  setPaused(paused: boolean) {
    this.paused = paused;
    if (paused) this.setAim(null);
  }

  start() {
    this.stop();
    this.last = performance.now();
    const frame = () => {
      this.frame();
      this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  }

  stop() {
    cancelAnimationFrame(this.raf);
  }

  restart() {
    this.match = createMatch(this.rules, this.fieldWidth);
    this.setAim(null);
    this.paused = false;
    this.syncPositions();
    this.snap = makeSnap(this.match);
    this.listeners.onSnap(this.snap);
  }

  private frame() {
    const now = performance.now();
    const dt = (now - this.last) / 1000;
    this.last = now;
    if (this.paused) return;

    const m = this.match;
    const before = m.phase;
    const wasMoving = !isAtRest(m.world);
    const events = tick(m, dt);
    // Only move the pieces on screen when something moved (or a kickoff reset them).
    if (wasMoving || !isAtRest(m.world) || m.phase !== before) this.syncPositions();
    this.followAim();
    if (events.length) this.listeners.onEvents(events);

    const snap = makeSnap(this.match);
    if (!sameSnap(snap, this.snap)) {
      this.snap = snap;
      this.listeners.onSnap(snap);
    }
  }

  private syncPositions() {
    const s = this.scale;
    const { minX, minY } = this.bounds;
    this.match.world.bodies.forEach((b, i) => {
      this.positions[i].setValue({ x: (b.x - b.radius - minX) * s, y: (b.y - b.radius - minY) * s });
    });
  }

  // ── touch: press one of your discs, pull back, let go ────────────────────

  /**
   * The disc being aimed may still be rolling (or get knocked) while the
   * finger is down: keep the arrow on it, and drop the aim if shooting stops
   * being allowed (a goal, or the final whistle).
   */
  private followAim() {
    const a = this.aim;
    if (!a) return;
    const body = this.match.world.bodies.find((b) => b.id === a.bodyId);
    if (!body || !canShoot(this.match, body)) {
      this.setAim(null);
      return;
    }
    if (body.x !== a.cx || body.y !== a.cy) this.setAim({ ...a, cx: body.x, cy: body.y });
  }

  private press(ev: { locationX: number; locationY: number; pageX: number; pageY: number }): boolean {
    const m = this.match;
    const s = this.scale;
    if (this.paused || !shootingAllowed(m) || !s) return false;
    const wx = ev.locationX / s + this.bounds.minX;
    const wy = ev.locationY / s + this.bounds.minY;
    let best: { body: (typeof m.world.bodies)[number]; d: number } | null = null;
    for (const b of m.world.bodies) {
      if (!canShoot(m, b)) continue;
      const d = Math.hypot(b.x - wx, b.y - wy);
      if (d <= b.radius * GRAB_RADIUS && (!best || d < best.d)) best = { body: b, d };
    }
    if (!best) return false;
    this.grab = { pageX: ev.pageX, pageY: ev.pageY };
    const b = best.body;
    this.setAim({ bodyId: b.id, cx: b.x, cy: b.y, radius: b.radius, pullX: 0, pullY: 0 });
    return true;
  }

  private drag(pageX: number, pageY: number) {
    if (!this.aim || !this.scale) return;
    // The pull is how far the finger has moved since it pressed, in world units.
    this.setAim({
      ...this.aim,
      pullX: (pageX - this.grab.pageX) / this.scale,
      pullY: (pageY - this.grab.pageY) / this.scale,
    });
  }

  private release() {
    const a = this.aim;
    this.setAim(null);
    if (!a || this.paused) return;
    const power = shotPower(a.pullX, a.pullY, this.match.config);
    if (power !== null && shoot(this.match, a.bodyId, a.pullX, a.pullY)) {
      this.listeners.onShot(power);
    }
  }

  private setAim(aim: Aim | null) {
    if (aim === this.aim) return;
    this.aim = aim;
    this.listeners.onAim(aim);
  }
}

function makeSnap(m: MatchState): Snap {
  const mmss = (sec: number) => {
    const t = Math.max(0, Math.ceil(sec - 1e-6));
    return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  };
  return {
    score: [m.score[0], m.score[1]],
    turn: m.turn,
    phase: m.phase,
    canShoot: shootingAllowed(m),
    clock: m.rules.mode === 'time' ? mmss(m.clock) : mmss(Math.floor(m.clock)),
    sub: m.goldenGoal ? 'GOLDEN GOAL' : m.rules.mode === 'goals' ? `FIRST TO ${m.rules.goalTarget}` : '',
    winner: m.winner,
  };
}

function sameSnap(a: Snap, b: Snap): boolean {
  return (
    a.score[0] === b.score[0] &&
    a.score[1] === b.score[1] &&
    a.turn === b.turn &&
    a.phase === b.phase &&
    a.canShoot === b.canShoot &&
    a.clock === b.clock &&
    a.sub === b.sub &&
    a.winner === b.winner
  );
}
