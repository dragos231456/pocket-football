import * as ScreenOrientation from 'expo-screen-orientation';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { audio } from './src/audio/audio';
import { PhoneFrame } from './src/components/PhoneFrame';
import type { MatchRules } from './src/engine/match';
import { MatchScreen } from './src/screens/MatchScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { TeamSelectScreen } from './src/screens/TeamSelectScreen';
import { WelcomeScreen } from './src/screens/WelcomeScreen';
import { audibleLevel, rulesFromSettings, SettingsProvider, useSettings } from './src/state/settings';

type Screen =
  | { name: 'welcome' }
  | { name: 'settings' }
  | { name: 'teams' }
  | { name: 'match'; home: string; away: string; rules: MatchRules; id: number };

export default function App() {
  useEffect(() => {
    if (Platform.OS !== 'web') {
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
    }
  }, []);

  return (
    <SafeAreaProvider>
      <SettingsProvider>
        <StatusBar hidden />
        <PhoneFrame>
          <Game />
        </PhoneFrame>
      </SettingsProvider>
    </SafeAreaProvider>
  );
}

/** Switches between the four screens. */
function Game() {
  const { settings, loaded } = useSettings();
  const [screen, setScreen] = useState<Screen>({ name: 'welcome' });
  const [lastPicks, setLastPicks] = useState<[string | null, string | null]>([null, null]);

  const musicLevel = audibleLevel(settings, 'music');
  const sfxLevel = audibleLevel(settings, 'sfx');
  useEffect(() => {
    if (loaded) audio.setMusicLevel(musicLevel);
  }, [loaded, musicLevel]);
  useEffect(() => {
    audio.setSfxLevel(sfxLevel);
  }, [sfxLevel]);

  switch (screen.name) {
    case 'welcome':
      return <WelcomeScreen onPlay={() => setScreen({ name: 'teams' })} onSettings={() => setScreen({ name: 'settings' })} />;
    case 'settings':
      return <SettingsScreen onBack={() => setScreen({ name: 'welcome' })} />;
    case 'teams':
      return (
        <TeamSelectScreen
          initial={lastPicks}
          onBack={() => setScreen({ name: 'welcome' })}
          onStart={(home, away) => {
            setLastPicks([home, away]);
            setScreen({ name: 'match', home, away, rules: rulesFromSettings(settings), id: Date.now() });
          }}
        />
      );
    case 'match':
      return (
        <MatchScreen
          key={screen.id}
          home={screen.home}
          away={screen.away}
          rules={screen.rules}
          onQuit={() => setScreen({ name: 'welcome' })}
          onNewTeams={() => setScreen({ name: 'teams' })}
        />
      );
  }
}
