// 시뮬레이션 상태 → 화면. 카메라, 이벤트별 시각 효과, 품질 조절.
import * as THREE from 'three';
import { Actors } from './actors.js';
import { Fx } from './fx.js';
import { buildEnv } from './env.js';
import { ViewModel } from './viewmodel.js';
import { U } from './materials.js';
import { T } from '../sim/world.js';

export const QUALITY = {
  high: { name: 'high', dpr: 1.75, shadow: 2048, bodies: 520, particles: 1500, density: 1 },
  medium: { name: 'medium', dpr: 1.4, shadow: 1024, bodies: 360, particles: 900, density: 0.65 },
  low: { name: 'low', dpr: 1, shadow: 0, bodies: 230, particles: 480, density: 0.4 },
};
const lerp = (a, b, t) => a + (b - a) * t, cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)); const FIRE = [[1, 0.75, 0.25], [1, 0.42, 0.15], [1, 0.95, 0.7]], PARTY = [[1, 0.3, 0.35], [1, 0.82, 0.3], [0.35, 0.95, 0.55], [0.4, 0.72, 1], [1, 0.5, 0.9]], GOLD = [[1, 0.85, 0.35], [1, 0.95, 0.65]], ICE = [[0.55, 0.9, 1], [0.8, 0.97, 1]], NOVA = [[0.6, 0.45, 1], [0.35, 1, 0.8], [0.9, 0.8, 1]];

export class View {
  constructor(canvas, qname) {
    this.canvas = canvas; this.q = QUALITY[qname]; const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: qname !== 'low', powerPreference: 'high-performance', preserveDrawingBuffer: false })); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.2; r.debug.checkShaderErrors = false; r.shadowMap.enabled = this.q.shadow > 0; r.shadowMap.type = THREE.PCFShadowMap; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(55, 1, 0.06, 140); this.scene.add(this.cam);
    this.actors = new Actors(this.scene, this.q.bodies, this.q.name); this.actors.setShadow(this.q.shadow > 0, this.q.name === 'high'); this.r.shadowMap.autoUpdate = this.q.name === 'high'; this.tick = 0; this.fx = new Fx(this.scene, this.cam, this.q); this.fx.eye = this.cam.position; this.vm = new ViewModel(this.cam); this.look = new THREE.Vector3(0, 1, -3.4); this.trauma = 0; this.kick = new THREE.Vector3(); this.kv = new THREE.Vector3(); this.fov = 55; this.time = 0; this.shake = 1; this.ptr = { x: 0, y: 0 }; this.ps = { x: 0, y: 0 }; this.scaleK = 1; this.ft = 16; this.propObjs = []; this.trailT = 0; this.orbit = 0; this.v3 = new THREE.Vector3(); this.resize();
  }
  resize() { const w = innerWidth, h = innerHeight; this.w = w; this.h = h; this.aspect = w / h; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, this.q.dpr) * this.scaleK); this.r.setSize(w, h, false); this.cam.aspect = this.aspect; this.portrait = this.aspect < 0.85; this.baseFov = this.portrait ? 66 : this.aspect < 1.3 ? 60 : 54; this.fx.u.asp.value = this.aspect; this.cam.updateProjectionMatrix(); this.applyH(); }
  applyH() { const h = this.r.domElement.height / (2 * Math.tan((this.baseFov * Math.PI) / 360)); this.fx.p.mat.uniforms.h.value = h; this.fx.s.mat.uniforms.h.value = h; this.env?.resize(h); }
  /** 화면 비율에 맞춘 경기장 폭과 시작 위치 */
  layout() { const p = this.portrait; const t = Math.tan((this.baseFov * Math.PI) / 360) * this.aspect; const z = p ? 7.7 : 6.3; return { halfW: cl(t * (z + 1.6) - 0.5, 2.35, 5.2), home: { x: 0, y: p ? 2.9 : 2.25, z } }; }
  /** 숨은 별이 어떤 화면 비율에서도 화면 안쪽(HUD 아래)에 오도록 옮긴다 */
  placeStar() { const h = this.layout().home, c = new THREE.PerspectiveCamera(this.baseFov, this.aspect, 0.1, 100); c.position.set(h.x, h.y, h.z); c.lookAt(0, this.portrait ? 0.7 : 0.95, -3.2); c.updateMatrixWorld(); const s = this.env.starPos, d = s.distanceTo(c.position), n = s.clone().project(c); n.x = cl(n.x, -0.74, 0.74); n.y = cl(n.y, -1, this.portrait ? 0.68 : 0.62); n.unproject(c).sub(c.position).setLength(d).add(c.position); s.copy(n); this.env.star.position.copy(n); }
  loadStage(id, halfW, starVisible) { this.env?.dispose(); this.env = buildEnv(this.scene, this.r, id, halfW, this.q); this.env.star.visible = !!starVisible; this.placeStar(); this.applyH(); this.propObjs = []; }
  bind(game) { for (const o of this.propObjs) { this.env.dyn.root.remove(o.g); o.g.traverse((m) => m.geometry?.dispose()); } this.propObjs = game.props.filter((q) => q.kind !== 'tnt').map((q) => ({ q, g: this.env.dyn.make(q) })); this.game = game; this.vm.equip(game.player.weapon); this.r.compile(this.scene, this.cam); }
  addTrauma(a) { this.trauma = Math.min(1, this.trauma + a); }
  /** 카메라 반동. 앞뒤 방향은 지금 바라보는 쪽(시점) 기준이다. */
  push3(x, y, fwd) { const F = this.game?.f || { x: 0, z: -1 }; this.kv.x += x + F.x * fwd; this.kv.y += y; this.kv.z += F.z * fwd; }

  on(e) {
    const f = this.fx;
    switch (e.t) {
      case 'strike': { const p = e.p, ice = e.mat === 1; this.addTrauma(0.16 + p * 0.38); this.push3(e.dx * 2 * p, e.weapon === 'hammer' ? -3.5 * p : 0.6 * p, 1.8 * p); f.flash(e.x, e.y, e.z + 0.2, 0.75 + p * 1.05, e.perfect ? '#ffd76a' : e.crit ? '#ffb27a' : ice ? '#9be4ff' : '#dfeaff', 0.09 + p * 0.07); f.powder(e.x, e.y, e.z, 9 + p * 14, 4.5 + p * 6, 0.3 + p * 0.16, { a: 0.42, dx: e.dx, dy: e.dy * 0.6, dz: e.dz, tint: e.mat }); f.grains(e.x, e.y, e.z, 14 + p * 26, 4 + p * 6, { dx: e.dx * 0.5, dy: 0.25, dz: e.dz * 0.5, tint: e.mat }); if (e.crit) f.sparks(e.x, e.y, e.z, 18, 8, FIRE, { life: 0.45 }); if (e.perfect) { f.sparks(e.x, e.y, e.z, 30, 10, GOLD, { life: 0.6 }); f.ring(e.x, Math.max(0, e.y - 0.4), e.z, 3, '#ffcf5a', 0.4); f.fl = 0.3; f.u.fc.value.set('#fff1c8'); } break; }
      case 'break': { const k = e.r * (e.big ? 1.5 : 1), ice = e.mat === 1, n = e.fall ? 0.6 : 1; f.powder(e.x, e.y, e.z, (12 + k * 26) * n, 2.4 + k * 4 + e.p * 2, 0.3 + k * 0.62, { dx: e.dx * 0.5, dz: e.dz * 0.5, tint: e.mat, a: ice ? 0.38 : 0.62, life: 0.8 }); f.grains(e.x, e.y, e.z, (12 + k * 30) * n, 4 + k * 5, { dx: e.dx * 0.4, dz: e.dz * 0.4, tint: e.mat }); if (ice) { f.sparks(e.x, e.y, e.z, 12 + k * 14, 6, ICE, { size: 0.1, grav: 11 }); f.flash(e.x, e.y, e.z, 0.6 + k * 1.0, '#8fe0ff', 0.08); } if (e.mat === 2) f.sparks(e.x, e.y, e.z, 14, 5, GOLD); this.addTrauma(0.05 + k * 0.12 * n + (e.big ? 0.4 : 0)); if (e.big) f.ring(e.x, 0, e.z, 6, '#bfe0ff', 0.6); break; }
      case 'launch': f.powder(e.x, e.y, e.z, 12, 4, 0.4, { dx: -e.dx * 0.3, dz: -e.dz * 0.3 }); break;
      case 'crack': f.grains(e.x, e.y, e.z + e.r * 0.8, 10, 3, { dz: 0.5, tint: e.mat }); f.powder(e.x, e.y, e.z + e.r * 0.6, 5, 1.6, 0.25, { tint: e.mat, a: 0.4 }); break;
      case 'puff': f.powder(e.x, e.y, e.z, 4, 1.8, 0.2 + e.r * 0.7, { tint: e.mat, a: 0.42, life: 0.5 }); break;
      case 'debris': if (e.p > 0.25) f.powder(e.x, 0.06, e.z, 2, 1.1, 0.24, { tint: e.mat, a: 0.3, life: 0.45 }); break;
      case 'thud': f.powder(e.x, 0.1, e.z, 6 + e.p * 8, 2.5, 0.4, { a: 0.4, up: 0.4 }); this.addTrauma(e.big ? 0.12 : 0.05 * e.p); break;
      case 'clash': f.powder(e.x, e.y, e.z, 8 + e.p * 10, 3.5, 0.4, { tint: e.mat }); f.flash(e.x, e.y, e.z, 0.7 + e.p, '#e4eeff', 0.08); this.addTrauma(0.1 * e.p); break;
      case 'topple': f.powder(e.x, 0.2, e.z, 10, 2.4, 0.4, { up: 0.4 }); break;
      case 'weak': f.sparks(e.x, e.y, e.z, 34, 9, FIRE, { life: 0.6 }); f.ring(e.x, Math.max(0, e.y - 0.5), e.z, 2.6, '#ff8a3c', 0.4); f.flash(e.x, e.y, e.z, 2.6, '#ff9a4a', 0.16); this.addTrauma(0.15); break;
      case 'quake': f.ring(e.x, 0, e.z, e.r * 1.5, '#d8e8ff', 0.45); f.ring(e.x, 0.02, e.z, e.r * 0.9, '#ffd89a', 0.3); f.decal(e.x, e.z, 0.9 + e.r * 0.45); for (let i = 0, n = f.lim(20); i < n; i++) { const a = i / n * 6.283; f.powder(e.x + Math.cos(a) * 0.6, 0.12, e.z + Math.sin(a) * 0.6, 1 / f.q.density, 5 + e.r * 1.4, 0.5, { dx: Math.cos(a), dz: Math.sin(a), spread: 0.15, up: 0.5, life: 0.6 }); } this.addTrauma(0.25 + e.p * 0.3); if (e.sky) f.flash(e.x, 0.6, e.z, 3.4, '#ffe2b0', 0.14); break;
      case 'boom': { const c = { firework: PARTY, tnt: FIRE, ornament: PARTY, pop: PARTY, nova: NOVA, snow: ICE, whirl: ICE, quake: FIRE, pillar: ICE, land: ICE }[e.fx] || FIRE; const big = e.fx === 'tnt' || e.fx === 'nova' || e.fx === 'firework'; if (e.fx === 'pop') { f.sparks(e.x, e.y, e.z, 16, 6.5, c, { life: 0.45, size: 0.17 }); f.flash(e.x, e.y, e.z, 1.5, '#ffe6b0', 0.09); f.powder(e.x, e.y, e.z, 8, 3.2, 0.4); this.addTrauma(0.07); break; } f.sparks(e.x, e.y + 0.3, e.z, big ? 60 : 26, big ? 10 : 7, c, { size: big ? 0.2 : 0.14, life: big ? 1 : 0.7, grav: 5 }); f.powder(e.x, e.y, e.z, big ? 26 : 14, 5.5, 0.7, { life: 0.9 }); f.flash(e.x, e.y + 0.2, e.z, e.r * (big ? 2 : 1.3), e.fx === 'nova' ? '#b09cff' : e.fx === 'whirl' || e.fx === 'snow' ? '#cfe8ff' : '#ffc070', 0.16); f.ring(e.x, 0, e.z, e.r * 1.3, e.fx === 'nova' ? '#9a80ff' : '#ffd9a0', 0.4); if (e.fx === 'tnt') f.decal(e.x, e.z, 1.7); this.addTrauma(big ? 0.4 : 0.16); if (e.fx === 'nova') { f.fl = 0.5; f.u.fc.value.set('#d8ccff'); } break; }
      case 'giftOpen': f.sparks(e.x, e.y, e.z, 60, 8, PARTY, { size: 0.17, life: 1.4, grav: 5, drag: 1.8 }); f.flash(e.x, e.y, e.z, 3, '#ffe28a', 0.2); break;
      case 'escape': f.powder(e.x, e.y, e.z, 22, 3, 0.6); break;
      case 'swing': if (e.weapon === 'bat') { f.swipe(this.game.player.swingSide === 1 ? -1 : 1); } break;
      case 'bossLand': f.ring(e.x, 0, e.z, 9, '#dcebff', 0.7); f.decal(e.x, e.z, 3.2); f.powder(e.x, 0.3, e.z, 50, 9, 1, { up: 0.5, life: 1.1 }); this.addTrauma(0.85); this.push3(0, -5, 0); break;
      case 'bossPhase': f.powder(e.x, e.y, e.z, 40, 8, 0.9, { tint: e.mat }); f.flash(e.x, e.y, e.z + 1, 6, '#ffd0a0', 0.25); this.addTrauma(0.6); break;
      case 'bossDown': f.fl = 0.5; f.u.fc.value.set('#fff4dc'); f.flash(e.x, e.y, e.z, 8, '#ffe0a0', 0.4); this.addTrauma(0.7); for (let i = 0; i < 5; i++) setTimeout(() => f.sparks(e.x + (Math.random() - 0.5) * 7, 4 + Math.random() * 3, e.z + (Math.random() - 0.5) * 3, 46, 7, PARTY, { size: 0.2, life: 1.4, grav: 3 }), 500 + i * 330); break;
      case 'splat': f.splat = e.small ? 0.7 : 1; f.u.sd.value = Math.random() * 40; this.addTrauma(e.small ? 0.4 : 0.7); this.push3(0, 1, e.small ? -3 : -5); break;
      case 'block': { this.vm.hitShield(e.perfect); this.push3(0, 0.3, e.perfect ? -1 : -2.4); this.addTrauma(0.22); f.powder(e.x, e.y, e.z, 22, 4.5, 0.4, { a: 0.5 }); f.grains(e.x, e.y, e.z, 26, 6, {}); if (e.perfect) { f.sparks(e.x, e.y, e.z, 34, 8, GOLD, { life: 0.55 }); f.ring(e.x, e.y - 0.4, e.z, 2.6, '#ffd870', 0.35); } break; }
      case 'ballIn': f.sparks(e.x, e.y, e.z, 26, 5, GOLD, { life: 0.7 }); f.flash(e.x, e.y, e.z + 1, 2.6, '#ffb0a0', 0.18); break;
      case 'wrecker': this.addTrauma(0.55); this.push3(0, -1.5, 5); f.fl = 0.3; f.u.fc.value.set('#fff1e4'); f.flash(e.x, e.y, e.z + 1, 4, '#ffd9b0', 0.14); f.sparks(e.x, e.y, e.z + 0.8, 40, 11, GOLD, { life: 0.6 }); break;
      // 공이 지나가는 깊이를 따라 좌우로 퍼지는 눈보라
      case 'sweep': { const n = 7; for (let i = 0; i < n; i++) { const x = (i / (n - 1) - 0.5) * 2 * e.w; f.powder(x, 0.35, e.z, 3, 4.5, 0.62, { dz: -0.5, up: 0.8, life: 0.7, a: 0.5 }); f.grains(x, 0.3, e.z, 4, 6, { dy: 0.7, dz: -0.4 }); } f.powder(e.x, e.y, e.z, 8, 5, 0.6, { a: 0.5 }); f.ring(e.x, 0, e.z, 2.6, '#dfeaff', 0.35); this.addTrauma(0.1); break; }
      case 'smash': f.powder(e.x, 0.6, e.z, 16, 5, 0.6, { up: 0.6 }); f.ring(e.x, 0, e.z, 3, '#dfeaff', 0.35); this.addTrauma(0.18); break;
      case 'sweepEnd': f.powder(e.x, 0.6, e.z, 46, 8, 1, { up: 0.7, life: 1 }); f.ring(e.x, 0, e.z, 8, '#e4eeff', 0.6); f.flash(e.x, 1, e.z, 4.5, '#ffffff', 0.18); this.addTrauma(0.45); break;
      case 'lob': f.powder(e.x, e.y, e.z, 8, 2, 0.3, { a: 0.45 }); break;
      case 'lobStop': f.powder(e.x, e.y, e.z, 10, 2.5, 0.35); break;
      case 'deflect': f.sparks(e.x, e.y, e.z, 30, 9, GOLD); f.ring(e.x, e.y - 0.5, e.z, 2.4, '#ffd870', 0.35); break;
      case 'shot': { this.vm.shot = 1; const c = this.cam, v = this.v3.set(0.3 * (this.portrait ? 0.6 : 1), -0.3, -1.75).applyQuaternion(c.quaternion).add(c.position); f.flash(v.x, v.y, v.z, e.big ? 1.1 : 0.6, e.big ? '#ffd27a' : '#fff0c8', 0.06); f.s.add(v.x, v.y, v.z, 0, 0.6, 0, 0.3, 0.12, 1, 0.8, 0.5, 0.8, 2, 0); } this.push3(0, 0.25, -0.8); this.addTrauma(e.big ? 0.1 : 0.03); break;
      case 'well': f.ring(e.x, 0, e.z, e.r, '#9a86ff', e.T, 1); break;
      case 'tree': f.powder(e.x, 3, e.z, 30, 3.4, 0.7, { up: 0.3 }); break;
      case 'equip': this.vm.equip(e.id); break;
      case 'lap': f.fl = 0.42; f.u.fc.value.set('#eaf2ff'); this.look.set(0, 0.95, -3.2); break;
      case 'special': f.fl = 0.4; f.u.fc.value.set('#ffe6a8'); this.addTrauma(0.3); break;
    }
  }

  update(rdt) {
    const g = this.game, f = this.fx, cam = this.cam; this.time += rdt; const sc = g ? g.scale ?? 1 : 1, dt = rdt * sc; U.time.value = this.time;
    if (!g) return; const p = g.player; this.ps.x += (this.ptr.x - this.ps.x) * Math.min(1, rdt * 6); this.ps.y += (this.ptr.y - this.ps.y) * Math.min(1, rdt * 6);
    // 시선
    const R = g.r, F = g.f; let tx = g.home.x * 0.35 + R.x * this.ps.x * 0.7, ty = this.portrait ? 0.7 : 0.95, tz = -3.2 + R.z * this.ps.x * 0.7, k = 5; const fov = { v: this.baseFov };
    if (this.demo) { this.orbit += rdt; tx = Math.sin(this.orbit * 0.25) * 0.35; ty = this.portrait ? 1.1 : 1.35; }
    if ((p.state === 'charge' || p.state === 'dash') && p.aim && !(p.weapon === 'cannon')) { const a = g.aimPoint(), m = (p.state === 'dash' ? 1 : 0.3 + 0.25 * p.charge) * (p.aim.f ?? 1); tx = lerp(tx, a.x, m); ty = lerp(ty, a.y, m); tz = lerp(tz, a.z, m); k = p.state === 'dash' ? 26 : 10; fov.v += p.state === 'dash' ? 11 : -5 * p.charge; } else if (p.state === 'recover' && p.t < 0.13 && p.aim && p.weapon !== 'cannon') { this.look.lerp(this.look, 1); k = 0; } else if (p.state === 'ram') { tx = p.x + p.ram.dx * 6; ty = 0.9; tz = p.z + p.ram.dz * 6; k = 14; fov.v += 22; } else if (p.state === 'special') { tx = p.sp.x; ty = 0.9; tz = p.sp.z; k = 14; fov.v += 14; } else if (g.boss) { ty += 0.55; tx += F.x * 1.3; tz += F.z * 1.3; }
    if (k) { const q = 1 - Math.exp(-k * rdt); this.look.x += (tx - this.look.x) * q; this.look.y += (ty - this.look.y) * q; this.look.z += (tz - this.look.z) * q; }
    // 튀어 오른 공을 쫓다 하늘만 비추지 않게
    if (p.state !== 'special') { const L = this.look; const fw = (L.x - p.x) * F.x + (L.z - p.z) * F.z; if (fw < 0.9) { L.x += F.x * (0.9 - fw); L.z += F.z * (0.9 - fw); } const hd = Math.hypot(L.x - p.x, L.z - p.z); L.y = Math.max(p.y - hd * 0.9, Math.min(p.y + hd * (this.portrait ? 0.3 : 0.38), L.y)); }
    this.fov += (fov.v - this.fov) * (1 - Math.exp(-(fov.v > this.fov ? 22 : 7) * rdt));
    // 흔들림(각도 위주) + 반동 스프링
    this.trauma = Math.max(0, this.trauma - rdt * 1.9); const s = this.trauma * this.trauma * this.shake, t = this.time * 34; this.kv.addScaledVector(this.kick, -190 * rdt).multiplyScalar(Math.exp(-15 * rdt)); this.kick.addScaledVector(this.kv, rdt); const ks = this.shake;
    cam.position.set(p.x + this.kick.x * 0.4 * ks + Math.sin(t * 1.1) * s * 0.1, p.y + this.kick.y * 0.5 * ks + Math.sin(t * 1.7 + 2) * s * 0.1, p.z + this.kick.z * 0.5 * ks); const spin = p.state === 'special' ? p.t / p.sp.T * Math.PI * 2 : 0; if (spin) { const dx = this.look.x - p.x, dz = this.look.z - p.z; const c = Math.cos(spin), n = Math.sin(spin), R = Math.hypot(dx, dz); cam.position.x = this.look.x + (-dx * c + dz * n); cam.position.z = this.look.z + (-dz * c - dx * n); if (!R) cam.position.z += 2; }
    cam.lookAt(this.look); cam.rotateZ(Math.sin(t * 1.3 + 1) * s * 0.055 + (p.state === 'dash' ? -(p.dir.x * R.x + p.dir.z * R.z) * 0.05 : 0)); cam.rotateX(Math.sin(t * 1.9) * s * 0.035); cam.rotateY(Math.sin(t * 1.5 + 4) * s * 0.03); if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    f.spT = p.state === 'dash' ? 0.8 : p.state === 'ram' ? 1.2 : p.state === 'special' ? 0.7 : 0; this.vm.g.visible = !this.demo; this.vm.update(p, this.time, rdt, this.portrait);
    this.actors.sync(g, cam.position, this.time);
    // 빠르게 나는 것들의 꼬리
    this.trailT += dt; if (this.trailT > 0.02) { this.trailT = 0; for (const b of g.world.active) { if (!b.on) continue; const v2 = b.vx * b.vx + b.vz * b.vz + b.vy * b.vy; if (b.type === T.SHOT) f.s.add(b.x, b.y, b.z, 0, 0, 0, b.r * 1.7, 0.2, ...PARTY[b.v % 5], 0.8, 0.2, 0); else if ((b.type === T.BALL && v2 > 60) || b.type === T.SNOWBALL || (b.type === T.BOULDER && b.v !== 3)) { f.powder(b.x, b.y, b.z, 1.6, 0.5, b.r * 0.9, { a: 0.34, life: 0.5, tint: b.mat }); if (b.v === 2) f.sparks(b.x, b.y, b.z, 3, 2, FIRE, { life: 0.4, size: 0.24, grav: -2 }); } else if (b.type === T.BOULDER) f.sparks(b.x, b.y, b.z, 3, 1.5, GOLD, { life: 0.7, size: 0.18, grav: 1 }); else if (b.type === T.TNT && b.lit) f.sparks(b.x, b.y + 0.5, b.z, 2, 2, FIRE, { life: 0.25 }); }
      for (const s2 of g.world.snowmen) if (s2.explode && !s2.dead && s2.grow >= 1 && Math.random() < 0.3) { const o = s2.balls[1]; if (o.on) f.sparks(o.x + 0.06, o.y + o.r * 1.9, o.z, 1, 0.8, FIRE, { life: 0.3, size: 0.1, grav: 0 }); }
      if (g.well) { const w = g.well; for (let i = 0; i < f.lim(5); i++) { const a = Math.random() * 6.283, r = w.R * (0.4 + Math.random() * 0.6), c = NOVA[(Math.random() * 3) | 0]; f.s.add(w.x + Math.cos(a) * r, 0.2 + Math.random() * 2.6, w.z + Math.sin(a) * r, -Math.cos(a) * r * 2.4 - Math.sin(a) * 3, 0.4, -Math.sin(a) * r * 2.4 + Math.cos(a) * 3, 0.2, 0.42, ...c, 1, 0.4, 0); } } }
    const b = g.boss; if (b && b.weakPt && b.y <= 0) { const w = g.weakPos(b); f.weak.visible = true; f.weak.position.set(w.x, w.y, w.z); f.weak.scale.setScalar(1.25 + 0.16 * Math.sin(this.time * 8)); f.weak.material.rotation = this.time * 1.5; } else f.weak.visible = false;
    for (const { q, g: o } of this.propObjs) { if (q.kind === 'tree') { const s2 = q.shake; o.rotation.z = Math.sin(this.time * 34) * s2 * s2 * 0.12; o.rotation.x = Math.cos(this.time * 29) * s2 * s2 * 0.07; } if (q.kind === 'wrecker') { const w = q.pend; o.visible = w.on; o.position.set(w.rx, 13, w.rz); o.rotation.set(0, 0, 0); this.v3.set(w.x - o.position.x, w.y + w.r * 1.1 - o.position.y, w.z - o.position.z); o.scale.y = this.v3.length(); o.quaternion.setFromUnitVectors(UP, this.v3.normalize()); } if (q.kind === 'pillar') { o.visible = !q.down; o.quaternion.setFromAxisAngle(this.v3.set(q.fz, 0, -q.fx), Math.min(1.5, q.fall)); } if (q.kind === 'bell') o.rotation.z = Math.sin(this.time * 7) * q.swing * 0.5; }
    if (this.env.star.visible) { this.env.star.rotation.y = this.time * 1.4; this.env.star.scale.setScalar(1 + 0.1 * Math.sin(this.time * 4)); if (Math.random() < rdt * 2) f.s.add(this.env.starPos.x, this.env.starPos.y, this.env.starPos.z, 0, 0, 0, 0.9, 0.7, 1, 0.85, 0.4, 0.7, 1.6, 0); }
    f.update(dt, rdt, cam, this.time); if (!this.r.shadowMap.autoUpdate && this.r.shadowMap.enabled) this.r.shadowMap.needsUpdate = ++this.tick % (this.eco ? 3 : 2) === 0; this.r.render(this.scene, cam); this.adapt(rdt);
  }
  /** 프레임이 떨어지면 해상도를 낮추고, 여유가 생기면 천천히 되돌린다. */
  adapt(rdt) {
    this.ft += (rdt * 1000 - this.ft) * 0.03; this.adT = (this.adT || 0) + rdt; if (this.adT < 1.6 || document.hidden) return;
    if (this.probe) { // 방금 낮춘 해상도가 도움이 됐는지 확인. 아니면 CPU 병목이므로 해상도를 되돌리고 연출량을 줄인다.
      const good = this.ft < this.probe.ft * 0.93; if (!good) { this.scaleK = this.probe.k; this.resize(); this.goEco(); } this.probe = null; this.adT = good ? 0 : -2; return; }
    const o = this.scaleK; if (this.ft > 21 && o > 0.6 && !this.eco) { this.probe = { ft: this.ft, k: o }; this.scaleK = Math.max(0.6, o - 0.14); } else if (this.ft > 24 && this.eco && o > 0.7) this.scaleK = o - 0.1; else if (this.ft < 17.4 && o < 1 && this.adT > 8) this.scaleK = Math.min(1, o + 0.07); if (o !== this.scaleK) { this.resize(); this.adT = 0; }
  }
  goEco() { this.eco = true; this.q = { ...this.q, density: this.q.density * 0.6 }; this.fx.q = this.q; this.actors.setShadow(this.q.shadow > 0, false); this.r.shadowMap.autoUpdate = false; }
  /** 실제 장비 모델을 작은 그림으로 구워 상점/장비 바 아이콘으로 쓴다. */
  icons() {
    const sc = new THREE.Scene(), c = new THREE.PerspectiveCamera(30, 1, 0.1, 20), S = 160, rt = new THREE.WebGLRenderTarget(S, S, { samples: 4, colorSpace: THREE.SRGBColorSpace }); sc.add(new THREE.HemisphereLight('#dfe8ff', '#8a7cc0', 2.2)); const l = new THREE.DirectionalLight('#fff1dc', 3.4); l.position.set(-2, 3, 4); sc.add(l); sc.environment = this.scene.environment; const out = {}; const cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d'); const pose = { kick: [-1.5, 2.3, 0], bat: [0, 0.3, -0.75], hammer: [0.1, 0.75, -0.6], cannon: [0.25, 2.2, 0.12], sled: [0.35, 2.3, 0], globe: [0.15, 0.2, 0] };
    for (const k in this.vm.m) { const o = this.vm.m[k].clone(); o.visible = true; o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(1); const h = new THREE.Group(); h.add(o); h.rotation.set(...pose[k], k === 'kick' ? 'YXZ' : 'XYZ'); sc.add(h); h.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(h), m = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()); if (k === 'bat' || k === 'hammer') { m.x += s.x * 0.04; m.y += s.y * 0.04; } const d = Math.max(s.x, s.y) * (k === 'bat' || k === 'hammer' ? 1.7 : 1.75) + s.z * 0.3; c.position.set(m.x, m.y, m.z + d); c.lookAt(m); this.r.setRenderTarget(rt); this.r.setClearColor(0, 0); this.r.clear(); this.r.render(sc, c); const px = new Uint8Array(S * S * 4); this.r.readRenderTargetPixels(rt, 0, 0, S, S, px); const im = x.createImageData(S, S); for (let y = 0; y < S; y++) for (let i = 0; i < S; i++) { const a = (y * S + i) * 4, q = ((S - 1 - y) * S + i) * 4; for (let j = 0; j < 3; j++) { const v = px[a + j] / 255; im.data[q + j] = 255 * Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055); } im.data[q + 3] = px[a + 3]; } x.putImageData(im, 0, 0); out[k] = cv.toDataURL(); sc.remove(h); }
    this.r.setRenderTarget(null); rt.dispose(); return out;
  }
  /** 화면 좌표 → 공격 대상 */
  ray(px, py) { const v = this.v3.set((px / this.w) * 2 - 1, -(py / this.h) * 2 + 1, 0.5).unproject(this.cam).sub(this.cam.position).normalize(); const o = this.cam.position; return { ox: o.x, oy: o.y, oz: o.z, dx: v.x, dy: v.y, dz: v.z }; }
  project(x, y, z, out) { const v = this.v3.set(x, y, z).project(this.cam); out.x = (v.x * 0.5 + 0.5) * this.w; out.y = (-v.y * 0.5 + 0.5) * this.h; out.on = v.z < 1; return out; }
}
const UP = new THREE.Vector3(0, 1, 0);
