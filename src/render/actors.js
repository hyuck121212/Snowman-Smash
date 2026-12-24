import * as THREE from 'three';
import { Builder } from './geo.js';
import { snowMaterial } from './materials.js';
import { buildCells, SEEDS } from '../fracture.js';
import { T, rot } from '../sim/world.js';

const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler(), V = new THREE.Vector3(), COL = new THREE.Color();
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

function gearGeos() {
  const g = {}; const b = () => new Builder();
  const wool = (B, c, c2) => { B.add(new THREE.SphereGeometry(1, 14, 8, 0, 6.283, 0, Math.PI / 2), c, [0, 0, 0], [0, 0, 0], [0.92, 1, 0.92]); B.torus(0.9, 0.17, c2, [0, 0.05, 0], [Math.PI / 2, 0, 0]); B.ball(0.27, c2, [0, 1.05, 0]); return B; };
  g.face = b().ball(0.14, '#14161c', [-0.33, 0.27, 0.88], 1, 8).ball(0.14, '#14161c', [0.33, 0.27, 0.88], 1, 8).ball(0.045, '#ffffff', [-0.29, 0.33, 1.0], 1, 6).ball(0.045, '#ffffff', [0.37, 0.33, 1.0], 1, 6);
  for (let i = -2; i <= 2; i++) g.face.ball(0.065, '#1a1c22', [i * 0.17, -0.36 + i * i * 0.045, 0.93 - i * i * 0.02], 1, 6); g.face.ball(0.16, '#ff9d9d', [-0.6, -0.05, 0.74], [1, 0.7, 0.35], 8).ball(0.16, '#ff9d9d', [0.6, -0.05, 0.74], [1, 0.7, 0.35], 8); g.face = g.face.build();
  g.mad = b().ball(0.15, '#14161c', [-0.33, 0.24, 0.88], 1, 8).ball(0.15, '#14161c', [0.33, 0.24, 0.88], 1, 8).ball(0.06, '#ff5a3c', [-0.31, 0.27, 1.0], 1, 6).ball(0.06, '#ff5a3c', [0.35, 0.27, 1.0], 1, 6).box(0.42, 0.09, 0.12, '#14161c', [-0.33, 0.47, 0.88], [0, 0, -0.42]).box(0.42, 0.09, 0.12, '#14161c', [0.33, 0.47, 0.88], [0, 0, 0.42]); for (let i = -3; i <= 3; i++) g.mad.ball(0.07, '#1a1c22', [i * 0.14, -0.28 - i * i * 0.022, 0.94 - i * i * 0.012], 1, 6); g.mad = g.mad.build();
  g.carrot = b().cone(0.13, 0.75, '#ff7a1e', [0, 0, 0.3], [Math.PI / 2, 0, 0], 8, '#ffa040').build();
  g.coal = b().add(new THREE.IcosahedronGeometry(0.9, 0), '#191b22').build();
  g.buttons = b().ball(0.1, '#191b22', [0, 0.35, 0.92], 1, 7).ball(0.1, '#191b22', [0, 0, 0.99], 1, 7).ball(0.1, '#191b22', [0, -0.35, 0.92], 1, 7).build();
  const arm = b().cyl(0.035, 0.06, 1.5, '#5a3a24', [0.7, 0.22, 0], [0, 0, -1.25], 6).cyl(0.02, 0.035, 0.42, '#5a3a24', [1.35, 0.58, 0.05], [0.2, 0, -0.5], 5).cyl(0.02, 0.035, 0.4, '#5a3a24', [1.4, 0.4, -0.05], [-0.2, 0, -1.5], 5); arm.ball(0.17, '#e0343c', [1.42, 0.47, 0], 1, 8); g.arm = arm.build();
  g.scarf = b().torus(0.86, 0.2, '#ffffff', [0, 0, 0], [Math.PI / 2, 0, 0]).box(0.32, 0.85, 0.12, '#ffffff', [0.38, -0.42, 0.86], [0.12, 0.2, 0.12]).box(0.3, 0.1, 0.13, '#dddddd', [0.43, -0.78, 0.92], [0.12, 0.2, 0.12]).build();
  g.tophat = b().cyl(1.15, 1.15, 0.1, '#20222e', [0, 0.05, 0], [0, 0, 0], 18).cyl(0.72, 0.68, 1.15, '#20222e', [0, 0.65, 0], [0, 0, 0], 18).cyl(0.735, 0.72, 0.24, '#d8323c', [0, 0.27, 0], [0, 0, 0], 18).ball(0.13, '#3fae62', [0.5, 0.35, 0.52], 1, 6).ball(0.09, '#ff5560', [0.42, 0.42, 0.6], 1, 6).build();
  g.santa = b().torus(0.86, 0.2, '#fbfbff', [0, 0.05, 0], [Math.PI / 2, 0, 0]).cone(0.85, 1.35, '#e02e38', [0, 0.72, 0], [0, 0, 0], 14).cone(0.36, 0.8, '#d02832', [0.38, 1.25, 0], [0, 0, -1.7], 10).ball(0.24, '#fbfbff', [0.86, 1.18, 0], 1, 9).build();
  g.beanie = wool(b(), '#3d7edb', '#f4f6ff').build();
  g.bucket = b().cyl(0.62, 0.86, 1.05, '#8f9bb0', [0.08, 0.5, 0], [0, 0, -0.14], 16, '#c4cede').torus(0.84, 0.06, '#dfe6f0', [0.02, 0.0, 0], [Math.PI / 2, 0.14, 0]).torus(0.72, 0.03, '#667085', [0.1, 0.3, 0.1], [0.4, 0, 0]).build();
  const cr = b().cyl(0.82, 0.76, 0.5, '#ffc93c', [0, 0.25, 0], [0, 0, 0], 16, '#ffe48a'); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; cr.cone(0.19, 0.55, '#ffd75a', [Math.cos(a) * 0.72, 0.72, Math.sin(a) * 0.72], [0, 0, 0], 5).ball(0.09, i % 2 ? '#ff4d6a' : '#4de0ff', [Math.cos(a) * 0.8, 0.28, Math.sin(a) * 0.8], 1, 6); } g.crown = cr.build();
  g.gift = b().box(1.35, 1.0, 1.35, '#e83a4a', [0, 0.5, 0]).box(1.48, 0.28, 1.48, '#ff5a66', [0, 1.05, 0]).box(0.3, 1.34, 1.5, '#ffd34d', [0, 0.58, 0]).box(1.5, 1.34, 0.3, '#ffd34d', [0, 0.58, 0]).torus(0.26, 0.09, '#ffd34d', [-0.26, 1.42, 0], [0, 0, 0.5], 10).torus(0.26, 0.09, '#ffd34d', [0.26, 1.42, 0], [0, 0, -0.5], 10).build();
  g.fuse = b().cyl(0.44, 0.44, 1.2, '#e8323e', [0, 0.6, 0], [0, 0, 0], 12).cyl(0.455, 0.455, 0.14, '#ffd34d', [0, 0.3, 0], [0, 0, 0], 12).cyl(0.455, 0.455, 0.14, '#ffd34d', [0, 0.9, 0], [0, 0, 0], 12).cyl(0.045, 0.045, 0.5, '#5a4a3a', [0, 1.4, 0], [0, 0, 0.3], 5).build();
  g.ornament = b().ball(1, '#ffffff', [0, 0, 0], 1, 16).cyl(0.2, 0.2, 0.22, '#ffd34d', [0, 1.05, 0], [0, 0, 0], 8).torus(0.94, 0.07, '#ffe9a8', [0, 0.05, 0], [Math.PI / 2, 0, 0]).build();
  g.tnt = b().box(1.7, 1.5, 1.7, '#d8262f', [0, -0.1, 0]).box(1.78, 0.3, 1.78, '#ff5247', [0, 0.72, 0]).box(0.34, 1.75, 1.82, '#ffe27a', [0, 0, 0]).box(1.82, 1.75, 0.34, '#ffe27a', [0, 0, 0]).cyl(0.06, 0.06, 0.5, '#443', [0, 1.05, 0], [0, 0, 0.35], 5).ball(0.18, '#ffb52e', [-0.1, 1.32, 0], 1, 7).build();
  g.sleigh = b().box(1.7, 0.7, 1.1, '#c9202c', [0, 0, 0]).box(0.35, 1.2, 1.1, '#e23a44', [-0.8, 0.3, 0]).box(1.9, 0.1, 1.2, '#ffd34d', [0, 0.38, 0]).cyl(0.06, 0.06, 2.5, '#ffd34d', [0.1, -0.6, 0.45], [0, 0, 1.57], 6).cyl(0.06, 0.06, 2.5, '#ffd34d', [0.1, -0.6, -0.45], [0, 0, 1.57], 6).ball(0.6, '#8a4b25', [-0.35, 0.75, 0], 1, 8).box(1.0, 0.5, 0.42, '#8f5a34', [2.0, 0, 0]).ball(0.27, '#9b643c', [2.65, 0.45, 0], 1, 8).ball(0.14, '#ff2a2a', [2.93, 0.42, 0], 1, 8).cyl(0.03, 0.03, 0.6, '#5a3a24', [2.6, 0.9, 0.18], [0.4, 0, 0], 5).cyl(0.03, 0.03, 0.6, '#5a3a24', [2.6, 0.9, -0.18], [-0.4, 0, 0], 5).build();
  return g;
}

export class Actors {
  constructor(scene, cap) {
    this.scene = scene; const std = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }), shiny = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0.45 }); this.b = {};
    const ball = new THREE.IcosahedronGeometry(1, 9); this.balls = new Batch(ball, snowMaterial(), 150, { attrs: { aCrack: 4, aMisc: 4 } });
    this.chunks = buildCells(2).map((c, i) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(c.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(c.nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(c.col, 3)); const o = c.pos.slice(); for (let k = 0; k < o.length; k += 3) { o[k] += c.center[0]; o[k + 1] += c.center[1]; o[k + 2] += c.center[2]; } g.setAttribute('aObj', new THREE.BufferAttribute(o, 3)); return new Batch(g, this.cm || (this.cm = snowMaterial({ chunk: true })), Math.ceil(cap / 8), { attrs: { aMisc: 4 } }); });
    const lg = new THREE.IcosahedronGeometry(1, 1), lp = lg.attributes.position; for (let i = 0; i < lp.count; i++) { const k = 0.82 + 0.32 * Math.abs(Math.sin(lp.getX(i) * 12.9 + lp.getY(i) * 78.2 + lp.getZ(i) * 37.7)); lp.setXYZ(i, lp.getX(i) * k, lp.getY(i) * k, lp.getZ(i) * k); } lg.computeVertexNormals(); this.fix(lg); this.lumps = new Batch(lg, this.cm, cap, { attrs: { aMisc: 4 } });
    const sg = new THREE.OctahedronGeometry(1, 0); sg.scale(0.55, 1.5, 0.4); this.fix(sg); this.shards = new Batch(sg, this.cm, cap, { attrs: { aMisc: 4 } });
    const G = gearGeos(); for (const k in G) { const sh = ['ornament', 'crown', 'tnt', 'sleigh'].includes(k); const col = k === 'scarf' || k === 'ornament'; // 인스턴스 색 유무가 다른 메시끼리 재질을 공유하면 매 프레임 셰이더를 다시 고르게 되므로 분리한다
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
        const o = s.balls[i]; if (!o.on) continue; const top = i === n - 1; const r = o.r * g; E.set(o.az, 0, -o.ax, 'XYZ'); Q.setFromEuler(E); P.set(o.x + jx, o.y * (1 + bob * 0.3 * i), o.z); Q2.set(o.q.x, o.q.y, o.q.z, o.q.w); S.set(r * (2 - sq), r * sq, r * (2 - sq)); if (s.boss) S.setScalar(r * (1 + bob * 0.4)); M.compose(P, Q2.premultiply(Q), S);
        const k = this.balls.add(M); if (k >= 0) { const q = o.q, h = rot({ x: -q.x, y: -q.y, z: -q.z, w: q.w }, o.hx, o.hy, o.hz); this.balls.set4('aCrack', k, h.x, h.y, h.z, o.dmg); this.balls.set4('aMisc', k, s.mat, o.flash * (o.flash > 0.45 ? 0.8 : 0.25), s.weak === i ? 1 : 0, s.seed); }
        E.set(o.az, face, -o.ax, 'XYZ'); Q.setFromEuler(E); S.setScalar(r);
        if (top) { M.compose(P, Q, S); (s.boss ? B.mad : B.face).add(M); this.off(P, Q, 0, -0.03, 0.95, r); M.compose(V, Q, S); B.carrot.add(M); if (s.hat !== 'none') { const hs = s.hat === 'gift' ? 0.78 : s.hat === 'fuse' ? 0.7 : 0.86; this.off(P, Q, 0, s.hat === 'gift' || s.hat === 'fuse' ? 0.82 : 0.62, -0.05, r); S.setScalar(r * hs); M.compose(V, Q, S); B[s.hat].add(M); } }
        if (i === n - 2 || (n === 2 && i === 0)) {
          S.setScalar(r); M.compose(P, Q, S); if (n > 2 || s.type === 'gift') B.buttons.add(M); this.off(P, Q, 0, 0.8, 0, r); S.setScalar(r * 0.78); M.compose(V, Q, S); const c = B.scarf.add(M); if (c >= 0) B.scarf.mesh.setColorAt(c, COL.set(SCARF[s.scarf]));
          const wave = s.boss?.throwEvery && s.windup ? 1.3 : Math.sin(time * 3 + s.seed * 9) * 0.16 + s.flinch * 0.8 + (s.y > 0 ? 0.7 : 0); for (const sd of [1, -1]) { E.set(0, sd > 0 ? 0 : Math.PI, wave * 1); Q2.setFromEuler(E).premultiply(Q); this.off(P, Q, sd * 0.72, 0.15, 0, r); S.setScalar(r * 0.95); M.compose(V, Q2, S); B.arm.add(M); }
        }
      }
    }
    for (const b of w.active) {
      if (!b.on) continue; const left = b.life - b.age; let f = left < 0.7 && b.type !== T.TNT ? Math.max(0, left / 0.7) : 1; P.set(b.x, b.y, b.z); Q.set(b.qx, b.qy, b.qz, b.qw);
      switch (b.type) {
        case T.CHUNK: { S.setScalar(b.s * f); P.y -= (1 - f) * b.r; M.compose(P, Q, S); const h = this.chunks[b.v], k = h.add(M); if (k >= 0) h.set4('aMisc', k, b.mat, 0, 0, b.seed); break; }
        case T.LUMP: { S.setScalar(b.r * f * 1.15); M.compose(P, Q, S); const h = b.mat === 1 ? this.shards : this.lumps, k = h.add(M); if (k >= 0) h.set4('aMisc', k, b.mat, 0, 0, b.seed); break; }
        case T.BALL: case T.SNOWBALL: case T.BOULDER: { if (b.type === T.BOULDER && b.v === 3) { Q.setFromAxisAngle(V.set(0, 1, 0), b.vx > 0 ? 0 : Math.PI); S.setScalar(1.25); P.y = 1.0 + Math.sin(b.age * 9) * 0.15; M.compose(P, Q, S); B.sleigh.add(M); break; } S.setScalar(b.r); M.compose(P, Q, S); const k = this.balls.add(M); if (k >= 0) { this.balls.set4('aCrack', k, b.hx || 0, b.hy || 0, b.hz || 1, b.dmg || (b.type === T.SNOWBALL ? 0.2 : 0)); this.balls.set4('aMisc', k, b.mat, 0, b.type === T.SNOWBALL ? 0.8 : b.v === 2 ? 1 : 0, b.seed); } break; }
        case T.ORNAMENT: case T.SHOT: { S.setScalar(b.r); M.compose(P, Q, S); const k = B.ornament.add(M); if (k >= 0) B.ornament.mesh.setColorAt(k, COL.set(b.big ? '#fff0c0' : ORN[b.v % 5])); break; }
        case T.TNT: { S.setScalar(b.r * (b.lit ? 1 + 0.12 * Math.abs(Math.sin(time * 40)) : 1 + 0.02 * Math.sin(time * 3 + b.id))); P.y += 0.02; M.compose(P, Q, S); B.tnt.add(M); break; }
        case T.ACC: { const h = B[b.v] || B.coal; const sc = b.v === 'arm' ? 0.38 : b.v === 'carrot' ? 0.3 : b.v === 'coal' ? 0.05 : 0.25; S.setScalar(sc * b.s * f); M.compose(P, Q, S); h.add(M); break; }
      }
    }
    if (w.pend) { const p = w.pend; E.set(p.az, time * 0.1, -p.ax); Q.setFromEuler(E); P.set(p.x, p.y, p.z); S.setScalar(p.r); M.compose(P, Q, S); const k = B.ornament.add(M); if (k >= 0) B.ornament.mesh.setColorAt(k, COL.set('#ff4452')); }
    for (const b of this.all) b.end();
  }
  off(p, q, x, y, z, r) { V.set(x * r, y * r, z * r).applyQuaternion(q).add(p); }
  dispose() { for (const b of this.all) { this.scene.remove(b.mesh); b.mesh.geometry.dispose(); b.mesh.dispose(); } }
}
export { SEEDS };
