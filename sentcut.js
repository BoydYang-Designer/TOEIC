/* sentcut.js — 長句分段：播放和跟讀時，把超過 16 個字的句子切成小段（每段盡量 8–16 個字）
   只影響畫面和播放，不改 daily.json、文稿、mp3；測驗（quiz.js／quizart.js）和入庫照舊用完整句子。
   切點：標點 → 連接詞 → 明顯停頓 → 介系詞（只有句子很長才用），不切斷本篇的單字／片語；找不到好切點就保留到 20 字左右。
   套用範圍：全部的本，只要那篇有對時。某一本不想切，把本的 id 加進 SC_OFF。沒有開關，一律用短句（2026-12-27 使用者決定）。
   跟讀紀錄：沒被切的句子沿用原本的紀錄；切出來的小段另外記在 S.spk[文章].c（鍵＝小段在文稿裡的起點），錄音檔的鍵是 c＋起點。
   長句以前整句的成績會刪掉（scPurge），其他紀錄和錄音不動。
   載入順序：timing.js → speak.js → sentcut.js → daily.js（都是執行時才互相呼叫）。 */
const SC_OFF = new Set([]), SC_MAX = 16;
const scCan = x => !!(x && !(x.book && SC_OFF.has(x.book.id)) && tmOk(x));
const scOn = scCan;
try { localStorage.removeItem('dailycut'); } catch (e) {} // 以前的開關紀錄，不再使用
const SC_CONJ = new Set('and but so because or if while although though unless whereas until since before after when where which who whose that whether'.split(' '));
const SC_PREP = new Set('for with from in on at by to into about through without during between than as over under like'.split(' '));
const SC_END = new Set("a an the of to in on at by for from with and or but so that this these those is are was were be been am my your our their his her its if as i we you he she they it's i'm very really not no can will would could should have has had do does did don't because which who than into about just more most when where while how what why like whether even before after until".split(' ')); // 不停在這些字後面
const SC_PAIR = new Set('up long based associated covered focused later account swear signed sense able due related compared'.split(' ')); // 後面的介系詞和它是一組（based on、come up with…），不拆開
const SC_SO = new Set("i you he she it we they that the there if when your my his her our their this it's you're i'm".split(' ')); // so 後面接這些才是「所以」，其他是「這麼」

/* 找切點：t＝這一句的文字、base＝它在文稿的起點、words＝每個字的時間 [[from, to, start, end]]、keep＝不能切斷的範圍 → 切點（文稿位置） */
function scCuts(t, base, words, keep) {
  const toks = [...t.matchAll(/\S+/g)].map(m => ({ a: m.index, s: m[0] })), N = toks.length, cum = [0];
  toks.forEach(o => cum.push(cum[cum.length - 1] + (/[A-Za-z0-9]/.test(o.s) ? 1 : 0)));
  if (cum[N] <= SC_MAX) return [];
  const low = s => s.toLowerCase().replace(/’/g, "'").replace(/^.*[—–](?=.)/, '').replace(/[^a-z']/g, ''), cost = new Map();
  for (let i = 1; i < N; i++) {
    const p = toks[i - 1].s, c = toks[i].s, at = base + toks[i].a, k = words.findIndex(w => w[0] >= at);
    if (k < 1 || keep.some(r => r[0] < at && at < r[1])) continue;
    const gap = words[k][2] - words[k - 1][3]; let v;
    if (/[;:—–?!]["”’)]*$/.test(p) || /^[-—–]$/.test(p) || /\w\.["”’)]*$/.test(p) && /^["“‘'(]*[A-Z]/.test(c)) v = 0;
    else if (/,["”’]*$/.test(p)) v = /^(that|until|and|or|but|if|when|while|because|whether|which|who)$/.test(low(p)) ? 4 : /\d,$/.test(p) || /^(and|or)$/.test(low(c)) ? 1.5 : 1;
    else if (SC_END.has(low(p))) continue;
    else if (low(p) && low(p) === low(toks[i + 1] ? toks[i + 1].s : '')) continue; // darker and darker
    else if (SC_CONJ.has(low(c)) && (low(c) !== 'so' || toks[i + 1] && SC_SO.has(low(toks[i + 1].s)))) v = 2.5;
    else if (gap >= 0.25 && !/\d|ing$/.test(p)) v = 3;
    else if (SC_PAIR.has(low(p))) continue;
    else if (SC_PREP.has(low(c))) v = low(c) === 'to' ? 9 : 8;
    else continue;
    cost.set(i, v - Math.min(Math.max(gap, 0), 0.5) * 3);
  }
  const pts = [0, ...cost.keys(), N], best = new Map([[0, [0, null]]]);
  for (let q = 1; q < pts.length; q++) {
    const b = pts[q]; let r = [Infinity, null];
    for (let j = 0; j < q; j++) {
      const a = pts[j], n = cum[b] - cum[a];
      const pen = n > 20 ? 10 + (n - 20) * 4 : n > SC_MAX ? 4 + (n - SC_MAX) * 1.5 : n < 5 ? 4 + (5 - n) * 4 : n < 8 ? (8 - n) * 0.7 : 0;
      const v = best.get(a)[0] + pen + 3 + (b < N ? cost.get(b) : 0);
      if (v < r[0]) r = [v, a];
    }
    best.set(b, r);
  }
  const out = []; for (let b = best.get(N)[1]; b; b = best.get(b)[1]) out.unshift(base + toks[b].a);
  return out;
}
/* 兩段之間的時間點：有停頓就各留各的；連著念的，在附近找聲音最小的一瞬間（prosody.vol），聽起來比較不會切到字 */
function scSplitAt(x, a, b) { // a＝前一個字的結束、b＝下一個字的開始 → [前段結束, 後段開始]
  if (b - a >= 0.12) return [a, b];
  const P = x.prosody, V = P && P.vol, hop = P && P.hop, mid = (a + b) / 2; if (!V || !hop) return [mid, mid];
  let m = mid, lo = Infinity;
  for (let k = Math.ceil((mid - 0.1) / hop - 0.5); (k + 0.5) * hop <= mid + 0.1; k++) { const v = V[k]; if (v != null && v + Math.abs((k + 0.5) * hop - mid) * 60 < lo) { lo = v + Math.abs((k + 0.5) * hop - mid) * 60; m = (k + 0.5) * hop; } }
  return [m, m];
}
function scKeep(x) { // 本篇的單字／片語（兩個字以上）在文稿裡的範圍
  const p = String(x.passage || '').toLowerCase(), out = [];
  (x.vocab || []).map(v => v.word).concat((x.extra_vocab || []).filter(e => e.type !== 'sentence').map(e => e.text)).forEach(w => {
    w = String(w || '').trim().toLowerCase(); if (!/\s/.test(w) || w.split(/\s+/).length > 6) return;
    for (let i = p.indexOf(w); i >= 0; i = p.indexOf(w, i + 1)) out.push([i, i + w.length]);
  });
  return out;
}
/* 一句 → 小段；不用切或沒有逐字時間就回傳 null。ld／tl＝播放時前後最多可以多留幾秒（才不會念到隔壁那段） */
function scCut(x, s, keep) {
  const p = String(x.passage || ''), W = s.words; if (!W || !W.length || s.start == null) return null;
  const at = scCuts(p.slice(s.from, s.to), s.from, W, keep); if (!at.length) return null;
  const e = [s.from, ...at, s.to], out = [];
  for (let i = 0; i + 1 < e.length; i++) {
    const raw = p.slice(e[i], e[i + 1]), to = e[i] + raw.trimEnd().length, ac = [], A = s.acc || [];
    const words = W.filter(w => w[0] >= e[i] && w[0] < e[i + 1]); if (!words.length) return null;
    for (let q = 0; q + 1 < A.length; q += 2) if (A[q] >= e[i] && A[q] < to) ac.push(A[q], A[q + 1]);
    const o = { from: e[i], to, t: p.slice(e[i], to).trim(), words, start: s.start, end: s.end };
    if (Array.isArray(s.stress)) { o.stress = s.stress.filter(q => q >= e[i] && q < to); o.acc = ac; }
    if (i) {
      const q = out[i - 1], w0 = q.words[q.words.length - 1][3], [a, b] = scSplitAt(x, w0, Math.max(w0, words[0][2])), half = (b - a) / 2;
      q.end = a; o.start = b; q.tl = half; o.ld = half;
    }
    out.push(o);
  }
  return out.every(o => o.end - o.start > 0.2) ? out : null;
}
const SC_C = new WeakMap();
function scData(x) { // { tm：切好的 timing（p＝原本第幾句）, first／last：原本第幾句 → 第幾段, list：跟讀用的句子 }
  const c = SC_C.get(x); if (c && c.src === x.timing && c.p === x.passage) return c;
  const keep = scKeep(x), tm = [], first = [], last = [];
  x.timing.forEach((s, i) => { first[i] = tm.length; (scCut(x, s, keep) || [s]).forEach((o, k) => tm.push(Object.assign({}, o, { p: i, k }))); last[i] = tm.length - 1; });
  const list = []; skBuild(x).forEach((s, i) => {
    const L = scCut(x, s, keep);
    if (L) L.forEach((o, k) => list.push(Object.assign(o, { sub: k, sk: { c: 1, k: o.from, p: i } }))); else list.push(Object.assign({}, s, { sk: { k: i } }));
  });
  const d = { src: x.timing, p: x.passage, tm, first, last, list }; SC_C.set(x, d); return d;
}
/* ---- 給播放（daily.js、ux.js、notes.js）用 ---- */
const tmOf = x => (scOn(x) ? scData(x).tm : x && x.timing);
const tmFirst = (x, i) => (scOn(x) ? scData(x).first[i] : i), tmLast = (x, i) => (scOn(x) ? scData(x).last[i] : i);
/* ---- 給跟讀（speak.js）用 ---- */
const skList = x => (scOn(x) ? scData(x).list : skBuild(x));
const skSlot = (s, i) => (s && s.sk) || { k: i };
function skGet(id, s, i, f) { // 讀 s（分數）／wk（沒念好）／tr（剪裁）。小段沒練過就是沒有分數
  const r = (S.spk || {})[id] || {}, o = skSlot(s, i), q = o.c ? r.c || {} : r;
  return (q[f] || {})[o.k];
}
/* 已切成小段的長句，刪掉以前「整句」的成績（2026-12-27 使用者決定：再練新句就好）。每次載入都做一次，因為別台裝置或雲端可能還有舊的。
   只刪這些長句的 s／wk；沒切的句子、整篇成績、tr（剪裁微調，測驗播整句還會用）、sv（錄音）和錄音檔都不動。
   這裡只改記憶體、不主動存檔，等下次正常存檔才一起寫入：一載入就存會讓每台裝置都變成「有新修改」，雲端同步會跳出衝突。
   刪之前先備份到 localStorage dailyOldSent（只在這台、不同步；格式 { 文章id: { s, wk } }）；備份存不進去就不刪。 */
function scPurge() {
  const cut = [], bk = (() => { try { return JSON.parse(localStorage.getItem('dailyOldSent') || '{}') || {}; } catch (e) { return {}; } })();
  DATA.forEach(x => {
    const id = idOf(x), r = (S.spk || {})[id]; if (!r || !scOn(x)) return;
    new Set(scData(x).list.filter(s => s.sk.c).map(s => s.sk.p)).forEach(p => ['s', 'wk'].forEach(f => {
      if (!r[f] || r[f][p] === undefined) return;
      const b = bk[id] = bk[id] || {}; (b[f] = b[f] || {})[p] = r[f][p]; cut.push([r[f], p]);
    }));
  });
  if (!cut.length) return 0;
  try { localStorage.setItem('dailyOldSent', JSON.stringify(bk)); } catch (e) { return 0; }
  cut.forEach(([o, p]) => delete o[p]); return cut.length;
}
function skMap(rc, s, i, f) { // 要寫入的那一份 → [物件, 鍵]
  const o = skSlot(s, i), q = o.c ? (rc.c = rc.c || { s: {} }) : rc; return [q[f] = q[f] || {}, o.k];
}
const scOkN = x => { const id = idOf(x); return scData(x).list.filter((s, i) => (skGet(id, s, i, 's') || 0) >= SK_PASS && !skGet(id, s, i, 'wk')).length; }; // 達標幾段
