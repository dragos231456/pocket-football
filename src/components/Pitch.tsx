import { memo } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { gameConfig } from '../config/gameConfig';
import type { Field } from '../engine/field';
import { colors } from '../theme';

/** The world rectangle drawn on screen, in world units. */
export type ViewBounds = { minX: number; minY: number; maxX: number; maxY: number };

/** Room around the pitch for the boundary walls, in world units. */
const VIEW_MARGIN = 8;
/** Thickness of the boundary walls drawn just outside the pitch. */
const WALL_THICKNESS = 6;

export function viewBounds(field: Field): ViewBounds {
  return {
    minX: -VIEW_MARGIN,
    maxX: field.width + VIEW_MARGIN,
    minY: -VIEW_MARGIN,
    maxY: field.height + VIEW_MARGIN,
  };
}

/**
 * The pitch width that fills an area of this shape (width / height) edge to
 * edge, kept within the limits in the game config.
 */
export function fieldWidthToFill(aspect: number, field = gameConfig.FIELD): number {
  const fill = aspect * (field.height + 2 * VIEW_MARGIN) - 2 * VIEW_MARGIN;
  if (!Number.isFinite(fill)) return field.width;
  return Math.floor(Math.min(field.maxWidth, Math.max(field.minWidth, fill)));
}

type Props = { field: Field; bounds: ViewBounds; scale: number };

/** Static drawing of the pitch: grass, markings, walls, nets and posts. */
export const Pitch = memo(function Pitch({ field, bounds, scale }: Props) {
  const W = field.width;
  const H = field.height;
  const px = (x: number) => (x - bounds.minX) * scale;
  const py = (y: number) => (y - bounds.minY) * scale;
  const len = (n: number) => n * scale;
  const lineW = Math.max(1.5, len(3));
  const stripes = 11;

  /** Absolute box from world coordinates. */
  const box = (x: number, y: number, w: number, h: number, style?: ViewStyle): ViewStyle => ({
    position: 'absolute',
    left: px(x),
    top: py(y),
    width: len(w),
    height: len(h),
    ...style,
  });

  const outline: ViewStyle = { borderWidth: lineW, borderColor: colors.line };
  // The box depth is measured out from the goal line, but the box runs back to
  // the end wall: the pitch carries on behind the goal line.
  const penaltyW = 165;
  const penaltyH = 360;
  const circleR = 85;
  const [goalLeft, goalRight] = field.goalLineX;
  const r = field.postRadius;

  const nets = [0, 1].map((side) => {
    const x = side === 0 ? 0 : goalRight;
    const y = field.postTopY;
    const h = field.postBottomY - field.postTopY;
    const cols = 5;
    const rows = 9;
    return (
      <View key={`net${side}`} style={box(x, y, field.goalDepth, h, { backgroundColor: 'rgba(0,0,0,0.18)' })}>
        {Array.from({ length: cols }, (_, i) => (
          <View key={`c${i}`} style={[styles.netLine, { left: `${((i + 1) / (cols + 1)) * 100}%`, top: 0, bottom: 0, width: 1 }]} />
        ))}
        {Array.from({ length: rows }, (_, i) => (
          <View key={`r${i}`} style={[styles.netLine, { top: `${((i + 1) / (rows + 1)) * 100}%`, left: 0, right: 0, height: 1 }]} />
        ))}
      </View>
    );
  });

  // Goal frame: each post and the net side behind it are one white bar from
  // the end wall to the post's tip, joined by the back bar along the wall.
  // Same shape as the physics segments, drawn as one solid piece.
  const frames = [0, 1].map((side) => {
    const left = side === 0;
    const tip = left ? goalLeft + field.postLength : goalRight - field.postLength;
    const barX = left ? 0 : tip - r;
    const barW = left ? tip + r : W - barX;
    const white: ViewStyle = { borderRadius: len(r), backgroundColor: '#ffffff' };
    return (
      <View key={`frame${side}`} style={StyleSheet.absoluteFill}>
        <View style={box(barX, field.postTopY - r, barW, 2 * r, white)} />
        <View style={box(barX, field.postBottomY - r, barW, 2 * r, white)} />
        <View style={box(left ? 0 : W - 2 * r, field.postTopY - r, 2 * r, field.postBottomY - field.postTopY + 2 * r, white)} />
      </View>
    );
  });

  const wallT = WALL_THICKNESS;

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.stands }]} pointerEvents="none">
      {/* Grass, wall to wall: the goals sit on it. */}
      <View style={[box(0, 0, W, H), styles.grass]}>
        {Array.from({ length: stripes }, (_, i) => (
          <View key={i} style={{ flex: 1, backgroundColor: i % 2 ? colors.grassA : colors.grassB }} />
        ))}
      </View>

      {/* Markings */}
      <View style={box(W / 2 - 1.5, 0, 3, H, { backgroundColor: colors.line })} />
      <View style={box(W / 2 - circleR, H / 2 - circleR, circleR * 2, circleR * 2, { ...outline, borderRadius: len(circleR) })} />
      <View style={box(W / 2 - 5, H / 2 - 5, 10, 10, { backgroundColor: colors.line, borderRadius: len(5) })} />
      {[0, 1].map((side) => {
        const left = side === 0;
        const line = left ? goalLeft : goalRight;
        // The box reaches the end wall, with no line of its own along it.
        const open: ViewStyle = left ? { borderLeftWidth: 0 } : { borderRightWidth: 0 };
        const pbW = line + (left ? penaltyW : -penaltyW);
        return (
          <View key={`marks${side}`} style={StyleSheet.absoluteFill}>
            <View style={box(left ? 0 : pbW, H / 2 - penaltyH / 2, left ? pbW : W - pbW, penaltyH, { ...outline, ...open })} />
            {/* Goal line across the mouth only, between the posts. */}
            <View style={box(line - 1.5, field.postTopY + r, 3, field.postBottomY - field.postTopY - 2 * r, { backgroundColor: colors.line })} />
          </View>
        );
      })}

      {nets}

      {/* Boundary walls, drawn just outside the playing area. */}
      <View style={box(-wallT, -wallT, W + 2 * wallT, wallT, styles.wall)} />
      <View style={box(-wallT, H, W + 2 * wallT, wallT, styles.wall)} />
      <View style={box(-wallT, 0, wallT, H, styles.wall)} />
      <View style={box(W, 0, wallT, H, styles.wall)} />

      {frames}
    </View>
  );
});

const styles = StyleSheet.create({
  grass: {
    flexDirection: 'row',
    overflow: 'hidden',
  },
  wall: {
    backgroundColor: '#e9efe9',
  },
  netLine: {
    position: 'absolute',
    backgroundColor: 'rgba(255,255,255,0.35)',
  },
});
