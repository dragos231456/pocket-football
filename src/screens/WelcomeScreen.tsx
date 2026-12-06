import { StyleSheet, Text, View } from 'react-native';

import { FlagDisc } from '../components/FlagDisc';
import { GrassBackground } from '../components/GrassBackground';
import { useFrame } from '../components/PhoneFrame';
import { Button, SoundToggle } from '../components/ui';
import { COUNTRY_BY_CODE } from '../data/countries';
import { soundOn, toggleSoundPatch, useSettings } from '../state/settings';
import { colors } from '../theme';

type Props = { onPlay: () => void; onSettings: () => void };

/** Decorative discs scattered around the title: [country, x%, y%, size]. */
const DECOR: [string, number, number, number][] = [
  ['ca', 9, 22, 62],
  ['br', 16, 68, 54],
  ['gb-sct', 5, 50, 40],
  ['ar', 85, 18, 58],
  ['jp', 80, 66, 52],
  ['ng', 92, 46, 42],
];

export function WelcomeScreen({ onPlay, onSettings }: Props) {
  const { unit } = useFrame();
  const { settings, update } = useSettings();

  return (
    <View style={styles.root}>
      <GrassBackground dim={0.35} />

      {DECOR.map(([code, x, y, size]) => {
        const c = COUNTRY_BY_CODE[code];
        if (!c) return null;
        const d = size * unit;
        return (
          <FlagDisc
            key={code}
            flag={c.flag}
            size={d}
            style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, marginLeft: -d / 2, opacity: 0.9 }}
          />
        );
      })}
      <View style={[styles.ball, { width: 22 * unit, height: 22 * unit, borderRadius: 11 * unit, left: '24%', top: '80%' }]} />

      <View style={styles.center} pointerEvents="box-none">
        <Text style={[styles.kicker, { fontSize: 20 * unit, letterSpacing: 10 * unit }]}>POCKET</Text>
        <Text
          style={[
            styles.title,
            { fontSize: 58 * unit, letterSpacing: 3 * unit, textShadowRadius: 0, textShadowOffset: { width: 0, height: 4 * unit } },
          ]}
        >
          FOOTBALL
        </Text>
        <View style={{ height: 26 * unit }} />
        <Button label="Play" size="lg" onPress={onPlay} style={{ minWidth: 220 * unit }} />
        <View style={{ height: 14 * unit }} />
        <Button label="Settings" variant="secondary" onPress={onSettings} style={{ minWidth: 220 * unit }} />
      </View>

      <View style={[styles.topRight, { top: 14 * unit, right: 16 * unit }]}>
        <SoundToggle on={soundOn(settings)} onToggle={() => update(toggleSoundPatch(settings))} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kicker: {
    color: colors.text,
    fontWeight: '900',
  },
  title: {
    color: colors.accent,
    fontWeight: '900',
    fontStyle: 'italic',
    textShadowColor: 'rgba(0,0,0,0.45)',
  },
  topRight: {
    position: 'absolute',
  },
  ball: {
    position: 'absolute',
    backgroundColor: '#fff',
    borderWidth: 2,
    borderColor: '#222',
  },
});
