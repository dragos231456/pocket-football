import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Animated, AppState, Easing, Platform, StyleSheet, Text, View } from 'react-native';

import { audio } from '../audio/audio';
import { FlagDisc } from '../components/FlagDisc';
import { useFrame } from '../components/PhoneFrame';
import { AimArrow, Ball, Disc } from '../components/Pieces';
import { fieldWidthToFill, Pitch } from '../components/Pitch';
import { Scoreboard } from '../components/Scoreboard';
import { Button, IconButton, SoundToggle } from '../components/ui';
import { VolumeSlider } from '../components/VolumeSlider';
import { COUNTRY_BY_CODE, type Country } from '../data/countries';
import type { MatchEvent, MatchRules } from '../engine/match';
import type { TeamIndex } from '../engine/types';
import { MatchController, type Aim } from '../game/MatchController';
import { isPhoneBrowser, onTurnedUpright } from '../pwa/phoneBrowser';
import { soundOn, toggleSoundPatch, useSettings } from '../state/settings';
import { colors } from '../theme';

type Props = {
  home: string;
  away: string;
  rules: MatchRules;
  onQuit: () => void;
  onNewTeams: () => void;
};

/** The big centre-screen message: GOAL!, or time up. */
type Banner = { key: number; title: string; sub?: string; team?: TeamIndex; ms: number };

const useNativeDriver = Platform.OS !== 'web';
/**
 * Show how hard you are about to shoot while aiming. Web on a computer and
 * development builds show it; release builds on phones (the web version
 * included) keep the power hidden, so you judge it by how fast you swipe.
 */
const SHOW_SHOT_POWER = (Platform.OS === 'web' && !isPhoneBrowser) || __DEV__;
/** Height of the scoreboard bar, in frame units. */
const TOP_BAR_HEIGHT = 46;
let bannerKey = 0;
const makeBanner = (b: Omit<Banner, 'key'>): Banner => ({ ...b, key: ++bannerKey });

export function MatchScreen({ home, away, rules, onQuit, onNewTeams }: Props) {
  const frame = useFrame();
  const { unit } = frame;
  const { settings, update } = useSettings();
  const teams = useMemo(() => [COUNTRY_BY_CODE[home], COUNTRY_BY_CODE[away]] as [Country, Country], [home, away]);

  // The pitch is made as wide as the screen's shape allows, so it fills the
  // space under the scoreboard edge to edge. Fixed for the whole match.
  const [ctl] = useState(() => {
    const aspect = frame.width / (frame.height - TOP_BAR_HEIGHT * unit);
    return new MatchController(rules, fieldWidthToFill(aspect));
  });
  useEffect(() => ctl.setShotStyle(settings.shotStyle), [ctl, settings.shotStyle]);
  const [ui, setUi] = useState(() => ctl.currentSnap());
  const [aim, setAim] = useState<Aim | null>(null);
  const [paused, setPaused] = useState(false);
  const [hasShot, setHasShot] = useState(false);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [area, setArea] = useState<{ w: number; h: number } | null>(null);

  // ── layout: fit the pitch into the space under the scoreboard ────────────
  const { bounds, field } = ctl;
  const worldW = bounds.maxX - bounds.minX;
  const worldH = bounds.maxY - bounds.minY;
  const scale = area ? Math.min(area.w / worldW, area.h / worldH) : 0;
  useEffect(() => ctl.setScale(scale), [ctl, scale]);

  // ── engine → screen ───────────────────────────────────────────────────────
  useEffect(() => {
    const handleEvents = (events: MatchEvent[]) => {
      for (const ev of events) {
        switch (ev.type) {
          case 'hit':
            if (ev.impulse < 25) break;
            if (ev.kind === 'ball') audio.play('ball', clamp(ev.impulse / 650, 0.15, 1));
            else if (ev.kind === 'player') audio.play('wall', clamp(ev.impulse / 1400, 0.12, 0.8));
            else if (ev.kind === 'net') audio.play('wall', clamp(ev.impulse / 2500, 0.05, 0.3));
            else audio.play('wall', clamp(ev.impulse / 1600, 0.1, 1));
            break;
          case 'goal':
            audio.play('goal', 0.8);
            audio.play('cheer');
            setBanner(makeBanner({ title: 'GOAL!', sub: teams[ev.team].name, team: ev.team, ms: 2100 }));
            break;
          case 'kickoff':
            audio.play('whistle', 0.7);
            break;
          case 'goldenGoal':
            audio.play('whistle', 0.8);
            setBanner(makeBanner({ title: 'TIME UP', sub: 'Golden goal — next goal wins!', ms: 2400 }));
            break;
          case 'finished':
            audio.play('whistle', 1);
            break;
        }
      }
    };
    ctl.setListeners({
      onEvents: handleEvents,
      onSnap: setUi,
      onAim: setAim,
      onShot: (power) => {
        audio.play('kick', 0.35 + 0.65 * power);
        setHasShot(true);
      },
    });
  }, [ctl, teams]);

  // Frame loop, kickoff whistle, and pause when the app goes to the background
  // or the phone is turned upright.
  useEffect(() => {
    ctl.start();
    audio.play('whistle', 0.7);
    const interrupt = () => {
      if (ctl.currentSnap().phase === 'finished') return;
      ctl.setPaused(true);
      setPaused(true);
    };
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') interrupt();
    });
    const stopWatchingTurns = onTurnedUpright(interrupt);
    return () => {
      ctl.stop();
      sub.remove();
      stopWatchingTurns();
    };
  }, [ctl]);

  // Banners hide themselves.
  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), banner.ms);
    return () => clearTimeout(t);
  }, [banner]);

  const pause = (p: boolean) => {
    ctl.setPaused(p);
    setPaused(p);
  };

  const restart = () => {
    ctl.restart();
    setPaused(false);
    setHasShot(false);
    audio.play('whistle', 0.7);
    setBanner(null);
  };

  // ── render ────────────────────────────────────────────────────────────────
  return (
    <View style={styles.root}>
      <View style={[styles.top, { height: TOP_BAR_HEIGHT * unit, paddingHorizontal: 10 * unit, gap: 8 * unit }]}>
        <IconButton label="II" accessibilityLabel="Pause" onPress={() => pause(true)} />
        <Scoreboard
          teams={teams}
          score={ui.score}
          turn={ui.turn}
          showTurn={ui.canShoot}
          centerText={ui.clock}
          centerSub={ui.sub}
        />
        <SoundToggle on={soundOn(settings)} onToggle={() => update(toggleSoundPatch(settings))} />
      </View>

      <View style={styles.pitchArea} onLayout={(e) => setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        {scale > 0 && (
          <View testID="pitch" style={{ width: worldW * scale, height: worldH * scale }}>
            <Pitch field={field} bounds={bounds} scale={scale} />
            {ctl.pieces.map((p, i) =>
              p.kind === 'ball' ? (
                <Ball key={p.id} position={ctl.positions[i]} size={p.radius * 2 * scale} />
              ) : (
                <Disc
                  key={p.id}
                  position={ctl.positions[i]}
                  size={p.radius * 2 * scale}
                  flag={teams[p.team!].flag}
                  active={ui.canShoot && ui.turn === p.team && !paused}
                  aiming={aim?.bodyId === p.id}
                />
              ),
            )}
            {aim && (
              <AimArrow
                cx={(aim.cx - bounds.minX) * scale}
                cy={(aim.cy - bounds.minY) * scale}
                fingerX={aim.fingerX * scale}
                fingerY={aim.fingerY * scale}
                aimX={aim.aimX * scale}
                aimY={aim.aimY * scale}
                power={aim.power}
                showPower={SHOW_SHOT_POWER}
                discRadius={aim.radius * scale}
              />
            )}
            {/* Touch layer on top of everything so touch coordinates are pitch-relative. */}
            <View style={StyleSheet.absoluteFill} {...ctl.pan.panHandlers} />

            {!hasShot && ui.canShoot && !aim && (
              <View pointerEvents="none" style={[styles.hint, { bottom: 10 * unit }]}>
                <Text style={[styles.hintText, { fontSize: 12 * unit, paddingHorizontal: 12 * unit, paddingVertical: 5 * unit }]}>
                  {settings.shotStyle === 'back'
                    ? 'Press one of your ringed discs, pull back and let go'
                    : 'Press one of your ringed discs and swipe where it should go'}
                </Text>
              </View>
            )}
          </View>
        )}
      </View>

      {banner && <BannerView banner={banner} teams={teams} />}

      {paused && ui.phase !== 'finished' && (
        <Overlay>
          <Text style={[styles.overlayTitle, { fontSize: 32 * unit, marginBottom: 12 * unit }]}>PAUSED</Text>
          <View style={[styles.volumes, { paddingHorizontal: 16 * unit, paddingVertical: 4 * unit, borderRadius: 14 * unit, marginBottom: 14 * unit }]}>
            {(['music', 'sfx'] as const).map((channel) => (
              <View key={channel} style={styles.volumeRow}>
                <Text style={[styles.volumeLabel, { fontSize: 13 * unit, width: 74 * unit }]}>{channel === 'music' ? 'Music' : 'Effects'}</Text>
                <VolumeSlider channel={channel} />
              </View>
            ))}
          </View>
          <Button label="Resume" onPress={() => pause(false)} style={{ minWidth: 200 * unit }} />
          <View style={{ height: 10 * unit }} />
          <Button label="Restart" variant="secondary" onPress={restart} style={{ minWidth: 200 * unit }} />
          <View style={{ height: 10 * unit }} />
          <Button label="Quit to menu" variant="secondary" onPress={onQuit} style={{ minWidth: 200 * unit }} />
        </Overlay>
      )}

      {ui.phase === 'finished' && ui.winner !== null && (
        <Overlay>
          <FlagDisc flag={teams[ui.winner].flag} size={92 * unit} />
          <Text style={[styles.overlayTitle, { fontSize: 30 * unit, marginTop: 12 * unit }]}>
            {teams[ui.winner].name.toUpperCase()} WIN!
          </Text>
          <Text style={[styles.finalScore, { fontSize: 18 * unit, marginBottom: 16 * unit }]}>
            {teams[0].name} {ui.score[0]} – {ui.score[1]} {teams[1].name}
          </Text>
          <View style={[styles.rowButtons, { gap: 10 * unit }]}>
            <Button label="Rematch" onPress={restart} />
            <Button label="New teams" variant="secondary" onPress={onNewTeams} />
            <Button label="Menu" variant="secondary" onPress={onQuit} />
          </View>
        </Overlay>
      )}
    </View>
  );
}

function Overlay({ children }: { children: ReactNode }) {
  return <View style={[StyleSheet.absoluteFill, styles.overlay]}>{children}</View>;
}

function BannerView({ banner, teams }: { banner: Banner; teams: [Country, Country] }) {
  const { unit } = useFrame();
  const [anim] = useState(() => new Animated.Value(0));
  useEffect(() => {
    anim.setValue(0);
    Animated.timing(anim, { toValue: 1, duration: 320, easing: Easing.out(Easing.back(2)), useNativeDriver }).start();
  }, [banner.key, anim]);

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.bannerWrap]}>
      <Animated.View style={{ alignItems: 'center', transform: [{ scale: anim }] }}>
        {banner.team !== undefined && (
          <FlagDisc flag={teams[banner.team].flag} size={64 * unit} />
        )}
        <Text style={[styles.bannerTitle, { fontSize: 64 * unit, textShadowOffset: { width: 0, height: 4 * unit } }]}>
          {banner.title}
        </Text>
        {banner.sub ? <Text style={[styles.bannerSub, { fontSize: 18 * unit }]}>{banner.sub}</Text> : null}
      </Animated.View>
    </View>
  );
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.stands,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  pitchArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  hint: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  hintText: {
    color: '#fff',
    fontWeight: '800',
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 999,
    overflow: 'hidden',
  },
  volumes: {
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.panelBorder,
  },
  volumeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  volumeLabel: {
    color: colors.text,
    fontWeight: '800',
  },
  overlay: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(3,12,7,0.82)',
  },
  overlayTitle: {
    color: colors.accent,
    fontWeight: '900',
    fontStyle: 'italic',
    letterSpacing: 2,
    textAlign: 'center',
  },
  finalScore: {
    color: colors.text,
    fontWeight: '800',
    textAlign: 'center',
  },
  rowButtons: {
    flexDirection: 'row',
  },
  bannerWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerTitle: {
    color: colors.accent,
    fontWeight: '900',
    fontStyle: 'italic',
    letterSpacing: 4,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 0,
  },
  bannerSub: {
    color: '#fff',
    fontWeight: '900',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 0,
  },
});
