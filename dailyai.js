/* dailyai.js — Daily 文章頁「🤖 給 AI 的檔案」
   一鍵下載（或手機上直接分享）要給 AI 的「檔案」，不是複製文字。
   · 程式檔與 daily.json：用 fetch 讀同資料夾的檔案（要用 http 開網頁；用 file:// 開讀不到）
   · 「我的需求」有填的話，會一起附上一個「我的需求.txt」
   · 多個檔案：逐一下載（瀏覽器第一次可能問「允許下載多個檔案」，請按允許）；手機可用「分享」一次送出
   依賴全域（daily.js／notes.js）：find／cur／idOf／esc／card／btn／dnInp／dnPri／dnSm／dnToast
   載入順序：放在所有腳本最後（daily.html 的 pron.js 後面）。 */

const DAI = { open: false, chk: {}, note: '', blobs: {}, pre: false, busy: false };
const DAI_FILES = [
  ['daily.js', '主程式（存檔、頁面切換、讀取 daily.json、文章頁／維護頁）。改頁面流程或資料結構時給。很大。'],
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
  ['auto-speech.py', '產生詳解／例句 mp3 的程式（檔名規則、哪些項目要錄音）。'],
  ['json_merge.py', '合併補丁進 daily.json 的程式與驗證規則。若網頁讀不到，請從電腦資料夾自己給。'],
  ['daily.json', '完整題庫（含 _spec 規格、所有文章與詳解）。非常大，只在需要整份資料時才給。']
];
/* 常用組合：一鍵勾好要給的檔案 */
const DAI_SETS = [
  ['改文章頁畫面', ['daily.js', 'notes.js', 'style.css', 'daily.html']],
  ['改語音／發音', ['speak.js', 'pron.js', 'audio.js', 'timing.js']],
  ['改詳解／入庫', ['notes.js', 'newwords.js', 'groups.js', 'json_merge.py']],
  ['改綜合測驗', ['quiz.js', 'quizart.js', 'daily.js', 'notes.js']],
  ['改音檔／合併', ['auto-speech.py', 'json_merge.py', 'audio.js']]
];
const DAI_BIG = { 'daily.json': 1 }; // 不預先讀取（太大），按下載時才讀
const daiKB = n => n >= 1024 * 1024 ? (n / 1048576).toFixed(1) + ' MB' : n >= 10240 ? Math.round(n / 1024) + ' KB' : (n / 1024).toFixed(1) + ' KB';
const daiType = n => /\.json$/.test(n) ? 'application/json' : /\.html$/.test(n) ? 'text/html' : 'text/plain';
const daiSel = () => DAI_FILES.map(r => r[0]).filter(n => DAI.chk[n]);

/* ---------- 讀檔：存成 Blob 放在記憶體，重新整理網頁才重讀 ---------- */
function daiLoad(n) {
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
  const need = names.filter(n => !(n in DAI.blobs));
  if (need.length) { dnToast('讀取檔案中…'); await Promise.all(need.map(daiLoad)); }
  const files = [], bad = [], nb = daiNoteBlob();
  if (nb) files.push({ name: '我的需求.txt', blob: nb });
  names.forEach(n => { if (DAI.blobs[n]) files.push({ name: n, blob: DAI.blobs[n] }); else bad.push(n); });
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
  const b = DAI.blobs[n], sz = b === null ? '<span class="text-rose-500">讀不到</span>' : b ? `<span class="text-slate-400">${daiKB(b.size)}</span>` : DAI_BIG[n] ? '<span class="text-slate-400">很大</span>' : '';
  return `<div class="flex items-start gap-2 py-2"><input type="checkbox" class="mt-1 h-4 w-4 shrink-0" data-k="${esc(n)}" ${DAI.chk[n] ? 'checked' : ''} onchange="daiChk(this)" aria-label="勾選 ${esc(n)}">
    <div class="min-w-0 flex-1"><p class="text-sm font-semibold break-words">${esc(n)} ${sz}</p><p class="text-xs text-slate-500 leading-relaxed">${desc}</p></div>
    <button data-k="${esc(n)}" onclick="daiOne(this,false)" class="${dnSm} shrink-0">下載</button></div>`;
}
function daiHtml(x) {
  const s = daiSel(), nChk = s.length;
  let h = `<div id="dai-sec" class="${card} p-3 md:p-4 mb-4 border-indigo-200 dark:border-indigo-900"><button onclick="daiToggle()" class="font-bold text-sm cursor-pointer">${DAI.open ? '▾' : '▸'} 🤖 給 AI 的檔案（要改程式時用）</button>`;
  if (DAI.open) {
    h += `<p class="text-xs text-slate-500 mt-2 leading-relaxed">勾選要給 AI 的檔案，按「下載」得到檔案，再到 AI 對話裡上傳（手機可按「分享」直接送出）。要改哪一類，可先點下面的常用組合。</p>
    <div class="mt-3 flex flex-wrap items-center gap-2">${DAI_SETS.map((r, i) => `<button onclick="daiSet(${i})" class="${dnSm}">${esc(r[0])}</button>`).join('')}</div>
    <div class="mt-3 flex flex-wrap items-center gap-2"><button onclick="daiAll(false)" ${nChk ? '' : 'disabled'} class="${btn} ${dnPri} !py-1.5 text-xs disabled:opacity-40">下載已勾選（${nChk} 個檔案）</button>${daiCanShare() ? `<button onclick="daiAll(true)" ${nChk ? '' : 'disabled'} class="${btn} ${dnLine} !py-1.5 text-xs disabled:opacity-40">分享已勾選</button>` : ''}${nChk ? `<button onclick="daiClr()" class="${dnSm}">全不選</button>` : ''}</div>
    <label class="block text-xs text-slate-500 mt-3 mb-1" for="dai-note">我要改什麼？（選填；有填會一起附上「我的需求.txt」）</label><textarea id="dai-note" rows="2" oninput="DAI.note=this.value" class="${dnInp}">${esc(DAI.note)}</textarea>
    <div class="divide-y divide-slate-100 dark:divide-slate-800 mt-3">${DAI_FILES.map(r => daiRow(r[0], r[1])).join('')}</div>
    <p class="text-[0.6875rem] text-slate-400 mt-3 leading-relaxed">檔案是網頁讀同資料夾的檔案，要用 http 開啟才讀得到。瀏覽器若問「允許下載多個檔案」，請按允許。</p>`;
  }
  return h + '</div>';
}
function daiRepaint() { const x = find(cur.w, cur.d), el = document.getElementById('dai-sec'); if (x && el) el.outerHTML = daiHtml(x); }
function daiToggle() { DAI.open = !DAI.open; daiRepaint(); if (DAI.open) daiPrefetch(); }
function daiChk(el) { DAI.chk[el.dataset.k] = el.checked; daiRepaint(); }
function daiSet(i) { DAI.chk = {}; DAI_SETS[i][1].forEach(n => { DAI.chk[n] = true; }); daiRepaint(); }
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
