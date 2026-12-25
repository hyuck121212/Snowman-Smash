// 게임 규칙: 플레이어 공격, 데미지/연쇄, 웨이브, 보스, 보상. 렌더링과 무관하게 돌아간다(테스트에서도 그대로 사용).
const WIND = 1.05, FLY = 1.35, PERFECT_GUARD = 0.3; // 일반 눈사람이 던지기 전 예고/비행 시간 · 완벽 방어 구간
const BALL_Z = 1.3, BALL_SWEEP = 0.7, BALL_STAY = 13, BALL_CHANCE = 0.35; // 빨간 공: 처음 매달리는 깊이(맨 앞줄보다 앞), 훑는 시간, 치지 않으면 떠나는 시간, 무리마다 나올 확률
import { World, T, randQ } from './world.js';
import { WEAPONS, TYPES, STAGES, RUSH, CHARGE, COMBO_TIME, levelDamage } from '../config.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (t) => 1 - Math.pow(1 - t, 3);
let CHAIN = 1;

export class Game {
  constructor({ stage = 0, rush = false, save, halfW = 5.6, home = { x: 0, y: 2.5, z: 7.4 }, maxBodies = 520, rng = Math.random }) {
    this.save = save; this.rng = rng; this.halfW = halfW; this.home = { ...home }; this.side = clamp(halfW * 0.45, 1.2, 2.2); this.view = 0; this.f = { x: 0, z: -1 }; this.r = { x: 1, z: 0 }; // f·r: 플레이어가 보는 앞쪽과 오른쪽
    this.rush = rush;
    this.maxStep = maxBodies >= 500 ? 1 / 100 : 1 / 75; this.def = rush ? { ...RUSH, hp: 1, coin: 1, waves: [], name: '크리스마스 러시' } : STAGES[stage]; this.stage = stage;
    const w = (this.world = new World({ maxBodies, rng })); w.gravity = this.def.gravity; w.friction = this.def.friction;
    w.onHitStanding = (b, s, k, vn, x, y, z) => this.bodyHits(b, s, k, vn, x, y, z);
    w.onBreakFree = (b, v) => this.breakFree(b, v);
    w.onHitFree = (a, b, v) => { for (const o of [a, b]) if (o.on && o.type === T.BALL && v > 4) this.breakFree(o, v); for (const o of [a, b]) if (o.on && o.type === T.TNT && v > 5) this.igniteTnt(o, 0.05, o.chain); };
    w.onShotLand = (b) => this.shotBoom(b);
    w.onBump = (a, b, v) => { const c = a.lastCtx || b.lastCtx; if (v > 3 && c) { const k = 0; this.damage(b, k, this.ctx({ ...c, dmg: v * 1.4, gen: (c.gen || 0) + 1, speed: v * 0.6 }), true); } this.emit({ t: 'thud', x: (a.x + b.x) / 2, y: 0.5, z: (a.z + b.z) / 2, p: clamp(v / 8, 0.2, 1), mat: 0 }); };
    this.time = 0; this.hitstop = 0; this.slow = 0; this.slowScale = 1; this.timers = [];
    this.player = { x: home.x, y: home.y, z: home.z, sx: 0, sy: 0, sz: 0, state: 'idle', t: 0, charge: 0, perfect: false, weapon: 'kick', aim: null, dir: { x: 0, y: 0.1, z: -1 }, drag: { x: 0, y: 0 }, queue: null, shots: 0, holding: false, cd: 0, hold: 0, guard: false, guardT: 0, guardEnd: null };
    this.lobT = (this.def.lob || 0) * 0.7; this.lobber = null; this.blocks = 0; this.teach = false;
    this.combo = 0; this.comboT = 0; this.bestCombo = 0; this.special = 0; this.coins = 0; this.score = 0; this.kills = 0; this.hits = 0; this.perfects = 0; this.bestChain = 0;
    this.wave = -1; this.waveT = 0.5; this.state = 'play'; this.chains = new Map(); this.boss = null; this.well = null; this.props = []; this.byWeapon = {};
    this.left = rush ? RUSH.duration : 0; this.waveTotal = 0; this.waveHp = 1;
    this.initProps();
  }

  emit(e) { this.world.events.push(e); }
  drain() { const e = this.world.events; this.world.events = []; return e; }
  after(t, fn) { this.timers.push({ t, fn }); }
  get alive() { let n = 0; for (const s of this.world.snowmen) if (!s.gone && !s.dead) n++; return n; }
  lvl(w) { return levelDamage(this.save.levels[w] || 0); }
  ctx(o) { return { dmg: 1, dx: 0, dy: 0, dz: -1, speed: 8, mode: 'shatter', chain: CHAIN++, gen: 0, weapon: this.player.weapon, crit: false, ...o }; }

  // ───────── 배치 ─────────
  initProps() {
    const W = this.halfW; let n = 0; const list = this.def.props || [];
    if (!this.rush && this.stage > 0) this.initBall();
    for (const k of list) {
      const i = n++;
      if (k === 'tree') { const first = this.props.filter((p) => p.kind === 'tree').length; this.props.push({ kind: 'tree', x: (first ? 1 : -1) * (W + 0.7), z: first ? -4.6 : -2.2, y: 1.6, r: 1.1, h: 4.6, cd: 0, shake: 0 }); }
      if (k === 'pillar') { const xs = [-W * 0.95, W * 0.95, 0], zs = [-1.2, -3.2, -8.4]; this.props.push({ kind: 'pillar', x: xs[i], z: zs[i], y: 1.5, r: 0.6, h: 3.6, cd: 0, fall: 0, fx: 0, fz: -1 }); }
      if (k === 'tnt') { const xs = [-W * 0.55, W * 0.6, -W * 0.25, W * 0.2], zs = [-1.6, -4, -6.6, 0.2]; const p = { kind: 'tnt', hx: xs[i], hz: zs[i], x: xs[i], z: zs[i], y: 0.45, r: 0.5, cd: 0, body: null }; this.props.push(p); this.spawnTnt(p); }
      if (k === 'bell') this.props.push({ kind: 'bell', x: Math.min(W * 0.55, 3.2), z: -9.6, y: 3.1, r: 0.95, cd: 0, swing: 0 });
    }
  }
  /** 빨간 공: 아직 쳐 본 적이 없으면 첫 무리의 눈사람들 앞에 나와 칠 때까지 기다리고, 치면 한 무리를 다 쓸어버린다.
   *  그 뒤로는 가끔 좌우·가운데·뒤쪽 아무 데나 내려오고, 치면 가까운 눈사람 몇 개만 부순다. */
  initBall() {
    const p = (this.world.pend = { on: false, first: !this.save.ballTut, hy: 1.5, x0: 0, z0: BALL_Z, st: 'off', t: 0, x: 0, y: 12, z: BALL_Z, r: 0.95, spin: 0, tilt: 0, rx: 0, rz: BALL_Z, side: 1, c: null, hit: null, fx: 0, path: null }); this.ballAt = new Set(); if (p.first) this.ballAt.add(0); else this.planBall(1);
    this.props.push({ kind: 'wrecker', pend: p, cd: Infinity, r: 1.1, get x() { return p.x; }, get y() { return p.y; }, get z() { return p.z; } });
  }
  planBall(from) { for (let w = from; w < this.def.waves.length; w++) if (!this.def.waves[w].boss && this.rng() < BALL_CHANCE) this.ballAt.add(w); }
  placeBall(p) { const h = this.home, z = BALL_Z - this.rng() * 8, lim = ((this.halfW + 0.5) / (h.z + 1.6)) * (h.z - z) - 1.15; p.z0 = z; p.x0 = (this.rng() * 2 - 1) * clamp(lim, 0, this.halfW - 0.4); p.hy = 2.3 + (BALL_Z - z) * 0.2; }
  spawnTnt(p) { p.body = this.world.spawn(T.TNT, p.hx, 0.42, p.hz, 0.42, { life: 1e9, m: 3, rest: 0.3, sleep: true }); if (p.body) { p.body.prop = p; } }

  makeSnowman(type, x, z, { scale = 1, hpMul = 1, hat, delay = 0, boss = null } = {}) {
    const d = boss ? { balls: [[0.5, 1], [0.38, 1], [0.28, 1]], coins: boss.coins, mat: boss.mat, hats: [boss.hat] } : TYPES[type]; const rng = this.rng;
    const s = {
      type, name: d.name, x, z, y: 0, vx: 0, vy: 0, vz: 0, tx: 0, tz: 0, tvx: 0, tvz: 0, mat: d.mat, scale, grow: -delay, gone: false, dead: false, boss, balls: [], mass: 0, reach: 0, height: 1,
      hat: hat || d.hats[(rng() * d.hats.length) | 0], scarf: (rng() * 5) | 0, seed: rng(), weak: -1, coins: d.coins, doom: 0, lastCtx: null, hop: d.hop ? 0.8 : 0, explode: !!d.explode, born: this.time, id: CHAIN++, slid: 0, yaw: (rng() - 0.5) * 0.5, flinch: 0,
    };
    const hp = this.def.hp * this.waveHp * hpMul;
    for (const [r, h] of d.balls) { const br = r * scale * (boss ? 1 : 0.95 + rng() * 0.1); s.balls.push({ r: br, hp: h * hp, max: h * hp, on: true, x, y: 0, z, dmg: 0, hx: 0, hy: 0, hz: 1, flash: 0, ax: 0, az: 0, q: randQ(rng) }); s.mass += br * br * br * 60; s.reach = Math.max(s.reach, br); }
    if (!boss && type !== 'kid' && type !== 'gift' && type !== 'bomb' && rng() < 0.3) s.weak = (rng() * s.balls.length) | 0;
    this.world.snowmen.push(s); this.world.poseSnowman({ ...s, grow: 1, balls: s.balls, x, z }); return s;
  }

  formation(kind, n) {
    const W = this.halfW - 0.5, out = [], rng = this.rng; const narrow = W < 3.4;
    if (kind === 'trio') return [[-W * 0.42, -0.8], [0, -2], [W * 0.42, -0.8]].slice(0, n);
    if (kind === 'pins') { let row = 1, k = 0, z = -0.4; const gap = Math.min(1.35, (W * 2) / 5); while (out.length < n) { out.push([(k - (row - 1) / 2) * gap, z]); if (++k >= row) { k = 0; row = Math.min(row + 1, narrow ? 4 : 6); z -= 1.25; } } }
    else if (kind === 'circle') { const rx = Math.min(W, 3.6), rz = 2.6; const inner = n > 8 ? Math.floor(n / 3) : 1; for (let i = 0; i < n; i++) { const inn = i < inner; const c = inn ? inner : n - inner, a = ((inn ? i : i - inner) / c) * 6.283 + 0.5; const k = inn ? (inner === 1 ? 0 : 0.42) : 1; out.push([Math.cos(a) * rx * k, -3.2 + Math.sin(a) * rz * k]); } }
    else { const per = narrow ? 3 : 5; for (let i = 0; i < n; i++) { const r = Math.floor(i / per), c = Math.min(per, n - r * per), k = i % per; out.push([(c === 1 ? 0 : (k / (c - 1) - 0.5) * 2) * W * (narrow ? 0.85 : 0.78) + (r % 2) * 0.35, -0.3 - r * 1.75]); } }
    return out.map(([x, z]) => [clamp(x + (rng() - 0.5) * 0.25, -W, W), z + (rng() - 0.5) * 0.25]);
  }

  nextWave() {
    this.wave++; const rng = this.rng; let w;
    if (this.rush) {
      const n = this.wave; this.waveHp = Math.pow(1.24, n); const kinds = ['pins', 'rows', 'circle']; const c = Math.min(15, 5 + n); const mix = { kid: 0, normal: 0, tall: 0, ice: 0, bomb: 0 };
      for (let i = 0; i < c; i++) { const r = rng(); if (r < 0.28) mix.kid++; else if (r < 0.62) mix.normal++; else if (r < 0.62 + Math.min(0.14, n * 0.03)) mix.tall++; else if (r < 0.76 + Math.min(0.12, n * 0.025)) mix.bomb++; else if (n > 2) mix.ice++; else mix.normal++; }
      w = { f: kinds[(rng() * 3) | 0], mix, gift: n % 3 === 2 ? 1 : 0 };
    } else w = this.def.waves[this.wave];
    if (!w) return this.finish(true);
    this.waveT = -1; this.emit({ t: 'wave', n: this.wave, total: this.def.waves.length, boss: !!w.boss });
    const rb = this.world.pend; if (rb) { if (this.ballAt.has(this.wave) && !w.boss) { if (!rb.first) this.placeBall(rb); rb.on = true; rb.st = 'in'; rb.t = rb.first ? -0.25 : -0.9; rb.y = 12; rb.x = rb.rx = rb.x0; rb.z = rb.rz = rb.z0; } else if (rb.st === 'in' || rb.st === 'idle') this.leaveBall(rb); }
    if (w.boss) return this.startBoss(w.boss);
    const list = []; for (const k in w.mix) for (let i = 0; i < w.mix[k]; i++) list.push(k); const gifts = w.gift || w.mix.gift || 0;
    for (let i = 0; i < (w.gift || 0); i++) list.push('gift');
    for (let i = list.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; [list[i], list[j]] = [list[j], list[i]]; }
    const pos = this.formation(w.f, list.length); list.forEach((k, i) => this.makeSnowman(k, pos[i][0], pos[i][1], { delay: 0.05 + i * 0.045 })); this.waveTotal = list.length;
  }

  startBoss(b) {
    const s = this.makeSnowman('boss', 0, -5, { scale: b.scale, boss: b, delay: 0.5 }); s.y = 9; s.grow = 1; s.name = b.name; s.hp = s.maxHp = b.hp; s.phase = 0; s.weakT = 1.5; s.weakPt = null; s.throwT = b.throwEvery; s.minT = 7;
    this.boss = s; this.emit({ t: 'bossIn', name: b.name }); this.minions(4);
  }
  minions(n) { const W = this.halfW - 0.6, k = this.boss.boss.minions; for (let i = 0; i < n; i++) { const side = i % 2 ? 1 : -1; this.makeSnowman(this.rng() < 0.55 ? k : 'kid', side * (W * (0.42 + 0.5 * this.rng())), -0.6 - this.rng() * 3.2, { delay: 0.6 + i * 0.1 }).minion = true; } }

  // ───────── 데미지 ─────────
  rollCrit(extra = 0) { return this.rng() < 0.08 + 0.04 * (this.save.perks.clover || 0) + extra; }

  /** 공 하나에 데미지. indirect 이면 파편/충돌 데미지(히트 이펙트 생략). */
  damage(s, i, c, indirect = false) {
    if (s.gone || s.dead && !s.balls[i]?.on) return; const o = s.balls[i]; if (!o || !o.on || s.grow < 0.25) return;
    s.lastCtx = { chain: c.chain, gen: c.gen, weapon: c.weapon, dx: c.dx, dy: c.dy, dz: c.dz, speed: c.speed, pow: c.pow };
    s.flinch = 1; o.flash = 1; let dmg = c.dmg;
    if (s.boss) return this.damageBoss(s, i, c, indirect);
    if (!indirect && s.weak === i) { dmg *= 5; c.weak = true; this.emit({ t: 'weak', x: o.x, y: o.y, z: o.z }); s.weak = -1; this.addSpecial(6); this.stop(0.07); }
    const before = o.hp / o.max; o.hp -= dmg; o.dmg = clamp(1 - o.hp / o.max, 0, 1);
    this.setCrackPoint(o, c);
    if (dmg > 1) this.emit({ t: 'dmg', x: o.x, y: o.y + o.r, z: o.z, n: dmg, crit: c.crit, weak: c.weak, indirect });
    if (o.hp <= 0) this.breakBall(s, i, c, clamp(-o.hp / o.max, 0, 4));
    else if (Math.floor(before * 4) !== Math.floor((o.hp / o.max) * 4)) this.emit({ t: 'crack', x: o.x, y: o.y, z: o.z, r: o.r, mat: s.mat, p: o.dmg });
  }
  setCrackPoint(o, c) { const l = Math.hypot(c.dx, c.dy, c.dz) || 1; o.hx = -c.dx / l; o.hy = -c.dy / l + 0.1; o.hz = -c.dz / l; }

  breakBall(s, i, c, over) {
    const o = s.balls[i]; o.on = false; const w = this.world, rng = this.rng; const mat = s.mat; const pow = c.pow ?? 1; const v = c.speed;
    const flies = c.mode === 'launch' && over < 1.4 && mat !== 1;
    if (flies) {
      const b = w.spawn(T.BALL, o.x, o.y, o.z, o.r, { mat, vx: c.dx * v, vy: c.dy * v + 1.5, vz: c.dz * v, chain: c.chain, gen: c.gen, pow: pow * 1.6, rest: 0.25, sm: s, bi: i, life: 2.2, qx: o.q.x, qy: o.q.y, qz: o.q.z, qw: o.q.w });
      if (b) { b.wx = c.dz * v / o.r; b.wz = -c.dx * v / o.r; b.x += c.dx * 0.1; b.z += c.dz * 0.1; b.dmg = 0.75; b.hx = o.hx; b.hy = o.hy; b.hz = o.hz; }
      for (let k = 0; k < 5; k++) w.lump(o.x, o.y, o.z, o.r * (0.12 + rng() * 0.14), mat, c.dx * v * 0.5 + (rng() - 0.5) * 6, 2 + rng() * 4, c.dz * v * 0.5 + (rng() - 0.5) * 6, c.chain, c.gen);
      this.emit({ t: 'launch', x: o.x, y: o.y, z: o.z, r: o.r, mat, dx: c.dx, dy: c.dy, dz: c.dz, v });
    } else {
      const k = 0.5 + Math.min(0.35, over * 0.12);
      w.shatter({ x: o.x, y: o.y, z: o.z, r: o.r, mat, q: o.q, vx: c.dx * v * k, vy: c.dy * v * k + 1, vz: c.dz * v * k, burst: (mat === 1 ? 4 : 3) + Math.min(5, over * 1.6) + (c.burst || 0), chain: c.chain, gen: c.gen, pow, dx: c.dx, dy: c.dy, dz: c.dz });
    }
    this.emit({ t: 'break', x: o.x, y: o.y, z: o.z, r: o.r, mat, dx: c.dx, dy: c.dy, dz: c.dz, p: clamp(0.4 + over * 0.3 + o.r * 0.4, 0.3, 1), gen: c.gen, flies });
    this.dropGear(s, i, c);
    for (let k = i + 1; k < s.balls.length; k++) this.dropBall(s, k, c, 0.22);
    const left = s.balls.filter((b) => b.on).length;
    if (left <= 1 && !s.dead) { this.credit(s, c); if (left) s.doom = 0.12 + rng() * 0.1; }
    if (!left) s.gone = true;
  }

  /** 받침을 잃은 공을 떨어뜨린다 */
  dropBall(s, k, c, f) {
    const o = s.balls[k]; if (!o.on) return; o.on = false; const rng = this.rng, v = c.speed || 4;
    const b = this.world.spawn(T.BALL, o.x, o.y, o.z, o.r, { mat: s.mat, qx: o.q.x, qy: o.q.y, qz: o.q.z, qw: o.q.w, chain: c.chain, gen: c.gen, pow: 1, sm: s, bi: k, life: 1.6 + rng() * 0.6, vx: c.dx * v * f + s.tvx * (o.y) * 0.4 + (rng() - 0.5), vy: 0.8 + rng() * 1.6, vz: c.dz * v * f + s.tvz * (o.y) * 0.4 + (rng() - 0.5) });
    if (b) { b.dmg = 0.4; b.hx = 0; b.hy = 0; b.hz = 1; b.wx = (rng() - 0.5) * 5; b.wz = (rng() - 0.5) * 5; }
    this.dropGear(s, k, c);
  }

  dropGear(s, i, c) {
    const o = s.balls[i], rng = this.rng, w = this.world, top = i === s.balls.length - 1; const v = c.speed * 0.35; const k = s.scale;
    const put = (v2, r, dy) => { const b = w.spawn(T.ACC, o.x, o.y + dy, o.z, r * k, { v: v2, s: k, rest: 0.42, vx: c.dx * v + (rng() - 0.5) * 3, vy: 3.5 + rng() * 4, vz: c.dz * v + (rng() - 0.5) * 3, life: 5, mat: s.scarf }); if (b) { b.wx = (rng() - 0.5) * 16; b.wy = (rng() - 0.5) * 16; b.wz = (rng() - 0.5) * 16; } };
    if (top) { put('carrot', 0.07, 0); if (s.hat !== 'none') put(s.hat, 0.16, o.r); put('coal', 0.05, 0.05); } else if (i === s.balls.length - 2) { put('arm', 0.08, 0.1); put('arm', 0.08, 0.1); }
  }

  topple(s) {
    const c = s.lastCtx || this.ctx({ speed: 3 }); const l = Math.hypot(s.tx, s.tz) || 1; const n = s.balls.length;
    const cc = { ...c, dx: s.tx / l, dy: 0, dz: s.tz / l, speed: 4 };
    for (let k = n - 1; k >= 1; k--) { const o = s.balls[k]; if (!o.on) continue; this.dropBall(s, k, cc, 0.9 + 0.35 * k); }
    this.emit({ t: 'topple', x: s.x, y: 0.6, z: s.z, mat: s.mat, h: s.height }); this.credit(s, c); if (s.balls[0].on) s.doom = 0.3; else s.gone = true;
  }

  credit(s, c) {
    if (s.dead) return; s.dead = true; this.kills++; this.combo++; this.comboT = COMBO_TIME + 0.4 * (this.save.perks.mitten || 0); this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.byWeapon[c.weapon] = (this.byWeapon[c.weapon] || 0) + 1; this.addSpecial(5);
    let ch = this.chains.get(c.chain); if (!ch) this.chains.set(c.chain, (ch = { n: 0, t: 0, x: 0, y: 0, z: 0 })); ch.n++; ch.t = 1; ch.x = s.x; ch.y = s.height; ch.z = s.z; this.bestChain = Math.max(this.bestChain, ch.n);
    const o = s.balls[Math.min(1, s.balls.length - 1)];
    if (ch.n >= 2) { this.emit({ t: 'chain', n: ch.n, x: s.x, y: s.height + 0.3, z: s.z }); if (ch.n === 5 || ch.n === 9) this.slowmo(0.32, 0.4); }
    const mult = this.comboMult() * (1 + (c.gen > 0 ? 0.25 : 0)) * (c.weak ? 1.5 : 1) * (c.perfect ? 1.25 : 1) * (s.minion ? 0.4 : 1);
    this.pay(s.coins * mult, s.x, o.y, s.z, s.type === 'gift' ? 14 : 0); this.score += Math.round(s.coins * 10 * mult);
    if (this.combo && this.combo % 10 === 0) this.emit({ t: 'combo', n: this.combo });
    if (s.explode) { const x = s.x, z = s.z; this.after(0.13, () => this.explode(x, 0.6, z, 2.7, 34 * this.def.hp * this.waveHp, { chain: c.chain, gen: c.gen + 1, weapon: c.weapon }, 'firework')); }
    if (s.type === 'gift') { this.emit({ t: 'giftOpen', x: s.x, y: 1, z: s.z }); if (this.rush) { this.left += 3; this.emit({ t: 'time', n: 3 }); } }
    if (this.rush && this.waveT < 0 && this.alive > 0 && this.alive <= 2) this.waveT = 0.3;
    if (!this.boss && this.alive === 0 && this.wave >= 0 && this.waveT < 0) { this.slowmo(0.28, 0.5); this.waveT = this.rush ? 0.45 : 1.15; this.emit({ t: 'waveClear', n: this.wave }); }
  }
  comboMult() { return 1 + Math.min(50, this.combo) * 0.03; }
  pay(n, x, y, z, extra = 0) { const v = Math.max(1, Math.round(n * this.def.coin * (1 + 0.12 * (this.save.perks.pocket || 0)))); this.coins += v; this.save.coins += v; this.emit({ t: 'coins', n: v, x, y, z, k: clamp(Math.round(2 + v / 5) + extra, 2, 22) }); }
  addSpecial(n) { const b = this.special; this.special = Math.min(100, b + n); if (b < 100 && this.special >= 100) this.emit({ t: 'specialReady' }); }
  stop(t) { this.hitstop = Math.max(this.hitstop, t); }
  slowmo(scale, t) { this.slowScale = scale; this.slow = Math.max(this.slow, t); }

  damageBoss(s, i, c, indirect) {
    if (s.dead || s.y > 0.1) return; const o = s.balls[i]; let dmg = c.dmg * (indirect ? 0.8 : 1);
    if (s.weakPt && !indirect && c.hitPoint) { const w = this.weakPos(s); if (Math.hypot(w.x - c.hitPoint.x, w.y - c.hitPoint.y, w.z - c.hitPoint.z) < 0.85) { dmg *= 2.6; c.weak = true; this.emit({ t: 'weak', x: w.x, y: w.y, z: w.z }); s.weakPt = null; s.weakT = 1.1; this.addSpecial(8); this.stop(0.08); } }
    s.hp -= dmg; const r = clamp(1 - s.hp / s.maxHp, 0, 1); for (const b of s.balls) b.dmg = Math.max(b.dmg, r * 0.85); o.dmg = Math.min(1, o.dmg + 0.05); this.setCrackPoint(o, c);
    if (dmg > 1) this.emit({ t: 'dmg', x: o.x, y: o.y + o.r * 0.6, z: o.z + o.r, n: dmg, crit: c.crit, weak: c.weak, indirect });
    const n = Math.min(7, 1 + dmg / s.maxHp * 60); const hx = c.hitPoint?.x ?? o.x - c.dx * o.r, hy = c.hitPoint?.y ?? o.y, hz = c.hitPoint?.z ?? o.z - c.dz * o.r;
    if (!indirect) for (let k = 0; k < n; k++) this.world.lump(hx, hy, hz, 0.07 + this.rng() * 0.12, s.mat, (this.rng() - 0.5) * 8, 2 + this.rng() * 5, 1 + this.rng() * 5, c.chain, 0);
    const ph = s.hp < s.maxHp * 0.33 ? 2 : s.hp < s.maxHp * 0.66 ? 1 : 0;
    if (s.hp <= 0) return this.bossDown(s, c);
    if (ph > s.phase) { s.phase = ph; this.emit({ t: 'bossPhase', x: o.x, y: o.y, z: o.z, n: ph, mat: s.mat }); this.stop(0.12); this.slowmo(0.35, 0.35); for (const b of s.balls) this.world.shatter({ x: b.x, y: b.y, z: b.z + b.r * 0.4, r: b.r * 0.62, mat: s.mat, vx: 0, vy: 2, vz: 3, burst: 6, frac: 0.6, chain: c.chain, gen: 1, pow: 0.8 }); this.minions(3); s.throwT = Math.min(s.throwT, 1.5); }
  }
  weakPos(s) { const w = s.weakPt, o = s.balls[w.i]; return { x: o.x + w.x * o.r, y: o.y + w.y * o.r, z: o.z + w.z * o.r }; }
  bossDown(s, c) {
    s.dead = true; s.weakPt = null; this.boss = null; this.slowmo(0.22, 1.1); this.stop(0.16); this.kills++; this.combo++; this.comboT = 5; this.bestCombo = Math.max(this.bestCombo, this.combo); this.byWeapon[c.weapon] = (this.byWeapon[c.weapon] || 0) + 1;
    this.emit({ t: 'bossDown', x: s.x, y: 2, z: s.z }); const hit = { ...c, mode: 'shatter', speed: 5, burst: 3 };
    s.balls.forEach((o, k) => this.after(0.1 + k * 0.24, () => { if (!o.on) return; o.on = false; const y = Math.max(o.r, o.y - k * 0.7);
      this.world.shatter({ x: o.x, y, z: o.z, r: o.r, mat: s.mat, q: o.q, vx: hit.dx * 3, vy: 3, vz: hit.dz * 3, burst: 7.5, chain: c.chain, gen: 1, pow: 2.5 }); this.emit({ t: 'break', x: o.x, y, z: o.z, r: o.r, mat: s.mat, dx: hit.dx, dy: 0, dz: hit.dz, p: 1, gen: 0, big: true }); this.dropGear(s, k, { ...hit, speed: 9 });
      if (k === s.balls.length - 1) s.gone = true; }));
    for (const m of this.world.snowmen) if (m.minion && !m.dead) this.after(0.5 + this.rng() * 0.5, () => { if (!m.gone && !m.dead && m.balls[0].on) this.damage(m, 0, this.ctx({ ...hit, dmg: 1e5, dx: 0, dz: -1 }), true); });
    for (let k = 0; k < 4; k++) this.after(0.2 + k * 0.22, () => this.pay(s.coins / 4 / this.def.coin, s.x + (this.rng() - 0.5) * 2, 1.6, s.z + 1, 12)); this.score += s.coins * 10;
    this.after(2.6, () => this.finish(true));
  }

  finish(win) { if (this.state !== 'play') return; this.state = 'done'; this.emit({ t: 'finish', win }); }

  // ───────── 물리 콜백 ─────────
  bodyHits(b, s, k, vn, nx, ny, nz) {
    const w = this.world; const l = Math.hypot(b.vx, b.vy, b.vz) || 1; const dx = b.vx / l, dy = b.vy / l, dz = b.vz / l;
    const base = { chain: b.chain, gen: b.gen + 1, weapon: this.weaponOf(b), dx, dy: Math.max(0, dy) * 0.5, dz, pow: b.pow * 0.85 };
    if (b.type === T.SHOT || b.type === T.ORNAMENT) { b.hitS = s; b.hitK = k; return this.shotBoom(b, dx, dz); }
    if (b.type === T.CHUNK || b.type === T.LUMP) {
      if (vn < 2.6 || b.hits > 1) return; b.hits++; const j = b.m * vn * 0.9; if (!s.boss) w.push(s, k, nx * j, 0, nz * j);
      const dmg = b.m * vn * 1.05 * b.pow; if (dmg > 0.25) this.damage(s, k, this.ctx({ ...base, dmg, speed: vn * 0.7 }), true); if (vn > 5) this.emit({ t: 'puff', x: b.x, y: b.y, z: b.z, r: b.r, mat: b.mat }); return;
    }
    if (b.type === T.BALL) {
      if (vn < 1.5) return; const j = b.m * vn * 1.1; if (!s.boss) w.push(s, k, nx * j, 0, nz * j); const dmg = 15 * b.pow * clamp(vn / 12, 0.2, 1.8) * clamp(b.r / 0.38, 0.6, 2.5);
      this.emit({ t: 'clash', x: b.x + nx * b.r, y: b.y, z: b.z + nz * b.r, p: clamp(vn / 16, 0.2, 1), mat: s.mat }); this.damage(s, k, this.ctx({ ...base, dmg, speed: vn * 0.75, mode: vn > 10 ? 'launch' : 'shatter' }), true); if (vn > 4) this.breakFree(b, vn); return;
    }
    if (b.type === T.BOULDER) { if (s.hitBy === b.id && this.time - s.hitT < 0.3) return; s.hitBy = b.id; s.hitT = this.time; this.emit({ t: 'clash', x: s.x, y: b.y, z: s.z, p: 1, mat: s.mat }); w.push(s, k, nx * s.mass * vn * 0.6, 2, nz * s.mass * vn * 0.6); this.damage(s, k, this.ctx({ ...base, dmg: b.dmgv || 60, speed: Math.max(9, vn), mode: 'shatter', dy: 0.3 }), true); return; }
    if (b.type === T.TNT) { if (vn > 4) this.igniteTnt(b, 0.02, b.chain); }
  }
  weaponOf(b) { return b.weapon || this.chainWeapon?.get?.(b.chain) || this.player.weapon; }

  breakFree(b, v) {
    if (!b.on) return; b.on = false; const s = Math.hypot(b.vx, b.vz); this.world.shatter({ x: b.x, y: Math.max(b.r * 0.6, b.y), z: b.z, r: b.r, mat: b.mat, q: { x: b.qx, y: b.qy, z: b.qz, w: b.qw }, vx: b.vx * 0.55, vy: Math.max(0.5, -b.vy * 0.12), vz: b.vz * 0.55, burst: 1.6 + Math.min(4.5, v * 0.28), chain: b.chain, gen: b.gen, pow: b.pow, dx: s ? b.vx / s : 0, dy: 0, dz: s ? b.vz / s : 0 });
    this.emit({ t: 'break', x: b.x, y: b.y, z: b.z, r: b.r, mat: b.mat, dx: 0, dy: 0, dz: 0, p: clamp(0.2 + v / 18, 0.25, 0.9), gen: b.gen, fall: true });
  }

  shotBoom(b, dx = 0, dz = -1) {
    if (!b.on) return; b.on = false; const big = b.big || b.type === T.ORNAMENT; const c = { chain: b.chain, gen: b.gen, weapon: b.weapon || 'cannon' };
    if (b.hitS) { const s = b.hitS; b.hitS = null; const c2 = this.ctx({ ...c, dmg: b.dmgv, dx, dy: 0.15, dz, speed: big ? 14 : 11, mode: 'shatter', pow: 1.3, crit: b.crit, hitPoint: { x: b.x, y: b.y, z: b.z } }); this.hits++; this.addSpecial(0.8); if (this.comboT > 0) this.comboT = Math.max(this.comboT, 2); if (!s.boss) this.world.push(s, b.hitK, dx * s.mass * 0.9, 0, dz * s.mass * 0.9); this.damage(s, b.hitK, c2); this.stop(big ? 0.03 : 0.012); }
    this.explode(b.x, b.y, b.z, (big ? 2.15 : 1) * WEAPONS.cannon.radius * (b.weapon === 'cannon' ? 1 + 0.06 * (this.save.levels.cannon || 0) : 1), b.dmgv * (big ? 1 : 0.5), c, big ? 'ornament' : 'pop');
  }

  explode(x, y, z, R, dmg, c, fx) {
    this.emit({ t: 'boom', x, y, z, r: R, fx });
    for (const s of this.world.snowmen) {
      if (s.gone || s.grow < 0.5) continue; const d = Math.hypot(s.x - x, s.z - z); if (d > R + s.reach) continue; const f = clamp(1.15 - d / (R + s.reach), 0.2, 1); const l = d || 1; const dx = d ? (s.x - x) / l : 0, dz = d ? (s.z - z) / l : -1; const v = (fx === 'pop' ? 4 : 11) * f;
      const cc = this.ctx({ ...c, dmg: dmg * f, dx, dy: 0.45, dz, speed: v, mode: 'shatter', pow: fx === 'pop' ? 0.6 : 1.1 });
      if (!s.boss) this.world.push(s, 1, dx * v * s.mass * 0.7, v * s.mass * 0.5, dz * v * s.mass * 0.7);
      let k = -1; for (let i = 0; i < s.balls.length; i++) if (s.balls[i].on && (k < 0 || Math.abs(s.balls[i].y - y) < Math.abs(s.balls[k].y - y))) k = i; if (k >= 0) this.damage(s, k, cc, true);
    }
    for (const b of this.world.active) {
      if (!b.on || b.type === T.SHOT || b.type === T.SNOWBALL || b.type === T.BOULDER) continue; const dx = b.x - x, dy = b.y - y, dz = b.z - z, d = Math.hypot(dx, dy, dz); if (d > R * 1.25) continue;
      if (b.type === T.TNT) { if (fx !== 'pop') this.igniteTnt(b, 0.12, c.chain); continue; }
      const f = (1 - d / (R * 1.25)) * (fx === 'pop' ? 5 : 12), l = d || 1; b.vx += dx / l * f; b.vz += dz / l * f; b.vy += (Math.abs(dy) / l) * f * 0.6 + f * 0.45; b.sleep = false; b.still = 0;
    }
  }

  igniteTnt(b, t, chain) { if (b.lit) return; b.lit = true; b.sleep = false; this.after(t, () => { if (!b.on) return; b.on = false; b.lit = false; if (b.prop) { b.prop.cd = 11; b.prop.body = null; } this.explode(b.x, b.y, b.z, 3.1, 52 * this.def.hp * this.waveHp, { chain: chain || CHAIN++, gen: 1, weapon: this.player.weapon }, 'tnt'); }); }

  // ───────── 플레이어 입력 ─────────
  setWeapon(id) { const p = this.player; if (!this.save.owned[id] || p.weapon === id) return false; p.weapon = id; p.holding = false; p.queue = null; if (p.state === 'charge' || p.state === 'dash' || p.state === 'ram') { p.state = 'idle'; p.ram = null; p.t = 0; } this.emit({ t: 'equip', id }); return true; }

  /** 정면을 본 채 왼쪽(-1) · 가운데(0) · 오른쪽(1)으로 한 걸음 옮겨 뒤에 가린 눈사람을 본다 */
  turn(dir) { const v = clamp(this.view + dir, -1, 1); if (this.state !== 'play' || v === this.view) return false; this.view = v; this.emit({ t: 'turn', dir, view: v }); return true; }

  // ───────── 막기 ─────────
  get guarding() { return this.player.guard && this.player.state === 'idle'; }
  guard(on) {
    const p = this.player; if (!on) { if (p.guard && p.guardEnd === null) p.guardEnd = Math.max(0, 0.42 - p.guardT); return; } if (this.state !== 'play' || (p.guard && p.guardEnd === null)) return;
    p.guard = true; p.guardT = 0; p.guardEnd = null; p.holding = false; p.queue = null; p.shots = 0; if (p.state === 'charge' || p.state === 'recover') { p.state = 'idle'; p.t = 0; } this.emit({ t: 'guard' });
  }

  press(aim) { if (this.player.guard) return; if (!aim.sm && !aim.prop && !aim.snowball) aim = { ...aim, x: clamp(aim.x, -this.halfW, this.halfW), y: clamp(aim.y, 0.3, 3), z: clamp(aim.z, -8, 1.5) }; // 빈 곳을 눌러도 경기장 밖으로 나가지 않고, 근처에 아무도 없으면 제자리에서 휘두른다
    if (!aim.sm && !aim.prop && !aim.snowball) aim.f = this.world.snowmen.some((s) => !s.gone && Math.hypot(s.x - aim.x, s.z - aim.z) < 2.4) ? 0.6 : 0.15;
   
    const p = this.player; if (this.state !== 'play') return; const w = WEAPONS[p.weapon]; p.holding = true;
    if (p.state === 'dash' || p.state === 'ram' || p.state === 'special' || (p.state === 'recover' && p.t < w.recover * 0.4)) { p.queue = { aim, released: false }; return; }
    this.beginCharge(aim);
  }
  beginCharge(aim) { const p = this.player; p.state = 'charge'; p.t = 0; p.aim = aim; p.charge = 0; p.perfect = false; p.drag = { x: 0, y: 0 }; p.sx = p.x; p.sy = p.y; p.sz = p.z; p.cue = false; this.emit({ t: 'ready', weapon: p.weapon }); }
  drag(dx, dy, aim) { const p = this.player; p.drag = { x: clamp(dx, -1, 1), y: clamp(dy, -1, 1) }; if (WEAPONS[p.weapon].auto && aim) p.aim = aim; }
  release() {
    const p = this.player; p.holding = false; if (p.queue && p.state !== 'charge') { p.queue.released = true; return; }
    if (p.state !== 'charge') return; if (WEAPONS[p.weapon].auto) { if (!p.shots) this.fire(); p.state = 'recover'; p.t = 0; p.shots = 0; return; }
    this.launchAttack();
  }
  launchAttack() {
    const p = this.player, w = WEAPONS[p.weapon]; const ch = clamp(p.t / CHARGE.full, 0, 1); p.charge = p.t < 0.16 ? 0 : ch; p.perfect = p.t >= CHARGE.perfectFrom && p.t <= CHARGE.perfectTo;
    p.state = 'dash'; p.t = 0; p.sx = p.x; p.sy = p.y; p.sz = p.z; const c = this.contact(); p.wind = w.wind + (w.reach < 50 ? Math.min(0.05, Math.hypot(c.x - p.x, c.z - p.z) * 0.004) : 0); this.emit({ t: 'swing', weapon: p.weapon, p: p.charge });
  }

  aimPoint(a = this.player.aim) {
    if (!a) return { x: 0, y: 1, z: -3 }; if (a.snowball) return a.snowball.on ? a.snowball : a; if (a.prop) return a.prop.body && a.prop.body.on ? a.prop.body : a.prop;
    if (a.sm && !a.sm.gone) { const o = a.sm.balls[a.ball]; if (o.on) { if (a.sm.boss) return { x: o.x + a.off.x, y: o.y + a.off.y, z: o.z + a.off.z, r: 0.1 }; return o; } const q = a.sm.balls.find((b) => b.on); if (q) return q; } return a;
  }
  contact() {
    const p = this.player, w = WEAPONS[p.weapon], t = this.aimPoint(); const h = this.home, F = this.f; let dx = t.x - (h.x + p.sx) * 0.5, dz = t.z - (h.z + p.sz) * 0.5; const fw = dx * F.x + dz * F.z; if (fw < 0.6) { dx += F.x * (0.6 - fw); dz += F.z * (0.6 - fw); } const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; p.dir = { x: dx, y: 0.1, z: dz };
    if (w.reach > 50) return { x: h.x + F.x * 0.6, y: h.y, z: h.z + F.z * 0.6 }; if (w.mode === 'ram') return { x: h.x + dx * 1.5, y: 1.5, z: h.z + dz * 1.5 };
    const r = w.reach + (t.r || 0.3) * 0.8 + (p.aim?.sm?.boss ? 0.5 : 0); const W = this.halfW + 0.6, f = p.aim?.f ?? 1; return { x: h.x + (clamp(t.x - dx * r, Math.min(-W, h.x), Math.max(W, h.x)) - h.x) * f, y: h.y + (clamp(t.y + 0.35, 1.05, 3.1) - h.y) * f, z: h.z + (Math.max(-8.5, t.z - dz * r) - h.z) * f };
  }
  strikeDir() { const p = this.player, d = p.drag; const c = p.dir, rx = -c.z, rz = c.x; let x = c.x + rx * d.x * 1.3, z = c.z + rz * d.x * 1.3; const l = Math.hypot(x, z) || 1; return { x: x / l, y: 0.1 + Math.max(0, d.y) * 0.75 - Math.max(0, -d.y) * 0.1, z: z / l }; }

  doStrike() { const p = this.player, h = this.hits, t = { ...this.aimPoint() }, m = WEAPONS[p.weapon].mode, a = p.aim || {}; const ball = a.snowball && a.snowball.on; this.strike(); if (p.perfect && (this.hits > h || ball || m === 'ram' || m === 'well')) { this.perfects++; this.addSpecial(9); this.emit({ t: 'perfect', x: t.x, y: t.y + 0.5, z: t.z }); } }
  strike() {
    const p = this.player, w = WEAPONS[p.weapon], a = p.aim || {}, d = this.strikeDir(); const t = this.aimPoint(); const crit = p.perfect || this.rollCrit(); const cm = 1 + p.charge * (CHARGE.mult - 1);
    const dmg = w.dmg * this.lvl(p.weapon) * cm * (p.perfect ? CHARGE.perfectMult : 1) * (crit ? 1.6 : 1) * (0.95 + this.rng() * 0.1);
    const pw = clamp(w.weight * 0.6 + p.charge * 0.35 + (crit ? 0.2 : 0), 0.2, 1); const c = this.ctx({ dmg, dx: d.x, dy: d.y, dz: d.z, speed: w.launch * (1 + p.charge * 0.55), mode: w.mode === 'launch' ? 'launch' : 'shatter', crit, perfect: p.perfect, weapon: p.weapon, pow: Math.pow(dmg / 12, 0.55), hitPoint: { x: t.x, y: t.y, z: t.z } });
    p.state = 'recover'; p.t = 0;
    if (a.snowball && a.snowball.on) return this.deflect(a.snowball, c);
    if (a.prop && !a.sm) { if (this.hitProp(a.prop, c, d)) { this.fxStrike(t, c, pw, 0); if (w.mode !== 'slam' && w.mode !== 'ram' && w.mode !== 'well') return; } }
    // 목표가 이미 사라졌으면 가까운 눈사람으로 보정
    let s = a.sm, k = a.ball; if (s && (s.gone || !s.balls[k].on)) { if (s.gone) s = null; else k = s.balls.findIndex((b) => b.on); }
    if (!s && w.reach < 50 && w.mode !== 'ram') { let bd = 1.5; for (const q of this.world.snowmen) if (!q.gone) q.balls.forEach((o, i) => { if (!o.on) return; const dd = Math.hypot(o.x - t.x, (o.y - t.y) * 0.6, o.z - t.z) - o.r; if (dd < bd) { bd = dd; s = q; k = i; } }); }
    this[{ launch: 'kick', sweep: 'swing', slam: 'slam', ram: 'ram', well: 'gravityWell' }[w.mode]](s, k, c, d, t, pw, w);
  }
  fxStrike(o, c, p, mat) { this.hits++; this.emit({ t: 'strike', weapon: c.weapon, x: o.x - c.dx * (o.r || 0) * 0.7, y: o.y, z: o.z - c.dz * (o.r || 0) * 0.7, dx: c.dx, dy: c.dy, dz: c.dz, p, mat, crit: c.crit, perfect: c.perfect }); if (this.comboT > 0) this.comboT = Math.max(this.comboT, 1.6); this.addSpecial(1.5); this.stop(0.028 + p * 0.062 + (c.perfect ? 0.03 : 0)); if (c.perfect) this.slowmo(0.3, 0.22); }
  whiff(t) { this.emit({ t: 'whiff', x: t.x, y: t.y, z: t.z }); }
  shove(s, k, c, amount) { if (s.boss) return this.world.push(s, k, c.dx * s.mass * 1.2, 0, c.dz * s.mass * 1.2); const tot = s.balls.reduce((a, b) => a + b.max, 0); const j = amount * clamp(0.25 + (c.dmg / tot) * 1.6, 0.25, 1.7) * s.mass; this.world.push(s, k, c.dx * j, c.dy * j * 0.5, c.dz * j); }

  kick(s, k, c, d, t, pw, w) {
    if (!s) return this.whiff(t); const o = s.balls[k]; this.fxStrike(o, c, pw, s.mat); this.shove(s, k, c, w.push * (1 + this.player.charge * 0.9)); this.damage(s, k, c);
    if (this.player.charge > 0.85 && !s.boss && !s.gone) for (let i = 0; i < s.balls.length; i++) if (s.balls[i].on && i !== k) this.damage(s, i, { ...c, dmg: c.dmg * 0.45 }, true); // 날아차기: 몸통까지
  }
  swing(s, k, c, d, t, pw, w) {
    const h = s ? s.balls[k] : t; const side = this.player.swingSide = -(this.player.swingSide || -1); const sx = -d.z * side, sz = d.x * side; let n = 0; const list = [];
    for (const q of this.world.snowmen) { if (q.gone) continue; const rx = q.x - h.x, rz = q.z - h.z; const along = rx * d.x + rz * d.z, lat = Math.abs(rx * d.z - rz * d.x); if (q !== s && (lat > w.arc * (1 + this.player.charge * 0.35) || along < -1.3 || along > 1.15)) continue; let bi = -1, bd = 0.62; q.balls.forEach((o, i) => { const dd = Math.abs(o.y - h.y); if (o.on && (dd < bd || (q === s && i === k))) { bd = q === s && i === k ? -1 : dd; bi = i; } }); if (bi >= 0) list.push([q, bi]); }
    if (!list.length) return this.whiff(t);
    for (const [q, bi] of list) { const main = q === s; const o = q.balls[bi]; const head = bi === q.balls.length - 1 && !q.boss; const mix = main ? 0.25 : 0.5; let dx = d.x + sx * mix, dz = d.z + sz * mix; const l = Math.hypot(dx, dz); dx /= l; dz /= l;
      const cc = { ...c, dx, dz, dy: head ? 0.42 : c.dy + 0.08, dmg: c.dmg * (main ? 1 : 0.8), mode: head ? 'launch' : 'shatter', speed: head ? c.speed * 1.15 : c.speed * 0.8 }; if (!main) { cc.hitPoint = null; }
      if (!n++) this.fxStrike(o, cc, clamp(pw + list.length * 0.06, 0, 1), q.mat); else this.emit({ t: 'clash', x: o.x, y: o.y, z: o.z, p: 0.7, mat: q.mat }); if (head && main) this.emit({ t: 'homerun', x: o.x, y: o.y, z: o.z }); this.shove(q, bi, cc, w.push); this.damage(q, bi, cc, !main); }
    for (const b of this.world.active) { if (!b.on || b.type > 2) continue; const rx = b.x - h.x, rz = b.z - h.z; if (rx * rx + rz * rz < 3.2 && Math.abs(b.y - h.y) < 0.9) { b.sleep = false; b.vx += (d.x + sx * 0.6) * 11; b.vz += (d.z + sz * 0.6) * 11; b.vy += 3 + this.rng() * 3; b.chain = c.chain; b.hits = 0; } }
  }
  slam(s, k, c, d, t, pw, w) {
    const x = s ? s.x : t.x, z = s ? s.z : t.z, R = w.radius * (1 + this.player.charge * 0.4); this.fxStrike(s ? { ...s.balls[k], r: 0 } : { x, y: 0.1, z, r: 0 }, c, clamp(pw + 0.15, 0, 1), s ? s.mat : 0); if (!s && !this.world.snowmen.some((q) => !q.gone && Math.hypot(q.x - x, q.z - z) <= R + q.reach)) this.hits--; this.emit({ t: 'quake', x, z, r: R, p: pw });
    if (s) { c.dy = -0.15; const idx = s.balls.map((o, i) => i).filter((i) => s.balls[i].on).reverse(); if (s.boss) this.damage(s, k, c); else for (const i of idx) this.damage(s, i, { ...c, burst: 2.5, dmg: c.dmg * (i === k ? 1 : 0.85) }, i !== k); }
    for (const q of this.world.snowmen) { if (q === s || q.gone) continue; const dx = q.x - x, dz = q.z - z, dd = Math.hypot(dx, dz); if (dd > R + q.reach) continue; const f = clamp(1.1 - dd / (R + q.reach), 0.25, 1), l = dd || 1; this.after(dd * 0.035, () => { if (q.gone) return; if (!q.boss) { this.world.push(q, 1, dx / l * 6 * f * q.mass, 14 * f * q.mass, dz / l * 6 * f * q.mass); } this.damage(q, 0, this.ctx({ ...c, dmg: c.dmg * 0.5 * f, dx: dx / l, dz: dz / l, dy: 0.5, speed: 7, gen: 1, weak: false, crit: false, hitPoint: null }), true); }); }
    for (const b of this.world.active) { if (!b.on || b.type > 3) continue; const dx = b.x - x, dz = b.z - z, dd = Math.hypot(dx, dz); if (dd > R * 1.3) continue; const f = 1 - dd / (R * 1.3); b.sleep = false; b.still = 0; b.vy += (4 + this.rng() * 5) * f; b.vx += dx / (dd || 1) * 5 * f; b.vz += dz / (dd || 1) * 5 * f; b.chain = c.chain; b.hits = 0; }
    for (const p of this.props) if (p.kind === 'tnt' && p.body && Math.hypot(p.body.x - x, p.body.z - z) < R) this.igniteTnt(p.body, 0.15, c.chain);
  }
  ram(s, k, c, d, t, pw, w) {
    const p = this.player; p.ram = { t: 0, x: p.x, z: p.z, dx: d.x, dz: d.z, hit: new Set(), c, len: 16.5, w: w.width * (1 + p.charge * 0.5) }; p.state = 'ram'; p.t = 0; this.emit({ t: 'ram' });
  }
  stepRam(dt) {
    const p = this.player, r = p.ram; const v = 27; r.t += dt; const L = r.t * v; const px = clamp(r.x + r.dx * L, Math.min(-this.halfW - 0.8, this.home.x), Math.max(this.halfW + 0.8, this.home.x)), pz = r.z + r.dz * L; p.x = px; p.z = pz; p.y += (1.35 - p.y) * Math.min(1, dt * 12);
    for (const s of this.world.snowmen) { if (s.gone || r.hit.has(s)) continue; const rx = s.x - px, rz = s.z - pz; const al = rx * r.dx + rz * r.dz, la = rx * r.dz - rz * r.dx; if (al > 2.1 || al < -1.4 || Math.abs(la) > r.w + s.reach) continue; r.hit.add(s); const sd = la > 0 ? 1 : -1; const c = { ...r.c, dx: r.dx * 0.75 + r.dz * sd * 0.6, dz: r.dz * 0.75 - r.dx * sd * 0.6, dy: 0.4, burst: 2, dmg: r.c.dmg * (s.boss ? 1.25 : 1), hitPoint: s.boss ? { x: s.x, y: 1.4, z: s.z + 1.2 } : null };
      this.fxStrike(s.balls.find((o) => o.on) || s, c, 0.85, s.mat); if (s.boss) { this.damage(s, 0, c); r.t = 99; break; } this.world.push(s, 1, c.dx * s.mass * 9, 6 * s.mass, c.dz * s.mass * 9); for (let i = s.balls.length - 1; i >= 0; i--) this.damage(s, i, { ...c, dmg: c.dmg * (i ? 0.8 : 1) }, i !== 0); }
    if (!r.wake) r.wake = new Set(); // 썰매가 일으킨 눈보라가 양옆을 덮친다
    for (const s of this.world.snowmen) { if (s.gone || s.boss || r.hit.has(s) || r.wake.has(s)) continue; const rx = s.x - px, rz = s.z - pz, al = rx * r.dx + rz * r.dz, la = rx * r.dz - rz * r.dx; if (Math.abs(al) > 1 || Math.abs(la) > r.w + 1.9) continue; r.wake.add(s); const sd = la > 0 ? 1 : -1, c = this.ctx({ ...r.c, dx: r.dx * 0.3 + r.dz * sd * 0.95, dz: r.dz * 0.3 - r.dx * sd * 0.95, dy: 0.35, dmg: r.c.dmg * 0.5, speed: 10, hitPoint: null, gen: 0 }); this.world.push(s, 1, c.dx * s.mass * 7, 5 * s.mass, c.dz * s.mass * 7); this.damage(s, Math.min(1, s.balls.length - 1), c, true); this.emit({ t: 'puff', x: s.x, y: 0.6, z: s.z, r: 1, mat: 0 }); }
    for (const b of this.world.active) { if (!b.on || b.type > 3) continue; const rx = b.x - px, rz = b.z - pz; if (rx * rx + rz * rz < 2.6) { b.sleep = false; b.vx += r.dx * 9 + (this.rng() - 0.5) * 6; b.vz += r.dz * 9; b.vy += 2 + this.rng() * 5; b.hits = 0; } if (b.type === T.TNT) this.igniteTnt(b, 0.05, r.c.chain); }
    for (const q of this.props) if (q.cd <= 0 && q.kind === 'tnt' && q.body && Math.hypot(q.body.x - px, q.body.z - pz) < 1.6) this.igniteTnt(q.body, 0.04, r.c.chain);
    if (L > r.len || r.t > 50) { p.state = 'recover'; p.t = 0; p.ram = null; const h = this.home; if (L > 7) { p.x = h.x - this.f.x * 2.2; p.y = h.y + 0.5; p.z = h.z - this.f.z * 2.2; this.emit({ t: 'lap' }); } }
  }
  gravityWell(s, k, c, d, t, pw, w, R = w.radius, T2 = 0.8) { const x = clamp(t.x, -this.halfW, this.halfW), z = clamp(t.z, -8, 1); this.well = { x, y: 1.7, z, t: 0, T: T2, R, c }; this.emit({ t: 'well', x, y: 1.7, z, r: R, T: T2 }); }
  stepWell(dt) {
    const w = this.well; w.t += dt; const k = w.t / w.T;
    for (const s of this.world.snowmen) { if (s.gone || s.boss || s.grow < 0.6) continue; const dx = w.x - s.x, dz = w.z - s.z, d = Math.hypot(dx, dz); if (d > w.R) continue; s.vx += dx / (d + 0.4) * 46 * dt * (0.4 + k); s.vz += dz / (d + 0.4) * 46 * dt * (0.4 + k); s.tvx += dx * 2 * dt; s.lastCtx = w.c; }
    for (const b of this.world.active) { if (!b.on || b.type > 3) continue; const dx = w.x - b.x, dy = w.y - b.y, dz = w.z - b.z, d = Math.hypot(dx, dy, dz); if (d > w.R * 1.4) continue; const f = 60 * dt * (0.4 + k) / (d + 0.5); b.sleep = false; b.still = 0; b.vx += dx * f - dz * f * 0.7; b.vy += dy * f + 19 * dt; b.vz += dz * f + dx * f * 0.7; b.vx *= 0.97; b.vy *= 0.97; b.vz *= 0.97; }
    if (w.t >= w.T) { this.well = null; const c = { ...w.c }; this.stop(0.1); this.slowmo(0.3, 0.35); this.hits++; this.explode(w.x, 1.1, w.z, w.R * 0.85, c.dmg, { chain: c.chain, gen: 0, weapon: c.weapon, crit: c.crit }, 'nova'); if (this.boss && Math.hypot(this.boss.x - w.x, this.boss.z - w.z) < w.R) this.damage(this.boss, 1, { ...c, dmg: c.dmg * 0.6, hitPoint: { x: w.x, y: w.y, z: w.z } }); }
  }
  fire() {
    const p = this.player, w = WEAPONS.cannon; let a = this.aimPoint(); const A = p.aim;
    if (A && !A.snowball && !A.prop && (!A.sm || A.sm.gone || A.sm.dead)) { let bd = 2.6, bs = null; for (const s of this.world.snowmen) { if (s.gone || s.dead || s.grow < 0.6) continue; const d = Math.hypot(s.x - a.x, (s.z - a.z) * 0.6); if (d < bd) { bd = d; bs = s; } } if (bs) { const k = bs.balls.findIndex((o, i) => o.on && i >= Math.min(1, bs.balls.length - 1)); p.aim = { sm: bs, ball: k < 0 ? bs.balls.findIndex((o) => o.on) : k, off: { x: 0, y: 0, z: bs.balls[0].r }, x: bs.x, y: 1, z: bs.z }; a = this.aimPoint(); } } const F = this.f, ox = p.x + this.r.x * 0.32 + F.x * 0.9, oy = p.y - 0.42, oz = p.z + this.r.z * 0.32 + F.z * 0.9; let dx = a.x - ox, dy = a.y - oy, dz = a.z - oz; const l = Math.hypot(dx, dy, dz) || 1; const v = 36; p.shots++; const big = p.shots % 5 === 0; dy += (0.5 * 19 * 0.35 * (l / v) ** 2) * this.def.gravity; const l2 = Math.hypot(dx, dy, dz); const crit = this.rollCrit(); const sp = 0.012;
    const b = this.world.spawn(T.SHOT, ox, oy, oz, big ? 0.3 : 0.19, { vx: dx / l2 * v + (this.rng() - 0.5) * v * sp, vy: dy / l2 * v, vz: dz / l2 * v + (this.rng() - 0.5) * v * sp, g: 0.35, m: 1, life: 1.6, chain: CHAIN++, weapon: 'cannon', big, crit, dmgv: w.dmg * this.lvl('cannon') * (big ? 1.7 : 1) * (crit ? 1.6 : 1) }); if (b) { b.v = (this.rng() * 5) | 0; b.only = p.aim?.sm || null; } if (A?.prop && A.prop.kind !== 'tnt' && A.prop.cd <= 0) { const c = this.ctx({ dmg: w.dmg * this.lvl('cannon'), weapon: 'cannon' }), hl = Math.hypot(dx, dz) || 1, d = { x: dx / hl, y: 0.1, z: dz / hl }; this.after(l / v, () => { if (this.state === 'play' && A.prop.cd <= 0) { this.fxStrike({ x: A.prop.x, y: A.prop.y, z: A.prop.z, r: 0.5 }, c, 0.5, 0); this.hitProp(A.prop, c, d); } }); } this.emit({ t: 'shot', big });
  }

  deflect(b, c) {
    this.fxStrike({ x: b.x, y: b.y, z: b.z, r: b.r }, { ...c, crit: true }, 0.9, 0); this.emit({ t: 'deflect', x: b.x, y: b.y, z: b.z }); this.addSpecial(12); this.comboT = Math.max(this.comboT, 2.5); b.on = false;
    this.bounce(b, c);
  }
  /** 눈덩이를 던진 눈사람(없으면 보스 → 가까운 눈사람)에게 돌려보낸다 */
  bounce(b, c) {
    let s = b.from && !b.from.gone && !b.from.dead ? b.from : this.boss; if (!s) { let bd = 1e9; for (const q of this.world.snowmen) { const d = Math.hypot(q.x - b.x, q.z - b.z); if (!q.gone && !q.dead && d < bd) { bd = d; s = q; } } }
    const o = s && (s.balls[1]?.on ? s.balls[1] : s.balls.find((q) => q.on)), tx = s ? s.x : 0, ty = o ? o.y : 1.5, tz = s ? s.z : -8; const dx = tx - b.x, dy = ty - b.y, dz = tz - b.z, l = Math.hypot(dx, dy, dz) || 1; const n = this.world.spawn(T.BOULDER, b.x + dx / l * 1.4, b.y + dy / l * 1.4, b.z + dz / l * 1.4, Math.max(0.42, b.r * 1.15), { vx: dx / l * 30, vy: dy / l * 30 + 1.5, vz: dz / l * 30, g: 0.25, life: 1.4, chain: c.chain, v: 1, dmgv: s?.boss ? s.maxHp * 0.075 + c.dmg * 0.5 : 46 * this.def.hp * this.waveHp }); if (n) n.once = true;
  }

  hitProp(q, c, d) {
    if (q.cd > 0) return false; const w = this.world, rng = this.rng, hs = this.def.hp * this.waveHp;
    if (q.kind === 'tree') { q.cd = 9; q.shake = 1; this.emit({ t: 'tree', x: q.x, y: 3, z: q.z }); const inx = -Math.sign(q.x); for (let i = 0; i < 6; i++) { const b = w.spawn(T.ORNAMENT, q.x + inx * (0.3 + rng() * 0.6), 2.6 + rng() * 2, q.z + (rng() - 0.5) * 1.4, 0.2, { vx: inx * (2.5 + rng() * 4.5), vy: 1 + rng() * 2, vz: (rng() - 0.5) * 5, chain: c.chain, weapon: c.weapon, dmgv: 13 * hs, life: 3, m: 0.6 }); if (b) b.v = (rng() * 5) | 0; } for (let i = 0; i < 14; i++) w.lump(q.x + inx * rng() * 1.2, 2.5 + rng() * 2.4, q.z + (rng() - 0.5) * 2, 0.12 + rng() * 0.16, 0, inx * (1 + rng() * 4), rng() * 2, (rng() - 0.5) * 4, c.chain, 0); this.after(0.42, () => this.explode(q.x + inx * 1.7, 0.6, q.z, 2.3, 20 * hs, { chain: c.chain, gen: 1, weapon: c.weapon }, 'snow')); return true; }
    if (q.kind === 'wrecker') { this.sweepBall(q.pend, c, d); return true; }
    if (q.kind === 'pillar') { q.cd = 13; q.fall = 0.001; q.fx = d.x; q.fz = d.z; q.c = { chain: c.chain, gen: 1, weapon: c.weapon }; this.emit({ t: 'crack', x: q.x, y: 1.5, z: q.z, r: 0.8, mat: 1, p: 1 }); return true; }
    if (q.kind === 'tnt') { const b = q.body; if (!b || !b.on) return false; b.sleep = false; const v = this.player.weapon === 'hammer' ? 0 : 9 + this.player.charge * 8; b.vx = d.x * v; b.vz = d.z * v; b.vy = v ? 3.5 : 0; b.chain = c.chain; b.wx = d.z * 9; b.wz = -d.x * 9; this.igniteTnt(b, v ? 0.42 : 0.03, c.chain); this.emit({ t: 'fuse', x: b.x, y: b.y, z: b.z }); return true; }
    if (q.kind === 'bell') { q.cd = 14; q.swing = 1; this.emit({ t: 'bell', x: q.x, y: q.y, z: q.z }); for (let i = 0; i < 6; i++) this.after(0.35 + i * 0.2, () => { const b = w.spawn(T.BOULDER, (rng() - 0.5) * 1.7 * this.halfW, 5.5, -13.5, 0.75 + rng() * 0.35, { vx: (rng() - 0.5) * 2, vz: 10 + rng() * 4, vy: 0, rest: 0.25, chain: c.chain, weapon: c.weapon, dmgv: 42 * hs, life: 3.4 }); if (b) b.roll = true; }); return true; }
    return false;
  }

  // ───────── 빨간 공 ─────────
  leaveBall(p) { if (p.first && p.st === 'sweep') { p.first = false; this.planBall(this.wave + 1); } else if (p.first) this.ballAt.add(this.wave + 1); /* 처음인데 못 쳤으면 다음 무리에 다시 */ p.st = 'out'; p.t = 0; this.props.find((q) => q.pend === p).cd = Infinity; }
  /** 첫 공은 맨 뒤까지 훑어 한 무리를 다 무너뜨리고, 이후의 공은 가까운 눈사람 2~4개를 골라 통통 튀며 부순다. */
  sweepBall(p, c, d) {
    this.props.find((q) => q.pend === p).cd = Infinity; p.st = p.first ? 'sweep' : 'smash'; p.t = 0; p.side = d.x < -0.05 ? -1 : 1; p.hit = new Set(); p.fx = 0; p.c = { chain: c.chain, weapon: c.weapon };
    if (!p.first) { const A = this.world.snowmen.filter((s) => !s.gone && !s.dead).map((s) => [Math.hypot(s.x - p.x, s.z - p.z) + this.rng() * 3.5, s]).sort((m, n) => m[0] - n[0]).map((m) => m[1]); p.path = A.slice(0, 2 + ((this.rng() * 3) | 0)); p.from = { x: p.x, y: p.y, z: p.z }; }
    this.emit({ t: 'wrecker', x: p.x, y: p.y, z: p.z }); this.stop(0.1);
  }
  updateBall(dt) {
    const p = this.world.pend; if (!p || !p.on) return; const q = this.props.find((o) => o.pend === p); p.t += dt; const px = p.x, pz = p.z;
    if (p.st === 'in') { const k = clamp(p.t / 0.75, 0, 1), e = 1 - Math.pow(1 - k, 3); p.y = 12 + (p.hy - 12) * e + (k > 0.7 ? Math.sin((k - 0.7) * 20) * 0.12 * (1 - k) * 3 : 0); if (k >= 1) { p.st = 'idle'; p.t = 0; q.cd = 0; this.emit({ t: 'ballIn', x: p.x, y: p.y, z: p.z }); } }
    else if (p.st === 'idle') { p.x = p.x0 + Math.sin(p.t * 1.7) * 0.2; p.y = p.hy + Math.sin(p.t * 2.6) * 0.05; if ((!p.first && p.t > BALL_STAY) || (this.alive === 0 && this.waveT > 0)) this.leaveBall(p); }
    else if (p.st === 'sweep') {
      const k = clamp(p.t / BALL_SWEEP, 0, 1); p.z = p.z0 + (-9 - p.z0) * k; p.x = p.x0 * Math.cos(k * 3.1416) + p.side * Math.sin(k * 6.283) * this.halfW * 0.4 * (1 - Math.min(0.7, Math.abs(p.x0) / this.halfW)); p.y = p.hy + (1.15 - p.hy) * Math.min(1, k * 7);
      for (const s of this.world.snowmen) { if (s.gone || p.hit.has(s) || s.z < p.z - 0.9) continue; p.hit.add(s); this.ballHit(p, s); }
      for (const b of this.world.active) { if (!b.on || b.type > 3) continue; const rx = b.x - p.x, rz = b.z - p.z; if (Math.abs(rz) > 1.1 || b.fling === p.c.chain) continue; b.fling = p.c.chain; const f = 1 / (1 + Math.abs(rx) * 0.35); b.sleep = false; b.still = 0; b.hits = 0; b.vz -= 9 * f; b.vy += (3 + this.rng() * 5) * f; b.vx += Math.sign(rx) * 5 * f; if (b.type === T.TNT) this.igniteTnt(b, 0.05, p.c.chain); }
      if ((p.fx -= dt) <= 0) { p.fx = 0.055; this.emit({ t: 'sweep', x: p.x, y: p.y, z: p.z, w: this.halfW, k }); }
      if (k >= 1) { this.emit({ t: 'sweepEnd', x: p.x, y: 1, z: p.z, n: p.hit.size }); this.leaveBall(p); }
    } else if (p.st === 'smash') {
      const s = p.path[0]; if (!s) { this.leaveBall(p); } else { const f = p.from, k = clamp(p.t / (0.16 + Math.hypot(s.x - f.x, s.z - f.z) * 0.022), 0, 1); p.x = f.x + (s.x - f.x) * k; p.z = f.z + (s.z - f.z) * k; p.y = f.y + (1.2 - f.y) * k + Math.sin(k * 3.1416) * 1.1; if (k >= 1) { p.path.shift(); p.from = { x: p.x, y: p.y, z: p.z }; p.t = 0; if (!s.gone) { this.ballHit(p, s); this.emit({ t: 'smash', x: p.x, y: 0, z: p.z }); this.stop(0.035); } } }
    } else if (p.st === 'out') { p.y += (2 + p.t * 26) * dt; if (p.y > 12) { p.on = false; p.st = 'off'; } }
    p.spin += (pz - p.z) / p.r + dt * 0.12; p.tilt += (px - p.x) / p.r; p.rx += (p.x - p.rx) * Math.min(1, dt * 5); p.rz += (p.z - p.rz) * Math.min(1, dt * 5);
  }
  ballHit(p, s) {
    const rx = s.x - p.x, sx = Math.sign(rx) || p.side, near = Math.abs(rx) < 1.6; const c = this.ctx({ ...p.c, dmg: s.boss ? s.maxHp * 0.12 : 1e5, dx: sx * (near ? 0.35 : 0.5), dy: 0.42, dz: -0.82, speed: near ? 13 : 9, burst: 1.5, pow: 1.2 }); if (p.st === 'smash') Object.assign(c, { dy: 0.9, dx: c.dx * 0.4, dz: -0.35, speed: 4.5, burst: -1.5, pow: 0.15 }); // 이후의 공: 위로 솟게 부숴 옆 눈사람을 덜 쓸어 간다
    this.after(Math.abs(rx) * 0.022, () => { if (s.gone) return; if (s.boss) return this.damage(s, 1, c); s.grow = Math.max(s.grow, 0.6); this.emit({ t: 'strike', weapon: 'wrecker', x: s.x, y: 1, z: s.z, dx: c.dx, dy: 0.3, dz: c.dz, p: near ? 0.8 : 0.45, mat: s.mat, crit: false }); for (let i = s.balls.length - 1; i >= 0; i--) if (s.balls[i].on) this.damage(s, i, c, true); });
  }

  cluster(R = 3) { let best = null, bn = 0; for (const s of this.world.snowmen) { if (s.gone || s.dead) continue; let n = s.boss ? 4 : 0; for (const q of this.world.snowmen) if (!q.gone && !q.dead && Math.hypot(q.x - s.x, q.z - s.z) < R) n++; if (n > bn) { bn = n; best = s; } } return best; }

  useSpecial() {
    const p = this.player; if (this.special < 100 || this.state !== 'play' || p.state === 'ram' || p.state === 'dash') return false; const f = this.cluster(); if (!f) return false; this.special = 0; const w = p.weapon, L = this.lvl(w), rng = this.rng; const chain = CHAIN++; this.emit({ t: 'special', weapon: w }); this.slowmo(0.25, 0.22); this.hits++;
    const c = (dmg) => this.ctx({ dmg, chain, weapon: w, pow: Math.pow(dmg / 14, 0.5) }); const fx = f.x, fz = f.z + (f.boss ? 2 : 0); p.queue = null; p.holding = false; p.guard = false; p.guardEnd = null;
    if (w === 'kick') { p.state = 'special'; p.t = 0; p.sp = { x: fx, z: fz, T: 0.62 }; for (let i = 0; i < 3; i++) this.after(0.1 + i * 0.17, () => { this.emit({ t: 'whirl', x: fx, z: fz, r: 3 + i * 0.6 }); this.explode(fx, 0.9, fz, 3 + i * 0.7, 30 * L, { chain, gen: 0, weapon: w }, 'whirl'); }); }
    else if (w === 'bat') { const h = this.home, l = Math.hypot(fx - h.x, fz - h.z); this.after(0.12, () => { this.emit({ t: 'strike', weapon: 'bat', x: h.x + this.f.x * 2.4, y: 1.3, z: h.z + this.f.z * 2.4, dx: this.f.x, dy: 0, dz: this.f.z, p: 1, mat: 0, crit: true, perfect: true }); for (const a of [-0.34, -0.17, 0, 0.17, 0.34]) { const dx = (fx - h.x) / l, dz = (fz - h.z) / l, x = dx * Math.cos(a) - dz * Math.sin(a), z = dx * Math.sin(a) + dz * Math.cos(a); w && this.world.spawn(T.BOULDER, h.x + x * 2.4, 1.1, h.z + z * 2.4, a ? 0.72 : 1.05, { vx: x * 27, vz: z * 27, vy: 1, rest: 0.3, chain, weapon: w, v: 2, dmgv: 85 * L, life: 1.1 }); } }); p.state = 'recover'; p.t = -0.15; p.swingFx = true; }
    else if (w === 'hammer') { const pts = [[0, 0], [-2.4, -1], [2.4, -1], [-1.6, 1.6], [1.6, 1.6], [0, -2.6]]; pts.forEach(([a, b], i) => this.after(0.18 + i * 0.13, () => { const x = clamp(fx + a, -this.halfW, this.halfW), z = fz + b; this.emit({ t: 'quake', x, z, r: 2.9, p: 1, sky: true }); this.stop(0.03); this.explode(x, 0.4, z, 2.8, 62 * L, { chain, gen: 0, weapon: w }, 'quake'); })); p.state = 'recover'; p.t = -0.5; }
    else if (w === 'cannon') { for (let i = 0; i < 20; i++) this.after(0.1 + i * 0.075, () => { const a = this.world.snowmen.filter((s) => !s.gone && !s.dead); const s = a.length ? a[(rng() * a.length) | 0] : { x: fx, z: fz }; const b = this.world.spawn(T.ORNAMENT, s.x + (rng() - 0.5) * 1.4, 9, s.z + (rng() - 0.5) * 1.4, 0.26, { vy: -16, chain, weapon: w, dmgv: 30 * L, life: 3 }); if (b) b.v = (rng() * 5) | 0; }); p.state = 'recover'; p.t = -0.2; }
    else if (w === 'sled') { for (let i = 0; i < 5; i++) this.after(0.1 + i * 0.16, () => { const dir = i % 2 ? 1 : -1, z = -0.4 - i * 1.7; this.world.spawn(T.BOULDER, -dir * 13, 0.95, z, 1, { vx: dir * 26, g: 0, rest: 0, chain, weapon: w, v: 3, dmgv: 130 * L, life: 1.05 }); this.emit({ t: 'sleigh', dir, z }); }); p.state = 'recover'; p.t = -0.4; }
    else { this.gravityWell(null, 0, { ...c(210 * L), crit: true }, null, { x: fx, z: fz }, 1, WEAPONS.globe, 9, 1.35); p.state = 'recover'; p.t = -0.3; }
    return true;
  }

  // ───────── 갱신 ─────────
  update(rdt) {
    rdt = Math.min(rdt, 0.05); if (this.teach) rdt *= 0.05; let dt = rdt; if (this.hitstop > 0) { this.hitstop -= rdt; dt = rdt * 0.04; } else if (this.slow > 0) { this.slow -= rdt; dt = rdt * (this.slow > 0.12 ? this.slowScale : this.slowScale + (1 - this.slowScale) * (1 - Math.max(0, this.slow) / 0.12)); }
    this.scale = dt / rdt; this.time += dt; this.home.x += (this.view * this.side - this.home.x) * (1 - Math.exp(-9 * rdt)); this.updatePlayer(rdt, dt);
    const n = Math.max(1, Math.ceil(dt / this.maxStep)), h = dt / n; for (let i = 0; i < n; i++) this.world.step(h); this.world.endFrame(dt);
    for (let i = this.timers.length - 1; i >= 0; i--) { const t = this.timers[i]; if ((t.t -= dt) <= 0) { this.timers.splice(i, 1); t.fn(); } }
    if (this.well) this.stepWell(dt); this.updateSnowmen(dt); this.updateProps(dt); this.updateBall(dt); if (this.boss) this.updateBoss(dt); this.updateLob(dt); this.updateBalls();
    for (const b of this.world.active) if (b.type === T.BOULDER && b.on && ((b.once && b.hits) || (b.roll && b.z > 2.2) || b.age > b.life - 0.03)) { b.on = false; this.world.shatter({ x: b.x, y: b.y, z: b.z, r: b.r, mat: 0, vx: b.vx * 0.2, vy: 2, vz: b.vz * 0.2, burst: 4, chain: b.chain, gen: 1 }); this.emit({ t: 'break', x: b.x, y: b.y, z: b.z, r: b.r, mat: 0, dx: 0, dy: 0, dz: 0, p: 0.5, gen: 1, fall: true }); }
    if (this.combo > 0 && this.state === 'play') { this.comboT -= dt; if (this.comboT <= 0) { this.emit({ t: 'comboEnd', n: this.combo }); this.combo = 0; } }
    for (const [k, c] of this.chains) if ((c.t -= dt) <= 0) { this.chains.delete(k); if (c.n >= 3) this.pay(c.n * 2, c.x, c.y, c.z); }
    if (this.waveT > 0) { this.waveT -= dt; if (this.waveT <= 0) this.nextWave(); }
    if (this.rush && this.state === 'play') { const b = this.left; this.left -= rdt; if (this.left <= 0) { this.left = 0; this.finish(true); } else if (this.left < 6 && Math.ceil(b) !== Math.ceil(this.left)) this.emit({ t: 'tick', n: Math.ceil(this.left) }); }
    if (!this.rush && this.state === 'play') this.left += rdt;
    const S = this.world.snowmen; let w = 0; for (const s of S) if (!s.gone) S[w++] = s; S.length = w;
  }

  updateSnowmen(dt) {
    for (const s of this.world.snowmen) {
      if (s.gone) continue; s.flinch = Math.max(0, s.flinch - dt * 4); for (const o of s.balls) if (o.flash > 0) o.flash = Math.max(0, o.flash - dt * 9);
      if (s.boss) continue; const W = this.halfW + 1.2;
      if (s.doom > 0) { s.doom -= dt; if (s.doom <= 0) { const c = s.lastCtx || {}; s.balls.forEach((o, i) => { if (!o.on) return; o.on = false; this.world.shatter({ x: o.x, y: o.y, z: o.z, r: o.r, mat: s.mat, q: o.q, vx: (c.dx || 0) * 2, vy: 0.5, vz: (c.dz || 0) * 2, burst: 2.6, chain: c.chain, gen: c.gen, pow: 0.7 }); this.emit({ t: 'break', x: o.x, y: o.y, z: o.z, r: o.r, mat: s.mat, dx: 0, dy: 0, dz: 0, p: 0.45, gen: 1, fall: true }); this.dropGear(s, i, { dx: 0, dz: 0, speed: 2 }); }); s.gone = true; continue; } }
      else if (Math.hypot(s.tx, s.tz) > (s.mat === 1 ? 0.8 : 0.66) && !s.dead) { this.topple(s); continue; }
      if (s.slid && (s.lastCtx || s.balls.some((o) => !o.on)) && !s.dead && (Math.abs(s.x) > W || s.z < -9.6 || s.z > 2.4)) { const k = s.balls.findIndex((o) => o.on); if (k < 0) { s.gone = true; continue; } this.damage(s, k, this.ctx({ ...(s.lastCtx || {}), dmg: 1e6 }), true); continue; }
      if (!s.dead) this.keepInView(s, dt);
      if (s.hop && s.grow >= 1 && !s.dead) { s.hop -= dt; if (s.hop <= 0 && s.y <= 0) { s.hop = 0.75 + this.rng() * 0.5; s.vy = 5.2 * Math.sqrt(this.world.gravity); const dir = Math.abs(s.x) > this.halfW - 1 ? -Math.sign(s.x) : this.rng() < 0.5 ? -1 : 1; s.vx = dir * 5.5; s.vz = (this.rng() - 0.5) * 3 + (s.z < -6 ? 2 : s.z > -0.5 ? -2 : 0); s.tvx = dir * 2; this.emit({ t: 'hop', x: s.x, z: s.z }); } }
      if (s.type === 'gift' && !s.dead && this.time - s.born > 15) { s.dead = s.gone = true; this.emit({ t: 'escape', x: s.x, y: 1, z: s.z }); if (!this.boss && this.alive === 0 && this.waveT < 0) this.waveT = 0.8; }
    }
  }

  /** 살아 있는 눈사람이 화면 밖에 멈추거나 다른 눈사람 뒤에 완전히 숨어 못 때리는 일이 없게 한다 */
  keepInView(s, dt) {
    const w = this.halfW - 0.3, ox = s.x > w ? w - s.x : s.x < -w ? -w - s.x : 0, oz = s.z > 0.7 ? 0.7 - s.z : s.z < -8.2 ? -8.2 - s.z : 0; if (ox) s.vx += (ox * 26 - s.vx * 3) * dt; if (oz) s.vz += (oz * 26 - s.vz * 3) * dt;
    if (s.grow < 1 || s.y > 0) return; s.peekT = (s.peekT ?? this.rng() * 0.2) - dt; if (s.peekT <= 0) { s.peekT = 0.2; const q = this.hiddenBy(s); s.hid = q ? (s.hid || 0) + 0.2 : 0; if (s.hid > 0.5 && !(s.side && s.hid % 1.6 > 0.3)) { let d = s.side && s.hid > 1.6 ? -s.side : Math.sign(s.x - q.x) || (s.id % 2 ? 1 : -1); if (Math.abs(q.x + d * (q.reach + 0.5)) > w) d = -d; s.side = d; } else if (!q) s.side = 0; }
    if (s.side) { s.vx = s.side * 2.1; s.tvx += Math.sin(this.time * 13) * dt * 3; }
  }
  /** 플레이어 자리에서 볼 때 s의 머리까지 통째로 가리는 앞쪽 눈사람 */
  hiddenBy(s) {
    const h = this.home, ds = h.z - s.z, as = (s.x - h.x) / ds, head = s.balls.findLast((o) => o.on); if (!head) return null;
    for (const q of this.world.snowmen) { if (q === s || q.gone || q.grow < 1) continue; const dq = h.z - q.z; if (dq < 1 || ds - dq < 0.5) continue; let top = null; for (const o of q.balls) if (o.on && (!top || o.y > top.y)) top = o; if (!top || Math.abs(as - (q.x - h.x) / dq) > (q.boss ? 0.95 : 0.4) * q.reach / dq) continue; if (head.y < h.y + (top.y + top.r * 0.5 - h.y) * ds / dq) return q; }
    return null;
  }

  updateProps(dt) {
    for (const q of this.props) {
      if (q.shake) q.shake = Math.max(0, q.shake - dt * 1.2); if (q.swing) q.swing = Math.max(0, q.swing - dt * 0.35); if (q.cd > 0) { q.cd -= dt; if (q.cd <= 0) { if (q.kind === 'tnt') { this.spawnTnt(q); this.emit({ t: 'puff', x: q.hx, y: 0.3, z: q.hz, r: 0.5, mat: 0 }); } if (q.kind === 'pillar') { q.fall = 0; q.down = false; } } }
      if (q.kind === 'pillar' && q.fall > 0 && !q.down) { q.fall += dt * (1.2 + q.fall * 5.5); if (q.fall >= 1.5) { q.down = true; this.emit({ t: 'quake', x: q.x + q.fx * 1.8, z: q.z + q.fz * 1.8, r: 2, p: 0.6 }); for (let i = 1; i <= 4; i++) { const x = q.x + q.fx * i * 0.95, z = q.z + q.fz * i * 0.95; this.world.shatter({ x, y: 0.5, z, r: 0.42, mat: 1, vx: q.fx * 3, vy: 2, vz: q.fz * 3, burst: 4, chain: q.c.chain, gen: 1, pow: 1.5, frac: 0.7 }); this.emit({ t: 'break', x, y: 0.5, z, r: 0.5, mat: 1, dx: q.fx, dy: 0, dz: q.fz, p: 0.8, gen: 1 }); this.explode(x, 0.6, z, 1.15, 40 * this.def.hp, q.c, 'pillar'); } } }
    }
  }

  updateBoss(dt) {
    const s = this.boss, bw = Math.max(0.8, this.halfW - 1.6); if (Math.abs(s.x) > bw) { s.x = clamp(s.x, -bw, bw); s.vx *= -0.3; } if (s.z < -7.2 || s.z > -2.5) { s.z = clamp(s.z, -7.2, -2.5); s.vz *= -0.3; } if (s.y > 0) return; if (!s.landed) { s.landed = true; this.emit({ t: 'bossLand', x: s.x, z: s.z }); this.explode(s.x, 0, s.z, 1, 0, {}, 'land'); }
    s.weakT -= dt; if (s.weakT <= 0) { if (s.weakPt) { s.weakPt = null; s.weakT = 0.7; } else { const i = (this.rng() * 3) | 0, a = (this.rng() - 0.5) * 1.5, e = (this.rng() - 0.3) * 0.7; s.weakPt = { i, x: Math.sin(a) * Math.cos(e), y: Math.sin(e), z: Math.cos(a) * Math.cos(e) }; s.weakT = 4; } }
    s.throwT -= dt; if (s.throwT < 0.55 && !s.windup) { s.windup = true; this.emit({ t: 'bossWind', x: s.x, y: 3, z: s.z }); }
    if (s.throwT <= 0) { s.windup = false; s.throwT = s.boss.throwEvery * (s.phase === 2 ? 0.75 : 1); const o = s.balls[1], h = this.home, T0 = 1.45, side = this.rng() < 0.5 ? -1 : 1; const x = o.x + this.r.x * side * (o.r + 0.4) - this.f.x * 0.7, y = o.y + 0.6, z = o.z + this.r.z * side * (o.r + 0.4) - this.f.z * 0.7; this.lob(s, x, y, z, 0.5, side * 0.5, T0); this.emit({ t: 'bossThrow', x, y, z }); }
    s.minT -= dt; if (s.minT <= 0) { s.minT = 6; let n = 0; for (const m of this.world.snowmen) if (m.minion && !m.dead) n++; if (n < 2) this.minions(3); }
  }

  // ───────── 눈 던지기 ─────────
  lob(s, x, y, z, r, side, T0) { const h = this.home, g = 19 * 0.4, tx = h.x + this.r.x * side + this.f.x * 1.2, ty = h.y - 0.3, tz = h.z + this.r.z * side + this.f.z * 1.2; const b = this.world.spawn(T.SNOWBALL, x, y, z, r, { vx: (tx - x) / T0, vy: (ty - y) / T0 + 0.5 * g * T0, vz: (tz - z) / T0, g: 0.4 / this.world.gravity, life: 3, mat: s.mat }); if (b) { b.from = s; b.small = !s.boss; } return b; }
  /** 일반 눈사람: 가끔 한 명이 팔을 치켜들고(예고) 던진다. 예고 중에 때리면 던지지 못한다. */
  updateLob(dt) {
    if (this.state !== 'play' || !this.def.lob) return; const L = this.lobber, rng = this.rng;
    if (L) { const o = L.balls[L.balls.length - 2]; if (L.gone || L.dead || !o || !o.on || L.flinch > 0.5 || this.boss) { if (!this.boss) this.emit({ t: 'lobStop', x: L.x, y: L.height + 0.2, z: L.z }); L.wind = 0; this.lobber = null; this.lobT = this.def.lob * (0.8 + rng() * 0.5); return; }
      L.wind -= dt; if (L.wind > 0) return; L.wind = 0; this.lobber = null; this.lobT = this.def.lob * (0.8 + rng() * 0.6); const sd = L.hand, x = o.x + this.r.x * sd * o.r * 1.2 - this.f.x * 0.3, y = o.y + o.r * 1.5, z = o.z + this.r.z * sd * o.r * 1.2 - this.f.z * 0.3; this.lob(L, x, y, z, 0.27, sd * 0.35, FLY); L.tvx -= this.f.x * 0.8; L.tvz -= this.f.z * 0.8; this.emit({ t: 'lob', x, y, z }); return; }
    if (this.boss || (!this.rush && this.stage === 0 && this.wave < 1) || (this.lobT -= dt) > 0) return;
    const A = this.world.snowmen.filter((s) => !s.gone && !s.dead && !s.boss && s.grow >= 1 && s.y <= 0 && s.type !== 'gift' && s.type !== 'bomb' && s.balls.every((b) => b.on) && Math.hypot(s.tx, s.tz) < 0.2); if (!A.length) { this.lobT = 0.6; return; }
    const s = A[(rng() * A.length) | 0]; s.wind = WIND; s.hand = rng() < 0.5 ? -1 : 1; this.lobber = s; this.emit({ t: 'lobWind', x: s.x, y: s.height, z: s.z, s });
  }
  /** 날아오는 눈덩이가 플레이어에게 닿기까지 남은 시간(초). 없으면 null */
  incoming() { let m = null; const h = this.home, F = this.f; for (const b of this.world.active) { if (!b.on || b.type !== T.SNOWBALL) continue; const d = (b.x - h.x) * F.x + (b.z - h.z) * F.z - 1.7, v = -(b.vx * F.x + b.vz * F.z); const t = v > 0.5 ? d / v : 9; if (!m || t < m.t) m = { b, t }; } return m; }
  updateBalls() {
    const h = this.home, F = this.f, p = this.player; for (const b of this.world.active) {
      if (!b.on || b.type !== T.SNOWBALL || (b.x - h.x) * F.x + (b.z - h.z) * F.z > 1.7) continue; b.on = false; if (this.state !== 'play') continue; const at = { x: b.x, y: b.y, z: b.z };
      if (this.guarding) { const perfect = p.guardT <= PERFECT_GUARD; this.blocks++; this.addSpecial(perfect ? 14 : 7); if (this.combo) this.comboT = Math.max(this.comboT, 2.6); this.emit({ t: 'block', ...at, perfect, small: b.small }); if (perfect) { this.stop(0.05); this.bounce(b, this.ctx({ dmg: 30 * this.lvl(p.weapon) })); } else for (let i = 0; i < 7; i++) this.world.lump(b.x, b.y, b.z, 0.05 + this.rng() * 0.08, b.mat, F.x * 3 + (this.rng() - 0.5) * 5, 1 + this.rng() * 3, F.z * 3 + (this.rng() - 0.5) * 5, 0, 0); continue; }
      if (p.state === 'ram' || p.state === 'special') continue; // 돌진·스페셜 중에는 맞지 않는다
      this.emit({ t: 'splat', small: b.small }); if (this.combo) { const n = this.combo; this.combo = b.small ? n >> 1 : 0; this.comboT = Math.max(this.comboT, 1.8); this.emit({ t: 'comboEnd', n, hit: true, left: this.combo }); }
    }
  }

  updatePlayer(rdt, dt) {
    const p = this.player, h = this.home, w = WEAPONS[p.weapon]; if (p.guard) { if (p.state === 'recover' || p.state === 'charge') { p.state = 'idle'; p.t = 0; } if (p.state === 'idle') p.guardT += rdt; if (p.guardEnd !== null && (p.guardEnd -= rdt) <= 0) { p.guard = false; p.guardEnd = null; } } p.t += p.state === 'charge' ? rdt : dt; const go = (x, y, z, k) => { p.x += (x - p.x) * k; p.y += (y - p.y) * k; p.z += (z - p.z) * k; };
    if (p.state === 'idle') go(h.x, h.y, h.z, 1 - Math.exp(-7 * rdt));
    else if (p.state === 'charge') {
      if (w.auto) { go(h.x + this.f.x * 0.3, h.y - 0.1, h.z + this.f.z * 0.3, 1 - Math.exp(-10 * rdt)); p.cd -= dt; if (p.holding && p.cd <= 0) { p.cd = w.recover; this.fire(); } if (!p.holding) { p.state = 'idle'; } }
      else { const c = this.contact(); const k = w.reach > 50 || w.mode === 'ram' ? 0.03 : 0.1 + 0.1 * clamp(p.t / 0.55, 0, 1); go(p.sx + (c.x - p.sx) * k, p.sy + (c.y - p.sy) * k, p.sz + (c.z - p.sz) * k, 1 - Math.exp(-14 * rdt)); if (!p.cue && p.t >= CHARGE.perfectFrom) { p.cue = true; this.emit({ t: 'cue' }); } p.charge = clamp(p.t / CHARGE.full, 0, 1); }
    } else if (p.state === 'dash') { const c = this.contact(), k = ease(clamp(p.t / p.wind, 0, 1)); p.x = p.sx + (c.x - p.sx) * k; p.y = p.sy + (c.y - p.sy) * k; p.z = p.sz + (c.z - p.sz) * k; if (p.t >= p.wind) this.doStrike(); }
    else if (p.state === 'ram') this.stepRam(dt);
    else if (p.state === 'special') { go(p.sp.x - this.f.x * 2.6, 1.7, p.sp.z - this.f.z * 2.6, 1 - Math.exp(-16 * rdt)); if (p.t > p.sp.T) { p.state = 'recover'; p.t = 0; } }
    else if (p.state === 'recover') {
      if (p.t > 0.09) go(h.x, h.y, h.z, 1 - Math.exp(-(p.t > 0.2 ? 6.5 : 3) * rdt));
      if (p.queue && p.t >= w.recover * 0.4) { const q = p.queue; p.queue = null; this.beginCharge(q.aim); if (q.released) this.release(); } else if (p.t > w.recover + 0.15) p.state = 'idle';
    }
    if (w.auto && p.state === 'recover' && p.t > 0.05) p.state = 'idle'; if (p.cd > 0 && p.state !== 'charge') p.cd -= dt;
  }
}
