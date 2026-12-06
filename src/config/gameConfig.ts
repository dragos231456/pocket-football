/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  POCKET FOOTBALL — ADMIN TUNING
 *  Everything that changes how the game *feels* lives in this one file.
 *  Save the file and the running app reloads with the new values.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * World units: the pitch is FIELD.height units tall, whatever the screen
 * size, and as wide as the screen's shape allows. Speeds are in units per
 * second.
 */

/** Radius of each team's disc. */
const PLAYER_RADIUS = 44.2;
/** Radius of the ball. */
const BALL_RADIUS = 19.2;

export const gameConfig = {
  /**
   * BOUNCINESS — used for every collision: ball, teammates, opponents, walls,
   * posts and nets. The one exception is a disc hitting the back of a net:
   * see FIELD.netBackDiscBounciness.
   *   0   = dead, things stop on contact
   *   1   = perfectly elastic, no energy lost
   *   0.9 = very bouncy (default)
   *
   * How hard something bounces off a thing also depends on what it hits,
   * through the masses below. A wall or post never moves, so a disc comes
   * straight back off it. The ball is lighter, so a disc that hits it keeps
   * rolling forward slowly while the ball flies off.
   */
  BOUNCINESS: 0.9,

  /** The 3 discs of each team. */
  PLAYER: {
    radius: PLAYER_RADIUS,
    mass: 1,
    /** How quickly a moving disc slows down (higher = stops sooner, lower = keeps its momentum). */
    damping: 0.6,
    /** Constant rolling friction (units/s²) so things come fully to rest. */
    rollingFriction: 110,
  },

  /** The small ball. */
  BALL: {
    radius: BALL_RADIUS,
    /**
     * Compared with a disc (1). Lighter, so it flies off faster than the disc
     * that hits it; raise it towards 1 for a heavier, slower ball.
     */
    mass: 0.75,
    damping: 0.55,
    rollingFriction: 90,
  },

  /** Pulling back from a disc. */
  SHOT: {
    /**
     * How far a disc rolls on open grass, in lengths of the pitch (wall to
     * wall): minRoll for the gentlest shot (a pull of just minPull), maxRoll
     * for the hardest (a pull of maxPull or more). In between, the power
     * follows the pull smoothly: there are no fixed steps.
     */
    minRoll: 0.1,
    maxRoll: 2.5,
    /**
     * Shape of the power curve from minRoll to maxRoll. 1 = the roll grows
     * evenly with the pull. Higher = finer control over gentle shots, with
     * the power building up faster towards the end of the pull.
     */
    curve: 1.5,
    /** How far you pull back (in world units) to reach the hardest shot. */
    maxPull: 220,
    /** Pulls shorter than this are cancelled (lets you change your mind). */
    minPull: 14,
  },

  FIELD: {
    /** Size of the pitch from wall to wall. The goals sit inside it, one at each end. */
    height: 520,
    /**
     * Width on a typical phone. The pitch is stretched or squeezed sideways
     * so it fills the screen on any phone, but stays between minWidth and
     * maxWidth (a tablet gets a band above and below instead).
     */
    width: 1300,
    minWidth: 1000,
    maxWidth: 1500,
    /**
     * Clear opening of each goal, between the inside edges of the posts:
     * exactly two discs and one ball side by side. Follows the radii above.
     */
    goalWidth: 2 * (2 * PLAYER_RADIUS) + 2 * BALL_RADIUS,
    /** How deep the net is: from the end wall to the goal line. */
    goalDepth: 60,
    /** How far each post sticks out into the pitch from the goal line. */
    postLength: 40,
    /** Half the thickness of a post or net side. */
    postRadius: 5,
    /**
     * How bouncy the back of each net is when a DISC runs into it (the ball
     * still uses BOUNCINESS). 0 = the disc stops dead, 1 = no energy lost.
     * Kept low so a disc driven into the back of the goal stays there
     * instead of bouncing back out: you can park the bus.
     */
    netBackDiscBounciness: 0.05,
  },

  SIMULATION: {
    /** Physics runs in fixed steps this long (seconds). Smaller = more precise. */
    substep: 1 / 300,
    /**
     * Hard speed limit so nothing can pass through a wall or post in one
     * step: keep maxBodySpeed x substep below the ball's radius.
     */
    maxBodySpeed: 3600,
    /** Below this speed a body is considered stopped. */
    restSpeed: 6,
  },

  MATCH: {
    /** How long the "GOAL!" celebration lasts before the kickoff (seconds). */
    goalCelebrationSeconds: 2.2,
    /** Defaults shown in Settings the first time the app runs. */
    defaultGoalTarget: 10,
    defaultMinutes: 3,
  },
} as const;

export type GameConfig = typeof gameConfig;
