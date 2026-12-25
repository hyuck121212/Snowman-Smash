// 빨간 공: 첫 등장 안내 → 실제 클릭/탭 → 훑기 장면을 한 장면씩 멈춰 찍는다. node ball.mjs d|m|l
import { open } from './harness.mjs'; const k = process.argv[2] || 'd', mobile = k !== 'd', t = 'b' + k; const g = await open({ mobile, ...(k === 'l' ? { w: 844, h: 390 } : {}), save: { v: 1, coins: 0, owned: { kick: true }, cleared: 0, plays: 2, tut: 9, story: 1, guardTut: 1 } }), p = g.p;
const step = (n) => p.evaluate((c) => { for (let i = 0; i < c; i++) __app.step(1 / 60); }, n); const st = () => p.evaluate(() => ({ st: __app.game.world.pend.st, alive: __app.game.alive, kills: __app.game.kills, tut: __app.save.ballTut, tip: document.querySelector('.tip:not(.hide)')?.textContent || '', wave: __app.game.wave }));
try {
  await p.evaluate(() => { __app.loop = () => {}; __app.stage(1); }); await step(200); await g.wait(150); await g.shot(t + '0'); console.log(k, '등장', JSON.stringify(await st()));
  const q = await p.evaluate(() => { const b = __app.game.world.pend; const o = __app.view.project(b.x, b.y, b.z, {}); return { x: o.x, y: o.y, el: document.elementFromPoint(o.x, o.y).id }; }); if (mobile) await p.touchscreen.tap(q.x, q.y); else await p.mouse.click(q.x, q.y); const s = []; for (let i = 1; i <= 7; i++) { await step(i === 1 ? 12 : 11); await g.shot(t + i); s.push((await st()).alive); }
  console.log(k, '맞은 요소', q.el, '남은 눈사람', s.join('→')); await step(150); console.log(k, '다음', JSON.stringify(await st()), '오류', g.errs); await g.shot(t + '8');
} finally { await g.close(); }
