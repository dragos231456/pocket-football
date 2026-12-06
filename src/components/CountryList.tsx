import { memo, useCallback, useEffect, useRef } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { COUNTRIES, type Country } from '../data/countries';
import { colors, TEAM_LABELS } from '../theme';
import { FlagDisc } from './FlagDisc';
import { useFrame } from './PhoneFrame';

type Props = {
  team: 0 | 1;
  selected: string | null;
  onSelect: (code: string) => void;
  /** Change this to scroll the selected country into view (e.g. after "Random"). */
  revealToken: number;
};

/** A scrollable list of every country, one per team, down one edge of the screen. */
export function CountryList({ team, selected, onSelect, revealToken }: Props) {
  const { unit } = useFrame();
  const rowH = Math.round(42 * unit);
  const listRef = useRef<FlatList<Country>>(null);
  const color = colors.team[team];

  useEffect(() => {
    if (!revealToken || !selected) return;
    const index = COUNTRIES.findIndex((c) => c.code === selected);
    if (index >= 0) listRef.current?.scrollToIndex({ index, viewPosition: 0.5, animated: true });
    // Only scroll when asked to, not on every tap.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealToken]);

  const renderItem = useCallback(
    ({ item }: { item: Country }) => (
      <Row country={item} active={item.code === selected} color={color} height={rowH} unit={unit} onSelect={onSelect} />
    ),
    [selected, color, rowH, unit, onSelect],
  );

  return (
    <View style={[styles.wrap, { borderColor: color }]}>
      <View style={[styles.header, { backgroundColor: color, paddingVertical: 6 * unit }]}>
        <Text style={[styles.headerText, { fontSize: 13 * unit }]}>{TEAM_LABELS[team]}</Text>
      </View>
      <FlatList
        ref={listRef}
        data={COUNTRIES}
        keyExtractor={(c) => c.code}
        renderItem={renderItem}
        extraData={selected}
        getItemLayout={(_, index) => ({ length: rowH, offset: rowH * index, index })}
        initialNumToRender={14}
        windowSize={7}
        showsVerticalScrollIndicator
        nestedScrollEnabled
      />
    </View>
  );
}

type RowProps = {
  country: Country;
  active: boolean;
  color: string;
  height: number;
  unit: number;
  onSelect: (code: string) => void;
};

const Row = memo(function Row({ country, active, color, height, unit, onSelect }: RowProps) {
  return (
    <Pressable
      onPress={() => onSelect(country.code)}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [
        styles.row,
        { height, paddingHorizontal: 8 * unit },
        active && { backgroundColor: color },
        pressed && !active && { backgroundColor: 'rgba(255,255,255,0.08)' },
      ]}
    >
      <FlagDisc flag={country.flag} size={28 * unit} />
      <Text numberOfLines={1} style={[styles.name, { fontSize: 13 * unit, marginLeft: 8 * unit }, active && styles.nameActive]}>
        {country.name}
      </Text>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: colors.panel,
    borderWidth: 2,
    borderRadius: 14,
    overflow: 'hidden',
  },
  header: {
    alignItems: 'center',
  },
  headerText: {
    color: '#fff',
    fontWeight: '900',
    letterSpacing: 3,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  name: {
    flex: 1,
    color: colors.text,
    fontWeight: '700',
  },
  nameActive: {
    fontWeight: '900',
  },
});
