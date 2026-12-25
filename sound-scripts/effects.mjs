/**
 * The twelve sound effects of docs/content.md (Sounds).
 *
 *   node sound-scripts/effects.mjs     writes data/audio-out/<id>.wav
 *   sh sound-scripts/build.sh          renders everything into content/sounds/
 *
 * The pitched ones share the key of the music, G major, so none of them
 * clashes with it.
 */
import { bandpass, BELL, buffer, CHIME, highpass, hz, lowpass, mix, noise, normalize, partials, RATE, reverb, rng, shape, voice, wav } from './lib/synth.mjs';

/** Writes a sound at a level. It starts 6 ms in, so that the fade at the edge of the file leaves the blow whole. */
const out = (id, buf, peak) => wav(`data/audio-out/${id}.wav`, normalize(mix(buffer(buf.length / RATE + 0.006), buf, 0.006), peak));

/** A block of wood that is struck: a short body with odd partials, and the click of the blow. */
const wood = (b, t, freq, { gain = 1, ring = 0.05, seed = 1 } = {}) => {
  partials(b, t, freq, [[1, 0.8, ring], [2.42, 0.35, ring * 0.6], [4.1, 0.16, ring * 0.35], [6.3, 0.07, ring * 0.2]], { gain, attack: 0.001 });
  mix(b, shape(bandpass(noise(0.05, seed), 2400, 1.2), (s) => Math.exp(-160 * s)), t, gain * 0.9);
};
/** A dull blow on the ground. */
const thud = (b, t, cutoff, seed, gain) => mix(b, shape(lowpass(noise(0.25, seed), cutoff), (s) => Math.exp(-28 * s)), t, gain);

/**
 * Some people making one sound together: each has a throat of a slightly
 * different pitch, gliding, through two formants of a vowel.
 */
const people = (seconds, count, seed, { low, high, glide, formants, env, spread = 0.18 }) => {
  const b = buffer(seconds);
  const r = rng(seed);
  for (let p = 0; p < count; p++) {
    const freq = low + ((r() + 1) / 2) * (high - low);
    const [start, size, wobble] = [((r() + 1) / 2) * spread, 0.6 + (r() + 1) * 0.3, 4 + r()];
    const throat = buffer(seconds);
    let phase = 0;
    const breath = noise(seconds, seed * 31 + p);
    for (let i = 0; i < throat.length; i++) {
      const s = i / 44100;
      if (s < start) continue;
      const e = env((s - start) / (seconds - start));
      phase += (freq * glide((s - start) / (seconds - start)) * (1 + 0.012 * Math.sin(2 * Math.PI * wobble * s))) / 44100;
      throat[i] = ((2 * (phase % 1) - 1) * 0.6 + breath[i] * 0.35) * e;
    }
    for (const [centre, q, gain] of formants) mix(b, bandpass(Float32Array.from(throat), centre * (1 + r() * 0.08), q), 0, gain * size);
  }
  return b;
};
const swell = (rise, fall) => (x) => Math.min(1, x / rise) * (x > fall ? Math.max(0, 1 - (x - fall) / (1 - fall)) ** 1.6 : 1);

{ // knock: a piece is set down
  const b = buffer(0.4);
  wood(b, 0, 330, { seed: 11 });
  thud(b, 0, 260, 12, 0.5);
  out('knock', b, 0.85);
}
{ // capture_thud: a heavier knock, and the scuff of someone hauled off
  const b = buffer(0.9);
  wood(b, 0, 150, { ring: 0.09, seed: 21 });
  thud(b, 0, 180, 22, 2.4);
  mix(b, shape(bandpass(noise(0.5, 23), 1500, 0.8), (s) => Math.sin(Math.PI * Math.min(1, s / 0.38)) ** 2 * (0.7 + 0.3 * Math.sin(70 * s))), 0.12, 0.5);
  out('capture_thud', b, 0.75);
}
{ // tick: a dry clock
  const b = buffer(0.12);
  mix(b, shape(bandpass(noise(0.05, 31), 3500, 4), (s) => Math.exp(-220 * s)), 0, 1.5);
  partials(b, 0, 1900, [[1, 0.3, 0.008], [1.6, 0.15, 0.005]], { attack: 0.0005 });
  out('tick', b, 0.75);
}
{ // bell_check: one hand bell
  const b = buffer(2.6);
  partials(b, 0, hz('D6'), [[1, 0.6, 0.55, 0.6], [2, 0.12, 0.3], [3, 0.3, 0.22, -0.8], [4.2, 0.1, 0.1], [5.4, 0.06, 0.06]], { attack: 0.002 });
  out('bell_check', reverb(b, { wet: 0.12 }), 0.6);
}
{ // gavel: two raps on a block
  const b = buffer(0.8);
  for (const [t, gain, seed] of [[0, 1, 41], [0.2, 0.85, 43]]) {
    wood(b, t, 215, { gain, ring: 0.07, seed });
    thud(b, t, 320, seed + 1, 0.9 * gain);
  }
  out('gavel', reverb(b, { size: 0.5, wet: 0.1 }), 0.75);
}
{ // cheer: a small crowd, two seconds, after the gavel
  const b = buffer(2.7);
  mix(b, people(2, 16, 51, { low: 170, high: 400, glide: (x) => 0.9 + 0.35 * Math.sin(Math.PI * Math.min(1, x * 1.3)), formants: [[730, 4, 1], [1250, 5, 0.6], [2700, 5, 0.25]], env: swell(0.12, 0.45) }), 0.45);
  const r = rng(52); // and their hands
  for (let i = 0; i < 70; i++) mix(b, shape(bandpass(noise(0.03, 500 + i), 1500 + r() * 500, 1.5), (s) => Math.exp(-150 * s)), 0.7 + (r() + 1) * 0.75, 0.5 + r() * 0.2);
  out('cheer', reverb(b, { size: 0.8, wet: 0.12 }), 0.7);
}
{ // groan: the same crowd, let down
  const b = people(1.8, 11, 61, { low: 110, high: 210, glide: (x) => 1.12 - 0.4 * x, formants: [[480, 4, 1], [880, 5, 0.6], [2400, 5, 0.1]], env: swell(0.15, 0.4) });
  out('groan', b, 0.6);
}
{ // chime_called: two rising notes, for the one who called it
  const b = buffer(3);
  partials(b, 0, hz('G5'), CHIME, { gain: 0.8 });
  partials(b, 0.14, hz('D6'), CHIME);
  out('chime_called', reverb(b, { wet: 0.25 }), 0.5);
}
{ // horn_promotion: a toy fanfare, a third up and a fifth held
  const b = buffer(1.7);
  const brass = { harmonics: [[1, 0.5], [2, 0.6], [3, 0.45], [4, 0.28], [5, 0.16], [6, 0.08]], attack: 0.025, release: 0.09, vibrato: 0.006, vrate: 6 };
  for (const [t, dur, note] of [[0, 0.09, 'G4'], [0.15, 0.09, 'G4'], [0.3, 0.13, 'B4'], [0.5, 0.62, 'D5']]) voice(b, t, dur, hz(note), { ...brass, gain: 0.3 });
  out('horn_promotion', reverb(lowpass(b, 4200), { size: 0.7, wet: 0.14 }), 0.65);
}
{ // cough: "ahem", twice, and pointed
  const b = buffer(0.95);
  for (const [t, length, gain, seed] of [[0, 0.2, 0.8, 71], [0.3, 0.32, 1, 75]]) {
    const burst = noise(length, seed);
    const n = burst.length;
    let phase = 0;
    for (let i = 0; i < n; i++) {
      phase += (155 - 45 * (i / n)) / 44100;
      burst[i] = burst[i] * 0.75 + (2 * (phase % 1) - 1) * 0.5;
    }
    shape(burst, (s) => Math.min(1, s / 0.006) * Math.exp((-9 * s) / (length * 1.6)) * Math.max(0, 1 - s / length));
    for (const [centre, q, g] of [[620, 3, 1], [1150, 4, 0.7], [2500, 3, 0.35]]) mix(b, bandpass(Float32Array.from(burst), centre, q), t, g * gain);
  }
  out('cough', b, 0.88);
}
{ // rope_creak: a rope drawn taut, as many small slips of the fibres that quicken and rise
  const b = buffer(1.5);
  const r = rng(81);
  for (let t = 0.3, k = 0; t < 1.15; k++) {
    const x = (t - 0.3) / 0.85;
    partials(b, t, 260 + 240 * x + r() * 12, [[1, 0.5, 0.012], [2.7, 0.35, 0.008], [4.1, 0.2, 0.005]], { gain: 0.3 + 0.7 * Math.sin(Math.PI * x), attack: 0.001 });
    mix(b, shape(bandpass(noise(0.012, 800 + k), 1800 + 900 * x, 2), (s) => Math.exp(-300 * s)), t, 0.35 * Math.sin(Math.PI * x));
    t += 0.028 - 0.016 * x + r() * 0.003;
  }
  thud(b, 1.16, 300, 82, 0.9);
  out('rope_creak', highpass(b, 90), 0.75);
}
{ // long_bell: deep and far off
  const b = buffer(10);
  partials(b, 0, hz('G2'), BELL, { gain: 0.5, attack: 0.012 });
  mix(b, shape(lowpass(noise(0.2, 91), 700), (s) => Math.exp(-45 * s)), 0, 0.25);
  out('long_bell', reverb(lowpass(b, 1500), { size: 1.8, wet: 0.4 }), 0.7);
}
