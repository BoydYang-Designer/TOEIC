/* dailyai.js — Daily 文章頁「🤖 給 AI 的檔案」
   一鍵下載（或手機上直接分享）要給 AI 的「檔案」，不是複製文字。
   · 程式檔與 daily.json：用 fetch 讀同資料夾的檔案（要用 http 開網頁；用 file:// 開讀不到）
   · 「這一篇的 JSON」（@article）：從 daily.json 只取目前這篇（含 _spec 規格），檔名 w{週}d{天}.json，比整份 daily.json 小很多
   · 「AI prompts 維護更新」分頁：顯示這篇目前的狀態（單字等級還缺多少），並複製「補評 CEFR 等級」的提示詞（notes.js 的 dnLevelPrompt，分批）
   · 「🔗 請 AI 選延伸單字」分頁：複製文章＋文章單字的詳解重點，AI 只回單字清單（w1d1_ext.json），合併後由 daily.js extPull 放進「🔗 詳解延伸」
   · 「我的需求」有填的話，會一起附上一個「我的需求.txt」
   · 多個檔案：逐一下載（瀏覽器第一次可能問「允許下載多個檔案」，請按允許）；手機可用「分享」一次送出
   依賴全域（daily.js／notes.js）：find／cur／idOf／esc／card／btn／dnInp／dnPri／dnSm／dnToast
   載入順序：放在所有腳本最後（daily.html 的 pron.js 後面）。 */

const DAI = { open: false, tab: 'files', chk: {}, note: '', blobs: {}, pre: false, busy: false };
const DAI_ART = '@article'; // 特殊項目：只含目前這一篇的 JSON（檔名依目前文章，如 w1d1.json）
const DAI_FILES = [
  [DAI_ART, '只有「目前這一篇」的資料（含 _spec 規格），檔名會是這篇的編號，例如 w1d1.json。改這篇的詳解、翻譯、題目時給這個就夠，比整份 daily.json 小很多。'],
  ['dailydata.js', '讀題庫 daily.json：問有沒有新版、存在這台裝置、下載進度與重試（djGet）。'],
  ['daily.js', '主程式（存檔、頁面切換、讀取 daily.json、文章頁／維護頁；文章頁「📄 本篇文章／🔗 詳解延伸」的入庫分類在 dyLibItems）。改頁面流程或資料結構時給。很大。'],
  ['ux.js', '使用體驗：載入進度、考題延後載入（qzEnsure）、單字小卡片、手機縮成一排、重新整理留在原文章、電腦上一頁、鎖定畫面控制。'],
  ['playlist.js', '文章頁播什麼、播完怎樣（文章／全部、停止／繼續），以及「全部」的單字詳解連續播放（精簡／詳細）。'],
  ['notes.js', '回報、入庫、選字面板（圈選後跳出的入庫列 dnBar）、詳解頁的畫面與資料處理（顯示哪些區塊、🔊 vplay、AI 提示詞）。'],
  ['timing.js', 'timing 檢查與切句規則（splitSentences，和 daily_timestamps_文章對時.py 一致）。'],
  ['audio.js', '音檔載入與 auCopy 複製（audio/index.json）。'],
  ['clip.js', '單字的「文章那一句」直接播文章 mp3 的那一段（資料在 audio/daily/clips.json，由 clips_文章片段清單.py 產生）。'],
  ['speak.js', '語音練習（一句一句）。'],
  ['sentcut.js', '長句分段：播放和跟讀時把超過 16 個字的句子切成小段（切點規則、套用哪幾本、開關、小段的跟讀紀錄）。'],
  ['speechmatch.js', '語音辨識結果與目標句的比對（依檔名推測，用途請自行確認）。'],
  ['pron.js', '🎙 發音練習視窗、分數與播放次數、快捷鍵。'],
  ['newwords.js', '🆕 新單字與補充詳解流程。'],
  ['quiz.js', '🧪 綜合測驗＋單字小測驗：題目來源標記（q.org：電腦題／AI 題／深入詳解題）、小測驗題庫來源（wqPick／wqWordPool／wqArtPlan）、詳解考點 cov（qzCovPoints／qzCovStat）、給 AI 的出題提示詞（qzWordBankPrompt）。'],
  ['quizart.js', '綜合測驗的出題與顯示（quiz.js 的輔助）。'],
  ['groups.js', '詳解頁的分組功能（gpBar）。'],
  ['deep.js', '深入詳解：選字面板的「加到深入詳解」與深入詳解頁；也提供深入詳解的練習題（dpQuizItems，來源＝深入詳解題）和給出題提示詞用的 dpWordRecs。資料在 word_deep.json。'],
  ['uktags.js', '「英式」標籤：判斷、修改視窗、複製給電腦（語音工具的 is_uk 用同一套規則）。'],
  ['vocabtags.js', '單字標籤（依檔名推測，用途請自行確認）。'],
  ['levelcheck.js', '🎚 等級檢查：找出同一個字等級不一致，產生提示詞。'],
  ['tsl.js', 'TSL 字庫與單字卡。'],
  ['style.css', '共用樣式（按鈕大小、顏色條、行距、選字面板 #dn-bar 的版面與配色）。'],
  ['daily.html', 'Daily 頁的外殼（載入哪些腳本、各檔的版本參數 ?v=）。'],
  ['cloud-sync.js', '雲端同步：localStorage 鍵名以 toeic 開頭的資料會自動同步。'],
  ['tw-check.js', '（依檔名推測，用途請自行確認）。'],
  ['auto_speech_產生語音mp3.py', '產生詳解／例句 mp3 的程式（檔名規則、哪些項目要錄音）。'],
  ['scan_audio_更新音檔索引.py', '掃描音檔與詳解狀態，產生 audio/index.json、vocab_index.json（index.html 總覽頁的資料來源）。若網頁讀不到，請從電腦資料夾自己給。'],
  ['json_merge_合併JSON.py', '合併補丁進 daily.json 的程式與驗證規則（含「綜合測驗題」合併 quiz_items.json：cov 考點驗證、retired 淘汰題、字庫 w0d1）。若網頁讀不到，請從電腦資料夾自己給。'],
  ['quiz_items.json', 'AI 題庫（AI 補寫的選擇題；欄位含 cov 考點、retired 淘汰標記；這裡的題一律是 AI 題）。改 AI 題或更新題庫時給；題目會越來越多，檔案會變大。'],
  ['word_deep.json', '深入詳解資料（文法、用法、比較、短文，和它自己附的練習題）。出題或更新 AI 題庫時，AI 要對照它。'],
  ['daily.json', '完整題庫（含 _spec 規格、所有文章與詳解）。非常大，只在需要整份資料時才給。']
];
/* 常用組合：一鍵勾好要給的檔案 */
const DAI_SETS = [
  ['改文章頁畫面', ['daily.js', 'notes.js', 'style.css', 'daily.html']],
  ['改語音／發音', ['speak.js', 'pron.js', 'speechmatch.js', 'audio.js', 'timing.js']],
  ['改詳解／入庫', ['notes.js', 'newwords.js', 'daily.js', 'style.css', 'groups.js', 'deep.js', 'json_merge_合併JSON.py']],
  ['改這篇的資料', [DAI_ART, 'notes.js', 'json_merge_合併JSON.py']],
  ['改綜合測驗', ['quiz.js', 'quizart.js', 'daily.js', 'notes.js', 'deep.js', 'json_merge_合併JSON.py']],
  ['改 AI 題庫／考點', [DAI_ART, 'quiz.js', 'deep.js', 'notes.js', 'json_merge_合併JSON.py', 'quiz_items.json', 'word_deep.json']],
  ['改音檔／合併', ['auto_speech_產生語音mp3.py', 'scan_audio_更新音檔索引.py', 'json_merge_合併JSON.py', 'audio.js']]
];
const DAI_BIG = { 'daily.json': 1, [DAI_ART]: 1 }; // 不預先讀取（太大），按下載時才讀
const daiKB = n => n >= 1024 * 1024 ? (n / 1048576).toFixed(1) + ' MB' : n >= 10240 ? Math.round(n / 1024) + ' KB' : (n / 1024).toFixed(1) + ' KB';
const daiType = n => /\.json$/.test(n) ? 'application/json' : /\.html$/.test(n) ? 'text/html' : 'text/plain';
const daiArtId = () => { const x = find(cur.w, cur.d); return x ? idOf(x) : ''; };
const daiName = n => n === DAI_ART ? (daiArtId() ? daiArtId() + '.json' : '這一篇.json') : n;
const daiSel = () => DAI_FILES.map(r => r[0]).filter(n => DAI.chk[n]);

/* ---------- 讀檔：存成 Blob 放在記憶體，重新整理網頁才重讀 ---------- */
/* 這一篇的 JSON：讀 daily.json（不快取整份），只留目前這篇；若是 { _spec, items } 就一併保留 _spec */
async function daiBuildArt() {
  const x = find(cur.w, cur.d); if (!x) throw 0;
  const j = await djGet(), hit = itemsOf(j).filter(a => a.week == x.week && a.day == x.day); if (!hit.length) throw 0;
  const o = Array.isArray(j) ? hit : { _spec: j._spec, items: hit };
  return new Blob([JSON.stringify(o, null, 2)], { type: 'application/json' });
}
function daiLoad(n) {
  if (n === DAI_ART) { // 每次依目前文章重建（換篇後不會拿到舊的）
    const id = daiArtId(); if (DAI.artId === id && DAI.blobs[DAI_ART]) return Promise.resolve();
    DAI.artId = id; return daiBuildArt().then(b => { DAI.blobs[DAI_ART] = b; }).catch(() => { DAI.blobs[DAI_ART] = null; });
  }
  if (n in DAI.blobs) return Promise.resolve();
  return fetch(n, { cache: 'no-cache' }).then(r => { if (!r.ok) throw 0; return r.blob(); })
    .then(b => { DAI.blobs[n] = new Blob([b], { type: daiType(n) }); }).catch(() => { DAI.blobs[n] = null; });
}
async function daiPrefetch() { // 開啟面板時背景預先讀入，之後按「下載／分享」才不用等
  if (DAI.pre) return; DAI.pre = true;
  for (const r of DAI_FILES) if (!DAI_BIG[r[0]]) await daiLoad(r[0]);
  const t = document.getElementById('dai-note'); if (!(t && document.activeElement === t)) daiRepaint();
}
const daiNoteBlob = () => { const s = String(DAI.note || '').trim(); return s ? new Blob([s + '\n'], { type: 'text/plain' }) : null; };

/* ---------- 取得要給的檔案：[{ name, blob }]；讀不到的回報 ---------- */
async function daiGather(names) {
  const need = names.filter(n => n === DAI_ART || !(n in DAI.blobs));
  if (need.length) { dnToast('讀取檔案中…'); await Promise.all(need.map(daiLoad)); }
  const files = [], bad = [], nb = daiNoteBlob();
  if (nb) files.push({ name: '我的需求.txt', blob: nb });
  names.forEach(n => { if (DAI.blobs[n]) files.push({ name: daiName(n), blob: DAI.blobs[n] }); else bad.push(daiName(n)); });
  if (bad.length) dnToast('讀不到：' + bad.join('、') + '（要用 http 開網頁，檔案要在同資料夾）');
  return { files, bad, hasNote: !!nb };
}
function daiSave(name, blob) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
async function daiDownload(names) {
  if (DAI.busy || !names.length) return; DAI.busy = true;
  try {
    const { files, bad, hasNote } = await daiGather(names), n = files.length - (hasNote ? 1 : 0);
    if (!n) return;
    for (let i = 0; i < files.length; i++) { daiSave(files[i].name, files[i].blob); if (i < files.length - 1) await new Promise(r => setTimeout(r, 450)); }
    dnToast(`已下載 ${files.length} 個檔案${bad.length ? '（' + bad.length + ' 個讀不到）' : ''}，到 AI 對話裡上傳`);
  } finally { DAI.busy = false; }
}
async function daiShare(names) { // 手機：直接用系統分享把檔案丟給 AI App；不支援就退回下載
  if (DAI.busy || !names.length) return; DAI.busy = true;
  try {
    const { files } = await daiGather(names); if (!files.length) return;
    const fs = files.map(f => new File([f.blob], f.name, { type: f.blob.type || 'text/plain' }));
    if (navigator.canShare && navigator.canShare({ files: fs })) { try { await navigator.share({ files: fs }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    dnToast('這個瀏覽器不能分享檔案，改為下載');
    for (let i = 0; i < files.length; i++) { daiSave(files[i].name, files[i].blob); await new Promise(r => setTimeout(r, 450)); }
  } finally { DAI.busy = false; }
}
const daiCanShare = () => !!(navigator.canShare && navigator.share && typeof File === 'function');
function daiOne(el, share) { const n = el.dataset.k; return share ? daiShare([n]) : daiDownload([n]); }
function daiAll(share) { const s = daiSel(); return share ? daiShare(s) : daiDownload(s); }

/* ---------- 面板 ---------- */
function daiRow(n, desc) {
  const b = DAI.blobs[n], sz = b === null ? '<span class="text-rose-500">讀不到</span>' : b ? `<span class="text-slate-400">${daiKB(b.size)}</span>` : n === DAI_ART ? '<span class="text-slate-400">只有這一篇</span>' : DAI_BIG[n] ? '<span class="text-slate-400">很大</span>' : '';
  return `<div class="flex items-start gap-2 py-2"><input type="checkbox" class="mt-1 h-4 w-4 shrink-0" data-k="${esc(n)}" ${DAI.chk[n] ? 'checked' : ''} onchange="daiChk(this)" aria-label="勾選 ${esc(daiName(n))}">
    <div class="min-w-0 flex-1"><p class="text-sm font-semibold break-words">${esc(daiName(n))} ${sz}</p><p class="text-xs text-slate-500 leading-relaxed">${desc}</p></div>
    <button data-k="${esc(n)}" onclick="daiOne(this,false)" class="${dnSm} shrink-0">下載</button></div>`;
}
function daiHtml(x) {
  const s = daiSel(), nChk = s.length;
  let h = `<div id="dai-sec" class="${card} p-3 md:p-4 mb-4 border-indigo-200 dark:border-indigo-900"><button onclick="daiToggle()" class="font-bold text-sm cursor-pointer">${DAI.open ? '▾' : '▸'} 🤖 給 AI 的檔案（要改程式時用）</button>`;
  if (DAI.open) {
    h += `<div class="mt-2 flex flex-wrap gap-2">${[['files', '📁 檔案'], ['ext', '🔗 請 AI 選延伸單字' + (daiExtUpd(x).length ? '（可再選）' : '')], ['maint', '🛠 AI prompts 維護更新']].map(([k, lb]) => `<button onclick="daiTab('${k}')" class="${DAI.tab === k ? btn + ' ' + dnPri + ' !py-1.5 text-xs' : dnSm}">${lb}</button>`).join('')}</div>`;
    if (DAI.tab === 'ext') return h + daiExtHtml(x) + '</div>';
    if (DAI.tab === 'maint') return h + daiMaintHtml(x) + '</div>';
    h += `<p class="text-xs text-slate-500 mt-2 leading-relaxed">勾選要給 AI 的檔案，按「下載」得到檔案，再到 AI 對話裡上傳（手機可按「分享」直接送出）。要改哪一類，可先點下面的常用組合。</p>
    <div class="mt-3 flex flex-wrap items-center gap-2">${DAI_SETS.map((r, i) => `<button onclick="daiSet(${i})" class="${dnSm}">${esc(r[0])}</button>`).join('')}</div>
    <div class="mt-3 flex flex-wrap items-center gap-2"><button onclick="daiAll(false)" ${nChk ? '' : 'disabled'} class="${btn} ${dnPri} !py-1.5 text-xs disabled:opacity-40">下載已勾選（${nChk} 個檔案）</button>${daiCanShare() ? `<button onclick="daiAll(true)" ${nChk ? '' : 'disabled'} class="${btn} ${dnLine} !py-1.5 text-xs disabled:opacity-40">分享已勾選</button>` : ''}${nChk ? `<button onclick="daiClr()" class="${dnSm}">全不選</button>` : ''}</div>
    <label class="block text-xs text-slate-500 mt-3 mb-1" for="dai-note">我要改什麼？（選填；有填會一起附上「我的需求.txt」）</label><textarea id="dai-note" rows="2" oninput="DAI.note=this.value" class="${dnInp}">${esc(DAI.note)}</textarea>
    <div class="divide-y divide-slate-100 dark:divide-slate-800 mt-3">${DAI_FILES.map(r => daiRow(r[0], r[1])).join('')}</div>
    <p class="text-[0.6875rem] text-slate-400 mt-3 leading-relaxed">檔案是網頁讀同資料夾的檔案，要用 http 開啟才讀得到。瀏覽器若問「允許下載多個檔案」，請按允許。</p>`;
  }
  return h + '</div>';
}
/* ---------- 「AI prompts 維護更新」分頁：目前狀態＋要複製給 AI 的提示詞 ---------- */
function daiMaintHtml(x) {
  if (typeof dnLevelTodo !== 'function') return '<p class="text-xs text-rose-500 mt-3">notes.js 版本太舊，沒有「補評等級」功能（請換成新的 notes.js）。</p>';
  const td = dnLevelTodo(x), nb = dnLevelBatches(x), nMain = td.filter(r => r.main).length, nItems = td.reduce((n, r) => n + r.items.length, 0);
  const total = dnExtraOf(x).filter(e => e && e.type !== 'sentence' && e.text).length, done = !td.length;
  const row = (a, b, warn) => `<div class="flex items-baseline justify-between gap-3 py-1 text-sm"><span class="text-slate-500">${a}</span><b class="${warn ? 'text-amber-600 dark:text-amber-400' : ''}">${b}</b></div>`;
  return `<h4 class="font-bold text-sm mt-4 mb-1">目前狀態（${esc(idOf(x))}）</h4>
    <div class="divide-y divide-slate-100 dark:divide-slate-800">
      ${row('文章等級（文章本身；單字各有自己的 CEFR）', (typeof lvBadge === 'function' && lvBadge(x)) || '未標')}
      ${row('詳解裡的單字／片語詞條', total + ' 個')}
      ${row('詞條本身還沒標 CEFR', nMain + ' 個', nMain)}
      ${row('延伸字（衍生字、相關字、易混淆、近義、搭配）還沒標 CEFR', nItems + ' 個', nItems)}
    </div>
    <h4 class="font-bold text-sm mt-4 mb-1">AI prompts 維護更新</h4>
    <div class="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
      <p class="text-sm font-semibold">補評單字等級（CEFR）</p>
      <p class="text-xs text-slate-500 leading-relaxed mt-1">${done ? '這篇所有詞條與延伸字都已經有自己的 CEFR，不需要更新。' : `請 AI 依每個字「本身」的實際難度標 CEFR（不是文章的程度）。共 ${td.length} 個詞條要處理，分成 ${nb} 批（每批約 ${DN_LV_SIZE} 個詞條）；依序按下面的按鈕複製、貼給 AI。`}</p>
      <div class="mt-2 flex flex-wrap items-center gap-2">${done ? '' : Array.from({ length: nb }, (_, i) => `<button onclick="daiLvCopy(${i})" class="${i === 0 ? btn + ' ' + dnPri + ' !py-1.5 text-xs' : dnSm}">${nb > 1 ? `複製第 ${i + 1}／${nb} 批` : '複製提示詞'}</button>`).join('')}</div>
      <p class="text-[0.6875rem] text-slate-400 mt-2 leading-relaxed"><b>流程：</b>① 複製一批提示詞貼給 AI → ② AI 回傳 <code>w${x.week}d${x.day}_extra.json</code>（只含 cefr 與 level_set）→ ③ 放進 json_merge_合併JSON.py 所在資料夾，選「每日文章」合併（確認視窗會列出每個字的等級變動）→ ④ 重新整理網頁。<b>分批時請一批合併完，再貼下一批</b>（每批的檔名相同）。合併後這裡的數字會減少，詳解頁每個字旁邊會出現自己的 CEFR 小標籤。</p>
    </div>`;
}
/* ---------- 「🔗 請 AI 選延伸單字」分頁 ----------
   候選＝文章單字（📄 本篇文章的單字、片語）詳解裡的搭配、衍生、同字族、近義、易混淆；先用程式拿掉已經有的字，AI 就不必讀整份清單。
   S.extMax＝每篇上限；S.extAsk[文章]＝{ t, w:{ 字: 詳解候選的簡碼 } }：上次複製提示詞時的文章單字，用來提示「單字有更新，可以再選一次」 */
const EXT_MAX = 15; // 每篇延伸單字的預設上限（畫面上可改）
const EXT_BLK = [['collocations', '搭配'], ['derived', '衍生'], ['family', '同字族'], ['similar', '近義'], ['confusable', '易混淆']];
const daiExtMax = () => Number(S.extMax) || EXT_MAX;
const daiExtRaw = e => EXT_BLK.map(([b, lb]) => [lb, dnArr(e && e[b]).map(o => String((o && (o.w || o.phrase || o.word || o.p)) || '').trim()).filter(t => /[A-Za-z]/.test(t) && !/[\u4e00-\u9fff]/.test(t) && t.length <= 60)]);
const daiExtSig = e => { let h = 7; for (const c of JSON.stringify(daiExtRaw(e))) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h.toString(36); };
function daiExtHeads(x) { // 文章單字 → [{ t 字, e 詳解 }]
  const { art } = dyLibItems(x); return art.word.concat(art.phrase).map(o => { const t = o.k === 'core' ? o.v.word : o.m.text; return { t, e: dnFindExtraAny(x, t) || null }; });
}
function daiExtUpd(x) { // 上次請 AI 選之後，新增或詳解有變的文章單字；沒選過回傳空的
  const a = (S.extAsk || {})[idOf(x)]; if (!a || !a.w) return [];
  return daiExtHeads(x).filter(h => h.e && a.w[dnKey(h.t)] !== daiExtSig(h.e)).map(h => h.t);
}
function daiExtInfo(x) {
  const heads = daiExtHeads(x), { ext } = dyLibItems(x), now = ext.word.concat(ext.phrase).map(o => o.m), used = new Set(), seen = new Set();
  dnMarks().forEach(m => used.add(dnKey(m.text))); nwList().forEach(n => used.add(dnKey(n.text))); extOff(x).forEach(k => used.add(k));
  dnArts().forEach(a => { (a.vocab || []).forEach(v => used.add(dnKey(v.word))); dnExtraOf(a).forEach(e => used.add(dnKey(e.text || e.word))); (a.ext_words || []).forEach(o => used.add(dnKey(o.text))); });
  heads.forEach(h => dnArr(h.e && h.e.forms).forEach(f => f && f.w && used.add(dnKey(f.w)))); // 變化形不算延伸
  heads.forEach(h => { h.c = daiExtRaw(h.e).map(([lb, L]) => [lb, L.filter(t => { const k = dnKey(t); if (used.has(k) || seen.has(k) || dnInPassage(x, t) >= 0) return false; seen.add(k); return true; })]).filter(r => r[1].length); });
  const max = daiExtMax();
  return { heads, now, max, left: Math.max(0, max - now.length), cand: seen.size, miss: heads.filter(h => !h.e).map(h => h.t), todo: now.filter(m => !dnFindExtraAny(x, m.text)).length };
}
function daiExtPrompt(x, I) {
  const n = I.left, strict = I.cand >= n * 2, id = idOf(x);
  return ['你是多益（TOEIC）教材編輯。請替下面這篇文章挑「延伸單字」：從文章單字往外延伸、最值得一起學的單字或片語。只要挑字，不要寫詳解。', '',
    '【規則】',
    `1. 最多 ${n} 個，寧可少，不要湊數。`,
    strict ? '2. 只能從下面的「候選」裡選，text 照抄候選的寫法。候選已經排除學過的字。' : '2. 優先從下面的「候選」裡選，text 照抄候選的寫法。候選不夠好時，可以自己補文章單字的常用搭配或衍生字（用原形）。',
    '3. 優先選：和這篇文章的情境有關、多益常考、工作上用得到的。不選太簡單、太冷僻，或意思幾乎重複的字。',
    '4. 每個字都要能直接連回一個文章單字，不要再從延伸字往外延伸。盡量分散，同一個文章單字最多選 3 個。',
    I.now.length ? `5. 這篇已經有的延伸單字，不要重複，也不要選意思太接近的：${I.now.map(m => m.text).join('、')}` : '', '',
    `【文章】${dnLabel(x)}　${x.tag || ''}`, String(x.passage || '').trim(), '',
    '【文章單字與候選】',
    ...I.heads.map(h => `- ${h.t}${h.e && h.e.zh ? `（${h.e.zh}）` : ''}${h.c.map(([lb, L]) => `｜${lb}：${L.join('、')}`).join('')}`), '',
    '【輸出格式】',
    `只回一個 JSON 程式碼區塊（檔名 ${id}_ext.json），不要其他說明。week、day、max 照抄：`,
    `{ "week": ${x.week}, "day": ${x.day}, "max": ${n}, "ext_add": [ { "text": "單字或片語", "type": "word", "from": "從哪個文章單字延伸", "why": "一句理由" } ] }`,
    '- type：單字寫 word，兩個字以上寫 phrase。', '- from：照抄上面的文章單字。', '- why：一句繁體中文，20 字以內。'
  ].filter((s, i, a) => s || a[i - 1]).join('\n');
}
function daiExtHtml(x) {
  const I = daiExtInfo(x), asked = (S.extAsk || {})[idOf(x)], upd = daiExtUpd(x), has = I.heads.some(h => h.e), can = I.left > 0 && has;
  const row = (a, b) => `<div class="flex items-baseline justify-between gap-3 py-1 text-sm"><span class="text-slate-500">${a}</span><b class="shrink-0">${b}</b></div>`;
  const note = t => `<p class="mt-2 text-sm text-amber-700 dark:text-amber-400 leading-relaxed">${t}</p>`, lst = L => esc(L.slice(0, 6).join('、')) + (L.length > 6 ? ` 等 ${L.length} 個` : '');
  return `<p class="text-xs text-slate-500 mt-3 leading-relaxed">AI 會看這篇文章和文章單字的詳解，挑出值得一起學的字，只回單字清單。已經學過的字會先排除。</p>
    <div class="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
      ${row('這篇的延伸單字', `${I.now.length} / ${I.max} 個`)}
      ${row('可以挑的候選字', `${I.cand} 個`)}
      <label class="flex items-center justify-between gap-3 py-1 text-sm"><span class="text-slate-500">每篇上限</span><select onchange="daiExtSetMax(this.value)" class="${dnInp} !w-auto !py-1">${[...new Set([5, 8, 10, 12, 15, 20, 30, I.max])].sort((a, b) => a - b).map(n => `<option value="${n}" ${n === I.max ? 'selected' : ''}>${n} 個</option>`).join('')}</select></label>
    </div>
    ${I.miss.length ? note(`還有 ${I.miss.length} 個文章單字沒有詳解：${lst(I.miss)}。先補好再選，結果會比較準。`) : ''}
    ${upd.length ? note(`文章單字有更新：${lst(upd)}。${I.left ? '可以再選一次。' : ''}`) : ''}
    ${I.left ? '' : note('已經到上限。想換字，先到「🔗 詳解延伸」用「移除延伸詳解」移走幾個，或調高每篇上限。')}
    ${I.todo ? note(`有 ${I.todo} 個延伸單字還沒有詳解，到「📌 入庫彙整」複製提示詞補上。`) : ''}
    <div class="mt-3 flex flex-wrap items-center gap-2"><button onclick="daiExtCopy()" ${can ? '' : 'disabled'} class="${btn} ${dnPri} !py-1.5 text-xs disabled:opacity-40">🔗 請 AI 選延伸單字${can ? `（最多 ${I.left} 個）` : ''}</button>${I.todo ? `<button onclick="dnNav('marks')" class="${dnSm}">📌 入庫彙整</button>` : ''}${asked ? `<span class="text-xs text-slate-400">上次複製：${new Date(asked.t).toLocaleDateString('zh-TW')}</span>` : ''}</div>
    <ol class="text-xs text-slate-500 mt-3 leading-relaxed list-decimal pl-5"><li>按上面的按鈕，貼給 AI，再複製 AI 的回覆。</li><li>雙擊 <code>maint_單字維護區.py</code>，按「② 貼上並存檔」，再按「③」合併。</li><li>回來按 Ctrl+F5，新的字會出現在「🔗 詳解延伸」。</li><li>到「📌 入庫彙整」複製提示詞，補這些字的詳解。</li></ol>`;
}
function daiExtSetMax(v) { S.extMax = Number(v) || EXT_MAX; save(); daiRepaint(); }
function daiExtCopy() {
  const x = find(cur.w, cur.d); if (!x) return; const I = daiExtInfo(x); if (!I.left) return;
  auCopy(daiExtPrompt(x, I)); const w = {}; I.heads.forEach(h => { if (h.e) w[dnKey(h.t)] = daiExtSig(h.e); });
  (S.extAsk = S.extAsk || {})[idOf(x)] = { t: Date.now(), w }; save(); daiRepaint(); dnToast(`已複製，請 AI 最多選 ${I.left} 個延伸單字`);
}
function daiTab(k) { DAI.tab = k; daiRepaint(); }
function daiLvCopy(i) {
  const x = find(cur.w, cur.d); if (!x || typeof dnLevelPrompt !== 'function') return;
  const t = dnLevelPrompt(x, i); if (!t) { dnToast('這篇的單字等級都已經標好了'); return; }
  auCopy(t); dnToast(`已複製第 ${i + 1}／${dnLevelBatches(x)} 批補評等級提示詞，貼給 AI`);
}
function daiRepaint() { const x = find(cur.w, cur.d), el = document.getElementById('dai-sec'); if (x && el) el.outerHTML = daiHtml(x); }
function daiToggle() { DAI.open = !DAI.open; daiRepaint(); if (DAI.open) daiPrefetch(); }
function daiChk(el) { DAI.chk[el.dataset.k] = el.checked; daiRepaint(); }
function daiSet(i) { DAI.chk = {}; DAI_SETS[i][1].forEach(n => { DAI.chk[n] = true; }); daiRepaint(); }
function daiClr() { DAI.chk = {}; daiRepaint(); }

/* ---------- 掛進 Daily 文章頁：接在 notes.js 的 dnAfterDay 後面，把面板放到頁面最下方 ---------- */
function daiMount() {
  if (cur.view !== 'day') return;
  const x = find(cur.w, cur.d), m = document.getElementById('main'); if (!x || !m) return;
  const old = document.getElementById('dai-sec'); if (old) old.remove();
  if (!m.firstElementChild) return;
  const w = document.createElement('div'); w.innerHTML = daiHtml(x); (document.getElementById('dt-body') || m).appendChild(w.firstElementChild); // 放在文章頁最下方的「🧰 工具列」裡（daily.js dayToolsHtml）
  if (DAI.open) daiPrefetch();
}
(function () { const o = dnAfterDay; dnAfterDay = function () { o.apply(this, arguments); try { daiMount(); } catch (e) { console.error(e); } }; })();
