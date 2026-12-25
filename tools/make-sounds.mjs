// 모든 효과음을 수식으로 합성해 스프라이트 하나로 만든다(외부 음원 없음).
// node tools/make-sounds.mjs <ffmpeg 경로>
import fs from 'node:fs'; import { execFileSync } from 'node:child_process'; import { makeRng } from '../src/rng.js';
const SR = 44100, TAU = Math.PI * 2; let rnd = makeRng(7); const nz = () => rnd() * 2 - 1; const R = (a, b) => a + rnd() * (b - a);
const buf = (s) => new Float32Array(Math.ceil(s * SR));
const mix = (o, a, at = 0, g = 1) => { const k = Math.round(at * SR); for (let i = 0; i < a.length && i + k < o.length; i++) o[i + k] += a[i] * g; return o; };
const env = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d));
/** 상태변수 필터: 주파수를 시간 함수로 줄 수 있다 */
function filt(x, f, q = 0.7, type = 'lp') { const o = new Float32Array(x.length); let lo = 0, bd = 0; for (let i = 0; i < x.length; i++) { const fc = typeof f === 'function' ? f(i / SR) : f; const g = 2 * Math.sin(Math.PI * Math.min(fc, SR / 6.5) / SR); for (let k = 0; k < 2; k++) { const hi = x[i] - lo - bd / q; bd += g * 0.5 * hi; lo += g * 0.5 * bd; o[i] = type === 'lp' ? lo : type === 'bp' ? bd / q : hi; } } return o; }
const noise = (s, a, d) => { const o = buf(s); for (let i = 0; i < o.length; i++) o[i] = nz() * env(i / SR, a, d); return o; };
const sweep = (s, f0, f1, tf, a, d, g = 1) => { const o = buf(s); let p = 0; for (let i = 0; i < o.length; i++) { const t = i / SR; p += (f1 + (f0 - f1) * Math.exp(-t / tf)) / SR * TAU; o[i] = Math.sin(p) * env(t, a, d) * g; } return o; };
const modal = (s, modes) => { const o = buf(s); for (const [f, g, d, at = 0] of modes) { const k = Math.round(at * SR), ph = rnd() * TAU, w = TAU * f / SR; const n = Math.min(o.length, k + Math.ceil(d * 8 * SR)); for (let i = k; i < n; i++) { const t = (i - k) / SR; o[i] += Math.sin(ph + w * (i - k)) * g * Math.exp(-t / d) * Math.min(1, t * 3000); } } return o; };
const sat = (x, k) => { for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k); return x; };
/** 눈 압축: 짧은 마찰 알갱이가 불규칙하게 이어진다(뽀드득) */
function squeak(s, n, f0, f1, len = 0.009, g = 1) { const o = buf(s); for (let k = 0; k < n; k++) { const u = k / n, at = s * 0.82 * Math.pow(u, 0.9) + R(-0.003, 0.003), f = f0 + (f1 - f0) * u + R(-280, 280), L = len * R(0.6, 1.5); const gr = buf(L * 4); for (let i = 0; i < gr.length; i++) { const t = i / SR; gr[i] = (nz() * 0.55 + Math.sin(TAU * f * t + Math.sin(TAU * f * 0.5 * t) * 1.5) * 0.45) * Math.exp(-t / L) * Math.min(1, t * 1800); } mix(o, filt(gr, f, 2.4, 'bp'), Math.max(0, at), g * R(0.5, 1) * (1 - u * 0.5)); } return o; }
const norm = (x, p) => { let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); const f = Math.round(0.012 * SR); for (let i = 0; i < x.length; i++) { x[i] *= p / (m || 1); const e = x.length - i; if (e < f) x[i] *= e / f; } return x; };
const pings = (s, n, lo, hi, spread, dlo, dhi) => modal(s, Array.from({ length: n }, () => { const at = Math.min(s * 0.9, -Math.log(1 - rnd() * 0.98) * spread); return [lo * Math.pow(hi / lo, rnd()), R(0.25, 1) * Math.exp(-at * 3.2), R(dlo, dhi), at]; }));

/** 눈 부스러기: 아주 짧고 부드러운 마찰 알갱이 수백 개가 불규칙하게 쏟아진다. 음정이 있는 울림을 전혀 쓰지 않아 유리·금속 느낌이 나지 않는다.
 *  n 개수, [lo,hi] 알갱이 대역, shape 시간 분포(클수록 앞쪽에 몰림), big 굵은 알갱이 비율 */
function crumble(s, n, lo, hi, shape = 2, big = 0.12, g = 1) {
  const o = buf(s); for (let k = 0; k < n; k++) { const u = Math.pow(rnd(), shape), at = u * s * 0.9, B = rnd() < big, f = lo * Math.pow(hi / lo, Math.pow(rnd(), 1.3)) * (B ? 0.55 : 1), L = B ? R(0.005, 0.012) : R(0.0012, 0.0045); const gr = buf(L * 5); for (let i = 0; i < gr.length; i++) { const t = i / SR; gr[i] = nz() * Math.min(1, t * 2600) * Math.exp(-t / L); } mix(o, filt(gr, f, 1.1, 'bp'), at, g * (B ? 1.5 : R(0.25, 0.9)) * (1 - 0.72 * u)); } return o;
}
/** 눈 밟는 소리 한 번: 지그시 눌려 다져지는 뽀드득. 누르는 힘에 따라 촘촘했다 풀리는 마찰 알갱이(거의 일정한 간격)와 잔 부스러기를 겹친다 */
function tread(len, f, low = 0.55) {
  const o = buf(len + 0.06); let t = 0, i = 0;
  while (t < len) { const u = t / len, pr = Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.88 + 0.12)), 0.8), L = R(0.003, 0.0065), gr = buf(L * 5); for (let k = 0; k < gr.length; k++) { const q = k / SR; gr[k] = nz() * Math.min(1, q * 1500) * Math.exp(-q / L); } mix(o, filt(gr, f * (1 + 0.35 * u) * R(0.86, 1.16), 2.1, 'bp'), t, pr * R(0.7, 1.1) * (i++ % 2 ? 0.75 : 1)); t += R(0.0062, 0.0105); }
  mix(o, crumble(len, Math.round(len * 620), f * 0.7, f * 2.7, 1.1, 0.2, 0.95), 0); return mix(o, filt(noise(len, len * 0.22, len * 0.22), 330, 0.8), 0, low);
}
const soft = (x, f) => filt(filt(x, f, 0.7), f * 1.25, 0.7); // 귀를 찌르는 고음을 두 번 눌러 준다
const D = {
  kick: [4, 0.34, 0.95, (v) => { const o = buf(0.34); mix(o, sweep(0.34, 190 + v * 14, 52, 0.022, 0.001, 0.062), 0, 1.15); mix(o, sweep(0.2, 560 + v * 30, 185, 0.016, 0.0008, 0.034), 0, 0.85); mix(o, filt(noise(0.2, 0.001, 0.03), 1150, 0.8), 0, 2.6); mix(o, filt(noise(0.12, 0.0005, 0.007), 2600, 0.9, 'bp'), 0, 0.55); mix(o, crumble(0.24, 110, 500, 2500, 1.8, 0.3), 0.004, 0.9); return sat(soft(o, 4600), 1.4); }],
  crunch: [5, 0.34, 0.62, (v) => soft(mix(buf(0.34), tread(0.26, 1180 + v * 70), 0), 5000)],
  bat: [3, 0.42, 0.95, (v) => { const k = 1 + v * 0.035; const o = modal(0.42, [[1180 * k, 1, 0.034], [1735 * k, 0.75, 0.026], [2690 * k, 0.6, 0.019], [3920 * k, 0.42, 0.011], [612 * k, 0.65, 0.05]]); mix(o, noise(0.02, 0.0002, 0.0022), 0, 1.3); mix(o, sweep(0.3, 260, 98, 0.018, 0.001, 0.05), 0, 0.95); mix(o, filt(noise(0.3, 0.004, 0.05), 3000, 0.7, 'bp'), 0.006, 0.4); return sat(o, 1.25); }],
  hammer: [3, 1.0, 0.98, (v) => { const o = buf(1.0); mix(o, sweep(1.0, 128 + v * 9, 36, 0.05, 0.001, 0.24), 0, 1.35); mix(o, sweep(0.5, 520, 165, 0.03, 0.001, 0.085), 0, 0.95); mix(o, filt(noise(0.35, 0.001, 0.05), 900, 0.8), 0, 1.5); mix(o, filt(noise(0.6, 0.001, 0.11), (t) => 1500 * Math.exp(-t * 11) + 160, 0.8), 0, 1.7); mix(o, modal(0.3, [[418, 0.6, 0.04], [655, 0.35, 0.03]]), 0, 0.7); mix(o, filt(noise(0.03, 0.0003, 0.004), 3200, 1, 'bp'), 0, 0.7); return sat(o, 1.7); }],
  crack: [5, 0.3, 0.6, (v) => { const o = mix(buf(0.3), tread(0.12, 1350 + v * 80, 0.3), 0); return soft(mix(o, tread(0.13, 1600 + v * 60, 0.2), 0.1, 0.7), 5200); }],
  // 얼음 눈사람: 살얼음 낀 눈을 밟는 듯 조금 더 또렷하게
  shatter: [4, 0.8, 0.84, (v) => { const o = mix(buf(0.8), tread(0.2, 1650 + v * 90, 0.5), 0, 1.25); mix(o, tread(0.28, 1950 + v * 70, 0.3), 0.15, 0.9); mix(o, crumble(0.62, 150, 1100, 4200, 1.6, 0.15, 0.9), 0.14); mix(o, sweep(0.2, 170, 70, 0.022, 0.001, 0.045), 0, 0.55); return sat(soft(o, 6000), 1.15); }],
  // 눈사람이 부서질 때: 꾹 밟는 첫 소리 → 이어지는 뽀드득 → 부슬부슬 흩어지는 끝소리
  burst: [6, 0.72, 0.86, (v) => { const o = mix(buf(0.72), tread(0.19, 1050 + v * 55, 0.5), 0, 1.4); mix(o, tread(0.27, 1350 + v * 65, 0.3), 0.14 + v * 0.006, 1); mix(o, crumble(0.5, 90, 700, 2600, 1.5, 0.2, 0.7), 0.18); mix(o, sweep(0.22, 140 + v * 8, 58, 0.026, 0.001, 0.05), 0, 0.36); return sat(soft(o, 5000), 1.15); }],
  // 와르르: 여러 걸음이 겹쳐 밟히는 묵직한 소리
  collapse: [3, 1.5, 0.9, () => { const o = mix(buf(1.5), filt(noise(1.5, 0.05, 0.35), 190, 0.8), 0, 1.3); for (let i = 0; i < 8; i++) { const at = i ? 0.03 + i * 0.105 + R(-0.025, 0.025) : 0; mix(o, tread(R(0.17, 0.28), R(850, 1400), 0.9), at, R(0.7, 1.15) * (1 - i * 0.06)); if (i % 2 === 0) mix(o, sweep(0.26, R(105, 145), R(44, 60), 0.028, 0.002, 0.07), at, 0.5); } mix(o, crumble(1.1, 130, 700, 2400, 1.3, 0.15, 0.7), 0.3); return sat(soft(o, 4800), 1.15); }],
  pat: [5, 0.17, 0.5, (v) => { const o = mix(buf(0.17), tread(0.09, 900 + v * 110, 0.7), 0); return soft(mix(o, sweep(0.12, 150 + v * 12, 80, 0.014, 0.0015, 0.022, 0.5), 0), 3600); }],
  tink: [6, 0.18, 0.42, (v) => { const o = crumble(0.18, 30, 1100 + v * 130, 3300, 2, 0.15, 1); mix(o, filt(noise(0.05, 0.0008, 0.007), 1500 + v * 170, 1.3, 'bp'), 0, 1.1); return soft(o, 4300); }],
  tok: [3, 0.14, 0.42, (v) => modal(0.14, [[720 + v * 90, 1, 0.014], [1320 + v * 130, 0.5, 0.009], [340, 0.5, 0.02]])],
  coin: [1, 0.6, 0.5, () => { const o = modal(0.6, [[1318.5, 0.5, 0.05], [2637, 0.25, 0.03], [1975.5, 0.9, 0.13, 0.062], [3951, 0.4, 0.07, 0.062], [5926, 0.16, 0.03, 0.062]]); return mix(o, noise(0.004, 0.0001, 0.001), 0, 0.25); }],
  whoosh: [3, 0.26, 0.5, (v) => filt(noise(0.26, 0.07, 0.05), (t) => 500 + 2300 * Math.exp(-Math.pow((t - 0.085) / 0.05, 2)) + v * 130, 1.1, 'bp')],
  heavywhoosh: [2, 0.42, 0.6, () => mix(filt(noise(0.42, 0.15, 0.06), (t) => 180 + 900 * Math.exp(-Math.pow((t - 0.17) / 0.08, 2)), 1.1, 'bp'), filt(noise(0.42, 0.15, 0.06), 260, 0.8), 0, 0.7)],
  snap: [3, 0.22, 0.66, (v) => { const o = crumble(0.22, 60, 900, 2900, 2.4, 0.4, 1.2); mix(o, filt(noise(0.08, 0.0008, 0.01), 1500 + v * 180, 1, 'bp'), 0, 1.5); mix(o, sweep(0.12, 300, 130, 0.014, 0.001, 0.025), 0, 0.7); return soft(o, 4600); }],
  sub: [1, 0.7, 0.92, () => sat(sweep(0.7, 92, 31, 0.07, 0.002, 0.2, 1.4), 1.3)],
  boom: [3, 1.3, 0.95, (v) => { const o = buf(1.3); mix(o, sweep(1.2, 150 - v * 12, 32, 0.06, 0.001, 0.3), 0, 1.3); mix(o, filt(noise(1.3, 0.001, 0.24), (t) => 5200 * Math.exp(-t * 7) + 170, 0.75), 0, 2.1); for (let i = 0; i < 22; i++) mix(o, filt(noise(0.05, 0.0005, 0.007), R(500, 2400), 1.2, 'bp'), 0.08 + rnd() * 0.75, R(0.2, 0.7)); return sat(soft(o, 4400), 1.5); }],
  firework: [2, 1.2, 0.8, () => { const o = buf(1.2); mix(o, filt(noise(0.4, 0.001, 0.06), (t) => 4200 * Math.exp(-t * 12) + 260, 0.8), 0, 1.6); mix(o, sweep(0.4, 190, 60, 0.03, 0.001, 0.09), 0, 1); for (let i = 0; i < 46; i++) { const at = 0.12 + Math.pow(rnd(), 1.4) * 0.95; mix(o, filt(noise(0.012, 0.0001, 0.0016), R(3000, 6400), 1.2, 'bp'), at, R(0.5, 1.4) * (1.2 - at)); } return sat(o, 1.2); }],
  shot: [3, 0.24, 0.72, (v) => { const o = sweep(0.24, 620 + v * 45, 135, 0.024, 0.001, 0.045); mix(o, filt(noise(0.12, 0.0008, 0.016), 1900, 0.9), 0, 1.0); mix(o, modal(0.1, [[930, 0.4, 0.014]]), 0); return sat(o, 1.3); }],
  bell: [1, 3.0, 0.85, () => mix(modal(3.0, [[196, 0.8, 0.9], [392, 1, 0.75], [470, 0.55, 0.5], [588, 0.6, 0.45], [784, 0.6, 0.38], [1056, 0.32, 0.22], [1570, 0.2, 0.12], [2110, 0.14, 0.07]]), noise(0.01, 0.0003, 0.002), 0, 0.5)],
  sleigh: [2, 0.5, 0.42, () => { const o = buf(0.5); for (const at of [0, 0.115, 0.23]) mix(o, pings(0.26, 14, 4300, 9800, 0.012, 0.018, 0.055), at, 0.9); return o; }],
  perfect: [1, 0.95, 0.62, () => modal(0.95, [[1046.5, 0.7, 0.16], [1318.5, 0.6, 0.16, 0.025], [1568, 0.6, 0.18, 0.05], [2093, 0.75, 0.24, 0.075], [4186, 0.3, 0.12, 0.075], [3136, 0.25, 0.12, 0.05]])],
  cue: [1, 0.2, 0.42, () => modal(0.2, [[1760, 1, 0.032], [2640, 0.35, 0.02]])],
  charge: [1, 0.55, 0.3, () => { const o = buf(0.55); let p = 0; for (let i = 0; i < o.length; i++) { const t = i / SR; p += (150 + 330 * t / 0.55) / SR * TAU; o[i] = (Math.sin(p) + 0.35 * Math.sin(2 * p)) * Math.min(1, t * 5) * 0.6; } return mix(o, squeak(0.55, 24, 1100, 2200), 0, 0.4); }],
  splat: [2, 0.6, 0.86, () => { const o = filt(noise(0.6, 0.002, 0.075), (t) => 1700 * Math.exp(-t * 10) + 220, 0.8); for (let i = 0; i < o.length; i++) o[i] *= 2; mix(o, sweep(0.4, 200, 56, 0.03, 0.001, 0.09), 0, 1.1); mix(o, crumble(0.6, 190, 450, 2400, 1.7, 0.25), 0, 1); return sat(soft(o, 6500), 1.3); }],
  // 막기: 폭신하게 받아 내는 소리와 뽀드득
  block: [3, 0.45, 0.84, (v) => { const o = sweep(0.4, 230 + v * 18, 96, 0.02, 0.001, 0.07, 1.2); mix(o, crumble(0.45, 210, 700, 4000, 2.2, 0.25), 0, 2.2); mix(o, modal(0.3, [[310 + v * 14, 0.5, 0.05], [472, 0.25, 0.035]]), 0, 0.8); return sat(soft(o, 7500), 1.2); }],
  // 눈 던지기: 작고 가벼운 '폭'
  toss: [3, 0.2, 0.4, (v) => { const o = filt(noise(0.2, 0.035, 0.035), 620 + v * 60, 0.8); mix(o, crumble(0.14, 22, 700, 2200, 1.4, 0.2, 0.7), 0.01); return soft(o, 2600); }],
  growl: [1, 1.1, 0.72, () => { const o = buf(1.1); let p = 0; for (let i = 0; i < o.length; i++) { const t = i / SR, f = 74 + 26 * Math.sin(Math.min(1, t * 1.6) * Math.PI) + 5 * Math.sin(TAU * 27 * t); p += f / SR; const s = (p % 1) * 2 - 1; o[i] = s * Math.min(1, t * 12) * Math.min(1, (1.1 - t) * 3.2); } const a = filt(o, (t) => 420 + 420 * Math.sin(Math.min(1, t * 1.5) * Math.PI), 2.2, 'bp'); return sat(mix(a, filt(o, 260, 0.8), 0, 0.9), 1.6); }],
  well: [1, 1.0, 0.62, () => { const o = buf(1.0); let p = 0; for (let i = 0; i < o.length; i++) { const t = i / SR; p += (90 + 620 * t * t) / SR * TAU; o[i] = (Math.sin(p) * 0.6 + Math.sin(p * 1.505) * 0.35) * Math.min(1, t * 3); } return mix(o, filt(noise(1.0, 0.95, 0.03), (t) => 400 + 3800 * t * t, 1.4, 'bp'), 0, 0.7); }],
  nova: [1, 1.7, 0.95, () => { const o = buf(1.7); mix(o, sweep(1.6, 210, 29, 0.09, 0.001, 0.42), 0, 1.3); mix(o, filt(noise(1.4, 0.001, 0.26), (t) => 6500 * Math.exp(-t * 5) + 200, 0.7), 0, 1.4); mix(o, pings(1.7, 46, 1200, 7600, 0.24, 0.04, 0.2), 0, 0.5); return sat(o, 1.5); }],
  special: [1, 1.0, 0.85, () => { const o = filt(noise(0.42, 0.36, 0.03), (t) => 500 + 5200 * t, 1.2, 'bp'); const b = buf(1.0); mix(b, o, 0, 0.7); mix(b, modal(0.75, [[523.25, 0.6, 0.2], [783.99, 0.55, 0.2], [1046.5, 0.6, 0.22], [1567.98, 0.4, 0.16]]), 0.2, 0.7); mix(b, sweep(0.7, 170, 42, 0.05, 0.001, 0.2), 0.2, 1.1); return sat(b, 1.2); }],
  click: [1, 0.09, 0.36, () => modal(0.09, [[1250, 1, 0.009], [2100, 0.4, 0.006]])],
  equip: [1, 0.26, 0.44, () => { const o = modal(0.26, [[660, 0.7, 0.03], [990, 0.7, 0.045, 0.055]]); return mix(o, filt(noise(0.12, 0.02, 0.025), 2300, 1, 'bp'), 0, 0.6); }],
  tick: [1, 0.12, 0.5, () => modal(0.12, [[880, 1, 0.022], [1760, 0.4, 0.013]])],
  fuse: [1, 0.5, 0.36, () => filt(noise(0.5, 0.02, 0.24), 5200, 1.1, 'bp')],
};
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12); const chime = (s, seq, d = 0.28) => modal(s, seq.flatMap(([at, n, g = 0.7]) => [[NOTE(n), g, d, at], [NOTE(n) * 2, g * 0.42, d * 0.6, at], [NOTE(n) * 3.01, g * 0.2, d * 0.28, at], [NOTE(n) * 5.4, g * 0.09, d * 0.1, at]]));
D.unlock = [1, 2.3, 0.78, () => mix(mix(chime(2.3, [[0, 67], [0.1, 72], [0.2, 76], [0.3, 79], [0.46, 84, 1], [0.46, 76, 0.6], [0.46, 72, 0.6], [0.46, 60, 0.7], [0.72, 86, 0.5], [0.84, 88, 0.8]], 0.42), sweep(0.8, 130, 48, 0.05, 0.002, 0.2), 0.46, 0.9), pings(1.3, 44, 3800, 9800, 0.35, 0.03, 0.1), 0.46, 0.22)];
D.upgrade = [1, 0.8, 0.56, () => chime(0.8, [[0, 72], [0.07, 76], [0.14, 79], [0.21, 84, 0.95]], 0.17)];
D.afford = [1, 0.8, 0.5, () => chime(0.8, [[0, 79], [0.1, 84], [0.2, 83, 0.4], [0.3, 88, 0.8]], 0.16)];
D.star = [1, 1.6, 0.66, () => mix(chime(1.6, [[0, 76], [0.08, 80], [0.16, 83], [0.24, 88], [0.32, 92], [0.4, 95, 0.9]], 0.32), pings(1.4, 40, 4200, 10000, 0.3, 0.03, 0.12), 0.1, 0.25)];
D.win = [1, 2.4, 0.7, () => mix(chime(2.4, [[0, 67], [0.14, 67], [0.28, 72], [0.28, 64, 0.5], [0.5, 76], [0.72, 79, 0.9], [0.72, 72, 0.5], [0.72, 60, 0.6], [1.0, 84, 0.9], [1.0, 76, 0.5]], 0.42), pings(1.1, 26, 4300, 9800, 0.3, 0.02, 0.06), 1.0, 0.25)];
D.start = [1, 0.9, 0.52, () => mix(chime(0.9, [[0, 72], [0.09, 79], [0.18, 84, 0.9]], 0.2), pings(0.5, 20, 4500, 9500, 0.06, 0.02, 0.05), 0.18, 0.4)];

const MARK = 0.1, parts = [], map = {}; let pos = 0.4; for (const k in D) { const [n, s, pk, fn] = D[k]; map[k] = []; for (let v = 0; v < n; v++) { rnd = makeRng(k.length * 977 + v * 131 + k.charCodeAt(0) * 17 + k.charCodeAt(k.length - 1)); const x = norm(fn(v), pk); parts.push([pos, x]); map[k].push([+pos.toFixed(5), +(x.length / SR).toFixed(4)]); pos += x.length / SR + 0.06; } }
const all = buf(pos + 0.1); for (let i = 0; i < 24; i++) all[Math.round(MARK * SR) + i] = i % 2 ? -0.98 : 0.98; for (const [at, x] of parts) mix(all, x, at);
const pcm = Buffer.alloc(all.length * 2); for (let i = 0; i < all.length; i++) pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(all[i] * 32767))), i * 2); const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
const tmp = process.argv[3] || 'sfx.tmp.wav'; fs.writeFileSync(tmp, Buffer.concat([h, pcm])); execFileSync(process.argv[2], ['-y', '-loglevel', 'error', '-i', tmp, '-c:a', 'libmp3lame', '-b:a', '112k', '-ac', '1', 'src/assets/sfx.mp3']); fs.unlinkSync(tmp); fs.writeFileSync('src/audio/sprite.json', JSON.stringify({ mark: MARK, map })); console.log(Object.keys(D).length, '종', parts.length, '개', pos.toFixed(1) + 's', (fs.statSync('src/assets/sfx.mp3').size / 1024).toFixed(0) + 'KB');
