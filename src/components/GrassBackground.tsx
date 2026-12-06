import { StyleSheet, View } from 'react-native';

import { colors } from '../theme';

/** Mown-grass stripes filling the parent. */
export function GrassBackground({ stripes = 12, dim = 0 }: { stripes?: number; dim?: number }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={styles.row}>
        {Array.from({ length: stripes }, (_, i) => (
          <View key={i} style={{ flex: 1, backgroundColor: i % 2 ? colors.grassA : colors.grassB }} />
        ))}
      </View>
      {dim > 0 && <View style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(3,14,8,${dim})` }]} />}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row' },
});
