import { Image, StyleSheet, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from 'react-native';

type Props = {
  flag: ImageSourcePropType;
  /** Diameter in pixels. */
  size: number;
  style?: StyleProp<ViewStyle>;
};

/**
 * A round disc with a country flag filling it edge to edge. Flags never get a
 * border: which side a team plays on is shown elsewhere, not around the flag.
 */
export function FlagDisc({ flag, size, style }: Props) {
  return (
    <View style={[styles.disc, { width: size, height: size, borderRadius: size / 2 }, style]}>
      <Image source={flag} style={styles.flag} resizeMode="cover" />
      {/* A soft highlight so the disc reads as a rounded puck, not a flat sticker. */}
      <View
        pointerEvents="none"
        style={[
          styles.shine,
          { width: size * 0.5, height: size * 0.28, borderRadius: size, top: size * 0.08, left: size * 0.16 },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  disc: {
    overflow: 'hidden',
    backgroundColor: '#ddd',
  },
  flag: {
    width: '100%',
    height: '100%',
  },
  shine: {
    position: 'absolute',
    backgroundColor: 'rgba(255,255,255,0.28)',
    transform: [{ rotate: '-20deg' }],
  },
});
