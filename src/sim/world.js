// 눈덩이 파괴에 특화한 경량 강체 엔진.
//  - 서 있는 눈사람: 밑동 위치 + 기울기 스프링(밀림 · 흔들림 · 넘어짐)
//  - 떨어져 나온 눈덩이/파편: 충격량 기반 구 강체(회전 · 마찰 · 반발 · 수면)
import { buildCells, CELLS } from '../fracture.js';

export const T = { BALL: 0, CHUNK: 1, LUMP: 2, ACC: 3, SHOT: 4, BOULDER: 5, TNT: 6, SNOWBALL: 7, ORNAMENT: 8 };
export const CELL_INFO = buildCells(1).map((c) => ({ x: c.center[0], y: c.center[1], z: c.center[2], r: c.radius }));

const G = -19;
let UID = 1;

function newBody() {
  return { on: false, id: 0, type: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, qx: 0, qy: 0, qz: 0, qw: 1, wx: 0, wy: 0, wz: 0,
    r: 0.1, m: 1, rest: 0.2, age: 0, life: 9, sleep: false, still: 0, mat: 0, v: 0, s: 1, sm: null, bi: 0, chain: 0, gen: 0, pow: 1, hits: 0,
    seed: 0, heavy: false, air: true, g: 1, fuse: 0, tx: 0, ty: 0, tz: 0, landed: false };
}

export class World {
  constructor({ maxBodies = 520, rng = Math.random } = {}) {
    this.rng = rng; this.max = maxBodies;
    this.bodies = []; for (let i = 0; i < maxBodies; i++) this.bodies.push(newBody());
    this.active = []; this.free = this.bodies.slice();
    this.snowmen = []; this.gravity = 1; this.friction = 1; this.events = []; this.time = 0;
    this.onHitStanding = null; this.onBreakFree = null; this.solids = []; this.pend = null;
    this.grid = new Map();
  }

  emit(e) { this.events.push(e); }

  spawn(type, x, y, z, r, props) {
    let b = this.free.pop();
    if (!b) { // 가장 오래된 파편을 재활용
      let best = -1, age = -1;
      for (let i = 0; i < this.active.length; i++) { const a = this.active[i]; if ((a.type === T.CHUNK || a.type === T.LUMP || a.type === T.ACC) && a.age + (a.sleep ? 5 : 0) - a.r * 2 > age) { age = a.age + (a.sleep ? 5 : 0) - a.r * 2; best = i; } }
      if (best < 0) return null;
      b = this.active[best]; this.active.splice(best, 1);
    }
    b.on = true; b.id = UID++; b.type = type; b.x = x; b.y = y; b.z = z; b.r = r; b.vx = b.vy = b.vz = 0; b.wx = b.wy = b.wz = 0;
    b.qx = b.qy = b.qz = 0; b.qw = 1; b.m = r * r * r * 60; b.rest = 0.2; b.age = 0; b.life = 7; b.sleep = false; b.still = 0; b.mat = 0; b.v = 0; b.s = 1;
    b.sm = null; b.bi = 0; b.chain = 0; b.gen = 0; b.pow = 1; b.hits = 0; b.seed = this.rng(); b.heavy = false; b.air = true; b.g = 1; b.fuse = 0; b.landed = false;
    b.seen = b.only = b.from = b.weapon = b.prop = b.hitS = null; b.small = b.once = b.roll = b.lit = b.big = b.crit = false; b.dmgv = 0; // 재활용한 몸체에 예전 역할이 남지 않게
    if (props) for (const k in props) b[k] = props[k];
    this.active.push(b); return b;
  }

  kill(b) { b.on = false; }

  /** 구를 보로노이 조각으로 깨뜨린다. */
  shatter(o) { // {x,y,z,r,mat,q?,vx,vy,vz,burst,chain,gen,pow,dx,dy,dz,frac}
    const rng = this.rng, q = o.q || randQ(rng);
    const n = CELLS, frac = o.frac ?? 1;
    for (let i = 0; i < n; i++) {
      if (frac < 1 && rng() > frac) continue;
      const c = CELL_INFO[i]; const p = rot(q, c.x * o.r, c.y * o.r, c.z * o.r);
      const l = Math.hypot(p.x, p.y, p.z) || 1; const j = 0.65 + rng() * 0.7;
      const b = this.spawn(T.CHUNK, o.x + p.x, Math.max(0.04, o.y + p.y), o.z + p.z, c.r * o.r * 0.92,
        { mat: o.mat, v: i, s: o.r, chain: o.chain || 0, gen: o.gen || 0, pow: o.pow ?? 1, qx: q.x, qy: q.y, qz: q.z, qw: q.w, rest: o.mat === 1 ? 0.34 : 0.16 });
      if (!b) return;
      const side = (p.x * (o.dx || 0) + p.y * (o.dy || 0) + p.z * (o.dz || 0)) / (o.r || 1);
      const fwd = 0.75 + 0.45 * side;
      b.vx = o.vx * fwd * j + (p.x / l) * o.burst * j; b.vy = o.vy * j + (p.y / l) * o.burst * j + o.burst * 0.25; b.vz = o.vz * fwd * j + (p.z / l) * o.burst * j;
      const s = (3 + o.burst) * 1.3; b.wx = (rng() - 0.5) * s; b.wy = (rng() - 0.5) * s; b.wz = (rng() - 0.5) * s;
      b.life = 4.5 + rng() * 3; b.heavy = o.r > 0.8;
    }
  }

  lump(x, y, z, r, mat, vx, vy, vz, chain = 0, gen = 0) {
    const b = this.spawn(T.LUMP, x, Math.max(r, y), z, r, { mat, chain, gen, vx, vy, vz, rest: mat === 1 ? 0.4 : 0.12, pow: 0.7 }); if (!b) return null;
    b.life = 2.5 + this.rng() * 3; const s = 14; b.wx = (this.rng() - 0.5) * s; b.wy = (this.rng() - 0.5) * s; b.wz = (this.rng() - 0.5) * s; return b;
  }

  // ───────── 눈사람 자세 ─────────
  poseSnowman(s) {
    const tx = s.tx, tz = s.tz; const grow = s.grow;
    let h = 0; const n = s.balls.length;
    for (let i = 0; i < n; i++) {
      const b = s.balls[i];
      const cy = i === 0 ? b.r * 0.9 : h + b.r * 0.78; h = cy + b.r * 0.78;
      if (!b.on) continue;
      const k = 0.55 + (i / Math.max(1, n - 1)) * 0.75; const ax = tx * k, az = tz * k; const c = Math.cos(Math.min(1.4, Math.hypot(ax, az)));
      b.x = s.x + Math.sin(ax) * cy * grow; b.z = s.z + Math.sin(az) * cy * grow; b.y = (cy * c + s.y) * grow;
      b.ax = ax; b.az = az;
    }
    s.height = h;
  }

  stepSnowman(s, dt) {
    if (s.grow < 1) s.grow = Math.min(1, s.grow + dt * 3.4);
    const heavy = s.boss ? 5 : 1;
    s.tvx += (-s.tx * 95 - s.tvx * 7) * dt; s.tvz += (-s.tz * 95 - s.tvz * 7) * dt;
    s.tx += s.tvx * dt; s.tz += s.tvz * dt;
    const sp = Math.hypot(s.vx, s.vz);
    if (sp > 0) {
      const f = Math.max(0, sp - (22 * this.friction * heavy) * dt) / sp; s.vx *= f; s.vz *= f;
      s.x += s.vx * dt; s.z += s.vz * dt;
      if (sp > 1.5) s.slid = sp;
    }
    if (s.y > 0 || s.vy) { s.vy += G * this.gravity * dt; s.y += s.vy * dt; if (s.y <= 0) { const v = -s.vy; s.y = 0; s.vy = 0; if (v > 4) this.emit({ t: 'thud', x: s.x, y: 0.1, z: s.z, p: Math.min(1, v / 12), mat: s.mat }); } }
    this.poseSnowman(s);
  }

  /** 서 있는 눈사람의 공 i에 충격량을 가한다. */
  push(s, i, jx, jy, jz) {
    const m = s.mass; const lev = 0.45 + i * 0.6;
    s.vx += jx / m * 0.8; s.vz += jz / m * 0.8; if (jy > 0) s.vy = Math.min(9, s.vy + jy / m * 0.5);
    const c = s.boss ? 0.12 : 1.7; s.tvx += jx / m * lev * c; s.tvz += jz / m * lev * c;
    const l = Math.hypot(s.tvx, s.tvz), lim = s.boss ? 1.5 : 16; if (l > lim) { s.tvx *= lim / l; s.tvz *= lim / l; }
  }

  // ───────── 한 스텝 ─────────
  step(dt) {
    this.time += dt; const g = G * this.gravity, act = this.active, fr = this.friction, rng = this.rng;
    for (const s of this.snowmen) if (!s.gone) this.stepSnowman(s, dt);
    this.separate(dt);

    const solids = this.solids; solids.length = 0;
    for (let i = 0; i < act.length; i++) {
      const b = act[i]; if (!b.on) continue;
      b.age += dt; if (b.type === T.TNT && b.sleep) { solids.push(b); continue; }
      if (b.sleep) { continue; }
      b.vy += g * b.g * dt; if (b.type === T.CHUNK || b.type === T.LUMP) { const d = 1 - 0.35 * dt; b.vx *= d; b.vz *= d; }
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      // 회전 적분
      const hx = b.wx * dt * 0.5, hy = b.wy * dt * 0.5, hz = b.wz * dt * 0.5; const { qx, qy, qz, qw } = b;
      b.qx += hx * qw + hy * qz - hz * qy; b.qy += hy * qw + hz * qx - hx * qz; b.qz += hz * qw + hx * qy - hy * qx; b.qw += -hx * qx - hy * qy - hz * qz;
      const ql = 1 / Math.sqrt(b.qx * b.qx + b.qy * b.qy + b.qz * b.qz + b.qw * b.qw); b.qx *= ql; b.qy *= ql; b.qz *= ql; b.qw *= ql;
      // 바닥
      if (b.y < b.r) {
        const vn = -b.vy; b.y = b.r;
        if (vn > 0) {
          if (this.ground(b, vn)) continue;
          b.vy = vn > 1 ? vn * b.rest : 0;
          const jt = Math.min(1, (0.55 * fr) * (1 + b.rest) * vn / (Math.hypot(b.vx, b.vz) + 0.01)); // 충돌 마찰
          b.vx -= b.vx * jt * 0.5; b.vz -= b.vz * jt * 0.5;
        }
        // 구름 저항 + 굴러가는 회전
        const roll = b.type === T.BALL || b.type === T.BOULDER || b.type === T.ORNAMENT; const sp = Math.hypot(b.vx, b.vz);
        const dec = (roll ? 2.4 : 13) * fr * dt; if (sp > 0) { const f = Math.max(0, sp - dec) / sp; b.vx *= f; b.vz *= f; }
        const k = Math.min(1, dt * 14); b.wx += (b.vz / b.r - b.wx) * k; b.wz += (-b.vx / b.r - b.wz) * k; b.wy *= 1 - k * 0.5;
        if (sp < 0.25 && Math.abs(b.vy) < 0.4) { b.still += dt; if (b.still > 0.25) { b.sleep = true; b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; } } else b.still = 0;
      }
      if (b.type !== T.CHUNK && b.type !== T.LUMP && b.type !== T.ACC) solids.push(b);
    }

    // 움직이는 것 ↔ 서 있는 눈사람
    for (let i = 0; i < act.length; i++) {
      const b = act[i]; if (!b.on || b.sleep) continue;
      const sp2 = b.vx * b.vx + b.vy * b.vy + b.vz * b.vz; if (sp2 < 1.2) continue;
      if (b.type === T.ACC || b.type === T.SNOWBALL) continue;
      for (const s of this.snowmen) {
        if (s.gone || s.grow < 0.6 || (b.only && b.only !== s && !b.only.gone && s.z > b.only.z + 0.4)) continue; // 겨눈 눈사람이 있으면 앞사람 사이로 지나간다
        const dx = b.x - s.x, dz = b.z - s.z, rr = s.reach + b.r; if (dx * dx + dz * dz > rr * rr || b.y - b.r > s.height + s.y) continue;
        for (let k = 0; k < s.balls.length; k++) {
          const o = s.balls[k]; if (!o.on) continue;
          const ex = o.x - b.x, ey = o.y - b.y, ez = o.z - b.z, R = o.r * s.grow + b.r, d2 = ex * ex + ey * ey + ez * ez;
          if (d2 >= R * R) continue;
          const d = Math.sqrt(d2) || 1e-3, nx = ex / d, ny = ey / d, nz = ez / d;
          const vn = (b.vx - s.vx) * nx + b.vy * ny + (b.vz - s.vz) * nz;
          b.x -= nx * (R - d); b.y -= ny * (R - d); b.z -= nz * (R - d);
          if (vn <= 0) continue;
          this.onHitStanding(b, s, k, vn, nx, ny, nz);
          if (!b.on) break;
          const heavy = b.type === T.BOULDER; const e = heavy ? 0.05 : b.rest + 0.12; const mr = heavy ? 0.12 : s.mass / (s.mass + b.m); const j = (1 + e) * vn * mr;
          b.vx -= nx * j; b.vy -= ny * j; b.vz -= nz * j;
          if (!o.on || s.gone) { b.vx += nx * j * 0.7; b.vy += ny * j * 0.7; b.vz += nz * j * 0.7; }
          b.wx += (rng() - 0.5) * vn; b.wy += (rng() - 0.5) * vn; b.wz += (rng() - 0.5) * vn;
          break;
        }
        if (!b.on) break;
      }
    }

    // 큰 것들끼리
    for (let i = 0; i < solids.length; i++) {
      const a = solids[i]; if (!a.on) continue;
      for (let j = i + 1; j < solids.length; j++) {
        const b = solids[j]; if (!b.on || (a.sleep && b.sleep)) continue;
        if ((a.type === T.SHOT && b.type === T.SHOT) || a.type === T.SNOWBALL || b.type === T.SNOWBALL) continue;
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, R = a.r + b.r, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= R * R) continue;
        const d = Math.sqrt(d2) || 1e-3, nx = dx / d, ny = dy / d, nz = dz / d; const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny + (a.vz - b.vz) * nz;
        const im = 1 / a.m + 1 / b.m, pen = (R - d) / im; a.x -= nx * pen / a.m; a.y -= ny * pen / a.m; a.z -= nz * pen / a.m; b.x += nx * pen / b.m; b.y += ny * pen / b.m; b.z += nz * pen / b.m;
        if (vn <= 0) continue; const J = (1.25 * vn) / im;
        a.vx -= nx * J / a.m; a.vy -= ny * J / a.m; a.vz -= nz * J / a.m; b.vx += nx * J / b.m; b.vy += ny * J / b.m; b.vz += nz * J / b.m; a.sleep = b.sleep = false; a.still = b.still = 0;
        if (vn > 3.5) this.onHitFree?.(a, b, vn);
      }
    }
    if (this.pend) this.stepPendulum(this.pend, dt);
  }

  ground(b, vn) {
    if (b.type === T.CHUNK) {
      if (vn > 2.2 && !b.landed) { b.landed = true; this.emit({ t: 'debris', x: b.x, y: b.y, z: b.z, p: Math.min(1, vn / 14) * Math.min(1, b.r * 5), mat: b.mat }); }
      if (vn > 6.5 && b.r > 0.13 && this.rng() < 0.55) { // 2차 파쇄
        const n = b.r > 0.25 ? 4 : 2; const { x, y, z, r, mat, vx, vz, chain, gen } = b; this.kill(b);
        for (let i = 0; i < n; i++) this.lump(x + (this.rng() - 0.5) * r, y, z + (this.rng() - 0.5) * r, r * (0.34 + this.rng() * 0.3), mat, vx * 0.6 + (this.rng() - 0.5) * 4, vn * (0.2 + this.rng() * 0.25), vz * 0.6 + (this.rng() - 0.5) * 4, chain, gen);
        this.emit({ t: 'puff', x, y: 0.05, z, r, mat }); return true;
      }
    } else if (b.type === T.BALL) {
      if (vn > 4.2 || b.pow > 1.5 && vn > 2.5) { this.onBreakFree(b, vn, 0, 1, 0); return true; }
      if (vn > 1.2) this.emit({ t: 'thud', x: b.x, y: 0.05, z: b.z, p: vn / 6, mat: b.mat });
    } else if (b.type === T.SHOT || b.type === T.ORNAMENT) { this.onShotLand?.(b, vn); return !b.on; }
    else if (b.type === T.BOULDER && vn > 3) this.emit({ t: 'thud', x: b.x, y: 0.05, z: b.z, p: 1, mat: 0, big: true });
    else if (b.type === T.ACC && vn > 3 && !b.landed) { b.landed = true; this.emit({ t: 'tok', x: b.x, y: 0, z: b.z, p: Math.min(1, vn / 10), v: b.v }); }
    return false;
  }

  /** 눈사람끼리 밀어내기 — 미끄러진 눈사람이 옆 눈사람을 친다. */
  separate() {
    const S = this.snowmen;
    for (let i = 0; i < S.length; i++) {
      const a = S[i]; if (a.gone) continue;
      for (let j = i + 1; j < S.length; j++) {
        const b = S[j]; if (b.gone) continue;
        const dx = b.x - a.x, dz = b.z - a.z, R = (a.reach + b.reach) * 0.86, d2 = dx * dx + dz * dz; if (d2 >= R * R) continue;
        const d = Math.sqrt(d2) || 1e-3, nx = dx / d, nz = dz / d, vn = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
        const wa = a.boss ? 0 : b.boss ? 1 : 0.5, p = (R - d) * 0.6; a.x -= nx * p * wa; a.z -= nz * p * wa; b.x += nx * p * (1 - wa); b.z += nz * p * (1 - wa);
        if (vn > 0.4) {
          const J = vn * 1.15 * (a.mass * b.mass) / (a.mass + b.mass); const ka = a.boss ? 0 : 1, kb = b.boss ? 0 : 1;
          a.vx -= nx * J / a.mass * ka; a.vz -= nz * J / a.mass * ka; b.vx += nx * J / b.mass * kb; b.vz += nz * J / b.mass * kb; b.tvx += nx * vn * 0.9 * kb; b.tvz += nz * vn * 0.9 * kb;
          if (vn > 2.5) this.onBump?.(a, b, vn);
        }
      }
    }
  }

  stepPendulum(p, dt) {
    const k = 19 / p.len; const dm = p.goal ? 0.05 : 0.75; if (p.goal && (p.gt -= dt) <= 0) this.onPendNext?.(p); p.avx += (-p.ax * k - p.avx * dm) * dt; p.avz += (-p.az * k - p.avz * dm) * dt; p.ax += p.avx * dt; p.az += p.avz * dt;
    const px = p.x, pz = p.z, py = p.y; p.x = p.cx + Math.sin(p.ax) * p.len; p.z = p.cz + Math.sin(p.az) * p.len; p.y = p.top - p.len + (1 - Math.cos(Math.min(1.5, Math.hypot(p.ax, p.az)))) * p.len * 0.18; // 실제 진자처럼 높이 솟으면 눈사람 머리 위로 지나가 버려서, 낮게 훑도록 눌러 준다
    p.vx = (p.x - px) / dt; p.vy = (p.y - py) / dt; p.vz = (p.z - pz) / dt; const sp = Math.hypot(p.vx, p.vz); if (sp < 2) return;
    for (const s of this.snowmen) {
      if (s.gone) continue; for (let k2 = 0; k2 < s.balls.length; k2++) { const o = s.balls[k2]; if (!o.on) continue; const ex = o.x - p.x, ey = o.y - p.y, ez = o.z - p.z; if (ex * ex + ey * ey + ez * ez < (o.r + p.r) ** 2) { this.onPendHit?.(p, s, k2, sp); break; } }
    }
  }

  /** 프레임당 한 번: 수명 정리와 파편끼리 겹침 해소. */
  endFrame(dt) {
    const act = this.active; let w = 0;
    for (let i = 0; i < act.length; i++) {
      const b = act[i];
      if (b.on && (b.age > b.life || b.y < -5 || Math.abs(b.x) > 40 || b.z < -45 || b.z > 16)) { if (b.type === T.BALL) this.onBreakFree(b, 2, 0, 1, 0); else b.on = false; }
    }
    for (let i = 0; i < act.length; i++) { const b = act[i]; if (b.on) act[w++] = b; else this.free.push(b); }
    act.length = w; this.relax();
  }

  relax() {
    const g = this.grid; g.clear(); const cs = 0.5;
    for (const b of this.active) {
      if ((b.type !== T.CHUNK) || b.r < 0.08 || b.y > 1.2) continue;
      const cx = Math.floor(b.x / cs), cz = Math.floor(b.z / cs);
      for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
        const cell = g.get((cx + ox) * 4096 + cz + oz); if (!cell) continue;
        for (const o of cell) {
          if (o.sleep && b.sleep) continue; const dx = b.x - o.x, dy = b.y - o.y, dz = b.z - o.z, R = (b.r + o.r) * 0.85, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= R * R || d2 < 1e-6) continue;
          const d = Math.sqrt(d2), p = (R - d) * 0.35 / d; const wb = o.sleep ? 1 : 0.5, wo = 1 - wb; b.x += dx * p * wb; b.y += Math.max(0, dy * p) * wb; b.z += dz * p * wb; o.x -= dx * p * wo; o.z -= dz * p * wo;
        }
      }
      const key = cx * 4096 + cz; const c = g.get(key); if (c) c.push(b); else g.set(key, [b]);
    }
  }
}

export function randQ(rng) { const a = rng() * 6.283, b = rng() * 6.283, u = rng(), s = Math.sqrt(1 - u), t = Math.sqrt(u); return { x: s * Math.sin(a), y: s * Math.cos(a), z: t * Math.sin(b), w: t * Math.cos(b) }; }
export function rot(q, x, y, z) { const ix = q.w * x + q.y * z - q.z * y, iy = q.w * y + q.z * x - q.x * z, iz = q.w * z + q.x * y - q.y * x, iw = -q.x * x - q.y * y - q.z * z; return { x: ix * q.w - iw * q.x - iy * q.z + iz * q.y, y: iy * q.w - iw * q.y - iz * q.x + ix * q.z, z: iz * q.w - iw * q.z - ix * q.y + iy * q.x }; }
