import { Game } from './sim/game.js';
import { T } from './sim/world.js';
import { View, QUALITY } from './render/view.js';
import { UI } from './ui/ui.js';
import { AudioKit } from './audio/audio.js';
import { loadSave, writeSave, freshSave } from './save.js';
import { WEAPONS, WEAPON_ORDER, STAGES, MAX_LEVEL } from './config.js';

const params = new URLSearchParams(location.search), canvas = document.getElementById('c'); const touch = matchMedia('(pointer:coarse)').matches;
class App {
  constructor() {
    this.touch = touch; this.save = loadSave(); this.audio = new AudioKit(this.save.set); this.vs = Math.min(1e7, Math.max(0, parseInt(params.get('vs'), 10) || 0)); this.view = new View(canvas, this.quality()); this.view.shake = this.save.set.shake; this.ui = new UI(document.getElementById('ui'), this); this.mode = 'title'; this.last = 0; this.lastStage = -9; this.ptr = null;
    this.input(); addEventListener('resize', () => { this.view.resize(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) { if (this.mode === 'play') this.pause(); this.audio.suspend(); } else this.audio.resume(); });
    this.title(true); this.ui.icons = this.view.icons(); this.title(true); requestAnimationFrame((t) => { this.last = t; this.loop(t); document.getElementById('boot').classList.add('off'); });
  }
  quality() { const q = params.get('q') || this.save.set.quality; if (QUALITY[q]) return q; const mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4; return touch ? (mem <= 3 || cores <= 4 ? 'low' : 'medium') : cores <= 4 ? 'medium' : 'high'; }
  sfx(n) { this.audio.play(n); }
  persist() { writeSave(this.save); }

  // ───────── 진행 ─────────
  make(opt, demo) {
    const L = this.view.layout(); const id = opt.rush ? 0 : opt.stage; const key = `${id}:${L.halfW.toFixed(1)}`; const g = new Game({ ...opt, save: this.save, halfW: L.halfW, home: L.home, maxBodies: this.view.q.bodies }); const star = !demo && !opt.rush && id < 5 && !this.save.hidden[id];
    if (this.lastStage !== key) { this.view.loadStage(id, L.halfW, star); this.lastStage = key; } else this.view.env.star.visible = star; g.setWeapon(this.save.weapon); g.drain(); this.missed = 0; this.view.bind(g); this.view.demo = demo; this.game = g; this.opt = opt; this.acc = 0; return g;
  }
  title(silent) { this.mode = 'title'; this.ui.showHud(false); const g = this.make({ stage: Math.max(0, Math.min(5, this.save.cleared + 1 > 4 ? 0 : this.save.cleared + 1)) }, true); g.waveT = 0; g.wave = 9; g.waveT = -1; for (const [x, z, t] of [[-0.36, -0.6, 'normal'], [0.36, -0.9, 'normal'], [0, -3.4, 'tall'], [-0.75, -3.6, 'kid'], [0.78, -3.2, 'gift'], [0.42, -5.6, 'ice'], [-0.42, -5.8, 'normal']]) { const s = g.makeSnowman(t, x * g.halfW, z); s.hop = 0; s.weak = -1; s.born = 1e9; } this.ui.title(this.save, this.vs); this.audio.music('title'); if (!silent) this.persist(); }
  play() { const n = this.save.cleared + 1; if (n > 4) return this.ui.map(this.save); this.stage(n); }
  stage(id) { if (this.save.story) return this.begin({ stage: id }); this.ui.story(() => { this.save.story = 1; this.begin({ stage: id }); }); } // 이야기는 처음 한 번만
  rush() { this.begin({ rush: true, stage: 0 }); }
  begin(opt) { this.save.plays++; const g = this.make(opt, false); this.mode = 'play'; this.ui.screen(null); this.ui.showHud(true); this.ui.startHud(g, this.save, this.vs); this.ui.banner(opt.rush ? '60초 러시!' : g.def.name, opt.rush ? '부술수록 점수가 불어나요' : g.def.sub); this.ui.e.sp.classList.remove('rdy'); this.audio.music(opt.rush ? 'rush' : 'stage', opt.stage); this.sfx('start'); this.tutT = 0; this.persist(); }
  halt() { if (this.mode !== 'play') return false; this.mode = 'pause'; const p = this.game.player; p.holding = false; p.queue = null; p.guard = false; p.guardEnd = null; if (p.state === 'charge') p.state = 'idle'; this.ptr = null; this.audio.duck(true); return true; }
  pause() { if (this.halt()) this.ui.pauseScr(this.save); }
  /** 게임을 멈춘 채 상점을 열고, 닫으면 그 자리에서 이어서 한다 */
  openShop() { if (this.halt()) { this.sfx('click'); this.ui.shop(this.save, () => this.resume()); } }
  guard(on) { if (this.mode === 'play') { if (on) this.ptr = null; this.game.guard(on); } }
  turn(d) { if (this.mode === 'play') this.game.turn(d); }
  resume() { this.mode = 'play'; this.ui.screen(null); this.ui.weapons(this.save, this.game.player.weapon); this.ui.goal(); this.audio.duck(false); this.persist(); }
  restart() { this.audio.duck(false); this.begin(this.opt); }
  finish() {
    const g = this.game, s = this.save; this.mode = 'result'; for (const w in g.byWeapon) if (w !== 'wrecker') s.kills[w] = (s.kills[w] || 0) + g.byWeapon[w]; s.totalKills += g.kills; s.bestChain = Math.max(s.bestChain, g.bestChain); s.bestCombo = Math.max(s.bestCombo, g.bestCombo); const r = { stars: 0, earned: g.coins, vs: this.vs };
    if (g.rush) { r.best = g.score > (s.rush[0] || 0); s.rush = [...s.rush, g.score].sort((a, b) => b - a).slice(0, 5); }
    else { r.t1 = g.left <= g.def.par; r.t2 = g.bestCombo >= g.def.comboGoal; r.stars = 1 + r.t1 + r.t2; const old = s.stars[g.stage] || 0; const bonus = Math.max(0, r.stars - old) * Math.round(20 * g.def.coin); s.coins += bonus; r.earned += bonus; s.stars[g.stage] = Math.max(old, r.stars); if (g.stage < 5) s.cleared = Math.max(s.cleared, g.stage); r.canNext = g.stage < 4; }
    this.persist(); this.ui.showHud(false); this.audio.duck(false); this.audio.music('title'); this.sfx('win'); const show = () => this.ui.results(g, s, r); if (!g.rush && g.stage === 5 && !s.owned.globe) { s.owned.globe = true; s.weapon = 'globe'; this.persist(); this.sfx('unlock'); this.ui.unlock('globe', show); } else show();
  }

  // ───────── 상점 ─────────
  buy(id, c, done) { const s = this.save; if (s.coins < c || s.owned[id]) return false; s.coins -= c; s.owned[id] = true; s.weapon = id; if (this.mode === 'pause') this.game.setWeapon(id); this.persist(); this.sfx('unlock'); this.ui.unlock(id, done); return true; }
  upgrade(id, c) { const s = this.save, l = s.levels[id] || 0; if (s.coins < c || l >= MAX_LEVEL) return false; s.coins -= c; s.levels[id] = l + 1; this.persist(); this.sfx('upgrade'); return true; }
  perk(id, c) { const s = this.save; if (s.coins < c) return false; s.coins -= c; s.perks[id] = (s.perks[id] || 0) + 1; this.persist(); this.sfx('upgrade'); return true; }
  equip(id) { if (this.game.setWeapon(id)) { this.save.weapon = id; this.sfx('equip'); } }
  special() { if (this.mode === 'play' && !this.game.useSpecial() && this.game.special < 100) this.ui.toast('부술수록 스페셜이 차올라요'); }
  async share(score) { const url = `${location.origin}${location.pathname}?vs=${score}`, text = `눈사람 스매시 60초 러시에서 ${score.toLocaleString('ko-KR')}점! 이길 수 있어?`; try { if (navigator.share && touch) await navigator.share({ title: '눈사람 스매시', text, url }); else { await navigator.clipboard.writeText(`${text}\n${url}`); this.ui.toast('도전장 링크를 복사했어요. 친구에게 붙여넣기 하세요!'); } } catch (e) { if (e.name !== 'AbortError') this.ui.toast(`주소를 복사하지 못했어요: ?vs=${score}`); } }
  applySet(k) { this.persist(); this.view.shake = this.save.set.shake; this.audio.volumes(); if (k === 'sfx') this.sfx('click'); if (k === 'quality') this.ui.toast('그래픽 설정은 새로고침하면 적용돼요'); }
  wipe() { const set = this.save.set; Object.assign(this.save, freshSave(), { set }); this.persist(); this.title(); }

  // ───────── 입력 ─────────
  input() {
    canvas.addEventListener('pointerdown', (e) => { this.audio.unlock(); if (e.button === 2) return this.guard(true); if (this.mode !== 'play' || this.ptr || (e.button && e.pointerType === 'mouse')) return; e.preventDefault(); this.ptr = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { canvas.setPointerCapture(e.pointerId); } catch { /* 합성 이벤트 */ } this.setPtr(e); const a = this.pick(e.clientX, e.clientY, e.pointerType !== 'mouse'); if (a.star) return this.collectStar(); this.game.press(a); });
    canvas.addEventListener('pointermove', (e) => { this.setPtr(e); if (!this.ptr || e.pointerId !== this.ptr.id || this.mode !== 'play') return; const auto = WEAPONS[this.game.player.weapon].auto; const dx = e.clientX - this.ptr.x, dy = e.clientY - this.ptr.y, k = Math.min(this.view.w, this.view.h) * 0.22; this.game.drag(dx / k, -dy / k, auto ? this.pick(e.clientX, e.clientY, e.pointerType !== 'mouse') : null); });
    const up = (e) => { if (e.button === 2) return this.guard(false); if (e.pointerType !== 'mouse') this.view.ptr.x = this.view.ptr.y = 0; if (!this.ptr || e.pointerId !== this.ptr.id) return; this.ptr = null; if (this.mode === 'play') this.game.release(); }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('contextmenu', (e) => e.preventDefault()); for (const n of ['pointerdown', 'pointerup', 'touchend', 'click']) document.addEventListener(n, () => this.audio.unlock(), true); /* 아이폰은 손을 뗄 때·클릭에서만 소리를 허용한다 */ document.addEventListener('gesturestart', (e) => e.preventDefault());
    addEventListener('keyup', (e) => { if (e.key === 'Shift' || e.code === 'KeyS') this.guard(false); }); addEventListener('blur', () => this.guard(false));
    addEventListener('keydown', (e) => { if (e.repeat) return; this.audio.unlock(); if (e.code === 'Escape' || e.code === 'KeyP') { if (this.mode === 'play') this.pause(); else if (this.mode === 'pause') this.resume(); } if (this.mode !== 'play') return; if (e.key === 'Shift' || e.code === 'KeyS') this.guard(true); if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.turn(-1); if (e.code === 'KeyD' || e.code === 'ArrowRight') this.turn(1); if (e.code === 'KeyB') return this.openShop(); const n = +e.key; if (n >= 1 && n <= 6) { const w = WEAPON_ORDER.filter((x) => this.save.owned[x])[n - 1]; if (w) this.equip(w); } if (e.code === 'Space') { e.preventDefault(); this.special(); } });
  }
  setPtr(e) { this.view.ptr.x = (e.clientX / innerWidth) * 2 - 1; this.view.ptr.y = (e.clientY / innerHeight) * 2 - 1; }
  collectStar() { const s = this.save, id = this.game.stage, p = this.view.env.starPos; s.hidden[id] = true; this.view.env.star.visible = false; const c = 60 * STAGES[id].coin | 0; s.coins += c; this.game.coins += c; this.persist(); const n = Object.keys(s.hidden).length; this.ui.banner(`숨은 별 발견! ${n}/5`, n === 5 ? '비밀 스테이지가 열렸어요' : '', '#ffd84d'); this.sfx('star'); this.view.fx.sparks(p.x, p.y, p.z, 50, 9, [[1, 0.85, 0.4]], { size: 0.5, life: 1.2 }); this.view.fx.flash(p.x, p.y, p.z, 7, '#ffe08a', 0.3); }
  /** 화면 좌표에서 맞은 대상을 찾는다. 빗나가도 가까우면 붙여 준다(터치는 더 넉넉하게). */
  pick(px, py, isTouch) {
    const r = this.view.ray(px, py), g = this.game, tol = isTouch ? 0.05 : 0.026; let best = null, bt = 1e9, near = null, nd = 1e9; const test = (x, y, z, rad, mk, bias = 0) => { const ex = x - r.ox, ey = y - r.oy, ez = z - r.oz, t = ex * r.dx + ey * r.dy + ez * r.dz; if (t < 0.3) return; const d2 = ex * ex + ey * ey + ez * ez - t * t, d = Math.sqrt(Math.max(0, d2)); if (d < rad) { const h = t - Math.sqrt(rad * rad - d2); if (h + bias < bt) { bt = h + bias; best = mk(h); } } else { const a = (d - rad) / t; if (a < tol && a < nd) { nd = a; near = mk(t); } } }; const at = (h) => ({ x: r.ox + r.dx * h, y: r.oy + r.dy * h, z: r.oz + r.dz * h });
    if (this.view.env.star.visible) { const s = this.view.env.starPos; const ex = s.x - r.ox, ey = s.y - r.oy, ez = s.z - r.oz, t = ex * r.dx + ey * r.dy + ez * r.dz; if (t > 0 && Math.sqrt(Math.max(0, ex * ex + ey * ey + ez * ez - t * t)) / t < (isTouch ? 0.075 : 0.055)) return { star: true }; }
    for (const b of g.world.active) if (b.on && b.type === T.SNOWBALL) test(b.x, b.y, b.z, Math.max(0.55, b.r * 1.7), () => ({ snowball: b, x: b.x, y: b.y, z: b.z }), -50);
    for (const s of g.world.snowmen) { if (s.gone || s.grow < 0.3) continue; s.balls.forEach((o, i) => { if (o.on) test(o.x, o.y, o.z, o.r * 1.06, (h) => { const p = at(h); return { sm: s, ball: i, ...p, off: { x: p.x - o.x, y: p.y - o.y, z: p.z - o.z } }; }); }); }
    for (const q of g.props) { if (q.cd > 0) continue; const mk = () => ({ prop: q, x: q.x, y: q.y, z: q.z }); if (q.kind === 'tnt') { if (q.body) test(q.body.x, q.body.y, q.body.z, 0.52, mk); } else if (q.kind === 'tree') for (const [y, rr] of [[1, 1.1], [2.3, 0.9], [3.6, 0.6]]) test(q.x, y, q.z, rr, mk, 0.5); else if (q.kind === 'pillar') for (const y of [0.6, 1.5, 2.4, 3.2]) test(q.x, y, q.z, 0.5, mk); else test(q.x, q.y, q.z, q.r, mk); }
    if (best) return best; if (near) return near; const t = r.dy < -0.02 ? Math.min(16, (0.4 - r.oy) / r.dy) : 14; const m = at(t); m.y = Math.min(m.y, 3); return m;
  }

  // ───────── 튜토리얼 ─────────
  tutorial(rdt) {
    const s = this.save, g = this.game, ui = this.ui; if (this.mode === 'play' && !s.guardTut) { // 첫 눈덩이가 닿기 직전 시간을 거의 멈추고 막는 법을 알려 준다
      const m = g.incoming(); if (g.teach) { if (g.blocks || !m || g.player.guard) { g.teach = false; ui.tip(null); if (g.blocks || g.player.guard || (this.missed = (this.missed || 0) + 1) > 1) { s.guardTut = 1; this.persist(); } } else return; } else if (m && m.t < 0.26) { g.teach = true; ui.hand.classList.add('hide'); ui.tip(touch ? '눈덩이가 와요! 왼쪽 아래 <b>막기</b>를 누르세요' : '눈덩이가 와요! <b>Shift</b>나 <b>마우스 오른쪽 버튼</b>으로 막으세요'); return; } }
    if (this.mode === 'play' && !s.ballTut) { const b = g.world.pend; if (b?.st === 'idle') { this.ballTip = true; const o = this.view.project(b.x, b.y, b.z, (this.hp ||= {})); ui.hand.classList.remove('hide'); ui.hand.style.translate = `${o.x}px ${o.y}px`; ui.tip(`이 빨간 공을 ${touch ? '톡' : '클릭해서'} 쳐 보세요! <b>한 번에 와르르!</b>`); return; } if (this.ballTip) { this.ballTip = false; ui.hand.classList.add('hide'); ui.tip(null); if (b?.st === 'sweep') { s.ballTut = 1; this.persist(); } } }
    if (s.tut >= 4 || this.mode !== 'play') return; this.tutT += rdt; const hand = (on) => { ui.hand.classList.toggle('hide', !on); if (!on) return; const m = g.world.snowmen.filter((q) => !q.gone && q.grow >= 1).sort((a, b) => b.z - a.z)[0]; if (!m) return ui.hand.classList.add('hide'); const o = m.balls.findLast((b) => b.on); if (!o) return; const p = this.view.project(o.x, o.y, o.z, (this.hp ||= {})); ui.hand.style.translate = `${p.x}px ${p.y}px`; };
    if (s.tut === 0) { ui.tip(`눈사람을 ${touch ? '톡 누르세요' : '클릭하세요'}. <b>바로 날아가서 차요!</b>`); hand(true); if (g.kills >= 2) { s.tut = 1; this.tutT = 0; hand(false); } }
    else if (s.tut === 1) { ui.tip('꾹 누르고 있다가 링이 <b>금빛</b>일 때 놓으면 PERFECT!'); if (g.perfects) { s.tut = 2; this.tutT = 0; ui.tip(null); } else if (this.tutT > 16) { s.tut = 2; ui.tip(null); } }
    else if (s.tut === 2) { ui.tip(null); if (g.special >= 100) { s.tut = 3; this.tutT = 0; } }
    else if (s.tut === 3) { ui.tip(`스페셜이 가득! ${touch ? '오른쪽 버튼을 누르세요' : '<b>스페이스바</b>를 누르세요'}`); if (g.special < 100 || this.tutT > 14) { s.tut = 4; ui.tip(null); this.persist(); } }
  }

  loop(t) {
    requestAnimationFrame((n) => this.loop(n)); const rdt = Math.min(0.05, Math.max(0.0005, (t - this.last) / 1000)); this.last = t; this.step(rdt);
  }
  step(rdt) {
    const g = this.game; if (this.mode === 'pause') return; g.update(rdt); for (const e of g.drain()) { this.view.on(e); if (this.mode !== 'title') { this.audio.on(e, this.view); if (this.mode === 'play') this.ui.on(e); this.haptic(e); } if (e.t === 'finish' && this.mode === 'play') this.finish(); }
    this.view.update(rdt); this.ui.update(rdt, this.view, g); this.audio.frame(rdt, g, this.mode); if (this.mode === 'play') this.tutorial(rdt);
  }
  haptic(e) { if (!this.save.set.vibrate || !navigator.vibrate || !touch) return; try { if (e.t === 'strike') navigator.vibrate(Math.round(12 + e.p * 28)); else if (e.t === 'bossDown') navigator.vibrate([60, 40, 90]); else if (e.t === 'splat') navigator.vibrate(80); } catch { /* 무시 */ } }
}
const app = new App(); if (import.meta.env.DEV || params.has('debug')) window.__app = app;
