// 화면 없이 게임을 끝까지 플레이하는 봇. 밸런스 측정과 안정성 테스트에 쓴다.
import { Game } from '../src/sim/game.js';
import { makeRng } from '../src/rng.js';
import { freshSave } from '../src/save.js';
import { T } from '../src/sim/world.js';
import { CHARGE, WEAPONS } from '../src/config.js';

/** skill: 0(초보)~1(고수) */
export function play({ stage = 0, rush = false, save = freshSave(), weapon = 'kick', skill = 0.5, seed = 1, halfW = 5.6, fps = 60, maxT = 300, props = true, onFrame }) {
  const rng = makeRng(seed), brain = makeRng(seed + 99); const g = new Game({ stage, rush, save, rng, halfW }); save.owned[weapon] = true; g.setWeapon(weapon); const dt = 1 / fps; let t = 0, wait = 0.6, hold = 0; const ev = {}; let maxBodies = 0;
  while (g.state === 'play' && t < maxT) {
    const p = g.player; wait -= dt; const m = g.incoming(); if (p.guard) { if (!m || m.t > 0.6) g.guard(false); } else if (m && m.t < 0.4 && m.t > 0.02 && !m.b.seen) { m.b.seen = true; if (brain() < 0.25 + skill * 0.6) g.guard(true); }
    if (p.state === 'charge' && p.holding) { hold -= dt; if (hold <= 0) g.release(); }
    else if (wait <= 0) {
      if (g.special >= 100 && brain() < 0.5 && g.useSpecial()) wait = 1;
      else {
        const aim = pick(g, brain, skill, props); if (aim) { g.press(aim); const charge = !WEAPONS[weapon].auto && brain() < 0.35; hold = WEAPONS[weapon].auto ? 1.2 : charge ? (brain() < skill ? (CHARGE.perfectFrom + CHARGE.perfectTo) / 2 : 0.3 + brain() * 0.6) : 0.07; wait = hold + 0.62 - 0.32 * skill + brain() * 0.15; } else wait = 0.1;
      }
    }
    g.update(dt); t += dt; maxBodies = Math.max(maxBodies, g.world.active.length); for (const e of g.drain()) ev[e.t] = (ev[e.t] || 0) + 1; onFrame?.(g, t);
  }
  return { g, t, ev, maxBodies, coins: g.coins, kills: g.kills, combo: g.bestCombo, chain: g.bestChain, score: g.score, win: g.state === 'done' };
}
function pick(g, rnd, skill, props) {
  const ball = g.world.active.find((b) => b.on && b.type === T.SNOWBALL && b.z > 1); if (ball && rnd() < 0.3 + skill * 0.6) return { snowball: ball, x: ball.x, y: ball.y, z: ball.z };
  if (props && rnd() < 0.08) { const q = g.props.filter((p) => p.cd <= 0); if (q.length) { const p = q[(rnd() * q.length) | 0]; return { prop: p, x: p.x, y: p.y, z: p.z }; } }
  const S = g.world.snowmen.filter((s) => !s.gone && !s.dead && s.grow > 0.5); if (!S.length) return null; const b = S.find((s) => s.boss);
  if (b && rnd() < 0.7) { let i = 1, off = { x: 0, y: 0, z: b.balls[1].r }; if (b.weakPt && rnd() < 0.35 + skill * 0.5) { i = b.weakPt.i; const r = b.balls[i].r; off = { x: b.weakPt.x * r, y: b.weakPt.y * r, z: b.weakPt.z * r }; } return { sm: b, ball: i, off, x: b.x, y: 1, z: b.z }; }
  S.sort((a, c) => c.z - a.z); const s = S[(rnd() * Math.min(S.length, 4)) | 0]; const on = s.balls.map((o, i) => i).filter((i) => s.balls[i].on); const i = s.weak >= 0 && rnd() < skill ? s.weak : on[(rnd() * on.length) | 0]; const o = s.balls[i]; return { sm: s, ball: i, x: o.x, y: o.y, z: o.z, off: { x: 0, y: 0, z: o.r } };
}
