import { StyleSheet, Text, View } from 'react-native';

import { audio } from '../audio/audio';
import { useSettings, volumeLevel, volumePatch, type SoundChannel } from '../state/settings';
import { colors } from '../theme';
import { useFrame } from './PhoneFrame';
import { Slider } from './ui';

type Props = {
  channel: SoundChannel;
  onSlidingStart?: () => void;
  onSlidingEnd?: () => void;
};

/**
 * Volume slider for the music or the sound effects, with the level beside it.
 * Sliding all the way down switches that sound off. While all sound is muted
 * (the round speaker button) the slider is dimmed; moving it unmutes.
 */
export function VolumeSlider({ channel, onSlidingStart, onSlidingEnd }: Props) {
  const { unit } = useFrame();
  const { settings, update } = useSettings();
  const level = volumeLevel(settings, channel);
  const { muted } = settings;
  const shown = muted ? 'MUTED' : level > 0 ? `${Math.round(level * 100)}%` : 'OFF';

  return (
    <View style={[styles.row, { gap: 8 * unit }, muted && styles.muted]}>
      <Slider
        value={level}
        onChange={(v) => update(volumePatch(channel, v))}
        onSlidingStart={() => {
          // Touching a slider brings the sound back, even before it moves.
          if (muted) update({ muted: false });
          onSlidingStart?.();
        }}
        onSlidingEnd={(v) => {
          // The music is heard while sliding; play a kick so the effects level can be heard too.
          if (channel === 'sfx' && v > 0) {
            audio.setSfxLevel(v);
            audio.play('kick', 0.8);
          }
          onSlidingEnd?.();
        }}
        accessibilityLabel={channel === 'music' ? 'Music volume' : 'Sound effects volume'}
        valueText={shown}
      />
      <Text style={[styles.value, { fontSize: 13 * unit, width: 52 * unit }]}>{shown}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  muted: {
    opacity: 0.45,
  },
  value: {
    color: colors.text,
    fontWeight: '900',
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
});
