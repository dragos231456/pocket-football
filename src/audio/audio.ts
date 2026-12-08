// Sound on iOS and Android. The web has its own version: audio.web.ts.
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

import { levelToGain, MIN_GAP_MS, MUSIC, SOUNDS, type SoundName } from './sounds';

/** Copies of each effect, so quick repeated hits can overlap. */
const POOL_SIZE: Record<SoundName, number> = { kick: 2, ball: 3, wall: 3, whistle: 1, goal: 1, cheer: 1 };

class AudioManager {
  private music: AudioPlayer | null = null;
  private pools: Partial<Record<SoundName, { players: AudioPlayer[]; next: number; lastAt: number }>> = {};
  /** Music volume; 0 = off. Stays off until the saved settings have loaded. */
  private musicGain = 0;
  /** Effects volume; 0 = off. */
  private sfxGain = 1;
  private modeSet = false;

  private ensureMode() {
    if (this.modeSet) return;
    this.modeSet = true;
    // Mix with other apps' audio and follow the iPhone's silent switch, like most games.
    setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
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
    if (this.sfxGain <= 0) return;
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
