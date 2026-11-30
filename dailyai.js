/* dailyai.js — Daily 文章頁「🤖 給 AI 的資料」
   要改 Daily 時，進文章頁，依要改的東西挑著給：每一份各有「複製」，也可以勾選後「複製已勾選」一次貼（多份一起貼，每份前面有檔名標題）。
   · 資料：這篇的資料／文稿／翻譯／核心單字／題目／句型／詳解／timing（取自目前載入的 DATA），daily.json 的 _spec，回傳格式說明
   · 程式：daily.js、notes.js … 用 fetch 讀同資料夾的檔案（要用 http 開網頁；用 file:// 開讀不到）
   依賴全域（daily.js／notes.js）：find／cur／idOf／esc／card／btn／dnInp／dnPri／dnSm／dnToast／auCopy／dShow
   載入順序：放在所有腳本最後（daily.html 的 pron.js 後面）。 */

const DAI = { open: false, chk: {}, note: '', cache: {}, spec: undefined, pre: false };
const DAI_DATA = [
  ['d:art', '📝 這篇的基本資料', '這篇的所有欄位（文稿、翻譯、核心單字、題目、句型、level…），不含 timing、語調曲線與詳解。改這篇內容時必給。'],
  ['d:passage', '🅰 英文文稿 passage', '只有英文文稿。改文稿、檢查句子時給。'],
  ['d:zh', '🈶 中文翻譯 zh', '全文中文翻譯（會連同英文文稿一起附上，方便對照）。'],
  ['d:vocab', '🔤 核心單字 vocab', '這篇的核心多益單字（word、ipa、pos、col、zh）。'],
  ['d:questions', '❓ 題目 questions', '這篇的隨堂測驗（題目、選項、答案、解析）。'],
  ['d:pp', '🎤 簡報／常用句型', 'presentation_phrases；這篇沒有就是灰色。'],
  ['d:extra', '📖 詳解 extra_vocab（整篇）', '這篇所有已寫回的詳解，內容很大；只改某個字請用該字詳解頁的「這個字的資料」。'],
  ['d:timing', '⏱ timing（對時資料）', '每句的 start／end／from／to。改文稿後檢查對時時給。'],
  ['d:spec', '📐 daily.json 的 _spec', '欄位格式與生成規則。要新增欄位、改格式、請 AI 產生新文章或詳解時給。'],
  ['d:fmt', '📤 回傳格式（補丁）', '告訴 AI 怎麼回傳 _passage／_fix／_extra，才能用 json_merge.py 合併。請 AI 改東西時一定要給。']
];
const DAI_PROG = [
  ['daily.js', '主程式（存檔 S、頁面切換、讀取 daily.json、文章頁／維護頁）。改頁面流程或資料結構時給。很大。'],
  ['notes.js', '回報、入庫、詳解頁的畫面與資料處理（顯示哪些區塊、🔊 vplay、AI 提示詞）。'],
  ['timing.js', 'timing 檢查與切句規則（splitSentences，和 daily_timestamps.py 一致）。'],
  ['audio.js', '音檔載入與 auCopy 複製（audio/index.json）。'],
  ['speak.js', '語音練習（一句一句）。'],
  ['pron.js', '🎙 發音練習視窗、分數與播放次數、快捷鍵。'],
  ['hetero.js', '同字不同音（名詞／動詞念法不同）：偵測與專屬音檔。'],
  ['newwords.js', '🆕 新單字與補充詳解流程。'],
  ['quiz.js', '🧪 綜合測驗。'],
  ['quizart.js', '綜合測驗的出題與顯示（quiz.js 的輔助）。'],
  ['groups.js', '詳解頁的分組功能（gpBar）。'],
  ['tsl.js', 'TSL 字庫與單字卡。'],
  ['style.css', '共用樣式（按鈕大小、顏色條、行距）。'],
  ['daily.html', 'Daily 頁的外殼（載入哪些腳本）。'],
  ['auto-speech.py', '產生詳解／例句 mp3 的程式（檔名規則、哪些項目要錄音）。改音檔相關時給。'],
  ['json_merge.py', '合併補丁進 daily.json 的程式與驗證規則。若網頁讀不到，請從電腦資料夾自己給。']
];
const DAI_FMT = [
  '【回傳格式：Daily 補丁（用電腦上的 json_merge.py 選「每日文章」合併）】',
  '請直接產生可下載的 JSON 檔案（UTF-8、純 JSON、不要包 markdown 程式碼框）；聊天裡用 2–5 行說明改了什麼、為什麼。沒有問題的欄位或項目一律逐字原樣保留，不要順便潤飾。',
  '',
  '1) 文稿補丁 w{週}d{天}_passage.json：{ "week": W, "day": D, "passage": "（修改後的完整英文文稿）" }',
  '   只能有 week、day、passage、presentation_phrases 這幾個鍵（presentation_phrases 空陣列或不附＝不改）。句子照一般標點切開（. ! ? 後接空格與大寫字母；Mr.、Ms.、Inc. 這類縮寫不算句尾），否則合併會被擋下。我會自己處理 mp3 與 timing。',
  '',
  '2) 修正補丁 w{週}d{天}_fix.json：',
  '{ "week": W, "day": D, "fix": { "zh": "", "vocab": { "upsert": [], "remove": [] }, "extra_vocab": { "upsert": [], "remove": [] }, "questions": [], "presentation_phrases": [], "changes": ["給人看的說明，每項一行"] } }',
  '   · 空字串／空陣列＝不改（所以沒辦法用補丁清空某一項）。',
  '   · zh：有改才回傳「整篇」新翻譯。',
  '   · questions、presentation_phrases：有任何一筆要改，就回傳「整組」（含沒改的，原樣抄回）；題目格式 kind（context／part5）、q、opts（剛好 4 個）、ans（0–3）、why（剛好 4 句，正解那句以「正解：」開頭）。',
  '   · vocab 依 word、extra_vocab 依 text 做 upsert／remove：upsert 放完整的一筆（同一個字會整筆取代），沒改的字不用放；要換字＝舊字放 remove、新字放 upsert；同一個字不能同時在 upsert 與 remove。',
  '   · vocab.upsert 的字必須出現在「目前 daily.json 的文稿」；若同時有文稿補丁，我會先合併 _passage 再合併 _fix，以新文稿為準。vocab 調整後總數維持 3–6 個。',
  '   · changes 只給人看，不會寫進資料。',
  '',
  '3) 詳解補丁 w{週}d{天}_extra.json：{ "week": W, "day": D, "extra_vocab": [ { "text": "（與現有完全相同）", … 完整的一筆 … } ] }',
  '   · 同一個 text 會整筆取代舊的；沒有改的欄位逐字原樣抄回。詳解裡每個單字都要有美式 ipa（片語不用）。',
  '   · 陣列裡每一筆的「順序」（examples、collocations、senses、pos_uses、forms、family、derived、confusable、similar）不可變動，音檔是依第幾筆命名的；要新增就接在最後面。',
  '   · 只想「追加」易混淆、近義、搭配或例句時，改用 confusable_add／similar_add／collocation_add／example_add 的只追加格式（見 _spec）。'
].join('\n');
const DAI_NEED = k => k.indexOf('f:') === 0 || k === 'd:spec';
const daiKB = n => n >= 1024 * 10 ? Math.round(n / 1024) + ' KB' : (n / 1024).toFixed(1) + ' KB';
const daiJ = o => JSON.stringify(o, null, 2);

/* ---------- 讀檔（程式、daily.json 的 _spec）：存在記憶體，重新整理網頁才重讀 ---------- */
function daiLoad(k) {
  if (k === 'd:spec') {
    if (DAI.spec !== undefined) return Promise.resolve();
    return fetch('daily.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw 0; return r.json(); })
      .then(j => { DAI.spec = j && j._spec != null ? daiJ(j._spec) : null; }).catch(() => { DAI.spec = null; });
  }
  const n = k.slice(2); if (n in DAI.cache) return Promise.resolve();
  return fetch(n, { cache: 'no-cache' }).then(r => { if (!r.ok) throw 0; return r.text(); })
    .then(t => { DAI.cache[n] = t.replace(/\r\n/g, '\n'); }).catch(() => { DAI.cache[n] = null; });
}
async function daiPrefetch() { // 開啟面板時，背景把程式檔讀進來，之後按「複製」才能立刻複製（手機瀏覽器要求複製必須緊接在點擊後）
  if (DAI.pre) return; DAI.pre = true;
  for (const k of ['d:spec'].concat(DAI_PROG.map(r => 'f:' + r[0]))) await daiLoad(k);
  const t = document.getElementById('dai-note'); if (!(t && document.activeElement === t)) daiRepaint();
}
const daiHas = k => k === 'd:spec' ? DAI.spec !== undefined : (k.slice(2) in DAI.cache);

/* ---------- 組一份：前面加檔名標題 ---------- */
function daiOne(k, x) {
  const id = idOf(x), blk = (t, body) => `===== ${t} =====\n${body}`;
  if (k.indexOf('f:') === 0) { const n = k.slice(2), t = DAI.cache[n]; return t == null ? null : blk(n, t); }
  switch (k) {
    case 'd:art': { const o = Object.assign({}, x); ['timing', 'prosody', 'extra_vocab'].forEach(f => delete o[f]); return blk(`${id} · 這篇的基本資料（daily.json 的這一筆，不含 timing／prosody／extra_vocab）`, daiJ(o)); }
    case 'd:passage': return blk(`${id} · 英文文稿（daily.json 的 passage）`, String(x.passage || ''));
    case 'd:zh': return blk(`${id} · 中文翻譯（daily.json 的 zh；附英文文稿對照）`, '【英文文稿 passage】\n' + String(x.passage || '') + '\n\n【中文翻譯 zh】\n' + String(x.zh || ''));
    case 'd:vocab': return blk(`${id} · 核心單字（daily.json 的 vocab）`, daiJ(x.vocab || []));
    case 'd:questions': return blk(`${id} · 題目（daily.json 的 questions）`, daiJ(x.questions || []));
    case 'd:pp': return blk(`${id} · 簡報／常用句型（daily.json 的 presentation_phrases）`, daiJ(x.presentation_phrases || []));
    case 'd:extra': return blk(`${id} · 詳解（daily.json 的 extra_vocab，整篇）`, daiJ(x.extra_vocab || []));
    case 'd:timing': return blk(`${id} · timing（daily.json 的 timing）`, daiJ(x.timing || []));
    case 'd:spec': return DAI.spec == null ? null : blk('daily.json 的 _spec', DAI.spec);
    case 'd:fmt': return blk('回傳格式說明', DAI_FMT.replace(/W\b/g, x.week).replace(/\bD\b/g, x.day).replace(/w\{週\}d\{天\}/g, `w${x.week}d${x.day}`));
  }
  return null;
}
const daiHasData = (k, x) => k === 'd:art' || k === 'd:spec' || k === 'd:fmt' || (k === 'd:passage' ? !!x.passage : k === 'd:zh' ? !!x.zh : k === 'd:vocab' ? (x.vocab || []).length : k === 'd:questions' ? (x.questions || []).length : k === 'd:pp' ? (x.presentation_phrases || []).length : k === 'd:extra' ? (x.extra_vocab || []).length : k === 'd:timing' ? (x.timing || []).length : true);

async function daiDo(keys) { // 開頭沒有 await，資料都在記憶體時會在點擊當下立刻複製
  const x = find(cur.w, cur.d); if (!x || !keys.length) return;
  const need = keys.filter(k => DAI_NEED(k) && !daiHas(k)); if (need.length) { dnToast('讀取檔案中…'); await Promise.all(need.map(daiLoad)); }
  const parts = [], bad = [], note = String(DAI.note || '').trim();
  if (note) parts.push('===== 我的需求 =====\n' + note);
  keys.forEach(k => { const t = daiOne(k, x); if (t == null) bad.push(k === 'd:spec' ? 'daily.json 的 _spec' : k.slice(2)); else parts.push(t); });
  if (bad.length) dnToast('讀不到：' + bad.join('、') + '（要用 http 開網頁，檔案要在同資料夾）');
  if (!parts.length || (note && parts.length === 1)) return;
  const text = parts.join('\n\n'); auCopy(text);
  const got = keys.length - bad.length; dnToast(`已複製 ${got} 份（${daiKB(text.length)}），貼給 AI`);
}
function daiCopy(el) { daiDo([el.dataset.k]); }
function daiCopyChk() { const x = find(cur.w, cur.d); daiDo(DAI_DATA.map(r => r[0]).concat(DAI_PROG.map(r => 'f:' + r[0])).filter(k => DAI.chk[k] && (!x || k.indexOf('f:') === 0 || daiHasData(k, x)))); }

/* ---------- 面板 ---------- */
function daiRow(k, title, desc, x) {
  const f = k.indexOf('f:') === 0, n = f ? k.slice(2) : '', ok = f || daiHasData(k, x);
  const c = f ? DAI.cache[n] : null, sz = f ? (c === null ? '<span class="text-rose-500">讀不到</span>' : c !== undefined ? `<span class="text-slate-400">${daiKB(c.length)}</span>` : '') : '';
  return `<div class="flex items-start gap-2 py-2 ${ok ? '' : 'opacity-40'}"><input type="checkbox" class="mt-1 h-4 w-4 shrink-0" data-k="${esc(k)}" ${DAI.chk[k] ? 'checked' : ''} ${ok ? '' : 'disabled'} onchange="daiChk(this)" aria-label="勾選">
    <div class="min-w-0 flex-1"><p class="text-sm font-semibold break-words">${title} ${sz}</p><p class="text-xs text-slate-500 leading-relaxed">${desc}</p></div>
    <button data-k="${esc(k)}" ${ok ? '' : 'disabled'} onclick="daiCopy(this)" class="${dnSm} shrink-0">複製</button></div>`;
}
function daiHtml(x) {
  const nChk = Object.keys(DAI.chk).filter(k => DAI.chk[k]).length;
  let h = `<div id="dai-sec" class="${card} p-3 md:p-4 mb-4 border-indigo-200 dark:border-indigo-900"><button onclick="daiToggle()" class="font-bold text-sm cursor-pointer">${DAI.open ? '▾' : '▸'} 🤖 給 AI 的資料（要改 ${idOf(x)} 時用）</button>`;
  if (DAI.open) {
    h += `<p class="text-xs text-slate-500 mt-2 leading-relaxed">依要改的東西挑著給，按「複製」貼給 AI（多份一起貼，每份前面有檔名標題）。完整的 daily.json 太大，不用整份給，用「這篇的基本資料」；要改某個字的詳解，請到該字詳解頁用「這個字的資料」。</p>
    <div class="mt-3 flex flex-wrap items-center gap-2"><button onclick="daiCopyChk()" ${nChk ? '' : 'disabled'} class="${btn} ${dnPri} !py-1.5 text-xs disabled:opacity-40">複製已勾選（${nChk} 份）</button>${nChk ? `<button onclick="daiClr()" class="${dnSm}">全不選</button>` : ''}</div>
    <label class="block text-xs text-slate-500 mt-3 mb-1" for="dai-note">我要改什麼？（選填，複製時會放在最前面，例如：Q2 選項 B 其實也對、第 3 句翻譯不通順）</label><textarea id="dai-note" rows="2" oninput="DAI.note=this.value" class="${dnInp}">${esc(DAI.note)}</textarea>
    <h4 class="text-xs font-bold text-slate-400 mt-4">資料（改這篇的內容）</h4><div class="divide-y divide-slate-100 dark:divide-slate-800">${DAI_DATA.map(r => daiRow(r[0], r[1], r[2], x)).join('')}</div>
    <h4 class="text-xs font-bold text-slate-400 mt-4">程式（改畫面／功能）</h4><div class="divide-y divide-slate-100 dark:divide-slate-800">${DAI_PROG.map(r => daiRow('f:' + r[0], r[0], r[1], x)).join('')}</div>
    <p class="text-[0.6875rem] text-slate-400 mt-3 leading-relaxed">AI 回傳的 JSON 存成 <code>w${x.week}d${x.day}_passage.json</code>／<code>_fix.json</code>／<code>_extra.json</code>，用電腦上的 json_merge.py 合併進 daily.json（文稿與修正同時有，先合併 _passage），再執行 Scan總表與音檔.py 並重新上傳。程式檔是用網頁讀同資料夾的檔案，要用 http 開啟才讀得到。</p>`;
  }
  return h + '</div>';
}
function daiRepaint() { const x = find(cur.w, cur.d), el = document.getElementById('dai-sec'); if (x && el) el.outerHTML = daiHtml(x); }
function daiToggle() { DAI.open = !DAI.open; daiRepaint(); if (DAI.open) daiPrefetch(); }
function daiChk(el) { DAI.chk[el.dataset.k] = el.checked; daiRepaint(); }
function daiClr() { DAI.chk = {}; daiRepaint(); }

/* ---------- 掛進 Daily 文章頁：接在 notes.js 的 dnAfterDay 後面，把面板插到標題下方 ---------- */
function daiMount() {
  if (cur.view !== 'day') return;
  const x = find(cur.w, cur.d), m = document.getElementById('main'); if (!x || !m) return;
  const old = document.getElementById('dai-sec'); if (old) old.remove();
  const first = m.querySelector('section'); if (!first) return;
  const w = document.createElement('div'); w.innerHTML = daiHtml(x); first.parentNode.insertBefore(w.firstElementChild, first);
  if (DAI.open) daiPrefetch();
}
(function () { const o = dnAfterDay; dnAfterDay = function () { o.apply(this, arguments); try { daiMount(); } catch (e) { console.error(e); } }; })();
