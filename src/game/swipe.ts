/** Where the finger was (any units) at a moment (ms). */
export type SwipeSample = { x: number; y: number; t: number };

/**
 * Shortest time (ms) a speed is averaged over. Touch events can arrive a
 * millisecond apart, which would make the smallest twitch look like a flick.
 */
const MIN_SPAN_MS = 32;

/**
 * How fast the finger was moving at `now` (ms), in units per second, averaged
 * over the last `windowMs`. `samples` are the finger's positions oldest first.
 * The finger is taken to sit still at its last position until `now`, so
 * the speed falls to 0 once it stops. A swipe shorter than
 * the window is measured from its first sample.
 */
export function swipeSpeed(samples: readonly SwipeSample[], now: number, windowMs: number): number {
  const last = samples.at(-1);
  if (!last) return 0;
  const from = now - windowMs;
  let ref: SwipeSample = samples[0];
  if (ref.t < from) {
    // Where the finger was at `from`, between the two samples either side of it.
    let i = samples.length - 1;
    while (samples[i].t > from) i--;
    const a = samples[i];
    const b = samples[i + 1];
    if (!b) return 0; // no movement at all within the window
    const k = b.t > a.t ? (from - a.t) / (b.t - a.t) : 1;
    ref = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, t: from };
  }
  const dt = Math.max(now - ref.t, Math.min(MIN_SPAN_MS, windowMs));
  return (Math.hypot(last.x - ref.x, last.y - ref.y) / dt) * 1000;
}

/** Drops samples too old to matter for a window of `windowMs` ending at `now`, keeping one just before it. */
export function trimSamples(samples: SwipeSample[], now: number, windowMs: number): void {
  const from = now - windowMs;
  let drop = 0;
  while (drop + 1 < samples.length && samples[drop + 1].t <= from) drop++;
  if (drop) samples.splice(0, drop);
}

/** The most a swipe has reached so far: its top speed and its longest distance from the disc. */
export type SwipePeak = { speed: number; length: number };

/**
 * The swipe's peak after the finger moves at `speed`, `length` from the disc's
 * centre. It never falls while the finger waits or adjusts the direction;
 * only coming back within `cancelRadius` of the centre forgets it (null).
 */
export function updatePeak(peak: SwipePeak | null, speed: number, length: number, cancelRadius: number): SwipePeak | null {
  if (length < cancelRadius) return null;
  return { speed: Math.max(peak?.speed ?? 0, speed), length: Math.max(peak?.length ?? 0, length) };
}
