// Sound on the web, with the Web Audio API instead of expo-audio. expo-audio
// plays through <audio> elements, and on an iPhone those ignore their volume
// and only play if a tap started that particular element, which rules out the
// volume sliders and every sound the physics makes.
import { Asset } from 'expo-asset';

import { levelToGain, MIN_GAP_MS, MUSIC, SOUNDS, type SoundName } from './sounds';

/** Events in which browsers allow sound to start. Touches only count when they end. */
const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const;
/** Volume changes glide over about this long (seconds), so dragging a slider doesn't crackle. */
const GLIDE = 0.02;

class WebAudioManager {
  /** Created on the first tap, click or key press. */
  private ctx: AudioContext | null = null;
  private musicBus: GainNode | null = null;
  private musicStarted = false;
  private buffers: Partial<Record<SoundName, AudioBuffer>> = {};
  private lastAt: Partial<Record<SoundName, number>> = {};
  /** Music volume; 0 = off. Stays off until the saved settings have loaded. */
  private musicGain = 0;
  /** Effects volume; 0 = off. */
  private sfxGain = 1;

  constructor() {
    if (typeof window === 'undefined' || typeof AudioContext === 'undefined') return;
    // Not just the first one: a phone call or Siri can stop the sound at any time.
    for (const type of GESTURES) window.addEventListener(type, () => this.wake(), { capture: true, passive: true });
    // Silent in the background. Suspending explicitly also makes Safari restart
    // cleanly: otherwise it can come back "running" but silent.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.ctx?.suspend().catch(() => {});
      else this.ctx?.resume().catch(() => {});
    });
  }

  private wake() {
    const ctx = this.ctx ?? this.open();
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }

  private open(): AudioContext {
    // Mix with other apps' audio and follow the iPhone's silent switch, like most games.
    const session = (navigator as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'ambient';

    const ctx = new AudioContext();
    this.ctx = ctx;
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicGain;
    this.musicBus.connect(ctx.destination);
    for (const name of Object.keys(SOUNDS) as SoundName[]) {
      this.load(SOUNDS[name]).then(
        (buffer) => (this.buffers[name] = buffer),
        () => {},
      );
    }
    this.startMusic();
    return ctx;
  }

  private async load(module: number): Promise<AudioBuffer> {
    const res = await fetch(Asset.fromModule(module).uri);
    if (!res.ok) throw new Error(`Sound failed to load: ${res.status}`);
    return this.ctx!.decodeAudioData(await res.arrayBuffer());
  }

  /** Music level 0..1, as on the volume slider. 0 silences the music. */
  setMusicLevel(level: number) {
    this.musicGain = levelToGain(level);
    if (this.ctx) this.musicBus?.gain.setTargetAtTime(this.musicGain, this.ctx.currentTime, GLIDE);
    this.startMusic();
  }

  /** Sound effects level 0..1, as on the volume slider. 0 silences them. */
  setSfxLevel(level: number) {
    this.sfxGain = levelToGain(level);
  }

  private startMusic() {
    if (!this.ctx || this.musicStarted || this.musicGain <= 0) return;
    this.musicStarted = true;
    this.load(MUSIC).then(
      (buffer) => {
        const source = new AudioBufferSourceNode(this.ctx!, { buffer, loop: true });
        source.connect(this.musicBus!);
        source.start();
      },
      () => (this.musicStarted = false),
    );
  }

  /** Plays an effect; `volume` 0..1, scaled by the effects level. */
  play(name: SoundName, volume = 1) {
    const { ctx } = this;
    const buffer = this.buffers[name];
    // While stopped, effects would pile up and all sound at once on waking.
    if (this.sfxGain <= 0 || !buffer || ctx?.state !== 'running') return;
    const now = Date.now();
    if (now - (this.lastAt[name] ?? 0) < MIN_GAP_MS) return;
    this.lastAt[name] = now;
    const source = new AudioBufferSourceNode(ctx, { buffer });
    const gain = new GainNode(ctx, { gain: Math.max(0, Math.min(1, volume * this.sfxGain)) });
    source.connect(gain).connect(ctx.destination);
    source.start();
  }
}

export const audio = new WebAudioManager();
