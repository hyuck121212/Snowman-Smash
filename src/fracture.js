// 단위 구를 보로노이 조각으로 미리 쪼갠다. 셰이더의 균열 선도 같은 씨앗을 쓰기 때문에
// 화면에 보이는 금 그대로 눈덩이가 갈라진다.
import { makeRng } from './rng.js';

export const CELLS = 16;

function makeSeeds(n, rng) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    let x, y, z, l;
    do { x = rng() * 2 - 1; y = rng() * 2 - 1; z = rng() * 2 - 1; l = Math.hypot(x, y, z); } while (l > 1 || l < 0.2);
    pts.push([x * 0.8, y * 0.8, z * 0.8]);
  }
  for (let it = 0; it < 30; it++) for (let i = 0; i < n; i++) {
    let fx = 0, fy = 0, fz = 0; const a = pts[i];
    for (let j = 0; j < n; j++) if (i !== j) {
      const b = pts[j]; const dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2];
      const d2 = dx * dx + dy * dy + dz * dz + 1e-4; const k = 0.0035 / (d2 * Math.sqrt(d2));
      fx += dx * k; fy += dy * k; fz += dz * k;
    }
    const f = Math.hypot(fx, fy, fz), c = f > 0.05 ? 0.05 / f : 1;
    a[0] += fx * c; a[1] += fy * c; a[2] += fz * c;
    const l = Math.hypot(a[0], a[1], a[2]); if (l > 0.82) { a[0] *= 0.82 / l; a[1] *= 0.82 / l; a[2] *= 0.82 / l; }
  }
  return pts;
}

export const SEEDS = makeSeeds(CELLS, makeRng(20251225));

function icosphere(sub) {
  const t = (1 + Math.sqrt(5)) / 2;
  let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const nrm = (p) => { const l = Math.hypot(...p); return p.map((c) => c / l); };
  let tris = f.map((q) => q.map((i) => nrm(v[i])));
  for (let s = 0; s < sub; s++) {
    const out = [];
    for (const [a, b, c] of tris) {
      const m = (p, q) => nrm([p[0] + q[0], p[1] + q[1], p[2] + q[2]]);
      const ab = m(a, b), bc = m(b, c), ca = m(c, a);
      out.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]);
    }
    tris = out;
  }
  return tris;
}

function clip(polys, n, d) { // n·p <= d 만 남긴다
  const out = [], cut = [];
  for (const poly of polys) {
    const vs = poly.v, res = [];
    for (let i = 0; i < vs.length; i++) {
      const a = vs[i], b = vs[(i + 1) % vs.length];
      const da = a[0] * n[0] + a[1] * n[1] + a[2] * n[2] - d, db = b[0] * n[0] + b[1] * n[1] + b[2] * n[2] - d;
      if (da <= 0) res.push(a);
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
        const t = da / (da - db); const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
        res.push(p); cut.push(p);
      } else if (da === 0) cut.push(a);
    }
    if (res.length >= 3) out.push({ v: res, outer: poly.outer });
  }
  if (cut.length >= 3) {
    const c = [0, 0, 0]; for (const p of cut) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; } c[0] /= cut.length; c[1] /= cut.length; c[2] /= cut.length;
    let u = Math.abs(n[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    let e1 = cross(n, u); const l = Math.hypot(...e1); e1 = e1.map((x) => x / l); const e2 = cross(n, e1);
    const ang = (p) => Math.atan2((p[0] - c[0]) * e2[0] + (p[1] - c[1]) * e2[1] + (p[2] - c[2]) * e2[2], (p[0] - c[0]) * e1[0] + (p[1] - c[1]) * e1[1] + (p[2] - c[2]) * e1[2]);
    const sorted = cut.map((p) => [ang(p), p]).sort((a, b) => a[0] - b[0]);
    const uniq = []; for (const [, p] of sorted) { const q = uniq[uniq.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1e-4) uniq.push(p); }
    if (uniq.length >= 3) out.push({ v: uniq, outer: false });
  }
  return out;
}

/** @returns [{center:[x,y,z], radius, pos:Float32Array, nor:Float32Array, col:Float32Array}] 중심 기준 좌표 */
export function buildCells(sub = 2) {
  const sphere = icosphere(sub).map((v) => ({ v, outer: true }));
  return SEEDS.map((s, i) => {
    let polys = sphere;
    for (let j = 0; j < CELLS; j++) if (j !== i) {
      const o = SEEDS[j]; const n = [o[0] - s[0], o[1] - s[1], o[2] - s[2]]; const l = Math.hypot(...n); n[0] /= l; n[1] /= l; n[2] /= l;
      const d = ((o[0] + s[0]) * n[0] + (o[1] + s[1]) * n[1] + (o[2] + s[2]) * n[2]) / 2;
      polys = clip(polys, n, d);
    }
    const c = [0, 0, 0]; let cnt = 0;
    for (const p of polys) for (const v of p.v) { c[0] += v[0]; c[1] += v[1]; c[2] += v[2]; cnt++; }
    c[0] /= cnt; c[1] /= cnt; c[2] /= cnt;
    const pos = [], nor = [], col = []; let rad = 0, vol = 0;
    for (const p of polys) {
      for (let k = 1; k < p.v.length - 1; k++) {
        const t = [p.v[0], p.v[k], p.v[k + 1]];
        const a = t[0], b = t[1], e = t[2];
        let nx = (b[1] - a[1]) * (e[2] - a[2]) - (b[2] - a[2]) * (e[1] - a[1]);
        let ny = (b[2] - a[2]) * (e[0] - a[0]) - (b[0] - a[0]) * (e[2] - a[2]);
        let nz = (b[0] - a[0]) * (e[1] - a[1]) - (b[1] - a[1]) * (e[0] - a[0]);
        const l = Math.hypot(nx, ny, nz); if (l < 1e-9) continue; nx /= l; ny /= l; nz /= l;
        const flip = nx * (a[0] - c[0]) + ny * (a[1] - c[1]) + nz * (a[2] - c[2]) < 0;
        const tri = flip ? [a, e, b] : [a, b, e]; if (flip) { nx = -nx; ny = -ny; nz = -nz; }
        for (const v of tri) {
          pos.push(v[0] - c[0], v[1] - c[1], v[2] - c[2]);
          if (p.outer) nor.push(v[0], v[1], v[2]); else nor.push(nx, ny, nz);
          const g = p.outer ? 1 : 0.8; col.push(g * (p.outer ? 1 : 0.92), g * (p.outer ? 1 : 0.98), 1 * (p.outer ? 1 : 1.0));
          rad = Math.max(rad, Math.hypot(v[0] - c[0], v[1] - c[1], v[2] - c[2]));
        }
        vol += Math.abs((a[0] - c[0]) * ((b[1] - c[1]) * (e[2] - c[2]) - (b[2] - c[2]) * (e[1] - c[1])) - (a[1] - c[1]) * ((b[0] - c[0]) * (e[2] - c[2]) - (b[2] - c[2]) * (e[0] - c[0])) + (a[2] - c[2]) * ((b[0] - c[0]) * (e[1] - c[1]) - (b[1] - c[1]) * (e[0] - c[0]))) / 6;
      }
    }
    return { center: c, radius: Math.cbrt(vol * 3 / (4 * Math.PI)), bound: rad, volume: vol, pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(col) };
  });
}
