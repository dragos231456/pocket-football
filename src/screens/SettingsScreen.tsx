import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { GrassBackground } from '../components/GrassBackground';
import { useFrame } from '../components/PhoneFrame';
import { Button, Segmented, Stepper } from '../components/ui';
import { VolumeSlider } from '../components/VolumeSlider';
import type { ShotStyle } from '../game/MatchController';
import { GOAL_TARGET_RANGE, MINUTES_RANGE, useSettings, type MatchMode } from '../state/settings';
import { colors } from '../theme';

export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const { unit } = useFrame();
  const { settings, update } = useSettings();
  // While a slider is being dragged the list must not scroll, or it would take the drag.
  const [sliding, setSliding] = useState(false);
  const slidingProps = { onSlidingStart: () => setSliding(true), onSlidingEnd: () => setSliding(false) };

  return (
    <View style={styles.root}>
      <GrassBackground dim={0.55} />
      <View style={[styles.header, { paddingHorizontal: 16 * unit, paddingTop: 12 * unit }]}>
        <Button label="‹ Back" variant="secondary" size="sm" onPress={onBack} />
        <Text style={[styles.title, { fontSize: 26 * unit }]}>SETTINGS</Text>
        <View style={{ width: 80 * unit }} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll} scrollEnabled={!sliding}>
        <View style={[styles.panel, { width: 460 * unit, padding: 14 * unit, paddingHorizontal: 22 * unit, borderRadius: 18 * unit }]}>
          <Row label="Music">
            <VolumeSlider channel="music" {...slidingProps} />
          </Row>
          <Row label="Sound effects">
            <VolumeSlider channel="sfx" {...slidingProps} />
          </Row>
          <Row label="Shooting">
            <Segmented<ShotStyle>
              options={[
                { value: 'forward', label: 'SWIPE FORWARD' },
                { value: 'back', label: 'PULL BACK' },
              ]}
              value={settings.shotStyle}
              onChange={(v) => update({ shotStyle: v })}
            />
          </Row>
          <Row label="Match type">
            <Segmented<MatchMode>
              options={[
                { value: 'goals', label: 'FIRST TO X' },
                { value: 'time', label: 'TIMED' },
              ]}
              value={settings.matchMode}
              onChange={(v) => update({ matchMode: v })}
            />
          </Row>
          {settings.matchMode === 'goals' ? (
            <Row label="Goals to win">
              <Stepper
                value={settings.goalTarget}
                min={GOAL_TARGET_RANGE.min}
                max={GOAL_TARGET_RANGE.max}
                onChange={(v) => update({ goalTarget: v })}
              />
            </Row>
          ) : (
            <Row label="Match length">
              <Stepper
                value={settings.minutes}
                min={MINUTES_RANGE.min}
                max={MINUTES_RANGE.max}
                onChange={(v) => update({ minutes: v })}
                format={(v) => `${v} min`}
              />
            </Row>
          )}
          <Text style={[styles.note, { fontSize: 11 * unit, marginTop: 10 * unit }]}>
            {settings.matchMode === 'goals'
              ? `The first team to score ${settings.goalTarget} ${settings.goalTarget === 1 ? 'goal' : 'goals'} wins.`
              : `Most goals after ${settings.minutes} ${settings.minutes === 1 ? 'minute' : 'minutes'} wins. A draw goes to golden goal.`}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  const { unit } = useFrame();
  return (
    <View style={[styles.row, { paddingVertical: 9 * unit, borderBottomWidth: 1 }]}>
      <Text style={[styles.rowLabel, { fontSize: 15 * unit }]}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    color: colors.text,
    fontWeight: '900',
    letterSpacing: 2,
  },
  scroll: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  panel: {
    maxWidth: '92%',
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.panelBorder,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  rowLabel: {
    color: colors.text,
    fontWeight: '800',
  },
  note: {
    color: colors.textDim,
    textAlign: 'center',
  },
});
