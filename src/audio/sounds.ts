export type SoundName = 'kick' | 'ball' | 'wall' | 'whistle' | 'goal' | 'cheer';

export const SOUNDS: Record<SoundName, number> = {
  kick: require('../../assets/audio/kick.wav'),
  ball: require('../../assets/audio/ball.wav'),
  wall: require('../../assets/audio/wall.wav'),
  whistle: require('../../assets/audio/whistle.wav'),
  goal: require('../../assets/audio/goal.wav'),
  cheer: require('../../assets/audio/cheer.wav'),
};
export const MUSIC: number = require('../../assets/audio/music.wav');

/** Don't replay the same effect faster than this (ms). */
export const MIN_GAP_MS = 55;

/**
 * Slider level 0..1 to player volume. Squared, because hearing is closer to
 * logarithmic: halfway along the slider then sounds about half as loud.
 */
export function levelToGain(level: number): number {
  const l = Math.max(0, Math.min(1, level));
  return l * l;
}
