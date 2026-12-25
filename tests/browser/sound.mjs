// 아이폰 소리 규칙 점검: 소리는 손을 뗄 때(touchend)·클릭·키 입력 안에서만 켤 수 있고, 닿는 순간(pointerdown/touchstart)에는 거절된다.
// node sound.mjs : 이 규칙을 흉내 낸 크롬에서 시작 버튼을 누른 뒤와 전화가 끼어든 뒤에 소리가 실제로 나오는지 잰다
import { open } from './harness.mjs';
const g = await open({ mobile: true, w: 390, h: 844, save: { v: 1, coins: 0, owned: { kick: true }, levels: {}, cleared: 1, plays: 2, tut: 9, story: 1, guardTut: 1, ballTut: 1, weapon: 'kick' } }), p = g.p;
await p.evaluate(() => {
  const ok = new Set(['touchend', 'click', 'keydown']), R = AudioContext.prototype.resume, S = AudioContext.prototype.suspend; window.__try = []; let allowed = false, real = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'state').get;
  Object.defineProperty(AudioContext.prototype, 'state', { get() { return this.__on ? real.call(this) : 'suspended'; } });
  AudioContext.prototype.resume = function () { const t = window.event?.type || '없음'; __try.push(t); if (ok.has(t)) { this.__on = true; return R.call(this); } if (!this.__on) S.call(this); return new Promise(() => {}); };
  window.__cut = () => { const c = __app.audio.c; c.__on = false; S.call(c); };
});
const level = () => p.evaluate(async () => { const A = __app.audio; if (!A.c) return '소리 장치 없음'; if (!A.an) { A.an = A.c.createAnalyser(); A.an.fftSize = 2048; A.out.connect(A.an); } const d = new Float32Array(2048); let pk = 0; for (let i = 0; i < 40; i++) { A.an.getFloatTimeDomainData(d); for (const v of d) pk = Math.max(pk, Math.abs(v)); await new Promise((r) => setTimeout(r, 25)); } return `${A.c.state} 음량 ${pk.toFixed(3)}`; });
const tap = async (s) => { const b = await p.locator(s).first().boundingBox(); await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); };
await tap('[data-a=play]'); await p.waitForTimeout(900); console.log('시작 버튼 뒤:', await level());
if (await p.locator('[data-a=ok]').count()) await tap('[data-a=ok]'); await p.waitForTimeout(1500); await g.hit(); await p.waitForTimeout(80); console.log('눈사람을 친 뒤:', await level());
await p.evaluate(() => __cut()); await p.waitForTimeout(200); console.log('소리가 끊긴 뒤:', await level()); await g.hit(); await p.waitForTimeout(300); console.log('다시 한 번 톡:', await level());
console.log('켜려고 한 순간들:', [...new Set(await p.evaluate(() => __try))].join(', '), '| 소리 종류:', await p.evaluate(() => navigator.audioSession?.type || '이 브라우저에는 없음'), '오류', g.errs); await g.close();
