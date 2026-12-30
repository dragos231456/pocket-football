import { Animated, PanResponder, type GestureResponderEvent, type PanResponderInstance } from 'react-native';

import { viewBounds, type ViewBounds } from '../components/Pitch';
import type { Field } from '../engine/field';
import {
  canShoot,
  createMatch,
  shoot,
  shootingAllowed,
  swipePower,
  tick,
  type MatchEvent,
  type MatchRules,
  type MatchState,
} from '../engine/match';
import { isAtRest } from '../engine/physics';
import type { BodyKind, TeamIndex } from '../engine/types';
import { swipeSpeed, trimSamples, updatePeak, type SwipePeak, type SwipeSample } from './swipe';

/** forward: the disc goes towards the finger. back: pull back like a pool cue, and it goes the opposite way. */
export type ShotStyle = 'forward' | 'back';

/**
 * A disc being aimed: its centre and radius, and the vectors from its centre
 * to the finger and along the shot (world units): the same one, or opposites
 * when pulling back. `power` is how hard it would go if the finger lifted now
 * (0..1), or null if lifting now would not shoot.
 */
export type Aim = {
  bodyId: number;
  cx: number;
  cy: number;
  radius: number;
  fingerX: number;
  fingerY: number;
  aimX: number;
  aimY: number;
  power: number | null;
};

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
const GRAB_RADIUS = 1.8;
/** The finger must move this far (world units) from where it pressed to count as a swipe, not a tap. */
const TAP_SLOP = 8;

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
  /** Where the finger pressed, in page pixels and in world units. */
  private grab = { pageX: 0, pageY: 0, wx: 0, wy: 0 };
  /** Recent finger positions (world units) while aiming, oldest first, for the swipe speed. */
  private samples: SwipeSample[] = [];
  /** The top speed and length of the swipe so far, or null if lifting now would not shoot. */
  private peak: SwipePeak | null = null;
  private shotStyle: ShotStyle = 'forward';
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
      onStartShouldSetPanResponder: (e) => this.press(e),
      onPanResponderMove: (e) => this.drag(e),
      onPanResponderRelease: (e) => this.release(e),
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

  setShotStyle(style: ShotStyle) {
    this.shotStyle = style;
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

  // ── touch: press one of your discs, then swipe (or pull back) ────────────

  /**
   * The disc being aimed may still be rolling (or get knocked) while the
   * finger is down: keep the line on it, and drop the aim if shooting stops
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
    if (body.x !== a.cx || body.y !== a.cy) this.setAim(this.makeAim(a, body.x, body.y));
  }

  private press(e: GestureResponderEvent): boolean {
    const ev = e.nativeEvent;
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
    this.grab = { pageX: ev.pageX, pageY: ev.pageY, wx, wy };
    this.samples = [];
    this.peak = null;
    this.addSample(e);
    const b = best.body;
    this.setAim(this.makeAim({ bodyId: b.id, radius: b.radius }, b.x, b.y));
    return true;
  }

  private drag(e: GestureResponderEvent) {
    const a = this.aim;
    if (!a || !this.scale) return;
    this.addSample(e);
    this.trackPeak(a.cx, a.cy);
    this.setAim(this.makeAim(a, a.cx, a.cy));
  }

  private release(e: GestureResponderEvent) {
    const a = this.aim;
    if (!a || this.paused || !this.scale) {
      this.setAim(null);
      return;
    }
    // Where the finger lifted sets the direction; the swipe's top speed and length, the power.
    this.addSample(e);
    this.trackPeak(a.cx, a.cy);
    const final = this.makeAim(a, a.cx, a.cy);
    this.setAim(null);
    this.samples = [];
    if (final.power !== null && shoot(this.match, final.bodyId, final.aimX, final.aimY, final.power)) {
      this.listeners.onShot(final.power);
    }
  }

  /** Updates the swipe's top speed and length after a new sample, for the disc at (cx, cy). */
  private trackPeak(cx: number, cy: number) {
    const finger = this.samples.at(-1);
    if (!finger) return;
    // A finger resting where it pressed is not a swipe yet.
    if (!this.peak && Math.hypot(finger.x - this.grab.wx, finger.y - this.grab.wy) < TAP_SLOP) return;
    const { SHOT } = this.match.config;
    const speed = swipeSpeed(this.samples, finger.t, SHOT.swipeWindow * 1000);
    this.peak = updatePeak(this.peak, speed, Math.hypot(finger.x - cx, finger.y - cy), SHOT.minAim);
  }

  /** The aim for the disc at (cx, cy), from the finger's latest position and the swipe so far. */
  private makeAim(a: Pick<Aim, 'bodyId' | 'radius'>, cx: number, cy: number): Aim {
    const { field, config } = this.match;
    const finger = this.samples.at(-1) ?? { x: cx, y: cy };
    const fingerX = finger.x - cx;
    const fingerY = finger.y - cy;
    const dir = this.shotStyle === 'back' ? -1 : 1;
    const valid = this.peak && Math.hypot(fingerX, fingerY) >= config.SHOT.minAim;
    const power = valid && this.peak ? swipePower(this.peak.speed, this.peak.length, field.width, config) : null;
    return { bodyId: a.bodyId, radius: a.radius, cx, cy, fingerX, fingerY, aimX: fingerX * dir, aimY: fingerY * dir, power };
  }

  /** Records where the finger is now (world units). */
  private addSample(e: GestureResponderEvent) {
    const ev = e.nativeEvent;
    const t = typeof ev.timestamp === 'number' && ev.timestamp > 0 ? ev.timestamp : performance.now();
    const x = this.grab.wx + (ev.pageX - this.grab.pageX) / this.scale;
    const y = this.grab.wy + (ev.pageY - this.grab.pageY) / this.scale;
    const last = this.samples.at(-1);
    // Touch events can share a timestamp: keep the newest position for it.
    if (last && t <= last.t) this.samples[this.samples.length - 1] = { x, y, t: last.t };
    else this.samples.push({ x, y, t });
    trimSamples(this.samples, t, this.match.config.SHOT.swipeWindow * 1000);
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
