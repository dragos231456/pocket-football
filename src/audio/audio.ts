import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Platform } from 'react-native';

export type SoundName = 'kick' | 'ball' | 'wall' | 'whistle' | 'goal' | 'cheer';

const SOUNDS: Record<SoundName, number> = {
  kick: require('../../assets/audio/kick.wav'),
  ball: require('../../assets/audio/ball.wav'),
  wall: require('../../assets/audio/wall.wav'),
  whistle: require('../../assets/audio/whistle.wav'),
  goal: require('../../assets/audio/goal.wav'),
  cheer: require('../../assets/audio/cheer.wav'),
};
const MUSIC = require('../../assets/audio/music.wav');

/** Copies of each effect, so quick repeated hits can overlap. */
const POOL_SIZE: Record<SoundName, number> = { kick: 2, ball: 3, wall: 3, whistle: 1, goal: 1, cheer: 1 };
/** Don't replay the same effect faster than this (ms). */
const MIN_GAP_MS = 55;

/**
 * Slider level 0..1 to player volume. Squared, because hearing is closer to
 * logarithmic: halfway along the slider then sounds about half as loud.
 */
function levelToGain(level: number): number {
  const l = Math.max(0, Math.min(1, level));
  return l * l;
}

class AudioManager {
  private music: AudioPlayer | null = null;
  private pools: Partial<Record<SoundName, { players: AudioPlayer[]; next: number; lastAt: number }>> = {};
  /** Music volume; 0 = off. Stays off until the saved settings have loaded. */
  private musicGain = 0;
  /** Effects volume; 0 = off. */
  private sfxGain = 1;
  /** Browsers block sound until the first tap or click on the page. */
  private unlocked = Platform.OS !== 'web';
  private modeSet = false;

  private ensureMode() {
    if (this.modeSet) return;
    this.modeSet = true;
    // Mix with other apps' audio and follow the iPhone's silent switch, like most games.
    setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
  }

  /** Call from any touch handler: lets web start sound after the first interaction. */
  userGesture() {
    if (this.unlocked) return;
    this.unlocked = true;
    if (this.musicGain > 0) this.startMusic();
  }

  /** Music level 0..1, as on the volume slider. 0 stops the music. */
  setMusicLevel(level: number) {
    this.musicGain = levelToGain(level);
    if (this.musicGain > 0) this.startMusic();
    else this.music?.pause();
  }

  /** Sound effects level 0..1, as on the volume slider. 0 silences them. */
  setSfxLevel(level: number) {
    this.sfxGain = levelToGain(level);
  }

  private startMusic() {
    if (!this.unlocked) return;
    this.ensureMode();
    if (!this.music) {
      this.music = createAudioPlayer(MUSIC);
      this.music.loop = true;
    }
    this.music.volume = this.musicGain;
    if (!this.music.playing) this.music.play();
  }

  /** Plays an effect; `volume` 0..1, scaled by the effects level. */
  play(name: SoundName, volume = 1) {
    if (this.sfxGain <= 0 || !this.unlocked) return;
    this.ensureMode();
    let pool = this.pools[name];
    if (!pool) {
      pool = { players: [], next: 0, lastAt: 0 };
      for (let i = 0; i < POOL_SIZE[name]; i++) pool.players.push(createAudioPlayer(SOUNDS[name]));
      this.pools[name] = pool;
    }
    const now = Date.now();
    if (now - pool.lastAt < MIN_GAP_MS) return;
    pool.lastAt = now;
    const player = pool.players[pool.next];
    pool.next = (pool.next + 1) % pool.players.length;
    player.volume = Math.max(0, Math.min(1, volume * this.sfxGain));
    player.seekTo(0).catch(() => {});
    player.play();
  }
}

export const audio = new AudioManager();
