/* levelcheck.js — TOEIC Daily Coach 的「🎚 等級檢查」（單字維護區）
   找出「同一個字，在不同地方標了不同 CEFR 等級」的字，產生提示詞請 AI 決定統一的等級。
   載入順序：vocabtags.js 之後、daily.js 之前。依賴（執行時才用到）：daily.js／notes.js 的 esc／card／btn／main／render／DATA／idOf／dnBackBtn／dnPri／dnLine／dnChip／dnToast／auCopy／DN_LV_BLOCKS。

   資料：直接從 daily.json（DATA）算，不另存。詞條本身的 cefr，加上 derived／family／confusable／similar／collocations 每一項的 cefr。
   判斷：只比「同一個字、同一個意思」。hike 的「健行」和「（價格）大幅上漲」本來就該不同級，不算不一致。
         意思相同＝中文有共同的詞（椅子／椅子、主席）；兩邊都有標詞性而且不同時不比；動詞用法（發揮功能、用膠水黏）和名詞（功能、膠水）也不比。
         中文看起來重疊、其實意思不同的，記在 LC_APART。json_merge_合併JSON.py（lv_gap）用同一套規則：合併新詳解時會自動沿用題庫的等級；check_daily_檢查題庫.py 也用那一份。
   AI 回傳：{"levels":[{"word","cefr","by_zh"?}]}，存成 w0d1_levels_….json → json_merge（每日文章）會自動改到全題庫每一處，只改 cefr。 */
const LC = { gap: 2, q: '', n: 30, show: 60, cb: {}, sig: null, all: [] };
const LC_STEP = { A1: 0, A2: 2, 'A2+': 3, B1: 4, 'B1+': 5, B2: 6, 'B2+': 7, C1: 8, C2: 10 };
const lcPos = p => { const m = /^[a-z]+/.exec(String(p || '').trim().toLowerCase()), k = m ? m[0] : ''; return { vt: 'v', vi: 'v', verb: 'v', noun: 'n', adjective: 'adj', adverb: 'adv' }[k] || k; };
const lcKey = t => String(t || '').trim().toLowerCase().replace(/\s+/g, ' ');

/* 全題庫每一處等級：Map(字 → [{ c, pos, p（原詞性）, zh, at（哪個詞條）, qid }]) */
function lcSpots() {
  const M = new Map(), add = (t, o, at, qid) => { const k = lcKey(t); if (!k || !(o.cefr in LC_STEP)) return; if (!M.has(k)) M.set(k, []); M.get(k).push({ c: o.cefr, pos: lcPos(o.pos), p: o.pos || '', zh: o.zh || '', ap: (LC_APART[k] || []).includes(String(o.zh || '').trim()) ? o.zh : '', at, qid }); };
  const xs = DATA.concat(typeof LIB === 'object' && LIB && !DATA.includes(LIB) ? [LIB] : []);
  xs.forEach(x => (x.extra_vocab || []).forEach(e => {
    if (!e || !e.text) return; const qid = idOf(x); add(e.text, e, e.text, qid);
    DN_LV_BLOCKS.forEach(([blk, ks]) => (Array.isArray(e[blk]) ? e[blk] : []).forEach(o => { if (!o || typeof o !== 'object') return; const f = ks.find(k => o[k]); if (f) add(o[f], o, e.text, qid); }));
  }));
  return M;
}
/* 中文意思 → 詞的清單：去掉括號說明，用頓號／分號切開，去掉字尾的「的／地」 */
const lcMean = zh => String(zh || '').replace(/（[^）]*）|\([^)]*\)|〔[^〕]*〕/g, '').split(/[、；;，,／\/\s]+/).map(s => s.replace(/[的地…]+$/, '')).filter(Boolean);
/* 刻意分開標等級的用法：字 → 中文（照抄）。改這裡時，json_merge_合併JSON.py 的 LV_APART 要一起改 */
const LC_APART = { notice: ['通知（如離職預告）'] };
const LC_VERB = /^(用|使|使感|發揮|開立)$/; // 長的詞只是在前面多了這些字＝動詞用法，和名詞不算同一個意思
const lcIn = (l, s) => { const i = l.indexOf(s); return i >= 0 && !LC_VERB.test(l.slice(0, i)); };
const lcWord = (x, y) => x === y || (x.length > 1 && y.length > 1 && (x.length > y.length ? lcIn(x, y) : lcIn(y, x)));
const lcSame = (a, b) => !(a.pos && b.pos && a.pos !== b.pos) && (a.ap || '') === (b.ap || '') && (!a.m.length && !b.m.length || a.m.some(x => b.m.some(y => lcWord(x, y))));
/* 一個字的不一致程度（0＝一致；2＝差一級，例如 B1 和 B2）。
   同時含兩種意思的項目（capital「資本、首都」）只要符合其中一種意思的等級就算一致。 */
function lcGap(ss) {
  ss.forEach(s => { if (!s.m) s.m = lcMean(s.zh); });
  const d = (a, b) => Math.abs(LC_STEP[a.c] - LC_STEP[b.c]), nb = ss.map(a => ss.filter(b => b !== a && lcSame(a, b)));
  const mix = ss.map((a, i) => nb[i].some(b => nb[i].some(c => b !== c && !lcSame(b, c)))); let g = 0;
  ss.forEach((a, i) => {
    if (mix[i]) { if (nb[i].length) g = Math.max(g, Math.min(...nb[i].map(b => d(a, b)))); }
    else nb[i].forEach(b => { if (!mix[ss.indexOf(b)]) g = Math.max(g, d(a, b)); });
  });
  return g;
}
function lcAll() {
  const sig = DATA.length + '|' + DATA.reduce((n, x) => n + (x.extra_vocab || []).length, 0);
  if (LC.sig === sig) return LC.all;
  const out = []; lcSpots().forEach((ss, k) => { if (ss.length < 2) return; const gap = lcGap(ss); if (gap) out.push({ k, ss, gap }); });
  LC.sig = sig; return LC.all = out.sort((a, b) => b.gap - a.gap || a.k.localeCompare(b.k));
}
const lcCounts = () => { const a = lcAll(); return { todo: a.filter(o => o.gap >= 2).length, all: a.length }; };
const lcList = () => { const q = lcKey(LC.q); return lcAll().filter(o => o.gap >= LC.gap && (!q || o.k.includes(q))); };
/* 依中文意思分組 → [{ zh, p, n, cs:[[等級, 處數]…], at }] */
function lcRows(o) {
  const m = new Map(); o.ss.forEach(s => { const k = String(s.zh).trim(); if (!m.has(k)) m.set(k, { zh: k, p: '', n: 0, c: {}, at: [] }); const r = m.get(k); r.n++; r.p = r.p || s.p; r.c[s.c] = (r.c[s.c] || 0) + 1; if (r.at.length < 3 && !r.at.includes(s.at)) r.at.push(s.at); });
  return [...m.values()].map(r => ({ ...r, cs: Object.entries(r.c).sort((a, b) => LC_STEP[a[0]] - LC_STEP[b[0]]) })).sort((a, b) => b.n - a.n);
}
function lcFile() { const d = new Date(), z = n => String(n).padStart(2, '0'); return `w0d1_levels_${z(d.getMonth() + 1)}${z(d.getDate())}${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}.json`; }
function lcPrompt(its) {
  return [
    '你是 TOEIC 英語教材編輯。下面每個單字／片語，在我的題庫裡不同地方標了不同的 CEFR 等級。請替每一個決定正確的等級。',
    '',
    '【規則】',
    '- 等級只能是：A1、A2、A2+、B1、B1+、B2、B2+、C1、C2。',
    '- 依這個字或片語「在清單所列的意思下」的實際難度判斷，以公開的 CEFR 分級（English Vocabulary Profile、Oxford 3000/5000）為參考；沒有把握或查不到才自行判斷。',
    '- 不要用「哪個等級比較多」投票，也不要取平均；清單裡的等級本身可能是錯的。',
    '- 意思相同（中文只是寫法不同）→ 一定要同一個等級，只寫 cefr。',
    '- 怎樣算「意思相同」：兩行的中文只要有一個詞相同或互相包含（盤子／厚金屬板、盤子），就算相同，必須同一個等級，不可以用 by_zh 分開；括號裡的說明不算差別。兩行都標了詞性而且不同（n.／v.）時，才可以不同級。',
    '- 一行同時寫了幾個意思（資本、首都），而且那些意思在別行分開標了不同等級時，這一行跟其中一個意思同級就好。',
    '- 中文完全沒有重疊、常用程度也不同 → cefr 寫最常用意思的等級，其他意思用 by_zh 另外標。例：hike「健行」A2+、「（價格、利率）大幅上漲」C1。',
    '- by_zh 的鍵要「一字不差」照抄清單的中文（包含括號和標點）。跟 cefr 同級的意思不用寫進 by_zh。',
    '- 清單裡的每一個字都要回傳，word 照抄清單（小寫），不可漏、不可多、不可改字。',
    '',
    `【清單】共 ${its.length} 個。每行一種中文意思，後面是目前的等級×處數`,
    its.map((o, i) => `${i + 1}. ${o.k}\n` + lcRows(o).map(r => `   - ${r.zh || '（沒有中文）'}｜${r.p ? r.p + ' ' : ''}${r.cs.map(([c, n]) => c + '×' + n).join('、')}`).join('\n')).join('\n'),
    '',
    '【輸出格式】',
    `只輸出一個 json 程式碼區塊，區塊外只寫一行「請存成 ${lcFile()}」。範例（只示範格式）：`,
    '```json',
    '{"levels":[{"word":"arrive","cefr":"A1"},{"word":"hike","cefr":"A2+","by_zh":{"（價格、利率）大幅上漲":"C1"}}]}',
    '```'
  ].join('\n');
}
/* 連按依序換批；清單變了（合併後字變少、換篩選）就從第 1 批重來 */
function lcBatch(list) {
  const nb = Math.max(1, Math.ceil(list.length / LC.n)), sig = [LC.gap, LC.q, LC.n, list.length].join('|'), i = LC.cb.sig === sig ? LC.cb.i % nb : 0;
  return { nb, i, sig, lo: i * LC.n, hi: Math.min(list.length, (i + 1) * LC.n) };
}
function lcCopy() {
  const list = lcList(); if (!list.length) return;
  const b = lcBatch(list); auCopy(lcPrompt(list.slice(b.lo, b.hi))); LC.cb = { sig: b.sig, i: b.i + 1 };
  dnToast(b.nb > 1 ? `已複製第 ${b.i + 1}／${b.nb} 批（${b.hi - b.lo} 個字），貼給 AI；再按一次複製下一批` : `已複製 ${b.hi - b.lo} 個字的提示詞，貼給 AI`);
  render();
}
function lcSet(k, v) { LC[k] = v; LC.show = 60; LC.cb = {}; render(); }
function lcRow(o) {
  return `<div class="py-2 border-b border-slate-200 dark:border-slate-800"><div class="flex flex-wrap items-baseline gap-x-2"><b class="text-sm">${esc(o.k)}</b><span class="text-xs text-slate-400">${o.ss.length} 處</span></div>`
    + lcRows(o).map(r => `<div class="text-xs mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">${r.cs.map(([c, n]) => `<span class="${dnChip}">${c}${n > 1 ? '×' + n : ''}</span>`).join('')}<span class="text-slate-600 dark:text-slate-300">${esc(r.zh || '（沒有中文）')}</span>${r.p ? `<span class="text-slate-500">${esc(r.p)}</span>` : ''}<span class="text-slate-400">在「${r.at.map(esc).join('」「')}」${r.n > r.at.length ? '等' : ''}</span></div>`).join('') + '</div>';
}
function lcRender() {
  const all = lcAll(), list = lcList(), b = lcBatch(list), sm = `${btn} !py-1.5 text-xs`, sel = `${dnInp} !py-1 !px-2 text-xs !w-auto`;
  const fb = (g, t) => `<button onclick="lcSet('gap',${g})" class="${sm} ${LC.gap === g ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}">${t}（${all.filter(o => o.gap >= g).length}）</button>`;
  main.innerHTML = `<header class="mb-4 flex items-center justify-between gap-2"><h2 class="text-xl md:text-2xl font-bold">🎚 等級檢查</h2>${dnBackBtn()}</header>
    <div class="${card} p-3 mb-3"><p class="text-sm leading-relaxed">同一個字、同一個意思，在不同地方標了不同的 CEFR 等級。請 AI 決定正確的等級，合併後全題庫一次改好（只改等級，不影響詳解和音檔）。意思不同而等級不同的字不會列出來。</p>
      <div class="flex flex-wrap items-center gap-1.5 mt-3">${fb(2, '差一級以上')}${fb(1, '全部不一致')}
      <input value="${esc(LC.q)}" onchange="lcSet('q',this.value)" placeholder="搜尋單字（Enter）" autocomplete="off" spellcheck="false" class="${dnInp} !py-1 !px-2 text-xs flex-1 min-w-[10rem]"></div></div>
    <div class="${card} p-3 mb-3 flex flex-wrap items-center gap-2"><button onclick="lcCopy()" ${list.length ? '' : 'disabled'} class="${btn} ${dnPri} !py-1.5 text-xs disabled:opacity-40">複製 AI 提示詞（${b.nb > 1 ? `第 ${b.i + 1}／${b.nb} 批・` : ''}${b.hi - b.lo} 個字）</button>
      <label class="text-xs text-slate-500 flex items-center gap-1.5">每批<select onchange="lcSet('n',+this.value)" class="${sel}">${[20, 30, 50, 100].map(c => `<option value="${c}" ${c === LC.n ? 'selected' : ''}>${c} 個字</option>`).join('')}</select></label></div>
    <section class="${card} px-3">${list.length ? list.slice(0, LC.show).map(lcRow).join('') : `<p class="py-6 text-center text-sm text-slate-500">${LC.q ? '沒有符合的字' : '等級都一致 🎉'}</p>`}</section>
    ${list.length > LC.show ? `<div class="mt-3 text-center"><button onclick="LC.show+=100;render()" class="${btn} ${dnLine} !py-1.5 text-xs">再顯示 100 項（還有 ${list.length - LC.show}）</button></div>` : ''}
    <p class="mt-4 text-[0.6875rem] text-slate-400 leading-relaxed"><b>流程：</b>① 複製 AI 提示詞貼給 AI → ② 複製 AI 的回覆，在 maint_單字維護區.py 按「貼上 AI 回覆並存檔」（或自己存成 <code>w0d1_levels_….json</code>，放在 daily.json 同資料夾）→ ③ 用 json_merge_合併JSON.py 選「每日文章」合併 → ④ 重新整理，改好的字會從清單消失。</p>`;
}
