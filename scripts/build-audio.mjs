// Synthesises the game's original music loop and sound effects as WAV files.
//
//   npm run build:audio
//
// Output: assets/audio/{music,kick,ball,wall,goal,cheer,whistle}.wav
// Everything is generated from scratch here (oscillators + noise), so there
// are no third-party sounds to license.
import { Buffer } from 'node:buffer';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'assets', 'audio');
const SR = 22050;

// ── helpers ──────────────────────────────────────────────────────────────────
let seed = 1234567;
const rand = () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
};
const noise = () => rand() * 2 - 1;
const midiHz = (m) => 440 * 2 ** ((m - 69) / 12);
const buffer = (seconds) => new Float32Array(Math.round(seconds * SR));

function toWav(samples, peak = 0.85) {
  let max = 0;
  for (const s of samples) max = Math.max(max, Math.abs(s));
  const gain = max > 0 ? peak / max : 1;
  const data = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, Math.tanh(samples[i] * gain * 1.1)));
    data.writeInt16LE(Math.round(v * 32767), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(SR, 24);
  header.writeUInt32LE(SR * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

/** Adds `fn(t)` for `dur` seconds starting at `start`. */
function add(buf, start, dur, fn) {
  const i0 = Math.round(start * SR);
  const n = Math.round(dur * SR);
  for (let i = 0; i < n && i0 + i < buf.length; i++) buf[i0 + i] += fn(i / SR);
}

/** Attack / release envelope so notes never click. */
const env = (t, dur, attack = 0.005, release = 0.04) =>
  Math.min(1, t / attack) * Math.min(1, Math.max(0, (dur - t) / release));

const square = (phase, duty = 0.5) => (phase % 1 < duty ? 1 : -1);
const triangle = (phase) => 1 - 4 * Math.abs((phase % 1) - 0.5);

// ── sound effects ────────────────────────────────────────────────────────────
function kick() {
  // Disc launch: a soft thump with a short click on top.
  const b = buffer(0.22);
  let phase = 0;
  add(b, 0, 0.22, (t) => {
    phase += (55 + 130 * Math.exp(-t * 30)) / SR;
    return Math.sin(2 * Math.PI * phase) * Math.exp(-t * 16) + noise() * 0.35 * Math.exp(-t * 90);
  });
  return b;
}

function ballHit() {
  // Something hits the ball: a bright "tok".
  const b = buffer(0.12);
  let phase = 0;
  add(b, 0, 0.12, (t) => {
    phase += (380 + 500 * Math.exp(-t * 60)) / SR;
    return Math.sin(2 * Math.PI * phase) * Math.exp(-t * 38) + noise() * 0.25 * Math.exp(-t * 140);
  });
  return b;
}

function wallHit() {
  // Wall or post: a dull wooden knock.
  const b = buffer(0.14);
  add(b, 0, 0.14, (t) => {
    const f = 190;
    const body =
      Math.sin(2 * Math.PI * f * t) + 0.5 * Math.sin(2 * Math.PI * f * 2.7 * t) + 0.25 * Math.sin(2 * Math.PI * f * 5.1 * t);
    return body * Math.exp(-t * 34) + noise() * 0.2 * Math.exp(-t * 120);
  });
  return b;
}

function whistle() {
  // Referee whistle: a high tone with a fast pea-rattle trill.
  const b = buffer(0.75);
  let phase = 0;
  add(b, 0, 0.75, (t) => {
    const trill = Math.sin(2 * Math.PI * 32 * t);
    phase += (2650 + 160 * trill) / SR;
    const amp = env(t, 0.75, 0.02, 0.12) * (0.8 + 0.2 * trill);
    return (Math.sin(2 * Math.PI * phase) + noise() * 0.08) * amp;
  });
  return b;
}

function goal() {
  // A short rising fanfare. The crowd is its own sound (cheer), played with it.
  const dur = 1.2;
  const b = buffer(dur);
  const notes = [72, 76, 79, 84];
  notes.forEach((m, i) => {
    const start = i * 0.11;
    const len = i === notes.length - 1 ? 0.7 : 0.13;
    add(b, start, len, (t) => {
      const ph = midiHz(m) * t;
      return (square(ph, 0.3) * 0.5 + triangle(ph * 2) * 0.3) * env(t, len, 0.004, 0.08) * 0.35;
    });
  });
  return b;
}

/** Two-pole band-pass filter (constant peak gain), for vowel formants. */
function bandPass(freq, q) {
  const w = (2 * Math.PI * freq) / SR;
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  const b0 = alpha / a0;
  const a1 = (-2 * Math.cos(w)) / a0;
  const a2 = (1 - alpha) / a0;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  return (x) => {
    const y = b0 * x - b0 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
}

function cheer() {
  // Fans cheering a goal: a stadium of voices shouting "yeah!" / "woah!",
  // applause, a few whistles, and some echo off the stands.
  const dur = 4.2;
  const b = buffer(dur);
  const between = (lo, hi) => lo + rand() * (hi - lo);

  // Formants (Hz) of the open vowels people shout: "ah", "eh", "oh", "ae".
  const vowels = [
    [800, 1150, 2800],
    [550, 1800, 2600],
    [500, 900, 2500],
    [700, 1650, 2550],
  ];

  // Voices: a buzzy, breathy source through three formant filters, each with
  // its own pitch that jumps up on the shout and sags as the breath runs out.
  for (let v = 0; v < 70; v++) {
    const start = between(0, 0.35) + (rand() < 0.25 ? between(0.3, 1.4) : 0);
    const len = between(1.4, dur - start - 0.05);
    const high = rand() < 0.4;
    const f0 = high ? between(240, 380) : between(120, 220);
    const formants = vowels[Math.floor(rand() * vowels.length)].map((f) => bandPass(f * between(0.9, 1.1), between(5, 9)));
    const gains = [1, 0.6, 0.25];
    const vibRate = between(4.5, 7);
    const vibDepth = between(0.01, 0.03);
    const loud = between(0.4, 1);
    const flutterRate = between(2, 5);
    let phase = rand();
    let drift = 0;
    add(b, start, len, (t) => {
      drift += (noise() * 0.002 - drift * 0.001);
      const shout = 1 + 0.25 * Math.min(1, t / 0.18) - 0.2 * (t / len);
      const f = f0 * shout * (1 + vibDepth * Math.sin(2 * Math.PI * vibRate * t) + drift);
      phase += f / SR;
      const saw = 2 * (phase % 1) - 1;
      const src = saw * 0.6 + noise() * 0.5;
      let out = 0;
      for (let k = 0; k < 3; k++) out += formants[k](src) * gains[k];
      const envelope = Math.min(1, t / 0.06) * Math.min(1, (len - t) / 0.5);
      const flutter = 0.8 + 0.2 * Math.sin(2 * Math.PI * flutterRate * t + v);
      return out * envelope * flutter * loud;
    });
  }

  // A bed of crowd noise so the voices blend into one roar.
  const roar = [bandPass(650, 1.2), bandPass(1500, 1.5)];
  add(b, 0, dur, (t) => {
    const n = noise();
    const swell = Math.min(1, t / 0.3) * Math.min(1, (dur - t) / 1.8);
    return (roar[0](n) * 0.9 + roar[1](n) * 0.5) * swell * 0.9;
  });

  // Applause: lots of short, bright claps, densest right after the goal.
  const clapTone = bandPass(1400, 1.1);
  const claps = new Float32Array(b.length);
  for (let i = 0; i < 420; i++) {
    const at = 0.15 + Math.pow(rand(), 1.6) * (dur - 0.6);
    const loud = between(0.3, 1) * Math.min(1, (dur - at) / 1.5);
    const decay = between(60, 110);
    const i0 = Math.round(at * SR);
    for (let k = 0; k < SR * 0.05 && i0 + k < claps.length; k++) claps[i0 + k] += noise() * Math.exp((-k / SR) * decay) * loud;
  }
  for (let i = 0; i < b.length; i++) b[i] += clapTone(claps[i]) * 0.55;

  // A few fans whistling: a rising glide, then a held note.
  for (let w = 0; w < 3; w++) {
    const start = between(0.25, 1.2);
    const len = between(0.6, 1.1);
    const f1 = between(1700, 2300);
    let ph = 0;
    add(b, start, len, (t) => {
      ph += (f1 * (0.8 + 0.2 * Math.min(1, t / 0.15)) * (1 + 0.006 * Math.sin(2 * Math.PI * 6 * t))) / SR;
      return Math.sin(2 * Math.PI * ph) * env(t, len, 0.04, 0.2) * 0.09;
    });
  }

  // Echo off the stands: a few feedback delays mixed in quietly.
  const dry = Float32Array.from(b);
  for (const [delay, feedback] of [[0.043, 0.45], [0.061, 0.4], [0.089, 0.35]]) {
    const d = Math.round(delay * SR);
    const line = new Float32Array(b.length);
    for (let i = 0; i < b.length; i++) {
      line[i] = dry[i] + (i >= d ? line[i - d] * feedback : 0);
      b[i] += (i >= d ? line[i - d] : 0) * 0.18;
    }
  }
  return b;
}

// ── music ────────────────────────────────────────────────────────────────────
// An original 8-bar loop in C major at 120 bpm (16 s). Each bar has 8 eighth notes.
function music() {
  const bpm = 120;
  const eighth = 60 / bpm / 2;
  const bars = 8;
  const b = buffer(bars * 8 * eighth);

  const chords = [
    { root: 48, tones: [60, 64, 67] }, // C
    { root: 43, tones: [55, 59, 62] }, // G
    { root: 45, tones: [57, 60, 64] }, // Am
    { root: 41, tones: [53, 57, 60] }, // F
    { root: 48, tones: [60, 64, 67] }, // C
    { root: 43, tones: [55, 59, 62] }, // G
    { root: 41, tones: [53, 57, 60] }, // F
    { root: 43, tones: [55, 59, 62] }, // G
  ];
  // [midi note | null for rest, length in eighths]
  const melody = [
    [[64, 2], [67, 2], [72, 2], [67, 1], [64, 1]],
    [[62, 2], [67, 2], [71, 3], [null, 1]],
    [[69, 2], [72, 2], [76, 2], [74, 1], [72, 1]],
    [[69, 3], [65, 1], [69, 2], [72, 2]],
    [[76, 2], [74, 1], [72, 1], [67, 2], [72, 2]],
    [[71, 2], [74, 2], [79, 2], [77, 1], [74, 1]],
    [[72, 2], [69, 2], [65, 2], [69, 1], [72, 1]],
    [[71, 3], [74, 1], [67, 3], [null, 1]],
  ];

  for (let bar = 0; bar < bars; bar++) {
    const t0 = bar * 8 * eighth;
    const { root, tones } = chords[bar];

    // Bass: bouncing root/octave eighths.
    const bassLine = [0, 12, 0, 12, 0, 12, 7, 12];
    bassLine.forEach((step, i) => {
      const len = eighth * 0.9;
      add(b, t0 + i * eighth, len, (t) => triangle(midiHz(root + step) * t) * env(t, len, 0.004, 0.03) * 0.32);
    });

    // Arpeggio: chord tones in sixteenths, quiet.
    for (let i = 0; i < 16; i++) {
      const m = tones[i % 3] + (i % 6 >= 3 ? 12 : 0);
      const len = eighth / 2;
      add(b, t0 + i * len, len, (t) => square(midiHz(m) * t, 0.25) * env(t, len, 0.002, 0.03) * Math.exp(-t * 9) * 0.06);
    }

    // Lead melody with a little vibrato.
    let at = t0;
    for (const [m, n] of melody[bar]) {
      const len = n * eighth;
      if (m !== null) {
        const f = midiHz(m);
        let ph = 0;
        add(b, at, len * 0.95, (t) => {
          ph += (f * (1 + 0.004 * Math.sin(2 * Math.PI * 5.5 * t) * Math.min(1, t / 0.15))) / SR;
          return (square(ph, 0.5) * 0.6 + triangle(ph) * 0.4) * env(t, len * 0.95, 0.008, 0.05) * 0.16;
        });
      }
      at += len;
    }

    // Drums: kick on 1 and 3, snare on 2 and 4, hats on every eighth.
    for (let beat = 0; beat < 4; beat++) {
      const bt = t0 + beat * 2 * eighth;
      if (beat % 2 === 0) {
        let ph = 0;
        add(b, bt, 0.25, (t) => {
          ph += (45 + 90 * Math.exp(-t * 35)) / SR;
          return Math.sin(2 * Math.PI * ph) * Math.exp(-t * 14) * 0.55;
        });
      } else {
        add(b, bt, 0.16, (t) => (noise() * 0.6 * Math.exp(-t * 26) + Math.sin(2 * Math.PI * 185 * t) * 0.3 * Math.exp(-t * 30)) * 0.4);
      }
    }
    for (let i = 0; i < 8; i++) {
      let prev = 0;
      add(b, t0 + i * eighth, 0.05, (t) => {
        const n = noise();
        const hp = n - prev; // crude high-pass
        prev = n;
        return hp * Math.exp(-t * 85) * (i % 2 ? 0.05 : 0.08);
      });
    }
  }
  return b;
}

await mkdir(outDir, { recursive: true });
const files = {
  music: [music(), 0.7],
  kick: [kick(), 0.9],
  ball: [ballHit(), 0.9],
  wall: [wallHit(), 0.85],
  whistle: [whistle(), 0.6],
  goal: [goal(), 0.85],
  cheer: [cheer(), 0.9],
};
for (const [name, [samples, peak]] of Object.entries(files)) {
  const wav = toWav(samples, peak);
  await writeFile(join(outDir, `${name}.wav`), wav);
  console.log(`${name}.wav  ${(wav.length / 1024).toFixed(0)} KB`);
}
