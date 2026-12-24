// node tests/balance.mjs [stages=0,1,..] [weapons=kick,..] — 장비×스테이지 자동 플레이 측정 (코어 절반만 사용해 병렬 실행)
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'; import os from 'node:os';
import { play } from './bot.mjs'; import { freshSave } from '../src/save.js'; import { STAGES, WEAPON_ORDER } from '../src/config.js';
if (isMainThread) {
  const st = process.argv[2] ? process.argv[2].split(',').map(Number) : STAGES.map((s) => s.id), ws = process.argv[3] ? process.argv[3].split(',') : WEAPON_ORDER; const jobs = st.flatMap((s) => ws.flatMap((w) => [1, 2].map((seed) => ({ s, w, seed })))); const out = {}; let left = jobs.length;
  const next = (wk) => { const j = jobs.shift(); if (j) wk.postMessage(j); else wk.terminate(); };
  for (let i = 0; i < Math.max(2, os.cpus().length >> 1); i++) { const wk = new Worker(new URL(import.meta.url)); wk.on('message', (r) => { (out[`${r.s}${r.w}`] ??= []).push(r); next(wk); if (!--left) report(); }); next(wk); }
  const report = () => { for (const s of st) for (const w of ws) { const rs = out[`${s}${w}`], a = (k) => String(Math.round(rs.reduce((x, r) => x + r[k], 0) / rs.length)); console.log(`S${s + 1} ${w.padEnd(7)}Lv${Math.min(10, s * 2)} t=${a('t').padStart(3)}s coins=${a('coins').padStart(5)} kills=${a('kills')} combo=${a('combo').padStart(2)} chain=${a('chain').padStart(2)} win=${rs.filter((r) => r.win).length}/${rs.length}`); } };
} else parentPort.on('message', ({ s, w, seed }) => { const sv = freshSave(); sv.levels[w] = Math.min(10, s * 2); const r = play({ stage: s, weapon: w, save: sv, seed, maxT: 200 }); parentPort.postMessage({ s, w, seed, t: r.t, coins: r.coins, kills: r.kills, combo: r.combo, chain: r.chain, win: r.win }); });
