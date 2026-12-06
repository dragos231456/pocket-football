export type TeamIndex = 0 | 1;

export type BodyKind = 'player' | 'ball';

/** A moving circle: one of the six discs or the ball. */
export type Body = {
  id: number;
  kind: BodyKind;
  /** Owning team for discs; null for the ball. */
  team: TeamIndex | null;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  /** 1 / mass. Static things use 0, which makes them immovable. */
  invMass: number;
  damping: number;
  rollingFriction: number;
};

export type SegmentKind = 'wall' | 'post' | 'net';

/** A static capsule: a line from (ax, ay) to (bx, by) thickened by `radius`. */
export type Segment = {
  kind: SegmentKind;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  radius: number;
  /** Bounciness for a disc (not the ball) hitting this segment, in place of the world's. */
  discRestitution?: number;
};

export type PhysicsSettings = {
  restitution: number;
  maxBodySpeed: number;
  restSpeed: number;
};

export type World = {
  bodies: Body[];
  segments: Segment[];
  settings: PhysicsSettings;
};

export type Contact =
  | { type: 'body'; a: Body; b: Body; impulse: number }
  | { type: 'static'; body: Body; segment: Segment; impulse: number };
