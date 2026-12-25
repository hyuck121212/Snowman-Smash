import * as THREE from 'three';
import { Builder, smooth } from './geo.js';
import { snowMaterial } from './materials.js';
import { buildCells, SEEDS } from '../fracture.js';
import { T, rot } from '../sim/world.js';

const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler(), V = new THREE.Vector3(), W3 = new THREE.Vector3(), COL = new THREE.Color();
const SCARF = ['#e0343c', '#2fa866', '#f2b632', '#3f7fe0', '#b659d6'], ORN = ['#ff4d57', '#ffd24a', '#46d38a', '#58a8ff', '#ff8be0'];

/** 인스턴스 묶음: begin → add → end */
class Batch {
  constructor(geo, mat, cap, { shadow = true, attrs = {}, color = false } = {}) {
    this.g = geo; this.mesh = new THREE.InstancedMesh(geo, mat, cap); this.cap = cap; this.n = 0; this.mesh.frustumCulled = false; this.mesh.castShadow = shadow; this.mesh.receiveShadow = shadow; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.at = {};
    for (const k in attrs) { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * attrs[k]), attrs[k]); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, a); this.at[k] = a; } if (color) { this.mesh.setColorAt(0, COL.set('#fff')); this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage); } this.mesh.count = 0;
  }
  begin() { this.n = 0; }
  add(m) { if (this.n >= this.cap) return -1; m.toArray(this.mesh.instanceMatrix.array, this.n * 16); return this.n++; }
  set4(k, i, a, b, c, d) { const r = this.at[k].array; r[i * 4] = a; r[i * 4 + 1] = b; r[i * 4 + 2] = c; r[i * 4 + 3] = d; }
  end() { const m = this.mesh; m.count = this.n; m.visible = this.n > 0; if (!this.n) return; up(m.instanceMatrix, this.n * 16); for (const k in this.at) up(this.at[k], this.n * this.at[k].itemSize); if (m.instanceColor) up(m.instanceColor, this.n * 3); }
}
const up = (a, n) => { a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; };

function gearGeos(q) {
  const g = {}; const b = () => new Builder(q);
  const COAL = '#1d1f2a', wool = (B, c, c2) => { B.lathe([[0.95, -0.02], [0.97, 0.25], [0.86, 0.6], [0.55, 0.9], [0.02, 1.02]], c); B.torus(0.9, 0.2, c2, [0, 0.05, 0], [Math.PI / 2, 0, 0], 32, 12); B.ball(0.3, c2, [0, 1.12, 0], 1, 18); return B; };
  // 얼굴: 동그란 석탄 눈, 발그레한 볼, 장난꾸러기 눈썹과 둥글게 이어지는 석탄 미소
  const eyes = (B, r, y) => { for (const s of [-1, 1]) B.ball(r, COAL, [s * 0.32, y, 0.87], [1, 1.18, 0.7], 18).ball(r * 0.34, '#ffffff', [s * 0.32 + 0.045, y + 0.06, 0.97], 1, 10).ball(0.17, '#ffa3a6', [s * 0.6, y - 0.32, 0.72], [1, 0.68, 0.32], 16); return B; };
  const smile = (B, n, w, y, bend, r) => { for (let i = 0; i < n; i++) { const u = (i / (n - 1)) * 2 - 1, x = u * w, yy = y + bend * u * u; B.ball(r * (1 - 0.18 * Math.abs(u)), COAL, [x, yy, Math.sqrt(Math.max(0.1, 1 - x * x - yy * yy)) - 0.01], 1, 14); } return B; };
  g.face = smile(eyes(b(), 0.135, 0.24), 6, 0.4, -0.45, 0.13, 0.062); for (const s of [-1, 1]) g.face.pill(0.038, 0.2, COAL, [s * 0.33, 0.5, 0.82], [0.3, 0, Math.PI / 2 + s * 0.26]); g.face = g.face.build();
  g.mad = smile(eyes(b(), 0.15, 0.2), 8, 0.46, -0.34, -0.16, 0.066); for (const s of [-1, 1]) g.mad.pill(0.055, 0.3, COAL, [s * 0.34, 0.47, 0.84], [0.25, 0, Math.PI / 2 + s * 0.48]).ball(0.055, '#ff7a4c', [s * 0.32, 0.2, 0.975], 1, 12); g.mad = g.mad.build();
  g.carrot = b().add(new THREE.LatheGeometry([[0, -0.06], [0.1, -0.04], [0.145, 0.05], [0.13, 0.2], [0.1, 0.38], [0.066, 0.56], [0.034, 0.7], [0, 0.75]].map(([x, y]) => new THREE.Vector2(x, y)), 16), '#ff7f24', [0, 0, -0.04], [Math.PI / 2 + 0.06, 0, 0], 1, '#ffab52').torus(0.128, 0.011, '#e8650f', [0, -0.012, 0.17], [0, 0, 0], 16).torus(0.1, 0.01, '#e8650f', [0, -0.02, 0.34], [0, 0, 0], 16).build();
  g.coal = b().ball(0.9, COAL, [0, 0, 0], [1, 0.86, 0.95], 12).build();
  g.buttons = b().ball(0.1, COAL, [0, 0.36, 0.92], [1, 1, 0.7], 14).ball(0.105, COAL, [0, 0.02, 0.985], [1, 1, 0.7], 14).ball(0.1, COAL, [0, -0.33, 0.93], [1, 1, 0.7], 14).build();
  const TW = '#6b4630', arm = b().pill(0.05, 0.62, TW, [0.42, 0.1, 0], [0, 0, -1.35]).pill(0.043, 0.56, TW, [0.98, 0.32, 0], [0, 0, -1.08]).pill(0.026, 0.2, TW, [1.02, 0.5, 0.03], [0.15, 0, -0.25]); arm.ball(0.17, '#e0343c', [1.32, 0.52, 0], [1, 1.12, 0.8], 18).ball(0.075, '#e0343c', [1.2, 0.62, 0.04], [0.8, 1.2, 0.8], 12).add(new THREE.TorusGeometry(0.105, 0.05, 10, 20), '#fbfbff', [1.21, 0.43, 0], [Math.PI / 2, 0.95, 0]); g.arm = arm.build();
  g.scarf = b().torus(0.86, 0.21, '#ffffff', [0, 0, 0], [Math.PI / 2, 0, 0], 40, 14).ball(0.2, '#f1f1f1', [0.36, -0.08, 0.86], [1, 0.95, 0.75], 16).pill(0.13, 0.55, '#ffffff', [0.4, -0.48, 0.92], [0.1, 0, 0.14], [1.15, 1, 0.5]).pill(0.12, 0.38, '#e6e6e6', [0.2, -0.4, 0.95], [0.1, 0, -0.2], [1.1, 1, 0.5]).build();
  g.tophat = b().lathe([[0, 0], [0.9, 0.0], [1.14, 0.03], [1.16, 0.09], [1.0, 0.13], [0.74, 0.16], [0.68, 0.3]], '#272a3a').lathe([[0.69, 0.14], [0.68, 0.6], [0.73, 1.08], [0.7, 1.2], [0.5, 1.25], [0, 1.25]], '#272a3a').cyl(0.715, 0.71, 0.24, '#d8323c', [0, 0.3, 0], [0, 0, 0], 32).ball(0.13, '#3fae62', [0.5, 0.38, 0.54], [1.3, 0.8, 0.6], 14).ball(0.085, '#ff5560', [0.42, 0.44, 0.63], 1, 14).build();
  g.santa = b().torus(0.86, 0.22, '#fbfbff', [0, 0.05, 0], [Math.PI / 2, 0, 0], 36, 12).lathe([[0.86, 0.06], [0.82, 0.4], [0.62, 0.85], [0.4, 1.18], [0.26, 1.36], [0, 1.42]], '#e02e38').pill(0.23, 0.38, '#d52a35', [0.36, 1.2, 0], [0, 0, -1.95]).ball(0.25, '#fbfbff', [0.74, 1.02, 0], 1, 18).build();
  g.beanie = wool(b(), '#3d7edb', '#f4f6ff').build();
  g.bucket = b().cyl(0.62, 0.86, 1.05, '#8f9bb0', [0.08, 0.5, 0], [0, 0, -0.14], 16, '#c4cede').torus(0.84, 0.06, '#dfe6f0', [0.02, 0.0, 0], [Math.PI / 2, 0.14, 0]).torus(0.72, 0.03, '#667085', [0.1, 0.3, 0.1], [0.4, 0, 0]).build();
  const cr = b().cyl(0.82, 0.76, 0.5, '#ffc93c', [0, 0.25, 0], [0, 0, 0], 16, '#ffe48a'); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; cr.cone(0.19, 0.55, '#ffd75a', [Math.cos(a) * 0.72, 0.72, Math.sin(a) * 0.72], [0, 0, 0], 5).ball(0.09, i % 2 ? '#ff4d6a' : '#4de0ff', [Math.cos(a) * 0.8, 0.28, Math.sin(a) * 0.8], 1, 6); } g.crown = cr.build();
  g.gift = b().box(1.35, 1.0, 1.35, '#e83a4a', [0, 0.5, 0]).box(1.48, 0.28, 1.48, '#ff5a66', [0, 1.05, 0]).box(0.3, 1.34, 1.5, '#ffd34d', [0, 0.58, 0]).box(1.5, 1.34, 0.3, '#ffd34d', [0, 0.58, 0]).torus(0.26, 0.09, '#ffd34d', [-0.26, 1.42, 0], [0, 0, 0.5], 10).torus(0.26, 0.09, '#ffd34d', [0.26, 1.42, 0], [0, 0, -0.5], 10).build();
  g.fuse = b().cyl(0.44, 0.44, 1.2, '#e8323e', [0, 0.6, 0], [0, 0, 0], 12).cyl(0.455, 0.455, 0.14, '#ffd34d', [0, 0.3, 0], [0, 0, 0], 12).cyl(0.455, 0.455, 0.14, '#ffd34d', [0, 0.9, 0], [0, 0, 0], 12).cyl(0.045, 0.045, 0.5, '#5a4a3a', [0, 1.4, 0], [0, 0, 0.3], 5).build();
  g.redball = new Builder().ball(1, '#ff4452', [0, 0, 0], 1, 32).cyl(0.22, 0.22, 0.24, '#ffd34d', [0, 1.05, 0], [0, 0, 0], 16).torus(0.97, 0.06, '#ffd98a', [0, 0, 0], [Math.PI / 2, 0, 0], 48, 10).build();
  g.ornament = b().ball(1, '#ffffff', [0, 0, 0], 1, 16).cyl(0.2, 0.2, 0.22, '#ffd34d', [0, 1.05, 0], [0, 0, 0], 8).torus(0.94, 0.07, '#ffe9a8', [0, 0.05, 0], [Math.PI / 2, 0, 0]).build();
  g.tnt = b().box(1.7, 1.5, 1.7, '#d8262f', [0, -0.1, 0]).box(1.78, 0.3, 1.78, '#ff5247', [0, 0.72, 0]).box(0.34, 1.75, 1.82, '#ffe27a', [0, 0, 0]).box(1.82, 1.75, 0.34, '#ffe27a', [0, 0, 0]).cyl(0.06, 0.06, 0.5, '#443', [0, 1.05, 0], [0, 0, 0.35], 5).ball(0.18, '#ffb52e', [-0.1, 1.32, 0], 1, 7).build();
  g.sleigh = b().box(1.7, 0.7, 1.1, '#c9202c', [0, 0, 0]).box(0.35, 1.2, 1.1, '#e23a44', [-0.8, 0.3, 0]).box(1.9, 0.1, 1.2, '#ffd34d', [0, 0.38, 0]).cyl(0.06, 0.06, 2.5, '#ffd34d', [0.1, -0.6, 0.45], [0, 0, 1.57], 6).cyl(0.06, 0.06, 2.5, '#ffd34d', [0.1, -0.6, -0.45], [0, 0, 1.57], 6).ball(0.6, '#8a4b25', [-0.35, 0.75, 0], 1, 8).box(1.0, 0.5, 0.42, '#8f5a34', [2.0, 0, 0]).ball(0.27, '#9b643c', [2.65, 0.45, 0], 1, 8).ball(0.14, '#ff2a2a', [2.93, 0.42, 0], 1, 8).cyl(0.03, 0.03, 0.6, '#5a3a24', [2.6, 0.9, 0.18], [0.4, 0, 0], 5).cyl(0.03, 0.03, 0.6, '#5a3a24', [2.6, 0.9, -0.18], [-0.4, 0, 0], 5).build();
  return g;
}

/** 조각 모서리를 둥글려 유리 파편이 아니라 뭉친 눈덩이처럼 보이게 한다 */
function soften(c) { const p = c.pos, n = c.nor, R = c.radius; for (let i = 0; i < p.length; i += 3) { const l = Math.hypot(p[i], p[i + 1], p[i + 2]) || 1, k = (l + (R - l) * 0.6) / l, m = 0.76; const x = n[i] * (1 - m) + (p[i] / l) * m, y = n[i + 1] * (1 - m) + (p[i + 1] / l) * m, z = n[i + 2] * (1 - m) + (p[i + 2] / l) * m, q = Math.hypot(x, y, z) || 1; n[i] = x / q; n[i + 1] = y / q; n[i + 2] = z / q; p[i] *= k; p[i + 1] *= k; p[i + 2] *= k; } }

export class Actors {
  constructor(scene, cap, quality = 'high') {
    const fine = quality === 'high' ? 1 : quality === 'medium' ? 0.62 : 0.5;
    this.scene = scene; const std = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }), shiny = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0.45 }); this.b = {};
    const ball = smooth(new THREE.IcosahedronGeometry(1, fine === 1 ? 9 : 6)); this.balls = new Batch(ball, snowMaterial(), 190, { attrs: { aCrack: 4, aMisc: 4 } });
    this.chunks = buildCells(2).map((c, i) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(c.pos, 3)); soften(c); g.setAttribute('normal', new THREE.BufferAttribute(c.nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(c.col, 3)); const o = c.pos.slice(); for (let k = 0; k < o.length; k += 3) { o[k] += c.center[0]; o[k + 1] += c.center[1]; o[k + 2] += c.center[2]; } g.setAttribute('aObj', new THREE.BufferAttribute(o, 3)); return new Batch(g, this.cm || (this.cm = snowMaterial({ chunk: true })), Math.ceil(cap / 8), { attrs: { aMisc: 4 } }); });
    const lg = new THREE.IcosahedronGeometry(1, fine === 1 ? 2 : 1), lp = lg.attributes.position; for (let i = 0; i < lp.count; i++) { const x = lp.getX(i), y = lp.getY(i), z = lp.getZ(i), k = 0.96 + 0.13 * Math.sin(x * 2.7 + 1) * Math.sin(y * 3.1) + 0.08 * Math.sin(z * 4.3 + x * 2); lp.setXYZ(i, x * k, y * k * 0.9, z * k); } this.fix(lg); this.lumps = new Batch(lg, this.cm, cap, { attrs: { aMisc: 4 } });
    const sg = new THREE.OctahedronGeometry(1, 0); sg.scale(0.55, 1.5, 0.4); this.fix(sg); this.shards = new Batch(sg, this.cm, cap, { attrs: { aMisc: 4 } });
    const G = gearGeos(fine); for (const k in G) { G[k] = smooth(G[k]); const sh = ['redball', 'ornament', 'crown', 'tnt', 'sleigh'].includes(k); const col = k === 'scarf' || k === 'ornament'; // 인스턴스 색 유무가 다른 메시끼리 재질을 공유하면 매 프레임 셰이더를 다시 고르게 되므로 분리한다
      this.b[k] = new Batch(G[k], col ? (sh ? shiny : std).clone() : sh ? shiny : std, ['arm', 'coal', 'carrot'].includes(k) ? 110 : 48, { color: k === 'scarf' || k === 'ornament' }); }
    this.all = [this.balls, ...this.chunks, this.lumps, this.shards, ...Object.values(this.b)]; const dm = new THREE.MeshDepthMaterial(), dc = new THREE.MeshDepthMaterial(); for (const b of this.all) { b.mesh.customDepthMaterial = b.mesh.instanceColor ? dc : dm; scene.add(b.mesh); } this.boulders = 0;
  }
  fix(g) { const n = g.attributes.position.count; g.deleteAttribute('uv'); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setAttribute('aObj', g.attributes.position.clone()); }
  setShadow(on, small = on) { for (const b of this.all) b.mesh.castShadow = on; for (const b of [...this.chunks, this.lumps, this.shards, this.b.coal, this.b.carrot, this.b.buttons, this.b.face]) b.mesh.castShadow = small && on; }

  sync(game, cam, time) {
    for (const b of this.all) b.begin(); const w = game.world, B = this.b; const charging = game.player.state === 'charge' && game.player.aim?.sm;
    for (const s of w.snowmen) {
      if (s.gone || s.grow <= 0) continue; const g = s.grow < 1 ? 1 + 2.2 * Math.pow(s.grow - 1, 3) + 1.2 * Math.pow(s.grow - 1, 2) : 1; const n = s.balls.length;
      const face = Math.atan2(cam.x - s.x, cam.z - s.z) * 0.85 + s.yaw + (s.boss ? Math.sin(time * 0.8) * 0.12 : 0); const tremble = charging === s ? 0.02 + 0.03 * game.player.charge : 0; const jx = tremble ? Math.sin(time * 71) * tremble : 0;
      const bob = Math.sin(time * 2.3 + s.seed * 20) * 0.018, sq = 1 + bob - s.flinch * 0.1 * Math.cos(s.flinch * 9);
      for (let i = 0; i < n; i++) {
        const o = s.balls[i]; if (!o.on) continue; const top = i === n - 1; const r = o.r * g; E.set(o.az, 0, -o.ax, 'XYZ'); Q.setFromEuler(E); P.set(o.x + jx, o.y * (1 + bob * 0.3 * i), o.z); Q2.set(o.q.x, o.q.y, o.q.z, o.q.w); const fat = top ? 1 : 1.035; S.set(r * (2 - sq) * fat, r * sq * (top ? 1 : 0.97), r * (2 - sq) * fat); if (s.boss) S.set(r * (1 + bob * 0.4) * fat, r * (1 + bob * 0.4), r * (1 + bob * 0.4) * fat); if (!i && s.y <= 0.02 && Math.hypot(s.tx, s.tz) < 0.25) { const m = r * g; E.set(0, s.seed * 6, 0); Q2.setFromEuler(E); V.set(o.x, 0, o.z); M.compose(V, Q2, W3.set(m * 1.24, m * 0.27, m * 1.16)); const k = this.balls.add(M); if (k >= 0) { this.balls.set4('aCrack', k, 0, 0, 1, 0); this.balls.set4('aMisc', k, 0, 0, 0, s.seed); } Q2.set(o.q.x, o.q.y, o.q.z, o.q.w); } M.compose(P, Q2.premultiply(Q), S);
        const k = this.balls.add(M); if (k >= 0) { const q = o.q, h = rot({ x: -q.x, y: -q.y, z: -q.z, w: q.w }, o.hx, o.hy, o.hz); this.balls.set4('aCrack', k, h.x, h.y, h.z, o.dmg); this.balls.set4('aMisc', k, s.mat, o.flash * (o.flash > 0.45 ? 0.8 : 0.25), s.weak === i ? 1 : 0, s.seed); }
        E.set(o.az, face, -o.ax, 'XYZ'); Q.setFromEuler(E); S.setScalar(r);
        if (top) { M.compose(P, Q, S); (s.boss ? B.mad : B.face).add(M); this.off(P, Q, 0, -0.03, 0.95, r); M.compose(V, Q, S); B.carrot.add(M); if (s.hat !== 'none') { const hs = s.hat === 'gift' ? 0.78 : s.hat === 'fuse' ? 0.7 : 0.86; this.off(P, Q, 0, s.hat === 'gift' || s.hat === 'fuse' ? 0.82 : 0.62, -0.05, r); S.setScalar(r * hs); M.compose(V, Q, S); B[s.hat].add(M); } }
        if (i === n - 2 || (n === 2 && i === 0)) {
          S.setScalar(r); M.compose(P, Q, S); if (n > 2 || s.type === 'gift') B.buttons.add(M); this.off(P, Q, 0, 0.8, 0, r); S.setScalar(r * 0.78); M.compose(V, Q, S); const c = B.scarf.add(M); if (c >= 0) B.scarf.mesh.setColorAt(c, COL.set(SCARF[s.scarf]));
          const up = s.wind > 0 ? Math.min(1, (1.05 - s.wind) * 5) : 0, wave = s.boss?.throwEvery && s.windup ? 1.3 : Math.sin(time * 3 + s.seed * 9) * 0.16 + s.flinch * 0.8 + (s.y > 0 ? 0.7 : 0); for (const sd of [1, -1]) { E.set(0, sd > 0 ? 0 : Math.PI, up && sd === s.hand ? wave + up * 0.95 + Math.sin(time * 26) * 0.05 : wave); Q2.setFromEuler(E).premultiply(Q); this.off(P, Q, sd * 0.72, 0.15, 0, r); S.setScalar(r * 0.95); M.compose(V, Q2, S); B.arm.add(M); }
          if (up) { this.off(P, Q, s.hand * 1.18, 1.5, 0.15, r); M.compose(V, Q, S.setScalar(0.27 * up)); const k = this.balls.add(M); if (k >= 0) { this.balls.set4('aCrack', k, 0, 0, 1, 0); this.balls.set4('aMisc', k, 0, 0, 0.35, s.seed); } }
        }
      }
    }
    for (const b of w.active) {
      if (!b.on) continue; const left = b.life - b.age; let f = left < 0.7 && b.type !== T.TNT ? Math.max(0, left / 0.7) : 1; P.set(b.x, b.y, b.z); Q.set(b.qx, b.qy, b.qz, b.qw);
      switch (b.type) {
        case T.CHUNK: { S.setScalar(b.s * f); P.y -= (1 - f) * b.r; M.compose(P, Q, S); const h = this.chunks[b.v], k = h.add(M); if (k >= 0) h.set4('aMisc', k, b.mat, 0, 0, b.seed); break; }
        case T.LUMP: { S.setScalar(b.r * f * 1.15); M.compose(P, Q, S); const h = b.mat === 1 ? this.shards : this.lumps, k = h.add(M); if (k >= 0) h.set4('aMisc', k, b.mat, 0, 0, b.seed); break; }
        case T.BALL: case T.SNOWBALL: case T.BOULDER: { if (b.type === T.BOULDER && b.v === 3) { Q.setFromAxisAngle(V.set(0, 1, 0), b.vx > 0 ? 0 : Math.PI); S.setScalar(1.25); P.y = 1.0 + Math.sin(b.age * 9) * 0.15; M.compose(P, Q, S); B.sleigh.add(M); break; } S.setScalar(b.r); M.compose(P, Q, S); const k = this.balls.add(M); if (k >= 0) { this.balls.set4('aCrack', k, b.hx || 0, b.hy || 0, b.hz || 1, b.dmg || 0); this.balls.set4('aMisc', k, b.mat, 0, b.type === T.SNOWBALL ? 0.8 : b.v === 2 ? 1 : 0, b.seed); } break; }
        case T.ORNAMENT: case T.SHOT: { S.setScalar(b.r); M.compose(P, Q, S); const k = B.ornament.add(M); if (k >= 0) B.ornament.mesh.setColorAt(k, COL.set(b.big ? '#fff0c0' : ORN[b.v % 5])); break; }
        case T.TNT: { S.setScalar(b.r * (b.lit ? 1 + 0.12 * Math.abs(Math.sin(time * 40)) : 1 + 0.02 * Math.sin(time * 3 + b.id))); P.y += 0.02; M.compose(P, Q, S); B.tnt.add(M); break; }
        case T.ACC: { const h = B[b.v] || B.coal; const sc = b.v === 'arm' ? 0.38 : b.v === 'carrot' ? 0.3 : b.v === 'coal' ? 0.05 : 0.25; S.setScalar(sc * b.s * f); M.compose(P, Q, S); h.add(M); break; }
      }
    }
    if (w.pend?.on) { const p = w.pend; E.set(-p.spin, 0, p.tilt); Q.setFromEuler(E); P.set(p.x, p.y, p.z); S.setScalar(p.r * (p.st === 'idle' ? 1 + 0.035 * Math.sin(time * 6) : 1)); M.compose(P, Q, S); B.redball.add(M); }
    for (const b of this.all) b.end();
  }
  off(p, q, x, y, z, r) { V.set(x * r, y * r, z * r).applyQuaternion(q).add(p); }
  dispose() { for (const b of this.all) { this.scene.remove(b.mesh); b.mesh.geometry.dispose(); b.mesh.dispose(); } }
}
export { SEEDS };
