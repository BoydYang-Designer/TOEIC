/* notes.js — TOEIC Daily Coach 的「回報」「入庫」「詳解頁」
   依賴 daily.js／timing.js／audio.js 的全域（執行時才用到）：S／save／cur／find／idOf／esc／card／btn／main／render／push／up／go／openItem／
   speak／DATA／THEMES／L／lvBadge／lvColor／inMaint／toggleSec／splitSentences／auCopy
   載入順序：audio.js → timing.js → speak.js → notes.js → daily.js

   資料（都存在 localStorage 的 S 裡，與作答紀錄同一份）
     S.reports  回報：{ id, qid:'w1d1', ref:'Q2', kind, note, reporter, status, adminNote, created, updated, snap }
     S.marks    入庫：{ id, qid:'w1d1', text, type:'word|phrase|sentence', ctx, from, to, note, created, updated, form? }
                form＝圈選的是變化形、但用原形入庫時，文章裡實際的拼法（text:'leave', form:'left'）；舊紀錄沒有這個欄位，照舊可用
   寫回主檔（daily.json）的欄位：每篇文章的 extra_vocab 陣列（由 AI 依本頁產生的提示詞回傳，json_merge_合併JSON.py 補丁合併） */

const dnLine = 'border border-slate-300 dark:border-slate-700';
const dnPri = 'bg-indigo-600 text-white hover:bg-indigo-700';
const dnInp = 'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm';
const dnChip = 'text-[0.6875rem] font-semibold rounded px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300';
const dnSm = 'text-xs rounded-lg px-2.5 py-1 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer';
const DN = { mgOpen: {}, sel: null, rp: null, mk: null, rf: null, rkf: null, mf: 'todo', chk: {}, fill: { en: true, col: true, forms: true, fam: true, deriv: true, pos: true, sense: true, conf: true, sim: true, schunk: true, spara: true, spat: true, skw: true, ckind: false, dex: false, ipa: true } };
const DNT = { word: '單字', phrase: '片語', sentence: '句子' };
const DNTC = { word: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300', phrase: 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300', sentence: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' };
const DRK = { passage: '英文文稿', zh: '中文翻譯', vocab: '單字／片語／句子詳解', quiz: '題目／答案／解析', audio: '音檔／對時', other: '其他' };
const DRS = { open: '待處理', fixing: '處理中', fixed: '已修正', wontfix: '不處理' };
const DRSC = { open: '!bg-amber-100 !text-amber-700 dark:!bg-amber-950 dark:!text-amber-300', fixing: '!bg-sky-100 !text-sky-700 dark:!bg-sky-950 dark:!text-sky-300', fixed: '!bg-emerald-100 !text-emerald-700 dark:!bg-emerald-950 dark:!text-emerald-300', wontfix: '' };

/* ---------- 共用小工具 ---------- */
function dnToast(m) { const d = document.createElement('div'); d.textContent = m; d.className = 'fixed left-1/2 -translate-x-1/2 bottom-24 z-[70] rounded-lg bg-slate-800 text-white text-sm px-4 py-2 shadow-lg'; document.body.appendChild(d); setTimeout(() => d.remove(), 1800); }
const dnTime = t => { const d = new Date(t), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const dnStamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`; };
function dnDownload(name, text, mime) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: mime })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
const dnArt = qid => DATA.find(d => idOf(d) === qid) || (LIB && idOf(LIB) === qid ? LIB : undefined); // 字庫（LIB）也算一篇，只是沒有內文
const dnArtLabel = qid => { const x = dnArt(qid); return x ? (isLib(x) ? 'TSL 字庫' : `${wdLab(x, '·')} ${x.tag || ''}`) : qid; };
/* 比對用的「字鍵」：小寫、空白合併，並把英文單複數視為同一個字（magnet／magnets、company／companies、box／boxes 都同一個）。
   只用來比較、去重、找詳解；畫面顯示與存檔的文字不變。規則很保守：ss／us／is 結尾與少數常見例外（news、series…）不處理。 */
const DN_SG_STOP = new Set(['news', 'series', 'species', 'this', 'does', 'has', 'was', 'yes', 'its', 'plus', 'thus', 'means', 'always', 'perhaps', 'sometimes', 'whereas', 'physics', 'economics', 'analytics', 'logistics', 'headquarters', 'goods']);
function dnSg(w) {
  if (w.length < 4 || DN_SG_STOP.has(w) || !/^[a-z]+$/.test(w)) return w;
  if (/[^aeiou]ies$/.test(w) && w.length > 4) return w.slice(0, -3) + 'y'; // companies → company
  if (/(sses|shes|ches|xes)$/.test(w)) return w.slice(0, -2);              // businesses → business、boxes → box
  if (/s$/.test(w) && !/(ss|us|is)$/.test(w)) return w.slice(0, -1);       // magnets → magnet
  return w;
}
const DN_KEY_C = new Map(); // dnKey 是純函式，同一個字串只算一次（搜尋、單字總覽、入庫彙整都大量呼叫）
const dnKey = s => { const r = String(s == null ? '' : s); let v = DN_KEY_C.get(r); if (v === undefined) { v = r.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[a-z]+/g, dnSg); if (DN_KEY_C.size > 30000) DN_KEY_C.clear(); DN_KEY_C.set(r, v); } return v; };
const dnId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function dnModal(html) {
  let m = document.getElementById('dn-modal');
  if (!m) { m = document.createElement('div'); m.id = 'dn-modal'; document.body.appendChild(m); }
  m.innerHTML = html ? `<div class="fixed inset-0 z-[60] bg-black/50 overflow-y-auto" onclick="if(event.target===this)dnClose()"><div class="min-h-full flex items-end sm:items-center justify-center p-3">${html}</div></div>` : '';
}
function dnClose() { DN.rp = null; DN.mk = null; dnModal(''); }
function dnNav(view, prevDet) { // 往下一層：記住目前頁面與捲動位置，「返回」時還原
  const o = render.wd || cur; // 記「目前畫面上那一篇」（不是呼叫端剛改過的 cur.w/d），返回時才會回到原本的文章
  cur.stk = cur.stk || []; cur.stk.push({ v: cur.view, y: window.scrollY, w: o.w, d: o.d, ...(cur.view === 'detail' && (prevDet || cur.det) ? { det: prevDet || cur.det } : {}) }); // 從詳解頁再開另一個詳解：記住是從哪一筆詳解出發，返回才回得去
  cur.view = view; push(); render(); window.scrollTo({ top: 0 });
}
function dnFromLaunch(view) { SEC = 'learn'; cur.stk = [{ v: 'launch', y: 0 }]; cur.view = view; push(); render(); window.scrollTo({ top: 0 }); }
function dnUp() { // 供 daily.js 的 up() 呼叫；回傳 true 表示已處理
  const v = cur.view; if (v !== 'marks' && v !== 'reports' && v !== 'detail' && v !== 'bank' && v !== 'nw' && v !== 'groups' && v !== 'vtags' && v !== 'levels' && v !== 'quiz' && v !== 'qbank' && v !== 'qrep') return false;
  const p = cur.stk && cur.stk.pop();
  if (p && p.det) cur.det = p.det; // 返回到上一筆詳解（例如句子詳解 → arrange 詳解 → 返回＝回到句子）
  if (p && p.w != null && find(p.w, p.d)) { cur.w = p.w; cur.d = p.d; } // 返回時連「是哪一篇」一起還原（從別篇的詳解返回才不會跑到別篇）
  cur.view = p ? p.v : (inMaint() ? 'maint' : (find(cur.w, cur.d) ? 'day' : 'home'));
  dnTrailSync();
  if (cur.view === 'launch') SEC = null;
  render(); window.scrollTo({ top: p ? p.y : 0 }); return true;
}
const dnBackBtn = () => `<button onclick="up()" class="nv nv-2 nv-md">← 返回</button>`;

/* ======================= 回報 ======================= */
const dnReports = () => S.reports || (S.reports = []);
const dnRpOf = qid => dnReports().filter(r => r.qid === qid).sort((a, b) => b.created - a.created);
/* 回報暫存：還沒送出的回報內容（描述、位置、類型、回報人、勾選的欄位）；存在 S.rpDraft，按「暫存」存、下次開同一個回報視窗自動帶回、送出後清掉 */
const dnRpDrafts = () => S.rpDraft || (S.rpDraft = {});
function dnRpDk(qid, ref, kind) { // 詳解頁的回報以「這個字」為單位；其他（文章、題目）以 文章＋類型＋位置 為單位
  if (cur.view === 'detail' && kind === 'vocab') { try { const D = dnDetailData(); if (D && D.e && D.e.text) return 'v|' + qid + '|' + dnKey(D.e.text); } catch (e) {} }
  return qid + '|' + (kind || 'other') + '|' + (ref || '');
}
const dnRpSel = (r, sel) => !sel || (sel === 'quiz' ? r.kind === 'quiz' : sel === 'nq' ? r.kind !== 'quiz' : Array.isArray(sel) ? sel.includes(r.id) : true); // sel：'quiz'＝只測驗類、'nq'＝只非測驗類（詳解／文稿／音檔…）、陣列＝指定回報編號
const dnOpenRpN = (qid, sel) => dnReports().filter(r => (r.status === 'open' || r.status === 'fixing') && (!qid || r.qid === qid) && dnRpSel(r, sel)).length;
/* 詳解頁「⚑ 回報」按鈕：這個字有可請 AI 維護的內容（② 補齊缺漏／③ 例句搭配追加／④ 新增易混淆字或新單字備註）→ 按鈕旁顯示「🔧 項數」，滑過（長按）看明細。
   ⑤ 出題／⑥ 更新題庫不算（幾乎每個字都有，會讓標示失去意義）。 */
function dnMaintN() {
  try {
    const C = dnReviseCtx(); if (!C) return null;
    const g = dnWordGaps(C).length, ge = dnWordExGroup(C), e = ge ? ge.ents.get(dnKey(C.text)).recs.length : 0, G = dnWordNwGroup(C), w = G ? G.it.ns.length : 0;
    return { n: g + e + w, g, e, w };
  } catch (err) { return null; }
}
/* 回報編號碼：提示詞附上「回報 id@複製時間」，AI 把它抄進修正檔最外層的 rp_done → json_merge_合併JSON.py 合併那個檔案後記進 bank_marks.json
   → 正式網站讀到，這則回報就從雲端清掉（bankmarks.js）。只認編號，同一個字的其他合併不會誤清；複製之後又「再回報」的（更新時間較晚）也不會清。 */
const dnRpTok = (r, now) => r.id + '@' + now;
const dnRpDoneRule = '每一個修正檔（_extra.json、_quiz.json）的最外層都要加 "rp_done": ["回報碼", …]，只放「這個檔案合併後就完全處理好」的回報，回報碼逐字照抄；同一則回報要改兩個檔案時，只寫在最後一個檔案；還要改 JS、或還沒解決的回報不要寫。';
function dnRpBtn(qid, ref, kind) {
  const n = ref ? 0 : dnRpOf(qid).length, dr = dnRpDrafts()[dnRpDk(qid, ref, kind)];
  const mt = !ref && kind === 'vocab' && cur.view === 'detail' ? dnMaintN() : null, hasM = !!(mt && mt.n);
  const tip = [dr ? '有暫存的回報內容' : '', hasM ? '可請 AI 維護：' + [mt.g ? '補齊缺漏 ' + mt.g : '', mt.e ? '例句／搭配追加 ' + mt.e : '', mt.w ? '新單字備註 ' + mt.w : ''].filter(Boolean).join('、') + '（開啟回報視窗，往下看「維護這個字的詳解」）' : ''].filter(Boolean).join('；');
  return `<button onclick="dnOpenReport('${qid}','${ref || ''}','${kind || 'other'}')" class="${dnSm}"${tip ? ` title="${esc(tip)}"` : ''}>⚑ 回報${n ? ` (${n})` : ''}${dr ? ' ✎' : ''}${hasM ? ` <span class="rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200 px-1.5 text-[0.6875rem] font-semibold">🔧 ${mt.n}</span>` : ''}</button>`;
}
/* 回報快照的 ans／sel：單選是一個位置，複選題是陣列 */
const dnHasAns = (a, i) => [].concat(a).includes(i);
const dnAbc = a => a == null ? '' : [].concat(a).map(i => 'ABCD'[i] || '').join('、');
function dnSnapOf(qid, ref) {
  const x = dnArt(qid), m = /^Q(\d+)$/.exec(ref || ''); if (!x || !m) return null;
  const qi = +m[1] - 1, q = x.questions[qi]; if (!q) return null;
  const r = S.ans[qid], s = r && r.sel ? r.sel[qi] : null;
  return { q: q.q, opts: q.opts.slice(), ans: q.ans, sel: s == null ? null : s, why: (q.why || []).slice() };
}
function dnOpenReport(qid, ref, kind) {
  const D = cur.view === 'detail' && kind === 'vocab' ? dnDetailData() : null, t = D && D.e && D.e.text ? String(D.e.text) : ''; // 從詳解頁來：位置先帶入這個字；已有詳解就多出「重整詳解」區塊
  DN.rp = { mode: 'new', qid, ref: ref || (t && t.length <= 20 ? t : ''), kind: kind || 'other', note: '', reporter: S.reporter || '', snap: dnSnapOf(qid, ref), rv: !!(D && D.ex) };
  DN.rp.dk = dnRpDk(qid, ref, kind);
  const dr = dnRpDrafts()[DN.rp.dk]; // 有暫存 → 帶回上次寫到一半的內容
  if (dr) { Object.assign(DN.rp, { note: dr.note || '', ref: dr.ref != null ? dr.ref : DN.rp.ref, kind: dr.kind || DN.rp.kind, reporter: dr.reporter != null ? dr.reporter : DN.rp.reporter, picks: dr.picks || [] }); dnToast('已帶回上次暫存的內容'); }
  dnRpModal();
}
function dnEditReport(id) { const r = dnReports().find(q => q.id === id); if (!r) return; DN.rp = Object.assign({ mode: 'edit' }, JSON.parse(JSON.stringify(r))); dnRpModal(); }
function dnRpModal() {
  const p = DN.rp; if (!p) return;
  const edit = p.mode === 'edit', sn = p.snap;
  const opt = (o, c) => Object.keys(o).map(k => `<option value="${k}"${k === c ? ' selected' : ''}>${o[k]}</option>`).join('');
  dnModal(`<div class="${card} w-full max-w-lg p-4 md:p-5"><div class="flex items-center justify-between mb-3"><h2 class="font-bold">${edit ? '編輯回報' : '⚑ 回報問題'} · ${esc(dnArtLabel(p.qid))}</h2><button onclick="dnClose()" class="text-slate-400 hover:text-slate-600 text-xl leading-none cursor-pointer" aria-label="關閉">×</button></div>
    <div class="grid grid-cols-3 gap-3 mb-3"><div class="col-span-2"><label class="block text-xs text-slate-500 mb-1">問題類型</label><select id="dn-k" class="${dnInp}" onchange="const b=document.getElementById('dn-rv');if(b)b.style.display=this.value==='vocab'?'':'none'">${opt(p.rv && !edit ? { vocab: DRK.vocab, audio: DRK.audio, other: DRK.other } : DRK, p.kind)}</select></div>
    <div><label class="block text-xs text-slate-500 mb-1">位置（選填）</label><input id="dn-ref" value="${esc(p.ref)}" placeholder="Q2" class="${dnInp}" maxlength="20"></div></div>
    <label class="block text-xs text-slate-500 mb-1">描述問題（例如：Q2 選項 B 其實也對、第 3 句翻譯不通順…）</label><textarea id="dn-n" rows="4" class="${dnInp} mb-3">${esc(p.note)}</textarea>
    <label class="block text-xs text-slate-500 mb-1">回報人（選填）</label><input id="dn-r" value="${esc(p.reporter)}" class="${dnInp} mb-3" maxlength="30">
    ${edit ? `<label class="block text-xs text-slate-500 mb-1">處理狀態</label><select id="dn-s" class="${dnInp} mb-3">${opt(DRS, p.status)}</select>
    <label class="block text-xs text-slate-500 mb-1">管理員備註（例如：已改 daily.json）</label><textarea id="dn-a" rows="2" class="${dnInp} mb-3">${esc(p.adminNote || '')}</textarea>` : ''}
    ${sn ? `<details class="text-xs text-slate-500 mb-3"><summary class="cursor-pointer">回報當下的題目內容</summary><p class="mt-1">${esc(sn.q)}</p><ul class="mt-1 space-y-0.5">${sn.opts.map((o, i) => `<li>${L[i]}. ${esc(o)}${dnHasAns(sn.ans, i) ? ' <b class="text-emerald-600">✓ 正解</b>' : ''}${dnHasAns(sn.sel, i) ? ' <span class="text-rose-500">（使用者選）</span>' : ''}</li>`).join('')}</ul></details>` : ''}
    ${p.rv && !edit ? dnReviseBox() : ''}
    <div class="flex gap-2 justify-end"><button onclick="dnClose()" class="${btn} ${dnLine}">取消</button>${edit ? '' : `<button onclick="dnDraftReport()" class="${btn} ${dnLine}" title="先存起來，不送出；下次按 ⚑ 回報會自動帶回">暫存目前回報內容</button>`}<button onclick="dnSaveReport()" class="${btn} ${dnPri}">${edit ? '儲存變更' : '送出回報'}</button></div></div>`);
  if (p.picks && p.picks.length) p.picks.forEach(k => { const c = document.querySelector('input.dn-fix[value="' + k + '"]'); if (c) c.checked = true; }); // 帶回暫存時勾選的欄位
  setTimeout(() => { const e = document.getElementById('dn-n'); if (e) e.focus(); }, 50);
}
function dnDraftReport() { // 暫存目前回報內容（不送出、不進回報彙整）
  const p = DN.rp; if (!p || p.mode !== 'new') return;
  const g = i => { const e = document.getElementById(i); return e ? e.value : ''; };
  const d = { note: g('dn-n').trim(), ref: g('dn-ref').trim(), kind: g('dn-k') || 'other', reporter: g('dn-r').trim(), picks: [...document.querySelectorAll('input.dn-fix:checked')].map(e => e.value), updated: Date.now() };
  const k = p.dk || dnRpDk(p.qid, p.ref, p.kind);
  if (!d.note && !d.picks.length) { // 什麼都沒寫：視為清除這份暫存
    if (dnRpDrafts()[k]) { delete dnRpDrafts()[k]; save(); dnToast('已清除暫存'); dnClose(); render(); } else dnToast('沒有內容可暫存');
    return;
  }
  dnRpDrafts()[k] = d; save(); dnToast('已暫存，下次按 ⚑ 回報會自動帶回'); dnClose(); render();
}
function dnSaveReport() {
  const p = DN.rp; if (!p) return;
  const g = i => { const e = document.getElementById(i); return e ? e.value : ''; };
  const note = g('dn-n').trim() || (dnFixPicked().length ? '詳解需檢查：' + dnFixPicked().map(f => f[1]).join('、') : ''), kind = g('dn-k') || 'other', ref = g('dn-ref').trim(), reporter = g('dn-r').trim();
  if (!note) { dnToast('請簡單描述問題'); return; }
  const now = Date.now();
  if (p.mode === 'new') {
    dnReports().push({ id: dnId('r'), qid: p.qid, ref, kind, note, reporter, status: 'open', adminNote: '', created: now, updated: now, snap: p.snap || null });
    S.reporter = reporter; if (p.dk && dnRpDrafts()[p.dk]) delete dnRpDrafts()[p.dk]; dnToast('已回報，謝謝！');
  } else {
    const r = dnReports().find(q => q.id === p.id); if (!r) return dnClose();
    Object.assign(r, { ref, kind, note, reporter, me: 1, status: g('dn-s') || r.status, adminNote: g('dn-a').trim(), updated: now }); dnToast('已更新');
  }
  save(); dnClose(); render();
}
function dnSetRs(id, st) { const r = dnReports().find(q => q.id === id); if (!r) return; r.status = st; r.me = 1; r.updated = Date.now(); save(); render(); } // me＝自己改的狀態：已修正／不處理就可以從雲端清掉
function dnReReport(id) { // 詳解頁：已修正／不處理的回報，還有要更新的 → 補一句說明，狀態回到「待處理」（會再附進給 AI 的資料）
  const r = dnReports().find(q => q.id === id); if (!r) return;
  const t = prompt('這個字還有哪裡需要更新？（可留空，直接再回報）'); if (t === null) return;
  const now = Date.now(); r.note = String(r.note || '') + `\n\n【再回報 ${dnTime(now)}】${t.trim() || '仍需更新'}`;
  r.status = 'open'; r.updated = now; save(); dnToast('已再回報，狀態改為待處理'); render();
}
function dnDelReport(id) { if (!confirm('確定刪除這筆回報？')) return; S.reports = dnReports().filter(r => r.id !== id); save(); render(); }
function dnSetF(k, v) { DN[k] = DN[k] === v ? null : v; render(); }
function dnGoArt(qid) { const x = dnArt(qid); if (!x) return; if (isLib(x)) { dnToast('TSL 字庫沒有文章內文'); return; } cur.stk = []; if (inMaint()) openItem(x.week, x.day); else go(x.week, x.day); }
function dnRpCard(r, extra) {
  const x = dnArt(r.qid), sn = r.snap;
  const rw = r.kind === 'quiz' ? String((sn && sn.w) || '') : r.kind === 'vocab' ? String(r.ref || '') : '', rsrc = rw && x ? dnExtraSrc(x, rw) : null; // 題目／詳解回報：找得到這個字的詳解就給入口（到詳解頁按「重整」，提示詞會自動附上這些回報）
  const openBtn = rsrc ? `<button onclick="dnOpenExtra('${idOf(rsrc)}', this.dataset.t)" data-t="${esc(rw)}" class="${dnSm} ml-auto" title="到這個字的詳解頁；那裡的「重整」提示詞會附上這個字還沒處理的回報">📖 開「${esc(rw)}」詳解</button>` : '';
  return `<div class="${card} p-3 mb-3"><div class="min-w-0">
    <div class="flex flex-wrap items-center gap-1.5">${x ? `<button onclick="dnGoArt('${r.qid}')" class="text-sm font-bold text-indigo-600 dark:text-indigo-400 underline cursor-pointer">${esc(dnArtLabel(r.qid))}</button>` : `<b class="text-sm">${esc(r.qid)}</b><span class="${dnChip}">文章已不存在</span>`}<span class="${dnChip}">${DRK[r.kind] || esc(r.kind)}</span>${r.ref ? `<span class="${dnChip}">${esc(r.ref)}</span>` : ''}<span class="${dnChip} ${DRSC[r.status] || ''}">${DRS[r.status] || esc(r.status)}</span></div>
    <p class="text-sm mt-1.5 whitespace-pre-wrap break-words">${esc(r.note)}</p>
    <p class="text-xs text-slate-400 mt-1">${esc(r.reporter || '匿名')} · ${dnTime(r.created)}${r.updated > r.created ? ' · 更新 ' + dnTime(r.updated) : ''}</p>
    ${r.adminNote ? `<p class="text-xs mt-1.5 rounded bg-slate-100 dark:bg-slate-800 px-2 py-1 whitespace-pre-wrap break-words"><b>管理員：</b>${esc(r.adminNote)}</p>` : ''}
    ${sn ? `<details class="text-xs text-slate-500 mt-1.5"><summary class="cursor-pointer">當時的題目內容</summary><p class="mt-1">${esc(sn.q)}</p><ul class="mt-1 space-y-0.5">${sn.opts.map((o, i) => `<li>${L[i]}. ${esc(o)}${dnHasAns(sn.ans, i) ? ' ✓' : ''}${dnHasAns(sn.sel, i) ? ' ←使用者選' : ''}</li>`).join('')}</ul></details>` : ''}</div>
    <div class="flex flex-wrap gap-1.5 mt-2.5">${Object.keys(DRS).map(k => `<button onclick="dnSetRs('${r.id}','${k}')" class="text-xs rounded-lg px-2.5 py-1 cursor-pointer ${r.status === k ? 'bg-indigo-600 text-white' : 'border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'}">${DRS[k]}</button>`).join('')}
    ${extra || ''}${openBtn}<button onclick="dnEditReport('${r.id}')" class="${dnSm}${openBtn || extra ? '' : ' ml-auto'}">✎ 編輯</button><button onclick="dnDelReport('${r.id}')" class="text-xs rounded-lg px-2.5 py-1 text-rose-500 hover:underline cursor-pointer">刪除</button></div></div>`;
}
/* ---------- 🧩 詳解待 AI 維護（回報彙整頁最上面）----------
   已有詳解、但欄位不完整的字（和入庫彙整「未完整詳解」、單字維護區「詳解待補齊」同一份名單）。
   可「依文章」（W1·D1…）或「A–Z」分類，展開後每個字各有「複製」＝只含這個字的補齊提示詞；也能整篇／整個字母一次複製（依「每批最多」分批）。不用進詳解頁。 */
DN.gm = DN.gm || 'art'; DN.gmOpen = DN.gmOpen || {}; DN.gmLet = DN.gmLet || '';
function dnGapWords() {
  const out = [];
  dnMarks().forEach(m => { if (!dnMerged(m)) return; const g = dnGapsOf(m); if (g.length) out.push({ q: m.qid, t: m.text, type: m.type, ctx: m.ctx || '', gaps: g }); });
  dnCoreGaps('gap').forEach(o => o.list.forEach(it => { if (it.gaps.length) out.push({ q: o.id, t: it.t, type: /\s/.test(it.t) ? 'phrase' : 'word', ctx: '', gaps: it.gaps }); }));
  return out;
}
function dnGapItem(w) { // → { sid: 詳解所在那一篇, it: { m, fill } }；沒有詳解或已完整 → null
  const x = dnArt(w.q); if (!x) return null;
  const src = dnExtraSrc(x, w.t), e = dnFindExtraAny(x, w.t); if (!src || !e) return null;
  const text = String(e.text || e.word || w.t).trim(), type = e.type || w.type || (/\s/.test(text) ? 'phrase' : 'word');
  let ctx = w.ctx || '';
  if (!ctx && type !== 'sentence' && !isLib(src)) { const p = String(src.passage || ''), i = p.toLowerCase().indexOf(text.toLowerCase()); if (i >= 0) ctx = dnCtxOf(p, i, i + text.length, text); }
  const m = dnWordMark({ s: src, text, type, ctx }), fill = dnGapsOf(m, true);
  return fill.length ? { sid: idOf(src), it: { m, fill } } : null;
}
function dnGapCopy(ws, key) { // key＝分批用的識別（省略＝不分批）
  const its = ws.map(dnGapItem).filter(Boolean);
  if (!its.length) { dnToast('這些字目前沒有缺漏的內容'); return; }
  const b = key ? dnBatchPick('gapw:' + key, its.map(o => o.sid + ':' + o.it.m.text).join(','), its.length) : { i: 0, nb: 1, lo: 0, hi: its.length }, pick = its.slice(b.lo, b.hi), by = [];
  pick.forEach(o => { let g = by.find(q => q.sid === o.sid); if (!g) by.push(g = { sid: o.sid, its: [] }); g.its.push(o.it); });
  const ps = by.map(g => dnPrompt(g.sid, new Set(), false, g.its)).filter(Boolean); if (!ps.length) return;
  auCopy(ps.length === 1 ? ps[0] : `以下共 ${ps.length} 份獨立的任務（各對應一篇文章）。請依序處理，每一份各自產生一個獨立的 JSON 檔案，檔名以各份「輸出格式」所寫為準，不要合併成同一個檔案。\n\n` + ps.map((t, i) => `==================== 第 ${i + 1}／${ps.length} 份 ====================\n` + t).join('\n\n'));
  dnToast(b.nb > 1 ? dnBatchMsg(b, pick.length) : `已複製 ${pick.length} 個字的補齊提示詞，貼給 AI`);
}
const dnGapWd = el => ({ q: el.dataset.q, t: el.dataset.t });
function dnGapOne(el) { dnGapCopy([dnGapWd(el)]); }
function dnGapView(el) { const w = dnGapWd(el), x = dnArt(w.q), src = x && dnExtraSrc(x, w.t); if (src) dnOpenExtra(idOf(src), w.t); }
const dnGapGid = (w, nw) => nw.has(dnKey(w.t)) ? '@nw' : w.q; // 新單字獨立一組（和 AI 考題維護同一套判斷 dnQbNwMap）
function dnGapGrp(q) { const nw = dnQbNwMap(); dnGapCopy(dnGapWords().filter(w => dnGapGid(w, nw) === q), 'g:' + q); }
const dnGapL = w => { const c = (dnKey(w.t).replace(/[^a-z]/g, '')[0] || '#').toUpperCase(); return c; };
function dnGapLetCopy(L) { dnGapCopy(dnGapWords().filter(w => dnGapL(w) === L), 'l:' + L); }
function dnGapTog(q) { DN.gmOpen[q] = !DN.gmOpen[q]; render(); }
function dnGapLet(L) { DN.gmLet = DN.gmLet === L ? '' : L; render(); }
function dnGapMode(m) { DN.gm = m; render(); }
function dnGapSec() {
  const ws = dnGapWords(), hd = n => `<h3 class="font-bold text-sm">🧩 詳解待 AI 維護 <span class="text-xs font-normal text-slate-400">${n}</span></h3>`;
  if (!ws.length) return `<section class="${card} p-4 mb-4">${hd(0)}<p class="text-xs text-emerald-600 dark:text-emerald-400 mt-1">✔ 所有詳解都完整，沒有需要補齊的字。</p></section>`;
  const nw = dnQbNwMap();
  const gl = k => k.map(x => dnFillKeys[x] || x).join('、'), mb = (m, t) => `<button onclick="dnGapMode('${m}')" class="${btn} !py-1.5 !px-3 text-xs ${DN.gm === m ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}">${t}</button>`;
  const row = w => `<div class="py-2 flex items-start gap-2 border-t border-slate-100 dark:border-slate-800"><div class="min-w-0 flex-1"><b class="text-sm break-words">${esc(w.t)}</b><span class="${dnChip} ml-1.5">${(typeof DNT !== 'undefined' && DNT[w.type]) || w.type}</span>${nw.has(dnKey(w.t)) ? `<span class="${dnChip} ml-1.5">🆕 ${esc(dnArtLabel(w.q))}</span>` : ''}<p class="text-xs text-slate-500 mt-0.5 leading-relaxed">缺：${esc(gl(w.gaps))}</p></div><button onclick="dnGapView(this)" data-q="${esc(w.q)}" data-t="${esc(w.t)}" class="${dnSm} shrink-0" title="看詳解">📖</button><button onclick="dnGapOne(this)" data-q="${esc(w.q)}" data-t="${esc(w.t)}" class="${btn} ${dnPri} !py-1 !px-2.5 text-xs shrink-0">複製</button></div>`;
  let body = '';
  if (DN.gm === 'abc') {
    const by = {}; ws.forEach(w => (by[dnGapL(w)] = by[dnGapL(w)] || []).push(w));
    const Ls = Object.keys(by).sort();
    body = `<div class="flex flex-wrap gap-1.5 mt-3">${Ls.map(L => `<button onclick="dnGapLet('${L}')" class="${btn} !py-1 !px-2.5 text-xs ${DN.gmLet === L ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}">${L} <span class="opacity-70">${by[L].length}</span></button>`).join('')}</div>`;
    const L = DN.gmLet, l = L && by[L];
    if (l) body += `<div class="mt-3"><div class="flex flex-wrap items-center justify-between gap-2 mb-1"><b class="text-sm">${L}　<span class="text-xs font-normal text-slate-400">${l.length}</span></b><button onclick="dnGapLetCopy('${L}')" class="${btn} ${dnPri} !py-1 !px-2.5 text-xs">複製這個字母的提示詞（${l.length}${dnCapTag(l.length)}）</button></div>${l.slice().sort((a, b) => dnKey(a.t).localeCompare(dnKey(b.t))).map(row).join('')}</div>`;
    else body += '<p class="text-xs text-slate-400 mt-3">點上面的字母，展開那個字母的字。</p>';
  } else {
    const by = new Map(); ws.forEach(w => { const g = dnGapGid(w, nw); if (!by.has(g)) by.set(g, []); by.get(g).push(w); });
    if (by.has('@nw')) by.get('@nw').sort((a, b) => nw.get(dnKey(b.t)) - nw.get(dnKey(a.t)));
    const gs = Array.from(by.entries()).sort((a, b) => { const A = dnArt(a[0]), B = dnArt(b[0]); return (b[0] === '@nw') - (a[0] === '@nw') || (A && B ? artCmp2(A, B) : 0); });
    body = gs.map(([q, l]) => `<div class="mt-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2"><div class="flex items-center gap-2"><button onclick="dnGapTog('${q}')" class="flex-1 min-w-0 text-left font-bold text-sm cursor-pointer">${DN.gmOpen[q] ? '▾' : '▸'} ${q === '@nw' ? '🆕 新單字' : esc(dnArtLabel(q))} <span class="text-xs font-normal text-slate-400">${l.length}</span></button><button onclick="dnGapGrp('${q}')" class="${btn} ${dnPri} !py-1 !px-2.5 text-xs shrink-0">複製提示詞（${l.length}${dnCapTag(l.length)}）</button></div>${DN.gmOpen[q] ? `<div class="mt-1">${l.map(row).join('')}</div>` : ''}</div>`).join('');
  }
  return `<section class="${card} p-4 mb-4">${hd(ws.length)}
    <p class="text-xs text-slate-500 mt-1 leading-relaxed">這些字已經有詳解、但欄位不完整（缺的項目寫在字下面）。分類後展開，按字旁的「複製」就是只含這個字的補齊提示詞，不用進詳解頁；也能整篇／整個字母一次複製。AI 回傳 <code>w?d?_extra.json</code> → json_merge_合併JSON.py 合併 → 重新整理。</p>
    <div class="flex flex-wrap items-center gap-2 mt-3">${mb('art', '依文章')}${mb('abc', 'A–Z')}<span class="ml-auto">${dnCapCtl()}</span></div>${body}</section>`;
}
/* ---------- 🎯 AI 考題維護（單字維護區「AI 考題維護」）----------
   名單＝有詳解、而且「考點還沒全部有 AI 題涵蓋」（尚未出題 > 0）或「有沒有 cov 的舊 AI 題」的字；統計邏輯與 quiz.js 的 qzCovStat 相同（這裡先把 QZ_ITEMS 建索引，幾千個字才算得快）。
   每個字：複製出題提示詞（只新增）／複製更新提示詞（增量更新）＝quiz.js 的 qzWordBankPrompt，不用進詳解頁；
   也能按週／整篇／整個字母分批複製（quiz.js 的 qzBatchPrompt：一批一份提示詞、AI 回一個檔案），畫面顯示共幾批、複製到第幾批。 */
DN.qb = DN.qb || { mode: 'art', open: {}, let: '', cache: null, sig: '' };
const dnQbOk = () => typeof qzCovPoints === 'function' && typeof qzWordBankPrompt === 'function' && typeof qzKey === 'function' && typeof QZ_ITEMS !== 'undefined' && QZ_READY; // QZ_READY：考題檔已下載（ux.js）
function dnQbList(force) {
  if (!dnQbOk()) return [];
  const arts = dnArts(), nEx = arts.reduce((n, a) => n + dnExtraOf(a).length, 0), sig = QZ_ITEMS.length + ':' + arts.length + ':' + nEx;
  if (!force && DN.qb.cache && DN.qb.sig === sig) return DN.qb.cache;
  const idx = new Map();
  QZ_ITEMS.forEach(it => { if (!it || it.retired) return; const k = it.a + '|' + qzKey(it.w || ''); if (!idx.has(k)) idx.set(k, []); idx.get(k).push(it); });
  const seen = new Set(), out = [];
  arts.forEach(a => {
    const aid = idOf(a);
    dnExtraOf(a).forEach(e => {
      const text = String(e.text || e.word || '').trim(); if (!text) return;
      const k = dnKey(text); if (seen.has(k)) return; seen.add(k); // 同一個字只算一次（取最早那一篇的詳解，和 dnExtraSrc 一致）
      try {
        const type = e.type || (/\s/.test(text) ? 'phrase' : 'word'), recs = window.dpWordRecs ? window.dpWordRecs(text) : [], pts = qzCovPoints(e, recs);
        const keys = new Set([qzKey(text), qzKey(e.lemma || text)]), items = []; keys.forEach(kk => (idx.get(aid + '|' + kk) || []).forEach(it => items.push(it)));
        const have = new Set(); let legacy = 0; items.forEach(it => { if (Array.isArray(it.cov) && it.cov.length) it.cov.forEach(c => have.add(String(c))); else legacy++; });
        const unc = pts.filter(q => !have.has(q.id)).length;
        if (pts.length && (unc > 0 || legacy > 0)) out.push({ aid, s: a, e, text, type, n: pts.length, cov: pts.length - unc, unc, items: items.length, legacy });
      } catch (err) { console.error(err); }
    });
  });
  DN.qb.cache = out; DN.qb.sig = sig; return out;
}
function dnQbC(w) { // → qzWordBankPrompt 要的 C（和 dnReviseCtx 同格式）
  let ctx = '';
  if (w.type !== 'sentence' && !isLib(w.s)) { const p = String(w.s.passage || ''), i = p.toLowerCase().indexOf(w.text.toLowerCase()); if (i >= 0) ctx = dnCtxOf(p, i, i + w.text.length, w.text); }
  return { s: w.s, ex: w.e, text: w.text, type: w.type, ctx };
}
/* 分批：一批最多「每批最多」個字，而且考點加起來不超過 DN_QB_PTS（考點多，AI 的回覆就長，容易被截斷）。
   複製過的字記在這台裝置（dailyQbCopied：字 → 複製時還缺幾個考點），重新整理後仍知道複製到第幾批；
   合併後考點數變了，或字不在名單裡了，記號就自動失效。 */
const DN_QB_PTS = 80;
const dnQbK = w => w.aid + '|' + dnKey(w.text), dnQbNeed = w => w.unc || w.legacy;
const dnQbSum = ws => ws.reduce((n, w) => n + w.unc, 0);
function dnQbDone() { if (!DN.qb.done) { try { DN.qb.done = JSON.parse(localStorage.getItem('dailyQbCopied')) || {}; } catch (e) { DN.qb.done = {}; } } return DN.qb.done; }
const dnQbIsDone = w => dnQbDone()[dnQbK(w)] === dnQbNeed(w);
function dnQbMark(ws, on) {
  const old = dnQbDone(), d = {}; dnQbList().forEach(w => { if (dnQbIsDone(w)) d[dnQbK(w)] = old[dnQbK(w)]; }); // 順便清掉失效的記號
  ws.forEach(w => { if (on) d[dnQbK(w)] = dnQbNeed(w); else delete d[dnQbK(w)]; });
  DN.qb.done = d; try { localStorage.setItem('dailyQbCopied', JSON.stringify(d)); } catch (e) {}
}
function dnQbBatches(ws) { // → [[字…]…]；只缺 cov 的舊題（要用更新提示詞）排最後、不和出題的混在同一批
  const N = dnCopyMax(), out = []; let cur = null, n = 0;
  ws.filter(w => w.unc).concat(ws.filter(w => !w.unc)).forEach(w => {
    const c = dnQbNeed(w);
    if (!cur || (N && cur.length >= N) || n + c > DN_QB_PTS || !cur[0].unc !== !w.unc) { out.push(cur = []); n = 0; }
    cur.push(w); n += c;
  });
  return out;
}
function dnQbState(ws) { // → { bs: 全部批次, i: 下一批（全部複製過＝-1）, done: 已複製幾批 }
  const bs = dnQbBatches(ws), ok = bs.map(b => b.every(dnQbIsDone));
  return { bs, i: ok.indexOf(false), done: ok.filter(Boolean).length };
}
function dnQbWs(q) { // 分組代號 → 字：@nw＝新單字、W:1＝第 1 週（W:0＝TSL 字庫）、J:5＝專案（數字是檔案的週次）、L:A＝字母、其他＝文章代號
  const nw = dnQbNwMap(), ws = dnQbList();
  if (q.startsWith('L:')) return ws.filter(w => dnQbL(w) === q.slice(2));
  if (q === '@nw') return ws.filter(w => nw.has(dnKey(w.text))).sort((a, b) => nw.get(dnKey(b.text)) - nw.get(dnKey(a.text)));
  return ws.filter(w => !nw.has(dnKey(w.text)) && (/^[WJ]:/.test(q) ? dnQbWk(w) === q : w.aid === q));
}
const dnQbWk = w => isLib(w.s) ? 'W:0' : (d8n(w.s) ? 'J:' : 'W:') + w.s.week;
const dnQbArt = q => DATA.find(x => q[0] === 'J' && x.week == q.slice(2) && d8n(x)); // 專案的代表文章
const dnQbNm = q => q === '@nw' ? '🆕 新單字' : q === 'W:0' ? 'TSL 字庫' : q.startsWith('W:') ? 'W' + q.slice(2) : q.startsWith('J:') ? `${projOf(q.slice(2)).code}${projOf(q.slice(2)).no} ${projName(dnQbArt(q))}` : q.startsWith('L:') ? q.slice(2) : dnArtLabel(q);
function dnQbCopy(q, prev) { // 複製這一組的下一批；prev＝再複製一次上一批
  const st = dnQbState(dnQbWs(q)), i = prev ? (st.i < 0 ? st.bs.length : st.i) - 1 : st.i; if (!st.bs[i]) return;
  const pick = prev ? st.bs[i] : st.bs[i].filter(w => !dnQbIsDone(w)); // 這一批裡已經從別處複製過的字不重複給
  const z = v => String(v).padStart(2, '0'), d = new Date(), pre = q === '@nw' ? 'new' : q.startsWith('L:') ? 'az' : q.startsWith('J:') ? `w${q.slice(2)}d8` : q.toLowerCase().replace(':', '');
  const fname = `${pre}_quiz_${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}.json`; // 每次複製都不同名，分批的檔案不會互相蓋掉
  auCopy(pick[0].unc ? qzBatchPrompt(pick.map(dnQbC), fname) : pick.map(w => qzWordBankPrompt(dnQbC(w), 'update')).join('\n\n==================== 下一份（獨立的任務，請另存一個檔案） ====================\n\n'));
  dnQbMark(pick, true); render();
  dnToast(`已複製 ${dnQbNm(q)} 第 ${i + 1}／${st.bs.length} 批（${pick.length} 個字），貼給 AI`);
}
function dnQbReset(q) { dnQbMark(dnQbWs(q), false); render(); }
function dnQbBtns(q, ws) { // 複製鈕＋進度
  const st = dnQbState(ws), nb = st.bs.length, all = st.i < 0;
  const lk = 'text-xs text-indigo-600 dark:text-indigo-400 underline cursor-pointer';
  return { btn: all ? `<button onclick="dnQbReset('${q}')" class="${btn} ${dnLine} !py-1 !px-2.5 text-xs shrink-0" title="清掉複製記號，從第 1 批重新複製">重新開始</button>`
      : `<button onclick="dnQbCopy('${q}')" class="${btn} ${dnPri} !py-1 !px-2.5 text-xs shrink-0">${nb > 1 ? `複製第 ${st.i + 1}／${nb} 批` : '複製提示詞'}</button>`,
    info: st.done || all ? `<p class="text-xs text-emerald-600 dark:text-emerald-400 mt-1">✓ 已複製 ${st.done}／${nb} 批${all ? '，等合併' : ''}　${all || st.i > 0 ? `<button onclick="dnQbCopy('${q}',1)" class="${lk}">再複製上一批</button>` : ''}</p>` : '' };
}
/* 新單字來的字：新單字清單裡的字＋由新單字入庫的項目（m.nw，從清單移除後仍認得）。每次畫面重算，不放進 dnQbList 的快取。值＝加入時間，新的排前面 */
function dnQbNwMap() {
  const map = new Map(), put = (t, at) => { const k = dnKey(t); map.set(k, Math.max(map.get(k) || 0, +at || 0)); };
  if (typeof nwList === 'function') nwList().forEach(n => put(n.text, n.created));
  dnMarks().forEach(m => { if (m.nw) put(m.text, m.created); });
  return map;
}
const dnQbFind = el => dnQbList().find(w => w.aid === el.dataset.q && dnKey(w.text) === dnKey(el.dataset.t));
function dnQbOne(el, mode) { const w = dnQbFind(el), t = w && qzWordBankPrompt(dnQbC(w), mode); if (t) { auCopy(t); dnToast(`已複製「${w.text}」的${mode === 'update' ? '更新' : '出題'}提示詞，貼給 AI`); } }
function dnQbView(el) { const w = dnQbFind(el); if (w) dnOpenExtra(w.aid, w.text); }
const dnQbL = w => (dnKey(w.text).replace(/[^a-z]/g, '')[0] || '#').toUpperCase();
function dnQbTog(q) { DN.qb.open[q] = !DN.qb.open[q]; render(); }
function dnQbLet(L) { DN.qb.let = DN.qb.let === L ? '' : L; render(); }
function dnQbMode(m) { DN.qb.mode = m; render(); }
function dnQbRefresh() { dnQbList(true); render(); dnToast('已重新計算'); }
function dnQbSec() {
  if (!QZ_READY) return `<section class="${card} p-4 mb-4"><p class="text-sm text-slate-500">⏳ 考題載入中…</p></section>`;
  if (!dnQbOk()) return `<section class="${card} p-4 mb-4"><p class="text-sm text-amber-600 dark:text-amber-400">讀不到 quiz.js 的出題功能（qzCovPoints／qzWordBankPrompt），無法列出 AI 考題。</p></section>`;
  const ws = dnQbList(), hd = n => `<h3 class="font-bold text-sm">🎯 AI 考題維護 <span class="text-xs font-normal text-slate-400">${n} 字</span></h3>`;
  if (!ws.length) return `<section class="${card} p-4 mb-4">${hd(0)}<p class="text-xs text-emerald-600 dark:text-emerald-400 mt-1">✔ 所有有詳解的字，考點都已有 AI 題涵蓋。</p><div class="mt-3"><button onclick="dnQbRefresh()" class="${btn} ${dnLine} !py-1 !px-2.5 text-xs">重新計算</button></div></section>`;
  const nw = dnQbNwMap();
  const mb = (m, t) => `<button onclick="dnQbMode('${m}')" class="${btn} !py-1.5 !px-3 text-xs ${DN.qb.mode === m ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}">${t}</button>`;
  const sub = w => `考點 ${w.n}・已涵蓋 ${w.cov}・尚未出題 ${w.unc}・AI 題 ${w.items}${w.legacy ? `・舊題無 cov ${w.legacy}` : ''}`;
  const row = w => `<div class="py-2 flex items-start gap-2 border-t border-slate-100 dark:border-slate-800"><div class="min-w-0 flex-1"><b class="text-sm break-words">${esc(w.text)}</b><span class="${dnChip} ml-1.5">${DNT[w.type] || w.type}</span>${nw.has(dnKey(w.text)) ? `<span class="${dnChip} ml-1.5">🆕 ${esc(dnLabV(w.s))}</span>` : ''}<p class="text-xs ${w.unc ? 'text-amber-700 dark:text-amber-400' : 'text-slate-500'} mt-0.5 leading-relaxed">${esc(sub(w))}</p></div><button onclick="dnQbView(this)" data-q="${esc(w.aid)}" data-t="${esc(w.text)}" class="${dnSm} shrink-0" title="看詳解">📖</button><button onclick="dnQbOne(this,'new')" data-q="${esc(w.aid)}" data-t="${esc(w.text)}" class="${btn} ${w.unc ? dnPri : dnLine} !py-1 !px-2.5 text-xs shrink-0" title="只新增題目，不動舊題">出題</button><button onclick="dnQbOne(this,'update')" data-q="${esc(w.aid)}" data-t="${esc(w.text)}" class="${btn} ${w.unc ? dnLine : dnPri} !py-1 !px-2.5 text-xs shrink-0" title="增量更新：保留舊題、補 cov">更新</button></div>`;
  let body = '';
  if (DN.qb.mode === 'abc') {
    const by = {}; ws.forEach(w => (by[dnQbL(w)] = by[dnQbL(w)] || []).push(w));
    const Ls = Object.keys(by).sort();
    body = `<div class="flex flex-wrap gap-1.5 mt-3">${Ls.map(L => `<button onclick="dnQbLet('${L}')" class="${btn} !py-1 !px-2.5 text-xs ${DN.qb.let === L ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}">${L} <span class="opacity-70">${by[L].length}</span></button>`).join('')}</div>`;
    const L = DN.qb.let, l = L && by[L];
    if (l) { const c = dnQbBtns('L:' + L, l); body += `<div class="mt-3"><div class="flex flex-wrap items-center justify-between gap-2 mb-1"><b class="text-sm">${L}　<span class="text-xs font-normal text-slate-400">${l.length} 字</span></b>${c.btn}</div>${c.info}${l.slice().sort((a, b) => dnKey(a.text).localeCompare(dnKey(b.text))).map(row).join('')}</div>`; }
    else body += '<p class="text-xs text-slate-400 mt-3">點上面的字母，展開那個字母的字。</p>';
  } else {
    const by = new Map(), add = (g, w) => { if (!by.has(g)) by.set(g, []); by.get(g).push(w); };
    ws.forEach(w => add(nw.has(dnKey(w.text)) ? '@nw' : dnQbWk(w), w));
    const ord = q => q === '@nw' ? -1 : q === 'W:0' ? 1e6 : q[0] === 'J' ? (dnQbArt(q) ? volIdx(dnQbArt(q)) * 1000 + projOf(q.slice(2)).no : 9e5) : +q.slice(2), gs = Array.from(by.keys()).sort((a, b) => ord(a) - ord(b)); // 新單字最前面、Toeic Daily 的 W1、W2…、各本的專案、TSL 字庫最後
    const grp = (q, inner, box) => { const l = dnQbWs(q), c = dnQbBtns(q, l), op = DN.qb.open[q];
      return `<div class="${box}"><div class="flex items-center gap-2"><button onclick="dnQbTog('${q}')" class="flex-1 min-w-0 text-left font-bold text-sm cursor-pointer">${op ? '▾' : '▸'} ${esc(dnQbNm(q))} <span class="text-xs font-normal text-slate-400">${l.length} 字・缺約 ${dnQbSum(l)} 題</span></button>${c.btn}</div>${c.info}${op ? `<div class="mt-1">${inner(l)}</div>` : ''}</div>`; };
    const rows = l => l.map(row).join(''), day = l => Array.from(new Set(l.map(w => w.aid))).map(a => grp(a, rows, 'py-2 pl-3 border-t border-slate-100 dark:border-slate-800')).join('');
    const vn = q => q === '@nw' || q === 'W:0' ? '' : q[0] === 'J' ? (volList().find(v => dnQbArt(q) && v.id === volOf(dnQbArt(q))) || {}).name || '' : 'Toeic Daily'; let pv = '';
    body = gs.map(q => { const v = vn(q), hd2 = v && v !== pv ? `<p class="text-xs font-semibold text-slate-500 mt-4">📘 ${esc(v)}</p>` : q === 'W:0' ? '<div class="mt-4"></div>' : ''; pv = v; return hd2 + grp(q, q === '@nw' || q === 'W:0' ? rows : day, 'mt-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2'); }).join('');
  }
  return `<section class="${card} p-4 mb-4">${hd(ws.length)}
    <p class="text-xs text-slate-500 mt-1 leading-relaxed">這些字有詳解，但還有內容沒出題。按「複製第 1 批」→ 貼給 AI → 存下 AI 給的檔案 → 再按一次複製下一批。幾批的檔案可以一起用 json_merge_合併JSON.py 合併，合併後重新整理。</p>
    <p class="text-xs text-slate-500 mt-1 leading-relaxed">每批最多約 ${DN_QB_PTS} 題，避免 AI 的回覆太長被截斷。點開可以看每一天、每個字；單字旁的「出題」只新增題目，「更新」用在詳解改過之後。</p>
    <div class="flex flex-wrap items-center gap-2 mt-3">${mb('art', '依本（週次／專案）')}${mb('abc', 'A–Z')}<button onclick="dnQbRefresh()" class="${btn} ${dnLine} !py-1 !px-2.5 text-xs" title="合併新題或改詳解後，重新計算名單">重新計算</button><span class="ml-auto">${dnCapCtl()}</span></div>${body}</section>`;
}
function dnRenderQbank() {
  main.innerHTML = `<header class="mb-4 flex items-center gap-3">${dnBackBtn()}<h2 class="text-xl md:text-2xl font-bold">🎯 AI 考題維護</h2></header>` + dnQbSec();
}
/* ---------- 🧪 測驗回報（獨立一區；單字維護區的方塊進來）----------
   只放 kind＝quiz 的回報（作答時按「⚑ 回報」記下的題目問題）。詳解／文稿／音檔等回報留在「⚑ 詳解回報」頁。
   可「依文章」或「依字（A–Z）」分類；每一筆、每個字、每篇文章都能單獨「複製修復提示詞」（只含那幾筆待處理回報），不用進詳解頁。
   提示詞沿用 dnRpPrompt(true, 回報編號陣列)；AI 回的 reports-ai-….json 用這裡的「匯入合併 JSON」，{文章}_quiz.json／w?d?_extra.json 用 json_merge_合併JSON.py。 */
DN.qr = DN.qr || { mode: 'art', open: {}, f: '' };
const dnQrAll = () => dnReports().filter(r => r.kind === 'quiz').sort((a, b) => b.created - a.created);
const dnQrWord = r => String((r.snap && r.snap.w) || r.ref || '').trim() || '（未標示）';
const dnQrTodo = rs => rs.filter(r => r.status === 'open' || r.status === 'fixing');
function dnQrCopy(rs, key) { // rs：要複製的回報；key＝分批識別（省略＝不分批，例如單筆）
  const td = dnQrTodo(rs).sort((a, b) => a.created - b.created); if (!td.length) { dnToast('這裡沒有待處理的回報'); return; }
  const b = key ? dnBatchPick('qr:' + key, td.map(r => r.id + r.status).join(','), td.length) : { i: 0, nb: 1, lo: 0, hi: td.length }, pick = td.slice(b.lo, b.hi);
  dnRpPrompt(true, pick.map(r => r.id));
  if (b.nb > 1) setTimeout(() => dnToast(dnBatchMsg(b, pick.length).replace('個字', '筆回報')), 50);
}
const dnQrById = id => dnReports().find(r => r.id === id);
function dnQrOne(id) { const r = dnQrById(id); if (r) dnQrCopy([r]); }
function dnQrGrp(k) { dnQrCopy(dnQrAll().filter(r => (DN.qr.mode === 'art' ? r.qid : dnKey(dnQrWord(r))) === k), 'g:' + DN.qr.mode + ':' + k); }
function dnQrTog(k) { DN.qr.open[k] = !DN.qr.open[k]; render(); }
function dnQrMode(m) { DN.qr.mode = m; render(); }
function dnQrF(v) { DN.qr.f = DN.qr.f === v ? '' : v; render(); }
/* 回報回覆檔 reports_ai.json（json_merge_合併JSON.py 合併 reports-ai-….json 產生）：打開回報頁時自動套用，不用手動匯入。
   只更新這個瀏覽器裡已有的回報（同 id），只改狀態與管理員備註；本機的更新時間較新（例如自己標了「已修正」）就不動。 */
let dnPullAt = 0;
async function dnPullReports() {
  if (Date.now() - dnPullAt < 10000) return; dnPullAt = Date.now();
  try {
    const res = await fetch('reports_ai.json', { cache: 'no-cache' }); if (!res.ok) return;
    const j = await res.json(); let n = 0;
    (Array.isArray(j.items) ? j.items : []).forEach(r => {
      const o = r && dnReports().find(q => q.id === r.id);
      if (!o || !DRS[r.status] || !(+r.updated > o.updated)) return;
      Object.assign(o, { status: r.status, adminNote: String(r.adminNote || ''), updated: +r.updated }); delete o.me; n++;
    });
    if (n) { save(); dnToast('已套用 ' + n + ' 筆回報回覆'); render(); }
  } catch (e) {} // 還沒有檔案
}
function dnQrSec() {
  dnPullReports();
  const only = mtTodo(), sts = Object.keys(DRS).filter(k => !only || k === 'open' || k === 'fixing'); if (!sts.includes(DN.qr.f)) DN.qr.f = '';
  const all0 = dnQrAll(), todo = dnQrTodo(all0), all = only ? todo : all0, hid = all0.length - all.length, list = all.filter(r => !DN.qr.f || r.status === DN.qr.f);
  const fb = (v, label, n) => `<button onclick="dnQrF('${v}')" class="${btn} !py-1.5 !px-3 text-xs ${DN.qr.f === v ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}">${label} <span class="opacity-70">${n}</span></button>`;
  const mb = (m, t) => `<button onclick="dnQrMode('${m}')" class="${btn} !py-1.5 !px-3 text-xs ${DN.qr.mode === m ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}">${t}</button>`;
  const one = r => dnQrTodo([r]).length ? `<button onclick="dnQrOne('${r.id}')" class="${dnSm} ml-auto" title="只複製這一筆回報的修復提示詞">🛠 複製這筆提示詞</button>` : '';
  const by = new Map(); list.forEach(r => { const k = DN.qr.mode === 'art' ? r.qid : dnKey(dnQrWord(r)); if (!by.has(k)) by.set(k, []); by.get(k).push(r); });
  const gs = Array.from(by.entries()).sort((a, b) => {
    if (DN.qr.mode === 'art') { const A = dnArt(a[0]), B = dnArt(b[0]); return A && B ? artCmp2(A, B) : String(a[0]).localeCompare(String(b[0])); }
    return String(a[0]).localeCompare(String(b[0]));
  });
  const body = gs.map(([k, l]) => {
    const t = dnQrTodo(l).length, name = DN.qr.mode === 'art' ? dnArtLabel(k) : dnQrWord(l[0]), open = !!DN.qr.open[DN.qr.mode + k];
    return `<div class="mt-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2"><div class="flex items-center gap-2"><button onclick="dnQrTog(this.dataset.k)" data-k="${esc(DN.qr.mode + k)}" class="flex-1 min-w-0 text-left font-bold text-sm cursor-pointer break-words">${open ? '▾' : '▸'} ${esc(name)} <span class="text-xs font-normal ${t ? 'text-amber-700 dark:text-amber-400' : 'text-slate-400'}">${l.length} 筆${t ? '・待處理 ' + t : ''}</span></button>${t ? `<button onclick="dnQrGrp(this.dataset.k)" data-k="${esc(k)}" class="${btn} ${dnPri} !py-1 !px-2.5 text-xs shrink-0">複製提示詞（${t}${dnCapTag(t)}）</button>` : ''}</div>${open ? `<div class="mt-2">${l.map(r => dnRpCard(r, one(r))).join('')}</div>` : ''}</div>`;
  }).join('');
  return `<section class="${card} p-4 mb-4"><h3 class="font-bold text-sm">🧪 測驗回報 <span class="text-xs font-normal text-slate-400">共 ${all.length} 筆・待處理 ${todo.length}</span></h3>
    <p class="text-xs text-slate-500 mt-1 leading-relaxed">只放「題目／答案／解析」類的回報。按「複製提示詞」貼給 AI（只含那幾筆待處理的回報，附題目快照、這個字的詳解、出題程式碼），AI 會判斷要改詳解 JSON、AI 題庫或 JS。</p>
    <div class="flex flex-wrap gap-2 mt-3">${sts.map(k => fb(k, DRS[k], all.filter(r => r.status === k).length)).join('')}</div>
    <div class="flex flex-wrap items-center gap-2 mt-3">${mb('art', '依文章')}${mb('abc', '依字（A–Z）')}<span class="ml-auto">${dnCapCtl()}</span></div>
    <div class="flex flex-wrap gap-2 mt-3 pt-3 border-t border-slate-200 dark:border-slate-800"><button onclick="dnQrCopy(dnQrAll(), 'all')" ${todo.length ? '' : 'disabled'} class="${btn} ${dnLine} !py-1.5 text-xs${todo.length ? '' : ' opacity-40'}" title="全部待處理的測驗回報（太多會分批）">🛠 複製全部待處理（${todo.length}${dnCapTag(todo.length)}）</button><button onclick="dnRpExportJs('quiz')" ${todo.length ? '' : 'disabled'} class="${btn} ${dnLine} !py-1.5 text-xs${todo.length ? '' : ' opacity-40'}" title="把待處理測驗回報會用到的 quiz.js 程式碼（出題段落＋共用函式）存成檔案，AI 要看更多程式碼時給它">📄 匯出所需 JS</button><label class="${btn} ${dnLine} !py-1.5 text-xs cursor-pointer">匯入合併 JSON<input type="file" accept=".json,application/json" class="hidden" onchange="dnImportReports(this)"></label></div>
    <p class="text-xs text-slate-400 mt-2 leading-relaxed">🛠 流程：複製提示詞貼給 AI → AI 產生 reports-ai-….json（每筆回報的狀態＋管理員回覆，這裡「匯入合併 JSON」）；要改內容時另有 {文章}_quiz.json（AI 題庫）或 w?d?_extra.json（詳解），存檔後用 json_merge_合併JSON.py 合併；要改 JS 的，AI 會給修改片段。合併修正檔、push 後，那則回報會自動從雲端清掉；改 JS 或不用改的，自己標「已修正／不處理」。回報只存在這個瀏覽器，手機的回報請先在「⚑ 詳解回報」頁「匯出 JSON」，再到這裡匯入合併。</p></section>
    ${mtHid(hid, '筆')}${all.length ? (list.length ? body : '<p class="text-sm text-slate-400 text-center py-6">沒有符合篩選的回報。</p>') : hid ? `<p class="text-sm text-emerald-600 dark:text-emerald-400 text-center py-10">${mtOk}</p>` : '<p class="text-sm text-slate-400 text-center py-10">目前沒有測驗回報。作答時按題目旁的「⚑ 回報」即可記錄。</p>'}`;
}
function dnRenderQrep() {
  main.innerHTML = `<header class="mb-4 flex items-center gap-3">${dnBackBtn()}<h2 class="text-xl md:text-2xl font-bold">🧪 測驗回報</h2></header>` + dnQrSec();
}
function dnRenderReports() {
  dnPullReports();
  const only = mtTodo(), sts = Object.keys(DRS).filter(k => !only || k === 'open' || k === 'fixing'); if (!sts.includes(DN.rf)) DN.rf = null; // py 開的維護區：只列待處理／處理中
  const all0 = dnReports().filter(r => r.kind !== 'quiz').slice().sort((a, b) => b.created - a.created), all = only ? dnQrTodo(all0) : all0; // 測驗類回報另放「🧪 測驗回報」頁
  const list = all.filter(r => (!DN.rf || r.status === DN.rf) && (!DN.rkf || r.kind === DN.rkf)), hid = all0.length - all.length;
  const fb = (k, v, label, n) => `<button onclick="dnSetF('${k}','${v}')" class="${btn} !py-1.5 !px-3 text-xs ${DN[k] === v ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}">${label} <span class="opacity-70">${n}</span></button>`;
  main.innerHTML = `<header class="mb-4 flex items-center gap-3">${dnBackBtn()}<h2 class="text-xl md:text-2xl font-bold">⚑ 詳解回報</h2></header>
    ${dnGapSec()}
    <div class="${card} p-4 mb-4"><div class="flex flex-wrap gap-2">${sts.map(k => fb('rf', k, DRS[k], all.filter(r => r.status === k).length)).join('')}</div>
    <div class="flex flex-wrap gap-2 mt-2">${Object.keys(DRK).filter(k => k !== 'quiz').map(k => fb('rkf', k, DRK[k], all.filter(r => r.kind === k).length)).join('')}</div>
    <div class="flex flex-wrap gap-2 mt-3 pt-3 border-t border-slate-200 dark:border-slate-800"><button onclick="dnRpPrompt(true, 'nq')" ${dnOpenRpN(0, 'nq') ? '' : 'disabled'} class="${btn} ${dnLine} !py-1.5 text-xs${dnOpenRpN(0, 'nq') ? '' : ' opacity-40'}" title="含這個字的詳解 JSON、題目原文、出題程式碼；AI 判斷要改 JSON（你合併）還是改 JS">🛠 複製修復提示詞（${dnOpenRpN(0, 'nq')}）</button><button onclick="dnExportReports('json')" class="${btn} ${dnLine} !py-1.5 text-xs">匯出 JSON</button><button onclick="dnExportReports('csv')" class="${btn} ${dnLine} !py-1.5 text-xs">匯出 CSV（Excel）</button>
    <label class="${btn} ${dnLine} !py-1.5 text-xs cursor-pointer">匯入合併 JSON<input type="file" accept=".json,application/json" class="hidden" onchange="dnImportReports(this)"></label></div>
    <p class="text-xs text-slate-400 mt-2">回報只存在這個瀏覽器的 localStorage。要彙整時，從手機「匯出 JSON」傳到電腦，再在這裡「匯入合併」（以編號去重，較新的版本優先）。</p>
    <p class="text-xs text-slate-400 mt-1">🛠 流程：按「複製修復提示詞」貼給 AI（測驗題的回報請到「🧪 測驗回報」處理）→ AI 判斷改 JSON（存檔後用 json_merge_合併JSON.py 合併）還是改 JS（給你修改片段），並產生 JSON（每筆回報的狀態＋管理員回覆）→ 這裡「匯入合併 JSON」。合併修正檔、push 後，那則回報會自動從雲端清掉；改 JS 或不用改的，自己標「已修正／不處理」。</p></div>
    ${mtHid(hid, '筆')}${list.length ? `<p class="text-xs text-slate-500 mb-2">共 ${list.length} 筆</p>` + list.map(dnRpCard).join('') : `<p class="text-sm text-slate-400 text-center py-10">${all.length ? '沒有符合篩選的回報。' : hid ? mtOk : '目前沒有回報。閱讀或作答時按「⚑ 回報」即可記錄。'}</p>`}`;
}
/* 🤖 回報 → AI 提示詞：只收「待處理／處理中」的回報，每筆附上當時的內容與相關資料（題目快照、這個字目前的詳解、文章原文）。
   AI 回的 JSON＝{ app, v, reports:[{ id, qid, status, adminNote, updated }] }，用「匯入合併 JSON」套用（只更新狀態與管理員備註）。
   要改詳解／題目內容的，另走詳解頁的「重整」（它的提示詞會附上這個字還沒處理的回報），所以這裡不要求 AI 輸出 extra_vocab／quiz_items。 */
/* 🛠 修復模式（dnRpPrompt(true)）：同一批回報，但提示詞多附「這個字的詳解 JSON、AI 補寫題原文、產生這種自動題的 quiz.js 程式碼」，
   讓 AI 自己判斷根因在哪、要改 JSON（w?d?_extra.json／{a}_quiz.json，用 json_merge_合併JSON.py 合併）還是改 JS（給 str_replace 式的修改）。 */
async function dnRpQuizJs() { // 抓 quiz.js 原始碼（給 AI 看出題邏輯）；抓不到回空字串
  try { const r = await fetch('quiz.js', { cache: 'no-store' }); return r.ok ? await r.text() : ''; } catch (e) { return ''; }
}
function dnRpCodeFor(js, ref) { // 自動題的題目鍵（文章|字|題型代碼|…）→ quiz.js 裡產生這種題目的那一段
  const p = String(ref || '').split('|'); if (!js || p.length < 3) return null;
  const code = p[2], L = js.split('\n');
  let i = L.findIndex(l => l.includes("id('" + code + "|") || l.includes("id('" + code + "')"));
  if (i < 0) i = L.findIndex(l => l.includes('|' + code + '`'));
  if (i < 0) return null;
  const a = Math.max(0, i - 6), b = Math.min(L.length, i + 3), t = L.slice(a, b).join('\n');
  return { from: a + 1, to: b, text: t.length > 4500 ? t.slice(0, 4500) + '…（後面略）' : t };
}
async function dnRpPrompt(fix, sel) { // sel：'quiz'／'nq'／回報編號陣列；省略＝全部待處理
  const rs = dnReports().filter(r => (r.status === 'open' || r.status === 'fixing') && dnRpSel(r, sel)).sort((a, b) => a.created - b.created);
  if (!rs.length) { dnToast('沒有待處理的回報'); return; }
  const now = Date.now(), seen = new Set(), CAP = 60000; let used = 0;
  const QJS = fix && rs.some(r => r.kind === 'quiz') ? await dnRpQuizJs() : '';
  const clip = (t, n) => { t = String(t || ''); return t.length > n ? t.slice(0, n) + '…（後面略）' : t; };
  const e0 = (src, e) => !!(src && e && src.week != null && src.day != null);
  const blocks = rs.map((r, i) => {
    const x = dnArt(r.qid), sn = r.snap, O = [];
    const w = r.kind === 'quiz' ? String((sn && sn.w) || '') : r.kind === 'vocab' ? String(r.ref || '') : '';
    O.push(`### 回報 ${i + 1}｜id＝${r.id}｜回報碼＝${dnRpTok(r, now)}｜qid＝${r.qid}（${x ? dnArtLabel(r.qid) : '文章已不存在'}）｜類型：${DRK[r.kind] || r.kind}${r.ref ? '｜位置：' + r.ref : ''}｜目前狀態：${DRS[r.status]}｜回報時間：${dnTime(r.created)}`);
    O.push('回報內容：' + String(r.note || '').replace(/\s+/g, ' ').trim());
    if (r.adminNote) O.push('先前的管理員備註：' + String(r.adminNote).replace(/\s+/g, ' ').trim());
    if (sn && sn.q) {
      O.push('題目（回報當時）：' + sn.q, '選項：' + (sn.opts || []).map((t, j) => 'ABCD'[j] + '. ' + t + (dnHasAns(sn.ans, j) ? '（正解）' : '') + (dnHasAns(sn.sel, j) && !dnHasAns(sn.ans, j) ? '（回報人選）' : '')).join('　'));
      const why = [].concat(sn.why || []).filter(Boolean).join(' '); if (why) O.push('原解析：' + why);
      if (sn.src || sn.kind) O.push('題目來源：' + (sn.org === 'deep' ? '深入詳解題' : sn.org === 'computer' ? '電腦題' : sn.org === 'ai' || sn.src === 'ai' ? 'AI 補寫題' : sn.src === 'auto' ? '程式自動題' : String(sn.src || '')) + (sn.kind ? '（' + sn.kind + '）' : ''));
    }
    if (w && x) {
      const src = dnExtraSrc(x, w), e = src && dnFindExtra(src, w), k = dnKey(w);
      if (e && seen.has(k)) O.push(`（「${w}」目前的詳解已附在前面的回報裡）`);
      else if (e) { const t = JSON.stringify(e); if (used + t.length <= CAP) { seen.add(k); used += t.length; O.push(`「${w}」目前的詳解（${dnLabel(src)}）：`, '```json', t, '```'); } else O.push(`（「${w}」的詳解太長，這次沒附；需要時請我再貼）`); }
      else O.push(`（找不到「${w}」的詳解）`);
      if (fix && e0(src, e)) O.push(`這個字的詳解放在 W${src.week}D${src.day}（輸出 extra_vocab 時 week＝${src.week}、day＝${src.day}）`);
    } else if (x && (r.kind === 'passage' || r.kind === 'zh')) {
      const k = r.qid + '|' + r.kind;
      if (seen.has(k)) O.push('（這篇的文稿已附在前面的回報裡）'); else { seen.add(k); O.push('英文文稿：' + clip(x.passage, 3000)); if (r.kind === 'zh') O.push('中文翻譯：' + clip(x.zh, 3000)); }
    }
    if (fix && r.kind === 'quiz') { // 題目的出處：AI 補寫題給原文；程式自動題給出題程式碼
      const ai = typeof QZ_ITEMS !== 'undefined' ? QZ_ITEMS.find(it => it && it.id === r.ref) : null;
      if (ai) O.push('這題是 AI 補寫題（quiz_items.json 的原文）：', '```json', JSON.stringify(ai), '```');
      else {
        O.push('這題是程式自動題，題目鍵＝' + (r.ref || '（沒有）') + '（格式：文章｜字｜題型代碼｜…）。');
        const c = dnRpCodeFor(QJS, r.ref);
        if (c) O.push(`產生這種題目的 quiz.js 程式碼（約第 ${c.from}–${c.to} 行）：`, '```js', c.text, '```');
        else O.push(QJS ? '（在 quiz.js 找不到這個題型代碼對應的程式碼；需要時請告訴我要看哪個函式）' : '（沒讀到 quiz.js；需要程式碼時請告訴我要貼哪一段）');
      }
    }
    return O.join('\n');
  });
  const stamp = dnStamp();
  const qHead = QJS ? QJS.slice(0, Math.max(0, QJS.indexOf('*/')) + 2).slice(0, 3500) : '';
  if (fix) {
    auCopy(`你是 TOEIC 英語教材編輯，也是這個網站（TOEIC Daily Coach，純前端 HTML／JS＋JSON 資料）的維護工程師。下面是使用者回報、還沒處理的問題（共 ${rs.length} 筆），每筆附有回報當時的內容與相關資料。請你找出根因，並直接告訴我「要改 JSON 讓我合併，還是改 JS」，再把修正內容給我。

【網站怎麼運作（讓你判斷改哪裡）】
・詳解資料在 daily.json 的 extra_vocab；我用 json_merge_合併JSON.py（每日文章）合併你輸出的 w{週}d{天}_extra.json，合併時以 text 為鍵「整筆取代」舊的。
・單字測驗的題目大部分不是存好的，而是 quiz.js 從詳解即時「自動產生」的（題目鍵＝文章｜字｜題型代碼｜…）。AI 補寫的文法／片語題才存在 quiz_items.json（用 {文章}_quiz.json 合併，同 id 覆蓋）。
・所以回報的根因可能在三處：① 詳解內容（改 JSON）② AI 補寫題（改 quiz_items）③ 出題／顯示的程式規則（改 JS）。

【請逐筆做這四件事】
1. 判斷回報成立嗎：先查證使用者說的對不對。使用者若只是在「發問」，就直接回答；回報不對就明說並解釋原因，不要為了附和而說成立。
2. 找根因、決定怎麼修（四選一，寫在 adminNote 開頭）：
   - 【改JSON】問題只在這個字詳解的內容（例句、diff、kind、zh…），改資料就能根治 → 輸出 w{週}d{天}_extra.json。
   - 【改題庫】AI 補寫題有誤 → 輸出 {文章}_quiz.json。
   - 【改JS】出題或顯示的「規則」本身有缺陷，同樣的問題會在別的字重演，或資料怎麼改都躲不掉（例如程式規則讓兩個選項都成立）→ 給程式碼修改。說明為什麼不能只靠改資料，以及這個修改會影響哪些題型。
   - 【不用改】回報不成立，或已在 adminNote 回答完。
   原則：改資料能根治就改資料；會在別的字重演才改 JS。
3. 決定 status：改 JSON／題庫／JS → "fixing"；不用改 → "wontfix"；資訊不夠、無法判斷 → "open"（在 adminNote 說明還缺什麼）。
4. adminNote（繁體中文，對使用者說，2–6 句）：開頭放上面的【標籤】，接著說明原因與改了什麼；發問類舉 1–2 個英文例句（附中文）說明用法差異。

【輸出（依需要產生，檔名照下面寫）】
A. 一定要有：reports-ai-${stamp}.json（UTF-8、純 JSON、不要包 markdown 程式碼框）。每筆回報一筆；id、qid 照抄；updated 一律填 ${now}；只放這五個欄位：
{"app":"toeic-daily-reports","v":1,"reports":[{"id":"","qid":"","status":"fixing","adminNote":"","updated":${now}}]}
B. 改 JSON 時：w{週}d{天}_extra.json＝{ "week": 週, "day": 天, "extra_vocab": [ 完整的一筆 ] }（week／day 用上面各回報標示的位置）。每筆都是「完整的詳解」，會整筆取代舊的：沒問題的欄位逐字照抄，只改有問題的欄位；新增的項目要照該筆裡既有項目的格式寫齊（ipa 用美式、每筆有 cefr、zh、example）。
C. 改題庫時：{文章}_quiz.json＝{"a":"文章代號","quiz_items":[{"id":"","a":"","w":"","src":"","kind":"","stem":"","opts":["","","",""],"ans":0,"why":""}],"skipped":[]}（id 沿用要覆蓋的舊題）。ans：單選寫整數；有 2 個以上明確正解且值得一起學時寫陣列（複選題，至少留 1 個錯的選項）。
B、C 共同規則：${dnRpDoneRule}例：{ "week": 1, "day": 2, "rp_done": ["r…@…"], "extra_vocab": [ … ] }。
D. 改 JS 時：不要輸出整個檔案，在聊天裡用程式碼區塊，每個修改一組：檔名、「原文」（從我附的程式碼逐字複製，要夠長、在檔案裡唯一）、「改成」、一句話說明。需要看別的程式碼才能改，就直接說要哪個檔案的哪個函式（我可以再給你 qzDistract 等共用函式，或整份 quiz.js），不要憑空猜。
聊天裡用繁體中文一行一筆列出結論（回報編號＋判斷＋改哪裡）。檔案都無法產生時，才改成輸出 json 程式碼區塊。

【待處理的回報】
${blocks.join('\n\n')}${qHead ? '\n\n【quiz.js 開頭的說明註解（出題規則總覽）】\n' + qHead : ''}`);
    dnToast(`已複製 ${rs.length} 筆回報的修復提示詞：貼給 AI → 依它的判斷合併 JSON 或改 JS`);
    return;
  }
  auCopy(`你是 TOEIC 英語教材編輯，要幫我處理使用者在「TOEIC Daily Coach」學習網站回報的問題。下面是還沒處理的回報（共 ${rs.length} 筆），每筆附有回報當時的內容與相關資料。

【請逐筆做這三件事】
1. 判斷回報成立嗎：先查證使用者說的對不對（例如題目真的有兩個答案、解析寫錯、翻譯不通順、詳解有誤）。如果使用者其實是在「發問」（例如「為什麼 X 這裡不能這樣用」），就把它當問題直接回答。不要為了附和而說成立；回報不對就明說並解釋原因。
2. 決定 status（只能三選一）：
   - "fixing"：回報成立，內容需要修改（之後我會到該字詳解頁用「重整」去改）。
   - "wontfix"：回報不成立，或只是發問且你已在 adminNote 回答完，不用改內容。
   - "open"：資訊不夠、無法判斷（在 adminNote 說明還缺什麼）。
3. 寫 adminNote（繁體中文，直接對使用者說，2–6 句）：成立 → 說明錯在哪個欄位或哪一句，並給「建議怎麼改」的具體寫法；發問或不成立 → 直接回答原因，舉 1–2 個英文例句（附中文）說明用法差異。不確定就說不確定。
   補充：題目來源是「程式自動題」時，AI 不能直接改題目，請指出問題出在詳解的哪個欄位（例如 en／zh／grammar_note／confusable 的 diff）；是「AI 補寫題」時，請給修正後的題幹、選項、答案與解析。

【輸出】請產生可下載的純 JSON 檔案，檔名 reports-ai-${stamp}.json（UTF-8、不要包 markdown 程式碼框）。聊天裡用繁體中文一行一筆列出結論（回報編號＋判斷），不要貼整份 JSON。無法產生檔案時才改成只輸出一個 json 程式碼區塊。
每一筆回報都要有一筆；id、qid 照抄；updated 一律填 ${now}；只放這五個欄位，不要改其他欄位。格式：
{"app":"toeic-daily-reports","v":1,"reports":[{"id":"","qid":"","status":"fixing","adminNote":"","updated":${now}}]}
（我會用回報頁的「匯入合併 JSON」套用，只會更新狀態與管理員備註。要改詳解或題目內容的部分，我之後另外處理，這次不用輸出 extra_vocab 或 quiz_items。）

【待處理的回報】
${blocks.join('\n\n')}`);
  dnToast(`已複製 ${rs.length} 筆回報的提示詞：貼給 AI → 存成 JSON →「匯入合併 JSON」`);
}
/* 📄 匯出所需 JS：待處理的「題目」回報會用到的 quiz.js 程式碼，存成一個文字檔給 AI。
   內容＝出題規則總覽（開頭註解）＋每筆自動題對應的出題段落（含前後）＋共用的干擾選項函式（字池、不能互當干擾、qzDistract）＋AI 補寫題原文。 */
async function dnRpExportJs(sel) {
  const rs = dnReports().filter(r => (r.status === 'open' || r.status === 'fixing') && r.kind === 'quiz' && dnRpSel(r, sel));
  if (!rs.length) { dnToast('待處理的回報裡沒有「題目」類，不需要匯出程式碼'); return; }
  const js = await dnRpQuizJs(); if (!js) { dnToast('讀不到 quiz.js（要用 http://127.0.0.1 開啟，不能用 file://）'); return; }
  const L = js.split('\n'), O = [], done = new Set();
  const cut = (a, b) => L.slice(Math.max(0, a), Math.min(L.length, b)).join('\n');
  O.push('/* 由「測驗回報 → 匯出所需 JS」產生；以下是 quiz.js 的片段（行號為 quiz.js 的行號）。 */', '', '/* ===== quiz.js 開頭說明（出題規則總覽）===== */', js.slice(0, Math.max(0, js.indexOf('*/')) + 2));
  rs.forEach((r, i) => {
    const ai = typeof QZ_ITEMS !== 'undefined' ? QZ_ITEMS.find(it => it && it.id === r.ref) : null;
    O.push('', `/* ===== 回報 ${i + 1}：${r.ref || ''}｜${String(r.note || '').replace(/\s+/g, ' ').trim()} ===== */`);
    if (ai) { O.push('/* AI 補寫題（quiz_items.json）：*/', '/* ' + JSON.stringify(ai) + ' */'); return; }
    const c = dnRpCodeFor(js, r.ref); if (!c) { O.push('/* 找不到這個題型代碼的出題程式碼 */'); return; }
    const k = c.from + '-' + c.to; if (done.has(k)) { O.push('/* （出題段落同上，第 ' + c.from + '–' + c.to + ' 行）*/'); return; } done.add(k);
    O.push(`/* quiz.js 第 ${Math.max(1, c.from - 6)}–${c.to + 4} 行 */`, cut(c.from - 7, c.to + 4));
  });
  const a = L.findIndex(l => l.includes('字池（拿來做干擾選項）')), b = L.findIndex(l => l.includes('function qzArtPick'));
  if (a >= 0 && b > a) O.push('', `/* ===== 共用：字池／不能互當干擾／qzDistract（quiz.js 第 ${a + 1}–${b} 行）===== */`, cut(a, b));
  dnDownload(`reports-code-${dnStamp()}.js`, O.join('\n'), 'text/javascript;charset=utf-8');
  dnToast(`已匯出 ${rs.length} 筆回報用到的程式碼`);
}
function dnExportReports(fmt) {
  const rs = dnReports(); if (!rs.length) { dnToast('沒有可匯出的回報'); return; }
  const st = dnStamp();
  if (fmt === 'json') { dnDownload(`daily-reports-${st}.json`, JSON.stringify({ app: 'toeic-daily-reports', v: 1, exported: Date.now(), reports: rs }, null, 2), 'application/json'); return; }
  const cell = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const head = ['回報編號', '文章', '位置', '類型', '狀態', '描述', '回報人', '建立時間', '更新時間', '管理員備註', '題目', 'A', 'B', 'C', 'D', '正解', '使用者選'];
  const rows = rs.slice().sort((a, b) => a.created - b.created).map(r => { const s = r.snap;
    return [r.id, r.qid, r.ref || '', DRK[r.kind] || r.kind, DRS[r.status] || r.status, r.note, r.reporter, dnTime(r.created), dnTime(r.updated), r.adminNote, s ? s.q : '',
      ...[0, 1, 2, 3].map(i => s && s.opts[i] != null ? s.opts[i] : ''), s ? dnAbc(s.ans) : '', s ? dnAbc(s.sel) : ''].map(cell).join(','); });
  dnDownload(`daily-reports-${st}.csv`, '\ufeff' + [head.map(cell).join(','), ...rows].join('\r\n'), 'text/csv;charset=utf-8');
}
function dnImportReports(input) {
  const f = input.files[0]; if (!f) return; const fr = new FileReader();
  fr.onload = () => {
    try {
      const j = JSON.parse(fr.result), arr = Array.isArray(j) ? j : j && j.reports;
      if (!Array.isArray(arr)) throw new Error('找不到 reports 陣列');
      let add = 0, upd = 0;
      arr.forEach(r => {
        if (!r || typeof r.id !== 'string' || typeof r.qid !== 'string') return;
        const n = { id: r.id, qid: r.qid, ref: String(r.ref || ''), kind: DRK[r.kind] ? r.kind : 'other', note: String(r.note || ''), reporter: String(r.reporter || ''), status: DRS[r.status] ? r.status : 'open', adminNote: String(r.adminNote || ''), created: +r.created || Date.now(), updated: +r.updated || +r.created || Date.now(), snap: r.snap || null };
        const o = dnReports().find(q => q.id === n.id);
        if (!o) { dnReports().push(n); add++; } else if (n.updated > o.updated) { const P = {}; ['ref', 'kind', 'note', 'reporter', 'status', 'adminNote', 'snap'].forEach(k => { if (r[k] !== undefined) P[k] = n[k]; }); Object.assign(o, P, { updated: n.updated }); upd++; } // 只覆蓋檔案裡有給的欄位：AI 只回 id／qid／status／adminNote／updated 時，不會把描述、題目內容洗掉
      });
      save(); dnToast(`匯入完成：新增 ${add}、更新 ${upd}`); render();
    } catch (e) { alert('匯入失敗：' + e.message); }
  };
  fr.readAsText(f, 'utf-8'); input.value = '';
}

/* ======================= 入庫（在英文文稿選字） ======================= */
/* 選字時 blk.textContent 會連 pron.js 加在畫面上的 🔊🎙0＋ 按鈕文字一起抓進來（入庫的所在句變成「caught up 🔊🎙0＋」）→ 一律先清掉 */
function dnCleanUi(t) { return String(t == null ? '' : t).replace(/\s*[🔊🎙⏹]\uFE0F?(?:\s*[🔊🎙⏹]\uFE0F?)*\s*\d{0,3}\s*[＋+]?/gu, '').replace(/\s+/g, ' ').trim(); }
let DN_MKFIX = false; // 修復一次：以前已經被存進去的所在句（ctx）有 🔊🎙 的，清乾淨並存回
const dnMarks = () => { const a = S.marks || (S.marks = []); if (!DN_MKFIX && a.length) { DN_MKFIX = true; let n = 0; a.forEach(m => { if (m && typeof m.ctx === 'string' && /[🔊🎙]/u.test(m.ctx)) { m.ctx = dnCleanUi(m.ctx); n++; } }); if (n) { try { csQuiet(save); } catch (e) {} } } return a; };
const dnMarksOf = qid => dnMarks().filter(m => m.qid === qid);
const dnExtraOf = x => Array.isArray(x && x.extra_vocab) ? x.extra_vocab : [];
const dnFindExtra = (x, text) => dnExtraOf(x).find(e => dnKey(e.text || e.word) === dnKey(text)); // 只找本篇
/* 同一個字在別篇已有詳解時，沿用那一份：先找本篇，再依週次找其他篇 */
const artCmp2 = (A, B) => (isLib(B) - isLib(A)) || artCmp(A, B); // 畫面分組的順序：TSL 字庫 → 各本（daily.js 的 artCmp）。下面的 dnArts 決定詳解歸哪一篇，要維持週、天順序，不可以改用這個
const dnArts = () => (LIB ? [LIB] : []).concat(DATA.slice().sort((a, b) => a.week - b.week || a.day - b.day)); // 字庫（week 0）排最前面：同一個字的詳解一律以字庫那一筆為主
const dnLabV = a => isLib(a) ? 'TSL 字庫' : wdLab(a, '·'); // 顯示用（專案文章＝P1-1、V1-1）；dnLabel 給 AI 提示詞與比對用，要保留真正的 week／day
const dnLabel = a => isLib(a) ? 'TSL 字庫' : `W${a.week}·D${a.day}`;
/* 詳解對照表：字 → { 哪一篇, 那一筆 }。題庫載入後內容不變，所以只建一次（原本每查一個字都掃過整個題庫，點維護工具要等 1～3 秒） */
let DN_XI = null;
function dnXi() {
  if (DN_XI && DN_XI.d === DATA && DN_XI.l === LIB && DN_XI.n === DATA.length) return DN_XI.map;
  const map = new Map(); dnArts().forEach(a => dnExtraOf(a).forEach(e => { const k = dnKey(e.text || e.word); if (!map.has(k)) map.set(k, { a, e }); }));
  DN_XI = { d: DATA, l: LIB, n: DATA.length, map }; return map;
}
const dnExtraSrc = (x, text) => (dnXi().get(dnKey(text)) || {}).a || null; // 全題庫同一個字只有一份詳解：一律取最早（週、天）有的那一篇，資料裡就算還有重複也不會各顯示各的
const dnFindExtraAny = (x, text) => x ? (dnXi().get(dnKey(text)) || {}).e : undefined;
function dnElsewhere(qid, text) { // 同一個字在「其他篇」的入庫狀態：{ label, merged } 或 null
  for (const a of dnArts()) if (idOf(a) !== qid && dnFindExtra(a, text)) return { label: dnLabV(a), merged: true };
  const k = dnKey(text), o = dnMarks().filter(m => m.qid !== qid && dnKey(m.text) === k && dnArt(m.qid)).sort((a, b) => { const A = dnArt(a.qid), B = dnArt(b.qid); return A.week - B.week || A.day - B.day; })[0];
  return o ? { label: dnLabV(dnArt(o.qid)), merged: false } : null;
}
/* 同一個字在多篇入庫時只算一份：以最早（週、天）那一篇的入庫為「主」，其他篇只標示「共用」，不重複進提示詞、不重複計數 */
/* 「同一個字的主要那一筆」：一次掃過全部標記建好對照表（原本每筆都再掃一遍全部標記並排序 → O(n²)）。
   快取只在同一個事件迴圈內有效，且標記陣列換了、筆數變了就重算；就地改標記的地方（匯入合併）要呼叫 dnPvReset()。 */
let DN_PV = null, DN_PV_T = 0;
const dnPvReset = () => { DN_PV = null; };
function dnPvMap() {
  const a = dnMarks();
  if (DN_PV && DN_PV.arr === a && DN_PV.len === a.length && DN_PV.dl === DATA.length) return DN_PV.map;
  const map = new Map(), art = new Map(), getA = qid => { if (!art.has(qid)) art.set(qid, dnArt(qid) || null); return art.get(qid); };
  const better = (p, q) => { const P = getA(p.qid), Q = getA(q.qid); return (P.week - Q.week || P.day - Q.day || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0)) < 0; };
  a.forEach(m => { if (!m || m.own || !getA(m.qid)) return; const k = dnKey(m.text), cur = map.get(k); if (!cur || better(m, cur)) map.set(k, m); });
  DN_PV = { arr: a, len: a.length, dl: DATA.length, map };
  if (!DN_PV_T) DN_PV_T = setTimeout(() => { DN_PV_T = 0; DN_PV = null; }, 0);
  return map;
}
const dnPrimaryOf = m => dnPvMap().get(dnKey(m.text)) || m;
const dnIsPrimary = m => !m.own && dnPrimaryOf(m).id === m.id; // own＝「本篇入庫（複習用）」：不補詳解、不進提示詞、不算缺口
const dnMerged = m => { const x = dnArt(m.qid); return !!(x && dnExtraSrc(x, m.text)); }; // 本篇或其他篇有詳解都算已寫回
const dnOff = (root, node, off) => { const r = document.createRange(); r.selectNodeContents(root); r.setEnd(node, off); return r.toString().length; };
const dnWordN = t => (String(t).match(/[A-Za-z0-9][A-Za-z0-9'’-]*/g) || []).length;
function dnGuess(p, text, from, to) { // 1 字＝單字；2–6 字＝片語；整句或更長＝句子
  const n = dnWordN(text); if (n <= 1) return 'word';
  const ss = typeof splitSentences === 'function' ? splitSentences(p) : [];
  if (n >= 3 && ss.some(s => Math.abs(s[0] - from) <= 1 && Math.abs(s[1] - to) <= 1)) return 'sentence';
  return n <= 6 ? 'phrase' : 'sentence';
}
function dnCtxOf(p, from, to, text) {
  const ss = typeof splitSentences === 'function' ? splitSentences(p) : [];
  const s = ss.find(a => a[0] <= from && from < a[1]);
  return s ? p.slice(s[0], s[1]).trim() : text;
}
let dnSelT;
document.addEventListener('selectionchange', () => { clearTimeout(dnSelT); dnSelT = setTimeout(dnSelRead, 200); });
/* 全域入庫判斷：已在入庫清單、任何一篇的核心單字、或任何一篇的詳解，都算已在庫 */
function dnBanked(text) {
  const k = dnKey(text), m = dnMarks().find(q => dnKey(q.text) === k);
  if (m) return { where: 'mark', qid: m.qid };
  for (const a of dnArts()) {
    if (dnFindExtra(a, text)) return { where: 'extra', qid: idOf(a) };
    if ((a.vocab || []).some(v => dnKey(v.word) === k)) return { where: 'vocab', qid: idOf(a) };
  }
  return null;
}
function dnSelDetail() { // 詳解頁：選取例句／說明裡的英文字、片語或句子 → 跳出入庫列
  const el = document.getElementById('detail-text'); if (!el) return;
  const s = window.getSelection(); if (!s || !s.rangeCount || s.isCollapsed) return;
  const rg = s.getRangeAt(0); if (!el.contains(rg.startContainer) || !el.contains(rg.endContainer)) return;
  const D = dnDetailData(); if (!D) return;
  const wc = /[A-Za-z0-9'’$%-]/;
  let sn = rg.startContainer, so = rg.startOffset, en = rg.endContainer, eo = rg.endOffset;
  if (sn.nodeType === 3) { const t = sn.nodeValue; while (so > 0 && wc.test(t[so - 1]) && wc.test(t[so] || '')) so--; }      // 選到字的一半 → 補成整個字
  if (en.nodeType === 3) { const t = en.nodeValue; while (eo < t.length && wc.test(t[eo - 1] || '') && wc.test(t[eo])) eo++; }
  const r2 = document.createRange(); try { r2.setStart(sn, so); r2.setEnd(en, eo); } catch (e) { return; }
  let text = dnCleanUi(r2.toString()).replace(/^[\s,;:"“”()]+|[\s,;:"“”()]+$/g, '');
  if (dnWordN(text) <= 6) text = text.replace(/[.!?]+$/, '');
  if (!text || !/[A-Za-z]/.test(text) || /[\u4e00-\u9fff]/.test(text) || text.length > 300) return;
  const host = (sn.nodeType === 3 ? sn.parentElement : sn), blk = host && (host.closest('p') || host.closest('li') || host.closest('h2'));
  let ctx = blk ? (() => { const c = blk.cloneNode(true); c.querySelectorAll('button,.pr-badge').forEach(q => q.remove()); return dnCleanUi(c.textContent); })() : text; // 先拿掉 🔊／🎙／分數／＋ 這些按鈕再取文字
  if (/[\u4e00-\u9fff]/.test(ctx) || ctx.length > 400) ctx = text;
  const n = dnWordN(text);
  DN.sel = { qid: idOf(D.x), text, type: n <= 1 ? 'word' : n <= 6 ? 'phrase' : 'sentence', ctx, src: 'detail', head: D.e.text, ex: snPick(host, text, D) };
  dnBar();
}
/* 文稿的「英文區」有兩種：單語＝#passage-text（整個元素的文字就是 passage，位置從 0 起算）；
   中英對照＝#pair-text 裡每一句英文 .tsent（對應 timing 的 from／to，前後空白已 trim，所以起點要補上被 trim 掉的空白數）。
   入庫位置（from／to）一律是 passage 的字元位置，兩種模式共用同一套，標註的底線在兩種模式下位置完全一致。 */
function dnPairSegs(x) { // [{el, base, len}]：每個英文句的元素、它在 passage 裡的起點、字數
  const root = document.getElementById('pair-text'), tm = x && tmOf(x), p = String((x && x.passage) || ''); if (!root || !Array.isArray(tm)) return [];
  const out = [];
  root.querySelectorAll('.tsent[data-i]').forEach(el => { const t = tm[+el.dataset.i]; if (!t) return; const raw = p.slice(t.from, t.to); out.push({ el, base: t.from + (raw.length - raw.replace(/^\s+/, '').length), len: raw.trim().length }); });
  return out;
}
function dnPairPos(segs, node, off, isEnd) { // 選取端點 → passage 位置；端點落在中文或句子之間時，起點取後面第一個英文句的開頭、終點取前面最後一個英文句的結尾
  const hit = segs.find(s => s.el.contains(node)); if (hit) return hit.base + dnOff(hit.el, node, off);
  if (isEnd) { const b = segs.filter(s => s.el.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING); return b.length ? b[b.length - 1].base + b[b.length - 1].len : null; }
  const a = segs.find(s => s.el.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_PRECEDING); return a ? a.base : null;
}
function dnSelRead() {
  if (cur.view === 'detail') { dnSelDetail(); return; }
  if (cur.view === 'speak') { if (typeof skSelRead === 'function') skSelRead(); return; } // 語音練習「一句一句」：選字入庫（speak.js）
  if (cur.view !== 'day' || !cur.mk) return;
  const el = document.getElementById('passage-text') || document.getElementById('pair-text'); if (!el) return;
  const s = window.getSelection(); if (!s || !s.rangeCount || s.isCollapsed) return;
  const rg = s.getRangeAt(0); if (!el.contains(rg.startContainer) || !el.contains(rg.endContainer)) return;
  const x = find(cur.w, cur.d); if (!x) return;
  const p = String(x.passage || '');
  let a, b;
  if (el.id === 'passage-text') { a = dnOff(el, rg.startContainer, rg.startOffset); b = dnOff(el, rg.endContainer, rg.endOffset); }
  else { const segs = dnPairSegs(x); a = dnPairPos(segs, rg.startContainer, rg.startOffset, false); b = dnPairPos(segs, rg.endContainer, rg.endOffset, true); if (a == null || b == null) return; }
  if (b < a) [a, b] = [b, a];
  const wc = /[A-Za-z0-9'’$%-]/;
  while (a < b && /[\s,;:"“”()]/.test(p[a])) a++;
  while (b > a && /[\s,;:"“”()]/.test(p[b - 1])) b--;
  while (a > 0 && wc.test(p[a]) && wc.test(p[a - 1])) a--;      // 選到字的一半 → 往外補成整個字
  while (b < p.length && wc.test(p[b - 1]) && wc.test(p[b])) b++;
  let text = p.slice(a, b);
  if (dnWordN(text) <= 6) { while (b > a && /[.!?]/.test(p[b - 1])) b--; text = p.slice(a, b); }
  if (!text.trim() || !/[A-Za-z]/.test(text) || text.length > 400) return;
  if (/\n/.test(text)) { dnToast('請在同一段內選取'); return; }
  DN.sel = { qid: idOf(x), from: a, to: b, text, type: dnGuess(p, text, a, b) };
  dnBar();
}
/* ---- 變化形（-ing／-ed／-er／-est…）：push 已入庫，選 pushing 時提醒「push 已入庫，還要入庫 pushing 嗎？」 ----
   單複數已在 dnKey 視為同一個字（直接判定已入庫）；變化形只提醒、可選擇仍要入庫，所以另外處理。 */
function dnStems(w) { // 這個字可能的原形（含自己）
  const S = new Set([w]), add = b => { if (b.length >= 3) S.add(b); }, base = b => { add(b); add(b + 'e'); if (/([^aeiou])\1$/.test(b)) add(b.slice(0, -1)); }; // pushing→push、making→make、running→run
  if (w.length >= 5 && w.endsWith('ing')) base(w.slice(0, -3));
  if (w.length >= 5 && w.endsWith('ied')) add(w.slice(0, -3) + 'y');
  else if (w.length >= 4 && w.endsWith('ed')) base(w.slice(0, -2));
  if (w.length >= 6 && w.endsWith('ier')) add(w.slice(0, -3) + 'y');
  else if (w.length >= 6 && w.endsWith('er')) base(w.slice(0, -2));
  if (w.length >= 7 && w.endsWith('iest')) add(w.slice(0, -4) + 'y');
  else if (w.length >= 6 && w.endsWith('est')) base(w.slice(0, -3));
  return S;
}
/* 詳解的「變化形／衍生字」是雙向列的（innumerable 的詳解列了 number）→ 只有 base 是 word 的來源才算數：
   · base 是 word 的規則變化（cause → caused）：同一個字，算
   · base 比較短、去掉字尾後包在 word 裡（valid → validation、credible → credibility）：算；反過來（number → innumerable、news → newly）或只是親戚（careless／careful）都不算 */
const DN_NOSTEM = new Set('flower digest banner earnest corner master counter meter butter bitter ladder hammer pepper copper dinner summer supper litter manner tender hamburger'.split(' ')); // 剛好 -er／-est 結尾、和前面那個字無關
function dnFromBase(base, word) {
  const w = String(word || '').trim().toLowerCase(), h = String(base || '').toLowerCase().replace(/[^a-z]/g, ''); if (!/^[a-z]+$/.test(w)) return true; // 片語照舊
  if (typeof wfForms === 'function' && !WF_AMB.has(h) && (wfForms(w).includes(h) || wfForms(h).includes(w))) return true;
  if (!h || h.length > w.length || DN_NOSTEM.has(dnKey(w))) return false;
  const cut = h.length === w.length ? 1 : /ble$/.test(h) ? 2 : /(ful|less|ing|ed|er|or|al|ic|y|ment|ence|ance|ent|ant|ure|age|ion|ive|ism|ist|ics|s)$/.test(h) || h.length < 5 ? 1 : h.length < 6 ? 2 : 3;
  for (let n = 0; n <= cut; n++) { const s = h.slice(0, h.length - n); if (s.length >= 3 && w.includes(s)) return true; }
  return false;
}
function dnRelated(text) { // 找「同一個字的另一種變化形」已入庫／已是核心單字／已有詳解的項目；找不到回傳 null
  const t = dnKey(text); if (!t || !/^[a-z]+$/.test(t)) return null;
  const S1 = dnStems(t), hit = w => { const k = dnKey(w); if (!k || k === t || !/^[a-z]+$/.test(k)) return false; if (!(S1.has(k) && !DN_NOSTEM.has(t)) && !dnFromBase(k, t)) return false; const S2 = dnStems(k); for (const x of S1) if (S2.has(x)) return true; return false; };
  for (const a of dnArts()) {
    const i = (a.vocab || []).findIndex(v => hit(v.word)); if (i >= 0) return { text: a.vocab[i].word, where: 'vocab', qid: idOf(a), i };
    const e = dnExtraOf(a).find(q => hit(q.text || q.word)); if (e) return { text: e.text || e.word, where: 'extra', qid: idOf(a) };
    const dv = dnExtraOf(a).find(q => dnArr(q.forms).concat(dnArr(q.derived)).some(f => f && f.w && dnKey(f.w) === t) && dnFromBase(q.text || q.word, t)); // 衍生字／屈折變化：valid 的 derived 列了 validation → 選到 validation 也算「valid 已有詳解」
    if (dv) return { text: dv.text || dv.word, where: 'extra', qid: idOf(a) };
  }
  const m = dnMarks().find(q => dnArt(q.qid) && hit(q.text));
  return m ? { text: m.text, where: 'mark', qid: m.qid, merged: dnMerged(m) } : null;
}
/* ---- 圈選變化形（submitted、left…）：文章頁和詳解頁同一套規則 ----
     · 這個拼法自己已在庫 → 當一般的字，不再問；另外給它的原形（newest → new，見 dnSelAlt）
     · 有把握是變化形、原形已在庫 → rel＝原形：看原形的詳解、原形加到這一篇，或這個變化形「單獨入庫」
     · 有把握、原形沒入庫 → 改用原形入庫，文章裡的拼法記在 form，可以改回照文章的拼法
     · 沒把握（building、experienced…，或有兩種可能、可能是人名）→ opts：先讓使用者選
     結果寫回 DN.sel：text＝要入庫的字、raw＝圈到的字、form＝圈到的拼法、rel＝在庫的原形、opts＝等使用者選的清單 */
function dnSelForm(s) {
  if (!s || s.wf || typeof wfBases !== 'function') return; s.wf = 1; s.raw = s.text; if (s.type === 'sentence') return;
  const w = s.text, x = dnArt(s.qid), det = s.src === 'detail', bk = dnBanked(w), one = s.type === 'word' && /^[A-Za-z][a-z]+$/.test(w);
  const old = one && !det ? dnMarksOf(s.qid).find(m => m.type !== 'sentence' && m.src !== 'detail' && dnKey(m.text) === dnKey(w)) : null;
  if (old && !old.form && !old.solo && !dnMerged(old) && old.text.toLowerCase() === w.toLowerCase()) { const b = wfBases(w), bs = b ? b.list.filter(t => dnKey(t) === dnKey(w) || !dnMarksOf(s.qid).some(m => dnKey(m.text) === dnKey(t))) : []; if (bs.length) s.conv = { id: old.id, bases: bs }; } // 以前用變化形入庫、還沒有詳解：可以改成原形（單獨入庫的是特地分開的，不問）
  if (bk) return;
  if (one && x) {
    const c = String(s.ctx || ''), pre = det ? c.slice(0, Math.max(0, c.indexOf(w))) : String(x.passage || '').slice(0, s.from), mid = /^[A-Z]/.test(w) && !/(^|[.!?:\n"“])\s*$/.test(pre); // 句子中間的大寫：可能是名字
    const B = mid && typeof PN !== 'undefined' && PN.isName(w) ? null : wfBases(w);
    if (B) {
      const key = [s.qid, det ? c : s.from, w].join('|'); s.form = w; s.fk = key; s.bases = B.list; s.sure = B.sure && !mid;
      if (DN.wfPick && DN.wfPick.k === key) s.text = DN.wfPick.t; // 剛選過（手機點按鈕會重新讀一次選取）
      else if (!s.sure) s.opts = B.list.concat(w);
      else if (dnBanked(B.list[0])) s.rel = { text: B.list[0] };
      else s.text = B.list[0];
      return;
    }
  }
  const r = dnRelated(w); if (r) s.rel = { text: r.text }; // 衍生字（validation → valid）
}
function dnWfUse(t) { const s = DN.sel; if (!s || !s.fk) return; DN.wfPick = { k: s.fk, t }; s.text = t; s.opts = null; dnBar(); }
const dnWfRowBtn = m => { // 入庫彙整的待補項目是變化形：可以改成原形
  if (m.form || m.type === 'sentence' || m.src === 'detail' || dnMerged(m) || typeof wfBases !== 'function') return '';
  let B = wfBases(m.text);
  if (m.type === 'phrase') { const [w, ...r] = String(m.text).trim().split(/\s+/), p = r.length ? wfBases(w) : null, L = p ? p.list.map(t => [t, ...r].join(' ')).filter(t => dnExtraSrc(dnArt(m.qid) || {}, t)) : []; B = L.length ? { list: L } : null; } // 片語看第一個字（taking up → take up）；原形片語已有詳解才給按鈕
  return B ? `<div class="flex flex-wrap gap-1.5 mt-1">${B.list.map(b => `<button onclick="dnWfConv(this.dataset.t,this.dataset.id)" data-t="${esc(b)}" data-id="${esc(m.id)}" class="${dnSm}">改成原形 ${esc(b)}${dnExtraSrc(dnArt(m.qid) || {}, b) ? '（已有詳解）' : ''}</button>`).join('')}</div>` : '';
};
function dnWfConv(t, id) { // 舊的入庫（strayed）改成原形（stray）：同一筆紀錄，只換 text，原本的拼法記在 form
  const s = DN.sel, mid = id || (s && s.conv && s.conv.id), m = mid && dnMarks().find(q => q.id === mid); if (!m) return;
  m.form = m.text; m.text = t; delete m.solo; m.updated = Date.now(); dnPvReset(); save(); dnSelClear(); dnToast(`已改成用原形 ${t} 入庫`); render();
}
const dnFormOf = s => s.form && s.src !== 'detail' && s.form !== s.text ? { form: s.form } : {}; // 入庫紀錄要多存的欄位
const dnRelWhere = r => r.where === 'vocab' ? '是核心單字' : r.where === 'extra' ? '已有詳解' : '已入庫';
function dnRelAsk(text) { // 要入庫前：有變化形已在庫就問一下；回傳 true＝照樣入庫
  if (dnBanked(text)) return true;
  const r = dnRelated(text); if (!r) return true;
  return confirm(`「${r.text}」${dnRelWhere(r)}。\n\n還要另外入庫「${text}」嗎？${nwSoloBase(text) ? '會放進「單獨入庫」，做自己的詳解。' : ''}`);
}
/* 圈選視窗用：這個字在「這一篇」會歸到哪裡。和文章頁的分類（daily.js dyLibItems）一致：文章裡有的字＝本篇，沒有的＝詳解延伸 */
const dnPlace = (s, t) => s.src === 'detail' && (s.type === 'sentence' || dnInPassage(dnArt(s.qid), t) < 0) ? '延伸詳解' : '本篇';
function dnPlaces(s, t) { // 這個字收在哪裡 → { here 這一篇已經有, list 顯示用 }
  const k = dnKey(t), x = dnArt(s.qid) || {}, ms = dnMarks().filter(m => dnKey(m.text) === k && dnArt(m.qid)), here = ms.filter(m => m.qid === s.qid), L = [];
  const core = (x.vocab || []).some(v => dnKey(v.word) === k);
  if (core) L.push('本篇核心單字'); else if (here.length) L.push(here.some(m => m.src !== 'detail' || (m.type !== 'sentence' && dnInPassage(x, m.text) >= 0)) ? '本篇' : '延伸詳解');
  const o = [...new Set(ms.filter(m => m.qid !== s.qid).map(m => dnLabV(dnArt(m.qid))))]; if (o.length) L.push(o.slice(0, 2).join('、') + (o.length > 2 ? ` 等 ${o.length} 篇` : ''));
  const n = typeof nwList === 'function' && nwList().find(q => dnKey(q.text) === k); if ((n && n.own) || ms.some(m => m.solo && !m.own && !dnMerged(m))) L.push('單獨入庫'); else if (n) L.push('新單字');
  return { here: core || here.length > 0, nw: n || null, list: L };
}
function dnBarSee(t) { // 「看詳解」：有沒有寫好都開同一頁
  const s = DN.sel; if (!s) return;
  if (s.src === 'detail') { dnStudyGo(t); return; }
  const x = dnExtraSrc(null, t), i = ((dnArt(s.qid) || {}).vocab || []).findIndex(v => dnKey(v.word) === dnKey(t)), m = dnMarks().filter(q => dnKey(q.text) === dnKey(t) && dnArt(q.qid)), h = m.find(q => q.qid === s.qid) || m[0];
  if (x) { dnSelClear(); dnOpenExtra(idOf(x), t); } else if (i >= 0) { const a = dnArt(s.qid); dnSelClear(); cur.w = a.week; cur.d = a.day; dnOpenVocab(i); } else if (h) { dnSelClear(); dnOpenExtra(h.qid, h.text); } else dnStudyGo(t);
}
/* 圈到的變化形照自己的拼法處理時（自己已在庫，或選了「照原文」），另外列出它的原形：
   see＝已在庫、可以看詳解；add＝還沒入庫、而且確定只有一個原形，可以入庫 */
function dnSelAlt(s, bk) {
  const R = { see: [], add: [] }, w = s.raw || s.text;
  if (s.type !== 'word' || s.rel || s.opts || dnKey(s.text) !== dnKey(w) || typeof wfBases !== 'function' || (typeof PN !== 'undefined' && PN.isName(w))) return R;
  const B = wfBases(w), L = B ? B.list.filter(t => dnKey(t) !== dnKey(w)) : [];
  R.see = L.filter(t => dnBanked(t));
  if (bk && !s.conv && L.length === 1 && !R.see.length && !WF_AMB.has(w.toLowerCase()) && wfKnown().all.has(L[0])) R.add = L;
  return R;
}
function dnBarAddBase(t) { // 變化形已在庫，再把原形入庫：記住文章裡的拼法，也不用再問一次「變化形已入庫」
  const s = DN.sel; if (!s) return; s.form = s.raw || s.text; s.rel = { text: t }; dnBarAdd(t);
}
function dnBarAdd(t, mode) { // 入庫按鈕：t＝要入庫的字（原形，或圈到的拼法）
  const s = DN.sel; if (!s) return; s.text = t; if (s.type !== 'sentence') s.type = /\s/.test(t.trim()) ? 'phrase' : 'word';
  dnAddMark(mode || undefined);
}
function dnBarSay() { // 圈選視窗的 🔊：念圈到的文字（變化形念圈到的拼法）。文章原音 → 已錄的 mp3（和「重錄／檔名」同一個檔）→ 機器發音
  const s = DN.sel; if (!s) return; const t = s.raw || s.text, a = dnClip(t, '') ? null : dnSelAudio(t, s.type);
  if (!a || a.todo) { vplay('', t, '', t); return; }
  const done = spkBtn(), lib = /words\/$/.test(a.dir) ? VW : VA;
  try { if (dnAu) { dnAu.pause(); dnAu = null; } } catch (e) {}
  try { spStop(); } catch (e) {}
  const au = dnAu = new Audio(a.dir + a.name + (lib.v ? '?v=' + lib.v : '')); let bad = false;
  const fail = e => { if (bad || dnAu !== au || (e && e.name === 'AbortError')) return; bad = true; speak(t, done, a.name + ' 讀不到'); };
  au.onended = au.onpause = done; au.onerror = () => fail(); au.play().catch(fail);
}
/* 圈選視窗：標題（字＋🔊＋一個狀態）→ 已收在哪裡（小字）→ 看詳解 → 入庫選項 → deep.js 的「加到深入詳解」。
   顏色：看詳解＝淺琥珀（粗框）、入庫本篇／延伸詳解＝更淺的琥珀、新單字／單獨入庫＝淺藍。已經收過的地方只寫小字，不再給按鈕 */
function dnBar() {
  let el = document.getElementById('dn-bar');
  if (!DN.sel) { if (el) el.style.display = 'none'; return; }
  if (!el) { el = document.createElement('div'); el.id = 'dn-bar'; document.body.appendChild(el); }
  const S_ = DN.sel, det = S_.src === 'detail'; dnSelForm(S_);
  const sent = S_.type === 'sentence', rel = S_.rel, T = rel ? rel.text : S_.text; // T＝看詳解、入庫本篇針對的字（圈到變化形時是原形）
  const bk = dnBanked(T), has = !!dnExtraSrc(null, T) || !!(bk && bk.where === 'vocab'), P = dnPlaces(S_, T), nmd = !!rel || (!sent && !!S_.raw && T !== S_.raw), el2 = det || sent ? null : dnElsewhere(S_.qid, T);
  const chip = `<span class="dnb-chip ${has ? 'done' : bk ? 'wait' : ''}">${nmd ? esc(T) + ' ' : ''}${has ? '已有詳解' : bk ? '還沒有詳解' : '還沒入庫'}</span>`;
  el.style.display = '';
  el.className = 'fixed inset-x-2 bottom-[4.5rem] md:inset-x-auto md:bottom-4 md:left-1/2 md:-translate-x-1/2 md:w-[30rem] z-50 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-2.5';
  { // 手機：Tailwind 動態 class（bottom-[4.5rem]、z-50）有時沒生效，入庫列會掉到頁面最底 → 位置、層級、底色改用行內樣式，不依賴 Tailwind
    const mob = window.matchMedia && matchMedia('(max-width:767px)').matches, dk = document.documentElement.classList.contains('dark');
    if (mob) Object.assign(el.style, { position: 'fixed', left: '8px', right: '8px', top: 'auto', bottom: 'calc(4.5rem + env(safe-area-inset-bottom, 0px))', zIndex: '50', background: dk ? '#0f172a' : '#fff', border: '1px solid ' + (dk ? '#334155' : '#cbd5e1'), borderRadius: '12px', boxShadow: '0 10px 25px rgba(0,0,0,.25)', padding: '10px', boxSizing: 'border-box' });
    else ['position', 'left', 'right', 'top', 'bottom', 'background', 'border', 'borderRadius', 'boxShadow', 'padding', 'boxSizing'].forEach(k => { el.style[k] = ''; });
    el.style.display = '';
  }
  const mb = (cls, on, label, extra) => `<button onmousedown="event.preventDefault()" onclick="${on}" class="dnb-b ${cls}"${extra || ''}>${label}</button>`; // 面板按鈕：樣式在 style.css（.dnb-b）
  const add = (cls, t, mode, label, tip) => mb(cls, `dnBarAdd(this.dataset.t,'${mode}')`, '＋ ' + label, ` data-t="${esc(t)}" title="${esc(tip)}"`);
  const D = det && cur.view === 'detail' ? dnDetailData() : null, self = !!(D && dnKey(D.e.text) === dnKey(T)); // 正在看的就是這個字：不用再給「看詳解」
  const seeB = bk && !self ? mb('see', 'dnBarSee(this.dataset.t)', nmd ? `看 ${esc(T)} 的詳解` : '看詳解', ` data-t="${esc(T)}"`) : '';
  const alt = dnSelAlt(S_, bk), seeA = alt.see.filter(t => !(D && dnKey(D.e.text) === dnKey(t))).map(t => mb('see', 'dnBarSee(this.dataset.t)', `看 ${esc(t)} 的詳解`, ` data-t="${esc(t)}"`)).join(''); // 原形（newest → new）
  const soloOf = t => !sent && typeof nwSoloBase === 'function' ? nwSoloBase(t) : '', pick = !!(S_.fk && !rel && S_.text === S_.form); // pick＝選了「照文章的拼法」
  const A = [], pl = dnPlace(S_, T), nm = nmd ? esc(T) + ' ' : '';
  const soloB = t => add('blue', t, '', `${esc(t)} 單獨入庫`, `${t} 有自己的詳解：放進「新單字 → 單獨入庫」，之後請 AI 寫`);
  if (!bk && pick && soloOf(T)) { if (!(P.nw && P.nw.own)) A.push(soloB(T)); }
  else if (!P.here) A.push(add('amb', T, has || bk ? (det ? 'solo' : el2 && el2.merged ? 'own' : '') : '', `${nm}入庫${pl}`, has ? '放進這一篇複習，沿用原本的詳解' : '放進這一篇，之後到「📌 入庫彙整」請 AI 寫詳解'));
  const PF = rel ? dnPlaces(S_, S_.text) : null;
  if (rel && !(PF.nw && PF.nw.own)) A.push(soloOf(S_.text) ? soloB(S_.text) : add('amb', S_.text, '', `${esc(S_.text)} 入庫${dnPlace(S_, S_.text)}`, '這個字自己入庫，之後請 AI 寫詳解'));
  if (!bk && !rel && !sent && !P.nw && !(pick && soloOf(T)) && typeof nwList === 'function') A.push(mb('blue', 'dnAddNw()', '＋ 入庫新單字', ' title="先放進「新單字」，不綁這一篇：之後新文章優先帶入，或到新單字頁請 AI 寫詳解"'));
  alt.add.forEach(t => A.push(mb('amb', 'dnBarAddBase(this.dataset.t)', `＋ ${esc(t)} 入庫${dnPlace(S_, t)}`, ` data-t="${esc(t)}" title="原形還沒入庫：入庫之後請 AI 寫詳解，就能從這裡看"`)));
  const ownM = dnMarks().some(m => m.own && m.qid === S_.qid && dnKey(m.text) === dnKey(T));
  if (el2 && el2.merged && (!P.here || ownM)) A.push(add('sm', T, 'sup', P.here ? '補充詳解' : '入庫並補充詳解', '請 AI 看這一句的用法，原本的詳解沒寫到才補'));
  const snOn = !!(S_.ex && snAll()[dnSentId(S_.ex.en)]);
  const myB = det ? (S_.ex ? mb('sm', 'snToggle()', snOn ? '★ 已收藏例句' : '☆ 收藏例句', ` title="${snOn ? '從例句本移除' : '把這一整句收進「例句本」'}"`) : '') : mb('sm', 'myphAddSel()', '⭐ 常用句');
  const auS = dnSelAudio(dnSelAuT(S_), S_.type); // 圈選的這段有 mp3，或詳解頁上還沒錄的 🔊（todo）→ 出現「複製檔名」
  const auB = auS ? `<button onmousedown="event.preventDefault()" onclick="dnCopyAuName()" class="dnb-tp" title="${auS.todo ? '還沒錄音。複製之後錄音會用的檔名：' : '複製音檔檔名：'}${esc(auS.name)}（${esc(auS.dir)}）">📋 檔名${auS.todo ? '（未錄）' : ''}</button>` : '';
  const auM = !!(auS && dnAuMarks()[auS.dir + auS.name]);
  const mkB = auS && !auS.todo ? `<button onmousedown="event.preventDefault()" onclick="dnToggleAuMark()" class="dnb-tp" aria-pressed="${auM}" title="標記這個音檔要重錄"${auM ? ' style="background:#e11d48;color:#fff"' : ''}>${auM ? '🚩 待重錄' : '🚩 重錄'}</button>` : '';
  const keyOn = !!dnKeyMark(S_.text); // ⭐ 重點單字（＝收藏到生詞本）；句子不收，還沒選用哪個字時也先不給
  const keyB = sent || S_.opts ? '' : `<button onmousedown="event.preventDefault()" onclick="dnToggleKey()" class="dnb-tp" aria-pressed="${keyOn}" title="列為重點單字，並收藏到生詞本"${keyOn ? ' style="background:#f59e0b;color:#fff"' : ''}>${keyOn ? '★ 重點' : '☆ 重點'}</button>`;
  const head = (w, st) => `<div class="dnb-head${nmd || (auS && w.length > 9) ? ' two' : ''}"><p class="dnb-sel"><span>已選</span><b class="dnb-w">${esc(w)}</b><button onmousedown="event.preventDefault()" onclick="dnBarSay()" class="dnb-say" title="朗讀圈選的文字" aria-label="朗讀">🔊</button>${st}</p>${keyB}${keyB && auS ? '<span aria-hidden="true" style="width:1px;align-self:stretch;margin:4px 2px;background:currentColor;opacity:.2"></span>' : ''}${mkB}${auB}<button onmousedown="event.preventDefault()" onclick="dnSelClear()" class="dnb-x" aria-label="關閉">×</button></div>`;
  const tp = (on, t, label) => `<button onmousedown="event.preventDefault()" onclick="${on}(this.dataset.t)" data-t="${esc(t)}" class="dnb-tp">${label}</button>`;
  if (S_.opts) { // 還沒選用哪個字：只顯示選項
    el.innerHTML = `<div class="dnb-main">${head(S_.form, '')}<div class="dnb-row dnb-wf"><span>「${esc(S_.form)}」可能是 ${S_.bases.map(esc).join('／')} 的變化形，也可能是獨立的字。要用哪一個？</span></div><div class="dnb-row dnb-act">${S_.opts.map(t => mb('', 'dnWfUse(this.dataset.t)', `${esc(t)}${t === S_.form ? '（照原文）' : '（原形）'}`, ` data-t="${esc(t)}"`)).join('')}${myB}</div></div>`;
    return;
  }
  const wfRow = S_.fk && !rel ? `<div class="dnb-row dnb-wf"><span>${pick ? '照原文的拼法' : `原文是 ${esc(S_.form)}，這裡用原形`}</span> ${S_.bases.concat(S_.form).filter(t => t !== S_.text).map(t => tp('dnWfUse', t, `改用 ${esc(t)}`)).join(' ')}</div>`
    : S_.conv ? `<div class="dnb-row dnb-wf"><span>這筆是用 ${esc(S_.text)} 入庫。</span> ${S_.conv.bases.map(t => tp('dnWfConv', t, `改成原形 ${esc(t)}`)).join(' ')}</div>` : '';
  const inL = [P.list.length ? `${nm}已收在：${P.list.map(esc).join('、')}` : '', PF && PF.list.length ? `${esc(S_.text)} 已收在：${PF.list.map(esc).join('、')}` : ''].filter(Boolean);
  const acts = A.join('') + myB;
  el.innerHTML = `<div class="dnb-main">${head(S_.raw || S_.text, chip)}${inL.map(t => `<p class="dnb-row dnb-in">${t}</p>`).join('')}
    ${wfRow}${seeB || seeA ? `<div class="dnb-row dnb-see">${seeB}${seeA}</div>` : ''}${acts ? `<div class="dnb-row dnb-act">${acts}</div>` : ''}</div>`;
}
function dnToggleMk() { // 標註模式開關（與文稿卡片上的 Reading/Listening 標籤共用）
  cur.mk = !cur.mk;
  if (cur.mk) {
    if (cur.hl === false) { // 進入標註模式：順便標示核心單字（要看得到英文：目前是收合或純中文就切到英文；中英對照可以直接標註英文句）
      const m = typeof textModeOf === 'function' ? textModeOf(find(cur.w, cur.d)).raw : '';
      if (m === '' || m === 'zh') { cur.zhOpen = false; cur.pair = false; }
      cur.hl = true; cur.hlAuto = true;
    }
    cur.enOpen = true; if (typeof spClearHl === 'function') spClearHl();
  } else {
    if (cur.hlAuto) cur.hl = false; cur.hlAuto = false; // 只關掉「自動打開」的標示；自己手動開的不動
    DN.sel = null; try { window.getSelection().removeAllRanges(); } catch (e) {} dnBar();
  }
  render();
}
/* ---------- 詳解／例句／含入庫字的句子：優先播 mp3（audio/daily/vocab/，由 auto_speech_產生語音mp3.py 產生），沒有就用語音合成 ---------- */
const VA = { files: null, v: '', ids: new Map() }; // ids：句子識別碼 → 檔名（新檔名 {重點字}-{12碼識別碼}.mp3，網頁只認識別碼）
const VW = { files: null, v: '' }; // 共用單字發音庫：audio/daily/words/{單字}.mp3（同一個字不論出現在哪一篇、哪一欄，都只錄一次）
fetch('audio/daily/words/index.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null)
  .then(j => { if (j && Array.isArray(j.files)) { VW.files = new Set(j.files); VW.v = j.v || ''; } }).catch(() => {});
const DN_WORD_SUF = /^(?:_lm|_f\d+|_m\d+|_d\d+|_pw\d+|_sw\d+|_cp\d+|_cw\d+|_sm\d+|_kw\d+)?$/; // 這些後綴的 🔊 念的是「單字／片語本身」→ 走共用發音庫；例句、所在句、整句放在 vocab/，檔名不含文章 id
fetch('audio/daily/vocab/index.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null)
  .then(j => { if (j && Array.isArray(j.files)) { VA.files = new Set(j.files); VA.v = j.v || ''; j.files.forEach(f => { const m = /-([0-9a-f]{12})\.mp3$/.exec(f); if (m && !VA.ids.has(m[1])) VA.ids.set(m[1], f); }); } }).catch(() => {});
const dnNorm = s => String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' ');
function dnFnv6(s) { let h = 0x811c9dc5; for (const b of new TextEncoder().encode(s)) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0').slice(0, 6); }
function dnSlug(t) { const k = dnNorm(t), s = k.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); return s && s.length <= 40 ? s : s.slice(0, 40).replace(/-+$/, '') + (s ? '-' : '') + dnFnv6(k); }
function dnSentId(t) { // 完整原句 → 12 碼識別碼（FNV-1a 64 位元）；必須與 auto_speech_產生語音mp3.py 的 sent_id、practice.html 完全一致，不要改
  const k = dnNorm(t).replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"'); let h = 0xcbf29ce484222325n;
  for (const b of new TextEncoder().encode(k)) h = BigInt.asUintN(64, (h ^ BigInt(b)) * 0x100000001b3n);
  return h.toString(16).padStart(16, '0').slice(0, 12);
}
const dnSentFile = t => (VA.ids.size && t && VA.ids.get(dnSentId(t))) || ''; // 這一句的新檔名 mp3；沒有回空字串（改用舊檔名）
const DN_SENT_SUF = /^(?:|_ctx|_(?:e|c|fx|mx|dx|cf|sx|p|s|pr)\d+(?:x\d+)?)$/; // 念「整句」的後綴才查新檔名；英文解說（_en／_pe／_se）、同字不同音（_hp／_hs／_hf）、單字維持原檔名
/* 還沒錄音的句子「之後會用的檔名」：規則與 auto_speech_產生語音mp3.py 的 load_name_rules／new_name 相同（改一邊要改另一邊）。
   只用來顯示和複製；播放只認最後 12 碼識別碼，所以前面的英文就算不同也不影響。字表＝檔名去除字表.txt */
const DN_NM = { groups: [], keep: new Set(['not', 'no', 'never', 'without', 'before', 'after']), rank: new Map() };
function dnNameRules(txt) {
  const words = s => s.toLowerCase().replace(/\u2019/g, "'").split(/[\s,，、]+/).filter(Boolean); let ranking = false;
  DN_NM.groups = []; DN_NM.rank = new Map();
  String(txt || '').replace(/^\ufeff/, '').split(/\r?\n/).forEach(l => {
    l = l.trim(); if (!l || l[0] === '#') return;
    if (l.startsWith('[常用字排名]')) { ranking = true; return; }
    if (ranking) { words(l).forEach(w => { if (!DN_NM.rank.has(w)) DN_NM.rank.set(w, DN_NM.rank.size); }); return; }
    const s = l.replace(/：/g, ':'), i = s.indexOf(':'); if (i < 0) return;
    const head = s.slice(0, i).trim(), ws = words(s.slice(i + 1));
    if (head === '永遠保留') ws.forEach(w => DN_NM.keep.add(w)); else if (/^\d/.test(head)) DN_NM.groups.push(new Set(ws));
  });
}
fetch('檔名去除字表.txt', { cache: 'no-cache' }).then(r => r.ok ? r.text() : '').then(dnNameRules).catch(() => {});
function dnNewName(text, keep) { // keep＝產生這一句的單字（永遠保留）
  const R = DN_NM, max = 60;
  const toks = (dnNorm(text).replace(/[\u2018\u2019]/g, "'").match(/[a-z0-9]+(?:'[a-z]+)*/g) || []).map(w => {
    const s = w.endsWith("'s") && !['it', 'he', 'she', 'that', 'there', 'let', 'what', 'who', 'here'].includes(w.slice(0, -2)) ? w.slice(0, -2) : w;
    return [s, s.replace(/'/g, '')];
  });
  const locked = new Set(), inG = w => R.groups.some(g => g.has(w));
  (keep || []).forEach(k => {
    let ks = dnNorm(k).match(/[a-z0-9]+/g) || [];
    if (ks.length > 1) {
      let hit = false;
      for (let i = 0; i + ks.length <= toks.length; i++) if (ks.every((w, j) => toks[i + j][1] === w)) { hit = true; ks.forEach((_, j) => locked.add(i + j)); }
      if (hit) return;
      ks = ks.filter(w => !inG(w));
    }
    ks.forEach(w => {
      const stem = w.length > 4 && /[ey]$/.test(w) ? w.slice(0, -1) : w;
      toks.forEach(([, s], i) => { if (s === w || (stem.length >= 4 && s.startsWith(stem) && s.length - stem.length <= 4)) locked.add(i); });
    });
  });
  toks.forEach(([w], i) => { if (R.keep.has(w) || w === 'cannot' || w.endsWith("n't")) locked.add(i); });
  let left = toks.map((_, i) => i);
  const size = () => left.map(i => toks[i][1]).join('-').length;
  for (const g of R.groups) { if (size() <= max) break; left = left.filter(i => locked.has(i) || !g.has(toks[i][0])); }
  while (size() > max) {
    const free = left.filter(i => !locked.has(i)); if (!free.length) { left.pop(); continue; }
    const rk = i => R.rank.has(toks[i][0]) ? R.rank.get(toks[i][0]) : R.rank.size;
    const worst = toks[free.reduce((a, b) => rk(b) < rk(a) || (rk(b) === rk(a) && b > a) ? b : a)][0];
    left = left.filter(i => locked.has(i) || toks[i][0] !== worst);
  }
  return (left.map(i => toks[i][1]).join('-') || 's') + '-' + dnSentId(text) + '.mp3';
}
function dnFutureName(e, suf, text) { // 詳解 e 的某一格（suf）還沒有 mp3：之後錄音會用的檔名
  const keep = [e.text, e.lemma].concat(dnArr(e.forms).map(f => f && f.w)), m = /^_(mx|dx|cf|sx|fx|p|s)(\d+)(x\d+)?$/.exec(suf);
  if (m && (m[3] || !['p', 's'].includes(m[1]))) { const o = dnArr(e[DN_AU_FLD[m[1]]])[m[2] - 1] || {}; keep.push(o.w || o.word || o.phrase); }
  return dnNewName(text, keep.filter(w => typeof w === 'string' && w));
}
let dnAu = null;
const dnClip = (text, suf) => (typeof clipOf === 'function' && DN_SENT_SUF.test(suf || '') ? clipOf(text, id => DATA.find(x => idOf(x) === id), audioSrc) : null); // 這一句就是文章裡的一句 → 播文章 mp3 的那一段（clip.js）
function vplay(qid, text, suf, fallback) {
  const done = spkBtn(); // 按下立刻脈動，播完／失敗才停
  suf = suf || '';
  /* vocab/ 檔名（不含文章 id，詳解搬家或文章刪除都不受影響）：
     _ctx 所在句、整句（無後綴）→ 依「句子內容」：{句子slug}.mp3（所在句與入庫的整句是同一句時共用一檔）
     2026-12-26 起新錄的句子 → {重點字}-{識別碼}.mp3，先找這個，找不到才用下面的舊檔名
     例句等（_c1／_e1／_fx1…）→ 依單字：{單字slug}{後綴}.mp3（qid 參數保留給呼叫端，已不參與檔名） */
  const { wf, nf } = dnAuFiles(text, suf, fallback), f = VA.files && VA.files.has(nf) ? nf : ''; // 單字類：先找共用庫 words/，再找 vocab/，最後語音合成（檔名規則在 dnAuFiles）
  try { if (dnAu) { dnAu.pause(); dnAu = null; } } catch (e) {}
  const clip = dnClip(fallback, suf);
  if (clip) {
    try { if (typeof spStop === 'function') spStop(); speechSynthesis.cancel(); } catch (e) {}
    const a = dnAu = clipAudio(clip); let bad = false;
    if (f) a._clip.fb = 'audio/daily/vocab/' + f + (VA.v ? '?v=' + VA.v : '');
    const old = () => { // 文章 mp3 放不出來：改播原本的句子 mp3，再不行才用機器發音
      if (bad || dnAu !== a) return; bad = true; a.onpause = a.onended = null;
      if (!a._clip.fb) { speak(fallback, done, '文章 mp3 讀不到'); return; }
      const b = dnAu = new Audio(a._clip.fb); b.onended = b.onpause = done; b.onerror = () => speak(fallback, done, 'vocab/' + f + ' 讀不到'); b.play().catch(() => {});
    };
    a.onended = a.onpause = done; a.onerror = old;
    a.play().catch(e => { if (e && e.name === 'AbortError') return; old(); });
  } else if (wf && VW.files && VW.files.has(wf)) {
    try { if (typeof spStop === 'function') spStop(); speechSynthesis.cancel(); } catch (e) {}
    const a = dnAu = new Audio('audio/daily/words/' + wf + (VW.v ? '?v=' + VW.v : ''));
    a.onended = a.onpause = done;
    a.onerror = () => speak(fallback, done, 'words/' + wf + ' 讀不到');
    a.play().catch(() => speak(fallback, done, 'words/' + wf + ' 播放失敗'));
  } else if (f) {
    try { if (typeof spStop === 'function') spStop(); speechSynthesis.cancel(); } catch (e) {}
    const a = dnAu = new Audio('audio/daily/vocab/' + f + (VA.v ? '?v=' + VA.v : ''));
    a.onended = a.onpause = done;
    a.onerror = () => speak(fallback, done, 'vocab/' + f + ' 讀不到');
    a.play().catch(() => speak(fallback, done, 'vocab/' + f + ' 播放失敗'));
  } else speak(fallback, done, '沒有 mp3：' + (wf || nf));
}
/* ======================= 🔧 音檔修復（詳解頁，回報旁邊）=======================
   做什麼：掃描目前詳解頁上每一個 🔊，列出「哪一句文字 ↔ 哪個 mp3 ↔ 路徑 ↔ 錄音時間」，
   並找出這個字名下「現在詳解已經用不到」的舊 mp3（孤兒），方便手動試聽、刪除後重錄。
   檔名規則直接共用 vplay 的 dnAuFiles（改一處就好，不會和實際播放不同步）。 */
const DN_AUSUF = { '': '單字本身', _lm: '原形', _ctx: '所在句', _en: '英文解說', _e: '例句', _c: '搭配例句', _cp: '搭配片語', _f: '屈折變化的字', _fx: '屈折變化例句',
  _m: '相關字', _mx: '相關字例句', _d: '衍生字', _p: '詞性例句', _pw: '詞性單字', _pe: '詞性英文解說', _dx: '同字族例句', _s: '多義例句', _se: '多義英文解說', _sw: '多義單字', _cf: '易混淆例句', _cw: '易混淆單字',
  _sm: '近義片語', _sx: '近義片語例句', _kw: '值得注意的字', _pr: '同義改寫' };
function dnAuFiles(text, suf, fallback) { // vplay 與修復面板共用：回傳 { wf: words/ 的檔名（單字類才有）, nf: vocab/ 的檔名 }
  suf = suf || '';
  return { wf: fallback && DN_WORD_SUF.test(suf) ? `${dnSlug(fallback)}.mp3` : '', nf: (DN_SENT_SUF.test(suf) && dnSentFile(fallback)) || (suf === '_ctx' ? dnSlug(fallback) + '.mp3' : dnSlug(text) + suf + '.mp3') };
}
const dnAuLabel = suf => { const m = /^(_[a-z]+)(\d*)(?:x(\d+))?$/.exec(suf || ''); return m ? (DN_AUSUF[m[1]] || m[1]) + (m[2] ? ' #' + m[2] : '') + (m[3] ? '＋追加第 ' + m[3] + ' 句' : '') : '單字本身'; };
DN.au = null; DN.auLog = null; DN.auPlay = 0;
function dnAuSlots() { // 從目前畫面上的 🔊 讀出每一格：和使用者實際按到的完全一致
  const root = document.getElementById('detail-text'); if (!root) return [];
  let D = null; try { D = dnDetailData(); } catch (e) {}
  const out = [];
  root.querySelectorAll('button[aria-label="發音"]').forEach(b => {
    const m = /vplay\('[^']*',\s*this\.dataset\.(\w),\s*'([^']*)',\s*this\.dataset\.w\)/.exec(b.getAttribute('onclick') || ''); if (!m) return;
    const suf = m[2], t = m[1] === 't' ? b.dataset.t : b.dataset.w, fb = b.dataset.w, f = dnAuFiles(t, suf, fb);
    const inW = f.wf && VW.files && VW.files.has(f.wf), inV = VA.files && VA.files.has(f.nf);
    const isS = D && D.e && D.e.type === 'sentence' && dnNorm(fb) === dnNorm(D.e.text); // 整句詳解：句子本身放 vocab/，不是單字庫
    const shared = !!f.wf && !isS, dir = inW ? 'audio/daily/words/' : 'audio/daily/vocab/';
    const name = inW ? f.wf : !inV && !shared && D && D.e && DN_SENT_SUF.test(suf) ? dnFutureName(D.e, suf, fb) : f.nf; // 還沒錄的句子：顯示之後會用的新檔名
    out.push({ suf, label: dnAuLabel(suf), text: fb, base: t, dir: shared && !inV ? 'audio/daily/words/' : dir, name: shared && !inW && !inV ? f.wf : name, tag: (c => c ? `🔊 播文章 ${c.id} 第 ${c.i + 1} 句${inV ? '；這個檔是備用' : '（沒有自錄 mp3，不用補錄）'}` : inW ? '共用單字庫' : inV ? '詳解例句庫' : '無 mp3')(dnClip(fb, suf)), has: !!(inW || inV), clip: !!dnClip(fb, suf) });
  });
  const seen = new Set(); return out.filter(r => { const k = r.dir + r.name + '|' + r.suf + '|' + r.text; if (seen.has(k)) return false; seen.add(k); return true; });
}
/* 孤兒檔判斷（與 auto_speech_產生語音mp3.py 的檔名規則一致）：檔名＝{單字slug}_{後綴}{第幾筆}[x{第幾句}].mp3
   後綴對應的詳解欄位見 DN_AU_FLD；「共用庫」那幾類現在放 words/，舊的 vocab/ 檔不會再被播放。 */
const DN_AU_RE = /^(.*?)_(lm|en|cp|cf|cw|c|fx|f|mx|m|dx|d|pw|pe|pr|p|sw|se|sm|sx|s|kw|hp|hs|hf|e)(\d*)(?:x(\d+))?\.mp3$/;
const DN_AU_FLD = { p: 'pos_uses', pw: 'pos_uses', pe: 'pos_uses', hp: 'pos_uses', s: 'senses', sw: 'senses', se: 'senses', hs: 'senses', hf: 'forms', c: 'collocations', cp: 'collocations', cf: 'confusable', cw: 'confusable', f: 'forms', fx: 'forms', m: 'family', mx: 'family', d: 'derived', dx: 'derived', sm: 'similar', sx: 'similar', kw: 'key_words', pr: 'paraphrase', e: 'examples' };
const DN_AU_SHARED = new Set(['lm', 'pw', 'sw', 'cp', 'cw', 'f', 'm', 'd', 'sm', 'kw']); // 現在走共用庫 words/
function dnAuWhy(m, e) { // 為什麼判成孤兒（給人核對用）
  const sfx = m[2], k = +m[3] || 0, j = +m[4] || 0, lab = dnAuLabel('_' + sfx + (m[3] || '') + (m[4] ? 'x' + m[4] : ''));
  if (DN_AU_SHARED.has(sfx)) return `【${lab}】舊格式：這類單字發音現在放共用庫 words/，vocab/ 的這個檔不會再被播放`;
  if (sfx === 'hp' || sfx === 'hs' || sfx === 'hf') return `【${lab}】這個字目前不是「同字不同音」，不需要專屬念法檔`;
  if (sfx === 'en') return `【${lab}】詳解目前沒有這句英文解說（en${m[3] ? m[3] : ''}）`;
  const fld = DN_AU_FLD[sfx], arr = dnArr(e[fld]);
  if (!k) return `【${lab}】檔名沒有編號，無法對應到詳解的 ${fld}`;
  if (k > arr.length) return `【${lab}】詳解的 ${fld} 現在只有 ${arr.length} 筆，第 ${k} 筆已不存在`;
  if (j) { const n = dnArr(arr[k - 1] && arr[k - 1].extra_examples).length; return `【${lab}】${fld} 第 ${k} 筆底下的追加例句現在只有 ${n} 句，第 ${j} 句已不存在`; }
  return `【${lab}】${fld} 第 ${k} 筆還在，但它現在沒有要念的文字（例如例句被刪掉了）`;
}
function dnAuOrphans(slots) { // 這個字名下、檔名像 {單字slug}_xx 的 mp3，但目前詳解沒有任何 🔊 會用到它；回傳 [{ name, why }]
  const D = dnDetailData(); if (!D || !VA.files) return [];
  const bases = new Set([dnSlug(D.e.at || D.e.text), dnSlug(D.e.text)]), used = new Set(slots.map(r => r.name)), out = [];
  VA.files.forEach(f => { const m = DN_AU_RE.exec(f); if (m && bases.has(m[1]) && !used.has(f)) { const now = slots.find(r => r.has && r.name !== f && r.suf === f.slice(m[1].length, -4)); out.push({ name: f, why: now ? `【${now.label}】這一句已改用新檔名 ${now.name}，舊檔不再播放` : dnAuWhy(m, D.e) }); } });
  return out.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}
async function dnAuMeta(r) { // HEAD 取得檔案大小與修改時間（只有透過 http 開啟時才有）
  try { const x = await fetch(r.dir + r.name, { method: 'HEAD', cache: 'no-cache' }); if (!x.ok) return x.status === 404 ? { gone: true } : {}; const lm = x.headers.get('Last-Modified'), len = +x.headers.get('Content-Length'); return { size: len || 0, mtime: lm ? new Date(lm).getTime() : 0 }; } catch (e) { return {}; }
}
async function dnAuLoadLog() { try { const x = await fetch('voices-log.json', { cache: 'no-cache' }); DN.auLog = x.ok ? ((await x.json()).files || {}) : null; } catch (e) { DN.auLog = null; } return DN.auLog; }
/* 「文字已更新」判斷：auto_speech_產生語音mp3.py 錄音時把當時念的文字（text）和檔案大小（size）記在 voices-log.json。
   紀錄的文字 ≠ 現在畫面上的文字 → 舊 mp3 會念錯句；但檔案大小和紀錄不同＝你已經手動覆蓋過，改標「已手動覆蓋」。
   網頁只能讀、不能改紀錄；手動覆蓋的檔要等下次執行 auto_speech_產生語音mp3.py daily 才會把紀錄補成新的。
   正規化規則要和 auto_speech_產生語音mp3.py 的 text_key 一致。 */
const dnAuKey = t => String(t == null ? '' : t).toLowerCase().replace(/[^a-z0-9$%À-ɏ一-鿿]+/g, ' ').trim();
async function dnAuOwn(path, log, meta) { // 重錄會不會蓋掉使用者自己錄的：'own'＝是自己錄的、'unk'＝看不出來（沒有錄音紀錄）、''＝工具錄的
  const rec = log && log[path]; if (!rec || !rec.engine) return 'unk';
  if (rec.engine === 'manual') return 'own'; if (!rec.size) return '';
  const m = meta || await dnAuMeta({ dir: '', name: path }); if (!m.size || m.size === rec.size) return '';
  try { const x = await fetch(path, { cache: 'no-store' }); return x.ok && (await x.blob()).size !== rec.size ? 'own' : ''; } catch (e) { return ''; } // HEAD 的大小不一定準，不同時再實際量一次
}
async function dnAuState(r, log) { // r.state：ok／changed（文字已更新）／replaced（已手動覆蓋）／norec（沒有文字紀錄）／miss（沒有 mp3）
  if (!r.has) { r.state = r.clip ? 'clip' : 'miss'; return; } // clip＝播文章 mp3，不用錄
  Object.assign(r, await dnAuMeta(r));
  if (r.gone) { r.has = false; r.state = r.clip ? 'clip' : 'miss'; r.tag = '已刪除（尚未重錄）'; return; }
  const rec = log && log[r.dir + r.name];
  if (rec) { r.rec = rec.date || ''; r.voice = rec.voice || ''; }
  r.own = await dnAuOwn(r.dir + r.name, log, r);
  { const a = ukVoice(r.voice), w = ukSays(r.text) ? 'uk' : 'us'; r.acc = !r.clip && r.own !== 'own' && a && a !== w ? w : ''; } // 錄好的口音和英式標籤不同
  if (!rec || !rec.text) { r.state = 'norec'; return; }
  if (dnAuKey(rec.text) === dnAuKey(r.text)) { r.state = 'ok'; return; }
  r.old = rec.text; r.state = 'changed';
  if (rec.size) { // 實際抓一次檔案量大小（HEAD 的 Content-Length 在有壓縮的伺服器上不可靠）
    try { const x = await fetch(r.dir + r.name, { cache: 'no-store' }); if (x.ok) { const n = (await x.blob()).size; r.size = n; if (n !== rec.size) r.state = 'replaced'; } } catch (e) {}
  }
}
/* 深入詳解的舊檔：auto_speech_產生語音mp3.py 把「為深入詳解錄的句子」記在 deep-audio.json；這個字名下、有 mp3、但深入詳解已不再念的列出來。
   網頁無法確認文章或其他詳解有沒有共用，真正清理由 auto_speech_產生語音mp3.py 的「清理深入詳解舊音檔」判斷。 */
async function dnAuDeepOrphans(dp, word, log) {
  let files = {};
  try { const x = await fetch('deep-audio.json', { cache: 'no-cache' }); if (x.ok) files = (await x.json()).files || {}; } catch (e) {}
  const k = dnNorm(word), shown = new Set(dp.slots.map(r => r.name)), dir = 'audio/daily/vocab/';
  return Object.keys(files).filter(n => VA.files && VA.files.has(n) && !dp.used.has(n) && !shown.has(n) && (files[n].words || []).some(w => dnNorm(w) === k))
    .map(name => ({ name, dir, old: files[name].text || '', rec: ((log && log[dir + name]) || {}).date || '' }));
}
async function dnOpenAudioFix(only) {
  const D = dnDetailData(); if (!D) return;
  dnModal(`<div class="${card} w-full max-w-4xl p-5 text-sm text-slate-500">掃描音檔中…</div>`);
  const slots = dnAuSlots(), orph = dnAuOrphans(slots), log = await dnAuLoadLog();
  await Promise.all(slots.map(r => dnAuState(r, log)));
  const dp = typeof dpAudioSlots === 'function' ? dpAudioSlots() : { slots: [], used: new Set() };
  await Promise.all(dp.slots.map(r => dnAuState(r, log)));
  const dorph = await dnAuDeepOrphans(dp, D.e.text, log);
  await Promise.all(orph.map(async o => { o.dir = 'audio/daily/vocab/'; Object.assign(o, await dnAuMeta(o)); const rec = log && log[o.dir + o.name]; if (rec) { o.rec = rec.date || ''; o.old = rec.text || ''; } }));
  DN.au = { slots, deep: dp.slots, dorph, orph: orph.filter(o => !o.gone), hasLog: !!log, e: D.e.text, only: '', q: '', hit: -1 };
  if (only === 'acc' && slots.concat(dp.slots).some(r => r.acc)) DN.au.only = 'acc';
  dnAuRender();
}
/* 勾選＝🚩 標記重錄（和選取文字按「🚩 重錄」是同一份清單） */
const dnAuHit = r => !DN.au.only || (DN.au.only === 'acc' ? !!r.acc : r.state === DN.au.only);
const dnAuCan = r => r.has && !r.clip;
function dnAuPick(c) {
  const k = c.dataset.k, r = DN.au.slots.concat(DN.au.deep).find(q => q.dir + q.name === k);
  if (c.checked && r && r.own === 'own' && !confirm('這個音檔是你自己錄的，重錄會蓋掉。確定要標記嗎？')) { c.checked = false; return; }
  dnAuSet([k], c.checked); dnAuPickSync();
}
function dnAuPickAll(on) { // 只動目前篩選看得到的列；全選時跳過自己錄的和看不出來的
  const L = DN.au.slots.concat(DN.au.deep).filter(r => dnAuCan(r) && dnAuHit(r)), ks = a => [...new Set(a.map(r => r.dir + r.name))], sk = on ? ks(L.filter(r => r.own)).filter(k => !dnAuMarks()[k]) : [];
  const m = dnAuMarks(); dnAuSet(ks(on ? L.filter(r => !r.own) : L).filter(k => !!m[k] !== on), on); dnAuPickSync();
  if (sk.length) dnToast(`有 ${sk.length} 個可能是你自己錄的，沒有勾選；要重錄請自己勾`);
}
function dnAuPickSync() { // 只更新勾選和標記清單，不重畫整個視窗（才不會跳回最上面）
  const m = dnAuMarks(); document.querySelectorAll('#dn-modal input[data-k]').forEach(c => { c.checked = !!m[c.dataset.k]; });
  const el = document.getElementById('dn-au-marks'); if (el) el.innerHTML = dnAuMarkHtml(); const n = document.getElementById('dn-au-n'); if (n) n.innerHTML = dnAuDlBtn(); dnBar();
}
const dnAuDlBtn = () => { const n = Object.keys(dnAuMarks()).length; return `<button onclick="dnAuMarkDownload()" ${n ? '' : 'disabled'} class="${btn} ${dnPri} !py-1.5 text-xs disabled:opacity-40">⬇ 下載重錄清單（共 ${n} 個）</button>`; };
const DN_AU_ROW = { changed: 'bg-fuchsia-50 dark:bg-fuchsia-950/40 outline outline-2 -outline-offset-2 outline-fuchsia-500', replaced: 'bg-emerald-50 dark:bg-emerald-950/30', miss: 'bg-rose-50 dark:bg-rose-950/30' };
function dnAuRender() {
  const A = DN.au; if (!A) return;
  const fm = t => t ? dnTime(t) : '—', kb = n => n ? Math.round(n / 1024) + ' KB' : '—';
  const n = k => A.slots.concat(A.deep).filter(r => k === 'acc' ? r.acc : r.state === k).length, mk = dnAuMarks();
  const own = r => (r.acc ? `<span class="inline-block text-[0.6875rem] font-semibold rounded px-1.5 py-0.5 bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">現在是${r.acc === 'uk' ? '美國' : '英國'}聲音，重錄會換成${r.acc === 'uk' ? '英國' : '美國'}聲音</span> ` : '') + (!dnAuCan(r) ? '' : r.own === 'own' ? '<span class="inline-block text-[0.6875rem] font-semibold rounded px-1.5 py-0.5 bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">你自己錄的，重錄會蓋掉</span>' : r.own === 'unk' ? '<span class="text-[0.6875rem] text-amber-700 dark:text-amber-300">沒有錄音紀錄，可能是你自己錄的</span>' : '');
  const badge = r => r.state === 'changed' ? '<span class="inline-block text-[0.6875rem] font-semibold rounded px-1.5 py-0.5 bg-fuchsia-600 text-white">文字已更新・mp3 還是舊的</span>'
    : r.state === 'replaced' ? '<span class="inline-block text-[0.6875rem] font-semibold rounded px-1.5 py-0.5 bg-emerald-600 text-white">✔ 已手動覆蓋（請按 ▶ 確認）</span>'
    : r.state === 'norec' ? '<span class="text-[0.6875rem] text-slate-400">沒有文字紀錄，無法比對</span>' : '';
  const tr = (id, play) => (r, i) => !dnAuHit(r) ? '' : `<tr class="border-t border-slate-200 dark:border-slate-800 ${DN_AU_ROW[r.state] || ''}" id="${id}${i}">
    <td class="p-1.5"><input type="checkbox" data-k="${esc(r.dir + r.name)}" onchange="dnAuPick(this)" ${mk[r.dir + r.name] ? 'checked' : ''} ${dnAuCan(r) ? '' : 'disabled'} class="w-5 h-5 cursor-pointer disabled:opacity-40" aria-label="重錄 ${esc(r.name)}"></td>
    <td class="p-1.5 whitespace-nowrap"><span class="${dnChip}">${esc(r.label)}</span></td>
    <td class="p-1.5 min-w-[12rem]">${r.state === 'changed' || r.state === 'replaced' ? `<p class="text-xs text-slate-500">舊（紀錄）：<span class="line-through">${esc(r.old)}</span></p><p>新：${esc(r.text)}</p>` : `<p>${esc(r.text)}</p>`}${badge(r)} ${own(r)}</td>
    <td class="p-1.5"><button onclick="${play(r, i)}" class="${dnSm}" ${r.has ? '' : 'disabled'}>▶</button></td>
    <td class="p-1.5 text-xs break-all"><span class="${r.has || r.clip ? 'text-slate-500' : 'text-rose-500 font-semibold'}">${esc(r.tag)}</span><br><code>${esc(r.dir + r.name)}</code>${dnAuCpBtn(r.name)}</td>
    <td class="p-1.5 text-xs whitespace-nowrap text-slate-500">${r.has ? `${r.rec ? '錄 ' + esc(r.rec) : '改 ' + fm(r.mtime)}<br>${kb(r.size)}${r.voice ? '<br>' + esc(r.voice.replace('en-US-', '').replace(':DragonHDLatestNeural', ' HD').replace('MultilingualNeural', ' Multi')) : ''}` : '—'}</td></tr>`;
  const rows = A.slots.map(tr('dn-au-r', (r, i) => `dnAuPlayOne(${i})`)).join('');
  const drows = A.deep.map(tr('dn-au-d', r => `dnAuPlayFile('${esc(r.dir + r.name)}')`)).join('');
  const dorows = A.dorph.map((r, i) => `<li class="flex flex-wrap items-center gap-2" id="dn-au-x${i}"><code class="text-xs break-all">${esc(r.dir + r.name)}</code>${dnAuCpBtn(r.name)}<span class="text-xs text-slate-500">${r.rec ? '錄 ' + esc(r.rec) : ''}</span><button onclick="dnAuPlayFile('${esc(r.dir + r.name)}')" class="${dnSm}">▶</button><span class="basis-full text-xs">錄的文字：${esc(r.old)}</span></li>`).join('');
  const thead = '<thead><tr class="text-xs text-slate-400 text-left"><th class="p-1.5">重錄</th><th class="p-1.5">位置</th><th class="p-1.5">念的文字</th><th class="p-1.5"></th><th class="p-1.5">實際播放的檔案</th><th class="p-1.5">錄音</th></tr></thead>';
  const orows = A.orph.map((r, i) => `<li class="flex flex-wrap items-center gap-2" id="dn-au-o${i}"><code class="text-xs break-all">${esc(r.dir + r.name)}</code>${dnAuCpBtn(r.name)}<span class="text-xs text-slate-500">${r.rec ? '錄 ' + esc(r.rec) : r.mtime ? '改 ' + fm(r.mtime) : ''} ${kb(r.size)}</span><button onclick="dnAuPlayFile('${esc(r.dir + r.name)}')" class="${dnSm}">▶</button>${r.old ? `<span class="basis-full text-xs">錄的文字：${esc(r.old)}</span>` : ''}<span class="basis-full text-[0.6875rem] text-amber-700 dark:text-amber-300">判斷理由：${esc(r.why || '')}</span></li>`).join('');
  const fb = (k, label) => `<button onclick="dnAuOnly('${k}')" class="${dnSm} ${A.only === k ? '!bg-indigo-600 !text-white' : ''}">${label}</button>`;
  const _dk = document.documentElement.classList.contains('dark'), _pd = window.matchMedia && matchMedia('(min-width:768px)').matches ? '1.25rem' : '1rem'; // 標題＋搜尋列固定在上方：用行內樣式，不依賴 Tailwind class
  dnModal(`<div class="${card} w-full max-w-4xl p-4 md:p-5"><div style="position:sticky;top:0;z-index:10;margin:-0.5rem -${_pd} 0.5rem;padding:0.5rem ${_pd} 0.25rem;background:${_dk ? '#0f172a' : '#fff'};border-bottom:1px solid ${_dk ? '#334155' : '#e2e8f0'}"><div class="flex items-center justify-between mb-2"><h2 class="font-bold">🔧 音檔修復 · ${esc(A.e)}</h2><button onclick="dnAuStop();dnClose()" class="text-slate-400 hover:text-slate-600 text-xl leading-none cursor-pointer" aria-label="關閉">×</button></div>
    <div class="flex gap-2 mb-2"><input id="dn-au-q" value="${esc(A.q)}" placeholder="貼上文字或 mp3 檔名，跳到那一列（Enter＝下一筆）" class="${dnInp}" oninput="dnAuFind(this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();dnAuFind(this.value,true)}"><button onclick="dnAuFind(document.getElementById('dn-au-q').value,true)" class="${dnSm} shrink-0">下一筆</button></div>
    <p id="dn-au-msg" class="text-xs text-slate-500 mb-2"></p></div>
    <p class="text-xs text-slate-500 mb-2 leading-relaxed">▶ 只播 mp3 本身（不會退回語音合成）。<span class="text-fuchsia-600 font-semibold">紫紅框</span>＝文稿改過、mp3 還是舊的。${A.hasLog ? '' : '（讀不到 voices-log.json，無法比對文字；用 file:// 開啟也讀不到。）'}</p>
    <div class="flex flex-wrap items-center gap-2 mb-2">${fb('', '全部（' + (A.slots.length + A.deep.length) + '）')}${fb('acc', '口音不同（' + n('acc') + '）')}${fb('changed', '文字已更新（' + n('changed') + '）')}${fb('replaced', '已手動覆蓋（' + n('replaced') + '）')}${fb('miss', '沒有 mp3（' + n('miss') + '）')}${fb('norec', '無文字紀錄（' + n('norec') + '）')}
      <button onclick="dnAuPlayAll()" class="${dnSm}">▶ 依序播放</button><button onclick="dnAuStop()" class="${dnSm}">■ 停止</button><span class="text-xs text-slate-500">孤兒 ${A.orph.length}</span></div>
    <div class="flex flex-wrap items-center gap-2 mb-2"><b class="text-xs">要重錄的：</b><button onclick="dnAuPickAll(true)" class="${dnSm}">全選</button><button onclick="dnAuPickAll(false)" class="${dnSm}">取消全選</button><span id="dn-au-n">${dnAuDlBtn()}</span></div>
    <p class="text-xs text-slate-500 mb-2 leading-relaxed">全選只勾目前篩選看得到的列。下載的檔案包含所有勾選的音檔（別的字標記過的也算），放到專案資料夾，再到語音工具按「🚩 重錄已標記」。沒有 mp3 的不用勾，語音工具會自動補錄。</p>
    <div class="overflow-x-auto"><table class="w-full text-sm">${thead}<tbody>${rows || '<tr><td colspan="6" class="p-3 text-xs text-slate-400">這一類沒有項目。</td></tr>'}</tbody></table></div>
    <div id="dn-au-marks">${dnAuMarkHtml()}</div>
    <h3 class="text-xs font-bold text-slate-400 mt-4 mb-1">孤兒檔（在 vocab/ 裡、名字屬於這個字，但目前詳解沒有任何 🔊 用到它）</h3>
    ${orows ? `<ul class="space-y-1">${orows}</ul>` : '<p class="text-xs text-slate-400">沒有。</p>'}
    <h3 class="text-sm font-bold mt-5 mb-1">深入詳解（${A.deep.length}）</h3>
    ${A.deep.length ? `<div class="overflow-x-auto"><table class="w-full text-sm">${thead}<tbody>${drows || '<tr><td colspan="6" class="p-3 text-xs text-slate-400">這一類沒有項目。</td></tr>'}</tbody></table></div>` : '<p class="text-xs text-slate-400">這個字還沒有深入詳解。</p>'}
    <h3 class="text-xs font-bold text-slate-400 mt-3 mb-1">深入詳解舊檔（錄過，但深入詳解已不再念）</h3>
    ${dorows ? `<ul class="space-y-1">${dorows}</ul><p class="text-xs text-slate-500 mt-1">清理：執行 auto_speech_產生語音mp3.py → Daily →「清理深入詳解舊音檔」。仍被文章或詳解使用的檔不會移動。</p>` : '<p class="text-xs text-slate-400">沒有。</p>'}
    <p class="text-[0.6875rem] text-slate-400 mt-3 leading-relaxed">修法：刪掉舊 mp3（或直接手動覆蓋）→ 執行 <code>python auto_speech_產生語音mp3.py daily</code>（缺檔與文字已更新的檔會列出來讓你重錄，手動覆蓋的檔會補記紀錄，並重建 index.json）→ 上傳 mp3、index.json、voices-log.json → 網頁 Ctrl+F5。</p></div>`);
}
function dnAuOnly(k) { const A = DN.au; if (!A) return; dnAuStop(); A.only = k; A.hit = -1; dnAuRender(); }
/* 搜尋：貼上文字或檔名 → 捲到那一列並框起來。整段貼上含 xxx.mp3 的訊息時，直接用檔名找。 */
function dnAuFind(v, next) {
  const A = DN.au; if (!A) return;
  A.q = v; const f = /[\w-]+\.mp3/i.exec(v), q = f ? f[0].toLowerCase() : dnAuKey(v);
  const hitText = r => f ? r.name.toLowerCase() === q : [r.text, r.old, r.name, r.label].some(t => t && dnAuKey(t).includes(q));
  const ids2 = (L, p) => (L || []).map((r, i) => hitText(r) ? p + i : '');
  const find = () => q ? A.slots.map((r, i) => hitText(r) ? 'dn-au-r' + i : '').concat(A.orph.map((r, i) => hitText(r) ? 'dn-au-o' + i : ''), ids2(A.deep, 'dn-au-d'), ids2(A.dorph, 'dn-au-x')).filter(Boolean) : [];
  let ids = find();
  if (A.only && ids.some(id => !document.getElementById(id))) { A.only = ''; dnAuRender(); const e = document.getElementById('dn-au-q'); if (e) { e.focus(); e.setSelectionRange(v.length, v.length); } }
  A.hit = ids.length ? (next ? (A.hit + 1) % ids.length : 0) : -1;
  document.querySelectorAll('[data-dnhit]').forEach(el => { el.removeAttribute('data-dnhit'); el.style.boxShadow = ''; });
  const el = ids.length ? document.getElementById(ids[A.hit]) : null;
  if (el) { el.dataset.dnhit = '1'; el.style.boxShadow = 'inset 0 0 0 3px #f59e0b'; el.scrollIntoView({ block: 'center' }); }
  const m = document.getElementById('dn-au-msg'); if (m) m.textContent = !q ? '' : ids.length ? `第 ${A.hit + 1}／${ids.length} 筆` : '找不到（只搜尋目前這個詳解的音檔）';
}
function dnAuStop() { DN.auPlay++; try { if (dnAu) { dnAu.pause(); dnAu = null; } } catch (e) {} document.querySelectorAll('[id^="dn-au-r"]').forEach(tr => tr.style.outline = ''); }
function dnAuPlayFile(path) { return new Promise(res => { dnAuStop(); const a = dnAu = new Audio(path + '?t=' + Date.now()); a.onended = () => res(true); a.onerror = () => { dnToast('讀不到 ' + path); res(false); }; a.play().catch(() => res(false)); }); }
function dnAuPlayOne(i) { const r = DN.au && DN.au.slots[i]; if (r && r.has) dnAuPlayFile(r.dir + r.name); }
async function dnAuPlayAll() {
  const A = DN.au; if (!A) return; dnAuStop(); const my = ++DN.auPlay;
  for (let i = 0; i < A.slots.length; i++) {
    const r = A.slots[i]; if (!r.has || !dnAuHit(r)) continue; if (my !== DN.auPlay) return;
    const tr = document.getElementById('dn-au-r' + i); if (tr) { tr.style.outline = '2px solid #6366f1'; tr.scrollIntoView({ block: 'nearest' }); }
    await new Promise(res => { const a = dnAu = new Audio(r.dir + r.name + '?t=' + Date.now()); a.onended = a.onerror = () => res(); a.play().catch(() => res()); });
    if (tr) tr.style.outline = ''; if (my !== DN.auPlay) return; await new Promise(res => setTimeout(res, 500));
  }
}
/* 一鍵複製單一音檔的檔名（不含資料夾）；這次開啟網頁期間複製過的，按鈕換成 ✓（關掉視窗再打開也還在，重新整理網頁才清掉） */
const dnAuCpBtn = n => DN.auCopied && DN.auCopied.has(n) ? '<span class="text-emerald-600 font-bold ml-1" title="已複製過">✓</span>' : `<button onclick="dnAuName(this)" data-n="${esc(n)}" class="${dnSm} !px-1.5 !py-0 ml-1" title="複製檔名">📋</button>`;
function dnAuName(b) {
  const n = b.dataset.n;
  (navigator.clipboard ? navigator.clipboard.writeText(n) : Promise.reject()).then(() => { (DN.auCopied = DN.auCopied || new Set()).add(n); b.outerHTML = dnAuCpBtn(n); dnToast('已複製 ' + n); }, () => dnToast('無法複製（請用 https 或 localhost 開啟）'));
}
function dnGoExtra(el) { // 入庫列的「看詳解」：核心單字（data-i）開核心單字詳解，其他開入庫單字的詳解
  dnSelClear();
  if (el.dataset.i != null && el.dataset.i !== '') { const a = dnArt(el.dataset.q); if (!a) return; cur.w = a.week; cur.d = a.day; dnOpenVocab(+el.dataset.i); return; }
  dnOpenExtra(el.dataset.q, el.dataset.t);
} // 入庫列的「看詳解」：直接跳到該字的詳解頁
function dnSetType(t) { if (DN.sel) { DN.sel.type = t; DN.typeOpen = false; dnBar(); } }
function dnSelAudio(t, type) { // 圈選的字／片語 → 共用單字庫 words/；句子 → vocab/（檔名規則與 vplay 相同：dnSlug(文字).mp3）；沒有這個檔回 null；詳解頁上有 🔊 但還沒錄的，回傳之後會用的檔名並標 todo
  let todo = null;
  if (cur.view === 'detail' && typeof dnAuSlots === 'function') { // 詳解頁：例句是「單字＋後綴」命名（delegation_e1.mp3），先對照畫面上每個 🔊 的實際檔案
    try {
      const q = dnAuKey(t), all = dnAuSlots(), hit = all.find(r => r.has && (dnAuKey(r.text) === q || dnAuKey(r.base) === q));
      if (hit) return { dir: hit.dir, name: hit.name };
      const no = all.concat(typeof dpAudioSlots === 'function' ? dpAudioSlots().slots : []).filter(r => dnAuKey(r.text) === q), ok = no.find(r => r.has);
      if (ok) return { dir: ok.dir, name: ok.name };
      if (no.length && !no[0].clip && VA.files && VW.files) todo = { dir: no[0].dir, name: no[0].name, todo: true };
    } catch (e) {}
  }
  const k = dnSlug(t) + '.mp3', w = VW.files && VW.files.has(k) ? { dir: 'audio/daily/words/', name: k } : null, s = dnSentFile(t), v = s || (VA.files && VA.files.has(k)) ? { dir: 'audio/daily/vocab/', name: s || k } : null;
  return (type === 'sentence' ? (v || w) : (w || v)) || todo;
}
const dnSelAuT = s => (s.src === 'detail' && s.raw) || s.text; // 詳解頁的 🔊 念的是圈到的那個拼法
function dnCopyAuName() { const s = DN.sel, a = s && dnSelAudio(dnSelAuT(s), s.type); if (!a) { dnToast('這段沒有 mp3'); return; } auCopy(a.name); dnToast(a.todo ? '已複製：' + a.name + '（還沒錄音，這是之後錄音會用的檔名）' : '已複製檔名：' + a.name + '（' + a.dir + '）'); }
/* ---------- 🚩 標記要重錄的音檔 ----------
   獨立存在 localStorage 'toeicAuRedo'（toeic 開頭 → cloud-sync 會同步）：[{ id:'audio/daily/vocab/xxx.mp3', t:時間(ms), au:1, off?:1 }]，
   手機與電腦的清單依 id 自動合併；取消用 off 記下，才不會被另一台的舊資料帶回來。
   下載成 audio-redo.json 放到 daily.json 旁邊，auto_speech_產生語音mp3.py 依此重錄；重錄後 voices-log.json 會記 mark，網頁讀到就自動拿掉標記。 */
const DN_AUKEY = 'toeicAuRedo';
function dnAuList() { try { const a = JSON.parse(localStorage.getItem(DN_AUKEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function dnAuMarks() { const m = {}; dnAuList().forEach(x => { if (!x.off) m[x.id] = x.t; }); return m; } // { 路徑: 標記時間 }
function dnAuSet(keys, on, t) {
  if (!keys.length) return;
  const m = new Map(dnAuList().map(x => [x.id, x]));
  keys.forEach(id => m.set(id, Object.assign({ id, t: t || Date.now(), au: 1 }, on ? {} : { off: 1 })));
  try { localStorage.setItem(DN_AUKEY, JSON.stringify([...m.values()])); } catch (e) { dnToast('標記儲存失敗'); }
}
function dnAuMigrate() { // 上一版標記放在主存檔 S.auRedo：搬到獨立清單
  try {
    if (!S.auRedo) return;
    const have = new Set(dnAuList().map(x => x.id));
    Object.entries(S.auRedo).forEach(([k, t]) => { if (!have.has(k)) dnAuSet([k], true, t); });
    delete S.auRedo; save();
  } catch (e) {}
}
function dnToggleAuMark() {
  const s = DN.sel, a = s && dnSelAudio(dnSelAuT(s), s.type); if (!a || a.todo) { dnToast('這段沒有 mp3'); return; }
  const k = a.dir + a.name, on = !dnAuMarks()[k];
  dnAuSet([k], on);
  dnToast(on ? '已標記重錄：' + a.name + '（共 ' + Object.keys(dnAuMarks()).length + ' 個）' : '已取消標記：' + a.name);
  dnBar();
}
async function dnAuMarkMove() { // 標記的檔後來被 rename_audio_句子檔名改新.py 改名（或還原）：標記跟著換到現在的檔名
  const dir = 'audio/daily/vocab/', m = dnAuMarks(), lost = Object.keys(m).filter(k => k.startsWith(dir) && VA.files && !VA.files.has(k.slice(dir.length)));
  if (!lost.length) return;
  const x = await fetch('audio-renames.json', { cache: 'no-cache' }); if (!x.ok) return;
  const to = new Map(); ((await x.json()).batches || []).forEach(b => { (b.items || []).forEach(i => to.set(i.old, i.new)); (b.undone || []).forEach(i => to.set(i.new, i.old)); });
  lost.forEach(k => { const n = to.get(k.slice(dir.length)); if (n && VA.files.has(n)) csQuiet(() => { dnAuSet([dir + n], true, m[k]); dnAuSet([k], false); }); });
}
async function dnAuMarkPrune() { // 拿掉已經重錄完成的標記
  try { await dnAuMarkMove(); } catch (e) {}
  try {
    const m = dnAuMarks(); if (!Object.keys(m).length) return;
    const log = await dnAuLoadLog(); if (!log) return;
    const done = Object.keys(m).filter(k => log[k] && log[k].mark >= m[k]);
    if (done.length) { csQuiet(() => dnAuSet(done, false)); dnBar(); }
  } catch (e) {}
}
setTimeout(() => { csQuiet(dnAuMigrate); dnAuMarkPrune(); }, 1500);
async function dnAuMarkDownload() {
  const m = dnAuMarks(), ks = Object.keys(m), n = ks.length; if (!n) { dnToast('目前沒有標記'); return; }
  const log = DN.auLog || await dnAuLoadLog(), own = log ? (await Promise.all(ks.map(async k => await dnAuOwn(k, log) === 'own' ? k : ''))).filter(Boolean) : [];
  if (own.length && !confirm(`有 ${own.length} 個是你自己錄的，重錄會蓋掉：\n${own.slice(0, 8).map(k => k.split('/').pop()).join('\n')}${own.length > 8 ? '\n…' : ''}\n\n確定要一起重錄嗎？（按取消就不下載，先去取消勾選）`)) return;
  const uk = Object.fromEntries(ukPend().map(k => [k, S.uk[k]])); // 還沒寫進 vocab_tags.json 的英式標籤一起帶上，語音工具才知道要用哪種口音
  dnDownload('audio-redo.json', JSON.stringify(Object.keys(uk).length ? { files: m, uk } : { files: m }, null, 1), 'application/json');
  dnToast('已下載 audio-redo.json（' + n + ' 個檔）');
}
function dnAuMarkRemove(b) { dnAuSet([b.dataset.k], false); dnAuPickSync(); }
function dnAuMarkClear() { if (!confirm('清除全部重錄標記？')) return; dnAuSet(Object.keys(dnAuMarks()), false); dnAuPickSync(); }
function dnAuMarkHtml() {
  const ks = Object.keys(dnAuMarks());
  const li = ks.map(k => `<li class="flex flex-wrap items-center gap-2"><code class="text-xs break-all">${esc(k)}</code><button onclick="dnAuPlayFile('${esc(k)}')" class="${dnSm}">▶</button><button data-k="${esc(k)}" onclick="dnAuMarkRemove(this)" class="${dnSm}">取消</button></li>`).join('');
  return `<h3 class="text-sm font-bold mt-4 mb-1">🚩 已標記重錄（全部詳解共 ${ks.length} 個）</h3>${ks.length ? `<ul class="space-y-1">${li}</ul><div class="flex gap-2 mt-2"><button onclick="dnAuMarkClear()" class="${dnSm}">全部清除</button></div>` : '<p class="text-xs text-slate-400">沒有。</p>'}`;
}
function myphAddSel() { const s = DN.sel; if (!s || s.src === 'detail') return; myphAdd(s.qid, s.from, s.to); dnSelClear(); }
function dnSelClear() { DN.sel = null; DN.typeOpen = false; try { window.getSelection().removeAllRanges(); } catch (e) {} dnBar(); }
function dnAddNw() { // 圈選視窗：把選取的字／片語加入「🆕 新單字」（不綁週次、不掛在任何一篇底下）
  const s = DN.sel; if (!s || s.opts) return;
  if (typeof nwList !== 'function') { dnToast('新單字模組沒載入'); return; }
  const t = typeof nwNormText === 'function' ? nwNormText(s.text) : String(s.text || '').trim();
  if (!t || !/[A-Za-z]/.test(t) || /[\u4e00-\u9fff]/.test(t) || t.length > 80) { dnToast('新單字只收英文單字或短片語'); return; }
  if (dnBanked(t)) { if (!dnAskStudy(t)) dnToast('這個已經在庫了'); return; }
  if (nwList().some(n => dnKey(n.text) === dnKey(t))) { dnToast('這個字已經在新單字清單裡'); return; }
  const now = Date.now();
  nwList().push({ id: dnId('n'), text: t, type: /\s/.test(t) ? 'phrase' : 'word', note: '', ...(PN.isName(t) ? { proper: 1 } : {}), ...nwSoloN(t, PN.isName(t)), created: now, updated: now, t: now, base: DATA.map(idOf) });
  nwSave(); dnSelClear(); dnToast(nwList()[nwList().length - 1].own ? nwSoloMsg(t) : '已加入新單字（不綁週次）'); render();
}
function dnAddMark(mode) { // mode：'own'＝本篇入庫（複習用，不補詳解）、'sup'＝入庫並補充詳解、省略＝照舊
  const s = DN.sel; if (!s || s.opts) return; // opts：還沒選要用原形還是照原文的拼法
  if (s.src === 'detail') { // 從詳解頁入庫：全域去重，不綁週次；qid 只當「發現於」與提示詞的文章脈絡
    const solo = mode === 'solo'; // 加到詳解延伸：字已因詳解／核心單字／別篇入庫算在庫，仍要在本篇自己一筆（複習用，沿用原本詳解）；只擋「本篇詳解延伸已有同一筆」
    if (solo ? dnMarks().some(m => m.qid === s.qid && m.src === 'detail' && dnKey(m.text) === dnKey(s.text)) : dnBanked(s.text)) { if (!dnAskStudy(s.text)) dnToast('這個已經在庫了'); return; }
    if (!solo && !s.rel && !s.fk && !dnRelAsk(s.text)) return; // s.rel／s.fk：圈選視窗已經說明原形的狀況，不用再問一次
    const now = Date.now(), so = solo ? {} : nwSoloM(s.text, s.type); // 原形已在庫 → 單獨入庫
    dnMarks().push({ id: dnId('m'), qid: s.qid, text: s.text, type: s.type, ctx: s.type === 'sentence' ? s.text : (s.ctx || s.text), from: 0, to: 0, src: 'detail', head: s.head || '', note: '', ...(solo ? { own: true } : so), created: now, updated: now });
    save(); dnSelClear(); dnToast(so.solo ? nwSoloMsg(s.text) : solo ? `「${s.type === 'sentence' ? '這一句' : s.text}」已入庫${dnPlace(s, s.text)}` : `已入庫（${DNT[s.type]}），到「📌 入庫彙整」補詳解`); render(); return;
  }
  const exM = dnMarks().find(m => m.qid === s.qid && dnKey(m.text) === dnKey(s.text));
  if (exM && !(exM.own && mode === 'sup')) { if (!dnAskStudy(s.text)) dnToast(exM.own ? '這個已經在本篇入庫（複習用）了' : '這個已經入庫了'); return; }
  if (((dnArt(s.qid) || {}).vocab || []).some(v => dnKey(v.word) === dnKey(s.text))) { dnToast('這是本篇的核心單字，不用入庫（按「看詳解」）'); return; }
  if (!exM && !s.rel && !s.fk && !dnRelAsk(s.text)) return; // s.rel／s.fk：入庫列已經說明原形的狀況，不用再問一次
  const x = dnArt(s.qid), p = String(x ? x.passage : '');
  const now = Date.now();
  const el = dnElsewhere(s.qid, s.text), cx = s.type === 'sentence' ? s.text : dnCtxOf(p, s.from, s.to, s.text);
  const own = mode === 'own' && !!(el && el.merged) && s.type !== 'sentence'; // 別篇已有詳解、只想在本篇複習：不補詳解
  const so = exM ? {} : nwSoloM(s.text, s.type); // 原形已在庫、另外入庫變化形 → 單獨入庫
  if (exM) { delete exM.own; exM.updated = now; } // 本篇複習 → 改為補充詳解
  else dnMarks().push({ id: dnId('m'), qid: s.qid, text: s.text, type: s.type, ctx: cx, from: s.from, to: s.to, note: '', ...dnFormOf(s), ...(own ? { own: true } : so), created: now, updated: now });
  const sup = !own && !!(el && el.merged && s.type !== 'sentence' && typeof nwAddSupplement === 'function' && nwAddSupplement(s, cx, x)); // 別篇已有詳解：把這篇的句子交給「新單字」流程，請 AI 判斷要不要補充用法
  save(); dnSelClear();
  dnToast(so.solo ? nwSoloMsg(s.text) : own ? `已在本篇入庫（複習用），沿用 ${el.label} 的詳解，不補充詳解` : el && el.merged ? (sup ? `已入庫，沿用 ${el.label} 的詳解；這句已加進「新單字」，會請 AI 判斷要不要補充用法` : `已入庫，沿用 ${el.label} 的詳解`) : `已入庫（${DNT[s.type]}）`); render();
}
/* ---------- 例句本：在詳解頁圈選例句（整句或其中幾個字）→ 收藏整句。畫面在 daily.js 的 renderBook ----------
   存在 S.sents[句子識別碼] = { en, zh, w 哪個單字的詳解, q 文章id, a／suf vplay 找 mp3 用的文字與後綴, hi 圈選的那幾個字（整句＝空字串）, t 收藏時間 } */
const snAll = () => S.sents || (S.sents = {});
function snPick(node, text, D) { // 圈選的位置在哪一句例句：往上找旁邊的 🔊；單字、片語、英文解說的 🔊 不算
  let b = null;
  for (let el = node; el && el.id !== 'detail-text' && !b; el = el.parentElement) b = [...el.children].find(c => c.tagName === 'BUTTON' && /^vplay\(/.test(c.getAttribute('onclick') || '')) || null;
  if (!b) return null;
  const mm = /this\.dataset\.(\w+), '(\w*)', this\.dataset\.w\)/.exec(b.getAttribute('onclick')), en = String(b.dataset.w || '').trim(); if (!mm || !en) return null;
  const suf = mm[2], own = suf === '' && D.e.type === 'sentence';
  if (!own && (DN_WORD_SUF.test(suf) || !DN_SENT_SUF.test(suf))) return null;
  const a = dnNorm(en), t = dnNorm(text); if (!a.includes(t) && !t.includes(a)) return null;
  let zh = own ? D.e.zh || '' : '';
  const walk = o => { if (zh || !o || typeof o !== 'object') return; if (o.en === b.dataset.w && o.zh && o !== D.ex) { zh = o.zh; return; } Object.values(o).forEach(walk); };
  if (!own) walk(D.ex);
  const li = b.closest('li');
  if (!zh && suf === '_ctx' && D.e.ctx_zh && (!li || li.textContent.includes('（本篇）'))) zh = dnNoLabZh(en, D.e.text, D.e.ctx_zh);
  if (!zh) { const p = [...(b.parentElement.querySelectorAll('p') || [])].find(q => /[\u4e00-\u9fff]/.test(q.textContent)); if (p) { const c = p.cloneNode(true); c.querySelectorAll('span,button').forEach(q => q.remove()); zh = dnCleanUi(c.textContent); } }
  if (!zh && suf === '_ctx') zh = snArtZh(en);
  return { en, zh: String(zh), w: D.e.text, q: idOf(D.x), a: b.dataset[mm[1]] || '', suf, hi: a.includes(t) && t.length < a.replace(/[.!?]+$/, '').length ? text : '' };
}
function snArtZh(en) { // 文章原句的中文：用文章的中英逐句對應（zhPlan）找；找不到就留白
  try {
    const x = dnArts().find(o => String(o.passage || '').includes(en)), P = x && zhPlan(x); if (!P) return '';
    const i = x.timing.findIndex(t => String(x.passage).slice(t.from, t.to).trim() === en); if (i < 0) return '';
    return P.toks.filter(t => /\S/.test(t)).filter((t, j) => P.map[j] <= i && i <= P.map2[j]).map(t => t.trim()).join('');
  } catch (e) { return ''; }
}
function snToggle() {
  const s = DN.sel, o = s && s.ex; if (!o) return;
  const k = dnSentId(o.en), on = snAll()[k];
  if (on) delete S.sents[k]; else S.sents[k] = Object.assign({}, o, { t: Date.now() });
  save(); dnSelClear(); snMark(); renderSide(); dnToast(on ? '已從例句本移除' : '★ 已收進例句本');
}
function snMark() { // 詳解頁：收藏過的例句後面顯示 ★（用 CSS 畫，不影響圈選到的文字）
  document.querySelectorAll('#detail-text button[onclick^="vplay("]').forEach(b => {
    let n = b.nextElementSibling; while (n && n.tagName !== 'DIV') n = n.nextElementSibling;
    if (n) n.classList.toggle('sn-on', !!snAll()[dnSentId(b.dataset.w || '')]);
  });
}
/* ---------- ⭐ 重點單字：圈選 → 收藏到生詞本。生詞本認的是入庫項目（鍵 m:文章id:入庫id），所以還沒入庫的會順便入庫 ---------- */
function dnKeyMark(text) { // 這個字已收藏的那一筆；沒有＝undefined
  const k = dnKey(text); return dnMarks().find(m => dnKey(m.text) === k && S.saved && S.saved[dnSaveKey(m)]);
}
function dnToggleKey() {
  const s = DN.sel; if (!s || s.type === 'sentence' || s.opts) return;
  const on = dnKeyMark(s.text);
  if (on) { toggleSave(dnSaveKey(on)); save(); dnSelClear(); dnToast('已取消重點單字（入庫紀錄保留）'); render(); return; }
  const k = dnKey(s.text);
  let m = dnMarks().find(q => q.qid === s.qid && dnKey(q.text) === k) || dnMarks().find(q => dnKey(q.text) === k && /^[\w-]+$/.test(String(q.id)));
  if (!m) {
    const det = s.src === 'detail', x = dnArt(s.qid), now = Date.now();
    m = { id: dnId('m'), qid: s.qid, text: s.text, type: s.type, ctx: det ? (s.ctx || s.text) : dnCtxOf(String(x ? x.passage : ''), s.from, s.to, s.text), from: det ? 0 : s.from, to: det ? 0 : s.to, note: '', ...dnFormOf(s), ...nwSoloM(s.text, s.type), created: now, updated: now };
    if (det) Object.assign(m, { src: 'detail', head: s.head || '' });
    if (dnBanked(s.text)) m.own = true; // 已有詳解／核心單字：只供複習，不再請 AI 補
    dnMarks().push(m);
  }
  toggleSave(dnSaveKey(m)); save(); dnSelClear(); dnToast('★ 已列為重點單字，收藏到生詞本'); render();
}

/* 文稿上畫底線：事後在 DOM 上把對應的文字包起來（不影響排版、不影響 timing 句子的 span） */
function dnLocate(p, m) {
  if (p.slice(m.from, m.to) === m.text || (m.form && p.slice(m.from, m.to) === m.form)) return { from: m.from, to: m.to };
  if (m.form) { const j = p.toLowerCase().indexOf(String(m.form).toLowerCase()); if (j >= 0) return { from: j, to: j + m.form.length }; }
  const i = p.toLowerCase().indexOf(String(m.text).toLowerCase());
  return i < 0 ? null : { from: i, to: i + m.text.length };
}
function dnApplyMarks() {
  const x = find(cur.w, cur.d); if (!x) return;
  const ms = dnMarksOf(idOf(x)); if (!ms.length) return;
  const p = String(x.passage || ''), one = document.getElementById('passage-text');
  const segs = one ? [{ el: one, base: 0, len: p.length }] : dnPairSegs(x); // 單語：整段；中英對照：每個英文句各自一段
  if (!segs.length) return;
  ms.slice().sort((a, b) => (b.to - b.from) - (a.to - a.from)).forEach(m => { // 長的先包，短的包在裡面
    const loc = dnLocate(p, m); if (!loc) return;
    segs.forEach(sg => {
      const lo = Math.max(loc.from, sg.base), hi = Math.min(loc.to, sg.base + sg.len); if (lo >= hi) return;
      const tw = document.createTreeWalker(sg.el, NodeFilter.SHOW_TEXT), nodes = []; let pos = 0, n;
      while ((n = tw.nextNode())) { nodes.push({ n, s: pos, e: pos + n.nodeValue.length }); pos += n.nodeValue.length; }
      if (pos !== sg.len) return; // 這段的文字和 passage 對不上（例如文稿剛改過、timing 還沒更新）：不畫，不會壞
      nodes.forEach(o => {
        const a = Math.max(lo - sg.base, o.s) - o.s, b = Math.min(hi - sg.base, o.e) - o.s;
        if (a >= b) return;
        let mid = o.n; if (a > 0) mid = mid.splitText(a); if (b - a < mid.nodeValue.length) mid.splitText(b - a);
        const sp = document.createElement('span'); sp.className = 'mk mk-' + m.type; sp.dataset.id = m.id;
        mid.parentNode.insertBefore(sp, mid); sp.appendChild(mid);
      });
    });
  });
}
document.getElementById('main').addEventListener('click', e => { // 在文稿上：選字時不要觸發「點句子播放」；點底線＝開啟該筆入庫
  const t = e.target, inP = t.closest && t.closest('#passage-text, #pair-text'); if (!inP) return;
  if (!cur.mk) return; // 播放模式：照舊點句子播放
  e.stopPropagation(); // 標註模式：點／選文稿一律不播放
  const s = window.getSelection();
  if (s && !s.isCollapsed) return;
  const hx = t.closest('mark.hl[data-vx]'); if (hx && typeof hlOpenX === 'function') { hlOpenX(null, hx.dataset.vx); return; } // 標示的字（入庫／詳解延伸／新單字）：直接開詳解，不先跳入庫選單
  const h = t.closest('mark.hl[data-vi]'); if (h && typeof hlOpen === 'function') { hlOpen(null, +h.dataset.vi); return; } // 標示的核心單字：直接開詳解
  const m = t.closest('.mk'); if (m) { dnMarkMenu(m.dataset.id); return; } // 其餘（句子、沒被標示的入庫項目）：開入庫選單 // 標註模式：點標示的核心單字 → 開詳解（雙擊選字不會開）
}, true);
function dnMarkMenu(id) {
  const m = dnMarks().find(q => q.id === id); if (!m) return;
  DN.mk = id;
  const merged = dnMerged(m), own = !!dnFindExtra(dnArt(m.qid) || {}, m.text), srcA = merged ? dnExtraSrc(dnArt(m.qid), m.text) : null;
  dnModal(`<div class="${card} w-full max-w-lg p-4 md:p-5"><div class="flex items-center justify-between mb-3"><h2 class="font-bold">📌 入庫項目</h2><button onclick="dnClose()" class="text-slate-400 hover:text-slate-600 text-xl leading-none cursor-pointer" aria-label="關閉">×</button></div>
    <p class="text-lg font-bold break-words">${esc(m.text)}</p><p class="text-xs text-slate-500 mt-1 mb-3">${esc(dnArtLabel(m.qid))}　${merged ? `<span class="text-emerald-600">✔ 詳解已寫回${srcA && !own ? '（沿用 ' + dnLabV(srcA) + '）' : ''}</span>` : '待補詳解'}</p>
    <label class="block text-xs text-slate-500 mb-1">類型</label><div class="flex gap-1.5 mb-3">${['word', 'phrase', 'sentence'].map(t => `<button onclick="dnMkType('${t}')" id="dn-mt-${t}" data-on="${m.type === t ? 1 : 0}" class="text-xs rounded-lg px-3 py-1.5 cursor-pointer ${m.type === t ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}">${DNT[t]}</button>`).join('')}</div>
    <label class="block text-xs text-slate-500 mb-1">我的備註（給 AI 看，例如：不懂為什麼用 on）</label><textarea id="dn-mn" rows="3" class="${dnInp} mb-3">${esc(m.note || '')}</textarea>
    <div class="flex flex-wrap gap-2 justify-between">${own ? '<span class="text-[0.6875rem] text-slate-400 self-center max-w-[14rem]">詳解已寫回 daily.json，無法在這裡刪除。</span>' : `<button onclick="dnDelMark('${m.id}')" class="${btn} text-rose-500">刪除</button>`}<div class="flex gap-2">${merged ? `<button onclick="dnClose();dnOpenExtra('${m.qid}',this.dataset.t)" data-t="${esc(m.text)}" class="${btn} ${dnLine}">看詳解</button>` : ''}<button onclick="dnSaveMark()" class="${btn} ${dnPri}">儲存</button></div></div></div>`);
}
function dnMkType(t) { ['word', 'phrase', 'sentence'].forEach(k => { const b = document.getElementById('dn-mt-' + k); if (!b) return; const on = k === t; b.dataset.on = on ? 1 : 0; b.className = 'text-xs rounded-lg px-3 py-1.5 cursor-pointer ' + (on ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'); }); }
function dnSaveMark() {
  const m = dnMarks().find(q => q.id === DN.mk); if (!m) return dnClose();
  const on = ['word', 'phrase', 'sentence'].find(k => { const b = document.getElementById('dn-mt-' + k); return b && b.dataset.on === '1'; });
  const nt = (document.getElementById('dn-mn') || {}).value || '';
  m.type = on || m.type; m.note = nt.trim(); m.updated = Date.now(); save(); dnClose(); render();
}
function dnDelMark(id) { if (!confirm('確定刪除這筆入庫？')) return; if (typeof nwOnMarkDel === 'function') nwOnMarkDel(id); dnSavedDrop(id); S.marks = dnMarks().filter(m => m.id !== id); save(); dnClose(); render(); }
function dnDelMark2(id) { if (!confirm('確定刪除這筆入庫？')) return; if (typeof nwOnMarkDel === 'function') nwOnMarkDel(id); dnSavedDrop(id); S.marks = dnMarks().filter(m => m.id !== id); save(); render(); }

/* 入庫卡片的「收藏單字」：和核心單字卡一樣放進生詞本（S.saved），鍵＝m:文章id:入庫id（生詞本頁 renderBook 的 'm' 分支顯示）。句子不收；入庫 id 含特殊字元的（字庫自動項目）不顯示按鈕 */
const dnSaveKey = m => 'm:' + m.qid + ':' + m.id;
const dnSaveBtn = m => (m.type === 'sentence' || !/^[\w-]+$/.test(String(m.id)) || !/^[\w-]+$/.test(String(m.qid))) ? '' : `<button onclick="toggleSave('${dnSaveKey(m)}')" class="${btn} mt-2 text-xs w-full border border-slate-200 dark:border-slate-800 ${S.saved[dnSaveKey(m)] ? 'bg-amber-50 border-amber-300 text-amber-700 dark:bg-amber-950 dark:text-amber-300' : 'hover:bg-slate-50 dark:hover:bg-slate-800'}">${S.saved[dnSaveKey(m)] ? '★ 已加入生詞本' : '☆ 收藏單字'}</button>`;
function dnSavedDrop(markId) { const m = dnMarks().find(q => q.id === markId); if (m && S.saved) delete S.saved[dnSaveKey(m)]; } // 刪掉入庫時一併移除它在生詞本的收藏
function dnMyCard(m, prLine = '', mix = false) { // prLine＝練習度那一行、mix＝混排時句子不佔整列（daily.js）； 我的入庫卡片：版型與核心多益單字一致，初步說明取自已寫回的 extra_vocab（zh／en／note）
  const x = dnArt(m.qid), e = x && dnFindExtraAny(x, m.text), full = m.type === 'sentence';
  const sp = e && e.ipa ? `<p class="text-xs text-slate-400">${esc(e.ipa)}</p>` : '';
  const pos = e && e.pos ? `<span class="text-xs text-slate-500 italic ml-1">${esc(e.pos)}</span>` : '';
  const body = e
    ? `${e.zh ? `<p class="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-300">${esc(e.zh)}</p>` : ''}${e.en ? `<p class="text-xs mt-1 text-slate-500 dark:text-slate-400">${esc(e.en)}</p>` : ''}${e.note ? `<p class="text-xs mt-1.5 text-slate-600 dark:text-slate-300 line-clamp-3">${esc(e.note)}</p>` : ''}`
    : `<p class="mt-2 text-xs text-slate-400">尚無詳解，可到「📌 入庫彙整」產生提示詞請 AI 補。</p>${m.why ? `<p class="text-xs mt-1 text-slate-500 dark:text-slate-400">${m.head ? `從 ${esc(m.head)} 延伸：` : ''}${esc(m.why)}</p>` : ''}${m.note ? `<p class="text-xs mt-1 text-slate-500 dark:text-slate-400">我的備註：${esc(m.note)}</p>` : ''}`;
  return `<div class="${card} p-4 flex flex-col justify-between${full && !mix ? ' sm:col-span-2 md:col-span-3' : ''}">
    <div>
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0">
          <button onclick="dnOpenMark('${m.id}')" class="text-base font-bold text-left break-words underline decoration-dotted decoration-slate-400 underline-offset-4 hover:text-indigo-600 cursor-pointer">${esc(full && m.text.length > 80 ? m.text.slice(0, 80) + '…' : m.text)}</button>${pos}
          <span class="ml-1 align-middle whitespace-nowrap text-[0.625rem] rounded px-1.5 py-0.5 ${DNTC[m.type]}">${DNT[m.type]}</span>${m.own ? '<span class="ml-1 align-middle text-[0.625rem] rounded px-1.5 py-0.5 bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300">複習用</span>' : ''}${sp}
        </div>
        <button onclick="vplay('${m.qid}', this.dataset.w, '', this.dataset.w)" data-w="${esc(m.text)}" data-vq="${m.qid}" data-vw="${esc(m.text)}" class="text-slate-400 hover:text-indigo-600 text-lg shrink-0">🔊</button>${dnLvSlot(e)}
      </div>${prLine}
      ${body}
    </div>
    <div>
    <div class="flex gap-2 mt-3">
      ${e ? (typeof wqBtn === 'function' && dnArt(m.qid) ? wqBtn(dnArt(m.qid), m.text, m.type, `${btn} text-xs flex-1 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800`, `<button onclick="dnOpenMark('${m.id}')" class="${btn} text-xs flex-1 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800">詳解 ›</button>`) : `<button onclick="dnOpenMark('${m.id}')" class="${btn} text-xs flex-1 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800">詳解 ›</button>`) : ''}
      ${e ? '' : `<button onclick="dnMarkMenu('${m.id}')" class="${btn} text-xs flex-1 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800">備註／類型／刪除</button>`}${m.own ? `<button onclick="dnDelMark2('${m.id}')" class="${btn} text-xs text-rose-500 border border-slate-200 dark:border-slate-800">移除</button>` : ''}
    </div>
    ${dnSaveBtn(m)}
    </div>
  </div>`;
}
/* 每日頁：「我的入庫」區塊 */
function dnOpenMark(id) { const m = dnMarks().find(q => q.id === id); if (!m) return; if (dnMerged(m)) dnOpenExtra(m.qid, m.text); else dnMarkMenu(id); }

/* ======================= 入庫彙整頁（含 AI 提示詞） ======================= */
const dnChecked = m => DN.chk[m.id] !== undefined ? DN.chk[m.id] : (!dnMerged(m) || DN.mf === 'gap');
/* ---------- 已寫回的詳解還缺什麼（可在提示詞區選擇補上）---------- */
const dnFillKeys = { en: '英文解說', col: '搭配例句', forms: '屈折變化＋發音＋例句', fam: '相關字音標＋例句', deriv: '衍生字＋記憶連結', pos: '多詞性用法＋英文解說', sense: '多義', conf: '易混淆例句', sim: '近義片語例句', schunk: '句子：意群斷句', spara: '句子：同義改寫', spat: '句子：句型模板', skw: '句子：重點字詞', ckind: '易混淆分類', dex: '同字族例句', ipa: '單字音標（多義／易混淆／近義／搭配）' };
/* 易混淆分類 kind（confusable 每一筆的選填欄位，陣列、可複選）：spell 形似／sound 音似／meaning 義近／root 同字根／zhsame 中文同義／antonym 反義（意思相反，如 deposit／withdraw）／related 相關字（同一主題、語意相關）。純粹可互換的同義說法放 similar，不放這裡 */
const DN_KIND = { spell: '形似', sound: '音似', meaning: '義近', root: '同字根', zhsame: '中文同義', antonym: '反義', related: '相關字' };
const dnKindOk = c => !!c && typeof c === 'object' && dnArr(c.kind).length > 0 && dnArr(c.kind).every(k => DN_KIND[k]);
/* 單字音標：多義 senses（每一筆）、易混淆 confusable、近義 similar、常用搭配 collocations 裡「單字」（沒有空格）的項目都要有 ipa；片語不用 */
const dnOneWord = s => !!s && !/\s/.test(String(s).trim());
const dnNoIpa = o => !(o && typeof o === 'object' && o.ipa && String(o.ipa).trim());
const dnIpaGap = (e, withSenses) => {
  const miss = (arr, kf) => dnArr(arr).some(o => o && typeof o === 'object' && dnOneWord(kf(o)) && dnNoIpa(o));
  return !!e && ((withSenses && dnArr(e.senses).some(o => o && typeof o === 'object' && dnNoIpa(o))) || miss(e.confusable, o => o.word || o.phrase) || miss(e.similar, o => o.phrase || o.word) || miss(e.collocations, o => o.phrase || o.p));
};
const dnCkindGap = e => { const cf = dnArr(e && e.confusable); return cf.length > 0 && !cf.every(dnKindOk); }; // 有易混淆、但有任何一筆沒有合法的 kind
const dnCkindOfMark = m => { const x = dnArt(m.qid), e = x && dnFindExtraAny(x, m.text); return !!(e && (m.type === 'word' || m.type === 'phrase') && dnIsPrimary(m) && dnCkindGap(e)); };
const dnKindChips = o => dnArr(o && o.kind).filter(k => DN_KIND[k]).map(k => ` <span class="${dnChip} !bg-sky-100 !text-sky-800 dark:!bg-sky-950 dark:!text-sky-300">${DN_KIND[k]}</span>`).join('');
function dnGapsOf(m, force) { // force＝true：詳解頁單一字的維護用，不檢查是不是「主入庫」
  const x = dnArt(m.qid), e = x && dnFindExtraAny(x, m.text); if (!e || (!force && !dnIsPrimary(m))) return [];
  if (m.type === 'sentence') return dnSentGaps(e);
  if (e.proper) return (e.en && String(e.en).trim()) ? [] : ['en']; // 專有名詞：沒有 forms／derived／pos_uses…，只檢查英文解說
  const g = [];
  if (!(e.en && String(e.en).trim())) g.push('en');
  if (m.type === 'word') {
    const cs = dnArr(e.collocations); if (!cs.length || !cs.every(c => c && c.example && c.example.en)) g.push('col');
    const fs = e.forms; if (!Array.isArray(fs) || !fs.every(f => f && typeof f === 'object' && f.ipa && f.example && f.example.en)) g.push('forms'); // 每個屈折變化都要有音標與例句；forms 是空陣列＝AI 已確認沒有屈折變化，視為完整；沒有這個欄位＝缺
    const ms = dnArr(e.family); if (ms.length && !ms.every(f => f && typeof f === 'object' && f.ipa && f.example && f.example.en)) g.push('fam');
    const ds = e.derived; if (!Array.isArray(ds) || !ds.every(f => f && typeof f === 'object' && f.w && f.ipa && f.zh && f.link)) g.push('deriv'); // derived 是空陣列＝AI 已確認沒有常見衍生字，視為完整
    if (DN.fill.dex && dnArr(e.derived).length && !dnArr(e.derived).every(f => f && typeof f === 'object' && f.example && f.example.en)) g.push('dex'); // 同字族例句：預設不勾選（舊資料很多），在「補齊內容」勾選後才列入未完整
    const pu = e.pos_uses; if (!Array.isArray(pu) || !pu.every(f => f && typeof f === 'object' && f.pos && f.ipa && f.zh && f.en && f.example && f.example.en)) g.push('pos'); // pos_uses／senses 空陣列＝AI 已確認只有單一詞性／單一意思，視為完整；舊詳解沒這兩欄＝缺
    const sn = e.senses; if (!Array.isArray(sn) || !sn.every(f => f && typeof f === 'object' && f.pos && f.zh && f.example && f.example.en)) g.push('sense');
  }
  if (m.type === 'word' || m.type === 'phrase') { // 易混淆：每一筆都要有例句；沒有易混淆項目（空陣列／沒欄位）不算缺
    const cf = dnArr(e.confusable); if (cf.length && !cf.every(c => c && typeof c === 'object' && c.zh && c.example && c.example.en)) g.push('conf');
    if (DN.fill.ckind && dnCkindGap(e)) g.push('ckind'); // 易混淆分類：預設不勾選（舊資料很多），在「補齊內容」勾選後才列入未完整
    const sm = dnArr(e.similar); if (sm.length && !sm.every(c => c && typeof c === 'object' && c.zh && c.example && c.example.en)) g.push('sim'); // 近義片語：每一筆都要有例句
    if (dnIpaGap(e, m.type === 'word')) g.push('ipa'); // 單字音標：多義、易混淆、近義、搭配裡的「單字」都要有 ipa
  }
  return g;
}
/* 入庫句子：缺哪些內容（意群斷句、同義改寫、句型模板、重點字詞）；key_words 空陣列＝AI 已確認沒有值得註記的字，視為完整 */
function dnSentGaps(e) {
  const g = [], ok = (a, f) => Array.isArray(a) && a.length > 0 && a.every(o => o && typeof o === 'object' && f(o));
  if (!ok(e.chunks, c => c.en && c.zh)) g.push('schunk');
  if (!ok(e.paraphrase, c => c.en)) g.push('spara');
  if (!(e.pattern && String(e.pattern).trim())) g.push('spat');
  const kw = e.key_words;
  if (!Array.isArray(kw) || !kw.every(o => o && typeof o === 'object' && o.w && o.zh && (/\s/.test(String(o.w).trim()) || (o.ipa && o.pos)))) g.push('skw');
  return g;
}
/* 句中值得注意的字：發音＋音標詞性＋中文；已在庫的字給連結（點了看詳解），還沒入庫的字給「＋ 入庫」 */
function dnKwHtml(x, xs, e, o, i) {
  if (!o || typeof o !== 'object' || !o.w) return `<li>${dnV(o)}</li>`;
  const b = dnBanked(o.w); let act;
  if (!b) act = `<button onclick="dnAddKw(this)" data-q="${idOf(x)}" data-w="${esc(o.w)}" data-h="${esc(e.text)}" class="${dnSm} !px-2 !py-0.5 shrink-0">＋ 入庫</button>`;
  else {
    const mk = b.where === 'mark' ? dnMarks().find(q => dnKey(q.text) === dnKey(o.w)) : null;
    const lab = b.where === 'vocab' ? '核心單字' : (b.where === 'extra' || (mk && dnMerged(mk))) ? '詳解' : '已入庫';
    act = `<button onclick="dnOpenKw(this)" data-w="${esc(o.w)}" class="${dnSm} !px-2 !py-0.5 shrink-0">${lab} ›</button>`;
  }
  return `<li class="flex items-start gap-2">${dnSpk(xs, e, '_kw' + (i + 1), o.w)}<div class="flex-1 min-w-0"><b>${esc(o.w)}</b>${o.ipa ? ` <span class="text-slate-500">${esc(o.ipa)}</span>` : ''}${o.pos ? ` <i class="text-slate-500">${esc(o.pos)}</i>` : ''}${o.zh ? `　${esc(o.zh)}` : ''}</div>${act}</li>`;
}
function dnOpenKw(el) { // 已在庫的重點字詞 → 開啟詳解（已有詳解／核心單字／入庫清單）
  const w = el.dataset.w, b = dnBanked(w); if (!b) return;
  if (b.where === 'extra') { dnOpenExtra(b.qid, w); return; }
  if (b.where === 'vocab') { const a = dnArt(b.qid), i = a ? a.vocab.findIndex(v => dnKey(v.word) === dnKey(w)) : -1; if (a && i >= 0) { cur.w = a.week; cur.d = a.day; dnOpenVocab(i); } return; }
  const m = dnMarks().find(q => dnKey(q.text) === dnKey(w)); if (m) dnOpenMark(m.id);
}
function dnAddKw(el) { // 句子詳解頁：把重點字詞直接入庫（之後到「📌 入庫彙整」請 AI 補詳解）
  const q = el.dataset.q, w = el.dataset.w, head = el.dataset.h || ''; if (!q || !w) return;
  if (dnBanked(w)) { if (!dnAskStudy(w)) { dnToast('這個已經在庫了'); render(); } return; }
  const now = Date.now(), t = dnWordN(w) <= 1 ? 'word' : 'phrase', so = nwSoloM(w, t);
  dnMarks().push({ id: dnId('m'), qid: q, text: w, type: t, ctx: head || w, from: 0, to: 0, src: 'detail', head, note: '', ...so, created: now, updated: now });
  save(); dnToast(so.solo ? nwSoloMsg(w) : `已入庫（${DNT[t]}），到「📌 入庫彙整」補詳解`); render();
}
function dnToggleFill(k) { DN.fill[k] = !DN.fill[k]; render(); }
function dnToggleCkind() { DN.fill.ckind = !DN.fill.ckind; if (DN.fill.ckind) DN.mf = 'gap'; render(); } // 開啟「易混淆分類」補齊：自動切到「未完整詳解」，缺分類的字才看得到
function dnFillRow(ms) {
  if (!ms.some(m => dnMerged(m) && dnChecked(m) && (dnGapsOf(m).length || dnCkindOfMark(m)))) return '';
  return `<div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs mb-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 px-3 py-2"><span class="font-semibold text-amber-800 dark:text-amber-300">補齊內容：</span>${Object.keys(dnFillKeys).map(k => { const n = ms.filter(m => dnMerged(m) && (k === 'ckind' ? dnCkindOfMark(m) : dnGapsOf(m).includes(k))).length; return `<label class="flex items-center gap-1 cursor-pointer ${n ? '' : 'opacity-40'}"><input type="checkbox" ${DN.fill[k] ? 'checked' : ''} onchange="dnToggleFill('${k}')" class="h-3.5 w-3.5">${dnFillKeys[k]}<span class="${n ? 'font-semibold text-amber-700 dark:text-amber-300' : 'text-slate-400'}">（${n}）</span></label>`; }).join('')}<span class="text-slate-500">（括號＝這篇有幾個字缺這項；只補勾選且缺的部分，灰色＝這篇沒有字缺）</span></div>`;
}
function dnToggleChk(id) { const m = dnMarks().find(q => q.id === id); if (!m) return; DN.chk[id] = !dnChecked(m); render(); }
function dnSetMg(v) { DN.mg = v; render(); }
function dnSetMf(v) { DN.mf = v; render(); }
function dnMgAll(open) { (DN.mgKeys || []).forEach(k => { DN.mgOpen[k] = open; }); render(); } // A–Z 全部展開／收合
/* ---- A–Z 模式的勾選與 AI 提示詞：提示詞需要整篇文章，所以依來源文章分組，每篇一份 ---- */
function dnVisFn() { const f = DN.mf; return m => f === 'all' || (f === 'gap' ? dnMerged(m) && dnGapsOf(m).length > 0 : f === 'done' ? dnMerged(m) : !dnMerged(m)); }
function dnWithVisOnly(fn) { // 暫時把目前分類看不到的項目設為未勾選，避免它們被算進提示詞
  const vis = dnVisFn(), bak = {};
  dnMarks().forEach(m => { if (!vis(m)) { bak[m.id] = DN.chk[m.id]; DN.chk[m.id] = false; } });
  try { return fn(vis); } finally { Object.keys(bak).forEach(id => { if (bak[id] === undefined) delete DN.chk[id]; else DN.chk[id] = bak[id]; }); }
}
function dnMgQids(vis) { return Array.from(new Set(dnMarks().filter(vis).map(m => m.qid))).sort((a, b) => { const A = dnArt(a), B = dnArt(b); return A && B ? artCmp2(A, B) : a < b ? -1 : 1; }).filter(q => dnPromptItems(q).length); }
function dnMgSel() { return dnWithVisOnly(vis => { const q = dnMgQids(vis); return { nArt: q.length, nItems: q.reduce((n, id) => n + dnPromptItems(id).length, 0) }; }); }
/* 複製提示詞每批上限（存在這台裝置，不同步）：一次交給 AI 的字太多，回傳容易被截斷或變粗糙 → 超過就分批，再按一次複製下一批 */
const DN_CAPS = [5, 8, 10, 15, 0];
function dnCopyMax() { let v = NaN; try { v = parseInt(localStorage.getItem('dailyCopyMax')); } catch (e) {} return DN_CAPS.includes(v) ? v : 8; }
function dnCapSet(v) { try { localStorage.setItem('dailyCopyMax', String(parseInt(v) || 0)); } catch (e) {} render(); }
function dnCapCtl() { const N = dnCopyMax(); return `<label class="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">每批最多<select onchange="dnCapSet(this.value)" class="${dnInp} !py-0.5 !px-1.5 text-xs !w-auto">${DN_CAPS.map(c => `<option value="${c}" ${c === N ? 'selected' : ''}>${c ? c + ' 個字' : '不限'}</option>`).join('')}</select>超過會分批，再按一次「複製」換下一批</label>`; }
/* 新的字寫詳解時，同一份提示詞一起出考題（quiz.js 的 qzInline）：存在這台裝置，預設開。回覆會變長，所以開著時每批最多 DN_QZ_MAX 個字 */
const DN_QZ_MAX = 5;
const dnQzOn = () => { try { return localStorage.getItem('dailyQzInline') !== '0'; } catch (e) { return true; } };
function dnQzSet(on) { try { localStorage.setItem('dailyQzInline', on ? '1' : '0'); } catch (e) {} DN.cb = {}; render(); }
const dnNewMax = () => { const N = dnCopyMax(); return dnQzOn() ? Math.min(N || DN_QZ_MAX, DN_QZ_MAX) : N; }; // 寫新詳解的提示詞每批上限
const dnQzCtl = () => `<label class="flex items-center gap-2 text-xs text-slate-500 cursor-pointer"><input type="checkbox" ${dnQzOn() ? 'checked' : ''} onchange="dnQzSet(this.checked)" class="h-4 w-4"><span>🎯 新的字連考題一起做（每批最多 ${DN_QZ_MAX} 個字，避免 AI 回覆太長被截斷）</span></label>`;
const dnCapTag = (n, N = dnCopyMax()) => { return N && n > N ? `・分 ${Math.ceil(n / N)} 批` : ''; };
DN.cb = DN.cb || {};
function dnBatchPick(key, sig, total, N = dnCopyMax()) { // 這次要複製第幾批：同一組項目連按會依序換批；項目變了（例如已寫回）就從第 1 批重來
  if (!N || total <= N) return { i: 0, nb: 1, lo: 0, hi: total };
  const nb = Math.ceil(total / N), st = DN.cb[key], i = st && st.sig === sig ? st.i % nb : 0;
  DN.cb[key] = { sig, i: i + 1 };
  return { i, nb, lo: i * N, hi: Math.min(total, i * N + N) };
}
const dnBatchMsg = (b, n) => `已複製第 ${b.i + 1}／${b.nb} 批（${n} 個字），貼給 AI；再按一次複製下一批`;
function dnCopyArt(qid) {
  const its = dnPromptItems(qid); if (!its.length) return;
  const b = dnBatchPick('art:' + qid, its.map(o => o.m.id).join(','), its.length, dnNewMax());
  auCopy(b.nb > 1 ? dnPrompt(qid, undefined, undefined, undefined, [b.lo, b.hi]) : dnPrompt(qid));
  if (b.nb > 1) dnToast(dnBatchMsg(b, b.hi - b.lo));
}
function dnMgCopy(onlySel) { // onlySel＝true：只處理「依文章」模式勾選的文章；省略＝A–Z 模式（全部有勾選項目的文章）
  let b = null;
  const t = dnWithVisOnly(vis => {
    const q = dnMgQids(vis).filter(id => !onlySel || DN.artSel[id]); if (!q.length) return '';
    const its = q.map(id => dnPromptItems(id)), cnt = its.map(a => a.length), total = cnt.reduce((s, n) => s + n, 0);
    b = dnBatchPick(onlySel ? 'mgsel' : 'mg', its.map(a => a.map(o => o.m.id).join(',')).join('|'), total, dnNewMax());
    const parts = []; let off = 0;
    q.forEach((id, k) => { const lo = Math.max(b.lo, off) - off, hi = Math.min(b.hi, off + cnt[k]) - off; off += cnt[k]; if (hi > lo) parts.push({ id, rng: b.nb > 1 ? [lo, hi] : null }); });
    if (parts.length === 1) return dnPrompt(parts[0].id, undefined, undefined, undefined, parts[0].rng);
    return `以下共 ${parts.length} 份獨立的任務（各對應一篇文章）。請依序處理，每一份各自產生一個獨立的 JSON 檔案，檔名以各份「輸出格式」所寫為準，不要合併成同一個檔案。\n\n` + parts.map((p, i) => `==================== 第 ${i + 1}／${parts.length} 份 ====================\n` + dnPrompt(p.id, undefined, undefined, undefined, p.rng)).join('\n\n');
  });
  if (!t) { dnToast(onlySel ? '請先勾選要複製的文章（標題左邊的方框）' : '沒有勾選可寫提示詞的項目'); return; }
  auCopy(t); if (b && b.nb > 1) dnToast(dnBatchMsg(b, b.hi - b.lo));
  else if (onlySel) { const n = dnArtSelInfo(); dnToast(`已複製 ${n.nArt} 篇文章、${n.nItems} 個字的提示詞，貼給 AI`); }
}
/* ---- 「依文章」模式：跨文章多選（例如只選 W1·D1 與 W1·D3），一鍵複製多篇的提示詞；每篇各一份、各自輸出一個 w?d?_extra.json ---- */
DN.artSel = DN.artSel || {}; DN.artOpen = DN.artOpen || {}; // artOpen：「依文章」模式每篇是否展開（預設收合）
function dnToggleOpen(qid) { DN.artOpen[qid] = !DN.artOpen[qid]; render(); }
function dnArtOpenAll(v) { (DN.artIds || []).forEach(q => { DN.artOpen[q] = v; }); render(); }
const dnOpenBtn = (qid, open) => `<button onclick="dnToggleOpen('${qid}')" class="text-xs text-slate-400 hover:text-slate-600 mr-2 w-3 align-middle cursor-pointer" aria-label="展開／收合">${open ? '▼' : '▶'}</button>`;
function dnArtSelInfo() { return dnWithVisOnly(vis => { const q = dnMgQids(vis).filter(id => DN.artSel[id]); return { nArt: q.length, nItems: q.reduce((n, id) => n + dnPromptItems(id).length, 0) }; }); }
function dnToggleArt(qid, v) { DN.artSel[qid] = v; render(); }
function dnArtSelAll(v) { dnWithVisOnly(vis => dnMgQids(vis)).forEach(id => { DN.artSel[id] = v; }); render(); }
function dnChkLetter(c, v) { (DN.mgIds[c] || []).forEach(id => { DN.chk[id] = v; }); render(); }
function dnChkAllVis(v) { Object.keys(DN.mgIds || {}).forEach(c => DN.mgIds[c].forEach(id => { DN.chk[id] = v; })); render(); }
const FENCE = '`'.repeat(3);
const DNF = {
  en: '補上 en（英文解說）與 en_zh（en 的繁體中文翻譯，顯示在中文意思正下方）',
  col: '補上 collocations（常用搭配＋每個搭配的例句；搭配若只是單字，要加 ipa；內容與 zh 的寫法依上面「常用搭配 collocations」規則，含【語域】與【非直覺】標示）；現有的搭配一律保留在原位置、原樣抄回（只補缺的例句），新增的搭配接在陣列最後面；若現有詳解有舊的 col 字串，把裡面的搭配轉成 collocations 後刪掉 col',
  forms: '補齊 forms（只放屈折變化：單複數、第三人稱單數、過去式、過去分詞、現在分詞、比較級等；每一筆都要有 label、pos、zh、ipa，以及一句 example { en, zh }：例句 8–15 字、商務情境、必須真的用到該屈折形、同程度，且不要與 examples、collocations 的例句重複；缺的筆數與缺的例句都要補；既有的 w、label、pos、zh、ipa 原樣保留；衍生字不要放這裡；若這個字沒有屈折變化，輸出 "forms": []）',
  fam: '補齊 family（每一個都要有 ipa、pos、zh，以及至少 1 句 example）',
  deriv: '新增或補齊 derived（衍生字：同詞幹、由這個字加字首／字尾長出來的常見單字；每一筆都要有 w、ipa、pos、zh、link、example（en + zh））；其他欄位一律原樣保留',
  dex: '補齊 derived（同字族）每一筆的 example（en + zh，例句 8–15 字、商務情境、同程度，必須真的用到該衍生字本身）；每一筆原有的 w、ipa、pos、zh、link 一律逐字原樣保留，已有 example 的筆數也原樣保留；其他欄位一律原樣保留',
  pos: '新增或補齊 pos_uses（多詞性：同一拼法的各種詞性用法，每一筆都要有 pos、ipa、zh、en（簡單英文解釋該詞性的意思）、en_zh（該 en 的繁體中文翻譯）、example；既有項目缺 en 的就在原位置補上；只有單一詞性就輸出空陣列 []）；其他欄位一律原樣保留',
  sense: '新增或補齊 senses（多義：同一詞性內的不同意思，每一筆都要有 pos、ipa（該詞性的美式音標）、zh、en、en_zh（en 的繁體中文翻譯）、example；只有單一意思就輸出空陣列 []）；其他欄位一律原樣保留',
  conf: '補齊 confusable（易混淆）：每一筆都保留原有的 word（片語用 phrase）、diff 與 kind（沒有 kind 的請一併補上，值見下方 kind 說明），word 是單字（沒有空格）的要有 ipa（美式音標，片語不用），每一筆都要有 zh（該字／片語本身的簡短繁體中文意思，例如 in advance of →「在…之前」；沒有 zh 的請補上），並各加一句 example { en, zh }：例句必須真的用到該易混淆字、8–15 字、商務情境、同程度，且要讓人看得出它和本字的差異；缺的筆數也要補；其他欄位一律原樣保留',
  schunk: '補齊 chunks（意群斷句）：照原句順序切成 3–8 個意群，每筆 en（原文片段）＋ zh；所有 en 依序接起來必須剛好等於整句；其他欄位一律原樣保留',
  spara: '補齊 paraphrase（同義改寫）：1–2 句、意思與原句相同、換一種說法，每筆 en＋zh，程度同上，且不要與 examples 重複；其他欄位一律原樣保留',
  spat: '補齊 pattern（句型模板）：把這句抽成可重複使用的模板，可替換的部分用 V、N、時間、人物 等標示；其他欄位一律原樣保留',
  skw: '補齊 key_words（重點字詞）：每一筆都要有 w、zh；w 是單字時還要有 ipa（美式）與 pos；w 是片語時不用 ipa、pos；既有的項目保留並補齊缺的；真的沒有值得註記的字就輸出空陣列 []；其他欄位一律原樣保留',
  sim: '補齊 similar（近義片語）：每一筆都保留原有的 phrase（單字用 word）與 diff，phrase 或 word 是單字的要有 ipa（美式音標，片語不用），每一筆都要有 zh（該片語本身的簡短繁體中文意思，例如 ahead of time →「事先」；沒有 zh 的請補上），並各加一句 example { en, zh }：例句必須真的用到該近義片語、8–15 字、商務情境、同程度，且要讓人看得出它和本片語的差異；缺的筆數也要補；其他欄位一律原樣保留',
  ckind: '補上 confusable 每一筆的 kind（易混淆分類，陣列、可複選，值只能是 spell／sound／meaning／root／zhsame／antonym／related；定義見下方「內容規則」的 kind 說明）；只加 kind，每一筆原有的 word（phrase）、diff、usage、example 一律逐字原樣保留，不要改寫；已有合法 kind 的筆數也原樣保留',
  ipa: '補上單字音標 ipa（美式、斜線包住，如 "/ˈɪnvɔɪs/"；單音節字不標重音；詳見「音標總則」）：senses 每一筆都加 ipa（該詞性的讀音，詞性不同讀音不同時分開寫）；confusable 與 similar 每一筆，若 word／phrase 是「單字」（沒有空格）就加 ipa，片語不用；collocations 的 phrase 若只是單字也加 ipa；只加 ipa，其他內容一律逐字原樣保留；已有 ipa 的原樣保留',
  nwnote: '依「新單字備註」補充：先判斷備註有沒有打錯字、真正想問什麼；若現有詳解已涵蓋就不要硬加新的；需要時才在最合適的欄位新增或微調內容（例如 note、grammar_note、examples、collocations、confusable、similar、pos_uses、senses…），其餘欄位原樣保留；若備註是「另一篇又出現」，要加／更新 usages（見「另一篇的用法」規則）；並依「新單字備註」規則加上 nw_done'
};
function dnPromptItems(qid, only, fillAll) { // fillAll＝true：連已寫回但缺內容的也一併補（核心單字直接複製用） // only＝Set(單字小寫)：只取這些字的新項目（TSL 缺詳解用）；省略則依勾選 // 要寫進提示詞的項目：新項目＝全寫；已寫回但缺內容的＝只補缺的
  const out = [];
  dnMarksOf(qid).filter(m => only ? only.has(dnKey(m.text)) : dnChecked(m)).forEach(m => {
    if (!only && !dnIsPrimary(m)) return; // 同字在更早的篇已入庫：共用同一份，不重複寫提示詞
    if (!dnMerged(m)) { out.push({ m, fill: null }); return; }
    if (only && !fillAll) return;
    const g = dnGapsOf(m).filter(k => fillAll || DN.fill[k]); if (g.length) out.push({ m, fill: g });
  });
  return out;
}
/* ---------- 單字等級（CEFR）：詞條與延伸字（derived／family／confusable／similar／collocations）各自標，不再沿用文章的程度 ---------- */
const DN_CEFR = { A1: 500, A2: 525, 'A2+': 550, B1: 600, 'B1+': 650, B2: 700, 'B2+': 800, C1: 850, C2: 900 }; // 數字只用來決定標籤顏色（綠／琥珀／玫瑰紅），與 lvColor 同一套
const dnCfOk = c => Object.prototype.hasOwnProperty.call(DN_CEFR, String(c || '').trim());
function dnCefr(o) { // 這個字（或延伸字）自己的 CEFR 小標籤；沒標就不顯示
  const c = o && typeof o === 'object' ? String(o.cefr || '').trim() : '';
  return dnCfOk(c) ? ` <span class="inline-block text-[0.6875rem] font-semibold rounded px-1.5 py-0.5 align-middle ${lvColor(DN_CEFR[c])}" title="這個字本身的預估難度（CEFR），不是文章的程度">${esc(c)}</span>` : '';
}
function dnLvSlot(o) { // 卡片標題列右側的單字等級（取代原本的練習分數）；沒有等級就回傳空字串
  const s = dnCefr(o).trim();
  return s ? `<span class="dn-lv">${s}</span>` : '';
}
const DN_LV_BLOCKS = [['derived', ['w'], '衍生字 derived'], ['family', ['w'], '相關字 family'], ['confusable', ['word', 'phrase'], '易混淆 confusable'], ['similar', ['phrase', 'word'], '近義片語 similar'], ['collocations', ['phrase', 'p'], '常用搭配 collocations']];
const DN_LV_SIZE = 12; // 補評等級的提示詞，每批幾個詞條
/* 這篇還缺 cefr 的詞條與延伸字：[{ e, main（詞條本身缺）, items:[{ blk, kf（鍵的欄位名）, k, zh }] }]；sentence 不算 */
function dnLevelTodo(x) {
  const out = [];
  dnExtraOf(x).forEach(e => {
    if (!e || typeof e !== 'object' || e.type === 'sentence' || !e.text) return;
    const items = [];
    DN_LV_BLOCKS.forEach(([blk, ks]) => dnArr(e[blk]).forEach(o => {
      if (!o || typeof o !== 'object' || dnCfOk(o.cefr)) return;
      const kf = ks.find(f => o[f]); if (kf) items.push({ blk, kf, k: String(o[kf]).trim(), zh: o.zh || '' });
    }));
    const main = !dnCfOk(e.cefr);
    if (main || items.length) out.push({ e, main, items });
  });
  return out;
}
const dnLevelBatches = x => Math.max(1, Math.ceil(dnLevelTodo(x).length / DN_LV_SIZE));
function dnLevelPrompt(x, bi) { // 第 bi 批（0 起算）；回傳提示詞文字，沒有要補的回傳 ''
  const all = dnLevelTodo(x); if (!all.length) return '';
  const nb = Math.max(1, Math.ceil(all.length / DN_LV_SIZE)), its = all.slice(bi * DN_LV_SIZE, (bi + 1) * DN_LV_SIZE); if (!its.length) return '';
  const items = its.map((r, i) => {
    let t = `${i + 1}. text="${r.e.text}"｜type=${r.e.type}｜${[r.e.pos, r.e.zh].filter(Boolean).join(' ')}｜詞條本身：${r.main ? '要標 cefr' : '已有 ' + r.e.cefr + '，頂層不要再寫 cefr'}`;
    DN_LV_BLOCKS.forEach(([blk, , lb]) => { const g = r.items.filter(o => o.blk === blk); if (g.length) t += `\n   ${lb}：` + g.map(o => `${o.kf}:${o.k}` + (o.zh ? `（${o.zh}）` : '')).join('；'); });
    return t;
  }).join('\n');
  return [
    '你是 TOEIC 英語教材編輯。下面是 daily.json 裡「已經寫好」的單字／片語詳解。這次只要替每個詞條與它的延伸字標上 CEFR 等級，不要改動、補寫或重排任何其他內容。',
    '',
    isLib(x) ? '【性質】TSL 字庫（通用詳解）' : `【這篇文章】W${x.week} D${x.day}｜${x.tag || ''}（文章的程度只是背景，不要拿它當等級的標準）`,
    nb > 1 ? `【批次】第 ${bi + 1}／${nb} 批（同一篇分批處理；這一批只處理下面列的項目）` : '',
    '',
    '【規則】',
    '- 等級值只能是：A1、A2、A2+、B1、B1+、B2、B2+、C1、C2。',
    '- 依「這個字或片語本身」在一般英語與多益情境的實際難度判斷（詞頻、抽象程度、語域）；不是文章的程度，也不要全部填成同一個等級。同一個詞條底下的延伸字各自判斷（例：submit B1、submission B1+、resubmit B2、summit C1）。',
    '- 本篇文章裡出現的單字（詞條本身）也一樣照實際難度標：不管文章是什麼等級，字剛好是 B1 就標 B1，是 B2 就標 B2，不要往文章的等級靠。',
    '- 多義字以清單括號裡的中文意思為準；片語以整個片語的難度為準。',
    '- 清單裡的每一個都要標，不可漏、不可多、不可改字。',
    '- 詞條本身寫在該筆的頂層 "cefr"；延伸字寫進 "level_set"，每筆格式：{ "block": "區塊名", "鍵": "值", "cefr": "…" }。區塊名與鍵都照抄清單：derived／family 的鍵是 w；confusable 的鍵是 word 或 phrase；similar 的鍵是 phrase 或 word；collocations 的鍵是 phrase（清單裡「鍵:值」就是要寫的內容）。',
    '- 詞條本身已有 cefr 的，頂層不要寫 cefr；沒有延伸字要標的，level_set 寫 []（空陣列）。',
    '- 每一筆除了 text、cefr、level_set 以外不要出現任何其他欄位（zh、ipa、examples…），出現了合併時會被擋下。',
    '',
    '【要標的項目】（每項的 text 必須與下面完全相同）',
    items,
    '',
    '【輸出格式】',
    `請直接產生一個「可下載的 JSON 檔案」，檔名 w${x.week}d${x.day}_extra.json（UTF-8、純 JSON，不要包 markdown 程式碼框）。聊天裡只需一句話說明檔案已產生，不要貼出全文。若你無法產生檔案，才改成只輸出一個 json 程式碼區塊（${FENCE}json … ${FENCE}），區塊外不加任何文字。extra_vocab 依上面項目順序、每項一筆。檔案內容格式：`,
    FENCE + 'json',
    `{ "week": ${x.week}, "day": ${x.day}, "extra_vocab": [ { "text": "submit", "cefr": "B1", "level_set": [ { "block": "derived", "w": "resubmit", "cefr": "B2" }, { "block": "collocations", "phrase": "submit a report", "cefr": "B1" }, { "block": "confusable", "word": "summit", "cefr": "C1" } ] } ] }`,
    FENCE,
    '（範例只示範格式；內容請依上面的項目寫，不要照抄範例的字或等級。）'
  ].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
}
/* ---------- 專有名詞（地名、人名、公司／品牌／機構名）----------
   旗標：詳解（extra_vocab 的一筆）寫 "proper": true ＋ "pk"（place／person／company／other）；type 照常是 word／phrase
         （json_merge_合併JSON.py 只認 word／phrase／sentence 三種 type，所以不另開 type）。
   來源：🆕 新單字勾「專有名詞」（nw.proper）→ 入庫項目 m.proper → dnPrompt 在該項目標「專有名詞」並附上下面的模板；
         已有詳解的字，在詳解頁「🔧 維護」勾「這是專有名詞」重整（dnReviseBox → dnRevisePrompt 的 m.proper）。
   模板只要 ipa／pos／zh／en／en_zh／note／ctx_zh／cefr／2–4 句例句，加上有意義的搭配與 grammar_note；
         沒有 forms、derived、family、pos_uses、senses、confusable、similar。
   連動：dnGapsOf（未完整詳解）只檢查 en；json_merge_合併JSON.py 不再為這些欄位缺漏跳警告；quiz.js 只出適合專有名詞的題型。 */
const dnIsProper = (x, m) => { // m.proper 有明確值（1／0）就以它為準（重整視窗的勾選）；否則看現有詳解有沒有標 proper
  if (!m || m.type === 'sentence') return false;
  if (m.proper != null) return !!m.proper;
  const e = x && typeof dnFindExtraAny === 'function' ? dnFindExtraAny(x, m.text) : null; return !!(e && e.proper);
};
const dnProperRules = () => [
  '【專有名詞規則（只適用標示「專有名詞」的項目；與上面「內容規則（單字、片語）」衝突時，一律以這裡為準）】',
  '- 這類項目是人名、地名、公司／品牌／機構名。每一筆照常寫 type（一個字是 word、有空格是 phrase），text 保留正確的大小寫並與項目完全相同；另外多寫 "proper": true 與 "pk"（只能是 place＝地名、person＝人名、company＝公司／品牌／機構／產品名、other＝節日、事件、其他）。不要自己發明新的 type。',
  '- 必寫：text、type、proper、pk、cefr（人名可省略）、zh、en、en_zh、note、examples；text 是單字時還要有 ipa 與 pos（pos 固定寫 "n."）；有文章時照上面規則寫 ctx_zh。',
  '- zh：台灣常用的中文名稱（東京、新加坡）；公司或品牌寫「中文名（公司）」，沒有通用中文名就寫音譯或原名；人名寫音譯並加「（人名）」。en：用簡單英文一句話說明它是什麼（例：the capital city of Japan），en 裡盡量不要出現 text 本身（公司名等實在避不開時可以）；en_zh 是它的繁體中文翻譯。cefr：地名、公司名依一般英語的熟悉度判斷（國際知名的城市、大公司約 A2–B1，較少見的 B2 以上）；人名可以省略 cefr。',
  '- ipa：美式、斜線包住，用英語裡最常見的唸法（例：Tokyo /ˈtoʊkioʊ/）；有空格的名稱（phrase）不用寫 ipa。',
  '- note（1–3 句）：說明這個名稱在多益情境裡通常怎麼出現（出差、航班、分公司、展覽、客戶、供應商…），以及發音或拼法的提醒；有所在句就照上面 note 的規則引用，不要寫成百科。',
  '- examples：2–4 句，8–15 字、商務情境、必須真的用到這個名稱；每句加 tag。',
  '- collocations（選填）：只放真的自然、多益常見的 2–5 個（地名例：flights to Tokyo、the Tokyo office、based in Tokyo；公司名例：the Acme account、a contract with Acme）；每一筆要有 phrase、zh、example（en＋zh）、cefr，zh 不用寫【語域】；沒有合適的就整個省略，不要湊數；人名不要寫搭配。',
  '- grammar_note（重點說明，選填）：只有真的有學習點才寫，例如地名前通常不加 the（in Tokyo，不是 in the Tokyo）、搭配的介係詞（in／to／from＋地名）、公司名接單數還是複數動詞、人名的稱謂（Mr.／Ms.／Dr.）；沒有就省略。',
  '- 人名只需要：zh、note（稱謂與唸法）、2 句例句。',
  '- 如果這個名稱和一般單字同拼法（只差大小寫，例如 Apple／apple、Reading／reading、Turkey／turkey、Mark／mark），全題庫同一個字只能有一筆詳解，會互相覆蓋：請不要寫，直接在聊天裡告訴我，由我決定怎麼處理。',
  '- 一律不要寫：forms、derived、family、pos_uses、senses、confusable、similar、lemma（這類項目本來就沒有這些，寫了測驗會出奇怪的題目）。重整「已有詳解」的專有名詞時，現有詳解若有這些欄位，請直接刪除——這是例外，優先於後面「重整任務」的「原樣抄回」與「順序鎖定」；其他欄位仍照重整規則。',
  ''
];
const dnProperExample = () => [
  '▸ 專有名詞（標示「專有名詞」的項目用這個格式）',
  FENCE + 'json',
  '{ "text": "Tokyo", "type": "word", "proper": true, "pk": "place", "cefr": "A2", "ipa": "/ˈtoʊkioʊ/", "pos": "n.", "zh": "東京", "en": "the capital city of Japan", "en_zh": "日本的首都", "note": "出差、航班與分公司的情境很常出現；結尾的 o 要唸清楚。", "grammar_note": "地名前通常不加 the：in Tokyo、to Tokyo、from Tokyo。", "examples": [ { "tag": "出差", "en": "Our team will fly to Tokyo on Monday.", "zh": "我們的團隊星期一會飛往東京。" }, { "tag": "分公司", "en": "She transferred to the Tokyo office last year.", "zh": "她去年調到東京辦公室。" } ], "collocations": [ { "phrase": "the Tokyo office", "zh": "東京辦公室", "cefr": "A2", "example": { "en": "The Tokyo office opens an hour earlier.", "zh": "東京辦公室早一小時開門。" } } ] }',
  FENCE
];
function dnPrompt(qid, only, fillAll, extraIts, rng) { // extraIts：額外的項目（新單字補充區用的 [{ m, fill }]）
  const x = dnArt(qid); if (!x) return '';
  const its0 = dnPromptItems(qid, only, fillAll).concat(extraIts || []), its = rng ? its0.slice(rng[0], rng[1]) : its0, lv = x.level || {}, sc = lv.score || 600, isAdd = o => !!(o.fill && o.fill.includes('nwnote') && typeof nwCfOnly === 'function' && nwCfOnly(o.m)), hasAdd = its.some(isAdd), hasFill = its.some(o => o.fill && !isAdd(o)), hasNw = typeof nwNotesFor === 'function' && its.some(o => nwNotesFor(o.m).length), hasProper = its.some(o => !isAdd(o) && dnIsProper(x, o.m));
  const items = its.map(({ m, fill }, i) => {
    let t = `${i + 1}. ` + (isAdd({ m, fill }) ? '【只追加】' : fill ? '【補齊】' : '') + `type=${m.type}｜text="${m.text}"` + (m.form ? `（文章裡的形式：${m.form}；text 仍寫原形 ${m.text}）` : '') + (dnIsProper(x, m) ? '｜專有名詞' : '') + (m.type === 'sentence' || !m.ctx ? '' : `｜所在句："${m.ctx}"`) + (typeof nwNoteTxt === 'function' ? nwNoteTxt(m) : (m.note ? `｜我的備註：${m.note}` : ''));
    if (isAdd({ m, fill })) { // 「＋新增易混淆字」：不附整筆現有詳解，只附現有項目的字（避免重複），AI 只回新增的
      const e0 = dnFindExtraAny(x, m.text) || {}, ws = a => dnArr(a).map(o => typeof o === 'string' ? o : (o && (o.word || o.phrase))).filter(Boolean).join('、') || '（無）';
      t += `\n   本字：${[e0.ipa, e0.pos, e0.zh].filter(Boolean).join(' ')}\n   現有易混淆（不要重複，也不要改動）：${ws(e0.confusable)}\n   現有近義片語（不要重複）：${ws(e0.similar)}\n   現有相關字（不要重複）：${dnArr(e0.family).map(o => o && o.w).filter(Boolean).join('、') || '（無）'}`;
    } else if (fill) t += `\n   要補：${fill.map(k => DNF[k]).join('；')}\n   現有詳解（既有內容保留，只補缺的）：${JSON.stringify(dnFindExtraAny(x, m.text))}`;
    return t;
  }).join('\n');
  const qz = dnQzOn() && typeof qzInline === 'function' ? qzInline(its.filter(o => !o.fill && o.m.type !== 'sentence' && !dnFindExtraAny(x, o.m.text)).map(o => o.m.text)) : null; // 全新的字：同一份 JSON 順便出考題（quiz.js）；已有詳解（補齊、重整）的不加
  const tg = typeof vtInline === 'function' ? vtInline(its.filter(o => !isAdd(o) && o.m.type !== 'sentence').map(o => o.m.text)) : null; // 還沒分類的字：請 AI 在同一份 JSON 順便分類（vocabtags.js）；都分類過就不加
  const R_LV = `- 說明與所有例句都要控制在多益約 ${sc} 分的程度：用字與句型不要超過這個程度；例句 8–15 字、商務情境、不要用罕見字。被列出來的延伸字（衍生字、相關字、易混淆、近義片語、搭配）本身的難度不受這個限制，不必為了配合文章而挑同等級的字，改由每一筆的 cefr 標示它實際的難度（見「單字等級」規則）。`;
  const R_CEFR = '- 【單字等級 cefr】單字與片語詞條本身，以及 derived、family、confusable、similar、collocations 的「每一筆」都要有 "cefr" 欄位（forms 不用，屈折形跟著主字）。值只能是 A1、A2、A2+、B1、B1+、B2、B2+、C1、C2 其中之一，依「這個字或片語本身」在一般英語與多益情境的實際難度判斷（詞頻、抽象程度、語域）；不是文章的程度，也不要全部填成同一個等級（例：submit B1、submission B1+、resubmit B2、summit C1）。本篇文章裡出現的單字也一樣：不管文章是 B1、B2 還是別的等級，都照這個字的實際難度標；文章是 B1、字剛好是 B1 就標 B1，字其實是 B2 就標 B2，不要因為文章的等級而往它靠。多義字以這份詳解裡寫的那個意思為準。';
  const R_IPA = '- 【音標總則】詳解裡出現的每一個「單字」（沒有空格）都要附 ipa：主字、forms、family、derived、pos_uses、senses、confusable、similar、collocations、key_words 皆然；片語（有空格）不用。不可省略，也不可用空字串或「…」代替。格式：美式、斜線包住、不加音節點；母音用 ɑː ɔː iː uː oʊ eɪ aɪ ɔɪ aʊ，字尾 r 寫 ər，g 用 ɡ（U+0261）；單音節字不標重音，多音節字標 ˈ（主重音）與 ˌ（次重音）；同一個拼法不同詞性念法不同時（如 record、present）要分開寫。';
  const R_CONF = '- 易混淆 confusable（單字、片語）：容易和本字／本片語搞混的字（拼法、發音、意思相近，或意思相反），通常 1–3 個（難度不必和文章相同，但要標 cefr）。每一筆都要有 word（片語用 phrase；word 是單字時還要有 ipa）、diff（一句話說明和本字的差異）、zh（該字／片語本身的簡短繁體中文意思，語音練習按「中文」時會顯示，例如 in advance of →「在…之前」）、kind（分類，陣列），以及 example（en + zh）：例句 8–15 字、商務情境、必須真的用到「該易混淆字」，並讓讀者從句意看出它和本字的差異；不要只寫 diff 沒有例句。產生前請依這 6 類逐一想一遍：spell 形似（拼法接近）、sound 音似（發音接近）、meaning 義近（意思接近，但語氣、用法或搭配不同）、root 同字根（字根相同、字首或字尾不同、意思不同）、zhsame 中文同義（英文意思差很多，只是中文翻譯相同）、antonym 反義（意思相反，常成對出現、也容易用反，如 deposit／withdraw、increase／decrease）。每一類都要實際比對，不要只憑印象：sound 音似請拿雙方的音標（IPA）比，開頭或結尾音節相同、重音位置相同、音節數相近都算音似；spell 形似看字形；meaning 義近看語氣、用法或搭配；root 同字根看字根；zhsame 中文同義看中文翻譯；antonym 反義看是不是正好相反的意思（這個字有常見的反義字就要列）。只要有明顯相似、而且是多益程度的常見字就列入，不必等到考試真的考過；只有完全看不出相似、或太冷僻的字才跳過，不要為了湊數硬加。6 類都沒有，就省略整個 confusable 欄位。若兩者的差異不只是意思（例如詞性不同、及物與不及物、可數與不可數、後面接的句型不同），才在該筆加選填的 usage（一到兩句繁體中文，具體說明用法或文法差異，如「affect 是動詞、effect 是名詞」）；只是意思不同就不要寫 usage。kind 的值用下面六種，可複選（通常 1–2 個）；另有第七種 related＝相關字（同一主題、語意相關，不必容易搞混），只有備註指定「相關字」時才用，現有資料已標 related 的原樣保留：spell＝形似（拼法接近，如 principal／principle）；sound＝音似（發音接近，如 accept／except）；meaning＝義近（英文意思也很接近，但語氣、用法或搭配不同，如 economic／economical）；root＝同字根（字根相同、字首或字尾不同、意思不同，如 considerable／considerate）；zhsame＝中文同義（英文意思差很多，只是中文翻譯相同，如 borrow／lend 都翻成「借」）；antonym＝反義（意思相反，常成對出現、也容易用反，如 deposit／withdraw、increase／decrease）。純粹可以互相替換的同義說法請放 similar，不要放 confusable。';
  const R_SIM = '- 近義片語 similar（單字、片語）：意思相近、可以互相替換（或常被拿來比較）的字或片語，通常 1–3 個（難度不必和文章相同，但要標 cefr）。每一筆都要有 phrase（單字用 word；是單字時還要有 ipa）、diff（一句話說明和本項目在語氣、用法或後面接的詞上的差異）、zh（該片語本身的簡短繁體中文意思，語音練習按「中文」時會顯示），以及 example（en + zh）：例句 8–15 字、商務情境、必須真的用到「該近義片語」。不要與 confusable 重複（confusable 是拼法、發音容易搞混的字；similar 是意思相近的說法）。真的沒有就省略這個欄位。';
  const addRules = [
    '【只追加模式（標示【只追加】的項目）】',
    '- 這些字已經有詳解，這次只要「新增易混淆項目」，所以不要輸出整筆詳解。現有項目由程式保留、新項目由程式接在陣列最後面，你不必也不可以抄回、改寫或重新排序現有項目。',
    '- 這一筆只輸出：{ "text": "（與項目完全相同）", "confusable_add": [ { "word": "…", "ipa": "/…/", "cefr": "B2", "diff": "…", "zh": "…", "kind": ["…"], "example": { "en": "…", "zh": "…" } } ], "nw_done": [ { "id": "（備註的 id）", "result": "added" } ] }。kind 的值只能是 spell／sound／meaning／root／zhsame／antonym／related（related＝只是同一主題的相關字，備註指定「相關字」時才用），可複選（依實際關係填，不要照抄範例）；word 若是片語改用 phrase（片語不用 ipa）；usage 只在差異是詞性或文法用法時才加；每筆的內容規則同「易混淆 confusable」。',
    '- 若要加的其實是「意思相近、可互換」的說法，放進 "similar_add"（每筆含 phrase（單字用 word）、ipa（單字才要）、cefr、diff、zh、example），不要放進 confusable_add。',
    '- 不要重複「現有易混淆」「現有近義片語」或「現有相關字」已經有的字（備註明確要替現有的字補分類時除外）；每個字先確認它真的容易和本字搞混，沒有合適的就不要硬加：這時 confusable_add 輸出 []，nw_done 的 result 填 covered。',
    '- nw_done 的 result：added＝已追加新項目；covered＝現有項目已涵蓋、或找不到合適的字，沒有新增；unclear＝備註看不懂或無關，沒有處理。備註的 id 要照抄，每一條備註各一筆。',
    '- 這種項目的 nw_done 只寫這次處理的備註；既有的 nw_done 由程式保留，不用抄回（這條優先於「新單字備註」規則的最後一條）。',
    '- 這一筆除了 text、confusable_add、similar_add、nw_done，不要出現任何其他欄位（zh、ipa、examples、collocations…），出現了合併時會被擋下。'
  ];
  if (hasAdd && its.every(isAdd)) { // 全部都是「＋新增易混淆字」：精簡提示詞，不附文章全文、其他欄位的規則與整筆詳解範本，避免 AI 寫成整筆
    return [
      '你是 TOEIC 英語教材編輯。下面的單字／片語「已經有詳解」，我想替它們「新增易混淆字」。這次不要重寫詳解，只輸出要新增的項目；程式會把它們接在現有項目的最後面。',
      '',
      `【程度】多益約 ${sc} 分${lv.cefr ? `（CEFR ${lv.cefr}）` : ''}`,
      '',
      '【規則】',
      R_LV,
      R_CEFR,
      '- 中文一律繁體；音標用美式 IPA（含斜線，如 /kənˈfɜːrm/）。',
      R_IPA,
      R_CONF.replace('6 類都沒有，就省略整個 confusable 欄位。', '6 類都沒有，就不要新增（confusable_add 輸出 []，nw_done 填 covered）。').replace('請放 similar，不要放 confusable。', '請放 similar_add，不要放 confusable_add。'),
      R_SIM,
      UK_ZH_RULE,
      '',
      '【新單字備註】',
      '- 標有「新單字備註[id=…]」的項目，備註是使用者自己記下的想法，可能是語音輸入，會有錯字、同音字或中英夾雜；請先判斷真正想加的是哪個字；看不懂、或明顯與該單字無關，就不要硬猜。備註原文不要貼進詳解。',
      '',
      '【要寫的項目】（每項的 text 必須與下面完全相同，不可改寫或加減字）',
      items,
      '',
      ...addRules,
      '',
      '【輸出格式】',
      `請直接產生一個「可下載的 JSON 檔案」，檔名 w${x.week}d${x.day}_extra.json（UTF-8、純 JSON，不要包 markdown 程式碼框）。聊天裡只需一句話說明檔案已產生，不要貼出全文。若你無法產生檔案，才改成只輸出一個 json 程式碼區塊（${FENCE}json … ${FENCE}），區塊外不加任何文字。內容是單一物件，extra_vocab 依上面項目順序、每項一筆；不要輸出文章的其他欄位。檔案內容格式：`,
      FENCE + 'json',
      `{ "week": ${x.week}, "day": ${x.day}, "extra_vocab": [ { "text": "（與項目完全相同）", "confusable_add": [ { "word": "…", "ipa": "/…/", "cefr": "B2", "diff": "…", "zh": "…", "kind": ["…"], "example": { "en": "…", "zh": "…" } } ], "nw_done": [ { "id": "（備註的 id）", "result": "added" } ] } ] }`,
      FENCE
    ].join('\n');
  }
  return [
    '你是 TOEIC 英語教材編輯。請替下面「我不懂的單字／片語／句子」各寫一筆詳解。結果會寫回 daily.json 的 extra_vocab，網頁會用來顯示詳解頁。',
    '',
    isLib(x) ? `【性質】TSL 字庫（這些字還沒有文章，請寫「通用詳解」）｜多益約 ${sc} 分` : `【這篇文章】W${x.week} D${x.day}｜${x.tag || ''}｜多益約 ${sc} 分${lv.cefr ? `（CEFR ${lv.cefr}` + (lv.range ? `，範圍 ${lv.range}` : '') + '）' : ''}`,
    '',
    '【程度規則（很重要）】',
    R_LV,
    R_CEFR,
    '- 中文一律繁體；音標用美式 IPA（含斜線，如 /kənˈfɜːrm/）。',
    R_IPA,
    isLib(x) ? '- note 寫這個字在多益商務情境最常見的用法與語感，1–3 句，不要寫成字典式長篇；沒有文章，不要提「這篇文章」。' : '- note 要說明「在這篇文章裡」的用法與語感，1–3 句，不要寫成字典式長篇。一定要把「所在句」的英文原文（整句，或含本字的一段）用引號帶出來，再用中文說明：這個字在這句裡連接／修飾／表示什麼、為什麼這樣用、語感如何；不要只寫中文概述而不放英文原句。',
    ...(isLib(x) ? [] : ['- 所在句翻譯 ctx_zh（單字、片語，每筆都要寫）：把「所在句」整句翻成通順的繁體中文，只放翻譯本身，不要加說明；這個欄位會顯示在詳解頁「在文章裡」那一句的下面。note 裡不必再重複翻譯。']),
    '- 沒有內容的欄位直接省略，不要寫空字串或 null；選填欄位（confusable 的 usage）沒有必要就不要寫；grammar_note（重點說明）依下面的規則判斷。',
    '',
    '【內容規則（單字、片語）】',
    '- 中文意思 zh（單字）：頂部是這個字的總覽。先寫本篇用到的意思，再用「；」接同詞性其他多益常見的意思，最多 3 個（例：版本、版次（書報、產品）；（活動的）屆；（報紙的）版次）；只有一個常見意思就只寫一個；不同詞性不放這裡，放 pos_uses。zh 提到的每個意思，都要在 senses 有對應的一筆，順序一致（本篇用到的 in_passage 排第一）。',
    '- 英文解說 en：用同程度的簡單英文一句話解釋，涵蓋 zh 裡的所有意思，本篇的意思在前，用 or／also 連接；不要用比該字更難的字；en 只放英文，不要加括號或中文。',
    '- 英文解說翻譯 en_zh（單字、片語，每筆都要寫）：把 en 整句翻成通順的繁體中文，只放翻譯本身，不要加說明；這個欄位會顯示在詳解頁「中文意思 zh」的正下方。',
    '- 例句 examples 數量不限：依這個字或片語實際常見的用法與情境判斷。只有一種常見用法就 2–3 句；有多個詞義、詞性或情境（會議、電子郵件、採購、出差…）就每個情境各 1–2 句，通常 3–6 句、最多 8 句。每句加 tag 標示情境（如「會議」「電子郵件」）；不要為了湊數寫重複的句型。',
    '- 常用搭配 collocations（單字）：列出母語人士在日常、職場、商業溝通中真正會用的搭配，依序涵蓋 ① 常見搭配（Adj+N、V+Adv、N+V、介系詞+字等）② 非直覺搭配（字面推不出真正意思，如 fast asleep、pull a fast one）③ 慣用語與固定片語；通常 5–12 個，優先選自然、常用的，不要為了湊數列罕見或不自然的搭配。每一筆都要有 phrase、zh、example（en + zh：8–15 字、必須真的用到該搭配、不要與 examples 重複；網頁會把這些例句放進「例句」區並標上「常用搭配」）；搭配本身若只是單字（沒有空格）要加 ipa。zh 的寫法：先寫中文意思，後面加【語域】，語域從【正式】【口語】【非正式】【商業】擇一或並列；字面推不出來的再加【非直覺】並用一句話說明字面與實際意思的差別，例如「熟睡【口語・非直覺：fast 在此是「牢固」，不是「快」】」。慣用語的 zh 要寫真正含義，不是字面翻譯。不要新增 collocations 以外的欄位（不要加 register、group 等），語域與非直覺說明一律寫在 zh 裡。',
    '- 屈折變化 forms（單字，Inflections）：只列同一個字「拼法變化」的屈折形（例：work → works、worked、working）——名詞的單數／複數、動詞的第三人稱單數／過去式／過去分詞／現在分詞、形容詞的比較級與副詞形式等；不規則變化一定要列。每一筆都要有 label（如「複數」「過去式」）、pos、zh、ipa，以及 example（en + zh）：例句 8–15 字、商務情境、同程度，必須真的用到「這個屈折形本身」（複數就要真的寫 invoices、過去式就要真的寫 invoiced），讓人從句子看出這個形態怎麼用，且不要與 examples、collocations 的例句重複；同一個拼法有多個 label（如 submitted 的過去式與形容詞）時，每一筆各寫一句不同用法的例句。加字尾或字首長出來的新字（worker、workable）不是屈折變化，一律放 derived，不要放 forms。若這個字沒有屈折變化（如介系詞、連接詞、多數副詞），輸出 "forms": []（空陣列，網頁會視為已確認、不再列入未完整）。',
    R_CONF,
    R_SIM,
    UK_ZH_RULE,
    '- 重點說明 grammar_note（單字、片語）：網頁標題是「重點說明」，寫「學這個字最需要記住、最容易錯或最常考的事」，不限文法。請用心寫：像老師只有一分鐘提醒學生時會挑的重點，要具體、可直接套用，不要寫空話。下列類別只是檢查用的參考，不是固定格式：依這個字的特性挑重點，依重要度排序；點數不固定（通常 1–4 點，確實重要可以更多），清單以外的重點也可以寫，類別名稱自己取。參考類別：【發音】不發音字母、重音位置、不同詞性念法不同、容易念錯處；【拼字】容易拼錯處與記法；【用法】常見意思怎麼從情境分辨、直覺中文會用錯的地方；【搭配】最常考的固定組合與介系詞；【文法】可數與不可數、後面接名詞／to V／V-ing／that 子句、被動或使役、時態限制；【語域】正式與口語的差別；【考點】多益常怎麼考、常見陷阱選項；【記法】字首字根或好記的聯想（要正確，不確定就不寫）。多數單字至少有 1 點值得寫；真的沒有才整個省略這個欄位，不要為了湊數硬寫。【不要和 note 重複（很重要）】網頁把 note 和 grammar_note 合併顯示成同一塊「重點說明」（note 在最前面），所以兩處不可寫重複的內容：note 只寫這個字在所在句（字庫則是常見情境）裡的意思、作用與語感；搭配的介係詞、句型、文法規則、拼字、發音、考點一律只寫在 grammar_note。寫完請對照兩處，同一件事只留在一處；note 已有的例子不要再當 grammar_note 的例子。confusable 講字與字的差異、collocations 列搭配；重點說明只提最該記住的結論，不要整段重抄那些欄位。前提是正確：不是絕對規則就寫「多半如此」。【排版（網頁照行顯示）】字串裡用 \\n 換行：每個重點先寫一行「【類別】一句結論。」，接著需要時才舉例，每個例子各佔一行，✓ 開頭＝正確、✗ 開頭＝錯誤，後面用全形括號簡短說明原因；不同重點之間空一行（\\n\\n）。排版格式（只示範分行方式；類別、點數、有沒有例子都依實際的字決定，不要照抄）："【類別】結論。\\n✓ 正確例子（原因）\\n✗ 錯誤例子（原因）\\n\\n【另一類別】不需要例子就只寫結論。"。',
    '- 相關字 family（單字，語意相近或常一起考的字，例：invoice → bill、receipt；不是同詞幹的字，同詞幹的放 derived；不要和這一筆的 confusable、similar 重複）最多 4 個；每個都要有 ipa、pos、zh，以及至少 1 句例句 example（en + zh）。',
    '- 衍生字 derived（單字，即「同字族 Word Family」，例：work → worker、workable）：列出與這個字「同一個詞幹」、直接衍生的常見單字，最多 6 個（通常 3–6 個；真正常見的只有 1–2 個就只列那幾個，不要為了湊數硬找，也不要列不相關的字）（例如 invent → invention、inventor、inventive、inventory），只放同詞幹加字首／字尾長出來的字，不要擴及只是字根相同但拼法差很多的字（如 event、convenient）。由最基礎的字開始排。每一筆要有 w、ipa、pos、zh，以及 link（記憶連結）與 example（en + zh：例句 8–15 字、商務情境、同程度，必須真的用到這個衍生字本身）。link 用簡單直覺的繁體中文，說明「詞幹加什麼字尾，變成什麼意思」，並盡量連到我已知的單字（例：「invent + -or，做事的人，像 actor、visitor」）。這個字本身不要放進 derived；如果項目的 text 是變化形（如 updates、submitted），以原形（update、submit）為詞幹，原形本身也不要放進 derived；太罕見的字不要列（難度不必和文章相同，但要標 cefr）；單純的屈折變化（複數、第三人稱單數、過去式、-ing 分詞、比較級）已在 forms，不要放進 derived。worker、workable、submission 這類加字尾長出的字一律放 derived（forms 只放屈折變化）。若這個字真的沒有常見的衍生字，輸出 "derived": []（空陣列，這是唯一允許的空欄位），網頁會視為已確認、不再列入未完整。',
    '- 多詞性 pos_uses（單字）：同一個拼法在多益常見的「不同詞性」用法（例：bill 是 n. 帳單、v. 開帳單；present 是 n.／v.／adj.；record、increase、order、issue 都是）。每個詞性一筆，包含這個字在本篇的詞性本身。每一筆要有 pos、ipa（不同詞性發音或重音不同時要分開寫，如 record n. /ˈrekɚd/、v. /rɪˈkɔːrd/）、zh（該詞性最常用的意思）、en（用同程度的簡單英文一句話解釋這個詞性的意思，每一筆都必填，名詞、動詞等都要有；不要用比該字更難的字；只放英文）、en_zh（把這句 en 翻成通順的繁體中文，只放翻譯，每一筆都必填；網頁顯示在 zh 的正下方）、example（en + zh，8–15 字、商務情境、必須真的用該詞性）；本篇用到的那一筆加 "in_passage": true，並排在第一個，其餘依多益常見度排序。只列多益真的常見的詞性（通常 2–3 個）。不要與 forms 重複（複數、過去式等屈折變化放 forms，不是不同詞性）。如果這個字在多益只當一種詞性用，輸出 "pos_uses": []（空陣列，與 derived 相同，是允許的空欄位，網頁會視為已確認）。',
    '- 多義 senses（單字）：同一個詞性裡「不同的意思」（例：bill 當 n. 時有「帳單」「法案」「紙鈔」；issue 當 n. 時有「議題」「發行期數」）。不同詞性的差異放 pos_uses，這裡只放「同詞性、不同意思」，兩邊不要重複列同一件事。最多 4 個，只列多益常見的；本篇用到的那個意思加 "in_passage": true 並排第一，其餘依多益常見度排序。每一筆要有 pos、ipa（該詞性的美式音標）、zh、en（同程度的簡單英文一句話，只放英文）、en_zh（把這句 en 翻成通順的繁體中文，只放翻譯，每一筆都必填；網頁顯示在 zh 的正下方）、example（en + zh，8–15 字、商務情境、必須真的用該意思），可加 distinguish 一句話說明和其他意思如何從情境分辨。如果這個字在多益只有一個常見意思，輸出 "senses": []（空陣列，網頁會視為已確認）。',
    '- 原形 lemma（單字）：如果項目的 text 是變化形（如 billed、updates、submitted、working），要多寫 "lemma": "原形"（bill、update、submit、work）；這時 pos_uses、senses、forms、derived 都以「原形」為準來寫（例：text 是 billed，就要寫 bill 當 n. 與 v. 的各種詞性、bill 的各個意思）；本篇文章實際用到的詞性或意思標 "in_passage": true（billed 在文章裡是動詞 → bill 的 v. 那一筆）。pos_uses 每一筆可選加 "w"（該筆的拼法，預設就是原形）：只有變化形本身另有常見的獨立詞性時才寫（例：interested 當形容詞 → "w": "interested"）。forms 列原形的屈折形，不含 text 本身與原形。text 本身就是原形時不要寫 lemma。',
    '',
    ...(hasProper ? dnProperRules() : []),
    '【內容規則（句子）】',
    '- 句子的 text 必須整句照抄。翻譯與解釋要參考上面的「文章全文」來判斷 it、this、they 等指代與語氣，但只解釋這一句。',
    '- zh：整句繁體中文翻譯，通順自然。',
    '- 意群斷句 chunks：照原句順序切成 3–8 個意群（主詞、動詞片語、受詞、介系詞片語、子句、連接詞…），每個意群以 2–6 個字為宜；每一筆有 en（原文片段）與 zh（該片段的中文）。所有 en 依序接起來必須剛好等於整句，不可增減或改寫任何字。',
    '- 句型結構 structure：用一行拆解句型，例如「Please + V（祈使）＋ by + 時間」。',
    '- 文法重點 grammar：1–3 個這句真正值得學的文法點，每筆 point 與 explain（繁體中文、具體）。',
    '- 句型模板 pattern（每句都要有）：把這句抽成可重複使用的模板，可替換的部分用 V、N、時間、人物 等標示，例如「Please + V + by + 時間」。',
    '- 同義改寫 paraphrase（必填，1–2 句）：意思與原句相同、換一種說法（換字、換句型、主動與被動互換、片語改單字等），程度同上。不要與 examples 重複：examples 是「同句型、換內容」，paraphrase 是「同內容、換說法」。每筆有 en、zh。',
    '- 例句 examples（1–2 句）：同句型、換成不同內容的商務例句，8–15 字。',
    '- 重點字詞 key_words：這句裡對該程度值得注意的單字或片語，通常 2–5 個，太簡單的字不要列。每一筆要有 w、zh；w 是單字時還要有 ipa（美式）與 pos；w 是片語時不用 ipa、pos。w 用句子裡實際出現的拼法。真的沒有值得註記的字，輸出 \"key_words\": []（空陣列，是允許的空欄位）。',
    '- 語氣與用途 note（選填）：這句話在這篇文章裡的語氣與用途（例如客氣的請求、正式通知、委婉拒絕），1–2 句；沒有特別之處就省略。',
    '',
    ...(hasNw ? nwRules() : []),
    ...(isLib(x) ? ['【字庫說明】', '- 這些字還沒有出現在任何文章裡，所以沒有「本篇用法」：pos_uses、senses 都不要輸出 in_passage 欄位，詞性與意思依多益常見度排序，例句涵蓋最常見的商務情境。', '- 之後有文章用到這個字時，會再把「這篇的用法」補進同一筆；現在不需要為任何文章調整。', ''] : ['【文章全文】', String(x.passage || ''), '']),
    '【要寫的項目】（每項的 text 必須與下面完全相同，不可改寫或加減字）',
    items || '（尚未勾選任何項目）',
    '',
    ...(hasFill ? [
      '【補齊規則】',
      '- 標示【補齊】的項目，請輸出「完整的一筆」：保留現有詳解的所有內容（text、zh、note、examples 等一律不要改動，即使你覺得可以寫得更好），再加上「要補」的部分。',
      '- 輸出會用 text 整筆取代舊的，所以不能只寫新增的欄位。',
      ...(its.some(o => o.fill && o.fill.includes('nwnote')) ? ['- 例外：「要補」寫著「依新單字備註補充」的項目，可以依備註在相關欄位新增或微調內容（含新增 usages），但只動備註需要的地方、仍要符合程度規則；其他欄位一律原樣抄回；nw_done 既有的保留，再加上這次的。'] : []),
      '- 「要補」沒有列出的欄位（zh、ipa、pos、en、note、forms、collocations、examples、confusable、family、derived、pos_uses、senses、grammar_note、confusable 的 usage 與 kind、chunks、structure、grammar、pattern、paraphrase、key_words、usages 等），必須逐字原樣抄回，不可改寫、刪減、重新排序或「順便優化」；只有「要補」列出的欄位可以新增或補齊。',
      ''
    ] : []),
    ...(hasAdd ? addRules.concat(['- 下面「各 type 的欄位」的範例是給其他項目用的，【只追加】的項目不要照它寫。', '']) : []),
    ...(qz ? qz.lines : []),
    ...(tg ? tg.lines : []),
    '【輸出格式】',
    `請直接產生一個「可下載的 JSON 檔案」，檔名 w${x.week}d${x.day}_extra.json（UTF-8、純 JSON，不要包 markdown 程式碼框）。聊天裡只需一句話說明檔案已產生，不要貼出全文。若你無法產生檔案，才改成只輸出一個 json 程式碼區塊（${FENCE}json … ${FENCE}），區塊外不加任何文字。內容是單一物件，extra_vocab 依上面項目順序、每項一筆；不要輸出文章的其他欄位，不要修改既有資料。檔案內容格式：`,
    FENCE + 'json',
    `{ "week": ${x.week}, "day": ${x.day}, "extra_vocab": [ { …依 type 填欄位… } ]${qz ? qz.sample : ''}${tg ? tg.sample : ''} }`,
    FENCE,
    '',
    '各 type 的欄位（範例只示範格式，內容請依實際項目寫）：',
    '▸ word（單字）',
    FENCE + 'json',
    '{ "text": "invoice", "type": "word", "cefr": "B1", "ipa": "/ˈɪnvɔɪs/", "pos": "n.", "zh": "發票、請款單", "en": "a document that lists what was sold and how much to pay", "en_zh": "列出賣了什麼、要付多少錢的文件", "note": "…在這篇的用法…", "grammar_note": "【類別】最該記住的重點。", "forms": [ { "w": "invoices", "label": "複數", "pos": "n.", "zh": "發票（複數）", "ipa": "/ˈɪnvɔɪsɪz/", "example": { "en": "…", "zh": "…" } }, { "w": "invoiced", "label": "過去式／過去分詞", "pos": "v.", "zh": "開立發票", "ipa": "/ˈɪnvɔɪst/", "example": { "en": "…", "zh": "…" } } ], "collocations": [ { "phrase": "send an invoice", "zh": "寄發票", "example": { "en": "…", "zh": "…" } }, { "phrase": "pay an invoice", "zh": "付發票款項", "example": { "en": "…", "zh": "…" } } ], "examples": [ { "tag": "情境", "en": "…", "zh": "…" } ], "confusable": [ { "word": "receipt", "ipa": "/rɪˈsiːt/", "diff": "…差異…", "zh": "收據", "kind": ["spell", "sound"], "usage": "（選填）用法／文法上的差異", "example": { "en": "…", "zh": "…" } } ], "similar": [ { "word": "bill", "ipa": "/bɪl/", "diff": "…差異…", "zh": "帳單", "example": { "en": "…", "zh": "…" } } ], "family": [ { "w": "bill", "pos": "n.", "zh": "帳單", "ipa": "/bɪl/", "example": { "en": "…", "zh": "…" } } ], "derived": [ { "w": "invoicing", "pos": "n.", "zh": "開立發票作業", "ipa": "/ˈɪnvɔɪsɪŋ/", "link": "invoice + -ing，把「開發票」這件事變成名詞", "example": { "en": "…", "zh": "…" } } ], "pos_uses": [ { "pos": "n.", "ipa": "/ˈɪnvɔɪs/", "zh": "發票", "en": "…", "en_zh": "…", "in_passage": true, "example": { "en": "…", "zh": "…" } }, { "pos": "v.", "ipa": "/ˈɪnvɔɪs/", "zh": "開發票給（某人）", "en": "…", "en_zh": "…", "example": { "en": "…", "zh": "…" } } ], "senses": [ { "pos": "n.", "ipa": "/ˈɪnvɔɪs/", "zh": "發票", "en": "…", "en_zh": "…", "in_passage": true, "example": { "en": "…", "zh": "…" } }, { "pos": "n.", "ipa": "/ˈɪnvɔɪs/", "zh": "（一筆）請款", "en": "…", "en_zh": "…", "distinguish": "…", "example": { "en": "…", "zh": "…" } } ] }',
    FENCE,
    '▸ phrase（片語／搭配）',
    FENCE + 'json',
    '{ "text": "no later than", "type": "phrase", "cefr": "B1+", "zh": "最遲在…之前", "en": "not after a certain time", "en_zh": "不晚於某個時間", "note": "…", "pattern": "no later than + 時間", "grammar_note": "【類別】最該記住的重點。", "examples": [ { "tag": "情境", "en": "…", "zh": "…" } ], "similar": [ { "phrase": "by", "ipa": "/baɪ/", "diff": "…", "zh": "在…之前", "example": { "en": "…", "zh": "…" } } ], "confusable": [ { "word": "…", "ipa": "/…/", "cefr": "B2", "diff": "…", "zh": "…", "kind": ["meaning"], "example": { "en": "…", "zh": "…" } } ] }',
    FENCE,
    '▸ sentence（句子：重點在文法與句型）',
    FENCE + 'json',
    '{ "text": "（整句照抄）", "type": "sentence", "zh": "整句中文翻譯", "note": "（選填）這句在文章裡的語氣與用途", "chunks": [ { "en": "Please submit your report", "zh": "請提交你的報告" }, { "en": "by Friday", "zh": "在星期五之前" } ], "structure": "句型結構拆解，例如：Please + V（祈使）＋ by + 時間", "grammar": [ { "point": "by + 時間", "explain": "…" } ], "pattern": "Please + V + by + 時間", "paraphrase": [ { "en": "同義改寫（意思相同、換說法）", "zh": "…" } ], "examples": [ { "en": "同句型、換內容的例句", "zh": "…" } ], "key_words": [ { "w": "submit", "ipa": "/səbˈmɪt/", "pos": "v.", "zh": "提交" }, { "w": "no later than", "zh": "最遲在…之前" } ] }',
    FENCE,
    ...(hasProper ? dnProperExample() : []),
    '單字／片語的例句數量依情境自行判斷（見「內容規則」）；句子的欄位與數量見「內容規則（句子）」。單字與片語詞條，以及 derived／family／confusable／similar／collocations 的每一筆物件，都要有 "cefr"（見「單字等級」規則；各範例省略）。',
    '【輸出前自我檢查】（【只追加】的項目不適用）寫完先逐項確認，缺的補齊再輸出：① confusable、similar 的每一筆都有 zh 與 example（單字另有 ipa）；② collocations 的每一筆都有 zh 與 example；③ family 的每一筆都有 zh、ipa、example；derived 的每一筆都有 zh、ipa、link；④ pos_uses、senses 的每一筆都有 pos、ipa、zh、en（英文解釋）、en_zh（en 的繁體中文翻譯）、example；⑤ forms 的每一筆都有 ipa 與 example；⑥ 分類是否放對：forms 只放屈折變化（複數、過去式、-ing 等），加字尾或字首長出的字（如 submission）放 derived，family 只放不同詞幹的相關字，不要和 derived 重複（重整既有詳解時，不可為此刪除或移動既有項目，只在聊天裡說明，讓我自己處理）；⑦ collocations 的每一筆 zh 都帶【語域】，字面推不出意思的再加【非直覺】說明；⑧ 音標一致：短 e 一律寫 e（如 /send/、/ˈdedlaɪn/），不用 ɛ。',
    ...(hasProper ? ['標示「專有名詞」的項目不適用上面的 ①–⑧（它們沒有 forms、derived、family、pos_uses、senses、confusable、similar）；這些項目改檢查：有 proper: true 與 pk、cefr、zh、en、en_zh、note、2–4 句含該名稱的例句（單字另有 ipa、pos），且沒有寫任何上述不適用的欄位。'] : []),
    ...(hasNw ? ['含「新單字備註」的項目，每一筆都要多加 "nw_done" 陣列（見「新單字備註」規則），格式例："nw_done": [ { "id": "n1abc", "result": "added" } ]。'] : [])
  ].join('\n');
}
/* ===== 複製單字：只複製單字清單（不含提示詞），貼給能直接改專案的 Claude。詳解規則、文章全文、現有詳解它自己讀專案，所以這裡只給瀏覽器裡才有的資料：哪個字、哪一篇、所在句、備註與待辦（含 id，寫回 nw_done／ex_done 用）、缺什麼 ===== */
const dnWdOne = s => String(s == null ? '' : s).trim().replace(/\s+/g, ' ');
const dnWdArt = qid => { const x = dnArt(qid); if (!x) return qid; const c = `w${x.week}d${x.day}`, l = dnLabel(x); return isLib(x) ? `${c}（TSL 字庫）` : l === `W${x.week}·D${x.day}` ? c : `${c}（${l}）`; };
function dnWdLine({ m, fill }) {
  const nt = typeof nwNoteTxt === 'function' ? nwNoteTxt(m) : (m.note ? `｜我的備註：${m.note}` : '');
  return `- ${dnWdOne(m.text)}` + (m.type === 'word' ? '' : `（${DNT[m.type]}）`) + (m.form ? `｜文中：${m.form}` : '') + (dnIsProper(dnArt(m.qid), m) ? '｜專有名詞' : '')
    + (fill ? `｜已有詳解，缺：${fill.map(k => k === 'nwnote' ? '依備註補充' : dnFillKeys[k] || k).join('、')}` : m.type === 'sentence' || !m.ctx || dnKey(m.ctx) === dnKey(m.text) ? '' : `｜句：${dnWdOne(m.ctx)}`) + dnWdOne(nt);
}
const dnWdHead = n => `TOEIC 入庫單字 ${n} 個，請照專案流程處理（新的字：詳解、分類、mp3、考題；標「缺」的只補缺的）：`;
function dnWdText(gs) { // gs：[{ qid, lines }]，同一篇只寫一次篇名
  const by = new Map(); gs.forEach(g => { if (g.lines.length) by.set(g.qid, (by.get(g.qid) || []).concat(g.lines)); });
  const n = Array.from(by.values()).reduce((t, a) => t + a.length, 0);
  return { n, t: n ? dnWdHead(n) + Array.from(by).map(([q, a]) => `\n\n【${dnWdArt(q)}】\n${a.join('\n')}`).join('') : '' };
}
const dnWdQids = () => Array.from(new Set(dnMarks().map(m => m.qid)));
function dnWdAll() { // 全部待處理：還沒有詳解的（有勾選的入庫＋核心單字）＋新單字備註＋例句追加
  const gs = dnWdQids().map(qid => ({ qid, lines: dnPromptItems(qid).filter(o => !o.fill).map(dnWdLine) }));
  dnCoreGaps('none').forEach(o => gs.push({ qid: o.id, lines: o.list.map(it => `- ${dnWdOne(it.t)}｜核心單字`) }));
  if (typeof nwSupGroups === 'function') nwSupGroups().forEach(g => gs.push({ qid: g.qid, lines: nwSupItems(g).map(dnWdLine) }));
  exGroups().forEach(g => gs.push({ qid: g.qid, lines: exItems(g).map(it => `- ${dnWdOne(it.text)}｜已有詳解，例句追加：` + it.us.map(u => `${JSON.stringify(Object.assign({ block: u.blk }, u.key))} ` + u.recs.map(r => `[id=${r.id}] ` + (r.mode === 'manual' ? `我寫的："${dnWdOne(r.en)}"` : `新增 ${r.n} ${r.block === 'newcol' ? '個搭配' : '句'}${r.note ? `（${dnWdOne(r.note)}）` : ''}`)).join('；')).join('｜')) }));
  return dnWdText(gs);
}
function dnWdSel(onlySel) { // 工具列：和旁邊的「複製 AI 提示詞」同一批勾選的項目
  return dnWithVisOnly(vis => dnWdText(dnMgQids(vis).filter(id => !onlySel || DN.artSel[id]).map(qid => ({ qid, lines: dnPromptItems(qid).map(dnWdLine) }))));
}
async function dnWdCopy(o) { // 真的複製成功才顯示成功；手機不給複製時，跳出文字框讓使用者長按複製
  if (!o.n) { dnToast('沒有要複製的單字'); return; }
  let ok = false;
  try { await navigator.clipboard.writeText(o.t); ok = true; } catch (e) {}
  if (!ok) {
    const a = document.createElement('textarea'); a.value = o.t; a.readOnly = true; a.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px'; document.body.appendChild(a);
    a.focus(); a.select(); a.setSelectionRange(0, o.t.length); try { ok = document.execCommand('copy'); } catch (e) {} a.remove();
  }
  if (ok) { dnToast(`已複製 ${o.n} 個單字，貼給 Claude`); return; }
  const b = document.getElementById('dn-wdbox'); if (!b) { dnToast('這個瀏覽器不能自動複製'); return; }
  b.innerHTML = `<p class="text-xs text-rose-600 mt-2">這個瀏覽器不能自動複製，請長按下面的文字，全選後複製。</p><textarea readonly rows="8" class="${dnInp} mt-2 text-xs">${esc(o.t)}</textarea>`;
  b.scrollIntoView({ block: 'center' });
}
/* ===== 核心多益單字的缺口（還沒入庫的）：none＝完全沒有詳解、gap＝有詳解但缺內容。已入庫的字交給下面一般清單處理，不重複列 ===== */
function dnCoreGaps(kind) {
  const seen = new Set(), out = [], mk = new Set(dnMarks().map(m => dnKey(m.text)));
  dnArts().forEach(x => {
    const id = idOf(x), list = [];
    (x.vocab || []).forEach((v, i) => {
      const t = String((v && v.word) || '').trim(), k = dnKey(t); if (!t || seen.has(k)) return; seen.add(k);
      if (mk.has(k)) return;
      const has = !!dnExtraSrc(x, t); if (kind === 'none' ? has : !has) return;
      const gaps = has ? dnGapsOf({ id: '~', qid: id, text: t, type: /\s/.test(t) ? 'phrase' : 'word' }) : [];
      if (kind === 'gap' && !gaps.length) return;
      list.push({ v, t, i, gaps });
    });
    if (list.length) out.push({ x, id, list });
  });
  return out;
}
const dnCoreN = g => g.reduce((s, o) => s + o.list.length, 0);
function dnTempPrompt(qid, vocabs, fillAll) { // 核心單字：不入庫，直接產生提示詞（暫時掛上去、產生完就移除、不存檔）
  const x = dnArt(qid); if (!x) return '';
  const added = [], only = new Set();
  vocabs.forEach(v => { const had = dnMarks().some(m => m.qid === qid && dnKey(m.text) === dnKey(v.word)), m = dnMarkVocab(x, v); if (!had) added.push(m); only.add(dnKey(v.word)); });
  try { return dnPrompt(qid, only, fillAll); } finally { S.marks = dnMarks().filter(m => !added.includes(m)); }
}
function dnCoreCopy(qid, kind) { // 這篇的核心單字缺口：不用入庫，直接複製 AI 提示詞
  const o = dnCoreGaps(kind).find(q => q.id === qid); if (!o) return;
  const vs = o.list.map(it => it.v), b = dnBatchPick('core:' + kind + qid, vs.map(v => v.word).join(','), vs.length, kind === 'none' ? dnNewMax() : dnCopyMax()), part = b.nb > 1 ? vs.slice(b.lo, b.hi) : vs;
  auCopy(dnTempPrompt(qid, part, kind === 'gap')); dnToast(b.nb > 1 ? dnBatchMsg(b, part.length) : `已複製 ${part.length} 個字的提示詞，貼給 AI`);
}
/* 核心單字缺口：跨文章勾選 → 一次（依每批上限分批）複製 */
DN.coreChk = DN.coreChk || {};
const dnCoreOn = (kind, id) => DN.coreChk[kind + ':' + id] !== false;
function dnCoreChk(kind, id, v) { DN.coreChk[kind + ':' + id] = !!v; render(); }
function dnCoreChkAll(kind, v) { dnCoreGaps(kind).forEach(o => { DN.coreChk[kind + ':' + o.id] = !!v; }); render(); }
function dnCoreCopyMulti(kind) {
  const g = dnCoreGaps(kind).filter(o => dnCoreOn(kind, o.id)), flat = [];
  g.forEach(o => o.list.forEach(it => flat.push({ id: o.id, v: it.v })));
  if (!flat.length) { dnToast('沒有勾選的字'); return; }
  const b = dnBatchPick('coremulti:' + kind, flat.map(f => f.id + ':' + f.v.word).join(','), flat.length, kind === 'none' ? dnNewMax() : dnCopyMax()), pick = b.nb > 1 ? flat.slice(b.lo, b.hi) : flat, parts = [];
  pick.forEach(f => { const last = parts[parts.length - 1]; if (last && last.id === f.id) last.vs.push(f.v); else parts.push({ id: f.id, vs: [f.v] }); });
  const ps = parts.map(p => dnTempPrompt(p.id, p.vs, kind === 'gap'));
  auCopy(ps.length === 1 ? ps[0] : `以下共 ${ps.length} 份獨立的任務（各對應一篇文章）。請依序處理，每一份各自產生一個獨立的 JSON 檔案，檔名以各份「輸出格式」所寫為準，不要合併成同一個檔案。\n\n` + ps.map((t, i) => `==================== 第 ${i + 1}／${ps.length} 份 ====================\n` + t).join('\n\n'));
  dnToast(b.nb > 1 ? dnBatchMsg(b, pick.length) : `已複製 ${pick.length} 個字的提示詞（${ps.length} 篇），貼給 AI`);
}
function dnCoreAdd(qid, kind) { // 想收進入庫清單時才用
  const o = dnCoreGaps(kind).find(q => q.id === qid); if (!o) return;
  o.list.forEach(it => dnMarkVocab(o.x, it.v)); save(); dnToast(`已加入入庫 ${o.list.length} 個字`); render();
}
function dnCoreSec(kind) {
  const g = dnCoreGaps(kind); if (!g.length) return '';
  const none = kind === 'none', bs = `${btn} ${dnLine} !py-1 !px-2.5 text-xs`, nSel = dnCoreN(g.filter(o => dnCoreOn(kind, o.id)));
  return `<section class="${card} p-4 mb-4"><h3 class="font-bold text-sm">${none ? '核心多益單字：還沒有詳解' : '核心多益單字：詳解不完整'} <span class="text-xs font-normal text-slate-400">${dnCoreN(g)}</span></h3>
    <p class="text-xs text-slate-500 mt-1 leading-relaxed">${none ? '這些字在文章的核心單字裡，但還沒有詳解、也還沒入庫。不用入庫，直接按「複製 AI 提示詞」就會產生只含這些字的提示詞。' : '這些字有詳解但缺內容（括號是缺的項目）。按「複製 AI 提示詞」會連同現有詳解，只補缺的項目。'}</p>`
    + `<div class="flex flex-wrap items-center gap-1.5 mt-3"><button onclick="dnCoreCopyMulti('${kind}')" ${nSel ? '' : 'disabled'} class="${btn} ${dnPri} !py-1 !px-2.5 text-xs disabled:opacity-40">複製所選 AI 提示詞（${nSel} 個字${dnCapTag(nSel, none ? dnNewMax() : dnCopyMax())}）</button><button onclick="dnCoreChkAll('${kind}',true)" class="${bs}">全選</button><button onclick="dnCoreChkAll('${kind}',false)" class="${bs}">全不選</button></div><div class="mt-2">${dnCapCtl()}</div>`
    + g.map(o => `<div class="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800"><div class="flex flex-wrap items-center justify-between gap-2"><div class="flex items-center gap-2 min-w-0"><input type="checkbox" ${dnCoreOn(kind, o.id) ? 'checked' : ''} onchange="dnCoreChk('${kind}','${o.id}',this.checked)" class="h-4 w-4 shrink-0 cursor-pointer" aria-label="選取這篇"><button onclick="dnGoArt('${o.id}')" class="font-bold text-sm text-indigo-600 dark:text-indigo-400 underline cursor-pointer">${esc(dnArtLabel(o.id))}</button></div>
      <div class="flex flex-wrap gap-1.5"><button onclick="dnCoreCopy('${o.id}','${kind}')" class="${btn} ${dnPri} !py-1 !px-2.5 text-xs">複製 AI 提示詞（${o.list.length}${dnCapTag(o.list.length)}）</button><button onclick="dnCoreAdd('${o.id}','${kind}')" class="${bs}">加入入庫</button></div></div>
      <div class="flex flex-wrap gap-1.5 mt-2">${o.list.map(it => `<button onclick="tslOpen(${o.x.week},${o.x.day},${it.i})" class="text-xs rounded-full px-2.5 py-1 bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 cursor-pointer">${esc(it.t)}${it.gaps.length ? `（${it.gaps.map(k => dnFillKeys[k] || k).join('、')}）` : ''}</button>`).join('')}</div></div>`).join('')
    + `</section>`;
}

/* TSL 字庫：全部沒有詳解的 TSL 單字，依字母挑選後複製通用詳解提示詞 */
DN.tslLet = DN.tslLet || {}; DN.tslOpenLet = DN.tslOpenLet || '';
function dnTslNoDetail() {
  if (typeof TSL_WORDS === 'undefined' || typeof LIB === 'undefined' || !LIB) return [];
  const cov = new Set();
  dnArts().forEach(x => dnExtraOf(x).forEach(e => { cov.add(dnKey(e.text || e.word)); dnArr(e.forms).concat(dnArr(e.derived)).forEach(f => { if (f && f.w) cov.add(dnKey(f.w)); }); }));
  const seen = new Set(), out = [];
  TSL_WORDS.forEach((w, i) => { const k = dnKey(w); if (seen.has(k) || cov.has(k)) return; seen.add(k); out.push({ w, r: i + 1, k, L: (k.replace(/[^a-z]/g, '')[0] || '#').toUpperCase() }); });
  return out;
}
function dnTslLetOpen(L) { DN.tslOpenLet = DN.tslOpenLet === L ? '' : L; render(); }
function dnTslLetAll(L, on) { dnTslNoDetail().filter(o => o.L === L).forEach(o => { if (on) DN.tslLet[o.k] = 1; else delete DN.tslLet[o.k]; }); render(); }
function dnTslTog(k) { if (DN.tslLet[k]) delete DN.tslLet[k]; else DN.tslLet[k] = 1; render(); }
function dnTslClear() { DN.tslLet = {}; render(); }
function dnTslCopy() {
  if (typeof nwLibOn === 'function' && !nwLibOn()) { dnToast('daily.json 裡沒有「TSL 字庫」項目（library:true）'); return; }
  const pick = dnTslNoDetail().filter(o => DN.tslLet[o.k]); if (!pick.length) { dnToast('先勾選要補詳解的字'); return; }
  const b = dnBatchPick('tsl', pick.map(o => o.k).join(','), pick.length, dnNewMax()), cur = pick.slice(b.lo, b.hi), keys = new Set();
  cur.forEach(o => { const m = dnLibMark(LIB, o.w); keys.add(dnKey(m.text)); });
  csQuiet(save); auCopy(dnPrompt(idOf(LIB), keys));
  dnToast(b.nb > 1 ? dnBatchMsg(b, cur.length) : `已複製通用詳解提示詞（${cur.length} 個），貼給 AI`);
  render();
}
function dnTslSec() {
  const all = dnTslNoDetail(); if (!all.length) return '';
  const g = {}; all.forEach(o => (g[o.L] = g[o.L] || []).push(o));
  const Ls = Object.keys(g).sort(), nSel = all.filter(o => DN.tslLet[o.k]).length, op = DN.tslOpenLet, bs = `${btn} ${dnLine} !py-1 !px-3 text-xs`;
  const chips = Ls.map(L => { const n = g[L].filter(o => DN.tslLet[o.k]).length; return `<button onclick="dnTslLetOpen('${L}')" class="${btn} !py-1 !px-2.5 text-xs ${op === L ? 'bg-indigo-600 text-white' : n ? 'bg-indigo-100 dark:bg-indigo-900/40' : 'bg-slate-100 dark:bg-slate-800'}">${L} <span class="opacity-70">${n ? n + '/' : ''}${g[L].length}</span></button>`; }).join('');
  let h = `<section class="${card} p-4 mb-4"><div class="flex flex-wrap items-center justify-between gap-2 mb-2"><div><b class="text-sm">TSL 字庫・尚無詳解</b> <span class="text-xs text-slate-400 ml-1">${all.length} 個，依字母挑</span></div><div class="flex flex-wrap gap-1.5"><button onclick="dnTslCopy()" ${nSel ? '' : 'disabled'} class="${btn} ${dnPri} !py-1.5 text-xs disabled:opacity-40">複製 AI 提示詞（${nSel}${dnCapTag(nSel, dnNewMax())}）</button>${nSel ? `<button onclick="dnTslClear()" class="${bs}">清除選取</button>` : ''}</div></div><div class="flex flex-wrap gap-1.5">${chips}</div>`;
  if (op && g[op]) h += `<div class="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800"><div class="flex gap-2 mb-2"><button onclick="dnTslLetAll('${op}',true)" class="${bs}">全選 ${op}</button><button onclick="dnTslLetAll('${op}',false)" class="${bs}">全不選</button></div><div class="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1">${g[op].map(o => `<label class="flex items-center gap-1.5 text-sm cursor-pointer"><input type="checkbox" ${DN.tslLet[o.k] ? 'checked' : ''} onchange="dnTslTog('${o.k.replace(/'/g, "\\'")}')" class="h-4 w-4"><span class="break-words">${esc(o.w)}</span><span class="text-xs text-slate-400">#${o.r}</span></label>`).join('')}</div></div>`;
  return h + '</section>';
}
function dnRenderMarks() {
  if (typeof nwAutoMark === 'function') csQuiet(nwAutoMark); // 非核心的新單字被文章採用 → 自動入庫
  const only = mtTodo(); if (only && DN.mf !== 'gap') DN.mf = 'todo'; // py 開的維護區：只留「待補詳解」「未完整詳解」
  const all = dnMarks(), pri = all.filter(dnIsPrimary), done = pri.filter(dnMerged).length, todo = pri.length - done; // 同一個字只算一次
  const cNone = dnCoreN(dnCoreGaps('none')), cGap = dnCoreN(dnCoreGaps('gap')), f = DN.mf, vis = m => f === 'all' || (f === 'gap' ? dnMerged(m) && dnGapsOf(m).length > 0 : f === 'done' ? dnMerged(m) : !dnMerged(m));
  const ids = Array.from(new Set(all.filter(vis).map(m => m.qid))).sort((a, b) => { const A = dnArt(a), B = dnArt(b); return A && B ? artCmp2(A, B) : a < b ? -1 : 1; });
  DN.artIds = ids;
  const fb = (v, label, n) => `<button onclick="dnSetMf('${v}')" class="${btn} !py-1.5 !px-3 text-xs ${f === v ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}">${label} <span class="opacity-70">${n}</span></button>`;
  const wdN = dnWdAll().n;
  let h = `<header class="mb-4 flex items-center gap-3">${dnBackBtn()}<h2 class="text-xl md:text-2xl font-bold">📌 入庫彙整</h2></header>
    <div class="${card} p-4 mb-4"><button onclick="dnWdCopy(dnWdAll())" ${wdN ? '' : 'disabled'} class="${btn} ${dnPri} w-full disabled:opacity-40">📋 複製單字給 Claude（${wdN}）</button><p class="text-xs text-slate-500 mt-2 leading-relaxed">一次複製全部待處理的字（不含提示詞），貼到 Claude 的專案聊天室，由 Claude 直接補好。要自己貼給其他 AI，用下面的「複製 AI 提示詞」。</p><div id="dn-wdbox"></div></div>
    <div class="${card} p-4 mb-4"><div class="flex flex-wrap gap-2">${fb('todo', '待補詳解', todo + cNone)}${only ? '' : fb('done', '詳解已寫回', done)}${fb('gap', '未完整詳解', all.filter(m => dnMerged(m) && dnGapsOf(m).length).length + cGap)}${only ? '' : fb('all', '全部', pri.length)}</div><label class="flex items-center gap-2 text-xs mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 cursor-pointer"><input type="checkbox" ${DN.fill.ckind ? 'checked' : ''} onchange="dnToggleCkind()" class="h-4 w-4"><span>補易混淆分類（kind）：把「易混淆還沒有分類」的字也列進「未完整詳解」<b class="text-amber-700 dark:text-amber-300">（${all.filter(m => dnMerged(m) && dnCkindOfMark(m)).length} 個字）</b></span></label>
    <div class="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-slate-200 dark:border-slate-800"><span class="text-xs text-slate-500">排列</span><button onclick="dnSetMg('art')" class="${btn} !py-1.5 !px-3 text-xs ${DN.mg !== 'abc' ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}">依文章</button><button onclick="dnSetMg('abc')" class="${btn} !py-1.5 !px-3 text-xs ${DN.mg === 'abc' ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}">A–Z（全域）</button></div>
    <div class="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">${dnCapCtl()}${dnQzCtl()}</div>
    <div class="flex flex-wrap gap-2 mt-3 pt-3 border-t border-slate-200 dark:border-slate-800"><button onclick="dnExportMarks()" class="${btn} ${dnLine} !py-1.5 text-xs">匯出入庫 JSON</button>
    <label class="${btn} ${dnLine} !py-1.5 text-xs cursor-pointer">匯入合併 JSON<input type="file" accept=".json,application/json" class="hidden" onchange="dnImportMarks(this)"></label></div>
    <p class="text-xs text-slate-500 mt-3 leading-relaxed"><b>流程：</b>① 在文稿選字入庫 → ② 這裡按「複製 AI 提示詞」貼給 AI → ③ AI 回傳的 JSON 存成 <code>w{週}d{天}_extra.json</code>，放在 daily.json 同資料夾 → ④ 執行 json_merge_合併JSON.py（選「每日文章」）合併 → ⑤ 重新整理網頁，該項目就會顯示「詳解已寫回」，點進去看詳解。<br><b>🏷 單字分類：</b>還沒分類的字，提示詞會請 AI 一起分類，合併詳解時同時寫進 vocab_tags.json；已分類的不會被改。<br><b>🎯 考題：</b>勾選上面的「新的字連考題一起做」時，還沒有詳解的單字、片語會連考題一起出，合併詳解時同時寫進 quiz_items.json。<br><b>未完整詳解：</b>已寫回、但缺英文解說／搭配例句／詞性變化發音／相關字音標例句／衍生字／易混淆例句的項目。勾選後，在該區「補齊內容」選擇要補哪些，提示詞會連同現有詳解交給 AI，合併時會整筆取代舊的。<br>入庫只存在這個瀏覽器；在手機入庫、電腦合併時，用上面的「匯出／匯入」搬過去。</p></div>`;
  const coreSec = f === 'todo' ? dnCoreSec('none') : f === 'gap' ? dnCoreSec('gap') : ''; h += coreSec;
  const supSec = f !== 'done' && typeof nwSupSec === 'function' ? nwSupSec() : '', addSec = f !== 'done' && typeof exSec === 'function' ? exSec() : '';
  h += supSec + addSec; // 🆕 新單字補充區、➕ 例句追加待辦（exadd.js）
  const tslSec = f === 'todo' ? dnTslSec() : ''; h += tslSec;
  if (only && !ids.length && !coreSec && !tslSec) h += supSec || addSec ? '' : `<p class="text-sm text-emerald-600 dark:text-emerald-400 text-center py-10">${mtOk}</p>`;
  else if (!ids.length && !coreSec && !tslSec) h += `<p class="text-sm text-slate-400 text-center py-10">${all.length ? '這個分類沒有項目。' : '還沒有入庫。到文章頁選取不懂的字、片語或句子，按「＋ 入庫」。'}</p>`;
  if (DN.mg === 'abc') { // 全域 A–Z：不分週次，來源只用小字標示
    const list = all.filter(vis).filter(dnIsPrimary).slice().sort((a, b) => dnKey(a.text).localeCompare(dnKey(b.text))), g = {};
    list.forEach(m => { const c = (dnKey(m.text).replace(/[^a-z]/g, '')[0] || '#').toUpperCase(); (g[c] = g[c] || []).push(m); });
    DN.mgKeys = Object.keys(g).sort(); DN.mgIds = {}; DN.mgKeys.forEach(c => { DN.mgIds[c] = g[c].map(m => m.id); });
    if (DN.mgKeys.length) {
      const sel = f === 'done' ? null : dnMgSel(), bs = `${btn} ${dnLine} !py-1 !px-3 text-xs`;
      h += `<div class="${card} p-3 mb-3">${sel ? `<div class="flex flex-wrap items-center gap-2"><button onclick="dnMgCopy()" ${sel.nItems ? '' : 'disabled'} class="${btn} ${dnPri} !py-1.5 text-xs disabled:opacity-40">複製 AI 提示詞（${sel.nItems} 項${sel.nArt > 1 ? `・${sel.nArt} 篇` : ''}${dnCapTag(sel.nItems, dnNewMax())}）</button><button onclick="dnWdCopy(dnWdSel())" ${sel.nItems ? '' : 'disabled'} class="${btn} ${dnLine} !py-1.5 text-xs disabled:opacity-40">複製單字（${sel.nItems}）</button><button onclick="dnChkAllVis(true)" class="${bs}">全選</button><button onclick="dnChkAllVis(false)" class="${bs}">全不選</button></div>${dnFillRow(list)}` : ''}<div class="flex justify-end gap-2 ${sel ? 'mt-2' : ''}"><button onclick="dnMgAll(true)" class="${bs}">全部展開</button><button onclick="dnMgAll(false)" class="${bs}">全部收合</button></div></div>`;
    }
    h += DN.mgKeys.map(c => `<details class="${card} p-3 mb-3 group" ${DN.mgOpen[c] ? 'open' : ''} ontoggle="DN.mgOpen['${c}']=this.open"><summary class="flex items-center gap-2 cursor-pointer select-none list-none [&::-webkit-details-marker]:hidden"><span class="text-xs text-slate-400 w-3 transition-transform group-open:rotate-90">▶</span><span class="text-lg font-bold w-6">${c}</span><span class="text-xs text-slate-400">${g[c].length}</span>${f === 'done' ? '' : `<input type="checkbox" ${g[c].every(dnChecked) ? 'checked' : ''} onchange="dnChkLetter('${c}', this.checked)" onclick="event.stopPropagation()" class="ml-auto mr-1 h-4 w-4 cursor-pointer" aria-label="選取這個字母全部">`}</summary><div class="divide-y divide-slate-100 dark:divide-slate-800 mt-1">${g[c].map(m => {
      const mg = dnMerged(m), a = dnArt(m.qid);
      return `<div class="py-2 flex items-start gap-2">${f === 'done' ? '' : `<input type="checkbox" ${dnChecked(m) ? 'checked' : ''} onchange="dnToggleChk('${m.id}')" class="mt-1.5 h-4 w-4 shrink-0 cursor-pointer" aria-label="選取">`}<div class="min-w-0 flex-1"><div class="flex flex-wrap items-center gap-1.5"><span class="${dnChip} ${DNTC[m.type]}">${DNT[m.type]}</span><b class="text-sm break-words">${esc(m.text)}</b>${mg ? '<span class="text-[0.6875rem] text-emerald-600 dark:text-emerald-400 font-semibold">✔ 已寫回</span>' : ''}${a ? `<span class="text-[0.6875rem] text-slate-400">${dnLabel(a)}</span>` : ''}${mg && dnGapsOf(m).length ? `<span class="text-[0.6875rem] text-amber-600 dark:text-amber-400">缺：${dnGapsOf(m).map(k => dnFillKeys[k]).join('、')}</span>` : ''}</div>${m.type !== 'sentence' && m.ctx ? `<p class="text-xs text-slate-500 mt-0.5 break-words">${esc(m.ctx)}</p>` : ''}${m.note ? `<p class="text-xs text-amber-700 dark:text-amber-300 mt-0.5 break-words">備註：${esc(m.note)}</p>` : ''}</div>
        <div class="flex flex-col gap-1 shrink-0"><button onclick="dnOpenExtra('${m.qid}',this.dataset.t)" data-t="${esc(m.text)}" class="${dnSm}">詳解</button>${mg ? '' : `<button onclick="dnMarkMenu('${m.id}')" class="${dnSm}">✎</button><button onclick="dnDelMark2('${m.id}')" class="text-xs text-rose-500 hover:underline cursor-pointer">刪除</button>`}</div></div>`;
    }).join('')}</div></details>`).join('');
    if (list.length) h += `<p class="text-xs text-slate-400 mb-4">勾選的字若來自多篇文章，會依文章分成多份提示詞（每篇各產生一個 w?d?_extra.json），請依序貼給 AI。</p>`;
    main.innerHTML = h; return;
  }
  if (ids.length > 1) { // 跨文章工具列：展開／收合全部；非「詳解已寫回」另有多選複製
    const si = f !== 'done' ? dnArtSelInfo() : null, bs2 = `${btn} ${dnLine} !py-1 !px-3 text-xs`;
    h += `<div class="${card} p-3 mb-3"><div class="flex flex-wrap items-center gap-2">${si ? `<button onclick="dnMgCopy(true)" ${si.nArt ? '' : 'disabled'} class="${btn} ${dnPri} !py-1.5 text-xs disabled:opacity-40">複製所選文章的 AI 提示詞（${si.nArt} 篇・${si.nItems} 項${dnCapTag(si.nItems, dnNewMax())}）</button><button onclick="dnWdCopy(dnWdSel(true))" ${si.nArt ? '' : 'disabled'} class="${btn} ${dnLine} !py-1.5 text-xs disabled:opacity-40">複製單字（${si.nItems}）</button><button onclick="dnArtSelAll(true)" class="${bs2}">全選文章</button><button onclick="dnArtSelAll(false)" class="${bs2}">全不選</button>` : ''}<span class="${si ? 'ml-auto ' : ''}flex gap-2"><button onclick="dnArtOpenAll(true)" class="${bs2}">全部展開</button><button onclick="dnArtOpenAll(false)" class="${bs2}">全部收合</button></span></div>${si ? `<p class="text-xs text-slate-500 mt-2 leading-relaxed">勾選各篇標題左邊的方框，就能一次複製多篇；每篇各產生一份獨立的提示詞（各自輸出一個 w?d?_extra.json），貼給 AI 即可。文章預設收合，點標題左邊的 ▶ 展開。</p>` : ''}</div>`;
  }
  ids.forEach(qid => {
    const x = dnArt(qid), ms = dnMarksOf(qid).filter(vis), nSel = dnPromptItems(qid).length, open = !!DN.artOpen[qid];
    if (f === 'done') { // 「詳解已寫回」：只單純列出單字，不提供勾選／提示詞／補齊／編輯
      h += `<section class="${card} p-4 mb-4"><div class="${open ? 'mb-2' : ''}">${dnOpenBtn(qid, open)}<button onclick="dnGoArt('${qid}')" class="font-bold text-sm text-indigo-600 dark:text-indigo-400 underline cursor-pointer">${esc(dnArtLabel(qid))}</button>${x && x.level ? ` ${lvBadge(x)}` : ''} <span class="text-xs text-slate-400 ml-1">${ms.length} 個</span></div>
        ${open ? `<div class="divide-y divide-slate-100 dark:divide-slate-800">${ms.map(m => `<div class="py-2 flex items-center gap-2"><span class="${dnChip} ${DNTC[m.type]}">${DNT[m.type]}</span><button onclick="vplay('${qid}', this.dataset.t, '', this.dataset.t)" data-t="${esc(m.text)}" class="min-w-0 flex-1 text-left text-sm font-bold break-words cursor-pointer hover:text-indigo-600" aria-label="發音">${esc(m.text)} <span class="text-slate-400 font-normal">🔊</span></button><button onclick="dnOpenExtra('${qid}',this.dataset.t)" data-t="${esc(m.text)}" class="${dnSm} shrink-0">詳解 ›</button></div>`).join('')}</div>` : ''}</section>`;
      return;
    }
    h += `<section class="${card} p-4 mb-4"><div class="flex flex-wrap items-center justify-between gap-2 ${open ? 'mb-2' : ''}"><div class="min-w-0">${dnOpenBtn(qid, open)}<input type="checkbox" ${DN.artSel[qid] && nSel ? 'checked' : ''} ${nSel ? '' : 'disabled'} onchange="dnToggleArt('${qid}',this.checked)" class="h-4 w-4 mr-2 align-middle cursor-pointer disabled:opacity-30" aria-label="選取這篇文章，一次複製多篇"><button onclick="dnGoArt('${qid}')" class="font-bold text-sm text-indigo-600 dark:text-indigo-400 underline cursor-pointer">${esc(dnArtLabel(qid))}</button>${x && x.level ? ` ${lvBadge(x)}` : ''} <span class="text-xs text-slate-400 ml-1">${ms.length} 個</span></div>
      <div class="flex flex-wrap gap-1.5"><button onclick="dnCopyArt('${qid}')" ${nSel ? '' : 'disabled'} class="${btn} ${dnPri} !py-1.5 text-xs disabled:opacity-40">複製 AI 提示詞（${nSel}${dnCapTag(nSel, dnNewMax())}）</button><button onclick="dnWdCopy(dnWdText([{qid:'${qid}',lines:dnPromptItems('${qid}').map(dnWdLine)}]))" ${nSel ? '' : 'disabled'} class="${btn} ${dnLine} !py-1.5 text-xs disabled:opacity-40">複製單字（${nSel}）</button></div></div>
      ${open ? `${dnFillRow(ms)}<div class="divide-y divide-slate-100 dark:divide-slate-800">${ms.map(m => {
        const mg = dnMerged(m);
        return `<div class="py-2 flex items-start gap-2"><input type="checkbox" ${dnIsPrimary(m) && dnChecked(m) ? 'checked' : ''} ${dnIsPrimary(m) ? '' : 'disabled'} onchange="dnToggleChk('${m.id}')" class="mt-1.5 h-4 w-4 shrink-0 ${dnIsPrimary(m) ? 'cursor-pointer' : 'opacity-30'}" aria-label="選取">
          <div class="min-w-0 flex-1"><div class="flex flex-wrap items-center gap-1.5"><span class="${dnChip} ${DNTC[m.type]}">${DNT[m.type]}</span><b class="text-sm break-words">${esc(m.text)}</b>${mg ? '<span class="text-[0.6875rem] text-emerald-600 dark:text-emerald-400 font-semibold">✔ 已寫回</span>' : ''}${m.own ? '<span class="text-[0.6875rem] text-sky-600 dark:text-sky-400">🔁 本篇複習用（不補詳解）</span>' : dnIsPrimary(m) ? '' : `<span class="text-[0.6875rem] text-sky-600 dark:text-sky-400">↔ 與 ${dnLabel(dnArt(dnPrimaryOf(m).qid))} 共用同一份</span>`}${mg && dnGapsOf(m).length ? `<span class="text-[0.6875rem] text-amber-600 dark:text-amber-400">缺：${dnGapsOf(m).map(k => dnFillKeys[k]).join('、')}</span>` : ''}</div>
          ${m.type !== 'sentence' ? `<p class="text-xs text-slate-500 mt-0.5 break-words">${esc(m.ctx)}</p>` : ''}${m.note ? `<p class="text-xs text-amber-700 dark:text-amber-300 mt-0.5 break-words">備註：${esc(m.note)}</p>` : ''}${dnWfRowBtn(m)}</div>
          <div class="flex flex-col gap-1 shrink-0">${mg ? `<button onclick="dnOpenExtra('${m.qid}',this.dataset.t)" data-t="${esc(m.text)}" class="${dnSm}">詳解</button>` : ''}${mg ? '' : `<button onclick="dnMarkMenu('${m.id}')" class="${dnSm}">✎</button>`}${mg && !m.own ? '' : `<button onclick="dnDelMark2('${m.id}')" class="text-xs text-rose-500 hover:underline cursor-pointer">刪除</button>`}</div></div>`;
      }).join('')}</div>
      <details class="mt-2"><summary class="text-xs text-slate-500 cursor-pointer">預覽提示詞</summary><textarea readonly rows="10" class="${dnInp} mt-2 font-mono text-xs">${esc(dnPrompt(qid))}</textarea></details>` : ''}</section>`;
  });
  main.innerHTML = h;
}
function dnExportMarks() {
  if (!dnMarks().length) { dnToast('沒有可匯出的入庫'); return; }
  dnDownload(`daily-marks-${dnStamp()}.json`, JSON.stringify({ app: 'toeic-daily-marks', v: 1, exported: Date.now(), marks: dnMarks() }, null, 2), 'application/json');
}
function dnImportMarks(input) {
  const f = input.files[0]; if (!f) return; const fr = new FileReader();
  fr.onload = () => {
    try {
      const j = JSON.parse(fr.result), arr = Array.isArray(j) ? j : j && j.marks;
      if (!Array.isArray(arr)) throw new Error('找不到 marks 陣列');
      let add = 0, upd = 0;
      arr.forEach(r => {
        if (!r || typeof r.id !== 'string' || typeof r.qid !== 'string' || !r.text) return;
        const n = { id: r.id, qid: r.qid, text: String(r.text), type: DNT[r.type] ? r.type : 'word', ctx: String(r.ctx || r.text), from: +r.from || 0, to: +r.to || 0, note: String(r.note || ''), ...(r.nw ? { nw: String(r.nw) } : {}), ...(r.own ? { own: true } : {}), ...(r.form ? { form: String(r.form) } : {}), ...(r.solo ? { solo: 1 } : {}), created: +r.created || Date.now(), updated: +r.updated || +r.created || Date.now() };
        const o = dnMarks().find(q => q.id === n.id) || dnMarks().find(q => q.qid === n.qid && dnKey(q.text) === dnKey(n.text));
        if (!o) { dnMarks().push(n); dnPvReset(); add++; } else if (n.updated > (o.updated || 0)) { n.id = o.id; Object.assign(o, n); if (!n.own) delete o.own; if (!n.form) delete o.form; if (!n.solo) delete o.solo; dnPvReset(); upd++; }
      });
      save(); dnToast(`匯入完成：新增 ${add}、更新 ${upd}`); render();
    } catch (e) { alert('匯入失敗：' + e.message); }
  };
  fr.readAsText(f, 'utf-8'); input.value = '';
}

/* ======================= 詳解頁 ======================= */
function dnOpenVocab(i) { const x = find(cur.w, cur.d); if (!x || !x.vocab[i]) return; const pd = cur.det; cur.det = { kind: 'vocab', i }; dnNav('detail', pd); }
function dnOpenPP(i) { // 常用句型（presentation_phrases）→ 詳解頁：沒有 extra_vocab 時先顯示句型卡的中文意思與用法
  const x = find(cur.w, cur.d), p = x && x.presentation_phrases && x.presentation_phrases[i]; if (!p) return;
  const pd = cur.det; cur.det = { kind: 'pp', i, text: p.phrase }; dnNav('detail', pd);
}
const dnPPOf = x => (Array.isArray(x && x.presentation_phrases) ? x.presentation_phrases : []).filter(p => p && typeof p.phrase === 'string' && p.phrase.trim());
const dnPPMissing = x => dnPPOf(x).filter(p => !dnFindExtraAny(x, p.phrase)); // 這篇還沒有詳解的句型
function dnPPMark(x, p) { // 句型 → 暫時的入庫項目（type=sentence、整句就是 text）；不存檔
  const now = Date.now();
  return { id: dnId('m'), qid: idOf(x), text: p.phrase, type: 'sentence', ctx: p.phrase, from: 0, to: 0, src: 'detail', head: '', note: '', created: now, updated: now };
}
function dnTempPromptPP(qid, pps) { // 句型：不入庫，直接產生提示詞（暫時掛上去、產生完就移除、不存檔）
  const x = dnArt(qid); if (!x) return '';
  const added = [], only = new Set();
  pps.forEach(p => { const had = dnMarks().some(m => m.qid === qid && dnKey(m.text) === dnKey(p.phrase)); if (!had) { const m = dnPPMark(x, p); dnMarks().push(m); added.push(m); } only.add(dnKey(p.phrase)); });
  try { return dnPrompt(qid, only, false); } finally { S.marks = dnMarks().filter(m => !added.includes(m)); }
}
function dnPPCopy(qid) { // 這篇所有「還沒有詳解」的句型 → 一份 AI 提示詞（超過每批上限會分批，連按換下一批）
  const x = dnArt(qid); if (!x) return;
  const ms = dnPPMissing(x); if (!ms.length) { dnToast('這篇的句型都已經有詳解'); return; }
  const b = dnBatchPick('pp:' + qid, ms.map(p => p.phrase).join('|'), ms.length), part = b.nb > 1 ? ms.slice(b.lo, b.hi) : ms;
  auCopy(dnTempPromptPP(qid, part)); dnToast(b.nb > 1 ? dnBatchMsg(b, part.length) : `已複製 ${part.length} 句句型的提示詞，貼給 AI`);
}
function dnAddFromPP(i) { // 句型沒有詳解時：一鍵入庫（之後到「📌 入庫彙整」產生提示詞）
  const x = find(cur.w, cur.d), p = x && x.presentation_phrases && x.presentation_phrases[i]; if (!p) return;
  if (dnMarks().some(m => m.qid === idOf(x) && dnKey(m.text) === dnKey(p.phrase))) { if (!dnAskStudy(p.phrase)) dnToast('已經入庫了'); return; }
  dnMarks().push(dnPPMark(x, p)); save(); dnToast('已入庫，可到「📌 入庫彙整」產生提示詞'); render();
}
function dnOpenExtra(qid, text) { const x = dnArt(qid); if (!x) return; if (cur.w != x.week || cur.d != x.day) { cur.w = x.week; cur.d = x.day; } const pd = cur.det; cur.det = { kind: 'extra', text }; dnNav('detail', pd); }
function dnAddFromVocab(i) { // 核心單字沒有詳解時：一鍵入庫（之後用提示詞請 AI 補）
  const x = find(cur.w, cur.d), v = x && x.vocab[i]; if (!v) return;
  const id = idOf(x), p = String(x.passage || '');
  if (dnMarks().some(m => m.qid === id && dnKey(m.text) === dnKey(v.word))) { if (!dnAskStudy(v.word)) dnToast('已經入庫了'); return; }
  const stem = /\s/.test(v.word) ? v.word : v.word.replace(/e$/i, ''), re = new RegExp('\\b' + stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[a-z]*', 'i'), mm = re.exec(p);
  const from = mm ? mm.index : 0, to = mm ? mm.index + v.word.length : 0, now = Date.now();
  dnMarks().push({ id: dnId('m'), qid: id, text: v.word, type: /\s/.test(v.word) ? 'phrase' : 'word', ctx: mm ? dnCtxOf(p, from, to, v.word) : v.word, from: mm ? from : 0, to: mm ? to : 0, note: '', created: now, updated: now });
  save(); dnToast('已入庫，可到「📌 入庫彙整」產生提示詞'); render();
}
function dnMarkVocab(x, v) { // 核心單字 → 入庫（已存在就回傳舊的）；不重繪、不存檔，呼叫端自己 save()
  const id = idOf(x), p = String(x.passage || ''), old = dnMarks().find(m => m.qid === id && dnKey(m.text) === dnKey(v.word));
  if (old) return old;
  const stem = /\s/.test(v.word) ? v.word : v.word.replace(/e$/i, ''), re = new RegExp('\\b' + stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[a-z]*', 'i'), mm = re.exec(p);
  const from = mm ? mm.index : 0, to = mm ? mm.index + v.word.length : 0, now = Date.now();
  const m = { id: dnId('m'), qid: id, text: v.word, type: /\s/.test(v.word) ? 'phrase' : 'word', ctx: mm ? dnCtxOf(p, from, to, v.word) : v.word, from: mm ? from : 0, to: mm ? to : 0, note: '', created: now, updated: now };
  dnMarks().push(m); return m;
}
const dnV = o => typeof o === 'string' ? esc(o) : (o && typeof o === 'object' ? Object.values(o).filter(v => v != null && v !== '').map(v => esc(v)).join(' · ') : esc(o == null ? '' : o));
const dnArr = v => Array.isArray(v) ? v : (v ? [v] : []);
function dnDetailData() {
  const x = find(cur.w, cur.d), d = cur.det || {}; if (!x) return null;
  let base = null, text;
  if (d.kind === 'vocab') { base = x.vocab[d.i]; if (!base) return null; text = base.word; }
  else if (d.kind === 'pp') { const p = (x.presentation_phrases || [])[d.i]; if (!p) return null; base = { zh: p.meaning, note: p.usage }; text = p.phrase; } // 句型卡：meaning／usage 當作還沒有詳解時的內容
  else text = d.text;
  const ex = dnFindExtraAny(x, text), src = ex ? dnExtraSrc(x, text) : null, m = dnMarksOf(idOf(x)).find(q => dnKey(q.text) === dnKey(text));
  const e = Object.assign({}, base || {}, ex || {}); e.text = text; e.at = (ex && (ex.text || ex.word)) || text; e.type = (ex && ex.type) || (d.kind === 'pp' ? 'sentence' : base ? (/\s/.test(text) ? 'phrase' : 'word') : (m && m.type) || 'word');
  return { x, e, base, ex, m, src, i: d.i, kind: d.kind };
}
function dnNoLab(ctx, text) { // 播文章 mp3 的句子：畫面不顯示開頭的說話者名稱（Traveler:）。只改顯示，資料、mp3 對應、評分都用原句；要學的字就在名稱裡時照舊顯示
  const c = String(ctx), k = dnClip(c, '_ctx'), s = k && k.cut ? c.slice(k.cut) : c, t = String(text).toLowerCase();
  return s !== c && c.toLowerCase().includes(t) && !s.toLowerCase().includes(t) ? c : s;
}
const dnNoLabZh = (ctx, text, zh) => (ctx && dnNoLab(ctx, text) !== String(ctx) ? String(zh).replace(/^[^：:，。！？\s]{1,10}[：:]\s*/, '') : zh); // 中文翻譯開頭的「旅客：」一起去掉
function dnHiCtx(ctx, text, x) { // 詳解頁「在文章裡」：本字黃底；傳入 x（所在文章）時，同一句裡本篇已入庫的片語另外畫紫色底線，點一下開該片語詳解
  const c = dnNoLab(ctx, text), lc = c.toLowerCase(), i = lc.indexOf(String(text).toLowerCase());
  const ph = x ? dnCtxPhrases(c, text, x) : [];
  const wf = i < 0 && typeof wfFindIn === 'function' ? wfFindIn(c, text) : null, main = i >= 0 ? { a: i, b: i + String(text).length } : wf ? { a: wf.i, b: wf.i + wf.w.length } : null; // 句子裡是變化形（left）：標那個字
  if (!ph.length) return main ? esc(c.slice(0, main.a)) + `<b class="bg-amber-100 dark:bg-amber-400/20 rounded">${esc(c.slice(main.a, main.b))}</b>` + esc(c.slice(main.b)) : esc(c);
  const cuts = new Set([0, c.length]); ph.forEach(p => { cuts.add(p.a); cuts.add(p.b); }); if (main) { cuts.add(main.a); cuts.add(main.b); }
  const pts = [...cuts].sort((a, b) => a - b); let out = '';
  for (let k = 0; k + 1 < pts.length; k++) {
    const s0 = pts[k], e0 = pts[k + 1]; if (s0 >= e0) continue;
    let h = esc(c.slice(s0, e0));
    if (main && main.a <= s0 && e0 <= main.b) h = `<b class="bg-amber-100 dark:bg-amber-400/20 rounded">${h}</b>`;
    const p = ph.find(q => q.a <= s0 && e0 <= q.b);
    if (p) h = `<span class="cursor-pointer rounded" style="border-bottom:2px solid #8b5cf6;background:rgba(167,139,250,.18)" title="片語已入庫：點一下看詳解" data-mid="${esc(p.id)}" data-qid="${esc(p.qid)}" data-pt="${esc(p.t)}" onclick="dnOpenPhraseEl(this)">${h}</span>`;
    out += h;
  }
  return out;
}
function dnCtxPhrases(ctx, text, x) { // 這句裡面、本篇已入庫的片語（入庫標註 type=phrase，或本篇詳解 extra_vocab 的片語）；不含本字自己；長的優先
  const lc = String(ctx).toLowerCase(), self = dnKey(text), seen = new Set(), out = [], qid = idOf(x);
  const add = (t, id) => { t = String(t || '').replace(/\s+/g, ' ').trim(); if (!t || !/\s/.test(t) || dnWordN(t) > 6) return; const k = dnKey(t); if (k === self || seen.has(k)) return; const i = lc.indexOf(t.toLowerCase()); if (i < 0) return; seen.add(k); out.push({ a: i, b: i + t.length, t, id: id || '', qid }); };
  dnMarksOf(qid).forEach(m => { if (m.type === 'phrase') add(m.text, m.id); });
  dnExtraOf(x).forEach(e => { if (e.type !== 'sentence' && e.type !== 'word') add(e.text || e.word, ''); });
  return out.sort((p, q) => (q.b - q.a) - (p.b - p.a));
}
function dnOpenPhraseEl(el) { const sel = window.getSelection(); if (sel && !sel.isCollapsed) return; if (el.dataset.mid) dnOpenMark(el.dataset.mid); else dnOpenExtra(el.dataset.qid, el.dataset.pt); }
const dnSpk = (x, e, suf, w, zh, pos) => `<button onclick="vplay('${idOf(x)}', this.dataset.t, '${suf}', this.dataset.w)" data-t="${esc(e.at || e.text)}" data-w="${esc(w)}"${zh ? ` data-zh="${esc(zh)}"` : ''}${pos ? ` data-pos="${esc(pos)}"` : ''} class="text-slate-400 hover:text-indigo-600 shrink-0" aria-label="發音">🔊</button>`;
const dnExHtml = o => o && o.en ? `<p>${esc(o.en)}</p>${o.zh ? `<p class="text-xs text-slate-500">${esc(o.zh)}</p>` : ''}` : '';
function dnLibMark(x, text) { // 字庫：沒有文章可以選字，直接用 TSL 單字建一筆入庫（沒有所在句）；已存在就回傳舊的
  const id = idOf(x), old = dnMarks().find(m => m.qid === id && dnKey(m.text) === dnKey(text)); if (old) return old;
  const now = Date.now(), m = { id: dnId('m'), qid: id, text, type: /\s/.test(text) ? 'phrase' : 'word', ctx: '', from: 0, to: 0, note: '', created: now, updated: now };
  dnMarks().push(m); return m;
}
function dnCopyOne() { // 詳解頁：只為這個字複製 AI 提示詞（核心單字會順便入庫，提示詞需要所在句）
  const D = dnDetailData(); if (!D) return;
  const fresh = !D.m && !D.base && isLib(D.x); if (fresh) D.m = dnLibMark(D.x, D.e.text); // 字庫的字：按下就順便入庫
  if (D.m) { csQuiet(save); auCopy(dnPrompt(idOf(D.x), new Set([dnKey(D.m.text)]))); }
  else if (D.kind === 'pp') auCopy(dnTempPromptPP(idOf(D.x), [(D.x.presentation_phrases || [])[D.i]]));
  else if (D.base) auCopy(dnTempPrompt(idOf(D.x), [D.base], false));
  else return;
  dnToast('已複製這個字的提示詞，貼給 AI');
  if (fresh) render();
}
/* 易混淆區最前面放「本字」：用詳解已有的例句（examples 第一句，沒有就用搭配的例句），播放沿用既有 mp3（_e1／_c1），不用另外錄；方便和下面的易混淆字一起比較 */
function dnCfSelfRow(xs, e, ex2, cols) {
  const own = e.at || e.text, i1 = ex2.findIndex(o => o && o.en), i2 = cols.findIndex(c => c && c.example && c.example.en);
  const pick = i1 >= 0 ? { o: ex2[i1], suf: '_e' + (i1 + 1) } : i2 >= 0 ? { o: cols[i2].example, suf: '_c' + (i2 + 1) } : null;
  return `<li class="rounded-lg bg-indigo-50 dark:bg-indigo-950/40 px-2 py-1.5"><div class="flex items-start gap-2">${dnSpk(xs, e, '', own)}<div><b>${esc(own)}</b> <span class="${dnChip} !bg-indigo-100 !text-indigo-800 dark:!bg-indigo-900 dark:!text-indigo-200">本字</span> <span class="text-slate-500">${e.ipa ? esc(e.ipa) : ''} ${e.pos ? `<i>${esc(e.pos)}</i>` : ''}</span>${e.zh ? `　${esc(e.zh)}` : ''}</div></div>${pick ? `<div class="flex items-start gap-2 mt-1 ml-6">${dnSpk(xs, e, pick.suf, pick.o.en)}<div><p>${dnHiCtx(pick.o.en, own)}</p>${pick.o.zh ? `<p class="text-xs text-slate-500">${esc(pick.o.zh)}</p>` : ''}</div></div>` : ''}</li>`;
}
/* ---------- 重整這個字的詳解（詳解頁按「⚑ 回報」→ 視窗裡的「🔧 重整…的詳解」）----------
   ⬇ 下載現有詳解：{ week, day, extra_vocab:[這一筆] }，格式和 AI 回傳的 w?d?_extra.json 完全一樣（week／day＝這個字的詳解目前放在哪一篇）。
   📋 複製重整提示詞：沿用「入庫彙整」那一份提示詞的全部規則，再附上「現有詳解」和你寫的問題；AI 回傳 w?d?_extra.json → json_merge_合併JSON.py 合併，
      同一個 text 會整筆取代舊的（全題庫同一個字只留一筆）。不需要改 json_merge_合併JSON.py。 */
function dnReviseCtx() { // → { s: 詳解所在那一篇, ex: 現有詳解, text, type, ctx }；這個字還沒有詳解 → null
  const D = dnDetailData(); if (!D || !D.ex || !D.src) return null;
  const s0 = D.src, ex = D.ex, text = String(ex.text || ex.word || D.e.text || '').trim(); if (!text) return null;
  const type = ex.type || D.e.type || (/\s/.test(text) ? 'phrase' : 'word');
  let ctx = '';
  if (type !== 'sentence' && !isLib(s0)) { const p = String(s0.passage || ''), i = p.toLowerCase().indexOf(text.toLowerCase()); if (i >= 0) ctx = dnCtxOf(p, i, i + text.length, text); }
  if (!ctx && type !== 'sentence' && D.m && D.m.ctx) ctx = D.m.ctx;
  return { s: s0, ex, text, type, ctx };
}
const dnReviseJson = C => JSON.stringify({ week: C.s.week, day: C.s.day, extra_vocab: [C.ex] }, null, 2);
function dnReviseDl() { // ⬇ 下載現有詳解
  const C = dnReviseCtx(); if (!C) return;
  const slug = C.text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'item';
  dnDownload(`w${C.s.week}d${C.s.day}_${slug}_current.json`, dnReviseJson(C), 'application/json');
  dnToast('已下載「' + C.text + '」現有詳解');
}
function dnReviseCopyJson() { const C = dnReviseCtx(); if (!C) return; auCopy(dnReviseJson(C)); dnToast('已複製現有詳解 JSON'); }
function dnRvReports(C, now) { // 這個字還沒處理的「單字／片語／句子詳解」回報；有任何回報（含題目回報）時，附上回報碼的寫法
  const K = typeof qzKey === 'function' ? qzKey : dnKey, ks = new Set([K(C.text), K((C.ex && C.ex.lemma) || C.text), dnKey(C.text)]), td = dnQrTodo(dnReports());
  const v = td.filter(r => r.kind === 'vocab' && r.ref && (ks.has(K(r.ref)) || ks.has(dnKey(r.ref)))), q = td.some(r => r.kind === 'quiz' && r.snap && ks.has(K(r.snap.w || '')));
  if (!v.length && !q) return [];
  return ['【這個字還沒處理的回報】', '- ' + dnRpDoneRule, ...v.map(r => '- 回報碼＝' + dnRpTok(r, now) + '｜' + String(r.note || '').replace(/\s+/g, ' ').trim() + (r.adminNote ? '｜先前的判斷：' + String(r.adminNote).replace(/\s+/g, ' ').trim() : '')), ''];
}
function dnRevisePrompt(note) {
  const C = dnReviseCtx(); if (!C) return '';
  const now = Date.now(), pe = typeof document !== 'undefined' ? document.getElementById('dn-rv-proper') : null, m = { id: '~rv', qid: idOf(C.s), text: C.text, type: C.type, ctx: C.ctx, from: 0, to: 0, note: '', created: now, updated: now, ...(pe ? { proper: pe.checked ? 1 : 0 } : {}) };
  const base = dnPrompt(idOf(C.s), new Set(), false, [{ m, fill: null }]); if (!base) return '';
  const block = [
    '【重整任務（這個字已經有詳解，但有問題，要重新整理）】',
    '- 上面的規則一律照用；但這次不是從零開始，而是「修正下面的現有詳解」。',
    '- 我發現的問題：' + (String(note || '').trim() || '（沒有特別指出；請依上面所有規則逐欄位檢查，找出錯誤、缺漏、程度不符或與規則不一致的地方並修正）'),
    '- 有問題的地方請修正或重寫；沒有問題的欄位請逐字原樣抄回，不要順便潤飾、改順序或改寫。',
    '- 【必填欄位缺漏要補】上面規則要求的必填欄位（zh、ipa、example、cefr、link、kind…）若現有詳解有缺漏，即使我上面的問題說明沒有提到，也一併補齊（補在原位置，不動順序），並在聊天裡說明；這不算「順便潤飾」。除此之外沒有問題的欄位仍要逐字原樣抄回。',
    '- 【順序鎖定（很重要）】音檔是依「陣列的第幾筆」命名的（collocations 的 _c1、_c2…，senses 的 _s1、_s2…，pos_uses、forms、family、derived、confusable、similar、examples 也一樣）。所以現有陣列裡每一筆的「位置」一律不可變動：不可插入、刪除、換位置、合併或拆開；要新增的搭配、意思、用法、例句，一律接在該陣列「最後面」（即使依多益常見度應該排前面也一樣；上面「依常見度排序」的規則在重整時不適用於已有的項目）。只有「那一筆本身有錯」才在原位置修改內容。若必須刪除或改順序才能改對，請不要動，在聊天裡說明原因，讓我自己處理。',
    '- 輸出「完整的一筆」（會用 text 整筆取代舊的，所以不能只寫改過的欄位）；text 必須與現有詳解的 text 完全相同。現有詳解裡的 nw_done、ex_done（待辦完成紀錄）與 usages（別篇的用法，每一筆）一併原樣保留，不可刪除或改寫；其他規則沒提到的欄位也一律原樣抄回。',
    '- 聊天裡用 2–5 行說明你改了哪些欄位、為什麼；檔案裡不要放說明文字。',
    '',
    ...dnRvReports(C, now),
    ...(typeof qzReviseLines === 'function' ? qzReviseLines(C, now) : []), // 這個字的測驗題與題目回報（quiz.js）；沒有就不加
    '【現有詳解（JSON）】',
    FENCE + 'json',
    JSON.stringify(C.ex, null, 2),
    FENCE
  ].join('\n');
  return base.replace('【輸出格式】', () => block + '\n\n【輸出格式】');
}
/* ---------- 這個字的其他維護（同一個回報視窗）：補齊缺漏、例句／搭配追加待辦 ---------- */
function dnWordMark(C) { const now = Date.now(); return { id: '~rv', qid: idOf(C.s), text: C.text, type: C.type, ctx: C.ctx, from: 0, to: 0, note: '', created: now, updated: now }; }
function dnWordGaps(C) { // 這個字目前缺哪些內容（連預設不勾選的「同字族例句」「易混淆分類」也算）
  const f = DN.fill, keep = { dex: f.dex, ckind: f.ckind };
  try { f.dex = true; f.ckind = true; return dnGapsOf(dnWordMark(C), true); } finally { f.dex = keep.dex; f.ckind = keep.ckind; }
}
function dnWordGapCopy() {
  const C = dnReviseCtx(); if (!C) return;
  const g = dnWordGaps(C); if (!g.length) { dnToast('這個字沒有缺漏的內容'); return; }
  const t = dnPrompt(idOf(C.s), new Set(), false, [{ m: dnWordMark(C), fill: g }]); if (!t) return;
  auCopy(t); dnToast('已複製補齊提示詞（' + g.length + ' 項），貼給 AI');
}
function dnWordExGroup(C) { // 例句／搭配追加待辦裡，屬於這個字的那一份（沒有 → null）
  const k = dnKey(C.text), g = exGroups().find(q => idOf(q.a) === idOf(C.s) && q.ents.has(k)) || exGroups().find(q => q.ents.has(k));
  return g ? Object.assign({}, g, { ents: new Map([[k, g.ents.get(k)]]) }) : null;
}
function dnWordExCopy() {
  const C = dnReviseCtx(); if (!C) return;
  const g = dnWordExGroup(C); if (!g) { dnToast('這個字沒有例句／搭配追加的待辦'); return; }
  auCopy(exPrompt(g, null)); dnToast('已複製這個字的例句／搭配追加提示詞，貼給 AI');
}
/* ---------- 重整時可勾選的「詳解欄位」：勾了就把對應的標準修正說明寫進提示詞（舊單字用）；f = [鍵, 標籤, 給 AI 的說明, 適用類型 w＝單字 p＝片語 s＝句子] ---------- */
const DN_FIX = [
  ['basic', '音標／詞性／中文／英文解說', 'ipa、pos、zh、en：檢查音標（美式、斜線包住）、詞性、中文意思、英文解說是否正確，程度是否符合（片語沒有 ipa、pos）；text 若是變化形（如 billed、updates），要有 lemma（原形）。單字的 zh、en 是總覽：先寫本篇用到的意思，再用「；」接同詞性其他常見意思（最多 3 個），並與 senses 的意思對應、順序一致；只有一個常見意思就只寫一個。', 'wp'],
  ['enzh', '英文解說翻譯 en_zh', 'en_zh：英文解說（en）的繁體中文翻譯。主欄位，以及 pos_uses、senses 的每一筆，只要有 en 就要有 en_zh：把 en 整句翻成通順的繁體中文，只放翻譯本身、不要加說明；en 本身只放英文，不要加括號或中文。缺的就在原位置補上，已經有而且正確的原樣保留。', 'wp'],
  ['pat', '句型模板 pattern', 'pattern：片語要有可重複使用的模板（可替換的部分用 V、N、時間 等標示，如 no later than + 時間）。', 'p'],
  ['note', '本篇用法 note', 'note：要用引號帶出「所在句」的英文原文，再說明這個字或片語在這句裡的作用、為什麼這樣用與語感，1–3 句；不要只寫中文概述。網頁把 note 和 grammar_note 合併顯示成同一塊「重點說明」（note 在最前面），所以兩處不可寫重複的內容：文法規則、搭配、考點放 grammar_note，note 不要再寫一次。', 'wp'],
  ['gram', '重點說明', 'grammar_note（重點說明）：不限文法，重新檢查發音、拼字、用法、搭配、文法、語域、考點、記法，挑出這個字最該記住的 1–4 點；每點先寫「【類別】一句結論。」，需要時才附例子（✓／✗ 各一行），用 \\n 分行、不同重點空一行；內容要正確、具體，不要整段重抄 confusable、collocations；網頁把 note 和 grammar_note 合併顯示成同一塊「重點說明」（note 在最前面），所以兩處不可寫重複的內容：note 已經寫的這裡不要再寫；缺漏就補寫，真的沒有值得記的才刪掉這個欄位。', 'wp'],
  ['cefr', '難度 cefr', 'cefr：檢查本字與 derived、family、confusable、similar、collocations 的每一筆是否都有 cefr，且符合這個字本身的實際難度（不是文章的程度）。', 'wp'],
  ['forms', '屈折 forms', 'forms：檢查屈折變化是否齊全（不規則變化一定要列）、每一筆都有 ipa 與真的用到該屈折形的例句；加字尾長出的字屬於 derived，不放 forms。', 'w'],
  ['col', '搭配 collocations', 'collocations：檢查是否都是自然、常用的搭配；每一筆都有 zh（含【語域】，字面推不出來的加【非直覺】說明）與 example；單字搭配要有 ipa。要新增的接在陣列最後面。', 'w'],
  ['ex', '例句 examples', 'examples：檢查例句是否貼近實際商務情境、8–15 字、不重複，且單字與片語的每句都有情境 tag；要新增的接在陣列最後面。', 'wps'],
  ['conf', '易混淆 confusable', 'confusable：每一筆都要有 zh、kind、example（單字另有 ipa、cefr）；依 spell／sound／meaning／root／zhsame／antonym 六類重新比對有沒有漏掉的字（含反義字；已標 related 相關字的原樣保留），漏的接在陣列最後面；usage 只在詞性或文法用法不同時才寫。', 'wp'],
  ['sim', '近義 similar', 'similar：每一筆都要有 zh、diff、example（單字另有 ipa、cefr）；不要和 confusable 重複；真的沒有就省略。', 'wp'],
  ['fam', '相關字／衍生字', 'family、derived：family 每一筆有 zh、ipa、example；derived 每一筆有 zh、ipa、link（記憶連結）與 example，只放同詞幹長出來的字，屈折變化不放這裡；要新增的接在陣列最後面。', 'w'],
  ['pos', '多詞性／多義', 'pos_uses、senses：檢查有沒有漏掉多益常見的其他詞性或意思；每一筆都有 pos、ipa、zh、en（英文解釋）、en_zh（en 的繁體中文翻譯）、example，本篇用到的那一筆標 in_passage；要新增的接在陣列最後面。', 'w'],
  ['szh', '整句翻譯', 'zh：整句繁體中文翻譯是否通順自然，指代（it、this、they）是否依文章判斷正確。', 's'],
  ['chunk', '意群斷句', 'chunks：3–8 個意群、每個 2–6 字，所有 en 依序接起來必須剛好等於整句，每一筆都有 zh。', 's'],
  ['struct', '句型結構／模板', 'structure、pattern：句型結構拆解是否正確；pattern 要是可重複使用的模板（可替換的部分用 V、N、時間 等標示）。', 's'],
  ['sgram', '文法重點', 'grammar：1–3 個這句真正值得學的文法點，每筆 point 與 explain 都要具體、可直接套用。', 's'],
  ['para', '同義改寫', 'paraphrase：1–2 句，意思與原句相同、換一種說法，不與 examples 重複。', 's'],
  ['kw', '重點字詞', 'key_words：2–5 個值得註記的字或片語；單字要有 ipa、pos、zh，片語只要 zh；w 用句中實際拼法。', 's'],
  ['snote', '語氣與用途 note', 'note：說明這句在文章裡的語氣與用途，1–2 句；沒有特別之處就省略。', 's']
];
/* 重點說明（欄位名仍是 grammar_note）分行顯示：每行一件事；【類別】開頭加粗；✓ 開頭＝正確（綠）、✗ 開頭＝錯誤（紅），其餘是規則說明。
   新資料由 AI 直接用換行分好；舊資料沒有換行時，自動在 ✓／✗ 前、句號「。」後分行（不改資料，只改顯示）。 */
function dnGramHtml(t) {
  const lines = String(t == null ? '' : t).replace(/\r/g, '').replace(/[，,；;]?[ \t]*([✓✗])/g, '\n$1').replace(/\n{2,}(?=[✓✗])/g, '\n').replace(/。(?=[^\n])/g, '。\n').split('\n');
  return lines.map(l => l.trim()).map((l, i, a) => {
    if (!l) return i && a[i - 1] ? '<div class="h-2"></div>' : '';
    const c = l[0] === '✓' ? 'text-emerald-700 dark:text-emerald-400 pl-3' : l[0] === '✗' ? 'text-rose-600 dark:text-rose-400 pl-3' : /^【[^】]*】/.test(l) ? 'font-semibold' : '';
    return `<div class="mt-1 ${c}">${esc(l.replace(/[，,；;]$/, ''))}</div>`;
  }).join('');
}
/* 詳解頁「重點說明」的收合：預設展開，記住上次的選擇（dailyGnOpen：'0'＝收合），換單字、重新整理都沿用 */
const dnGnOpen = () => { try { return localStorage.getItem('dailyGnOpen') !== '0'; } catch (e) { return true; } };
function dnGnFold(on) { try { localStorage.setItem('dailyGnOpen', on ? '1' : '0'); } catch (e) {} }
const dnFixOf = C => DN_FIX.filter(f => f[3].includes(String((C && C.type) || 'word')[0]));
const dnFixBox = C => `<p class="mt-2 text-xs font-semibold text-slate-600 dark:text-slate-300">勾選要特別檢查的欄位（不勾＝全面檢查）</p><div class="mt-1 flex flex-wrap gap-x-3 gap-y-1">${dnFixOf(C).map(f => `<label class="inline-flex items-center gap-1 text-xs cursor-pointer"><input type="checkbox" class="dn-fix" value="${f[0]}">${f[1]}</label>`).join('')}</div>`;
function dnFixPicked() { // 目前勾選的項目（沒有詳解可重整、或沒有勾 → []）
  const bx = document.getElementById('dn-rv'); if (!bx || bx.style.display === 'none') return []; // 維護區塊不在、或已因換了問題類型而收起 → 勾選不算
  const ks = [...document.querySelectorAll('input.dn-fix:checked')].map(e => e.value);
  return ks.length ? dnFixOf(dnReviseCtx()).filter(f => ks.includes(f[0])) : [];
}
function dnReviseCopy() {
  const typed = String((document.getElementById('dn-n') || {}).value || '').trim(), ps = dnFixPicked(); // dn-n＝回報視窗的「描述問題」
  const note = [typed, ps.length ? '請特別檢查並修正這幾個欄位（其他欄位沒有問題就逐字原樣抄回）：\n' + ps.map(f => '  ・' + f[2]).join('\n') : ''].filter(Boolean).join('\n');
  const t = dnRevisePrompt(note); if (!t) return;
  auCopy(t); dnToast('已複製重整提示詞（含現有詳解），貼給 AI');
}
/* ④ 新單字備註／「＋新增易混淆字」待補充：這個字已有詳解、但備註還沒被 AI 處理 → 在回報視窗就能直接複製只含這個字的 AI 提示詞（和「入庫彙整」的「🆕 新單字補充」同一份，不用再跑過去）。
   備註全都來自「＋新增易混淆字」時，提示詞自動走「只追加」模式（AI 只回新增的易混淆字）。 */
function dnWordNwGroup(C) {
  if (typeof nwSupGroups !== 'function' || typeof nwSupItems !== 'function') return null;
  const qid = idOf(C.s), k = dnKey(C.text), g = nwSupGroups().find(q => q.qid === qid), it = g && g.ents.get(k);
  return it ? { g, k, it } : null;
}
function dnWordNwCopy() {
  const C = dnReviseCtx(); if (!C) return;
  const G = dnWordNwGroup(C); if (!G) { dnToast('這個字沒有待補充的新單字備註'); return; }
  const its = nwSupItems({ a: G.g.a, qid: G.g.qid, ents: new Map([[G.k, G.it]]) }), t = dnPrompt(G.g.qid, new Set(), false, its); if (!t) return;
  auCopy(t); dnToast(G.it.ns.every(n => n.cf) ? '已複製「新增易混淆字」提示詞（只追加），貼給 AI' : '已複製這個字的新單字補充提示詞，貼給 AI');
}
function dnWordNwRow(C, b) {
  const G = dnWordNwGroup(C), box = body => `<div class="mt-3 pt-3 border-t border-indigo-200 dark:border-indigo-900"><p class="text-xs font-semibold text-slate-600 dark:text-slate-300">④ 新增易混淆字／新單字備註（這個字待補充的）</p>${body}</div>`;
  if (!G) return box('<p class="mt-1 text-xs text-slate-500 leading-relaxed">目前沒有待補充。在比較字詞區按「＋」新增、或把這個字加進「新單字」並寫備註後，這裡就能直接複製提示詞。</p>');
  const ns = G.it.ns, cf = ns.every(n => n.cf);
  return box(`<ul class="mt-1 space-y-0.5 text-xs text-slate-600 dark:text-slate-300">${ns.map(n => `<li>・${n.cf ? '<span class="' + dnChip + ' mr-1">易混淆</span>' : ''}${esc(String(n.note || '').trim().replace(/\s+/g, ' ').slice(0, 80))}</li>`).join('')}</ul><p class="mt-1 text-xs text-slate-500 leading-relaxed">待處理 ${ns.length} 則，提示詞只包含這個字${cf ? '（只追加：AI 只回新增的易混淆字）' : ''}。</p><div class="mt-2"><button onclick="dnWordNwCopy()" class="${b} ${dnPri} cursor-pointer">複製 AI 提示詞（${ns.length} 則）</button></div>`);
}
function dnWordMaintRows(C, b) { // ② 補齊缺漏　③ 例句／搭配追加（只複製這個字的）
  const gaps = dnWordGaps(C), g = dnWordExGroup(C), nEx = g ? g.ents.get(dnKey(C.text)).recs.length : 0;
  const row = (t, body) => `<div class="mt-3 pt-3 border-t border-indigo-200 dark:border-indigo-900"><p class="text-xs font-semibold text-slate-600 dark:text-slate-300">${t}</p>${body}</div>`;
  return row('② 補齊缺漏（只補沒有的欄位，其他原樣）', gaps.length
      ? `<p class="mt-1 text-xs text-slate-500 leading-relaxed">缺：${gaps.map(k => esc(dnFillKeys[k] || k)).join('、')}</p><div class="mt-2"><button onclick="dnWordGapCopy()" class="${b} ${dnPri} cursor-pointer">複製補齊提示詞（${gaps.length} 項）</button></div>`
      : `<p class="mt-1 text-xs text-emerald-700 dark:text-emerald-400">✔ 這個字沒有缺漏的內容</p>`)
    + row('③ 例句／搭配追加（詳解頁「＋ 例句」「＋ 搭配」的待辦）', nEx
      ? `<p class="mt-1 text-xs text-slate-500 leading-relaxed">待處理 ${nEx} 筆，提示詞只包含這個字。</p><div class="mt-2"><button onclick="dnWordExCopy()" class="${b} ${dnPri} cursor-pointer">複製追加提示詞（${nEx} 筆）</button></div>`
      : `<p class="mt-1 text-xs text-slate-500 leading-relaxed">目前沒有待辦。在詳解頁各用法後面按「＋ 例句」、常用搭配按「＋ 搭配」加入後，這裡就能複製。</p>`)
    + dnWordNwRow(C, b);
}
/* 詳解頁最下面：這個字的回報清單（測驗題的回報 kind＝quiz，加上位置填這個字的「單字／片語／句子詳解」回報）；可直接改狀態、編輯，不用跑去回報彙整 */
function dnWordReports(x, e) {
  const qid = idOf(x), K = typeof qzKey === 'function' ? qzKey : dnKey, ks = new Set([K(e.text || ''), K(e.lemma || e.text || ''), dnKey(e.text || '')]);
  const rs = dnReports().filter(r => r.qid === qid && ((r.kind === 'quiz' && r.snap && r.snap.w && ks.has(K(r.snap.w))) || (r.kind === 'vocab' && r.ref && (ks.has(K(r.ref)) || ks.has(dnKey(r.ref)))))).sort((a, b) => b.created - a.created);
  if (!rs.length) return '';
  const act = rs.filter(r => r.status === 'open' || r.status === 'fixing').length;
  const sb = (r, k) => `<button onclick="dnSetRs('${r.id}','${k}')" class="text-xs rounded-lg px-2 py-1 cursor-pointer ${r.status === k ? 'bg-indigo-600 text-white' : 'border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'}">${DRS[k]}</button>`;
  const card1 = r => { const sn = r.snap; return `<div class="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 mb-2 text-sm"><div class="flex flex-wrap items-center gap-1.5"><span class="${dnChip}">${esc(DRK[r.kind] || r.kind)}</span>${sn && sn.kind ? `<span class="${dnChip}">${esc(sn.kind)}</span>` : ''}${sn && (sn.org || sn.src) ? `<span class="${dnChip}">${sn.org === 'deep' ? '深入詳解題' : sn.org === 'computer' ? '電腦題' : (sn.org === 'ai' || sn.src === 'ai') ? 'AI 補寫題' : '程式自動題'}</span>` : ''}<span class="${dnChip} ${DRSC[r.status] || ''}">${esc(DRS[r.status] || r.status)}</span><span class="text-xs text-slate-400 ml-auto">${dnTime(r.created)}</span></div>
    <p class="mt-1.5 whitespace-pre-wrap break-words">${esc(r.note)}</p>${r.adminNote ? `<p class="text-xs mt-1 rounded bg-slate-100 dark:bg-slate-800 px-2 py-1 whitespace-pre-wrap break-words"><b>管理員：</b>${esc(r.adminNote)}</p>` : ''}
    ${sn && Array.isArray(sn.opts) ? `<details class="text-xs text-slate-500 mt-1"><summary class="cursor-pointer">當時的題目內容</summary><p class="mt-1">${esc(sn.q)}</p><ul class="mt-1 space-y-0.5">${sn.opts.map((o, i) => `<li>${'ABCD'[i]}. ${esc(o)}${dnHasAns(sn.ans, i) ? ' ✓ 正解' : ''}${dnHasAns(sn.sel, i) ? ' ←回報人選' : ''}</li>`).join('')}</ul></details>` : ''}
    <div class="flex flex-wrap gap-1.5 mt-2">${['open', 'fixing', 'fixed', 'wontfix'].map(k => sb(r, k)).join('')}${r.status === 'fixed' || r.status === 'wontfix' ? `<button onclick="dnReReport('${r.id}')" class="${dnSm} text-amber-700 dark:text-amber-300" title="處理過了、但還有地方需要更新：補一句說明，狀態回到待處理">↻ 再回報</button>` : ''}<button onclick="dnEditReport('${r.id}')" class="${dnSm} ml-auto">✎ 編輯</button></div></div>`; };
  return `<details class="mt-4 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20 p-3" ${act ? 'open' : ''}><summary class="cursor-pointer select-none text-sm font-semibold text-amber-800 dark:text-amber-300">⚑ 這個字的回報（${rs.length}${act ? `，待處理 ${act}` : '，都已處理'}）</summary><div class="mt-2">${rs.map(card1).join('')}<p class="text-[0.6875rem] text-slate-400">狀態改成「已修正」後，就不會再附進給 AI 的資料；改完還有要更新的，按「↻ 再回報」。完整清單在「⚑ 回報彙整」。</p></div></details>`;
}
function dnWordBankRows(C, b) { // ⑤ 請 AI 出這個字的題庫　⑥ 更新 AI 題庫（增量更新）；考點統計來自 quiz.js 的 qzCovStat（詳解考點清單 − 現有 AI 題 cov 的聯集）
  if (typeof qzCovHtml !== 'function' || typeof qzWordBankCopy !== 'function') return '';
  const row = (t, body) => `<div class="mt-3 pt-3 border-t border-indigo-200 dark:border-indigo-900"><p class="text-xs font-semibold text-slate-600 dark:text-slate-300">${t}</p>${body}</div>`;
  let st = ''; try { st = qzCovHtml(C); } catch (e) { console.error(e); }
  return row('⑤ 請 AI 出這個字的題庫（只新增，不動舊題）', `${st}<p class="mt-1 text-xs text-slate-500 leading-relaxed">提示詞含：這個字的完整詳解、所在文章全文、深入詳解、現有 AI 題、考點清單（AI 只能用清單裡的考點 ID 填 cov）。</p><div class="mt-2"><button onclick="qzWordBankCopy('new')" class="${b} ${dnPri} cursor-pointer">複製出題提示詞</button></div>`)
    + row('⑥ 更新 AI 題庫（增量更新）', `<p class="mt-1 text-xs text-slate-500 leading-relaxed">詳解增加或修改後使用：舊題仍正確就保留原 id；答案或考點實質改變才建新 id 並淘汰舊題；順便幫舊題補上 cov。作答紀錄以 id 為鍵，不會被清掉。</p><div class="mt-2"><button onclick="qzWordBankCopy('update')" class="${b} ${dnPri} cursor-pointer">複製更新提示詞</button></div><p class="mt-2 text-[0.6875rem] text-slate-400 leading-relaxed">AI 回傳存成 w?d?_quiz.json → json_merge_合併JSON.py 選「綜合測驗題」合併 → 重新整理網頁。</p>`);
}
function dnReviseBox() { // 放在「⚑ 回報問題」視窗裡（從詳解頁按回報、而且這個字已有詳解時才有）；上面「描述問題」的內容會一起寫進提示詞
  const C = dnReviseCtx(); if (!C) return '';
  const b = 'text-xs rounded-lg px-2.5 py-1';
  return `<details id="dn-rv" open class="rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50/50 dark:bg-indigo-950/20 p-3 mb-3"><summary class="cursor-pointer select-none text-sm font-semibold text-indigo-700 dark:text-indigo-300">🔧 維護「${esc(C.text)}」的詳解（複製這個字的 AI 提示詞）</summary>
    <p class="mt-2 text-xs font-semibold text-slate-600 dark:text-slate-300">① 重整（修正錯誤）</p>
    <p class="mt-1 text-xs text-slate-500 leading-relaxed">上面「描述問題」寫的內容，加上下面勾選的欄位，會一起放進提示詞；都沒有＝請 AI 全面檢查。這個視窗不用關，也可以同時送出回報。</p>${dnFixBox(C)}
    ${C.type !== 'sentence' ? `<label class="flex items-start gap-1.5 mt-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"><input type="checkbox" id="dn-rv-proper" ${C.ex && C.ex.proper ? 'checked' : ''} class="h-4 w-4 mt-0.5 shrink-0"><span>🌏 這是專有名詞（地名、人名、公司名）：用專有名詞模板重整，並刪掉用不到的欄位（forms、derived…）</span></label>` : ''}
    <div class="flex flex-wrap gap-2 mt-2"><button onclick="dnReviseCopy()" class="${b} ${dnPri} cursor-pointer">複製重整提示詞（含現有詳解）</button><button onclick="dnReviseDl()" class="${dnSm}">⬇ 下載現有詳解 JSON</button><button onclick="dnReviseCopyJson()" class="${dnSm}">複製現有詳解 JSON</button>${typeof qzWordQuizDl === 'function' ? `<button onclick="qzWordQuizDl()" class="${dnSm}">⬇ 這個字的測驗題</button>` : ''}</div>
    <p class="mt-2 text-[0.6875rem] text-slate-400 leading-relaxed">流程：複製提示詞 → 貼給 AI → AI 回傳 w${C.s.week}d${C.s.day}_extra.json → 放進 json_merge_合併JSON.py 所在資料夾合併（同一個字整筆取代舊的）。「下載」是把現在這筆存成同格式的檔案，可當附件給 AI 或備份。</p>
    ${dnWordMaintRows(C, b)}${dnWordBankRows(C, b)}</details>`;
}
/* 詳解頁「在文章裡」要顯示的所在句：入庫時存的 ctx 若沒有、或只是文章裡那一句的片段（例如只存「caught up」），改用文章裡這個字所在的完整一句。
   詳解頁（dnRenderDetail）與語音練習計分（pron.js 的 prDetailKeys）共用這一份，顯示的句子、🔊 的 mp3、評分的項目才會是同一句。 */
/* 這個字在這篇文章「原文」裡的位置；找不到（-1）＝這個字其實不在這篇文章裡。單字容許字尾變化（submit → submitted），片語須完整出現。 */
function dnInPassage(x, text) {
  const p = String((x && x.passage) || ''), t = String(text || '').trim(); if (!p || !t) return -1;
  if (/\s/.test(t)) return p.toLowerCase().indexOf(t.toLowerCase());
  const mm = new RegExp('\\b' + t.replace(/e$/i, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[a-z]*', 'i').exec(p);
  if (mm) return mm.index;
  const f = typeof wfFindIn === 'function' ? wfFindIn(p, t) : null; return f ? f.i : -1; // 文章裡只有變化形（leave → left）
}
const dnMkInArt = q => { const a = dnArt(q.qid); return !!a && q.src !== 'detail' && dnInPassage(a, q.text) >= 0; }; // 這筆入庫真的是從那篇文章選出來的
function dnFullCtx(x, text, m, T) {
  if (T === 'sentence') return m && m.ctx ? dnCleanUi(m.ctx) : (m && m.ctx);
  // 所在句一律從「這篇文章的原文」找：字不在文章裡就回傳空字串（從詳解頁入庫的字，存的 ctx 只是字本身或別處的例句，不能當成文章裡的句子）
  const p = String(x.passage || ''), lt = String(text).toLowerCase(), i0 = dnInPassage(x, text);
  if (i0 < 0) return '';
  const i = m && m.to > m.from && [lt, String(m.form || lt).toLowerCase()].includes(p.toLowerCase().slice(m.from, m.to)) ? m.from : i0;
  let full = dnCtxOf(p, i, i + String(text).length, text);
  if (full.length <= String(text).length) { // 切句函式沒有切到（回傳的只有字本身）→ 自己用標點切出這一句
    const a = Math.max(p.lastIndexOf('.', i - 1), p.lastIndexOf('?', i - 1), p.lastIndexOf('!', i - 1), p.lastIndexOf('\n', i - 1)) + 1, r = /[.!?]+(?=\s|$)|\n/.exec(p.slice(i)), b = r ? i + r.index + (r[0] === '\n' ? 0 : r[0].length) : p.length;
    full = p.slice(a, b).trim() || full;
  }
  return full;
}
function dnRenderDetail() {
  const D = dnDetailData();
  if (!D) { main.innerHTML = `<div class="${card} p-8 text-center text-sm text-slate-500">找不到這個項目。<br><button onclick="up()" class="nv nv-2 mt-4">← 返回</button></div>`; return; }
  const { x, e, ex, m, src } = D, xs = src || x, T = e.type, sec = (t, body) => body ? `<section class="${card} p-4 md:p-5 mb-3"><h3 class="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">${t}</h3>${body}</section>` : '';
  const ctx = dnFullCtx(x, e.text, m, T);
  const list = (arr, fn) => arr.length ? `<ul class="space-y-1.5 text-sm">${arr.map(fn).join('')}</ul>` : '';
  if (typeof exCtx === 'function') exCtx(ex); // 「＋ 例句」只在有真正詳解（extra_vocab）時顯示
  const ex2 = dnArr(e.examples).map(o => typeof o === 'string' ? { en: o } : o);
  // 標題下方的「意思卡」（單字）：只放詞性（名詞／動詞…），每個詞性一組「🔊🎙 中文＋英文解說＋例句」；資料不動，只改顯示。
  // 來源：主解釋（本篇用法，例句取同詞性的 pos_uses）→ pos_uses 裡其他詞性。多義（senses）不在這張卡，只在下方「多義」區塊。
  const posShown = new Set(); // 意思卡已經顯示的 pos_uses 筆數（下方「詞性」區塊只留沒顯示到的）
  const posCard = (() => {
    if (T !== 'word') return '';
    const NAMES = { n: '名詞', v: '動詞', vt: '及物動詞', vi: '不及物動詞', adj: '形容詞', adv: '副詞', prep: '介系詞', conj: '連接詞', pron: '代名詞', det: '限定詞', int: '感嘆詞', interj: '感嘆詞', aux: '助動詞', modal: '情態動詞' };
    const pk = p => String(p || '').toLowerCase().split(/[\/,、;；&]/)[0].replace(/[^a-z]/g, ''); // "n."／"N"／"n./v." 都歸到第一個詞性
    const ik = s => String(s || '').replace(/[\/\[\]\s]/g, ''), groups = new Map();
    const zn = s => String(s || '').replace(/\s+/g, '').toLowerCase();
    const add = (pos, ipa, row, zh, ws, w) => { const k = pk(pos); if (!groups.has(k)) groups.set(k, { k, pos: pos || '', ipa: ipa || '', ws: ws || '', w: w || '', zh: zh || '', rows: [], zhs: new Set() }); const g = groups.get(k); g.rows.push(row); if (zh) g.zhs.add(zn(zh)); };
    const row = (spk, body) => `<div class="flex items-start gap-1.5 mt-2.5">${spk}<div class="flex-1 min-w-0${spk ? ' pt-1.5' : ''}">${body}</div></div>`;
    const zhP = (t, uk) => t ? `<p class="text-base font-semibold leading-snug">${esc(t)}${uk || ''}</p>` : '';
    const enRow = (zh, en, suf, enZh, uk) => row(en ? dnSpk(xs, e, suf, en) : '', `${zhP(zh, uk)}${enZh ? `<p class="text-sm text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">${esc(enZh)}</p>` : ''}${en ? `<p class="text-sm text-slate-500 italic mt-0.5 leading-relaxed">${esc(en)}</p>` : ''}`);
    const all = dnArr(e.senses).map((o, i) => ({ o, i })).filter(r => r.o && typeof r.o === 'object' && r.o.zh);
    const mi = all.findIndex(r => r.o.in_passage), main0 = all.length ? all[mi >= 0 ? mi : 0] : null; // 主解釋＝本篇用到的那個意思；字庫沒有 in_passage 就視為第一筆
    // pos_uses：各詞性的例句與「＋ 例句」都放在這張卡裡（下面不再另開重複的「詞性」區塊）
    const pu = dnArr(e.pos_uses).map((o, i) => ({ o, i })).filter(r => r.o && typeof r.o === 'object' && r.o.zh && pk(r.o.pos));
    const puTail = r => EXC ? dnArr(r.o.extra_examples).filter(x => x && x.en).map((x, j) => row(dnSpk(xs, e, '_p' + (r.i + 1) + 'x' + (j + 1), x.en), `<div class="text-sm leading-relaxed">${dnExHtml(x)}</div>`)).join('') + exPendHtml(EXC.text, 'pos_uses', exKeyOf('pos_uses', r.o), '') + exPlusHtml('pos_uses', r.i, '') : '';
    const puRows = (r, full) => { // full＝中文＋英文解說＋例句；否則只放例句（中文與解說上面已經有了）
      posShown.add(r.i);
      const ex1 = r.o.example && r.o.example.en ? r.o.example : null;
      return (full ? enRow(r.o.zh, r.o.en, '_pe' + (r.i + 1), r.o.en_zh, ukChip(e, 'pos_uses', r.o)) : '') + (ex1 ? row(dnSpk(xs, e, '_p' + (r.i + 1), ex1.en), `<div class="text-sm leading-relaxed">${dnExHtml(ex1)}</div>`) : '') + puTail(r);
    };
    if (e.zh || e.en) {
      const mp = e.pos || (main0 && main0.o.pos), mk = pk(mp), cand = mk ? pu.filter(r => pk(r.o.pos) === mk) : [];
      const hit = cand.find(r => r.o.in_passage) || cand.find(r => zn(r.o.zh) === zn(e.zh)) || cand[0]; // 主解釋的例句＝同詞性的 pos_uses（優先本篇用法）
      add(mp, e.ipa, enRow(e.zh, e.en, '_en', e.en_zh) + (e.en2 ? enRow('', e.en2, '_en2') : '') + (hit ? puRows(hit, false) : ''), e.zh, hit ? '_pw' + (hit.i + 1) : '', hit ? (hit.o.w || e.lemma || e.text) : e.text);
    }
    pu.filter(r => !posShown.has(r.i)).forEach(r => {
      const g = groups.get(pk(r.o.pos));
      if (!g) add(r.o.pos, r.o.ipa, puRows(r, true), r.o.zh, '_pw' + (r.i + 1), r.o.w || e.lemma || e.text);
      else g.rows.push(puRows(r, !g.zhs.has(zn(r.o.zh)))); // 同詞性、不同中文意思才另列一行
    });
    if (!groups.size) return '';
    const showPr = new Set([...groups.values()].map(g => ik(g.ipa)).filter(Boolean)).size > 1; // 各詞性發音全都一樣就不顯示；只要有一個不同，每個詞性都顯示單字＋音標＋發音
    const body = [...groups.values()].map(g => `<div class="py-3 first:pt-0 last:pb-0"><div class="flex flex-wrap items-center gap-2">${showPr ? `${g.w ? dnSpk(xs, e, g.ws, g.w, g.zh, g.pos) : ''}${g.w ? `<b class="text-sm">${esc(g.w)}</b>` : ''}${g.ipa ? `<span class="text-sm text-slate-500">${esc(g.ipa)}</span>` : ''}` : ''}${g.pos ? `<span class="text-xs font-bold rounded-md px-2 py-0.5 bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">${esc(g.pos)}${NAMES[g.k] ? ` ${NAMES[g.k]}` : ''}</span>` : ''}</div>${g.rows.join('')}</div>`).join('');
    return `<div class="${card} p-4 md:p-5 mb-3 divide-y divide-dashed divide-slate-200 dark:divide-slate-700">${body}</div>`;
  })();
  let h = `<nav class="nv-row" aria-label="單字切換">${dnBackBtn()}${dnTrailBackBtn()}</nav><header class="mb-4 flex items-start justify-between gap-2"><div class="min-w-0"><div class="flex flex-wrap items-center gap-2"><span class="${dnChip} ${DNTC[T]}">${DNT[T]}</span><span class="text-xs text-slate-500">${isLib(x) ? 'TSL 字庫（通用詳解）' : `${wdLab(x)} ${esc(x.tag || '')}`}</span>${T === 'sentence' ? lvBadge(x) : (dnCefr(e).trim() || '<span class="text-[0.6875rem] text-slate-400" title="這個字還沒有自己的 CEFR 等級（到維護區請 AI 補評）">單字等級未標</span>')}${T === 'sentence' ? '' : ukHead(e)}</div>
    ${T === 'sentence' ? `<h2 class="dn-en text-lg leading-relaxed font-bold mt-2 break-words"><button onclick="vplay('${idOf(xs)}', this.dataset.w, '', this.dataset.w)" data-w="${esc(e.text)}" data-vq="${idOf(x)}" data-vw="${esc(e.text)}" class="text-slate-400 hover:text-indigo-600 text-xl align-middle" aria-label="發音">🔊</button><div>${esc(e.text)}${ex && typeof spBtn === 'function' ? spBtn(e) : ''}</div></h2>` : `<h2 class="text-2xl font-bold mt-2 break-words">${esc(e.text)} <button onclick="vplay('${idOf(xs)}', this.dataset.w, '', this.dataset.w)" data-w="${esc(e.text)}" data-vq="${idOf(x)}" data-vw="${esc(e.text)}" class="text-slate-400 hover:text-indigo-600 text-xl align-middle" aria-label="發音">🔊</button>${ex && typeof spBtn === 'function' ? spBtn(e) : ''}</h2>`}
    ${posCard ? (e.ipa ? `<p class="text-sm text-slate-500 mt-1">${esc(e.ipa)}</p>` : '') : `${e.ipa || e.pos ? `<p class="text-sm text-slate-500 mt-1">${esc(e.ipa || '')} ${e.pos ? `<i>${esc(e.pos)}</i>` : ''}</p>` : ''}
${e.zh ? `<p class="text-base font-semibold mt-2">${esc(e.zh)}</p>` : ''}${e.en_zh ? `<p class="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-snug">${esc(e.en_zh)}</p>` : ''}${e.en ? `<div class="dn-en text-sm text-slate-500 italic mt-1 leading-relaxed">${dnSpk(xs, e, '_en', e.en)}<div>${esc(e.en)}</div></div>` : ''}${e.en2 ? `<div class="dn-en text-sm text-slate-500 italic mt-1 leading-relaxed">${dnSpk(xs, e, '_en2', e.en2)}<div>${esc(e.en2)}</div></div>` : ''}`}</div></header>`;
  h += posCard;
  if (ex && typeof spBanner === 'function') h += spBanner(e);
  if (!ex) {
    h += `<div class="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-3 mb-3 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">這個項目還沒有補充詳解（${D.kind === 'pp' ? '目前只顯示句型卡的中文意思與用法' : D.base ? '目前只顯示核心單字卡的內容' : '待補'}）。${m ? '已在入庫，請到「📌 入庫彙整」複製 AI 提示詞，合併回 daily.json 後就會出現。' : isLib(x) ? '這個字還沒有出現在任何文章裡。按「複製 AI 提示詞」會順便把它加入入庫彙整；貼給 AI → 檔案存成 w0d1_extra.json → json_merge_合併JSON.py 合併 → 重新執行 Scan 腳本，這裡就會有通用詳解。' : '按下面的按鈕入庫，再到「📌 入庫彙整」產生 AI 提示詞。'}
      <div class="mt-2 flex flex-wrap gap-2">${(m || D.base || isLib(x)) ? `<button onclick="dnCopyOne()" class="text-xs rounded-lg px-2.5 py-1 ${dnPri} cursor-pointer">複製 AI 提示詞（這個字）</button>` : ''}${m ? `<button onclick="dnNav('marks')" class="${dnSm}">前往 📌 入庫彙整</button>` : D.base ? `<button onclick="${D.kind === 'pp' ? 'dnAddFromPP' : 'dnAddFromVocab'}(${D.i})" class="${dnSm}">＋ 入庫（請 AI 補詳解）</button>` : ''}</div></div>`;
  }
  if (ex && src && src !== x && !isLib(src)) h += `<p class="rounded-lg bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 text-xs px-3 py-2 mb-3">這個字已在 ${dnLabV(src)} 入庫並寫好詳解，這裡沿用同一份。「重點說明」最前面寫的是 ${dnLabV(src)} 那篇的用法。</p>`;
  const primaryHtml = ctx ? `<div class="flex items-start gap-2">${T === 'sentence' ? '' : `<button onclick="vplay('${idOf(x)}', this.dataset.t, '_ctx', this.dataset.w)" data-t="${esc(e.text)}" data-w="${esc(ctx)}" class="text-slate-400 hover:text-indigo-600 shrink-0" aria-label="發音">🔊</button>`}<div class="flex-1 min-w-0"><p class="text-sm leading-relaxed">${dnHiCtx(ctx, e.text, T === 'sentence' ? null : x)}</p>${T !== 'sentence' && e.ctx_zh ? `<p class="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">${esc(dnNoLabZh(ctx, e.text, e.ctx_zh))}</p>` : ''}</div></div>${T !== 'sentence' && dnCtxPhrases(ctx, e.text, x).length ? '<p class="mt-1.5 text-[0.6875rem] text-slate-400">紫色底線＝這一句裡本篇已入庫的片語，點一下看詳解</p>' : ''}` : '';
  { // 其他文章的用法：usages＝AI 依「新單字備註」寫回的各篇所在句＋解說；別篇已入庫、AI 還沒寫回的，先列所在句並標「待 AI 補解說」
    const uk = t => { const mm = /W(\d+)\D+(\d+)/i.exec(String(t || '')); return mm ? mm[1] + '-' + mm[2] : String(t || '').trim(); };
    const us = T === 'sentence' ? [] : dnArr(e.usages).filter(u => u && typeof u === 'object' && (u.zh || u.ctx));
    const done = new Set(us.map(u => uk(u.src))), owner = idOf(xs), kk = dnKey(e.text);
    const pend = T === 'sentence' ? [] : dnMarks().filter(q => q.type !== 'sentence' && dnKey(q.text) === kk && dnArt(q.qid) && !isLib(dnArt(q.qid)) && q.qid !== owner && dnMkInArt(q) && !done.has(uk(dnLabel(dnArt(q.qid)))));
    const row = (lab, a, ctx, zh, wait, px) => `<li class="border-l-2 border-indigo-300 dark:border-indigo-700 pl-3"><div class="flex flex-wrap items-center gap-1.5 mb-0.5">${a ? `<button onclick="dnGoArt('${idOf(a)}')" class="${dnChip} underline cursor-pointer">${esc(lab)}</button>` : `<span class="${dnChip}">${esc(lab)}</span>`}${a && idOf(a) === idOf(x) ? '<span class="text-[0.6875rem] text-slate-400">（本篇）</span>' : ''}${wait ? '<span class="text-[0.6875rem] font-semibold rounded px-1.5 py-0.5 bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">待 AI 補解說</span>' : ''}</div>${ctx ? `<div class="flex items-start gap-2"><button onclick="vplay('${idOf(x)}', this.dataset.t, '_ctx', this.dataset.w)" data-t="${esc(e.text)}" data-w="${esc(ctx)}" class="text-slate-400 hover:text-indigo-600 shrink-0" aria-label="發音">🔊</button><div class="flex-1 min-w-0"><p class="text-sm leading-relaxed">${dnHiCtx(ctx, e.text, px)}</p></div></div>` : ''}${zh ? `<p class="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed whitespace-pre-line">${esc(zh)}</p>` : ''}</li>`;
    // 「在文章裡」＝本篇那一句，接續其他文章的句子（同一區塊，不再另開「其他文章的用法」）：別篇入庫就自動接在後面；AI 補好的解說（usages）會顯示在該句下面
    const ck = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim(), seenC = new Set(ctx ? [ck(ctx)] : []);
    const ord = a => a ? a.week * 100 + a.day : 1e6;
    const others = us.map(u => { const mm = /W(\d+)\D+(\d+)/i.exec(String(u.src || '')), a = mm ? find(+mm[1], +mm[2]) : null; return { lab: a ? dnLabV(a) : String(u.src || '另一篇'), a, ctx: u.ctx, zh: u.zh, wait: false }; })
      .concat(pend.map(q => ({ lab: dnLabV(dnArt(q.qid)), a: dnArt(q.qid), ctx: q.ctx, zh: '', wait: true })))
      .filter(o => { const k = ck(o.ctx); if (k && seenC.has(k)) return false; if (k) seenC.add(k); return true; }) // 與前面重複的句子只留一次
      .sort((p, q) => ord(p.a) - ord(q.a));
    const rows = (ctx && others.length ? [row(dnLabV(x), x, ctx, T !== 'sentence' ? dnNoLabZh(ctx, e.text, e.ctx_zh || '') : '', false, x)] : []).concat(others.map(o => row(o.lab, o.a, o.ctx, o.zh, o.wait)));
    h += sec('在文章裡', others.length
      ? `<ul class="space-y-3">${rows.join('')}</ul>${T !== 'sentence' && ctx && dnCtxPhrases(ctx, e.text, x).length ? '<p class="mt-2 text-[0.6875rem] text-slate-400">紫色底線＝這一句裡本篇已入庫的片語，點一下看詳解</p>' : ''}`
      : primaryHtml); // 沒有任何句子時 sec 收到空字串 → 整個「在文章裡」區塊不顯示
  }
  // 單字、片語：note（用法）與 grammar_note（重點）合併成同一塊「重點說明」，資料仍是兩個欄位；標題寫明 note 是哪一篇的用法。句子維持「語氣與用途」
  const noteLab = isLib(xs) ? '常見用法' : xs === x ? '本篇用法' : dnLabV(xs) + ' 的用法';
  h += T === 'sentence' ? sec('語氣與用途', e.note ? `<p class="text-sm leading-relaxed whitespace-pre-line">${esc(e.note)}</p>` : '')
    : e.note || e.grammar_note ? `<details ${dnGnOpen() ? 'open' : ''} ontoggle="dnGnFold(this.open)" class="${card} mb-3 group"><summary class="cursor-pointer select-none list-none flex items-center gap-2 p-4 [&::-webkit-details-marker]:hidden"><span class="inline-block text-[0.625rem] text-slate-400 transition-transform group-open:rotate-90">▶</span><h3 class="text-xs font-bold text-slate-400 uppercase tracking-wider">重點說明</h3></summary><div class="px-4 pb-4 text-sm leading-relaxed">${e.note ? `<div class="font-semibold">【${esc(noteLab)}】</div><p class="whitespace-pre-line">${esc(e.note)}</p>` : ''}${e.grammar_note ? `<div class="${e.note ? 'mt-3' : ''}">${dnGramHtml(e.grammar_note)}</div>` : ''}</div></details>` : '';
  const chs = dnArr(e.chunks).filter(c => c && typeof c === 'object' && c.en);
  h += sec('意群斷句', chs.length ? `<p class="text-sm font-semibold mb-2 leading-relaxed">${chs.map(c => esc(c.en)).join(' <span class="text-slate-400">/</span> ')}</p>${list(chs, c => `<li><b>${esc(c.en)}</b>${c.zh ? `　${esc(c.zh)}` : ''}</li>`)}` : '');
  h += sec('句型結構', e.structure ? `<p class="text-sm leading-relaxed whitespace-pre-line">${esc(e.structure)}</p>` : '');
  h += sec('句型', e.pattern ? `<p class="text-sm font-semibold">${esc(e.pattern)}</p>` : '');
  h += sec('文法重點', list(dnArr(e.grammar), o => typeof o === 'string' ? `<li>${esc(o)}</li>` : `<li><b>${esc(o.point || '')}</b>${o.explain ? `　${esc(o.explain)}` : ''}</li>`));
  const inP = o => o.in_passage ? ` <span class="text-[0.6875rem] font-semibold rounded px-1.5 py-0.5 bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">本篇用法</span>` : '';
  const lem = e.lemma && String(e.lemma).trim().toLowerCase() !== String(e.text).trim().toLowerCase() ? String(e.lemma).trim() : '';
  h += sec('原形', lem ? `<p class="text-sm flex items-center gap-2">${dnSpk(xs, e, '_lm', lem)}<b>${esc(lem)}</b><span class="text-slate-500">　${esc(e.text)} 是 ${esc(lem)} 的變化形；下面的詞性、多義、同字族都以 ${esc(lem)} 為準</span></p>` : '');
  const posRest = dnArr(e.pos_uses).map((o, i) => ({ o, i })).filter(r => !posShown.has(r.i)); // 意思卡已顯示的詞性不再重複；缺 zh／pos 的才留在這裡
  h += sec('詞性（Parts of Speech）', list(posRest, ({ o, i }) => typeof o === 'string' ? `<li>${esc(o)}</li>` : `<li><div class="flex items-start gap-2">${dnSpk(xs, e, '_pw' + (i + 1), o.w || e.lemma || e.text, o.zh, o.pos)}<div><div class="flex flex-wrap items-center gap-x-1.5"><b>${esc(o.w || e.lemma || e.text)}</b><span class="${dnChip}">${esc(o.pos || '')}</span> <span class="text-slate-500">${o.ipa ? esc(o.ipa) : ''}</span>　<b>${esc(o.zh || '')}</b>${ukChip(e, 'pos_uses', o)}${inP(o)}</div>${o.en_zh ? `<p class="text-xs text-slate-600 dark:text-slate-300 mt-0.5">${esc(o.en_zh)}</p>` : ''}${o.en ? `<div class="dn-en text-xs text-slate-500 italic mt-0.5">${dnSpk(xs, e, '_pe' + (i + 1), o.en)}<div>${esc(o.en)}</div></div>` : ''}</div></div>${o.example && o.example.en ? `<div class="flex items-start gap-2 mt-1">${dnSpk(xs, e, '_p' + (i + 1), o.example.en)}<div>${dnExHtml(o.example)}</div></div>` : ''}${exTail(xs, e, 'pos_uses', i, o)}</li>`));
  // 多義：各意思發音全都和主字一樣時，不重複顯示單字／音標／🔊；有任何一個不同（或 text 是變化形）才每筆都顯示
  const senseShowW = !!(e.lemma && e.lemma !== e.text) || new Set([e.ipa, ...dnArr(e.senses).map(o => o && o.ipa)].map(v => String(v || '').replace(/[\/\s.]/g, '')).filter(Boolean)).size > 1;
  h += sec('多義（Multiple Meanings）', list(dnArr(e.senses), (o, i) => typeof o === 'string' ? `<li>${esc(o)}</li>` : `<li><div class="flex items-start gap-2">${senseShowW ? dnSpk(xs, e, '_sw' + (i + 1), e.lemma || e.text, o.zh, o.pos) : ''}<div><div class="flex flex-wrap items-center gap-x-1.5">${senseShowW ? `<b>${esc(e.lemma || e.text)}</b>${o.ipa ? ` <span class="text-slate-500">${esc(o.ipa)}</span>` : ''}` : ''}<span class="${dnChip}">${esc(o.pos || '')}</span>　<b>${esc(o.zh || '')}</b>${ukChip(e, 'senses', o)}${inP(o)}</div>${o.en_zh ? `<p class="text-xs text-slate-600 dark:text-slate-300 mt-0.5">${esc(o.en_zh)}</p>` : ''}${o.en ? `<div class="dn-en text-xs text-slate-500 italic mt-0.5">${dnSpk(xs, e, '_se' + (i + 1), o.en)}<div>${esc(o.en)}</div></div>` : ''}${o.distinguish ? `<p class="text-xs text-slate-500 mt-0.5">${esc(o.distinguish)}</p>` : ''}</div></div>${o.example && o.example.en ? `<div class="flex items-start gap-2 mt-1">${dnSpk(xs, e, '_s' + (i + 1), o.example.en)}<div>${dnExHtml(o.example)}</div></div>` : ''}${exTail(xs, e, 'senses', i, o)}</li>`));
  h += sec('屈折變化（Inflections）', list(dnArr(e.forms), (o, i) => typeof o === 'string' ? `<li>${esc(o)}</li>` : `<li><div class="flex items-start gap-2">${o.w ? dnSpk(xs, e, '_f' + (i + 1), o.w, o.zh) : ''}<div><b>${esc(o.w || '')}</b>${o.label ? ` <span class="${dnChip}">${esc(o.label)}</span>` : ''} <span class="text-slate-500">${o.ipa ? esc(o.ipa) : ''} ${o.pos ? `<i>${esc(o.pos)}</i>` : ''}</span>${o.zh ? `　${esc(o.zh)}` : ''}${ukChip(e, 'forms', o)}</div></div>${o.example && o.example.en ? `<div class="flex items-start gap-2 mt-1 ml-6">${dnSpk(xs, e, '_fx' + (i + 1), o.example.en)}<div>${dnExHtml(o.example)}</div></div>` : ''}${exTail(xs, e, 'forms', i, o)}</li>`));
  h += sec('同字族（Word Family）', list(dnArr(e.derived), (o, i) => typeof o === 'string' ? `<li>${esc(o)}</li>` : `<li><div class="flex items-start gap-2">${o.w ? dnSpk(xs, e, '_d' + (i + 1), o.w, o.zh) : ''}<div><b>${esc(o.w || '')}</b>${dnCefr(o)} <span class="text-slate-500">${o.ipa ? esc(o.ipa) : ''} ${o.pos ? `<i>${esc(o.pos)}</i>` : ''}</span>${o.zh ? `　${esc(o.zh)}` : ''}${ukChip(e, 'derived', o)}${o.link ? `<p class="text-xs text-slate-500 mt-0.5">${esc(o.link)}</p>` : ''}</div></div>${o.example && o.example.en ? `<div class="flex items-start gap-2 mt-1 ml-6">${dnSpk(xs, e, '_dx' + (i + 1), o.example.en)}<div>${dnExHtml(o.example)}</div></div>` : ''}${exTail(xs, e, 'derived', i, o)}</li>`));
  const cols = dnArr(e.collocations);
  h += sec('常用搭配', (cols.length ? `<ul class="space-y-1.5 text-sm">${cols.map((c, i) => { const ph = typeof c === 'string' ? c : (c.phrase || c.p || ''); return `<li class="flex items-start gap-2">${ph ? dnSpk(xs, e, '_cp' + (i + 1), ph, c && c.zh) : ''}<div><b>${esc(ph)}</b>${dnCefr(c)}${c && c.ipa ? ` <span class="text-slate-500">${esc(c.ipa)}</span>` : ''}${c && c.zh ? `　${esc(c.zh)}` : ''}${ukChip(e, 'collocations', c)}</div></li>`; }).join('')}</ul>` : (dnArr(e.col).length ? `<p class="text-sm">${dnArr(e.col).map(esc).join('；')}</p>` : '')) + exColPlus());
  const exAll = ex2.map((o, i) => ({ o, suf: '_e' + (i + 1), tag: o.tag || (o.added ? '新增' : '') })).concat(cols.map((c, i) => ({ o: c && c.example, suf: '_c' + (i + 1), tag: '常用搭配', hi: c && (c.phrase || c.p), ci: i, c })).filter(r => r.o && r.o.en)); // 搭配的例句併入例句區，標「常用搭配」
  h += sec('同義改寫', (l => l ? l + exSecPlus('paraphrase') : '')(list(dnArr(e.paraphrase), (o, i) => typeof o === 'string' ? `<li>${esc(o)}</li>` : (o && o.en ? `<li class="flex items-start gap-2">${dnSpk(xs, e, '_pr' + (i + 1), o.en)}<div>${dnExHtml(o)}</div></li>` : ''))));
  h += sec(T === 'sentence' ? '同句型例句' : '例句', list(exAll, r => `<li class="flex items-start gap-2">${dnSpk(xs, e, r.suf, r.o.en || '')}<div><p>${r.hi ? dnHiCtx(r.o.en, r.hi) : esc(r.o.en || '')}</p>${r.tag || r.o.zh ? `<p class="text-xs text-slate-500">${r.tag ? `<span class="${r.tag === '常用搭配' ? 'text-[0.6875rem] font-semibold rounded px-1.5 py-0.5 ' + DNTC.phrase : dnChip} mr-1.5 align-middle">${esc(r.tag)}</span>` : ''}${esc(r.o.zh || '')}</p>` : ''}${r.ci != null ? exRows(xs, e, 'collocations', r.ci, r.c) : ''}</div></li>`) + exSecPlus('examples'));
  h += sec('句中值得注意的字', list(dnArr(e.key_words), (o, i) => dnKwHtml(x, xs, e, o, i)));
  h += dnCmpHtml(xs, e, sec, exTail, ex2, cols); // 易混淆／近義片語／相關字 → 依分類顯示（cmpview.js）
  h += typeof gpBar === 'function' ? gpBar(e) : '';
  h += `<div class="flex flex-wrap items-center gap-2 mt-4"><button onclick="up()" class="nv nv-2">← 返回</button>${dnRpBtn(idOf(x), '', 'vocab')}${ex ? `<button onclick="dnOpenAudioFix()" class="${dnSm}">🔧 音檔修復</button>` : ''}</div>${dnWordReports(x, e)}`;
  main.innerHTML = `<div id="detail-text">${h}</div><p class="mt-3 text-[0.6875rem] text-slate-400">💡 選取例句或說明裡的英文字、片語或句子，下方會跳出「＋ 入庫」；入庫的字不分週次，全域共用。圈選例句可以按「☆ 收藏例句」，收進「★ 生詞本」裡的「例句本」。</p>`;
  snMark();
}


/* ======================= 📚 單字總覽（學習用：只看、不管理）=======================
   資料來源：各篇 extra_vocab（已寫回詳解）＋ 入庫清單中還沒有詳解的項目（待補）。同一個字全題庫只算一筆。
   分頁：單字｜多義單字（senses 或 pos_uses 至少 2 筆）｜片語｜句子｜深入詳解（deep.js 的 word_deep.json）｜待補詳解
   單字、片語、多義單字：A–Z；句子：依文章或依句型模板（pattern）；待補：依文章。 */
DN.bk = { tab: 'word', q: '', sm: 'art', dm: 'word', open: {} }; // open：A–Z 各字母區塊的展開狀態（預設全部收合）
function dnBankItems(core) { // core＝true：再把「文章核心多益單字裡還沒有詳解、也還沒入庫」的字併進待補詳解
  const map = new Map();
  dnArts().forEach(a => dnExtraOf(a).forEach(e => {
    const t = String(e.text || e.word || '').trim(); if (!t) return;
    const k = dnKey(t); if (map.has(k)) return;
    map.set(k, { text: t, e, qid: idOf(a), merged: true, type: e.type || (/\s/.test(t) ? 'phrase' : 'word'), mark: null });
  }));
  dnMarks().filter(dnIsPrimary).forEach(m => {
    const k = dnKey(m.text); if (map.has(k) || !dnArt(m.qid)) return;
    map.set(k, { text: m.text, e: null, qid: m.qid, merged: false, type: m.type || 'word', mark: m });
  });
  if (core) dnArts().forEach(a => (a.vocab || []).forEach((v, i) => { // 核心單字：沒有詳解的也列進來（單字／片語分頁顯示卡片上的基本資料，待補詳解分頁顯示提示詞按鈕）
    const t = String((v && v.word) || '').trim(), k = dnKey(t); if (!t || map.has(k)) return;
    map.set(k, { text: t, e: null, qid: idOf(a), merged: false, type: /\s/.test(t) ? 'phrase' : 'word', mark: null, core: true, base: v, w: a.week, d: a.day, i });
  }));
  return Array.from(map.values());
}
const dnBankKind = it => it.type === 'sentence' ? 'sent' : it.type === 'phrase' ? 'phrase' : 'word';
function dnMulti(e) { // 多義（同詞性不同意思）與多詞性
  const f = a => dnArr(a).filter(o => o && typeof o === 'object');
  const se = f(e && e.senses), us = f(e && e.pos_uses);
  return { se, us, multi: se.length >= 2 || us.length >= 2 };
}
function dnBankTab(it, tab) {
  const k = dnBankKind(it);
  if (tab === 'todo') return !it.merged;
  if (!it.merged) return !!it.core && ((tab === 'word' && k === 'word') || (tab === 'phrase' && k === 'phrase')); // 核心單字即使沒有詳解，也列在單字／片語分頁
  if (tab === 'word') return k === 'word';
  if (tab === 'uk') return k !== 'sent' && !!ukLevel(it.e);
  if (tab === 'multi') return k === 'word' && dnMulti(it.e).multi;
  if (tab === 'phrase') return k === 'phrase';
  return k === 'sent';
}
function dnBankHay(it) {
  const e = it.e || it.base || {}, m = dnMulti(it.e);
  return [it.text, e.zh, e.pattern, it.mark && it.mark.ctx, it.mark && it.mark.note].concat(m.se.map(o => o.zh), m.us.map(o => o.zh)).filter(Boolean).join(' ').toLowerCase();
}
function dnBankRow(it) {
  const e = it.e || {}, k = dnBankKind(it), mu = dnMulti(e), T = esc(it.text), tag = 'text-[0.6875rem] font-semibold rounded px-1.5 py-0.5 bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300';
  const spk = `<button onclick="vplay('${it.qid}', this.dataset.t, '', this.dataset.t)" data-t="${T}" data-vq="${it.qid}" data-vw="${T}" class="text-slate-400 hover:text-indigo-600 shrink-0 mt-0.5" aria-label="發音">🔊</button>`;
  let body;
  if (!it.merged && it.core && DN.bk.tab !== 'todo') { // 單字／片語分頁裡「還沒有詳解的核心單字」：顯示卡片上的基本資料，點開看核心單字卡
    const b = it.base || {};
    body = `<div class="min-w-0 flex-1 cursor-pointer" onclick="tslOpen(${it.w},${it.d},${it.i})"><div class="flex flex-wrap items-baseline gap-x-1.5"><b class="text-sm break-words">${T}</b>${b.ipa ? `<span class="text-xs text-slate-500">${esc(b.ipa)}</span>` : ''}${b.pos ? `<i class="text-xs text-slate-500">${esc(b.pos)}</i>` : ''}${b.zh ? `<span class="text-sm">${esc(b.zh)}</span>` : ''}<span class="${dnChip}">核心單字</span><span class="${tag}">待補詳解</span></div></div>`;
  } else if (!it.merged) {
    const m = it.mark || {};
    body = `<div class="min-w-0 flex-1"><div class="flex flex-wrap items-center gap-1.5"><span class="${dnChip} ${DNTC[it.type] || DNTC.word}">${DNT[it.type] || '單字'}</span><b class="text-sm break-words">${T}</b>${it.core ? '<span class="' + dnChip + '">核心單字</span>' : ''}</div>${it.type !== 'sentence' && m.ctx ? `<p class="text-xs text-slate-500 mt-0.5 break-words">${esc(m.ctx)}</p>` : ''}${m.note ? `<p class="text-xs text-amber-700 dark:text-amber-300 mt-0.5 break-words">備註：${esc(m.note)}</p>` : ''}</div><button onclick="dnBankCopy('${it.qid}', this.dataset.t, this)" data-t="${T}" class="${btn} ${dnLine} !py-1 !px-2 text-xs shrink-0">複製提示詞</button>`;
  } else if (k === 'sent') {
    body = `<div class="min-w-0 flex-1 cursor-pointer" onclick="dnBankOpen(this)" data-q="${it.qid}" data-t="${T}"><p class="text-sm leading-relaxed">${T}</p>${e.zh ? `<p class="text-xs text-slate-500 mt-0.5">${esc(e.zh)}</p>` : ''}${e.pattern && DN.bk.sm !== 'pat' ? `<p class="text-xs text-indigo-600 dark:text-indigo-400 mt-0.5">🧩 ${esc(e.pattern)}</p>` : ''}</div>`;
  } else {
    const chips = k === 'word' ? `${mu.se.length >= 2 ? `<span class="${tag}">多義</span>` : ''}${mu.us.length >= 2 ? `<span class="${tag}">多詞性</span>` : ''}` : '', uk = ukLevel(e);
    const lines = DN.bk.tab === 'multi' ? `${mu.us.length >= 2 ? `<p class="text-xs text-slate-600 dark:text-slate-300 mt-1"><b>詞性</b>　${mu.us.map(o => `${o.pos ? `<i>${esc(o.pos)}</i> ` : ''}${esc(o.zh || '')}`).join('；')}</p>` : ''}${mu.se.length >= 2 ? `<p class="text-xs text-slate-600 dark:text-slate-300 mt-1"><b>意思</b>　${mu.se.map(o => `${o.pos ? `<i>${esc(o.pos)}</i> ` : ''}${esc(o.zh || '')}`).join('；')}</p>` : ''}` : '';
    body = `<div class="min-w-0 flex-1 cursor-pointer" onclick="dnBankOpen(this)" data-q="${it.qid}" data-t="${T}"><div class="flex flex-wrap items-baseline gap-x-1.5"><b class="text-sm break-words">${T}</b>${e.ipa ? `<span class="text-xs text-slate-500">${esc(e.ipa)}</span>` : ''}${k === 'word' && e.pos ? `<i class="text-xs text-slate-500">${esc(e.pos)}</i>` : ''}${e.zh ? `<span class="text-sm">${esc(e.zh)}</span>` : ''}${chips}${ukBadge(uk)}</div>${uk === 'part' && DN.bk.tab === 'uk' && ukMeans(e).length ? `<p class="text-xs text-slate-500 mt-0.5">英式的意思：${esc(ukMeans(e).join('、'))}</p>` : ''}${lines}</div>`;
  }
  return `<div class="py-2 flex items-start gap-2">${spk}${body}${it.merged || (it.core && DN.bk.tab !== 'todo') ? '<span class="text-slate-300 dark:text-slate-600 shrink-0 mt-0.5">›</span>' : ''}</div>`;
}
const dnBankArtOrder = (a, b) => { const A = dnArt(a.qid), B = dnArt(b.qid); return A && B ? artCmp2(A, B) : 0; };
function dnBankFold(key, on) { if (!DN.bk.q) DN.bk.open[key] = !!on; } // 搜尋中是強制展開，不記錄
function dnBankGroup(title, rows, id, fold) {
  const body = `<div class="divide-y divide-slate-100 dark:divide-slate-800">${rows.map(dnBankRow).join('')}</div>`;
  if (fold) { // 可收合（A–Z）：預設收合；搜尋時自動展開，才看得到結果
    const key = DN.bk.tab + ':' + fold, op = !!DN.bk.q || !!DN.bk.open[key];
    return `<details ${id ? `id="${id}"` : ''} ${op ? 'open' : ''} ontoggle="dnBankFold('${key}',this.open)" class="${card} p-3 mb-3 scroll-mt-20 group"><summary class="cursor-pointer select-none list-none flex items-center gap-2 text-sm font-bold [&::-webkit-details-marker]:hidden"><span class="inline-block text-[0.625rem] text-slate-400 transition-transform group-open:rotate-90">▶</span><span>${title}</span><span class="text-xs font-normal text-slate-400">${rows.length}</span></summary><div class="mt-1">${body}</div></details>`;
  }
  return `<section class="${card} p-3 mb-3"><h3 ${id ? `id="${id}"` : ''} class="text-sm font-bold mb-1 scroll-mt-20">${title} <span class="text-xs font-normal text-slate-400">${rows.length}</span></h3><div class="divide-y divide-slate-100 dark:divide-slate-800">${rows.map(dnBankRow).join('')}</div></section>`;
}
/* ---------- 「深入詳解」分頁：依單字（A–Z，每個字下面列出它有的深入詳解）／依主題（每一篇一張卡，列出綁定的單字）---------- */
function dnDeepWords(all) { // 有深入詳解的單字，全部只算一次；it＝這個字在總覽裡的資料（沒有就是只出現在深入詳解裡）
  const items = new Map((all || dnBankItems(true)).map(it => [dnKey(it.text), it])), map = new Map();
  (typeof dpAll === 'function' ? dpAll() : []).forEach(r => r.words.forEach(w => {
    const k = dnKey(w); if (!map.has(k)) map.set(k, { text: (items.get(k) || { text: w }).text, it: items.get(k) || null, main: r.word, recs: [] });
    map.get(k).recs.push(r);
  }));
  return Array.from(map.values()).sort((a, b) => dnKey(a.text).localeCompare(dnKey(b.text)));
}
function dnDeepOpen(el) { dpOpenAt(el.dataset.t, el.dataset.id); }
function dnDeepList(all) {
  const q = dnKey(DN.bk.q), W = dnDeepWords(all), T = r => `${r.title} ${r.kind}`.toLowerCase();
  const none = `<p class="text-sm text-slate-400 text-center py-10">${W.length ? '沒有符合搜尋的項目。' : '還沒有深入詳解。到單字的詳解頁，在「深入詳解」區提問。'}</p>`;
  const link = 'text-left cursor-pointer text-indigo-600 dark:text-indigo-400';
  if (DN.bk.dm === 'topic') {
    const L = dpAll().filter(r => !q || T(r).includes(q) || r.words.some(w => dnKey(w).includes(q)));
    return L.length ? L.map(r => `<section class="${card} p-3 mb-3"><div class="flex items-start gap-2"><span class="${dnChip} shrink-0">${esc(r.kind)}</span><button onclick="dnDeepOpen(this)" data-id="${esc(r.id)}" data-t="${esc(r.word)}" class="${link} text-sm font-bold flex-1 min-w-0">${esc(r.title)}</button></div><div class="flex flex-wrap gap-1.5 mt-2">${r.words.map(w => `<button onclick="dnDeepOpen(this)" data-id="${esc(r.id)}" data-t="${esc(w)}" class="${btn} bg-slate-100 dark:bg-slate-800 !py-1 !px-2.5 text-xs">${esc(w)}</button>`).join('')}</div></section>`).join('') : none;
  }
  const arr = W.filter(o => !q || (o.it ? dnBankHay(o.it) : o.text.toLowerCase()).includes(q) || o.recs.some(r => T(r).includes(q)));
  if (!arr.length) return none;
  const row = o => {
    const e = (o.it && (o.it.e || o.it.base)) || {}, t = esc(o.text), src = o.it || W.find(x => x.it && dnKey(x.text) === dnKey(o.main)) || {}, qid = (src.it || src).qid || '';
    return `<div class="py-2 flex items-start gap-2"><button onclick="vplay('${qid}', this.dataset.t, '', this.dataset.t)" data-t="${t}" data-vq="${qid}" data-vw="${t}" class="text-slate-400 hover:text-indigo-600 shrink-0 mt-0.5" aria-label="發音">🔊</button><div class="min-w-0 flex-1"><div class="flex flex-wrap items-baseline gap-x-1.5"><b class="text-sm break-words">${t}</b>${e.ipa ? `<span class="text-xs text-slate-500">${esc(e.ipa)}</span>` : ''}${e.pos ? `<i class="text-xs text-slate-500">${esc(e.pos)}</i>` : ''}${e.zh ? `<span class="text-sm">${esc(e.zh)}</span>` : ''}${o.it ? '' : `<span class="${dnChip}">只在深入詳解出現</span>`}</div>${o.recs.map(r => `<button onclick="dnDeepOpen(this)" data-id="${esc(r.id)}" data-t="${t}" class="${link} block text-xs mt-1">🔗 ${esc(r.title)}</button>`).join('')}</div></div>`;
  };
  const g = {}; arr.forEach(o => { const c = (dnKey(o.text).replace(/[^a-z]/g, '')[0] || '#').toUpperCase(); (g[c] = g[c] || []).push(o); });
  const ks = Object.keys(g).sort();
  return `<div class="flex flex-wrap gap-1 mb-3">${ks.map(c => `<button onclick="dnBankJump('bk-${c}')" class="${btn} bg-slate-100 dark:bg-slate-800 !py-1 !px-2.5 text-xs">${c}</button>`).join('')}</div>` + ks.map(c => `<section class="${card} p-3 mb-3"><h3 id="bk-${c}" class="text-sm font-bold mb-1 scroll-mt-20">${c} <span class="text-xs font-normal text-slate-400">${g[c].length}</span></h3><div class="divide-y divide-slate-100 dark:divide-slate-800">${g[c].map(row).join('')}</div></section>`).join('');
}
function dnBankList() {
  if (DN.bk.tab === 'deep') return dnDeepList();
  const B = DN.bk, all = dnBankItems(true), q = dnKey(B.q);
  if (B.tab === 'uk') { // 英式：自己有詳解的字＋寫在別的字裡的說法，數量少，不分字母
    const own = all.filter(it => dnBankTab(it, 'uk') && (!q || dnBankHay(it).includes(q))).sort((a, b) => dnKey(a.text).localeCompare(dnKey(b.text)));
    return ((own.length ? dnBankGroup('有標籤的字', own) : '') + ukMentionHtml(String(B.q || '').trim().toLowerCase())) || '<p class="text-sm text-slate-400 text-center py-10">沒有符合的項目。</p>';
  }
  const arr = all.filter(it => dnBankTab(it, B.tab) && (!q || dnBankHay(it).includes(q)));
  if (!arr.length) return `<p class="text-sm text-slate-400 text-center py-10">${!all.length ? '還沒有入庫。到文章頁選取不懂的字、片語或句子，按「＋ 入庫」。' : q ? '沒有符合搜尋的項目。' : '這個分類目前沒有項目。'}</p>`;
  const artTitle = qid => `<button onclick="dnGoArt('${qid}')" class="text-indigo-600 dark:text-indigo-400 underline cursor-pointer">${esc(dnArtLabel(qid))}</button>`;
  if (B.tab === 'todo' || (B.tab === 'sent' && B.sm !== 'pat')) { // 依文章
    const g = {}; arr.slice().sort((a, b) => dnBankArtOrder(a, b) || dnKey(a.text).localeCompare(dnKey(b.text))).forEach(it => (g[it.qid] = g[it.qid] || []).push(it));
    return Object.keys(g).map(qid => dnBankGroup(artTitle(qid), g[qid])).join('');
  }
  if (B.tab === 'sent') { // 依句型模板：沒有 pattern 的放「未分類」
    const g = {}, label = {};
    arr.slice().sort(dnBankArtOrder).forEach(it => { const p = String((it.e && it.e.pattern) || '').trim(), k = p ? dnKey(p) : ''; (g[k] = g[k] || []).push(it); if (p) label[k] = label[k] || p; });
    const keys = Object.keys(g).sort((a, b) => (a === '') - (b === '') || a.localeCompare(b));
    return keys.map(k => dnBankGroup(k ? `🧩 ${esc(label[k])}` : '未分類（還沒有句型模板，可到「入庫彙整」補齊）', g[k])).join('');
  }
  const g = {}; arr.slice().sort((a, b) => dnKey(a.text).localeCompare(dnKey(b.text))).forEach(it => { const c = (dnKey(it.text).replace(/[^a-z]/g, '')[0] || '#').toUpperCase(); (g[c] = g[c] || []).push(it); });
  const ks = Object.keys(g).sort(), jid = c => 'bk-' + (c === '#' ? 'sym' : c);
  return `<div class="flex flex-wrap gap-1 mb-3">${ks.map(c => `<button onclick="dnBankJump('${jid(c)}')" class="${btn} bg-slate-100 dark:bg-slate-800 !py-1 !px-2.5 text-xs">${c}</button>`).join('')}<span class="flex-1"></span><button onclick="dnBankAll(true)" class="${btn} ${dnLine} !py-1 !px-2.5 text-xs">全部展開</button><button onclick="dnBankAll(false)" class="${btn} ${dnLine} !py-1 !px-2.5 text-xs">全部收合</button></div>` + ks.map(c => dnBankGroup(c, g[c], jid(c), c)).join('');
}
function dnBankJump(id) { const el = document.getElementById(id); if (!el) return; if (el.tagName === 'DETAILS') el.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } // 跳到字母時自動展開該區
function dnBankAll(on) { document.querySelectorAll('#bank-list details').forEach(d => { d.open = on; }); }
/* ---------- 單字總覽搜尋：語音輸入（🎤＋中／EN 切換，語言記在這台裝置）---------- */
let BK_REC = null;
function dnBankLang() { try { return localStorage.getItem('bankmiclang') === 'en-US' ? 'en-US' : 'zh-TW'; } catch (e) { return 'zh-TW'; } }
function dnBankLangToggle() {
  const n = dnBankLang() === 'en-US' ? 'zh-TW' : 'en-US';
  try { localStorage.setItem('bankmiclang', n); } catch (e) {}
  if (BK_REC) { try { BK_REC.stop(); } catch (e) {} }
  document.querySelectorAll('[data-bklang]').forEach(b => { b.textContent = n === 'en-US' ? 'EN' : '中'; });
  dnToast(n === 'en-US' ? '搜尋語音：English' : '搜尋語音：中文');
}
function dnBankMic(btnEl) { // 再按一次＝停止；麥克風用 quizart.js 的 qmStart（和發音練習同一套，避免卡麥）
  if (BK_REC) { BK_REC.stop(); return; }
  if (typeof qmStart !== 'function' || !qmSupported()) { dnToast('這個瀏覽器不支援語音輸入，可改用手機鍵盤上的麥克風'); return; }
  const el = document.getElementById('bank-q'); if (!el) return;
  const me = { stop: () => { if (BK_REC === me) qmStop(); } };
  const ok = qmStart((heard, err) => { if (!heard) dnToast(err || '沒聽到聲音，再按一次麥克風'); }, {
    lang: dnBankLang(), once: true,
    onText: s => { const t = s.trim().replace(/[.,!?。，！？]+$/, ''); if (!el.isConnected) return; el.value = t; dnBankQ(t); },
    live: () => { if (btnEl) { btnEl.textContent = '⏹'; btnEl.classList.add('animate-pulse', 'text-rose-600'); } },
    done: () => { if (BK_REC === me) BK_REC = null; if (btnEl) { btnEl.textContent = '🎤'; btnEl.classList.remove('animate-pulse', 'text-rose-600'); } }
  });
  if (ok && QM.st !== 'idle') { BK_REC = me; if (btnEl && !QM.live) btnEl.textContent = '⏳'; } // ⏳＝麥克風準備中，變成 ⏹ 再開始說
}
function dnBankQ(v) { DN.bk.q = v; const el = document.getElementById('bank-list'); if (el) el.innerHTML = dnBankList(); } // 只更新清單，輸入框不重繪（才不會每打一個字就失去焦點）
function dnBankTabSet(t) { DN.bk.tab = t; render(); window.scrollTo({ top: 0 }); }
function dnBankSm(v) { DN.bk.sm = v; render(); }
function dnBankDm(v) { DN.bk.dm = v; render(); }
function dnBankCopy(qid, text, b) { // 待補詳解：只為這個字複製 AI 提示詞（核心單字會順便入庫，提示詞需要所在句）
  const x = dnArt(qid); if (!x) return;
  let m = dnMarksOf(qid).find(q => dnKey(q.text) === dnKey(text));
  if (!m) { const v = (x.vocab || []).find(v => dnKey(v.word) === dnKey(text)); if (!v) return; auCopy(dnTempPrompt(qid, [v], false)); dnToast('已複製這個字的提示詞，貼給 AI'); return; } // 核心單字：不入庫
  auCopy(dnPrompt(qid, new Set([dnKey(m.text)]))); dnToast('已複製這個字的提示詞，貼給 AI');
}
function dnBankOpen(el) { dnOpenExtra(el.dataset.q, el.dataset.t); }
/* ======================= 「單字搜尋」（桌機在學習側欄；手機按搜尋鈕開整頁 wsPop；輸入時只更新結果，不重繪側欄，所以不會失去焦點）=======================
   資料來源＝單字總覽（dnBankItems）的單字／片語；點結果：有詳解→詳解頁，只有核心單字卡→核心單字卡，還沒詳解→單字總覽（待補詳解）。 */
const WS = { q: '' };
let WS_IDX = null, WS_T; // 搜尋索引：點進搜尋框時才重建一次，打字時只做比對（避免每個按鍵都重算整個字庫）
function wsIndex() {
  if (!WS_IDX) WS_IDX = dnBankItems(true).filter(it => dnBankKind(it) !== 'sent').map(it => ({ it, hay: dnBankHay(it), key: dnKey(it.text) }));
  return WS_IDX;
}
function wsHits() {
  const q = dnKey(WS.q); if (!q) return [];
  const sc = k => k === q ? 0 : k.startsWith(q) ? 1 : k.includes(q) ? 2 : 3;
  return wsIndex().filter(x => x.hay.includes(q))
    .sort((x, y) => sc(x.key) - sc(y.key) || x.key.localeCompare(y.key)).map(x => x.it);
}
function wsList() {
  if (!dnKey(WS.q)) return '';
  const all = wsHits(), shown = all.slice(0, isMobile() ? 30 : 8), add = wsAddBtn(all);
  if (!all.length) return `<p class="text-xs text-slate-400 mt-2 px-1">沒有符合的字。</p>${add}`;
  const rows = shown.map((it, i) => {
    const e = it.e || it.base || {}, T = esc(it.text), tag = !it.merged ? `<span class="${dnChip}">${it.core ? '核心' : '待補'}</span>` : '';
    return `<div class="flex items-start gap-1.5 py-1.5"><button onclick="vplay('${it.qid}', this.dataset.t, '', this.dataset.t)" data-t="${T}" data-vq="${it.qid}" data-vw="${T}" class="text-slate-400 hover:text-indigo-600 shrink-0 mt-0.5" aria-label="發音">🔊</button><button onclick="wsOpen(${i})" class="min-w-0 flex-1 text-left cursor-pointer"><span class="flex flex-wrap items-baseline gap-x-1.5"><b class="text-sm break-words">${T}</b>${e.ipa ? `<span class="text-xs text-slate-500">${esc(e.ipa)}</span>` : ''}${tag}</span>${e.zh ? `<span class="block text-xs text-slate-500 break-words">${esc(e.zh)}</span>` : ''}</button></div>`;
  }).join('');
  const more = all.length > shown.length ? `<button onclick="wsMore()" class="text-xs underline text-indigo-600 dark:text-indigo-400 cursor-pointer mt-1 px-1">還有 ${all.length - shown.length} 筆，到單字總覽看全部</button>` : '';
  return `<div class="mt-2 divide-y divide-slate-100 dark:divide-slate-800">${rows}</div>${more}${add}`;
}
/* 搜尋不到這個字（沒有完全相同的一筆）→「＋ 加入新單字」：跟詳解頁的 dnAddNw 同一套規則，加入「🆕 新單字」（不綁週次） */
function wsNewText() {
  const raw = String(WS.q || '').trim();
  const t = typeof nwNormText === 'function' ? nwNormText(raw) : raw.replace(/\s+/g, ' ');
  return t && /[A-Za-z]/.test(t) && !/[\u4e00-\u9fff]/.test(t) && t.length <= 80 ? t : '';
}
function wsAddBtn(all) {
  const t = wsNewText(); if (!t || typeof nwList !== 'function') return '';
  if (all.some(it => dnKey(it.text) === dnKey(t))) return ''; // 庫裡已經有這個字
  if (nwList().some(n => dnKey(n.text) === dnKey(t))) return `<p class="text-xs text-slate-400 mt-2 px-1">「${esc(t)}」已經在 🆕 新單字清單裡。</p>`;
  return `<button onclick="wsAddNw()" class="${btn} ${dnLine} w-full mt-2 !py-1.5 text-xs">＋ 加入新單字「${esc(t)}」</button>`;
}
function wsAddNw() {
  const t = wsNewText(); if (!t) { dnToast('新單字只收英文單字或短片語'); return; }
  wsClose();
  if (typeof nwList !== 'function') { dnToast('新單字模組沒載入'); return; }
  if (dnBanked(t)) { if (!dnAskStudy(t)) dnToast('這個已經在庫了'); return; }
  if (nwList().some(n => dnKey(n.text) === dnKey(t))) { dnToast('這個字已經在新單字清單裡'); return; }
  const now = Date.now();
  nwList().push({ id: dnId('n'), text: t, type: /\s/.test(t) ? 'phrase' : 'word', note: '', ...(PN.isName(t) ? { proper: 1 } : {}), ...nwSoloN(t, PN.isName(t)), created: now, updated: now, t: now, base: DATA.map(idOf) });
  nwSave(); WS.q = ''; WS_IDX = null; dnToast(nwList()[nwList().length - 1].own ? nwSoloMsg(t) : `已加入新單字「${t}」（不綁週次）`); render();
}
function wsOpen(i) {
  const it = wsHits()[i]; if (!it) return;
  wsClose();
  if (it.merged) dnOpenExtra(it.qid, it.text);
  else if (it.core) tslOpen(it.w, it.d, it.i);
  else wsMore();
}
function wsMore() { wsClose(); DN.bk.q = WS.q; DN.bk.tab = 'word'; dnNav('bank'); }
function wsIn(v) { WS.q = v; clearTimeout(WS_T); WS_T = setTimeout(() => { const el = document.getElementById('ws-res'); if (el) el.innerHTML = wsList(); }, 120); }
function wsClear() { WS.q = ''; const i = document.getElementById('ws-q'); if (i) { i.value = ''; i.focus(); } clearTimeout(WS_T); const el = document.getElementById('ws-res'); if (el) el.innerHTML = ''; }
/* 手機：整頁搜尋。必須在點擊當下直接 focus，iPhone 才會跳出鍵盤；上次搜尋的字會留著 */
function wsPop() {
  if (document.getElementById('ws-pop')) return;
  const p = document.createElement('div'); p.id = 'ws-pop'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', '搜尋單字');
  p.innerHTML = `<div class="ws-bar">${wsBox()}<button type="button" onclick="wsClose()" class="ws-x">取消</button></div>`;
  document.body.appendChild(p); p.appendChild(document.getElementById('ws-res'));
  document.documentElement.style.overflow = 'hidden'; push();
  p.addEventListener('touchmove', () => { const a = document.activeElement; if (a && a.id === 'ws-q') a.blur(); }, { passive: true }); // 往下滑結果時收起鍵盤
  const i = document.getElementById('ws-q'); i.focus(); i.select();
}
function wsClose() { const p = document.getElementById('ws-pop'); if (!p) return; p.remove(); document.documentElement.style.overflow = ''; }
const wsBox = () => `<div class="mb-4"><div class="flex gap-1.5"><div class="srch"><input id="ws-q" type="search" onfocus="WS_IDX=null" value="${esc(WS.q)}" placeholder="🔍 搜尋單字（英文或中文）" autocomplete="off" autocapitalize="none" spellcheck="false" oninput="wsIn(this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();wsHits().length?wsOpen(0):wsAddNw()}else if(event.key==='Escape'){wsClear()}" class="${dnInp} flex-1 min-w-0"><button type="button" class="srch-x" aria-label="清除搜尋" onmousedown="event.preventDefault()" onclick="wsClear()">✕</button></div></div><div id="ws-res">${wsList()}</div></div>`;
function dnRenderBank() {
  const B = DN.bk, all = dnBankItems(true), cnt = t => t === 'deep' ? dnDeepWords(all).length : all.filter(it => dnBankTab(it, t)).length;
  const tabs = [['word', '單字'], ['multi', '多義單字'], ['phrase', '片語'], ['uk', '英式'], ['sent', '句子'], ['deep', '深入詳解'], ['todo', '待補詳解']];
  const tb = ([t, n]) => `<button onclick="dnBankTabSet('${t}')" class="${btn} !py-1.5 !px-3 text-xs ${B.tab === t ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}">${n} <span class="opacity-70">${cnt(t)}</span></button>`;
  const sm = (v, n) => `<button onclick="dnBankSm('${v}')" class="${btn} !py-1 !px-3 text-xs ${B.sm === v ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}">${n}</button>`;
  const dm = (v, n) => `<button onclick="dnBankDm('${v}')" class="${btn} !py-1 !px-3 text-xs ${B.dm === v ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}">${n}</button>`;
  main.innerHTML = `<header class="mb-4 flex items-center gap-3">${dnBackBtn()}<h2 class="text-xl md:text-2xl font-bold">📚 單字總覽</h2></header>
    <div class="${card} p-3 mb-4"><div class="flex flex-wrap gap-2">${tabs.map(tb).join('')}</div>
    <div class="flex gap-2 mt-3"><div class="srch"><input id="bank-q" type="search" value="${esc(B.q)}" placeholder="搜尋英文或中文…" oninput="dnBankQ(this.value)" class="${dnInp} flex-1 min-w-0"><button type="button" class="srch-x" aria-label="清除搜尋" onmousedown="event.preventDefault()" onclick="const i=this.previousElementSibling;i.value='';i.dispatchEvent(new Event('input'));i.focus()">✕</button></div>${(window.SpeechRecognition || window.webkitSpeechRecognition) ? `<button onclick="dnBankMic(this)" class="${btn} ${dnLine} !px-3 shrink-0" aria-label="語音搜尋">🎤</button><button onclick="dnBankLangToggle()" data-bklang class="${btn} ${dnLine} !px-3 !text-xs !font-semibold shrink-0" aria-label="切換語音語言（中／EN）">${dnBankLang() === 'en-US' ? 'EN' : '中'}</button>` : ''}</div>
    ${B.tab === 'sent' ? `<div class="flex flex-wrap items-center gap-2 mt-3"><span class="text-xs text-slate-500">排列</span>${sm('art', '依文章')}${sm('pat', '依句型模板')}</div>` : ''}
    ${B.tab === 'deep' ? `<div class="flex flex-wrap items-center gap-2 mt-3"><span class="text-xs text-slate-500">排列</span>${dm('word', '依單字')}${dm('topic', '依主題')}</div>` : ''}
    ${B.tab === 'multi' ? '<p class="text-xs text-slate-500 mt-3 leading-relaxed">「詞性」是同一個拼法的不同詞性用法，「意思」是同詞性裡的不同意思；點一列看完整詳解。</p>' : ''}
    ${B.tab === 'uk' ? '<p class="text-xs text-slate-500 mt-3 leading-relaxed">沒列到的英式字：打開它的詳解，按單字旁的「＋」設定。標錯的也在同一個地方改。</p>' : ''}
    ${B.tab === 'todo' ? `<p class="text-xs text-slate-500 mt-3 leading-relaxed">這些是還沒有詳解的項目：你入庫的，加上文章核心多益單字裡還沒補詳解的（標「核心單字」）。每列可直接「複製提示詞」；也可到 <button onclick="dnNav('marks')" class="underline text-indigo-600 dark:text-indigo-400 cursor-pointer">📌 入庫彙整</button> 複製 AI 提示詞，合併回 daily.json 後就會出現在這裡的其他分頁。</p>` : ''}</div>
    ${B.tab === 'uk' ? ukBar() : ''}<div id="bank-list">${dnBankList()}</div>`;
}

/* ======================= 掛進 daily.js 的小工具 ======================= */
(function () { // 入庫標示色：單字藍、片語紫、句子綠（與核心單字的黃色標示區分）
  const s = document.createElement('style');
  s.textContent = '#passage-text.mhl .mk,#pair-text.mhl .mk{border-radius:3px;padding:0 2px;color:inherit}'
    + '#passage-text.mhl .mk-sentence,#pair-text.mhl .mk-sentence{background:rgba(52,211,153,.30)}';
  document.head.appendChild(s);
})();
function dnAfterDay() { dnApplyMarks(); ['passage-text', 'pair-text'].forEach(id => { const el = document.getElementById(id); if (el) el.classList.toggle('mhl', cur.hl !== false); }); dnSyncBar(); }
function dnSyncBar() { if (DN.sel && (DN.sel.src === 'detail' ? cur.view !== 'detail' : (cur.view !== 'day' || DN.sel.qid !== idOf(find(cur.w, cur.d) || {})))) DN.sel = null; dnBar(); }
function dnWhyH(x, q, qi, ok) { // 解析：預設收合，點「看解析」展開
  const open = !!(cur.why && cur.why[qi]);
  return `<button onclick="dnToggleWhy(${qi})" class="text-xs ${dnSm} !px-3 !py-1.5">${open ? '▾ 收起解析' : '▸ 看解析'}</button>`
    + (open ? `<div class="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/40 p-3 rounded-lg">${q.why.map((w, wi) => `<p class="${wi === q.ans ? 'font-semibold text-slate-800 dark:text-slate-200' : ''}"><b>${L[wi]}:</b>${esc(w)}</p>`).join('')}</div>` : '');
}
function dnToggleWhy(qi) { cur.why = cur.why || {}; cur.why[qi] = !cur.why[qi]; render(); }
function dnAllWhy(on) { const x = find(cur.w, cur.d); cur.why = {}; if (on && x) x.questions.forEach((q, i) => { cur.why[i] = true; }); render(); }


/* ======================= 學習軌跡：已入庫的字 → 進去學習 → 回到剛剛那一頁 =======================
   · 在任何地方要入庫、但這個字已經在庫 → 跳出「要進入學習嗎？」；進入前先記下目前這一頁（頁面＋捲動位置）
   · 一路進入下一個字、又下一個字，記錄會累積，顯示在畫面左邊（桌機側欄／手機頂端）；點任一筆就回到那一頁
   · 存在 sessionStorage：重新整理還在，關掉分頁就清掉；最多 DN_TRAIL_MAX 筆，超過丟掉最舊的 */
const DN_TRAIL_KEY = 'dnTrailV1', DN_TRAIL_MAX = 10;
let DN_TRAIL = null;
function dnTrail() {
  if (!DN_TRAIL) { try { DN_TRAIL = JSON.parse(sessionStorage.getItem(DN_TRAIL_KEY) || '[]'); } catch (e) { DN_TRAIL = []; } if (!Array.isArray(DN_TRAIL)) DN_TRAIL = []; }
  return DN_TRAIL;
}
function dnTrailSave() { try { sessionStorage.setItem(DN_TRAIL_KEY, JSON.stringify(dnTrail())); } catch (e) {} }
function dnTrailLabel(c) {
  const x = find(c.w, c.d), wd = wdLab({ week: c.w, day: c.d }, '·'), v = c.view;
  if (v === 'detail') { const d = c.det || {}, t = d.kind === 'vocab' ? (x && x.vocab && x.vocab[d.i] ? x.vocab[d.i].word : '') : d.text; return '📖 ' + (t || '詳解'); }
  const N = { marks: '📌 入庫彙整', reports: '⚑ 詳解回報', qrep: '🧪 測驗回報', qbank: '🎯 AI 考題維護', nw: '🆕 新單字', bank: '📚 單字總覽', book: '★ 生詞本／例句本／錯題本', speak: '🎙 語音練習 ' + wd, home: '▦ 總表', launch: '☰ 選單', maint: '🛠 維護', mitem: '🛠 ' + wd };
  return N[v] || ('📄 ' + wd + (x && x.tag ? ' ' + x.tag : ''));
}
function dnTrailPush() { // 記下「目前這一頁」，之後可以回來
  try {
    const t = dnTrail();
    t.push({ sec: SEC, cur: JSON.parse(JSON.stringify(cur)), y: window.scrollY, depth: (cur.stk || []).length });
    while (t.length > DN_TRAIL_MAX) t.shift();
    dnTrailSave();
  } catch (e) { console.error(e); }
}
function dnTrailSync() { // 用「返回」退回到軌跡最後一筆那一頁時，那一筆就不用再留著
  const t = dnTrail(), l = t[t.length - 1];
  if (l && l.cur.view === cur.view && l.cur.w == cur.w && l.cur.d == cur.d && (cur.stk || []).length <= l.depth) { t.pop(); dnTrailSave(); }
}
function dnTrailGo(i) {
  const t = dnTrail(), e = t[i]; if (!e) return;
  if (e.cur.view !== 'launch' && !find(e.cur.w, e.cur.d) && e.cur.view !== 'marks' && e.cur.view !== 'reports' && e.cur.view !== 'nw' && e.cur.view !== 'bank' && e.cur.view !== 'book') { dnToast('這一頁已經不存在了'); DN_TRAIL = t.filter((_, k) => k !== i); dnTrailSave(); render(); return; }
  DN_TRAIL = t.slice(0, i); dnTrailSave();
  SEC = e.sec || 'learn'; cur = JSON.parse(JSON.stringify(e.cur)); cur.stk = cur.stk || [];
  if (isMobile()) push();
  render(); window.scrollTo({ top: e.y || 0 });
}
function dnTrailClear() { DN_TRAIL = []; dnTrailSave(); render(); }
function dnTrailBackBtn() { // 詳解頁最上方：回到剛剛那一頁
  const t = dnTrail(); if (!t.length) return '';
  const i = t.length - 1;
  return `<button onclick="dnTrailGo(${i})" class="nv nv-2" title="回到 ${esc(dnTrailLabel(t[i].cur))}"><span class="max-w-[14rem] truncate">↩ 回到：${esc(dnTrailLabel(t[i].cur))}</span></button>`;
}
function dnTrailSide() { // 桌機側欄
  const t = dnTrail(); if (!t.length) return '';
  const row = (c, i) => `<button onclick="dnTrailGo(${i})" class="w-full text-left text-xs rounded-lg px-2 py-1.5 truncate border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer" title="${esc(dnTrailLabel(c))}"><span class="text-slate-400">${i + 1}.</span> ${esc(dnTrailLabel(c))}</button>`;
  return `<div class="mb-4 rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/60 dark:bg-indigo-950/30 p-2"><div class="flex items-center justify-between mb-1.5"><span class="text-xs font-bold text-indigo-700 dark:text-indigo-300">🧭 學習軌跡</span><button onclick="dnTrailClear()" class="text-[0.6875rem] text-slate-400 hover:text-rose-600 cursor-pointer">清除</button></div><div class="space-y-1">${t.map((e, i) => row(e.cur, i)).join('')}<div class="text-xs rounded-lg px-2 py-1.5 truncate bg-indigo-600 text-white" title="${esc(dnTrailLabel(cur))}">📍 ${esc(dnTrailLabel(cur))}</div></div></div>`;
}
function dnTrailMob() { // 手機頂端：可左右滑動的小標籤
  const t = dnTrail(); if (!t.length) return '';
  return `<div class="md:hidden mt-2 flex items-center gap-1.5 overflow-x-auto pb-1 text-xs whitespace-nowrap"><span class="shrink-0 font-bold text-indigo-700 dark:text-indigo-300">🧭</span>${t.map((e, i) => `<button onclick="dnTrailGo(${i})" class="shrink-0 rounded-full px-2.5 py-1 border border-slate-300 dark:border-slate-700 max-w-[9rem] truncate">${esc(dnTrailLabel(e.cur))}</button>`).join('<span class="shrink-0 text-slate-400">›</span>')}<span class="shrink-0 text-slate-400">›</span><span class="shrink-0 rounded-full px-2.5 py-1 bg-indigo-600 text-white max-w-[9rem] truncate">📍 ${esc(dnTrailLabel(cur))}</span><button onclick="dnTrailClear()" class="shrink-0 text-slate-400 px-1" aria-label="清除軌跡">✕</button></div>`;
}
/* 已在庫的字 → 對應的學習頁（核心單字卡／詳解／待補詳解）；找不到回傳 null */
function dnStudyTarget(text) {
  const b = dnBanked(text); if (!b) return null;
  if (b.where === 'extra') return () => dnOpenExtra(b.qid, text);
  if (b.where === 'vocab') { const a = dnArt(b.qid), i = a ? (a.vocab || []).findIndex(v => dnKey(v.word) === dnKey(text)) : -1; return a && i >= 0 ? () => { cur.w = a.week; cur.d = a.day; dnOpenVocab(i); } : null; }
  const m = dnMarks().find(q => dnKey(q.text) === dnKey(text) && dnArt(q.qid)); return m ? () => dnOpenExtra(m.qid, m.text) : null; // 同一個字有多筆入庫時，挑文章還在的那一筆
}
function dnAskStudy(text) { // 回傳 true＝已跳出詢問；false＝不在庫或找不到學習頁（呼叫端照舊顯示提示）
  if (!dnStudyTarget(text)) return false;
  const b = dnBanked(text), at = b.where === 'vocab' ? '文章核心單字' : b.where === 'extra' ? '已有詳解' : '在入庫清單';
  dnModal(`<div class="${card} w-full max-w-sm p-4 md:p-5"><h2 class="font-bold mb-2">這個字已經入庫了</h2><p class="text-sm text-slate-600 dark:text-slate-300 leading-relaxed"><b>${esc(text)}</b>（${at}）。要進入這個字的學習頁嗎？學完可以回到現在這一頁。</p><div class="flex gap-2 mt-4 justify-end"><button onclick="dnClose()" class="${btn} ${dnLine} !py-1.5 text-sm">留在這裡</button><button data-t="${esc(text)}" onclick="dnStudyGo(this.dataset.t)" class="${btn} ${dnPri} !py-1.5 text-sm">進入學習</button></div></div>`);
  return true;
}
function dnStudyGo(text) {
  dnClose(); dnSelClear();
  const D = cur.view === 'detail' ? dnDetailData() : null;
  if (D && dnKey(D.e.text) === dnKey(text)) { dnToast('你正在這個字的學習頁'); return; }
  const go2 = dnStudyTarget(text); if (!go2) { dnToast('找不到這個字的學習頁'); return; }
  dnTrailPush(); go2();
}

/* ======================= ＋ 例句：詳解頁每個用法後面追加例句 =======================

   流程：
   ① 詳解頁每個用法（詞性、多義、搭配、屈折變化、相關字、近義、例句、同義改寫；易混淆另有自己的「＋」）後面有「＋ 例句」：
      手動輸入一句英文，或選「請 AI 新增 N 句」。這兩種都只是先放進待辦（不會直接顯示，因為要先經過 AI 檢查並補中文翻譯）。
   ② 維護區（📌 入庫彙整／🆕 新單字「待補充詳解」）的「➕ 例句追加」：複製或下載提示詞給 AI。
   ③ AI 回傳只追加的 JSON（w?d?_extra.json）：{"text":"surcharge","example_add":[{"block":"pos_uses","pos":"n.","zh":"額外費用、附加費","examples":[{en,zh}]}],"ex_done":[{id,result}]}
      → json_merge_合併JSON.py 合併（英文句子重複自動略過，沒有數量上限）。
   ④ 合併後：該用法底下依序顯示「原本那句＋新增的句子」，每句都有 🔊🎙 與中文翻譯。

   資料：localStorage 鍵 toeicExAddV1（以 toeic 開頭 → cloud-sync.js 會自動同步；每筆都有 id）
     { id:'x…', text:詳解的 text, block, key:{pos,zh｜phrase｜w[,label]}, lab, mode:'manual|ai', en?（manual）, n?（ai）, created, updated, t }
   寫回主檔（daily.json）：用法底下 extra_examples:[{en,zh}]；examples／paraphrase 直接接在陣列後面（帶 added:1）；extra_vocab 每筆可有 ex_done:[{id,result}]
   mp3：{字}_{後綴}{第幾筆}x{第幾句}.mp3，例如 surcharge_p1x2.mp3（auto_speech_產生語音mp3.py 的 MAKE_EXTRA_EX 負責）
   待辦完成的判斷：ex_done 有這個 id；或手動輸入的那句英文已經在該用法裡。 */

const EX_KEY = 'toeicExAddV1';
const EX_BLK = {
  pos_uses: { fld: 'pos_uses', suf: 'p', name: '詞性', ml: '' },
  senses: { fld: 'senses', suf: 's', name: '多義', ml: '' },
  collocations: { fld: 'collocations', suf: 'c', name: '常用搭配', ml: '' },
  forms: { fld: 'forms', suf: 'fx', name: '屈折變化', ml: 'ml-6' },
  confusable: { fld: 'confusable', suf: 'cf', name: '比較字詞', ml: 'ml-6' },
  family: { fld: 'family', suf: 'mx', name: '相關字', ml: 'ml-6' },
  similar: { fld: 'similar', suf: 'sx', name: '近義片語', ml: 'ml-6' },
  derived: { fld: 'derived', suf: 'dx', name: '同字族', ml: 'ml-6' },
  newcol: { fld: 'collocations', suf: 'c', name: '新增搭配', ml: '', add: true },
  examples: { fld: 'examples', suf: 'e', name: '例句', direct: true },
  paraphrase: { fld: 'paraphrase', suf: 'pr', name: '同義改寫', direct: true }
};
let EXL = null, EXC = null;
const exList = () => { if (EXL) return EXL; try { EXL = JSON.parse(localStorage.getItem(EX_KEY) || '[]'); } catch (e) { EXL = []; } if (!Array.isArray(EXL)) EXL = []; return EXL; };
const exSave = () => { try { localStorage.setItem(EX_KEY, JSON.stringify(exList())); } catch (e) {} };
const exNz = s => String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' ');
const exEnKey = s => exNz(String(s == null ? '' : s).replace(/[’‘]/g, "'").replace(/[“”]/g, '"')).replace(/[\s.!?"']+$/, '');
const exCtx = ex => { EXC = ex ? { text: String(ex.text || ex.word || '') } : null; }; // 詳解頁每次繪製前設定：沒有真正的詳解（只有核心單字資料）就不顯示「＋」

function exKeyOf(blk, o) { // 用法的比對鍵（與 json_merge_合併JSON.py 的 _ex_usage_key 一致）
  if (!o || typeof o !== 'object') return {};
  if (blk === 'pos_uses' || blk === 'senses') return { pos: String(o.pos || '').trim(), zh: String(o.zh || '').trim() };
  if (blk === 'collocations' || blk === 'similar' || blk === 'confusable') return { phrase: String(o.phrase || o.p || o.word || '').trim() };
  if (blk === 'forms') return Object.assign({ w: String(o.w || o.word || '').trim() }, o.label ? { label: String(o.label).trim() } : {});
  if (blk === 'family' || blk === 'derived') return { w: String(o.w || o.word || '').trim() };
  return {};
}
function exSame(a, b) { const ks = new Set(Object.keys(a || {}).concat(Object.keys(b || {}))); return Array.from(ks).every(k => exNz(a && a[k]) === exNz(b && b[k])); }
function exLabel(blk, o) {
  const k = exKeyOf(blk, o);
  if (blk === 'pos_uses' || blk === 'senses') return `${k.pos} ${k.zh}`.trim();
  return String(k.phrase || k.w || '') + (k.label ? `（${k.label}）` : '');
}
function exEntry(text) { // 這個字的詳解（全題庫只有一筆）：{ a: 所在那一篇, e: extra_vocab 那一筆 }
  const k = dnKey(text);
  for (const a of dnArts()) for (const e of dnExtraOf(a)) if (e && dnKey(e.text || e.word) === k) return { a, e };
  return null;
}
function exTarget(r) { // 待辦指到的位置：{ o, item, ens: 現有英文句子, have: 鍵集合 } 或 null（找不到詳解）
  const o = exEntry(r.text), cfg = EX_BLK[r.block]; if (!o || !cfg) return null;
  let item = null, ens;
  if (cfg.add) { ens = dnArr(o.e[cfg.fld]).map(c => typeof c === 'string' ? c : c && (c.phrase || c.p)).filter(Boolean); return { o, item: null, ens, have: new Set(ens.map(exEnKey)), missing: false }; }
  if (cfg.direct) ens = dnArr(o.e[cfg.fld]).map(x => typeof x === 'string' ? x : x && x.en).filter(Boolean);
  else {
    item = dnArr(o.e[cfg.fld]).find(x => x && typeof x === 'object' && exSame(exKeyOf(r.block, x), r.key));
    ens = item ? [item.example && item.example.en].concat(dnArr(item.extra_examples).map(x => x && x.en)).filter(Boolean) : [];
  }
  return { o, item, ens, have: new Set(ens.map(exEnKey)), missing: !cfg.direct && !item };
}
function exDone(r) {
  const t = exTarget(r); if (!t) return false;
  if (dnArr(t.o.e.ex_done).some(q => q && q.id === r.id)) return true;
  return r.mode === 'manual' && t.have.has(exEnKey(r.en));
}
const exPending = (text, blk, key) => exList().filter(r => r.block === blk && dnKey(r.text) === dnKey(text) && exSame(r.key, key) && !exDone(r));

/* ---------- 詳解頁：用法底下的追加句、待辦提示、「＋ 例句」 ---------- */
const exRecTxt = r => r.mode === 'manual' ? `手動「${esc(String(r.en).slice(0, 40))}」` : `AI 新增 ${r.n} ${r.block === 'newcol' ? '個搭配' : '句'}${r.note ? '（' + esc(String(r.note).slice(0, 30)) + '）' : ''}`;
function exPendHtml(text, blk, key, ml) {
  const rs = exPending(text, blk, key); if (!rs.length) return '';
  return `<div class="mt-1 text-[0.6875rem] text-amber-700 dark:text-amber-300${ml ? ' ' + ml : ''}">⏳ 待處理（到維護區複製提示詞給 AI；不要的可以按「刪除」）：${rs.map(r => `<div class="flex items-start gap-1.5 mt-0.5"><span class="break-words">• ${exRecTxt(r)}</span><button onclick="exDel('${r.id}')" class="shrink-0 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-600 text-[0.6875rem] text-slate-500 hover:text-rose-600 hover:border-rose-400" title="刪除這一筆待辦">🗑 刪除</button></div>`).join('')}</div>`;
}
const exPlusHtml = (blk, i, ml) => `<div class="mt-1${ml ? ' ' + ml : ''}"><button onclick="exOpen('${blk}',${i == null ? 'null' : i})" class="${dnSm} !px-2 !py-0.5" title="新增例句：手動輸入一句，或請 AI 新增">＋ 例句</button></div>`;
function exRows(xs, e, blk, i, o) { // 只顯示用法底下已追加的句子（沒有「＋」）：常用搭配的「＋」統一放在例句區塊最後面
  if (!EXC || !o || typeof o !== 'object') return '';
  const cfg = EX_BLK[blk], ml = cfg.ml;
  return dnArr(o.extra_examples).filter(x => x && x.en).map((x, j) => `<div class="flex items-start gap-2 mt-1${ml ? ' ' + ml : ''}">${dnSpk(xs, e, '_' + cfg.suf + (i + 1) + 'x' + (j + 1), x.en)}<div>${dnExHtml(x)}</div></div>`).join('');
}
function exTail(xs, e, blk, i, o) { // 用法（第 i 筆）底下：追加的句子（🔊＋中文）→ 待處理 → ＋
  if (!EXC || !o || typeof o !== 'object') return '';
  const cfg = EX_BLK[blk], ml = cfg.ml;
  const rows = dnArr(o.extra_examples).filter(x => x && x.en).map((x, j) => `<div class="flex items-start gap-2 mt-1${ml ? ' ' + ml : ''}">${dnSpk(xs, e, '_' + cfg.suf + (i + 1) + 'x' + (j + 1), x.en)}<div>${dnExHtml(x)}</div></div>`).join('');
  return rows + exPendHtml(EXC.text, blk, exKeyOf(blk, o), ml) + exPlusHtml(blk, i, ml);
}
const exColPlus = () => EXC ? exPendHtml(EXC.text, 'newcol', {}, '') + `<div class="mt-2"><button onclick="exOpen('newcol',null)" class="${dnSm} !px-2 !py-0.5" title="新增常用搭配：手動輸入一個，或請 AI 新增（AI 會連同例句一起補）">＋ 搭配</button></div>` : '';
const exSecPlus = blk => EXC ? exPendHtml(EXC.text, blk, {}, '') + exPlusHtml(blk, null, '') : ''; // examples／paraphrase：整個區塊就是一串句子，「＋」放在區塊最後

/* ---------- 按「＋ 例句」：手動輸入，或請 AI 新增 N 句（都只是先放進待辦） ---------- */
function exOpen(blk, i) {
  const D = dnDetailData(); if (!D || !D.ex) return;
  const cfg = EX_BLK[blk]; if (!cfg) return;
  let key = {}, lab = cfg.name;
  if (!cfg.direct && !cfg.add) { const o = dnArr(D.ex[cfg.fld])[i]; if (!o || typeof o !== 'object') return; key = exKeyOf(blk, o); lab = cfg.name + '：' + exLabel(blk, o); }
  DN.exDraft = { text: String(D.ex.text || D.ex.word), block: blk, key, lab };
  const NC = !!cfg.add; // 新增搭配：手動輸入一個搭配，或請 AI 新增 N 個（AI 會連同中文、音標、例句一起補）
  dnModal(`<div class="${card} w-full max-w-md p-4 md:p-5 shadow-xl">
    <div class="flex items-start justify-between gap-2"><h3 class="font-bold">${NC ? '＋ 新增常用搭配' : '＋ 新增例句'}</h3><button onclick="dnClose()" class="text-slate-400 hover:text-slate-700 text-lg leading-none" aria-label="關閉">✕</button></div>
    <p class="text-xs text-slate-500 mt-1 break-words">${esc(DN.exDraft.text)} ›　${esc(lab)}</p>
    <label class="block text-sm font-semibold mt-3" for="ex-in">${NC ? '手動輸入一個搭配（英文）' : '手動輸入一句英文'}</label>
    <textarea id="ex-in" rows="${NC ? 1 : 2}" class="${dnInp} mt-1" placeholder="${NC ? '例如：apply a surcharge' : '例如：The surcharge applies to all late orders.'}"></textarea>
    <button onclick="exAddManual()" class="${btn} ${dnPri} w-full mt-2">${NC ? '加入待辦（由 AI 檢查、補中文與例句）' : '加入待辦（由 AI 檢查並補中文）'}</button>
    <div class="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800"><label class="block text-sm font-semibold" for="ex-n">或請 AI 新增</label>
      <textarea id="ex-note" rows="2" maxlength="300" class="${dnInp} mt-1" placeholder="${esc(NC ? '（選填）用中文告訴 AI 想要什麼樣的搭配，例如：和採購、報價有關的搭配' : '（選填）用中文告訴 AI 你想要什麼，例如：請寫一句可以取代 ' + (key.w || key.phrase || DN.exDraft.text) + ' 的同義說法的例句')}"></textarea>
      <div class="flex items-center gap-2 mt-1"><select id="ex-n" class="${dnInp} !w-auto">${[1, 2, 3, 4, 5, 6, 8, 10].map(n => `<option value="${n}">${n} ${NC ? '個' : '句'}</option>`).join('')}</select><button onclick="exAddAI()" class="${btn} ${dnLine} flex-1">請 AI 新增 → 加入待辦</button></div></div>
    <p class="text-[0.6875rem] text-slate-400 mt-3 leading-relaxed">這些只會先放進維護區（📌 入庫彙整／🆕 新單字）的「➕ 例句追加」待辦。複製提示詞給 AI、把回傳的 JSON 用 json_merge_合併JSON.py 合併後，${NC ? '新搭配才會顯示（含中文與例句）。' : '句子才會顯示（含中文翻譯）。'}</p></div>`);
  setTimeout(() => { const t = document.getElementById('ex-in'); if (t) t.focus(); }, 60);
}
function exPush(extra) {
  const D = DN.exDraft, now = Date.now();
  exList().push(Object.assign({ id: dnId('x'), text: D.text, block: D.block, key: D.key, lab: D.lab, created: now, updated: now, t: now }, extra));
  exSave(); dnClose(); render();
}
function exAddManual() {
  const D = DN.exDraft; if (!D) return;
  const en = String((document.getElementById('ex-in') || {}).value || '').replace(/\s+/g, ' ').trim();
  const NC = D.block === 'newcol';
  if (!en) { dnToast(NC ? '請先輸入一個搭配' : '請先輸入一句英文'); return; }
  if (!/[A-Za-z]{2}/.test(en)) { dnToast(NC ? '請輸入英文搭配' : '請輸入英文句子'); return; }
  const tg = exTarget({ text: D.text, block: D.block, key: D.key });
  if (tg && tg.have.has(exEnKey(en))) { dnToast(NC ? '已經有這個搭配了' : '這個用法已經有這一句了'); return; }
  if (exPending(D.text, D.block, D.key).some(r => r.mode === 'manual' && exEnKey(r.en) === exEnKey(en))) { dnToast('待辦裡已經有這一句了'); return; }
  exPush({ mode: 'manual', en }); dnToast(NC ? '已加入待辦：手動輸入 1 個搭配（到維護區請 AI 檢查並補例句）' : '已加入待辦：手動輸入 1 句（到維護區請 AI 檢查）');
}
function exAddAI() {
  if (!DN.exDraft) return;
  const n = Math.max(1, Math.min(20, parseInt((document.getElementById('ex-n') || {}).value) || 1));
  const note = String((document.getElementById('ex-note') || {}).value || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  exPush(note ? { mode: 'ai', n, note } : { mode: 'ai', n }); dnToast(`已加入待辦：請 AI 新增 ${n} ${DN.exDraft.block === 'newcol' ? '個搭配' : '句'}`);
}
function exDel(id) { EXL = exList().filter(r => r.id !== id); exSave(); dnToast('已刪除這一筆待辦'); render(); }
function exClearDone() { const n = exList().filter(exDone).length; if (!n) return; EXL = exList().filter(r => !exDone(r)); exSave(); dnToast(`已移除 ${n} 筆已完成`); render(); }

/* ---------- 維護區：待辦分組（依詳解所在那一篇）與提示詞 ---------- */
function exGroups() {
  const by = new Map();
  exList().forEach(r => {
    if (exDone(r)) return; const o = exEntry(r.text); if (!o) return;
    const qid = idOf(o.a), g = by.get(qid) || { qid, a: o.a, ents: new Map() }; by.set(qid, g);
    const k = dnKey(o.e.text || o.e.word), it = g.ents.get(k) || { e: o.e, recs: [] }; g.ents.set(k, it); it.recs.push(r);
  });
  return Array.from(by.values()).sort((p, q) => p.a.week - q.a.week || p.a.day - q.a.day);
}
const exLost = () => exList().filter(r => !exEntry(r.text));
function exItems(g) { // [{ e, text, us:[{ blk, key, lab, recs, ens }] }]
  return Array.from(g.ents.values()).map(it => {
    const us = [];
    it.recs.forEach(r => {
      let u = us.find(q => q.blk === r.block && exSame(q.key, r.key));
      if (!u) { const tg = exTarget(r); u = { blk: r.block, key: r.key, lab: r.lab, recs: [], ens: tg ? tg.ens : [] }; us.push(u); }
      u.recs.push(r);
    });
    return { e: it.e, text: String(it.e.text || it.e.word), us };
  });
}
function exPrompt(g, rng) {
  const x = g.a, lv = x.level || {}, sc = lv.score || 600, all = exItems(g), its = rng ? all.slice(rng[0], rng[1]) : all;
  const items = its.map((it, i) => {
    const e = it.e, head = [e.ipa, e.pos, e.zh].filter(Boolean).join(' ');
    return `${i + 1}. text="${it.text}"｜type=${e.type || (/\s/.test(it.text) ? 'phrase' : 'word')}${head ? `｜本字：${head}` : ''}\n` + it.us.map(u => {
      const cfg = EX_BLK[u.blk], kj = JSON.stringify(Object.assign({ block: u.blk }, u.key));
      if (cfg.add) { // 新增搭配：AI 要補 phrase／zh／（單字才要）ipa／例句
        const ml = u.recs.map(r => r.mode === 'manual' ? `      【手動輸入搭配】[id=${r.id}]："${r.en}"` : `      【請 AI 新增 ${r.n} 個搭配】[id=${r.id}]${r.note ? `｜使用者的要求：「${r.note}」` : ''}`), nA = u.recs.filter(r => r.mode === 'ai').reduce((s, r) => s + (r.n || 0), 0);
        return `   ▸ 常用搭配（新增，block 固定為 "newcol"）\n      現有搭配（不要重複）：${u.ens.length ? u.ens.join(' ／ ') : '（無）'}\n${ml.join('\n')}${nA ? `\n      → AI 新增合計 ${nA} 個搭配` : ''}`;
      }
      const lines = u.recs.map(r => r.mode === 'manual' ? `      【手動輸入】[id=${r.id}]："${r.en}"` : `      【請 AI 新增 ${r.n} 句】[id=${r.id}]${r.note ? `｜使用者的要求：「${r.note}」` : ''}`);
      const nAi = u.recs.filter(r => r.mode === 'ai').reduce((s, r) => s + (r.n || 0), 0);
      return `   ▸ ${cfg.name}${cfg.direct ? '區塊（新句子直接接在這個區塊最後面）' : '用法'}：${kj}\n      現有句子（不要重複）：${u.ens.length ? u.ens.join(' ／ ') : '（無）'}\n${lines.join('\n')}${nAi ? `\n      → AI 新增合計 ${nAi} 句` : ''}`;
    }).join('\n');
  }).join('\n');
  const tmpl = `{ "week": ${x.week}, "day": ${x.day}, "extra_vocab": [ { "text": "（與項目完全相同）", "example_add": [ { "block": "pos_uses", "pos": "n.", "zh": "（照抄上面的用法）", "examples": [ { "en": "…", "zh": "…" } ] }, { "block": "collocations", "phrase": "（照抄）", "examples": [ { "en": "…", "zh": "…" } ] }, { "block": "examples", "examples": [ { "en": "…", "zh": "…" } ] } ], "collocation_add": [ { "phrase": "…", "ipa": "（搭配只是單字才要）", "zh": "…", "example": { "en": "…", "zh": "…" } } ], "ex_done": [ { "id": "（待辦的 id）", "result": "added" } ] } ] }`;
  return [
    '你是 TOEIC 英語教材編輯。下面的單字／片語／句子「已經有詳解」，使用者想在某些用法底下「多加例句」。這次不要重寫詳解，只輸出要追加的例句；程式會把它們接在現有內容的最後面，不會改動既有句子。',
    '',
    `【程度】多益約 ${sc} 分${lv.cefr ? `（CEFR ${lv.cefr}）` : ''}`,
    '',
    '【規則】',
    `- 例句 8–15 字、商務情境、多益約 ${sc} 分的程度：用字與句型不要超過這個程度，不要用罕見字；中文一律繁體。`,
    '- 每句例句必須「真的用到那個用法」：詞性例句要用該詞性、多義例句要用該意思、搭配例句要用該搭配、屈折變化／相關字／近義片語／比較字詞的例句要用該字或片語本身。',
    '- 【手動輸入】是使用者自己打的句子（可能是語音輸入，會有錯字）。請檢查英文：拼字、文法、自然度、是否真的用到該用法。大致正確就保留原句（不要為了風格改寫）；有錯就改成正確的一句放進 examples；完全不通或與該用法無關，就不要放進 examples，ex_done 填 unclear。每一句都要補上繁體中文翻譯 zh。',
    '- 【請 AI 新增 N 句】：寫剛好 N 句新的例句，彼此情境不同（會議、郵件、出差、訂單…），不要和「現有句子」或這次其他句子重複。沒有數量上限，使用者要幾句就寫幾句。',
    '- 【使用者的要求：「…」】是使用者用中文寫的額外要求，請照它來寫那一筆的句子或搭配，優先於上面「一定要用到該用法」的規則。例如要求「寫一句可以取代 X 的同義說法的例句」，就用意思相同的其他字或說法造句（不是再用 X），並讓句意清楚對應 X 的意思；要求某個情境、語氣或句型，就照做。數量仍是 N 句（個）；要求看不懂或做不到時，ex_done 填 unclear。',
    '- 同一個用法同時有手動輸入與 AI 新增時，全部放進同一個 example_add 物件的 examples 陣列（手動輸入的在前）。',
    '- 英文句子重複的，程式合併時會自動略過；請盡量不要重複。',
    '- 【手動輸入搭配】是使用者自己打的搭配（可能有錯字）：檢查拼字與是否是自然、多益常見的搭配；大致正確就保留原樣，有錯就改成正確的說法；完全不是搭配或不通，就不要放進 collocation_add，ex_done 填 unclear。【請 AI 新增 N 個搭配】：寫剛好 N 個多益常見、商務情境的新搭配，不要和「現有搭配」重複，也不要自己湊數（真的沒有合適的就少寫，ex_done 填 covered）。',
    '- 每個新搭配都要有：phrase（英文）、zh（繁體中文意思）、example（en＋zh，8–15 字、商務情境，必須真的用到這個搭配，且不要和該字現有句子重複）；搭配本身若只是單字（沒有空格）要加美式 ipa，片語不用。新搭配放進 collocation_add（block 為 newcol 的項目不要放進 example_add）。',
    '',
    '【要處理的項目】（text 必須與下面完全相同；用法的 block、pos、zh、phrase、w、label 要「逐字照抄」下面標示的 JSON，程式靠它們找到要加在哪一筆）',
    items,
    '',
    '【輸出規則】',
    '- 每個項目輸出一筆 { "text", "example_add", "collocation_add", "ex_done" }；除了 text、example_add、collocation_add、ex_done 這四個欄位不要出現任何其他欄位（zh、ipa、examples、collocations… 出現了合併時會被擋下）；沒有新增搭配的項目不要輸出 collocation_add；沒有要追加例句的項目不要輸出 example_add（只新增搭配時，只要 text、collocation_add、ex_done）。',
    '- example_add 每個用法一筆：{ "block": "…", 照抄的 pos＋zh（或 phrase、或 w）, "examples": [ { "en": "…", "zh": "…" } ] }；block 是 examples 或 paraphrase 時只要 block 與 examples。',
    '- ex_done：每個待辦 id 各一筆 { "id": "（照抄）", "result": "added｜covered｜unclear" }。added＝已寫進 examples（手動句檢查後保留或改正，或 AI 已新增）；covered＝與現有句子重複或不需要新增，沒有放進 examples；unclear＝句子看不懂或與用法無關，沒有處理。',
    '',
    '【輸出格式】',
    `請直接產生一個「可下載的 JSON 檔案」，檔名 w${x.week}d${x.day}_extra.json（UTF-8、純 JSON，不要包 markdown 程式碼框）。聊天裡只需一句話說明檔案已產生，不要貼出全文。若你無法產生檔案，才改成只輸出一個 json 程式碼區塊（${FENCE}json … ${FENCE}），區塊外不加任何文字。內容是單一物件，extra_vocab 依上面項目順序、每項一筆；不要輸出文章的其他欄位。檔案內容格式：`,
    FENCE + 'json', tmpl, FENCE
  ].join('\n');
}
function exPromptFor(qid, mode) { // mode：copy＝依「每批最多」分批；download＝整篇全部
  const g = exGroups().find(q => q.qid === qid); if (!g) return null;
  const its = exItems(g);
  if (mode === 'download') return { text: exPrompt(g, null), msg: '' };
  const b = dnBatchPick('ex:' + qid, its.map(o => o.text + o.us.map(u => u.recs.map(r => r.id).join('+')).join(',')).join('|'), its.length);
  return { text: exPrompt(g, b.nb > 1 ? [b.lo, b.hi] : null), msg: b.nb > 1 ? dnBatchMsg(b, b.hi - b.lo) : '已複製例句追加提示詞，貼給 AI' };
}
function exCopy(qid) { const p = exPromptFor(qid, 'copy'); if (!p) return; auCopy(p.text); dnToast(p.msg); }
function exDownload(qid) {
  const p = exPromptFor(qid, 'download'), g = exGroups().find(q => q.qid === qid); if (!p) return;
  dnDownload(`w${g.a.week}d${g.a.day}_example_add_prompt.txt`, p.text, 'text/plain;charset=utf-8'); dnToast('已下載提示詞（整篇全部，不分批）');
}
function exSec() { // 掛在「入庫彙整」頁與「新單字」頁
  const gs = exGroups(), lost = exLost(), done0 = exList().filter(exDone), n = exList().length - done0.length - lost.length, done = mtTodo() ? [] : done0;
  if (!gs.length && !lost.length && !done.length) return '';
  const recHtml = r => `<div class="flex items-start gap-1.5 text-xs"><span class="shrink-0">${r.mode === 'manual' ? '✍' : '🤖'}</span><span class="break-words">${r.mode === 'manual' ? `手動輸入：${esc(r.en)}` : `請 AI 新增 ${r.n} ${r.block === 'newcol' ? '個搭配' : '句'}${r.note ? '：' + esc(r.note) : ''}`}</span><button onclick="exDel('${r.id}')" class="shrink-0 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-600 text-[0.6875rem] text-slate-500 hover:text-rose-600 hover:border-rose-400" title="刪除這一筆待辦">🗑 刪除</button></div>`;
  let h = `<section class="${card} p-4 mb-4"><h3 class="font-bold text-sm">➕ 例句追加 <span class="text-xs font-normal text-slate-400">${n}</span></h3>
    <p class="text-xs text-slate-500 mt-1 leading-relaxed">在詳解頁各用法後面按「＋ 例句」加進來的待辦（手動輸入的句子與「請 AI 新增 N 句」）。複製或下載提示詞給 AI：手動輸入的句子由 AI 檢查並補中文翻譯，AI 回傳只追加的 JSON（存成 <code>w?d?_extra.json</code>），用 json_merge_合併JSON.py 合併後，句子就會顯示在該用法底下；英文重複的會自動略過。</p><div class="mt-2">${dnCapCtl()}</div>`;
  gs.forEach(g => {
    const its = exItems(g);
    h += `<div class="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800"><div class="flex flex-wrap items-center justify-between gap-2"><button onclick="dnGoArt('${g.qid}')" class="font-bold text-sm text-indigo-600 dark:text-indigo-400 underline cursor-pointer">${esc(dnArtLabel(g.qid))}</button><div class="flex gap-1.5"><button onclick="exCopy('${g.qid}')" class="${btn} ${dnPri} !py-1 !px-2.5 text-xs">複製 AI 提示詞（${its.length}${dnCapTag(its.length)}）</button><button onclick="exDownload('${g.qid}')" class="${btn} ${dnLine} !py-1 !px-2.5 text-xs">下載提示詞</button></div></div>
      <div class="mt-2 space-y-2">${its.map(it => `<div><button onclick="dnOpenExtra('${g.qid}',this.dataset.t)" data-t="${esc(it.text)}" class="font-bold text-xs underline decoration-dotted cursor-pointer">${esc(it.text)}</button>${it.us.map(u => `<div class="ml-2 mt-1"><div class="text-[0.6875rem] text-slate-500">${esc(EX_BLK[u.blk].name)}${u.lab && !EX_BLK[u.blk].direct ? '：' + esc(u.lab.replace(/^[^：]*：/, '')) : ''}</div>${u.recs.map(recHtml).join('')}</div>`).join('')}</div>`).join('')}</div></div>`;
  });
  if (lost.length) h += `<div class="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800"><p class="text-xs text-rose-600">找不到這些字的詳解（可能已被刪除），可以取消：</p>${lost.map(r => `<div class="flex items-center gap-1.5 text-xs mt-1"><b>${esc(r.text)}</b> ${esc(r.lab || '')}<button onclick="exDel('${r.id}')" class="text-slate-400 hover:text-rose-600" title="取消">✕</button></div>`).join('')}</div>`;
  if (done.length) h += `<div class="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2"><p class="text-xs text-emerald-700 dark:text-emerald-400">✔ 已完成（已合併進 daily.json）${done.length} 筆</p><button onclick="exClearDone()" class="${btn} !py-1 !px-2.5 text-xs bg-emerald-600 text-white hover:bg-emerald-700">移除已完成</button></div>`;
  return h + '</section>';
}

/* ======================= ＋ 自訂發音（不用 AI） =======================
   詳解頁標題的「＋」：輸入想念的文字 → 下載 JSON → json_merge_合併JSON.py 合併（say_add）→ extra_vocab 那一筆的 says:[{say}]。
   音檔：audio/daily/words/{dnSlug(文字)}.mp3（共用發音庫，檔名只看文字，增減項目不會改名）。 */
const SAY_KEY = 'toeicSayV1';
let SAY_OPEN = '';
const SAY_CLS = 'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-base mt-2';
const sayList = () => { try { const a = JSON.parse(localStorage.getItem(SAY_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
const saySave = a => { try { localStorage.setItem(SAY_KEY, JSON.stringify(a)); } catch (e) { dnToast('瀏覽器無法儲存，請先下載 JSON'); } };
const sayClean = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const sayFile = s => dnSlug(s) + '.mp3';
function sayCtx() { // → { D, art, text, rows, pend }；沒有詳解＝null
  const D = dnDetailData(); if (!D || !D.ex) return null;
  const art = D.src || D.x, text = String(D.ex.text || D.ex.word || D.e.text);
  const rows = new Map();
  (Array.isArray(D.ex.says) ? D.ex.says : []).forEach(o => { if (o && o.say) rows.set(dnNorm(o.say), Object.assign({}, o)); });
  const pend = sayList().filter(r => { if (dnNorm(r.text) !== dnNorm(text)) return false; const m = rows.get(dnNorm(r.say)); return !m || (r.zh && sayClean(r.zh) !== sayClean(m.zh)) || (r.ipa && sayClean(r.ipa) !== sayClean(m.ipa)); });
  pend.forEach(r => { const k = dnNorm(r.say), o = Object.assign({}, rows.get(k), { say: r.say, id: r.id }); if (r.zh) o.zh = r.zh; if (r.ipa) o.ipa = r.ipa; rows.set(k, o); });
  return { D, art, text, rows: [...rows.values()], pend };
}
/* ---------- 音標／中文草稿：只用詳解資料裡已有的內容，不用 AI；查不到就留空讓使用者自己填 ---------- */
const SAY_FN = { the: 'ðə', a: 'ə', an: 'ən', and: 'ənd', to: 'tə', of: 'əv', very: 'ˈveri', she: 'ʃi', in: 'ɪn', on: 'ɑːn', for: 'fɔːr', by: 'baɪ', is: 'ɪz' };
const SAY_POS = { to: 'v.', the: 'n.', a: 'n.', an: 'n.', very: 'adj.', she: 'v.' };
function sayFind(w, pos) { // 這個拼法（可指定詞性）在詳解／核心單字裡的 { ipa, zh, pos, base }
  const found = [];
  for (const x of dnArts()) for (const e of [...(x.extra_vocab || []), ...(x.vocab || [])]) {
    if (!e || typeof e !== 'object') continue;
    const base = dnNorm(e.lemma || e.text || e.word);
    for (const o of [...(e.pos_uses || []), e, ...(e.forms || [])]) {
      if (!o || !o.ipa) continue;
      const sp = dnNorm(o.w || (o === e ? (e.text || e.word) : base));
      if (sp === w) found.push({ ipa: String(o.ipa).replace(/[\/\[\]]/g, ''), zh: o.zh || '', pos: o.pos || '', base });
    }
  }
  return (pos && found.find(f => f.pos === pos)) || found[0] || null;
}
function sayDraft(say) {
  const ws = dnNorm(say).match(/[a-z]+(?:['’-][a-z]+)*/g) || [], ipa = [], zh = new Map(), bases = new Set();
  let ok = ws.length > 0;
  ws.forEach((w, i) => {
    if (SAY_FN[w]) { const vowel = /^[aeiou]/.test(ws[i + 1] || ''); ipa.push(w === 'the' && vowel ? 'ði' : w === 'to' && vowel ? 'tu' : SAY_FN[w]); return; }
    const f = sayFind(w, SAY_POS[ws[i - 1]]);
    if (!f) { ok = false; bases.add(w); return; }
    ipa.push(f.ipa); bases.add(f.base); if (f.zh) zh.set(f.pos + ' ' + f.zh, 1);
  });
  return { ipa: ok ? '/' + ipa.join(' ') + '/' : '', zh: ok && bases.size === 1 ? [...zh.keys()].join('；') : '' }; // 中文只在「同一個字」的組合自動帶入，一般句子不猜
}
function sayRow(C, o) {
  const f = sayFile(o.say), has = VW.files && VW.files.has(f), btn = `${dnSm} !px-2 !py-0.5`;
  return `<div class="flex items-start gap-2 py-2 border-t border-slate-100 dark:border-slate-800"><button onclick="vplay('${idOf(C.art)}', this.dataset.w, '', this.dataset.w)" data-w="${esc(o.say)}" data-zh="${esc(o.zh || '')}" data-ipa="${esc(o.ipa || '')}" class="text-slate-400 hover:text-indigo-600 shrink-0" aria-label="發音">🔊</button><div class="min-w-0 flex-1"><p class="text-sm font-semibold break-words">${esc(o.say)}</p>${o.ipa ? `<p class="text-sm text-slate-500 break-words">${esc(o.ipa)}</p>` : ''}${o.zh ? `<p class="text-sm break-words">${esc(o.zh)}</p>` : ''}<p class="text-[0.6875rem] text-slate-400 break-all">words/${esc(f)}　${has ? '✓ 已有音檔' : '尚無音檔'}${o.id ? '　⏳ 尚未合併' : ''}</p><div class="flex flex-wrap gap-2 mt-1"><button data-f="${esc(f)}" onclick="sayCopy(this.dataset.f)" class="${btn}">複製檔名</button><button data-s="${esc(o.say)}" onclick="sayEdit(this.dataset.s)" class="${btn}">編輯</button>${o.id ? `<button data-id="${esc(o.id)}" onclick="sayDel(this.dataset.id)" class="${btn}">刪除</button>` : ''}</div></div></div>`;
}
function sayBox(C) {
  const el = document.createElement('section'); el.id = 'say-box'; el.className = card + ' p-4 md:p-5 mb-3';
  const open = SAY_OPEN === dnNorm(C.text);
  el.innerHTML = `<h3 class="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">自訂發音</h3>${C.rows.map(o => sayRow(C, o)).join('')}
    ${open ? `<div class="mt-2"><input id="say-in" type="text" autocomplete="off" placeholder="例如 the transport and to transport" oninput="sayPreview(this.value)" onkeydown="if(event.key==='Enter')sayAdd()" class="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-base"><p id="say-fn" class="text-[0.6875rem] text-slate-400 mt-1 break-all"></p><button onclick="sayCopyInput()" class="${dnSm} mt-1 mr-2">複製檔名</button><input id="say-ipa" type="text" autocomplete="off" placeholder="音標（可留空）" oninput="this.dataset.typed=1" class="${SAY_CLS}"><input id="say-zh" type="text" autocomplete="off" placeholder="中文翻譯（可留空）" oninput="this.dataset.typed=1" class="${SAY_CLS}"><button onclick="sayAdd()" class="${dnSm} mt-2">儲存這組發音</button></div>` : ''}
    ${sayOut(C).length ? `<button onclick="sayDownload()" class="${dnSm} mt-2">${sayOut(C).some(sayLack) ? `⬇ 下載給 AI 補齊（${sayOut(C).filter(sayLack).length} 組缺中文或音標）` : `⬇ 下載 JSON，可直接合併（${sayOut(C).length} 組）`}</button>` : ''}`;
  return el;
}
function sayPreview(v) {
  const p = document.getElementById('say-fn'), valid = /[A-Za-z0-9]/.test(v);
  if (p) p.textContent = valid ? '檔名：audio/daily/words/' + sayFile(sayClean(v)) : '';
  const d = valid ? sayDraft(v) : { ipa: '', zh: '' };
  ['ipa', 'zh'].forEach(k => { const i = document.getElementById('say-' + k); if (i && !i.dataset.typed) i.value = d[k]; });
}
const sayCopy = f => { auCopy(f); dnToast('已複製 ' + f); };
function sayCopyInput() {
  const i = document.getElementById('say-in'), v = sayClean(i && i.value);
  if (!/[A-Za-z0-9]/.test(v)) { dnToast('請先輸入要發音的英文'); return; }
  sayCopy(sayFile(v));
}
function sayRedraw() { const b = document.getElementById('say-box'); if (b) b.remove(); sayInject(); }
function sayToggle() {
  const C = sayCtx(); if (!C) return;
  SAY_OPEN = SAY_OPEN === dnNorm(C.text) ? '' : dnNorm(C.text);
  sayRedraw();
  const i = document.getElementById('say-in'); if (i) i.focus();
}
function sayEdit(say) {
  const C = sayCtx(); if (!C) return;
  const o = C.rows.find(r => dnNorm(r.say) === dnNorm(say)); if (!o) return;
  SAY_OPEN = dnNorm(C.text); sayRedraw();
  const i = document.getElementById('say-in'); if (!i) return;
  i.value = o.say; i.readOnly = true; sayPreview(o.say); // 文字決定檔名，編輯時不可改
  ['ipa', 'zh'].forEach(k => { const f = document.getElementById('say-' + k); if (o[k]) { f.value = o[k]; f.dataset.typed = 1; } });
  document.getElementById('say-zh').focus();
}
function sayAdd() {
  const C = sayCtx(), i = document.getElementById('say-in'); if (!C || !i) return;
  const say = sayClean(i.value), zh = sayClean(document.getElementById('say-zh').value), bare = sayClean(document.getElementById('say-ipa').value).replace(/^\/+|\/+$/g, '');
  if (!/[A-Za-z0-9]/.test(say)) { dnToast('請輸入要發音的英文'); return; }
  if (!i.readOnly && C.rows.some(o => dnNorm(o.say) === dnNorm(say))) { dnToast('這組發音已經有了，請按「編輯」'); return; }
  const a = sayList().filter(r => !(dnNorm(r.text) === dnNorm(C.text) && dnNorm(r.say) === dnNorm(say)));
  a.push({ id: 's' + Date.now().toString(36), text: C.text, say, zh, ipa: bare ? '/' + bare + '/' : '', t: Date.now() }); saySave(a);
  sayRedraw();
}
function sayDel(id) { saySave(sayList().filter(r => r.id !== id)); sayRedraw(); }
const sayLack = o => !sayClean(o.zh) || !sayClean(o.ipa);
const sayOut = C => C.rows.filter(o => o.id || sayLack(o)); // 要下載的：還沒合併的＋缺中文或音標的
function sayDownload() {
  const C = sayCtx(); if (!C) return;
  const list = sayOut(C); if (!list.length) return;
  if (isLib(C.art)) { dnToast('TSL 字庫的字沒有週次，這個合併方式不支援'); return; }
  const { week, day } = C.art, n = list.filter(sayLack).length;
  const file = `w${week}d${day}_extra_say-${dnSlug(C.text)}.json`;
  const items = list.map(o => n ? { say: o.say, zh: o.zh || '', ipa: o.ipa || '' } : Object.assign({ say: o.say }, { zh: o.zh, ipa: o.ipa }));
  const data = { week, day, extra_vocab: [{ text: C.text, say_add: items }] };
  const prompt = n ? { _說明: [
    '你是 TOEIC 英語教材編輯。請把下面 say_add 裡空白的 zh（中文翻譯）與 ipa（音標）填好，回傳可下載的純 JSON 檔案，檔名 ' + file + '。',
    'zh：繁體中文，翻譯 say 這段文字本身；若是同一個字不同詞性的組合，依 say 裡的順序寫出各詞性的意思（例：名詞：運輸；動詞：運送）。',
    'ipa：美式 IPA，整段前後用一組斜線包住、單字之間空一格；同字不同音要依詞性分開標（the record 與 to record 念法不同）；g 用 ɡ，短 e 寫 e。',
    '只填空白欄位：say 一個字都不能改（音檔檔名依它產生），已有內容的 zh／ipa 原樣保留，不要增刪或調換項目。',
    '回傳內容只留 week、day、extra_vocab（拿掉 _說明），不要包 markdown 程式碼框，也不要加其他欄位。'
  ], _參考: { 單字: C.text, 中文: C.D.ex.zh || '', 文章: C.D.x.passage || '' } } : {};
  const name = n ? file.replace('.json', '_給AI.json') : file;
  dnDownload(name, JSON.stringify(Object.assign(prompt, data), null, 2), 'application/json');
  dnToast(n ? `已下載 ${name}：請整個檔案交給 AI，合併它回傳的檔` : `已下載 ${name}：可直接合併`);
}
function sayInject() {
  const main = document.getElementById('main'); if (!main) return;
  const root = document.getElementById('detail-text');
  if (typeof cur === 'undefined' || cur.view !== 'detail' || !root) return;
  const C = sayCtx(), h2 = root.querySelector('header h2'); if (!C || !h2) return;
  // 標題原本的「＋」換成這個功能
  h2.querySelectorAll('button:not(.say-plus)').forEach(b => { if (/^[＋+]$/.test(b.textContent.trim())) b.remove(); });
  if (!h2.querySelector('.say-plus')) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'say-plus text-slate-400 hover:text-indigo-600 text-xl align-middle ml-1';
    b.textContent = '＋'; b.title = '新增自訂發音'; b.setAttribute('aria-label', '新增自訂發音'); b.onclick = sayToggle; h2.appendChild(b);
  }
  if (!root.querySelector('#say-box') && (C.rows.length || SAY_OPEN === dnNorm(C.text))) root.querySelector('header').after(sayBox(C));
}
(function () {
  let q = 0;
  const run = () => { q = 0; try { sayInject(); } catch (e) { console.error(e); } };
  const start = () => { const m = document.getElementById('main'); if (!m) return; new MutationObserver(() => { if (!q) q = requestAnimationFrame(run); }).observe(m, { childList: true, subtree: true }); run(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

/* 不顯示「下面各詞性／意思的 🔊 念的是帶詞性的小片語…先用機器念。」
   直接比對畫面文字再刪掉那一段，不管它拆成幾個標籤、有沒有換行。 */
(function () {
  const RE = /下面各詞性[\s\S]{0,200}?機器[念唸]。?/;
  function strip() {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: n => /^(SCRIPT|STYLE|TEXTAREA)$/.test(n.parentNode.nodeName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    const parts = []; let all = '', n;
    while ((n = w.nextNode())) { parts.push({ n, at: all.length }); all += n.nodeValue; }
    const m = RE.exec(all); if (!m) return;
    const pos = i => { for (let k = parts.length - 1; k >= 0; k--) if (parts[k].at <= i) return [parts[k].n, i - parts[k].at]; };
    const r = document.createRange(), a = pos(m.index), z = pos(m.index + m[0].length - 1);
    r.setStart(a[0], a[1]); r.setEnd(z[0], z[1] + 1); r.deleteContents();
  }
  const start = () => { new MutationObserver(strip).observe(document.body, { childList: true, subtree: true, characterData: true }); strip(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
