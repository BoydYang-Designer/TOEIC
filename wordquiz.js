/* wordquiz.js — 詳解頁底部的「🧪 單字小測驗」：只考這一個字，成績與「綜合測驗 → 🔤 單字測驗」同步
   載入順序：quiz.js、notes.js 之後（daily.html：…quiz.js → … → hetero.js → pron.js → wordquiz.js）。不改 notes.js。

   同步原理：綜合測驗每一題的紀錄鍵＝文章id|字|面向|雜湊（localStorage 的 toeicQuizV1），題目的 q.w＝這個字的 key。
     這裡從 qzBuild(x) 的題池篩出 q.w === 這個字，作答照樣走 quiz.js 的 qzRecord → 兩邊寫同一份紀錄：
     在這裡考過／答對的題，綜合測驗會當成考過／答對過（影響 新題／錯題／複習 的抽題比例、📊 測驗紀錄、題庫通過率）；反過來也一樣。
   不寫「整回紀錄」（S|…）：單字小測驗只有幾題，寫了會蓋掉整篇文章的「最近一次 xx%／✓ 已通過」。
     quiz.js 以 QZ.wo（這個字的 key）判斷目前是不是單字小測驗：qzNext 不呼叫 qzSaveSession、qzExit 與結果頁的按鈕改回詳解。
   掌握度＝這個字「考過的題」裡最近一次答對的比例；至少考過 8 題且 ≥ 80%（QZ_PASS）顯示「✓ 已掌握」（題庫可能有 40 多題，不要求全部考過）。
   只在「詳解頁、字或片語、這篇文章的 extra_vocab／vocab 能出 ≥ 3 題」時顯示；句型（sentence）不出。 */
const WQ = { n: 8, min: 3, cache: new Map() };

function wqKey(e) { return qzKey(e.lemma || e.text); } // 與 quiz.js qzVocab 的 wk 相同

function wqGroups(x) { // 這一篇的題池依字分組（有快取；詳解資料或 AI 補寫題變了就重建）
  const aid = idOf(x), sig = aid + '|' + (typeof QZ_ITEMS !== 'undefined' ? QZ_ITEMS.length : 0) + '|' + qzExtras(x).length + '|' + (x.vocab || []).length;
  const c = WQ.cache.get(aid); if (c && c.sig === sig) return c.g;
  const g = new Map();
  try { qzBuild(x).forEach(q => { if (!q.w) return; if (!g.has(q.w)) g.set(q.w, []); g.get(q.w).push(q); }); } catch (e) { console.error('wordquiz', e); }
  WQ.cache.set(aid, { sig, g }); return g;
}
const wqUsable = q => !(q.mode === 'sv' && qzNoMic()); // 沒麥克風／勾了不出口說題 → 不算進這個字的題數

function wqStats(x, wk) { // → { n, tried, right, pct }
  qzReload(); const rm = qzRecMap(), L = (wqGroups(x).get(wk) || []).filter(wqUsable);
  let tried = 0, right = 0; L.forEach(q => { const r = rm.get(q.key); if (r) { tried++; if (r.last) right++; } });
  return { n: L.length, tried, right, pct: tried ? Math.round(right / tried * 100) : 0 }; // pct＝考過的題裡，最近一次答對的比例
}

function wqPick(x, wk) { // 重新建題（題目物件每回都用新的），再依 新題／錯題／複習 比例挑 WQ.n 題；同字不設上限
  qzReload();
  const pool = qzBuild(x).filter(q => q.w === wk && wqUsable(q)); if (!pool.length) return [];
  const ctx = { wc: {}, base: new Set(), taken: new Set(), capOf: () => Infinity };
  return qzSecPick(pool, Math.min(WQ.n, pool.length), ctx, qzRecMap());
}

function wqRun(x, wk, t) {
  const qs = wqPick(x, wk); if (!qs.length) { dnToast('這個字沒有可出的題目'); return false; }
  qzStopAudio();
  QZ.x = x; QZ.a = idOf(x); QZ.part = 'word'; QZ.wo = wk; QZ.woT = t || wk; QZ.pool = null;
  QZ.qs = qs; QZ.i = 0; QZ.picked = null; QZ.res = []; QZ.X = null; QZ.skip = 0; QZ.t0 = Date.now(); QZ.st = 'run';
  return true;
}

function wqStart() { // 詳解頁的「開始」
  const D = dnDetailData(); if (!D || !D.e) return;
  if (!wqRun(D.x, wqKey(D.e), D.e.text)) return;
  dnNav('quiz'); // 和 qzOpen 一樣：記住詳解頁，返回時還原
}
function wqAgain() { // 結果頁的「再考一回」：同一個字重新抽題
  if (!QZ.wo || !QZ.x) return;
  if (wqRun(QZ.x, QZ.wo, QZ.woT)) { render(); window.scrollTo({ top: 0 }); }
}
function wqBack() { // 結果頁／離開／全部跳過：回到詳解頁
  qzStopAudio(); QZ.X = null; QZ.wo = null; QZ.woT = ''; QZ.st = 'setup'; QZ.pool = null; up();
}

function wqCardHtml(x, e) {
  const wk = wqKey(e), s = wqStats(x, wk); if (s.n < WQ.min) return '';
  const pass = s.tried >= Math.min(WQ.n, s.n) && s.right / s.tried >= QZ_PASS, k = Math.min(WQ.n, s.n);
  const info = s.tried ? `題庫 ${s.n} 題・已考過 ${s.tried} 題，其中最近答對 ${s.right} 題（${s.pct}%）` : `共 ${s.n} 題，還沒考過`;
  return `<section id="wq-card" data-wq="${esc(wk)}|${s.tried}|${s.right}|${s.n}" class="${card} p-4 md:p-5 mb-3"><h3 class="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">單字小測驗</h3>
    <div class="flex flex-wrap items-center justify-between gap-3"><div class="min-w-0"><div class="font-bold">🧪 這個字學會了嗎？${pass ? ' <span class="text-emerald-600 dark:text-emerald-400 text-sm">✓ 已掌握</span>' : ''}</div>
    <div class="text-xs text-slate-500 mt-0.5">${info}</div>
    <div class="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 mt-2 overflow-hidden w-56 max-w-full"><div class="h-full ${pass ? 'bg-emerald-500' : 'bg-indigo-500'}" style="width:${s.pct}%"></div></div></div>
    <button onclick="wqStart()" class="${btn} ${dnPri}">${s.tried ? '再測一次' : '開始測驗'}（${k} 題）</button></div>
    <p class="text-[0.6875rem] text-slate-400 mt-2">題型同綜合測驗的單字測驗（含聽力、句子與搭配），優先出沒考過與答錯的題；每題成績與綜合測驗同步。</p></section>`;
}

function wqPatch() {
  const root = document.getElementById('detail-text');
  if (typeof cur === 'undefined' || cur.view !== 'detail' || !root) return;
  let D = null; try { D = dnDetailData(); } catch (e) {}
  const old = root.querySelector('#wq-card');
  if (!D || !D.e || !D.x || isLib(D.x) || !D.x.passage || (D.e.type !== 'word' && D.e.type !== 'phrase')) { if (old) old.remove(); return; }
  const wk = wqKey(D.e);
  if (old && String(old.dataset.wq || '').startsWith(wk + '|')) return; // 已經畫好（避免 MutationObserver 重複觸發）
  if (old) old.remove();
  const html = wqCardHtml(D.x, D.e); if (!html) return;
  const tmp = document.createElement("div"); tmp.innerHTML = html; const el = tmp.firstElementChild;
  const last = root.lastElementChild; // 最後一列是「← 返回／回報／音檔修復」按鈕
  if (last && last.querySelector('button[onclick^="up("]')) root.insertBefore(el, last); else root.appendChild(el);
}
(function () {
  let q = 0;
  const run = () => { q = 0; try { wqPatch(); } catch (e) { console.error(e); } };
  const start = () => {
    const m = document.getElementById('main'); if (!m) return;
    new MutationObserver(() => { if (!q) q = requestAnimationFrame(run); }).observe(m, { childList: true, subtree: true });
    run();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
