/* vocabtags.js — TOEIC Daily Coach 的「🏷 單字分類」（維護頁）
   載入順序：audio.js → timing.js → speak.js → notes.js → newwords.js → groups.js → vocabtags.js → tsl.js → daily.js
   依賴（執行時才用到）：daily.js／notes.js 的 esc／card／btn／main／render／cur／DATA／LIB／auCopy／dnToast／dnNav／dnBackBtn／dnInp／dnLine／dnPri／dnSm／dnChip，tsl.js 的 TSL_WORDS

   資料：vocab_tags.json（放在 daily.json 同一個資料夾，要用 http 開網頁；file:// 讀不到）
     { _spec: { topics, ctx, reg, rules, example … }, items: [ { word, topic, ctx[], cross[], reg, cefr, why, review, uk? } ] }（uk＝英式標籤，見 uktags.js）
     · 分類資料與 daily.json 分開：其他網站（例如 Small Talk）只要讀這個檔案，不必依賴 TOEIC 專用的 daily.json
     · 本頁只「讀」這個檔案；寫入一律由 json_merge_合併JSON.py（選「單字分類」）合併 AI 回傳的 *_tags.json
     · 詳解提示詞（notes.js 的 dnPrompt）也會用 vtInline 附上同一份規格，請 AI 順便替「還沒分類」的字分類；json_merge 合併詳解時一起寫進本檔（已分類的不覆蓋）
     · 主題、情境、語域的代碼表與判斷規則都放在 _spec，提示詞從那裡讀；要調整規則只改 vocab_tags.json 的 _spec
   要分類的字：① daily.json 所有詳解（extra_vocab，不含句子）② TSL 清單裡還沒有詳解的字 ③ 文章核心單字裡不在詳解的字
   對外函式：vtGet(單字) → 該字的分類（沒有就 null）、vtTopicName(代碼) */

const VT_CAPS = [30, 60, 100, 150];
const VT = { spec: null, map: new Map(), loaded: false, loading: false, err: '', f: 'todo', src: 'all', topic: '', uk: '', q: '', show: 100, cb: {}, items: null, sig: '' };

const vtKey = s => String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' '); // 與 json_merge_合併JSON.py 的 _nz 同一套：不去重音符號，résumé 與 resume 是兩個字
const vtGet = t => VT.map.get(vtKey(t)) || null;
const vtTopicName = c => (VT.spec && VT.spec.topics && VT.spec.topics[c] && VT.spec.topics[c].zh) || c;
const vtCap = () => { let v = NaN; try { v = parseInt(localStorage.getItem('vtCap')); } catch (e) {} return VT_CAPS.includes(v) ? v : 60; }; // 每批字數：存在這台裝置（分類很輕量，所以和詳解提示詞的上限分開設定）
function vtCapSet(v) { try { localStorage.setItem('vtCap', String(parseInt(v) || 60)); } catch (e) {} render(); }

async function vtLoad(force) {
  if (VT.loading || (VT.loaded && !force)) return;
  VT.loading = true;
  try {
    const r = await fetch('vocab_tags.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    VT.spec = (j && j._spec) || null;
    VT.map = new Map();
    (j && Array.isArray(j.items) ? j.items : []).forEach(e => { if (e && e.word) VT.map.set(vtKey(e.word), e); });
    ukFile(j && j.items);
    VT.err = ''; VT.loaded = true;
  } catch (e) { VT.err = String((e && e.message) || e); VT.loaded = false; }
  VT.loading = false; VT.sig = '';
  if (cur.view === 'vtags') render();
}

/* 要分類的全部詞條（依序：有詳解的 → 核心單字 → TSL 尚無詳解），依資料變動才重算 */
function vtItems() {
  const src = (typeof LIB !== 'undefined' && LIB ? [LIB] : []).concat(DATA);
  const hasTsl = typeof TSL_WORDS !== 'undefined';
  const sig = src.length + ':' + src.reduce((n, x) => n + (x.extra_vocab || []).length + (x.vocab || []).length, 0) + ':' + (hasTsl ? TSL_WORDS.length : 0);
  if (VT.items && VT.sig === sig) return VT.items;
  const m = new Map();
  src.forEach(x => (x.extra_vocab || []).forEach(e => {
    if (!e || !e.text || e.type === 'sentence') return;
    const k = vtKey(e.text); if (!k || m.has(k)) return;
    m.set(k, { k, text: String(e.text).trim(), type: e.type || 'word', pos: e.pos || '', zh: e.zh || '', cefr: e.cefr || '', src: 'detail', e });
  }));
  src.forEach(x => (x.vocab || []).forEach(v => {
    const k = vtKey(v && v.word); if (!k || m.has(k)) return;
    m.set(k, { k, text: String(v.word).trim(), type: /\s/.test(k) ? 'phrase' : 'word', pos: v.pos || '', zh: v.zh || '', cefr: '', src: 'core' });
  }));
  if (hasTsl) TSL_WORDS.forEach((w, i) => {
    const k = vtKey(w); if (!k || m.has(k)) return;
    m.set(k, { k, text: String(w).trim(), type: /\s/.test(k) ? 'phrase' : 'word', pos: '', zh: '', cefr: '', src: 'tsl', rank: i + 1 });
  });
  VT.items = Array.from(m.values()); VT.sig = sig;
  return VT.items;
}
const vtState = o => { const c = VT.map.get(o.k); return !c ? 'todo' : c.review ? 'review' : 'done'; };
function vtCounts() {
  const its = vtItems(), c = { all: its.length, todo: 0, review: 0, done: 0, todoDetail: 0 };
  its.forEach(o => { const s = vtState(o); c[s]++; if (s === 'todo' && o.src === 'detail') c.todoDetail++; });
  return c;
}
function vtList() {
  const q = vtKey(VT.q);
  return vtItems().filter(o => {
    if (VT.f !== 'all' && vtState(o) !== VT.f) return false;
    if (VT.src === 'detail' && o.src !== 'detail') return false;
    if (VT.src === 'nod' && o.src === 'detail') return false;
    if (VT.topic) { const c = VT.map.get(o.k); if (!c || c.topic !== VT.topic) return false; }
    if (VT.uk) { const l = o.e ? ukLevel(o.e) : ukOver(o.k) === true ? 'all' : ''; if (VT.uk === 'any' ? !l : l !== VT.uk) return false; }
    if (q && !o.k.includes(q) && !String(o.zh).includes(VT.q.trim())) return false;
    return true;
  });
}

/* ---------- 給 AI 的提示詞（規格全部來自 vocab_tags.json 的 _spec） ---------- */
function vtWordLine(o) {
  const c = VT.map.get(o.k), pos = o.type === 'phrase' ? 'phr.' : (o.pos || '-');
  const zh = o.zh ? String(o.zh).replace(/\|/g, '／') : (o.src === 'tsl' ? '（尚無詳解，請依多益常見詞義判斷）' : '-');
  return `${o.k} | ${pos} | ${zh} | ${o.cefr || '-'}` + (c ? ` | 目前：${c.topic}${c.why ? '（' + String(c.why).replace(/\|/g, '／') + '）' : ''}` : '');
}
function vtStamp() { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`; }
function vtSpecLines(sp, cefrLine) { // 分類規格＋判斷規則：單字分類與詳解提示詞共用，內容全部來自 _spec
  const T = sp.topics || {}, C = sp.ctx || {}, R = sp.reg || {};
  return [
    `【分類規格】`,
    `1. topic（主題，單選，必填）代碼：`,
    Object.keys(T).map(k => `   ${k}｜${T[k].zh}｜${T[k].en}：${T[k].rule}`).join('\n'),
    `2. ctx（使用情境，可多選 0–3 個）代碼：`,
    Object.keys(C).map(k => `   ${k}｜${C[k].zh}｜${C[k].en}：${C[k].rule}`).join('\n'),
    `3. cross（跨領域，0–3 個）：值用上面 topic 的代碼，不可以和 topic 相同。`,
    `4. reg（語域，單選，必填）代碼：` + Object.keys(R).map(k => `${k}（${R[k].zh}）`).join('、'),
    cefrLine,
    `6. review：true＝待確認；false＝有把握。`,
    `7. why：一句繁體中文，說明判斷依據。`,
    `8. ${UK_RULE}`,
    ``,
    `【判斷規則】`,
    (sp.rules || []).map((r, i) => `${i + 1}. ${r}`).join('\n')
  ];
}
/* 詳解提示詞用：texts 裡還沒分類的字 → { lines：要插進提示詞的分類說明, sample：輸出範本裡的 words 片段 }；都分類過、或沒讀到 vocab_tags.json → null（提示詞和以前一樣） */
function vtInline(texts) {
  const sp = VT.spec; if (!VT.loaded || !sp) return null;
  const todo = Array.from(new Set(texts.map(vtKey))).filter(k => k && !VT.map.has(k)); if (!todo.length) return null;
  const ex = sp.example || {}, k0 = Object.keys(ex)[0];
  return {
    lines: [
      `【單字分類（同一份 JSON 的 "words"）】`,
      `除了詳解，請順便替下面 ${todo.length} 個還沒分類的詞條分類，寫在同一個 JSON 物件最外層的 "words"（和 extra_vocab 並列，不要放進 extra_vocab 裡，也不要另外產生檔案）。`,
      `這份分類給多個英文學習網站共用，所以請依「這個字本身的意思與典型用法」分類，不要只依多益題目或這篇文章的角度。`,
      `要分類的詞條：${todo.map(k => JSON.stringify(k)).join('、')}`,
      ``,
      ...vtSpecLines(sp, `5. cefr：一律填 null，合併程式會自動抄這一筆詳解的 cefr。`),
      `（以上規則說的「清單」就是「要分類的詞條」；詞性與中文釋義以這份詳解的內容為準。）`,
      `"words" 的 key 和該筆詳解的 text 相同（小寫）；每個詞條都要有，不要加其他字。` + (k0 ? `每一筆的格式例：${JSON.stringify(k0)}: ${JSON.stringify({ ...ex[k0], cefr: null })}` : ''),
      ``
    ],
    sample: `, "words": { "（詞條，小寫）": { "topic": "…", "ctx": ["…"], "cross": [], "reg": "…", "cefr": null, "why": "…", "review": false } }`
  };
}
function vtPrompt(its) {
  const sp = VT.spec; if (!sp || !its.length) return '';
  const ex = sp.example || {};
  const fn = `vt${vtStamp()}_tags.json`, redo = its.some(o => VT.map.has(o.k));
  return [
    `你是英文單字分類助手。請依下面的「分類規格」，為【單字清單】裡的每一個詞條標上分類，回傳 JSON。`,
    `這份資料庫會給多個英文學習網站共用（TOEIC 與日常會話等），所以請依「這個字本身的意思與典型用法」分類，不要只依多益題目的角度。`,
    ``,
    ...vtSpecLines(sp, `5. cefr：只能抄清單裡已附的等級；清單沒附（顯示 -）就填 null，不可以自己猜。`),
    ``,
    `【輸出格式】`,
    `只輸出 JSON，放在單一 json 程式碼區塊內，區塊外不要加任何說明文字。key 是清單裡的單字（和清單完全一樣，小寫）。範例：`,
    '```json',
    '{"words":{\n' + Object.keys(ex).map(k => '  ' + JSON.stringify(k) + ': ' + JSON.stringify(ex[k])).join(',\n') + '\n}}',
    '```',
    `輸出前自我檢查：① 清單每個詞條都有回傳，沒有多也沒有少 ② topic、ctx、cross、reg 都是上面列出的代碼 ③ cross 沒有包含 topic ④ 用 AL 的都有 cross；用 UC 的 review 都是 true ⑤ cefr 沒有自己編造 ⑥ 合法 JSON（雙引號、不含註解、不含結尾逗號）。`,
    `輸出後請建議存成檔名：${fn}（放在 json_merge_合併JSON.py 同一個資料夾）。`,
    ``,
    `【單字清單】共 ${its.length} 個。欄位：單字 | 詞性 | 中文釋義 | CEFR（- 表示沒有）` + (redo ? ' | 目前分類（請重新判斷，可維持或修正）' : ''),
    its.map(vtWordLine).join('\n')
  ].join('\n');
}

/* 複製提示詞：同一組清單連按會依序換批；清單變了（例如合併後已分類的字消失）就從第 1 批重來 */
function vtBatch(list) {
  const N = vtCap(), nb = Math.max(1, Math.ceil(list.length / N));
  const sig = [VT.f, VT.src, VT.topic, VT.uk, VT.q, N, list.length, list.length ? list[0].k : '', list.length ? list[list.length - 1].k : ''].join('|');
  const i = VT.cb.sig === sig ? VT.cb.i % nb : 0;
  return { N, nb, i, sig, lo: i * N, hi: Math.min(list.length, i * N + N) };
}
function vtCopy() {
  if (!VT.spec) { dnToast('還沒讀到 vocab_tags.json，無法產生提示詞'); return; }
  const list = vtList(); if (!list.length) return;
  const b = vtBatch(list), part = list.slice(b.lo, b.hi);
  auCopy(vtPrompt(part));
  VT.cb = { sig: b.sig, i: b.i + 1 };
  dnToast(b.nb > 1 ? `已複製第 ${b.i + 1}／${b.nb} 批（${part.length} 個字），貼給 AI；再按一次複製下一批` : `已複製 ${part.length} 個字的提示詞，貼給 AI`);
  render();
}
function vtSet(k, v) { VT[k] = v; VT.show = 100; VT.cb = {}; render(); }
function vtSetUk(v) { if (v && VT.f === 'todo') VT.f = 'all'; vtSet('uk', v); } // 選了英式就從「未分類」切到「全部」，不然清單會是空的
function vtMore() { VT.show += 100; render(); }

/* ---------- 畫面 ---------- */
function vtRow(o) {
  const c = VT.map.get(o.k), st = vtState(o);
  const chip = dnChip, tp = c && VT.spec && VT.spec.topics && VT.spec.topics[c.topic];
  const srcTag = o.src === 'detail' ? '' : `<span class="${chip}" title="還沒有詳解">${o.src === 'tsl' ? 'TSL #' + o.rank : '核心字'}</span>`;
  const cls = !c ? '<span class="text-xs text-slate-400">未分類</span>'
    : `<span class="text-[0.6875rem] font-semibold rounded px-1.5 py-0.5 bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" title="${esc(tp ? tp.en : '')}">${esc(c.topic)} ${esc(tp ? tp.zh : '')}</span>`
    + (c.cross || []).map(x => `<span class="${chip}" title="跨領域">+${esc(x)}</span>`).join('')
    + (c.ctx || []).map(x => `<span class="${chip}">${esc((VT.spec && VT.spec.ctx && VT.spec.ctx[x] && VT.spec.ctx[x].zh) || x)}</span>`).join('')
    + (c.reg && c.reg !== 'neutral' ? `<span class="${chip}">${esc((VT.spec && VT.spec.reg && VT.spec.reg[c.reg] && VT.spec.reg[c.reg].zh) || c.reg)}</span>` : '')
    + (c.cefr ? `<span class="${chip}">${esc(c.cefr)}</span>` : '')
    + (st === 'review' ? '<span class="text-[0.6875rem] font-semibold rounded px-1.5 py-0.5 bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">⚠ 待確認</span>' : '');
  return `<div class="py-2 border-b border-slate-200 dark:border-slate-800">
    <div class="flex flex-wrap items-baseline gap-x-2 gap-y-1"><b class="text-sm">${esc(o.text)}</b><span class="text-xs text-slate-400">${esc(o.type === 'phrase' ? 'phr.' : o.pos)}</span><span class="text-xs text-slate-600 dark:text-slate-300">${esc(o.zh)}</span>${o.e ? ukHead(o.e) : ''}${srcTag}</div>
    <div class="flex flex-wrap items-center gap-1 mt-1">${cls}</div>${c && c.why ? `<p class="text-xs text-slate-500 mt-1">${esc(c.why)}</p>` : ''}</div>`;
}
function vtRender() {
  if (!VT.loaded && !VT.loading && !VT.err) vtLoad();
  const only = mtTodo(); if (only) { if (VT.f !== 'review') VT.f = 'todo'; VT.uk = ''; } // py 開的維護區：只留「未分類」「待確認」
  const cn = vtCounts(), list = vtList(), sm = `${btn} !py-1.5 text-xs`;
  const fb = (k, t, n) => `<button onclick="vtSet('f','${k}')" class="${sm} ${VT.f === k ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}">${t}（${n}）</button>`;
  const topicN = {}; VT.map.forEach(c => { topicN[c.topic] = (topicN[c.topic] || 0) + 1; });
  const tOpts = VT.spec && VT.spec.topics ? Object.keys(VT.spec.topics).map(k => `<option value="${k}" ${VT.topic === k ? 'selected' : ''}>${k} ${esc(VT.spec.topics[k].zh)}（${topicN[k] || 0}）</option>`).join('') : '';
  let h = `<header class="mb-4 flex items-center gap-3">${dnBackBtn()}<h2 class="text-xl md:text-2xl font-bold">🏷 單字分類</h2></header>`;
  if (VT.err) {
    h += `<div class="${card} p-4 mb-4 border-amber-400"><p class="text-sm font-bold text-amber-700 dark:text-amber-300">讀不到 vocab_tags.json（${esc(VT.err)}）</p>
      <p class="text-xs text-slate-500 mt-2 leading-relaxed">請把 <code>vocab_tags.json</code> 放在 daily.json 同一個資料夾，並用 http 開網頁（file:// 讀不到）。第一次也可以先執行 json_merge_合併JSON.py、選「單字分類」，它會自動建立。</p>
      <button onclick="vtLoad(true)" class="${btn} ${dnLine} !py-1.5 text-xs mt-2">重新載入</button></div>`;
  } else if (!VT.loaded) {
    h += `<p class="text-sm text-slate-500">讀取 vocab_tags.json…</p>`;
  }
  const sel = `${dnInp} !py-1 !px-2 text-xs !w-auto`;
  h += `<div class="${card} p-3 mb-3">
    <p class="text-sm">共 <b>${cn.all}</b> 項　<span class="text-emerald-600 dark:text-emerald-400">已分類 <b>${cn.done}</b></span>　<span class="text-amber-600 dark:text-amber-400">待確認 <b>${cn.review}</b></span>　<span class="${cn.todo ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500'}">未分類 <b>${cn.todo}</b></span>（其中有詳解 ${cn.todoDetail}）</p>
    <div class="flex flex-wrap gap-1.5 mt-3">${fb('todo', '未分類', cn.todo)}${fb('review', '待確認', cn.review)}${only ? '' : fb('done', '已分類', cn.done) + fb('all', '全部', cn.all)}</div>
    <div class="flex flex-wrap items-center gap-2 mt-2">
      <select onchange="vtSet('src',this.value)" class="${sel}"><option value="all" ${VT.src === 'all' ? 'selected' : ''}>全部來源</option><option value="detail" ${VT.src === 'detail' ? 'selected' : ''}>已有詳解</option><option value="nod" ${VT.src === 'nod' ? 'selected' : ''}>還沒有詳解（TSL／核心字）</option></select>
      <select onchange="vtSet('topic',this.value)" class="${sel}"><option value="">全部主題</option>${tOpts}</select>
      ${only ? '' : `<select onchange="vtSetUk(this.value)" class="${sel}">${[['', '英式：不限'], ['any', '英式（全部）'], ['all', '整個字是英式'], ['part', '部分意思是英式']].map(([v, t]) => `<option value="${v}" ${VT.uk === v ? 'selected' : ''}>${t}</option>`).join('')}</select>`}
      <input value="${esc(VT.q)}" onchange="vtSet('q',this.value)" placeholder="搜尋單字或中文（Enter）" autocomplete="off" spellcheck="false" class="${dnInp} !py-1 !px-2 text-xs flex-1 min-w-[10rem]">
    </div></div>`;
  h += ukBar();
  const b = vtBatch(list), nxt = list.length ? b : null;
  h += `<div class="${card} p-3 mb-3"><div class="flex flex-wrap items-center gap-2">
    <button onclick="vtCopy()" ${VT.spec && list.length ? '' : 'disabled'} class="${btn} ${dnPri} !py-1.5 text-xs disabled:opacity-40">複製 AI 提示詞（${nxt ? (nxt.nb > 1 ? `第 ${nxt.i + 1}／${nxt.nb} 批・` : '') + (nxt.hi - nxt.lo) + ' 個字' : '0'}）</button>
    <label class="text-xs text-slate-500 flex items-center gap-1.5">每批最多<select onchange="vtCapSet(this.value)" class="${sel}">${VT_CAPS.map(c => `<option value="${c}" ${c === vtCap() ? 'selected' : ''}>${c} 個字</option>`).join('')}</select></label>
    <button onclick="vtLoad(true)" class="${btn} ${dnLine} !py-1.5 text-xs ml-auto">↻ 重新載入 vocab_tags.json</button></div>
    <p class="text-xs text-slate-500 mt-2 leading-relaxed">提示詞會帶入目前篩選出來的字（先篩「未分類」再複製即可）。${VT.loaded ? `vocab_tags.json 已載入 ${VT.map.size} 筆。` : ''}</p></div>`;
  const shown = list.slice(0, VT.show);
  h += `<section class="${card} px-3">${shown.length ? shown.map(vtRow).join('') : `<p class="py-6 text-center text-sm text-slate-500">${VT.f === 'todo' && cn.all ? '沒有符合的未分類字 🎉' : '沒有符合條件的字'}</p>`}</section>`;
  if (list.length > shown.length) h += `<div class="mt-3 text-center"><button onclick="vtMore()" class="${btn} ${dnLine} !py-1.5 text-xs">再顯示 100 項（還有 ${list.length - shown.length}）</button></div>`;
  h += `<p class="mt-4 text-[0.6875rem] text-slate-400 leading-relaxed"><b>流程：</b>① 篩出「未分類」→ 按「複製 AI 提示詞」貼給 AI → ② AI 回傳的 JSON 存成 <code>vt…_tags.json</code>，放在 json_merge_合併JSON.py 同資料夾 → ③ 執行 json_merge_合併JSON.py，上方選「單字分類」，先「模擬合併」確認，再「合併」（寫入 vocab_tags.json，自動備份）→ ④ 回到這裡按「重新載入」，已分類的字就會從「未分類」消失；AI 標了「待確認」的字會列在「待確認」，可以再複製提示詞請 AI 重新判斷。<br><b>新的字通常不用再來這裡做：</b>複製「詳解」提示詞時，還沒分類的字會請 AI 一起分類，合併詳解時就寫進來。<br>分類存在獨立的 vocab_tags.json，不會動 daily.json 的詳解與音檔；其他網站只要讀這個檔案就能用同一套分類。</p>`;
  main.innerHTML = h;
}
