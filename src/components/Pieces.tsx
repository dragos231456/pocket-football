import { memo } from 'react';
import { Animated, StyleSheet, View, type ImageSourcePropType } from 'react-native';

import { FlagDisc } from './FlagDisc';

type DiscProps = {
  position: Animated.ValueXY;
  /** Diameter in pixels. */
  size: number;
  flag: ImageSourcePropType;
  /** This team is on turn: show a thin white ring. */
  active: boolean;
  /** Currently being aimed: the ring turns solid white. */
  aiming: boolean;
};

/** One player's disc. `position` holds its top-left corner in pixels. */
export const Disc = memo(function Disc({ position, size, flag, active, aiming }: DiscProps) {
  // A thin, crisp white ring just outside the disc.
  const ring = Math.max(1.5, size * 0.045);
  const gap = Math.max(1, size * 0.025);
  const outer = size + 2 * (gap + ring);
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.abs, { width: size, height: size, transform: position.getTranslateTransform() }]}
    >
      <View style={[styles.shadow, { width: size, height: size, borderRadius: size / 2, top: size * 0.07 }]} />
      {active && (
        <View
          style={[
            styles.abs,
            {
              width: outer,
              height: outer,
              left: (size - outer) / 2,
              top: (size - outer) / 2,
              borderRadius: outer / 2,
              borderWidth: ring,
              borderColor: aiming ? '#ffffff' : 'rgba(255,255,255,0.8)',
            },
          ]}
        />
      )}
      <FlagDisc flag={flag} size={size} />
    </Animated.View>
  );
});

/** The small match ball. */
export const Ball = memo(function Ball({ position, size }: { position: Animated.ValueXY; size: number }) {
  const patch = size * 0.32;
  return (
    <Animated.View pointerEvents="none" style={[styles.abs, { width: size, height: size, transform: position.getTranslateTransform() }]}>
      <View style={[styles.shadow, { width: size, height: size, borderRadius: size / 2, top: size * 0.12 }]} />
      <View style={[styles.ball, { width: size, height: size, borderRadius: size / 2, borderWidth: Math.max(1, size * 0.06) }]}>
        <View style={[styles.patch, { width: patch, height: patch, borderRadius: patch * 0.3, transform: [{ rotate: '45deg' }] }]} />
        <View style={[styles.patchSmall, { width: patch * 0.5, height: patch * 0.5, borderRadius: patch, left: size * 0.08, top: size * 0.12 }]} />
        <View style={[styles.patchSmall, { width: patch * 0.5, height: patch * 0.5, borderRadius: patch, right: size * 0.08, bottom: size * 0.14 }]} />
      </View>
    </Animated.View>
  );
});

type ArrowProps = {
  /** Disc centre in pixels. */
  cx: number;
  cy: number;
  /** Pull vector (finger minus disc centre) in pixels. */
  pullX: number;
  pullY: number;
  /** How hard the shot is, 0 (gentlest) to 1 (hardest), or null if the pull is too short to shoot. */
  power: number | null;
  /**
   * Show how hard the shot is (arrow length and colour, power bar). When
   * false the arrow only shows the direction, always the same size and colour.
   */
  showPower: boolean;
  discRadius: number;
  /** Pixels for a full-power arrow. */
  maxLength: number;
};

/**
 * Pull-back line to the finger, an arrow showing where the disc will go, and
 * a bar above the disc that fills up with the power (when showPower is on).
 */
export function AimArrow({ cx, cy, pullX, pullY, power: shotPower, discRadius, maxLength, showPower }: ArrowProps) {
  const pull = Math.hypot(pullX, pullY);
  if (pull < 1) return null;
  const valid = shotPower !== null;
  const power = shotPower ?? 0;
  const ux = -pullX / pull;
  const uy = -pullY / pull;
  const angle = Math.atan2(uy, ux);

  // Power bar: above the disc's glow, or below it when it is up against the top.
  const barH = Math.max(9, discRadius * 0.32);
  const barW = Math.max(60, discRadius * 2.4);
  const barBorder = Math.max(1.5, barH * 0.14);
  const clear = discRadius * 1.4;
  const above = cy - clear - barH * 1.3;
  const barTop = above >= 0 ? above : cy + clear + barH * 0.3;
  // The fill starts as a round nub at the gentlest shot and reaches the end at the hardest.
  const fillH = barH - 2 * barBorder;
  const fillW = fillH + (barW - 2 * barBorder - fillH) * power;

  // Arrow from the disc edge, in the shot direction.
  const head = Math.max(14, discRadius * 0.95);
  const shown = showPower ? power : 0.5;
  const arrowLen = valid ? discRadius * 0.4 + head + shown * maxLength : 0;
  const startX = cx + ux * (discRadius + 4);
  const startY = cy + uy * (discRadius + 4);
  const color = showPower ? powerColor(power) : 'rgba(255,255,255,0.9)';
  const thick = Math.max(4, discRadius * 0.3);

  // Pull line from the disc centre to the finger.
  const pullLen = pull;
  const pmx = cx + pullX / 2;
  const pmy = cy + pullY / 2;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View
        style={[
          styles.abs,
          {
            left: pmx - pullLen / 2,
            top: pmy - 1,
            width: pullLen,
            height: 2,
            backgroundColor: 'rgba(255,255,255,0.55)',
            transform: [{ rotate: `${Math.atan2(pullY, pullX)}rad` }],
          },
        ]}
      />
      <View
        style={[
          styles.abs,
          {
            left: cx + pullX - 7,
            top: cy + pullY - 7,
            width: 14,
            height: 14,
            borderRadius: 7,
            borderWidth: 2,
            borderColor: 'rgba(255,255,255,0.8)',
          },
        ]}
      />
      {valid && (
        <View
          style={[
            styles.abs,
            styles.arrow,
            {
              left: startX + (ux * arrowLen) / 2 - arrowLen / 2,
              top: startY + (uy * arrowLen) / 2 - head / 2,
              width: arrowLen,
              height: head,
              transform: [{ rotate: `${angle}rad` }],
            },
          ]}
        >
          <View style={{ flex: 1, height: thick, backgroundColor: color, borderRadius: thick / 2 }} />
          <View
            style={{
              width: 0,
              height: 0,
              borderTopWidth: head / 2,
              borderBottomWidth: head / 2,
              borderLeftWidth: head,
              borderTopColor: 'transparent',
              borderBottomColor: 'transparent',
              borderLeftColor: color,
            }}
          />
        </View>
      )}
      {showPower && (
        <View
          style={[
            styles.abs,
            styles.bar,
            { left: cx - barW / 2, top: barTop, width: barW, height: barH, borderRadius: barH / 2, borderWidth: barBorder },
          ]}
        >
          {valid && <View style={{ width: fillW, height: fillH, borderRadius: fillH / 2, backgroundColor: color }} />}
        </View>
      )}
    </View>
  );
}

/** Green → yellow → red as the pull gets stronger. */
function powerColor(p: number): string {
  const hue = 120 - 120 * Math.max(0, Math.min(1, p));
  return `hsl(${hue}, 90%, 55%)`;
}

const styles = StyleSheet.create({
  abs: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  shadow: {
    position: 'absolute',
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  ball: {
    backgroundColor: '#fafafa',
    borderColor: '#1c1c1c',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  patch: {
    backgroundColor: '#1c1c1c',
  },
  patchSmall: {
    position: 'absolute',
    backgroundColor: '#1c1c1c',
  },
  arrow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  bar: {
    borderColor: 'rgba(0,0,0,0.55)',
    backgroundColor: 'rgba(255,255,255,0.4)',
    overflow: 'hidden',
  },
});
