import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../theme';

/** Covers the game while a phone running the web version is held upright. */
export function RotatePrompt() {
  return (
    <View style={[StyleSheet.absoluteFill, styles.root]}>
      <View style={styles.phone}>
        <View style={styles.halfway} />
        <View style={styles.circle} />
      </View>
      <Text style={styles.title}>Turn your phone sideways</Text>
      <Text style={styles.help}>
        Nothing happening? Open Control Centre and switch off the rotation lock.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    backgroundColor: colors.bg,
  },
  phone: {
    width: 150,
    height: 76,
    marginBottom: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 5,
    borderColor: colors.text,
    borderRadius: 16,
    backgroundColor: colors.grassA,
  },
  halfway: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: colors.line,
  },
  circle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.line,
  },
  title: {
    color: colors.accent,
    fontSize: 24,
    fontWeight: '900',
    textAlign: 'center',
  },
  help: {
    marginTop: 12,
    maxWidth: 300,
    color: colors.textDim,
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 21,
    textAlign: 'center',
  },
});
