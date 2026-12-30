import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { gameConfig } from '../config/gameConfig';
import type { MatchRules } from '../engine/match';
import type { ShotStyle } from '../game/MatchController';

export type MatchMode = 'goals' | 'time';

export type Settings = {
  /** Every sound off (the round speaker button). The volume levels are kept. */
  muted: boolean;
  /** Music volume 0..1; 0 = no music. */
  musicVolume: number;
  /** Sound effects volume 0..1; 0 = no effects. */
  sfxVolume: number;
  /** Swipe towards the target, or pull back away from it. */
  shotStyle: ShotStyle;
  matchMode: MatchMode;
  goalTarget: number;
  minutes: number;
};

export const DEFAULT_SETTINGS: Settings = {
  muted: false,
  musicVolume: 0.6,
  sfxVolume: 1,
  shotStyle: 'forward',
  matchMode: 'goals',
  goalTarget: gameConfig.MATCH.defaultGoalTarget,
  minutes: gameConfig.MATCH.defaultMinutes,
};

export const GOAL_TARGET_RANGE = { min: 1, max: 20 };
export const MINUTES_RANGE = { min: 1, max: 10 };

const STORAGE_KEY = 'pocket-football/settings/v1';
/** Wait this long after the last change before saving, so dragging a slider saves once. */
const SAVE_DELAY_MS = 300;

/** Saved settings, with defaults for anything missing or malformed. */
function fromStorage(raw: string): Settings {
  const saved = JSON.parse(raw) as Record<string, unknown>;
  const s: Settings = { ...DEFAULT_SETTINGS };
  // Before the volume sliders, music and effects were just switched on or off.
  if (saved.music === false && saved.musicVolume === undefined) s.musicVolume = 0;
  if (saved.sfx === false && saved.sfxVolume === undefined) s.sfxVolume = 0;
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
    if (typeof saved[key] === typeof DEFAULT_SETTINGS[key]) (s as Record<keyof Settings, unknown>)[key] = saved[key];
  }
  return s;
}

export type SoundChannel = 'music' | 'sfx';

/** A channel's slider level, 0..1. Kept while everything is muted. */
export function volumeLevel(s: Settings, channel: SoundChannel): number {
  return channel === 'music' ? s.musicVolume : s.sfxVolume;
}

/** What is actually heard on a channel: nothing while muted. */
export function audibleLevel(s: Settings, channel: SoundChannel): number {
  return s.muted ? 0 : volumeLevel(s, channel);
}

/** Whether any sound can be heard, as the round speaker button shows. */
export function soundOn(s: Settings): boolean {
  return audibleLevel(s, 'music') > 0 || audibleLevel(s, 'sfx') > 0;
}

/** Moving a slider sets that level and unmutes, so the change can be heard. */
export function volumePatch(channel: SoundChannel, level: number): Partial<Settings> {
  return channel === 'music' ? { musicVolume: level, muted: false } : { sfxVolume: level, muted: false };
}

/**
 * The round speaker button: every sound off, or back on at the slider
 * levels (the default levels if both sliders were turned right down).
 */
export function toggleSoundPatch(s: Settings): Partial<Settings> {
  if (soundOn(s)) return { muted: true };
  if (s.musicVolume === 0 && s.sfxVolume === 0) {
    return { muted: false, musicVolume: DEFAULT_SETTINGS.musicVolume, sfxVolume: DEFAULT_SETTINGS.sfxVolume };
  }
  return { muted: false };
}

type SettingsContextValue = {
  settings: Settings;
  loaded: boolean;
  update: (patch: Partial<Settings>) => void;
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  /** Changed since loading, so there is something to save. */
  const dirty = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (raw) setSettings(fromStorage(raw));
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  const update = useCallback((patch: Partial<Settings>) => {
    dirty.current = true;
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  useEffect(() => {
    if (!dirty.current) return;
    const timer = setTimeout(() => {
      // Only what differs from the defaults is saved, so a new default (e.g. in
      // gameConfig) still reaches anyone who never changed that setting.
      const changed = Object.fromEntries(
        Object.entries(settings).filter(([key, value]) => value !== DEFAULT_SETTINGS[key as keyof Settings]),
      );
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(changed)).catch(() => {});
    }, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [settings]);

  const value = useMemo(() => ({ settings, loaded, update }), [settings, loaded, update]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside <SettingsProvider>');
  return ctx;
}

export function rulesFromSettings(s: Settings): MatchRules {
  return s.matchMode === 'time' ? { mode: 'time', seconds: s.minutes * 60 } : { mode: 'goals', goalTarget: s.goalTarget };
}
