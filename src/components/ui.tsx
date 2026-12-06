import { useRef } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '../theme';
import { useFrame } from './PhoneFrame';

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'lg' | 'md' | 'sm';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({ label, onPress, variant = 'primary', size = 'md', disabled, style }: ButtonProps) {
  const { unit } = useFrame();
  const metrics = { lg: [18, 54, 24], md: [11, 30, 16], sm: [7, 16, 12] }[size];
  const [padV, padH, font] = metrics.map((n) => n * unit);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        variant === 'primary' && styles.primary,
        variant === 'secondary' && styles.secondary,
        variant === 'ghost' && styles.ghost,
        { paddingVertical: padV, paddingHorizontal: padH, borderRadius: 999 },
        variant === 'primary' && { borderBottomWidth: 4 * unit },
        disabled && styles.disabled,
        pressed && !disabled && { transform: [{ scale: 0.96 }] },
        style,
      ]}
    >
      <Text
        style={[
          styles.label,
          { fontSize: font, letterSpacing: font * 0.08 },
          variant === 'primary' ? { color: colors.dark } : { color: colors.text },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

type SegmentedProps<T extends string> = {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
};

export function Segmented<T extends string>({ options, value, onChange }: SegmentedProps<T>) {
  const { unit } = useFrame();
  return (
    <View style={[styles.segmented, { borderRadius: 999, padding: 3 * unit }]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[
              styles.segment,
              { paddingVertical: 6 * unit, paddingHorizontal: 14 * unit, borderRadius: 999 },
              active && { backgroundColor: colors.accent },
            ]}
          >
            <Text style={[styles.segmentLabel, { fontSize: 13 * unit }, active && { color: colors.dark }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

type StepperProps = {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
};

export function Stepper({ value, min, max, onChange, format = String }: StepperProps) {
  const { unit } = useFrame();
  const btn = (label: string, next: number, enabled: boolean) => (
    <Pressable
      onPress={() => enabled && onChange(next)}
      disabled={!enabled}
      accessibilityRole="button"
      accessibilityLabel={label === '−' ? 'Decrease' : 'Increase'}
      style={[styles.stepBtn, { width: 30 * unit, height: 30 * unit, borderRadius: 15 * unit }, !enabled && styles.disabled]}
    >
      <Text style={[styles.stepLabel, { fontSize: 18 * unit, lineHeight: 22 * unit }]}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={styles.stepper}>
      {btn('−', value - 1, value > min)}
      <Text style={[styles.stepValue, { fontSize: 16 * unit, minWidth: 64 * unit }]}>{format(value)}</Text>
      {btn('+', value + 1, value < max)}
    </View>
  );
}

type SliderProps = {
  /** 0..1 */
  value: number;
  onChange: (value: number) => void;
  /** A tap or drag has begun (e.g. to stop a scroll view taking the gesture). */
  onSlidingStart?: () => void;
  /** The tap or drag is over, at this value. */
  onSlidingEnd?: (value: number) => void;
  /** Values snap to multiples of this. */
  step?: number;
  /** Width in frame units. */
  width?: number;
  accessibilityLabel: string;
  /** What a screen reader says for the value. */
  valueText?: string;
};

/** A horizontal slider from 0 to 1. Tap anywhere along it, or drag the knob. */
export function Slider({
  value,
  onChange,
  onSlidingStart,
  onSlidingEnd,
  step = 0.05,
  width = 170,
  accessibilityLabel,
  valueText,
}: SliderProps) {
  const { unit } = useFrame();
  const w = width * unit;
  const h = 36 * unit;
  const knob = 22 * unit;
  const trackH = 6 * unit;
  const travel = w - knob;
  /** Where the press started, and the last value sent. */
  const drag = useRef<{ x0: number; pageX0: number; last: number } | null>(null);

  const snap = (v: number) => {
    const stepped = Math.round(Math.max(0, Math.min(1, v)) / step) * step;
    return Math.round(stepped * 1000) / 1000;
  };
  /** `x` is measured from the slider's left edge. */
  const slideTo = (x: number) => {
    const d = drag.current;
    if (!d || travel <= 0) return;
    const v = snap((x - knob / 2) / travel);
    if (v === d.last) return;
    d.last = v;
    onChange(v);
  };
  const finish = () => {
    const d = drag.current;
    drag.current = null;
    if (d) onSlidingEnd?.(d.last);
  };

  const knobLeft = Math.max(0, Math.min(1, value)) * travel;
  const trackTop = (h - trackH) / 2;

  return (
    <View
      style={{ width: w, height: h }}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
      aria-valuetext={valueText}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        const name = e.nativeEvent.actionName;
        if (name !== 'increment' && name !== 'decrement') return;
        const v = snap(value + (name === 'increment' ? 0.1 : -0.1));
        onChange(v);
        onSlidingEnd?.(v);
      }}
      onStartShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => {
        // The parts inside ignore touches, so locationX is from the slider's own edge.
        const { locationX, pageX } = e.nativeEvent;
        drag.current = { x0: locationX, pageX0: pageX, last: value };
        onSlidingStart?.();
        slideTo(locationX);
      }}
      onResponderMove={(e) => {
        const d = drag.current;
        if (d) slideTo(d.x0 + e.nativeEvent.pageX - d.pageX0);
      }}
      onResponderRelease={finish}
      onResponderTerminate={finish}
    >
      <View
        pointerEvents="none"
        style={[styles.sliderTrack, { left: knob / 2, right: knob / 2, top: trackTop, height: trackH, borderRadius: trackH / 2 }]}
      />
      <View
        pointerEvents="none"
        style={[styles.sliderFill, { left: knob / 2, width: knobLeft, top: trackTop, height: trackH, borderRadius: trackH / 2 }]}
      />
      <View
        pointerEvents="none"
        style={[styles.sliderKnob, { left: knobLeft, top: (h - knob) / 2, width: knob, height: knob, borderRadius: knob / 2, borderWidth: 3 * unit }]}
      />
    </View>
  );
}

/** Round button that switches every sound (music and effects) off and on. */
export function SoundToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const { unit } = useFrame();
  const d = 40 * unit;
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="switch"
      accessibilityLabel="Sound"
      accessibilityState={{ checked: on }}
      style={({ pressed }) => [
        styles.iconBtn,
        { width: d, height: d, borderRadius: d / 2 },
        !on && { opacity: 0.6 },
        pressed && { transform: [{ scale: 0.92 }] },
      ]}
    >
      <SpeakerIcon size={d * 0.56} color={colors.text} waves={on} />
      {!on && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: d * 0.72,
            height: 3 * unit,
            borderRadius: 2,
            backgroundColor: colors.accent,
            transform: [{ rotate: '-45deg' }],
          }}
        />
      )}
    </Pressable>
  );
}

/**
 * A loudspeaker drawn from shapes (a character's position depends on each
 * platform's font): box, cone, and two sound waves. Centred in its box.
 */
function SpeakerIcon({ size: s, color, waves }: { size: number; color: string; waves: boolean }) {
  const t = 0.08 * s;
  /** A sound wave: the right-hand quarter of a ring centred on the cone's mouth. */
  const wave = (r: number) => (
    <View
      style={{
        position: 'absolute',
        left: (0.5 - r) * s,
        top: (0.5 - r) * s,
        width: 2 * r * s,
        height: 2 * r * s,
        borderRadius: r * s,
        borderWidth: t,
        borderColor: 'transparent',
        borderRightColor: color,
      }}
    />
  );
  return (
    <View style={{ width: s, height: s }}>
      {/* Box */}
      <View style={{ position: 'absolute', left: 0.16 * s, top: 0.36 * s, width: 0.2 * s, height: 0.28 * s, backgroundColor: color }} />
      {/* Cone: a triangle whose wide end faces right */}
      <View
        style={{
          position: 'absolute',
          left: 0.22 * s,
          top: 0.22 * s,
          width: 0,
          height: 0,
          borderTopWidth: 0.28 * s,
          borderBottomWidth: 0.28 * s,
          borderRightWidth: 0.28 * s,
          borderTopColor: 'transparent',
          borderBottomColor: 'transparent',
          borderRightColor: color,
        }}
      />
      {waves && wave(0.2)}
      {waves && wave(0.34)}
    </View>
  );
}

export function IconButton({ label, onPress, accessibilityLabel }: { label: string; onPress: () => void; accessibilityLabel: string }) {
  const { unit } = useFrame();
  const d = 34 * unit;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [styles.iconBtn, { width: d, height: d, borderRadius: d / 2 }, pressed && { transform: [{ scale: 0.92 }] }]}
    >
      <Text style={{ color: colors.text, fontSize: 15 * unit, fontWeight: '900' }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: {
    backgroundColor: colors.accent,
    borderBottomColor: colors.accentDark,
  },
  secondary: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  ghost: {
    backgroundColor: 'transparent',
  },
  disabled: {
    opacity: 0.35,
  },
  label: {
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  segment: {
    alignItems: 'center',
  },
  segmentLabel: {
    color: colors.text,
    fontWeight: '800',
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  stepLabel: {
    color: colors.text,
    fontWeight: '900',
  },
  stepValue: {
    color: colors.text,
    fontWeight: '900',
    textAlign: 'center',
  },
  sliderTrack: {
    position: 'absolute',
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  sliderFill: {
    position: 'absolute',
    backgroundColor: colors.accent,
  },
  sliderKnob: {
    position: 'absolute',
    backgroundColor: '#ffffff',
    borderColor: colors.accent,
  },
  iconBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.35)',
  },
});
