import { StyleSheet, Text, View } from 'react-native';

import type { Country } from '../data/countries';
import type { TeamIndex } from '../engine/types';
import { colors } from '../theme';
import { FlagDisc } from './FlagDisc';
import { useFrame } from './PhoneFrame';

type Props = {
  teams: [Country, Country];
  score: [number, number];
  turn: TeamIndex;
  showTurn: boolean;
  centerText: string;
  centerSub?: string;
};

export function Scoreboard({ teams, score, turn, showTurn, centerText, centerSub }: Props) {
  const { unit } = useFrame();

  const side = (team: TeamIndex) => {
    const c = teams[team];
    const onTurn = showTurn && turn === team;
    const flag = <FlagDisc flag={c.flag} size={36 * unit} />;
    // Centred on the bar's height; long names wrap onto a second line.
    const name = (
      <Text
        numberOfLines={2}
        style={[styles.name, { fontSize: 15 * unit, lineHeight: 17 * unit, textAlign: team === 0 ? 'left' : 'right' }]}
      >
        {c.name}
      </Text>
    );
    const scoreBox = (
      <View style={[styles.scoreBox, { backgroundColor: colors.team[team], minWidth: 30 * unit, paddingHorizontal: 6 * unit, borderRadius: 6 * unit }]}>
        <Text style={[styles.score, { fontSize: 18 * unit }]}>{score[team]}</Text>
      </View>
    );
    // On the clock side of the score, pointing back at it. Always laid out
    // (just hidden) so nothing shifts when the turn changes.
    const turnLabel = (
      <Text numberOfLines={1} style={[styles.turn, { fontSize: 10 * unit, opacity: onTurn ? 1 : 0 }]}>
        {team === 0 ? '◀ YOUR TURN' : 'YOUR TURN ▶'}
      </Text>
    );
    return (
      <View
        style={[
          styles.side,
          { gap: 7 * unit, paddingHorizontal: 8 * unit, borderRadius: 10 * unit },
          team === 1 && { justifyContent: 'flex-end' },
          onTurn && { backgroundColor: 'rgba(255,255,255,0.12)' },
        ]}
      >
        {team === 0 ? (
          <>
            {flag}
            {name}
            {scoreBox}
            {turnLabel}
          </>
        ) : (
          <>
            {turnLabel}
            {scoreBox}
            {name}
            {flag}
          </>
        )}
      </View>
    );
  };

  return (
    <View style={[styles.bar, { gap: 8 * unit }]}>
      {side(0)}
      <View style={[styles.center, { minWidth: 100 * unit }]}>
        <Text style={[styles.centerText, { fontSize: 15 * unit }]}>{centerText}</Text>
        {centerSub ? <Text style={[styles.centerSub, { fontSize: 9 * unit }]}>{centerSub}</Text> : null}
      </View>
      {side(1)}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  side: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
  },
  name: {
    flexShrink: 1,
    color: colors.text,
    fontWeight: '800',
  },
  turn: {
    flexShrink: 0,
    color: colors.accent,
    fontWeight: '900',
    letterSpacing: 1,
  },
  scoreBox: {
    alignItems: 'center',
  },
  score: {
    color: '#fff',
    fontWeight: '900',
  },
  center: {
    alignItems: 'center',
  },
  centerText: {
    color: colors.text,
    fontWeight: '900',
    letterSpacing: 1,
    fontVariant: ['tabular-nums'],
  },
  centerSub: {
    color: colors.accent,
    fontWeight: '900',
    letterSpacing: 1,
  },
});
