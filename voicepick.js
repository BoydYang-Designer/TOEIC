/* voicepick.js — 單字練習頁（practice.html）的「🎙 語音練習」分頁：依練習紀錄挑題、決定順序
   這裡只負責「挑哪些題」；聽範例、錄音、評分、記最高分全部用 daily.html 原本的發音練習視窗（pron.js 的 prOpen），紀錄也是同一份 S.pron，格式不變。
   流程：按「開始」→ 題目清單放進 sessionStorage 的 vpQ → pron.js 的 vpResume() 讀出來，一題一題開視窗。
         · 開在 daily 的便利貼裡（?pop=1）：視窗直接疊在上面，關掉就回到這裡。
         · 單獨開 practice.html：用透明的 iframe（daily.html?vp=1）把同一個視窗疊在這一頁上，不換頁；第一次打開要等一下，之後重複使用。
   題目＝S.pron 裡練習過的文字；S.pron 的鍵是小寫，所以要到 daily.json／word_deep.json 找回原本的大小寫（vpScan，每次進分頁紀錄有增加才重算）。 */
const VP_PL = 3; // 「聽 3 次以上」的 3（和 pron.js 的 PR_PL_FULL 一致）
const VP_PT = 95; // 「口說 95 分以上」的 95
const VP_COND = [ // 勾選框：勾了才要符合，兩個都勾＝兩個都要符合，都不勾＝練過的全部。[代號, 名稱, 判斷]；o＝S.pron 的一筆（b 最高分、n 練習次數、pl 聽的次數）
  ['pt', '🏆 口說 ' + VP_PT + ' 分以上', o => (o.b || 0) >= VP_PT],
  ['pl', '🎧 聽 ' + VP_PL + ' 次以上', o => (o.pl || 0) >= VP_PL]
];
const VP_ORD = [['art', '文章順序（W1 D1 起）'], ['az', 'A–Z'], ['rand', '隨機']]; // 出題順序
const VP_DIR = { pt: [['', '不排'], ['0', '高→低'], ['1', '低→高']], pl: [['', '不排'], ['0', '多→少'], ['1', '少→多']] }; // 兩個勾選框旁邊的排序；沒勾也可以排
const VP_TYPE = [['s', '句子'], ['w', '單字'], ['p', '片語'], ['d', '英文解釋']];
const VPK = 'practiceVoiceV3'; // 上次的勾選、範圍、順序（只存這台裝置）
let VPO = { c: ['pt', 'pl'], t: ['s', 'w', 'p'], o: 'rand', pt: '', pl: '' }; // pt／pl＝分數／次數的排序
try {
  const o = JSON.parse(localStorage.getItem(VPK) || 'null'), ok = (a, L) => a.filter(k => L.some(v => v[0] === k)), one = (v, L, d) => L.some(x => x[0] === v) ? v : d;
  if (o && Array.isArray(o.c) && Array.isArray(o.t)) VPO = { c: ok(o.c, VP_COND), t: ok(o.t, VP_TYPE), o: one(o.o, VP_ORD, 'rand'), pt: one(o.pt, VP_DIR.pt, ''), pl: one(o.pl, VP_DIR.pl, '') };
} catch (e) {}
const vpSave = () => { try { localStorage.setItem(VPK, JSON.stringify(VPO)); } catch (e) {} };
let VPL = null, VPLOST = 0, VPSIG = -1, VPDEEP = null, vpBusyT = 0; // VPL＝[{ k, t 文字, y 類型, w 所屬單字, u 音檔後綴, g 文章順序 }]

function vpArts(items) { // 文章順序：W1 D1 往後 → 其他本（照本的順序、編號）→ 字庫
  const V = projVols().map(v => v.id), key = a => { if (a.library) return [9]; if (a.day < 8) return [0, a.week, a.day]; const p = projOf(a.week) || {}, i = V.indexOf(p.id); return [1, i < 0 ? 99 : i, p.no || 0, a.week, a.day]; };
  return items.map(a => [key(a), a]).sort((x, y) => { for (let i = 0; i < 5; i++) { const d = (x[0][i] || 0) - (y[0][i] || 0); if (d) return d; } return 0; }).map(x => x[1]);
}
function vpScan() {
  let at = 0; // 目前整理到第幾篇（依文章順序）；同一句出現在好幾篇，算最前面那一篇
  const pron = S.pron || {}, need = new Set(Object.keys(pron).filter(k => pron[k] && (pron[k].n || pron[k].pl))), out = new Map();
  const put = (t, y, w, u) => {
    if (typeof t !== 'string' || t.length > 600 || !need.size) return;
    const k = pk(t); if (!need.has(k)) return;
    need.delete(k); t = t.replace(/\s+/g, ' ').trim();
    if (!/[a-z]/i.test(t) || /[\u4e00-\u9fff]/.test(t)) return;
    out.set(k, { k, t, y: y || (!/\s/.test(t) ? 'w' : /[.?!]["'\u201d\u2019)]*$/.test(t) ? 's' : 'p'), w: w || '', u: u || '', g: at * 1e5 + out.size });
  };
  const arr = a => Array.isArray(a) ? a : [], def = (o, w, u) => { if (o && typeof o.en === 'string' && !/[.?!]$/.test(o.en.trim())) put(o.en, 'd', w, u); };
  const skip = new Set(['timing', 'questions', 'prosody', 'passage', 'ipa', 'zh', 'en_zh', 'note', 'pos', 'cefr', 'diff', 'label', 'tag', 'type', 'kind', 'id', 'level']);
  const walk = o => { if (typeof o === 'string') put(o); else if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') for (const f in o) if (!skip.has(f)) walk(o[f]); };
  const items = vpArts(VPALL || []);
  items.forEach((a, i) => { // 先放文章裡的句子和每篇自己的單字，再放詳解裡的其他內容，單字才會算在自己那一篇
    at = i; const p = String(a.passage || ''); if (p && need.size && typeof splitSentences === 'function') splitSentences(p).forEach(s => put(p.slice(s[0], s[1]), 's'));
    arr(a.vocab).forEach(v => v && put(v.word));
    arr(a.extra_vocab).forEach(e => { if (!e) return; put(e.text, e.type === 'sentence' ? 's' : ''); def(e, e.text, '_en'); arr(e.pos_uses).forEach((o, i) => def(o, e.text, '_pe' + (i + 1))); arr(e.senses).forEach((o, i) => def(o, e.text, '_se' + (i + 1))); });
  });
  items.forEach((a, i) => { // 簡報句型的省略號不念（和 pron.js 的 prTextOf 相同）
    at = i; walk(a);
    arr(a.presentation_phrases).forEach(o => put(String(o && o.phrase || '').replace(/\.{2,}|…/g, ' '), 'p'));
  });
  at = items.length; walk(VPDEEP); arr(S.marks).forEach(m => { if (m) { put(m.text); put(m.ctx, 's'); } }); arr(S.myph).forEach(m => m && put(m.text, 's'));
  [...need].forEach(k => { // 資料裡沒有、但看得出是單字的（從句子的錯字卡單獨練的字；同字不同音的 the record／to record）：直接用紀錄的文字
    if (/^[a-z][a-z'’-]*$/.test(k)) put(k, 'w'); else if (/^(to|the|a|an|very) [a-z-]+$/.test(k)) { put(k, 'w'); const x = out.get(k); if (x) x.h = 1; }
  });
  VPL = [...out.values()]; VPLOST = need.size;
}
let VPALL = null; // daily.json 的全部文章（含字庫）；boot() 讀完後放進來
const vpSig = () => Object.keys(S.pron || {}).length;
function vpNeed() { // 還沒整理過、或有新的紀錄：先顯示「整理中」再算，畫面才不會卡住
  if (VPL && VPSIG === vpSig()) return false;
  if (!vpBusyT && VPALL) vpBusyT = setTimeout(async () => {
    try { if (VPDEEP === null) { VPDEEP = []; const r = await fetch('word_deep.json', { cache: 'no-cache' }); if (r.ok) VPDEEP = await r.json(); } } catch (e) {}
    try { VPSIG = vpSig(); vpScan(); } catch (e) { console.error(e); VPL = VPL || []; }
    vpBusyT = 0; if (tab === 'voice') paint();
  }, 30);
  return true;
}
const vpHit = (cs, x) => { const o = (S.pron || {})[x.k]; return !!o && VP_COND.every(v => !cs.includes(v[0]) || v[2](o)); }; // cs＝勾了哪些
const vpPick = () => (VPL || []).filter(x => VPO.t.includes(x.y) && vpHit(VPO.c, x));
function vpView() {
  if (vpNeed()) return `<div class="${bd} bg-white dark:bg-slate-900 p-4 text-sm text-slate-500">正在整理練習紀錄…</div>`;
  const inT = VPL.filter(x => VPO.t.includes(x.y)), inC = VPL.filter(x => vpHit(VPO.c, x)), n = vpPick().length;
  const on = 'bg-indigo-600 border-indigo-600 text-white', off = 'hover:bg-slate-100 dark:hover:bg-slate-800';
  const why = !VPL.length ? '還沒有發音練習紀錄。先到單字詳解按 🎙 練習，這裡就會出現題目。'
    : !VPO.t.length ? '請至少選一種範圍。'
      : inC.length ? '這個範圍沒有符合條件的題目，可以多選幾種範圍。' : '目前沒有符合的題目，可以少勾一個條件。';
  return `<div class="${bd} bg-white dark:bg-slate-900 p-4 space-y-3 text-sm"><p class="font-semibold">要練哪些題</p>
  <div class="space-y-1.5">${VP_COND.map(([c, t]) => `<div class="flex items-center gap-1.5"><button data-vpc="${c}" role="checkbox" aria-checked="${VPO.c.includes(c)}" class="flex-1 min-w-0 flex items-center gap-2 ${bd} px-3 py-2 text-left ${VPO.c.includes(c) ? on : off}"><span class="w-4">${VPO.c.includes(c) ? '☑' : '☐'}</span><span>${t}</span><span class="ml-auto shrink-0">${inT.filter(x => vpHit([c], x)).length} 題</span></button>${sel('fvp' + c, VP_DIR[c], VPO[c])}</div>`).join('')}</div>
  <p class="text-xs text-slate-400">${VPO.c.length > 1 ? '兩個都勾：兩個條件都要符合。' : VPO.c.length ? '只勾一個：符合這個條件就會出現。' : '都不勾：練過或聽過的全部出現。'}</p>
  <p class="font-semibold">範圍（可以選好幾個）</p>
  <div class="flex flex-wrap gap-1.5">${VP_TYPE.map(([k, t]) => `<button data-vpt="${k}" aria-pressed="${VPO.t.includes(k)}" class="${bd} px-3 py-1.5 ${VPO.t.includes(k) ? on : off}">${VPO.t.includes(k) ? '✓ ' : ''}${t} ${inC.filter(x => x.y === k).length}</button>`).join('')}</div>
  <div class="flex flex-wrap items-center gap-2"><span class="font-semibold">出題順序</span>${sel('fvpo', VP_ORD, VPO.o)}</div>
  <p class="text-xs text-slate-400">目前排法：${vpHow()}</p>
  ${n ? '' : `<p class="text-amber-600 dark:text-amber-400">${why}</p>`}
  <button data-vpgo="1" ${n ? '' : 'disabled'} class="w-full rounded-lg bg-indigo-600 text-white py-2 disabled:opacity-40">開始練習（${n} 題）</button>
  <p class="text-xs text-slate-400">按 ↓ 換下一題，同一輪不會重複。分數和聽的次數照常記錄。${VPLOST ? `另有 ${VPLOST} 筆舊紀錄在目前的資料裡找不到原文，沒有列入。` : ''}</p></div>`;
}
function vpSort(L) { // 先照分數、再照次數（有選才排），都一樣的照「出題順序」。pron.js 練完一輪要重排時也叫這一支
  const P = S.pron || {}, by = (f, d) => { const v = x => (P[x.k] || {})[f] || 0; return (a, b) => (v(a) - v(b)) * (d === '1' ? 1 : -1); };
  L = shuf(L); // sort 會保留同分者原本的先後，所以從最不重要的開始排
  if (VPO.o === 'art') L.sort((a, b) => a.g - b.g); else if (VPO.o === 'az') { const c = new Intl.Collator('en', { numeric: true, ignorePunctuation: true }); L.sort((a, b) => c.compare(a.k, b.k)); }
  if (VPO.pl) L.sort(by('pl', VPO.pl));
  if (VPO.pt) L.sort(by('b', VPO.pt));
  return L;
}
function vpHow() { // 畫面上說明目前的排法
  const nm = (k, L) => (L.find(v => v[0] === VPO[k]) || [])[1], a = ['pt', 'pl'].filter(k => VPO[k]).map(k => (k === 'pt' ? '分數 ' : '次數 ') + nm(k, VP_DIR[k])), o = nm('o', VP_ORD);
  return a.length ? '先照' + a.join('，再照') + '；一樣的照' + o + '。' : o + '。';
}
document.addEventListener('change', e => { const k = { fvpo: 'o', fvppt: 'pt', fvppl: 'pl' }[e.target.id]; if (k) { VPO[k] = e.target.value; vpSave(); paint(); } });
function loadVp() { loadS(); } // 給 pron.js 用：重讀最新紀錄（loadS 是 const，外面叫不到）
function vpGo() {
  loadS(); const L = vpSort(vpPick()); if (!L.length) { paint(); return; }
  try { sessionStorage.setItem('vpQ', JSON.stringify({ back: POP ? 'pop' : 'page', L })); sessionStorage.setItem('vpI', '0'); } catch (e) { alert('題目太多，瀏覽器放不下。請少選一種範圍再試。'); return; }
  uiSave();
  if (POP) window.parent.vpResume(); else vpOpen();
}
function vpClick(d) { // practice.html 的按鈕事件轉過來；處理了回 true
  const flip = (a, k) => a.includes(k) ? a.filter(v => v !== k) : a.concat(k);
  if (d.vpc) VPO.c = flip(VPO.c, d.vpc); else if (d.vpt) VPO.t = flip(VPO.t, d.vpt); else if (d.vpgo) { vpGo(); return true; } else if (d.vpx) { vpClosed(); return true; } else return false;
  vpSave(); paint(); return true;
}
const vpHold = () => { try { return VPF.on || POP && !!window.parent.vpBusy && window.parent.vpBusy(); } catch (e) { return false; } }; // 練習視窗疊在上面時，這一頁先不要一直重算（關掉視窗時 pron.js 會叫 refresh）

/* ---------- 單獨的 practice.html：把發音練習視窗疊在這一頁上 ---------- */
const VPF = { el: null, ok: false, on: false };
function vpOpen() {
  VPF.on = true; document.documentElement.style.overflow = 'hidden'; stopQ();
  if (!(history.state && history.state.vp)) try { history.pushState({ vp: 1 }, ''); } catch (e) {} // 手機的返回鍵＝關視窗，不會離開這一頁
  if (VPF.ok) { VPF.el.style.display = ''; VPF.el.focus(); VPF.el.contentWindow.vpResume(); return; }
  let w = document.getElementById('vp-wait');
  if (!w) { w = document.createElement('div'); w.id = 'vp-wait'; w.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.5)'; w.innerHTML = `<div class="${bd} bg-white dark:bg-slate-900 p-4 text-sm">正在打開練習視窗… <button data-vpx="1" class="ml-3 underline">取消</button></div>`; document.body.appendChild(w); }
  if (VPF.el) VPF.el.remove();
  const f = VPF.el = document.createElement('iframe'); f.src = 'daily.html?vp=1'; f.title = '語音練習'; f.allow = 'microphone; autoplay';
  f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;background:transparent;z-index:99999;visibility:hidden'; document.body.appendChild(f);
}
function vpItems() { return VPALL; } // 給 iframe 用：題庫只讀一次
function vpUnwait() { const w = document.getElementById('vp-wait'); if (w) w.remove(); }
function vpReady(ok) { // iframe 準備好了
  vpUnwait(); if (!VPF.on || !ok) { vpClosed(); return; }
  VPF.ok = true; VPF.el.style.visibility = ''; VPF.el.focus();
}
function vpClosed() { // 視窗關掉（✕、Esc、點外面、返回鍵）
  VPF.on = false; vpUnwait(); document.documentElement.style.overflow = '';
  if (VPF.el) { if (VPF.ok) VPF.el.style.display = 'none'; else { VPF.el.remove(); VPF.el = null; } }
  try { sessionStorage.removeItem('vpQ'); sessionStorage.removeItem('vpI'); } catch (e) {}
  if (history.state && history.state.vp) history.back();
  refresh();
}
window.addEventListener('popstate', () => { if (!VPF.on) return; if (VPF.ok) VPF.el.contentWindow.prClose(); else vpClosed(); });
function vpGoWord(w) { // 在視窗裡選字按「看詳解」
  VPF.on = false; uiSave(); try { sessionStorage.setItem('vocabFromV1', 'practice.html'); } catch (e) {}
  location.href = 'daily.html' + (w ? '#vocab=' + encodeURIComponent(w) : '');
}
function vpAgain() { // practice.html 載入完：練到一半重新載入的，接著做
  if (POP) return; let o = null, re = false; try { o = JSON.parse(sessionStorage.getItem('vpQ') || 'null'); re = (performance.getEntriesByType('navigation')[0] || {}).type === 'reload'; } catch (e) {}
  if (o && re && o.back === 'page') vpOpen(); else if (o) try { sessionStorage.removeItem('vpQ'); sessionStorage.removeItem('vpI'); } catch (e) {}
}
if (!POP) window.csBusy = () => VPF.on; // 練習中，雲端同步不要自動重新載入這一頁
