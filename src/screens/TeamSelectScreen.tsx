import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { CountryList } from '../components/CountryList';
import { FlagDisc } from '../components/FlagDisc';
import { GrassBackground } from '../components/GrassBackground';
import { useFrame } from '../components/PhoneFrame';
import { Button } from '../components/ui';
import { COUNTRIES, COUNTRY_BY_CODE } from '../data/countries';
import { useSettings } from '../state/settings';
import { colors } from '../theme';

type Props = {
  initial?: [string | null, string | null];
  onBack: () => void;
  onStart: (home: string, away: string) => void;
};

export function TeamSelectScreen({ initial = [null, null], onBack, onStart }: Props) {
  const { unit } = useFrame();
  const { settings } = useSettings();
  const [picks, setPicks] = useState<[string | null, string | null]>(initial);
  const [reveal, setReveal] = useState<[number, number]>([0, 0]);

  const pick = (team: 0 | 1, code: string) => setPicks((p) => (team === 0 ? [code, p[1]] : [p[0], code]));

  const randomPick = (team: 0 | 1) => {
    pick(team, randomCountryCode(picks[team === 0 ? 1 : 0]));
    setReveal((r) => (team === 0 ? [r[0] + 1, r[1]] : [r[0], r[1] + 1]));
  };

  const rulesText =
    settings.matchMode === 'goals'
      ? `First to ${settings.goalTarget} ${settings.goalTarget === 1 ? 'goal' : 'goals'}`
      : `${settings.minutes} minute match`;

  const slot = (team: 0 | 1) => {
    const c = picks[team] ? COUNTRY_BY_CODE[picks[team]!] : null;
    const d = 78 * unit;
    return (
      <View style={[styles.slot, { width: 120 * unit }]}>
        {c ? (
          <FlagDisc flag={c.flag} size={d} />
        ) : (
          <View
            style={[
              styles.empty,
              { width: d, height: d, borderRadius: d / 2, borderColor: colors.team[team], borderWidth: 3 * unit },
            ]}
          >
            <Text style={{ color: colors.textDim, fontSize: 30 * unit, fontWeight: '900' }}>?</Text>
          </View>
        )}
        <Text numberOfLines={2} style={[styles.slotName, { fontSize: 13 * unit, marginTop: 6 * unit, minHeight: 34 * unit }]}>
          {c ? c.name : team === 0 ? 'Pick from the left' : 'Pick from the right'}
        </Text>
        <Button label="Random" variant="secondary" size="sm" onPress={() => randomPick(team)} />
      </View>
    );
  };

  const ready = picks[0] !== null && picks[1] !== null;

  return (
    <View style={styles.root}>
      <GrassBackground dim={0.5} />
      <View style={[styles.row, { padding: 10 * unit, gap: 10 * unit }]}>
        <View style={styles.side}>
          <CountryList team={0} selected={picks[0]} onSelect={(c) => pick(0, c)} revealToken={reveal[0]} />
        </View>

        <View style={styles.center}>
          <View style={styles.topBar}>
            <Button label="‹ Back" variant="secondary" size="sm" onPress={onBack} />
          </View>
          <Text style={[styles.title, { fontSize: 20 * unit, marginBottom: 10 * unit }]}>PICK YOUR TEAMS</Text>
          <View style={styles.vsRow}>
            {slot(0)}
            <Text style={[styles.vs, { fontSize: 24 * unit, marginTop: 26 * unit }]}>VS</Text>
            {slot(1)}
          </View>
          <View style={{ height: 14 * unit }} />
          <Button label="Kick off" size="md" disabled={!ready} onPress={() => ready && onStart(picks[0]!, picks[1]!)} />
          <Text style={[styles.rules, { fontSize: 11 * unit, marginTop: 8 * unit }]}>{rulesText}</Text>
        </View>

        <View style={styles.side}>
          <CountryList team={1} selected={picks[1]} onSelect={(c) => pick(1, c)} revealToken={reveal[1]} />
        </View>
      </View>
    </View>
  );
}

/** Any country other than `exclude`. */
function randomCountryCode(exclude: string | null): string {
  let code: string;
  do {
    code = COUNTRIES[Math.floor(Math.random() * COUNTRIES.length)].code;
  } while (code === exclude);
  return code;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  row: { flex: 1, flexDirection: 'row' },
  side: { width: '28%' },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  title: {
    color: colors.text,
    fontWeight: '900',
    letterSpacing: 2,
  },
  vsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  vs: {
    color: colors.accent,
    fontWeight: '900',
    fontStyle: 'italic',
    marginHorizontal: 6,
  },
  slot: {
    alignItems: 'center',
  },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    borderStyle: 'dashed',
  },
  slotName: {
    color: colors.text,
    fontWeight: '800',
    textAlign: 'center',
  },
  rules: {
    color: colors.textDim,
    fontWeight: '700',
  },
});
