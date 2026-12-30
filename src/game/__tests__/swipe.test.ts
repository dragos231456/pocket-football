import { swipeSpeed, trimSamples, updatePeak, type SwipeSample } from '../swipe';

/** A finger moving along x at `speed` units/s, sampled every 16 ms from t = 0 to `until` ms. */
function steady(speed: number, until: number): SwipeSample[] {
  const out: SwipeSample[] = [];
  for (let t = 0; t <= until; t += 16) out.push({ x: (speed * t) / 1000, y: 0, t });
  return out;
}

describe('swipeSpeed', () => {
  it('measures a steady swipe at its speed', () => {
    const s = steady(1500, 400);
    expect(swipeSpeed(s, s.at(-1)!.t, 80)).toBeCloseTo(1500);
  });

  it('only counts the end of the swipe', () => {
    // Slow for a while, then a quick flick at the end.
    const s: SwipeSample[] = [];
    for (let t = 0; t <= 300; t += 16) s.push({ x: t * 0.1, y: 0, t });
    const x0 = s.at(-1)!.x;
    const t0 = s.at(-1)!.t;
    for (let t = 16; t <= 96; t += 16) s.push({ x: x0 + t * 3, y: 0, t: t0 + t });
    expect(swipeSpeed(s, s.at(-1)!.t, 80)).toBeCloseTo(3000);
  });

  it('falls to 0 when the finger stops before lifting', () => {
    const s = steady(1500, 200);
    const end = s.at(-1)!.t;
    expect(swipeSpeed(s, end + 40, 80)).toBeCloseTo(750);
    expect(swipeSpeed(s, end + 80, 80)).toBe(0);
    expect(swipeSpeed(s, end + 500, 80)).toBe(0);
  });

  it('measures a swipe shorter than the window from where it started', () => {
    const s = steady(2000, 48);
    expect(swipeSpeed(s, 48, 80)).toBeCloseTo(2000);
  });

  it('is 0 for a press with no movement', () => {
    expect(swipeSpeed([], 10, 80)).toBe(0);
    expect(swipeSpeed([{ x: 5, y: 5, t: 0 }], 0, 80)).toBe(0);
    expect(swipeSpeed([{ x: 5, y: 5, t: 0 }], 200, 80)).toBe(0);
  });

  it('does not mistake a twitch between two quick touch events for a flick', () => {
    expect(swipeSpeed([{ x: 0, y: 0, t: 0 }, { x: 3, y: 0, t: 1 }], 1, 80)).toBeLessThan(100);
  });

  it('gives the same speed after old samples are trimmed', () => {
    const s = steady(1200, 1000);
    const before = swipeSpeed(s, 1000, 80);
    trimSamples(s, 1000, 80);
    expect(s.length).toBeLessThan(10);
    expect(swipeSpeed(s, 1000, 80)).toBeCloseTo(before);
  });
});

describe('updatePeak', () => {
  it('keeps the top speed and length while the finger waits or adjusts', () => {
    let peak = updatePeak(null, 3000, 200, 30);
    peak = updatePeak(peak, 1000, 400, 30);
    peak = updatePeak(peak, 0, 400, 30);
    peak = updatePeak(peak, 50, 380, 30);
    expect(peak).toEqual({ speed: 3000, length: 400 });
  });

  it('forgets the swipe when the finger comes back to the disc', () => {
    const peak = updatePeak({ speed: 3000, length: 400 }, 500, 20, 30);
    expect(peak).toBeNull();
    expect(updatePeak(peak, 200, 60, 30)).toEqual({ speed: 200, length: 60 });
  });
});
