'use strict';

/* The maths of Vibe: from raw movement readings to strength and rhythm. No screen, no sensors here. */
const WINDOW = 4;                // seconds used to look for a rhythm
const LOWEST = 1, HIGHEST = 30;  // shakes per second
const STEP = 0.125;              // step between the rhythms tried
const CLEAR = 20;                // a rhythm must stand this many times above the middle of all the others
const SETTLE = 0.5;              // seconds: slower movement than this counts as tilt or gravity, not shaking

function newShake(base) {
  // base: the resting reading (gravity) measured during the countdown
  const rest = base.slice();
  let samples = [];              // the last few seconds: { t, v: [x, y, z], energy so far, count so far }
  let energy = 0, count = 0, slow = null;
  let spectra = [{ t: -Infinity, sum: new Float64Array(Math.round((HIGHEST - LOWEST) / STEP) + 1), top: Infinity }];
  let axis = 2;

  // t in seconds, a = [x, y, z] in m/s², gravity included
  function add(t, a) {
    const last = samples[samples.length - 1];
    const dt = last ? t - last.t : 1 / 60;
    if (dt <= 0) return;
    const k = 1 - Math.exp(-dt / SETTLE);
    const v = a.map((x, i) => { rest[i] += k * (x - rest[i]); return x - rest[i]; });
    const e = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
    energy += e; count++;
    slow = slow === null ? e : slow + (1 - Math.exp(-dt)) * (e - slow);  // follows the last second or so
    samples.push({ t, v, energy, count });
    while (samples[0].t < t - WINDOW - 2) samples.shift();
  }

  // How strong each rhythm is in the last seconds. Works with the real times, so uneven readings are fine.
  function listen() {
    if (!samples.length) return null;
    const end = samples[samples.length - 1].t;
    const part = samples.filter(s => s.t > end - WINDOW);
    const n = part.length, span = end - part[0].t;
    if (span < WINDOW / 2) return null;
    const top = Math.min(HIGHEST, 0.45 * (n - 1) / span);  // faster than this would show a wrong rhythm
    const mean = [0, 1, 2].map(i => part.reduce((s, p) => s + p.v[i], 0) / n);
    const power = new Float64Array(spectra[0].sum.length);
    for (let f = 0; f < power.length; f++) {
      const w = 2 * Math.PI * (LOWEST + f * STEP), re = [0, 0, 0], im = [0, 0, 0];
      for (const p of part) {
        const x = p.t - part[0].t, fade = 0.5 - 0.5 * Math.cos(2 * Math.PI * x / span);
        const c = Math.cos(w * x) * fade, s = Math.sin(w * x) * fade;
        for (let i = 0; i < 3; i++) { re[i] += (p.v[i] - mean[i]) * c; im[i] += (p.v[i] - mean[i]) * s; }
      }
      for (let i = 0; i < 3; i++) power[f] += (re[i] * re[i] + im[i] * im[i]) / (n * n);
    }
    const before = spectra[spectra.length - 1];
    spectra.push({ t: end, sum: before.sum.map((x, i) => x + power[i]), top: Math.min(top, before.top) });
    if (spectra.length > 8) spectra.shift();
    return clearest(power, top);
  }

  // The wave for the graph: the direction that shakes most, over the last `seconds` before `end`
  function wave(end, seconds) {
    const part = samples.filter(s => s.t > end - seconds && s.t <= end);
    const sums = [0, 1, 2].map(i => part.reduce((s, p) => s + p.v[i] * p.v[i], 0));
    const most = sums.indexOf(Math.max(...sums));
    if (sums[most] > 1.5 * sums[axis]) axis = most;        // don't jump between similar directions
    return part.map(s => ({ x: 1 - (end - s.t) / seconds, y: s.v[axis] }));
  }

  // Average strength and rhythm of the whole measurement up to `end`
  function result(end) {
    const last = samples.filter(s => s.t <= end).pop();
    if (!last) return null;
    const sp = spectra.filter(s => s.t <= end).pop();
    return { strength: Math.sqrt(last.energy / last.count), hz: sp && sp.t > 0 ? clearest(sp.sum, sp.top) : null };
  }

  return { add, listen, wave, result, strength: () => slow === null ? 0 : Math.sqrt(slow), lastTime: () => samples.length ? samples[samples.length - 1].t : null };
}

// The strongest rhythm, if it clearly stands out; otherwise null
function clearest(power, top) {
  const n = Math.min(power.length, Math.floor((top - LOWEST) / STEP) + 1);
  if (n < 10) return null;
  let best = 0;
  for (let i = 1; i < n; i++) if (power[i] > power[best]) best = i;
  if (best === 0 || best === n - 1) return null;           // slower or faster than we can see
  const middle = Array.from(power.subarray(0, n)).sort((a, b) => a - b)[n >> 1];
  if (!(power[best] > CLEAR * middle)) return null;
  const [a, b, c] = [power[best - 1], power[best], power[best + 1]];
  const shift = a - 2 * b + c ? 0.5 * (a - c) / (a - 2 * b + c) : 0;
  return LOWEST + (best + shift) * STEP;
}

// A rough guide in m/s²
const wordOf = strength => { const s = Math.round(strength * 100) / 100; return s < 0.05 ? 'still' : s < 0.3 ? 'light' : s < 1 ? 'moderate' : 'strong'; };
