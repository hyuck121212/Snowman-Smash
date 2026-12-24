import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
const C = new THREE.Color();
/** 색을 구운 도형들을 하나의 지오메트리로 합친다(드로우콜 절약). */
export const smooth = (g) => { g.deleteAttribute('uv'); return mergeVertices(g, 1e-4); }; // 같은 꼭짓점을 하나로 모아 GPU 계산을 줄인다
export class Builder {
  /** @param q 곡면을 나누는 정도(1 = 최고) */
  constructor(q = 1) { this.q = q; this.list = []; this.stack = [new THREE.Matrix4()]; }
  push(x = 0, y = 0, z = 0, ry = 0, s = 1) { const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s)); this.stack.push(this.stack.at(-1).clone().multiply(m)); return this; }
  pop() { this.stack.pop(); return this; }
  add(g, color, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0], sc = 1, grad = null) {
    if (g.index) g = g.toNonIndexed(); else g = g.clone(); g.deleteAttribute('uv'); const s = Array.isArray(sc) ? sc : [sc, sc, sc];
    const n = g.attributes.position.count, col = new Float32Array(n * 3); C.set(color); const c2 = grad ? new THREE.Color(grad) : null; g.computeBoundingBox(); const { min, max } = g.boundingBox;
    for (let i = 0; i < n; i++) { let r = C.r, gg = C.g, b = C.b; if (c2) { const t = (g.attributes.position.getY(i) - min.y) / (max.y - min.y || 1); r += (c2.r - r) * t; gg += (c2.g - gg) * t; b += (c2.b - b) * t; } col[i * 3] = r; col[i * 3 + 1] = gg; col[i * 3 + 2] = b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(...s))); g.applyMatrix4(this.stack.at(-1)); this.list.push(g); return this;
  }
  box(w, h, d, c, p, r, g) { return this.add(new THREE.BoxGeometry(w, h, d), c, p, r, 1, g); }
  n(seg) { return Math.max(6, Math.round(seg * this.q)); }
  cyl(a, b, h, c, p, r, seg = 10, g) { return this.add(new THREE.CylinderGeometry(a, b, h, seg > 8 ? this.n(seg) : seg), c, p, r, 1, g); }
  cone(a, h, c, p, r, seg = 8, g) { return this.add(new THREE.ConeGeometry(a, h, seg), c, p, r, 1, g); }
  ball(a, c, p, sc = 1, seg = 12) { return this.add(new THREE.SphereGeometry(a, this.n(seg), Math.max(5, this.n(seg) * 0.7 | 0)), c, p, [0, 0, 0], sc); }
  torus(R, r, c, p, rot, seg = 18, rs = 6, arc = 6.2832) { return this.add(new THREE.TorusGeometry(R, r, this.q < 1 ? Math.max(5, Math.round(rs * this.q)) : rs, this.n(seg), arc), c, p, rot); }
  /** 옆모습(반지름, 높이) 점들을 매끈하게 돌려 만든 도형 */
  lathe(pts, c, p, r, seg = 28, g) { const cv = new THREE.SplineCurve(pts.map(([a, b]) => new THREE.Vector2(a, b))); return this.add(new THREE.LatheGeometry(cv.getPoints(Math.round(pts.length * 4 * this.q)).map((v) => new THREE.Vector2(Math.max(0, v.x), v.y)), this.n(seg)), c, p, r, 1, g); }
  /** 양 끝이 둥근 막대 */
  pill(r, l, c, p, rot, sc = 1) { return this.add(new THREE.CapsuleGeometry(r, l, this.q < 1 ? 2 : 3, this.n(9)), c, p, rot, sc); }
  build() { if (!this.list.length) return new THREE.BufferGeometry(); const g = mergeGeometries(this.list); this.list.forEach((x) => x.dispose()); this.list = []; return g; }
}
export function canvasTex(size, draw) { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
