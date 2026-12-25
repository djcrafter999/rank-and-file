/**
 * The green's music and its birds (docs/content.md, Sounds).
 *
 *   node sound-scripts/music.mjs     writes data/audio-out/<id>.wav
 *
 * Both are loops with their tail folded over their start, so the last note
 * rings on under the first.
 */
import { bandpass, buffer, deg, highpass, hz, lowpass, MAJOR, mix, noise, normalize, partials, play, RATE, reverb, rng, seamless, shape, triad, voice, wav } from './lib/synth.mjs';

// green_afternoon: a slow air in G, 40 bars of 3/4 at 80 beats a minute, which is 90 seconds.
// Each bar is [degree, beats] notes over one chord; the tune is A A B B' A'.
const A = {
  melody: [
    [[5, 1], [3, 2]], [[2, 1], [1, 2]], [[1, 1], [2, 1], [3, 1]], [[5, 3]],
    [[6, 1], [5, 1], [3, 1]], [[2, 1], [3, 1], [1, 1]], [[2, 2], [-1, 1]], [[1, 3]],
  ],
  chords: [1, 6, 4, 1, 4, 6, 5, 1],
};
const B = {
  melody: [
    [[8, 2], [6, 1]], [[5, 1], [6, 1], [8, 1]], [[9, 2], [8, 1]], [[6, 3]],
    [[8, 1], [6, 1], [5, 1]], [[3, 1], [5, 1], [6, 1]], [[5, 2], [3, 1]], [[2, 3]],
  ],
  chords: [4, 1, 2, 4, 4, 1, 1, 5],
};
/** Lays what rings on after `seconds` over the start, at full strength, so that the first beat keeps its attack. */
const ringOver = (buf, seconds) => {
  const n = Math.round(seconds * RATE);
  return mix(buf.slice(0, n), buf.subarray(n));
};
/** B again, but it comes home. */
const HOME = { melody: [...B.melody.slice(0, 6), [[2, 2], [-1, 1]], [[1, 3]]], chords: [4, 1, 2, 4, 4, 6, 5, 1] };
const TUNE = [A, A, B, HOME, A];
const BPM = 80;
const G4 = hz('G4');

const pipe = (b, t, dur, f, gain) => {
  voice(b, t, dur * 0.86, f, { harmonics: [[1, 1], [2, 0.16], [3, 0.07]], gain, attack: 0.05, release: 0.14, vibrato: 0.006, vrate: 5 });
  // The breath at the front of the note.
  mix(b, shape(bandpass(noise(0.12, Math.round(t * 997) + 1), f * 2, 3), (s) => Math.exp(-35 * s)), t, gain * 0.35);
};
const fiddle = (b, t, dur, f, gain) =>
  voice(b, t, dur * 0.92, f, { harmonics: [[1, 1], [2, 0.55], [3, 0.4], [4, 0.24], [5, 0.17], [6, 0.1]], gain, attack: 0.11, release: 0.2, vibrato: 0.007, vrate: 5.6 });
const PLUCK = [[1, 0.6, 0.5], [2, 0.3, 0.25], [3, 0.14, 0.14], [4, 0.06, 0.08]];
const pluck = (b, t, f, gain) => partials(b, t, f, PLUCK, { gain, attack: 0.003 });

{
  const seconds = play(TUNE, BPM);
  const b = buffer(seconds + 4);
  const eight = (8 * 3 * 60) / BPM;
  const beat = 60 / BPM;
  play(TUNE, BPM, {
    note: (t, d, dur) => {
      // The pipe has the tune, then the fiddle; the last time both, the fiddle below.
      const part = Math.floor(t / eight + 1e-6);
      const f = deg(d, MAJOR, G4);
      if (part !== 1 && part !== 3) pipe(b, t, dur, f * 2, 0.15);
      if (part === 1 || part === 3) fiddle(b, t, dur, f, 0.1);
      if (part === 4) fiddle(b, t, dur, f / 2, 0.06);
    },
    bar: (t, root) => {
      const [x, y, z] = triad(root).map((d) => deg(d, MAJOR, G4 / 2));
      pluck(b, t, x / 2, 0.24);
      pluck(b, t + beat, y, 0.1);
      pluck(b, t + 2 * beat, z, 0.1);
      // A soft drone of the root under the middle of the tune.
      if (t >= eight * 2 - 1e-6 && t < eight * 4 - 1e-6) voice(b, t, 3 * beat * 0.9, x / 2, { harmonics: [[1, 1], [2, 0.4], [3, 0.2]], gain: 0.05, attack: 0.35, release: 0.35, vibrato: 0.002 });
    },
  });
  const loop = ringOver(reverb(lowpass(b, 5200), { size: 1.2, wet: 0.24 }), seconds);
  wav('data/audio-out/green_afternoon.wav', normalize(loop, 0.8, 0));
}

{ // birdsong: three kinds of bird, each in its own part of the 30 seconds, over a little wind
  const LENGTH = 30;
  const b = buffer(LENGTH + 1);
  /** A whistle whose pitch follows `f` over its length. */
  const whistle = (t, dur, f, gain) => {
    const start = Math.floor(t * RATE);
    let phase = 0;
    for (let i = 0; i < dur * RATE && start + i < b.length; i++) {
      const x = i / (dur * RATE);
      phase += (2 * Math.PI * f(x)) / RATE;
      b[start + i] += (Math.sin(phase) + 0.08 * Math.sin(2 * phase)) * Math.sin(Math.PI * x) ** 1.3 * gain;
    }
  };
  const r = rng(101);
  // A blackbird: slow, fluting phrases, no two the same.
  for (const t of [1.2, 6.8, 13.5, 20.1, 26]) {
    let at = t;
    for (let i = 0; i < 4 + Math.round(r()); i++) {
      const [f, to, dur] = [2100 + r() * 450, 2100 + r() * 550, 0.16 + (r() + 1) * 0.09];
      whistle(at, dur, (x) => f + (to - f) * x + 60 * Math.sin(40 * x * dur), 0.16);
      at += dur + 0.05 + (r() + 1) * 0.04;
    }
    for (let i = 0; i < 5; i++) whistle(at + i * 0.055, 0.045, (x) => 4200 + 900 * x + r() * 5, 0.05);
  }
  // A great tit on the other side of the green: two notes, over and over.
  for (const t of [4.2, 11, 17.6, 24])
    for (let i = 0; i < 4; i++) {
      whistle(t + i * 0.42, 0.13, () => 4300, 0.06);
      whistle(t + i * 0.42 + 0.17, 0.17, () => 3350, 0.06);
    }
  // Sparrows.
  for (let i = 0; i < 34; i++) {
    const [t, f] = [((r() + 1) / 2) * (LENGTH - 0.5), 3900 + r() * 600];
    whistle(t, 0.07 + (r() + 1) * 0.02, (x) => f + 900 * Math.sin(Math.PI * x), 0.022 + (r() + 1) * 0.012);
  }
  reverb(b, { size: 1.7, wet: 0.3 });
  mix(b, shape(highpass(lowpass(noise(LENGTH + 1, 103), 700), 150), (s) => 0.045 + 0.02 * Math.sin((2 * Math.PI * s) / 10)));
  wav('data/audio-out/birdsong.wav', normalize(seamless(b, 1), 0.6, 0));
}
