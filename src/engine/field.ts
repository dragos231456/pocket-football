import type { Segment, TeamIndex } from './types';

export type FieldDimensions = {
  width: number;
  height: number;
  goalWidth: number;
  goalDepth: number;
  postLength: number;
  postRadius: number;
  /** Bounciness of the back of each net for a disc (the ball uses the world's). */
  netBackDiscBounciness: number;
};

export type Field = FieldDimensions & {
  /** x of the goal line each team defends: team 0 the left, team 1 the right. */
  goalLineX: [number, number];
  /** y of the centre line of the upper and lower posts. */
  postTopY: number;
  postBottomY: number;
  segments: Segment[];
};

/**
 * Builds every static obstacle as a capsule segment.
 *
 * The pitch is walled in from x = 0 to x = width and y = 0 to height, and
 * both goals sit inside it. Each net fills the space between the end wall
 * and the goal line, `goalDepth` in from the wall. Its two posts carry on
 * from the goal line `postLength` further into the pitch, so the ball has to
 * go around their tips to get in. The strips beside each net, behind the
 * goal line, are still part of the pitch. The back of each net is soft for
 * discs (`netBackDiscBounciness`), so a disc that runs into it stays put.
 */
export function buildField(d: FieldDimensions): Field {
  const { width: W, height: H, goalWidth, goalDepth, postLength, postRadius, netBackDiscBounciness } = d;
  const postTopY = H / 2 - goalWidth / 2 - postRadius;
  const postBottomY = H / 2 + goalWidth / 2 + postRadius;
  const goalLineX: [number, number] = [goalDepth, W - goalDepth];

  const seg = (kind: Segment['kind'], ax: number, ay: number, bx: number, by: number, radius = 0): Segment => ({
    kind,
    ax,
    ay,
    bx,
    by,
    radius,
  });

  const segments: Segment[] = [
    // Touchlines.
    seg('wall', 0, 0, W, 0),
    seg('wall', 0, H, W, H),
    // End walls either side of each net. The back of the net covers the rest.
    seg('wall', 0, 0, 0, postTopY),
    seg('wall', 0, postBottomY, 0, H),
    seg('wall', W, 0, W, postTopY),
    seg('wall', W, postBottomY, W, H),
  ];

  for (const side of [0, 1] as TeamIndex[]) {
    const line = goalLineX[side];
    const dir = side === 0 ? 1 : -1; // towards the middle of the pitch
    // The back of the net lies along the end wall, just inside it.
    const back = side === 0 ? postRadius : W - postRadius;
    for (const y of [postTopY, postBottomY]) {
      // Post: from the goal line out into the pitch.
      segments.push(seg('post', line, y, line + dir * postLength, y, postRadius));
      // Net side: from the goal line back to the end wall.
      segments.push(seg('net', back, y, line, y, postRadius));
    }
    // Back of the net: soft for discs.
    segments.push({ ...seg('net', back, postTopY, back, postBottomY, postRadius), discRestitution: netBackDiscBounciness });
  }

  return {
    width: W,
    height: H,
    goalWidth,
    goalDepth,
    postLength,
    postRadius,
    netBackDiscBounciness,
    goalLineX,
    postTopY,
    postBottomY,
    segments,
  };
}
