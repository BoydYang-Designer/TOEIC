/* newwords.js — TOEIC Daily Coach 的「🆕 新單字」
   載入順序：audio.js → timing.js → speak.js → notes.js → newwords.js → tsl.js → daily.js
   依賴（執行時才用到）：daily.js／notes.js 的全域 S／save／cur／DATA／idOf／esc／card／btn／main／render／speak／spStop／skStopAll／auCopy／
   dnKey／dnId／dnArr／dnArts／dnArt／dnMarks／dnBanked／dnExtraOf／dnFindExtra／dnFindExtraAny／dnExtraSrc／dnCtxOf／dnPrompt／dnModal／dnClose／dnToast／dnNav／dnGoArt／dnOpenExtra／dnInp／dnLine／dnPri／dnSm／dnChip／tslMap／tslNz

   資料：localStorage 鍵 toeicNewWordsV1（鍵名以 toeic 開頭 → cloud-sync.js 會自動同步；是「每筆都有 id 的陣列」，兩台裝置都有新增時會依 id 自動合併，不會跳衝突視窗）
     { id:'n…', text, type:'word|phrase', note, created, updated, t, base:[建立當下已有的文章 id], bx?（base 的完整清單，範圍寫法，見 nwEnc）, noauto?, own?, proper? }
     proper＝1：專有名詞（地名、人名、公司名）。新增時勾「🌏 專有名詞」→ 保留大小寫（不會把 Tokyo 轉成 tokyo）；被文章採用後入庫項目也帶 proper:1，
     提示詞（notes.js dnPrompt）改用專有名詞模板，AI 寫回的詳解多 proper:true＋pk（json_merge_合併JSON.py 驗證）
     mv＝'w1d1'：從那一篇的「🔗 詳解延伸」移過來的（daily.js 的 exrMove）。原本的詳解與練習紀錄都還在，但不因為「已有詳解」就算已採用：維持「待採用」，等之後的新文章（不在 base 裡的）用到
     own＝1（原形已在庫時入庫變化形／衍生字會自動加，見 nwSoloBase；首頁加入的先記 ck＝1，打開 Daily 時才判斷）：想讓這個字獨立產生詳解，不要當成「收在別的字的屈折變化／衍生字裡」。它維持「待採用」，等新文章採用後才入庫（掛在那篇新文章底下）
   寫回主檔（daily.json）的欄位：extra_vocab 每筆可加 nw_done:[{ id, result:'added|covered|unclear', fix? }]
     → 由「入庫彙整」產生的 AI 提示詞要求 AI 回傳；網頁看到 nw_done 含該 id，就把這個新單字標為「已更新、可移除」。

   新單字的狀態（nwStatus）
     pending     待採用：還沒被任何文章採用、也還不在庫 → 會列進「新增文章」提示詞的「我的新單字」（優先於 TSL 候選字）
     waitdetail  已入庫、等 AI 詳解：有備註，但詳解還沒寫回 → 備註會隨詳解提示詞交給 AI
     supplement  待補充詳解：已有詳解，但備註還沒被 AI 處理 → 在「入庫彙整」的「新單字補充」複製提示詞
     updated     已更新：AI 已處理備註（added／covered／unclear）→ 可移除
     removable   已被文章採用或已在庫，且沒有備註要處理 → 可移除 */

const NW_KEY = 'toeicNewWordsV1';
const NW_OWN_NOTE = '使用者要求：請當成獨立入庫項目寫完整詳解，lemma 用它自己，不要併進其他字的詳解';
const NW_POOL = 5; // 每篇新文章最多優先帶入幾個新單字
let NW = null, NW_TM = null, NW_REC = null;
const nwList = () => { if (NW) return NW; try { NW = JSON.parse(localStorage.getItem(NW_KEY) || '[]'); } catch (e) { NW = []; } if (!Array.isArray(NW)) NW = []; return NW = bmNwInject(NW); }; // 加上題庫檔裡「有詳解、還沒有文章用過」的（bankmarks.js）
/* base（建立當下已有的文章）每個字都是一長串，615 個字就超過雲端單一份約 1 MB 的上限 → 完整清單改用範圍寫法存在 bx，例 "1-30:1-7;101:8-9"＝第 1–30 週的第 1–7 天、第 101 週的 8-1、8-2。
   base 仍是陣列，只留「會影響判斷」的文章（舊文稿裡有這個字、或那篇已有它的詳解），還沒更新的裝置照樣讀得懂。讀的時候一律用 nwBase(n)。 */
function nwRng(a) { const s = [...new Set(a)].sort((x, y) => x - y), o = []; for (let i = 0; i < s.length;) { let j = i; while (s[j + 1] === s[j] + 1) j++; o.push(i === j ? s[i] : s[i] + '-' + s[j]); i = j + 1; } return o.join(','); }
function nwEnc(ids) {
  const W = new Map(), G = new Map(), rest = [];
  ids.forEach(id => { const m = /^w(\d+)d([1-7]|8-(\d+))$/.exec(id); if (!m) { rest.push(id); return; } const w = +m[1]; if (!W.has(w)) W.set(w, []); W.get(w).push(m[3] ? 7 + +m[3] : +m[2]); });
  W.forEach((d, w) => { const k = nwRng(d); if (!G.has(k)) G.set(k, []); G.get(k).push(w); });
  return [...G].map(([d, w]) => nwRng(w) + ':' + d).join(';') + (rest.length ? '|' + rest.join(',') : '');
}
const NW_DEC = new Map();
function nwDec(s) {
  if (NW_DEC.has(s)) return NW_DEC.get(s);
  const [a, r] = String(s).split('|'), out = (r || '').split(',').filter(Boolean), ex = t => t.split(',').flatMap(q => { const [x, y] = q.split('-').map(Number), o = []; for (let i = x; i <= (y || x); i++) o.push(i); return o; });
  a.split(';').filter(Boolean).forEach(g => { const [w, d] = g.split(':'), D = ex(d); ex(w).forEach(x => D.forEach(y => out.push(`w${x}d${y > 7 ? '8-' + (y - 7) : y}`))); });
  NW_DEC.set(s, out); return out;
}
const nwBase = n => new Set((n.bx ? nwDec(n.bx) : []).concat(n.base || []));
function nwPack(n) { // 把一長串 base 換成 bx；已經換過、或本來就很短的不動
  if (!n || n.bx || !Array.isArray(n.base) || n.base.length < 12 || !DATA.length) return false;
  const bx = nwEnc(n.base), a = new Set(n.base), b = new Set(nwDec(bx)); if (a.size !== b.size || [...a].some(x => !b.has(x))) return false; // 還原不回來就不換
  const re = nwRe(n.text, n.proper), k = dnKey(n.text);
  n.base = DATA.filter(x => a.has(idOf(x)) && ((re && re.test(String(x.passage || ''))) || (n.mv && (dnFindExtra(x, n.text) || (x.vocab || []).some(v => dnKey(v.word) === k))))).map(idOf);
  n.bx = bx; return true;
}
function nwPackDirty() { // 開啟網頁時：只處理本來就還沒上傳的清單（已同步的裝置不動，以免拿舊的蓋掉雲端較新的）
  try { const m = JSON.parse(localStorage.getItem('syncMetaV1') || '{}'); if (!(m.dirty || {})[NW_KEY]) return; if (nwList().some(n => n && !n.bx && (n.base || []).length >= 12)) csQuiet(nwSave); } catch (e) { console.error(e); }
}
const nwSave = () => { try { nwList().forEach(nwPack); } catch (e) { console.error(e); } try { localStorage.setItem(NW_KEY, JSON.stringify(bmNwOut(nwList()))); } catch (e) {} };
const nwTouch = n => { n.updated = Date.now(); n.t = n.updated; };
const nwHasNote = n => !!String(n.note || '').trim();

/* ---------- 舊「單字紀錄」（index.html 舊版，鍵 toeicVocabV1）→ 併入新單字 ----------
   id 固定為 'nv_' + 舊 id：每台裝置各搬一次也不會重複（雲端同步依 id 合併）。舊鍵不動，當備份。
   nwMigratedV1（不以 toeic 開頭 → 不同步）記這台裝置搬過哪些，搬過後你刪掉新單字也不會又被加回來。 */
function nwMigrate() {
  let old; try { old = JSON.parse(localStorage.getItem('toeicVocabV1') || '[]'); } catch (e) { return 0; }
  if (!Array.isArray(old) || !old.length) return 0;
  let done = []; try { done = JSON.parse(localStorage.getItem('nwMigratedV1') || '[]'); } catch (e) {}
  const doneSet = new Set(done), have = new Set(nwList().map(n => n.id)), base = DATA.map(idOf);
  let add = 0;
  old.slice().reverse().forEach(o => {
    if (!o || !o.id || doneSet.has(o.id)) return;
    doneSet.add(o.id);
    const text = nwNormText(o.word), note = String(o.note || '').trim(), id = 'nv_' + o.id;
    if (!text || have.has(id)) return;
    if (nwList().some(n => dnKey(n.text) === dnKey(text) && String(n.note || '').trim() === note)) return;
    const tm = Number(o.t) || Date.now();
    nwList().push({ id, text, type: /\s/.test(text) ? 'phrase' : 'word', note, created: tm, updated: tm, t: tm, base });
    have.add(id); add++;
  });
  try { localStorage.setItem('nwMigratedV1', JSON.stringify([...doneSet])); } catch (e) {}
  if (add) { nwSave(); if (typeof dnToast === 'function') dnToast('已把舊「單字紀錄」的 ' + add + ' 個字併入新單字'); }
  return add;
}

/* ---------- 比對工具 ---------- */
function nwTslHit(text) { // TSL 核心單字（含 -s／-ed／-ing 等變化形）→ { w, r } 或 null
  if (typeof TSL_WORDS === 'undefined' || typeof tslMap !== 'function') return null;
  if (!NW_TM) NW_TM = tslMap();
  return (NW_TM && NW_TM.get(tslNz(text))) || null;
}
const nwEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function nwTok(t) { // 單字 → 含常見屈折變化的樣式
  const b = nwEsc(t), a = [b + '(?:s|es|d|ed|ing|er|ers|ly)?'];
  if (/e$/.test(t)) a.push(nwEsc(t.slice(0, -1)) + '(?:ing|er|ers)');
  if (/[^aeiou]y$/.test(t)) a.push(nwEsc(t.slice(0, -1)) + '(?:ies|ied|ier|ily)');
  if (/[^aeiou][aeiou][^aeiouwxy]$/.test(t)) a.push(b + t.slice(-1) + '(?:ed|ing|er|ers)');
  return '(?:' + a.join('|') + ')';
}
function nwRe(text, proper) {
  if (proper) { // 專有名詞：精確比對（區分大小寫、不加 -s/-ed/-ing），Reading 不會誤中 reading
    const t = String(text).trim().replace(/\s+/g, ' '); if (!t) return null;
    try { return new RegExp('(?<![A-Za-z0-9])' + nwEsc(t).replace(/ /g, '\\s+') + '(?![A-Za-z0-9])'); } catch (e) { return null; }
  }
  const w = String(text).toLowerCase().match(/[a-z0-9]+(?:['’-][a-z0-9]+)*/g) || [];
  if (!w.length) return null;
  try { return new RegExp('\\b' + w.map(nwTok).join('[\\s-]+') + '\\b', 'i'); } catch (e) { return null; }
}
function nwFindArt(n) { // 這個新單字被哪一篇文章採用：核心單字／詳解（一律算）、文稿裡出現（只算建立之後才有的文章）
  const k = dnKey(n.text), base = nwBase(n);
  for (const a of dnArts()) {
    if (isLib(a) || (n.mv && base.has(idOf(a)))) continue; // 字庫（通用詳解）不算被文章採用；從詳解延伸移過來的（mv）只看之後的新文章
    if ((a.vocab || []).some(v => dnKey(v.word) === k)) return { x: a, via: 'vocab' };
    if (dnFindExtra(a, n.text)) return { x: a, via: 'extra' };
  }
  const re = nwRe(n.text, n.proper); if (!re) return null;
  for (const a of dnArts()) {
    if (base.has(idOf(a))) continue;
    const m = re.exec(String(a.passage || '')); if (m) return { x: a, via: 'passage', hit: m[0], from: m.index };
  }
  return null;
}
function nwCovered(text, noLib) { // 這個拼法已收在別的字詳解的屈折變化／衍生字裡（noLib＝不算字庫：字庫只是通用詳解，不代表被文章採用）
  const k = dnKey(text);
  for (const a of dnArts()) for (const e of (noLib && isLib(a) ? [] : dnExtraOf(a))) if (dnArr(e.forms).concat(dnArr(e.derived)).some(f => f && f.w && dnKey(f.w) === k)) return { a, e };
  return null;
}
/* 原形已在庫（入庫清單／核心單字／詳解），又另外入庫它的變化形或衍生字 → 自動放進「單獨入庫」，做自己的詳解。
   回傳在庫的那個字；這個字自己已在庫（只差 -s 也算同一字）、或找不到在庫的原形，回傳 ''。 */
function nwSoloBase(text) {
  const t = String(text || '').trim(); if (!t || dnBanked(t)) return '';
  const B = typeof wfBases === 'function' ? wfBases(t) : null, b = B && B.list.find(w => dnBanked(w)); if (b) return b;
  const c = nwCovered(t); return c ? String(c.e.text || c.e.word) : ''; // 收在別的字詳解的變化形／衍生字裡
}
const nwSoloN = (t, proper) => !proper && nwSoloBase(t) ? { own: 1 } : {};    // 新單字要多存的欄位
const nwSoloM = (t, type) => type !== 'sentence' && !PN.isName(t) && nwSoloBase(t) ? { solo: 1 } : {}; // 文章／詳解頁圈選入庫（S.marks）要多存的欄位
const nwSoloMsg = t => `已放進「🆕 新單字 → 單獨入庫」：${t} 會有自己的詳解`;
const nwSoloHas = k => nwList().some(n => n.own && dnKey(n.text) === k);
function nwSoloMarks() { // 圈選入庫、要做自己的詳解但還沒寫回的（新單字清單已有同一個字就不重複列）
  return dnMarks().filter(m => m && m.solo && !m.own && dnArt(m.qid) && dnIsPrimary(m) && !dnMerged(m) && !nwSoloHas(dnKey(m.text)));
}
function nwSoloCopy(id) { // 只複製這個字的詳解提示詞（用它所在那一篇的句子）
  const m = dnMarks().find(q => q.id === id); if (!m) return;
  auCopy(dnPrompt(m.qid, new Set([dnKey(m.text)]))); dnToast(`已複製「${m.text}」的詳解提示詞，貼給 AI`);
}
function nwSoloMarkRow(m) {
  return `<div class="py-3 flex items-start gap-2"><button onclick="speak(this.dataset.t)" data-t="${esc(m.text)}" class="text-slate-400 hover:text-indigo-600 text-lg shrink-0 mt-0.5" aria-label="發音">🔊</button>
    <div class="min-w-0 flex-1"><div class="flex flex-wrap items-center gap-1.5"><b class="text-base break-words">${esc(m.text)}</b><span class="${dnChip}">${m.type === 'phrase' ? '片語' : '單字'}</span><span class="text-[0.6875rem] font-semibold rounded px-1.5 py-0.5 ${NW_ST.waitdetail.c}">等 AI 詳解</span></div>
      <p class="text-xs text-slate-500 mt-1 leading-relaxed">獨立詳解，已在 <button onclick="dnGoArt('${m.qid}')" class="underline cursor-pointer">${esc(dnArtLabel(m.qid))}</button> 入庫${m.ctx && dnKey(m.ctx) !== dnKey(m.text) ? `<br>${esc(m.ctx)}` : ''}</p></div>
    <div class="flex flex-col gap-1 shrink-0"><button onclick="nwSoloCopy('${m.id}')" class="${dnSm}">複製提示詞</button><button onclick="dnMarkMenu('${m.id}')" class="${dnSm}">備註／刪除</button></div></div>`;
}
function nwBanked(n) { // 已在庫（掛在文章底下）：入庫清單／核心單字／詳解，或收在別的字的屈折變化。字庫（TSL 字庫＝通用詳解）不算：沒有文章採用，新單字仍留在「待採用」
  const lid = nwLibId(), k = dnKey(n.text), old = n.mv ? nwBase(n) : null;
  const mk = dnMarks().find(q => q.qid !== lid && dnKey(q.text) === k); if (mk) return { where: 'mark', qid: mk.qid };
  for (const a of dnArts()) {
    if (isLib(a) || (old && old.has(idOf(a)))) continue;
    if (dnFindExtra(a, n.text)) return { where: 'extra', qid: idOf(a) };
    if ((a.vocab || []).some(v => dnKey(v.word) === k)) return { where: 'vocab', qid: idOf(a) };
  }
  const m = dnMarks().find(q => q.nw === n.id && q.qid !== lid); if (m) return { where: 'mark', qid: m.qid };
  const c = n.own || n.mv ? null : nwCovered(n.text, true); if (c) return { where: 'forms', qid: idOf(c.a), lemma: c.e.text };
  return null;
}
const nwDoneRec = n => { for (const a of dnArts()) for (const e of dnExtraOf(a)) { const o = dnArr(e.nw_done).find(q => q && q.id === n.id); if (o) return { a, e, o }; } return null; };
function nwEntry(n) { // 這個新單字對應的詳解：{ a: 詳解所在文章, e: extra_vocab 那一筆 } 或 null
  const d = nwDoneRec(n); if (d) return { a: d.a, e: d.e };
  const k = dnKey(n.text);
  for (const a of dnArts()) for (const e of dnExtraOf(a)) if (dnKey(e.text || e.word) === k || (e.lemma && dnKey(e.lemma) === k)) return { a, e };
  const m = dnMarks().find(q => q.nw === n.id);
  if (m) { const x = dnArt(m.qid), s = x && dnExtraSrc(x, m.text); if (s) return { a: s, e: dnFindExtra(s, m.text) }; }
  const c = n.own ? null : nwCovered(n.text); if (c) return c;
  return null;
}
function nwStatus(n) {
  const ent = nwEntry(n), art = nwFindArt(n), bk = nwBanked(n), rec = nwDoneRec(n), note = nwHasNote(n), lm = nwLibMark(n);
  const libEnt = !!(ent && isLib(ent.a)); // 詳解在「TSL 字庫」＝通用詳解（沒有文章）
  const mvEnt = !!(n.mv && ent && [ent.e.text || ent.e.word, ent.e.lemma].some(t => t && dnKey(t) === dnKey(n.text))); // 從詳解延伸移過來、已經有自己的詳解 → 不用再請 AI 寫
  const adopted = !!(art || bk || (ent && !libEnt && !n.mv)); // 只有字庫的通用詳解／入庫，不算被文章採用：維持「待採用」，之後新文章還是會優先帶入
  let st, supp = false;
  if (!adopted) { st = 'pending'; supp = !!(note && libEnt && !rec); } // supp：通用詳解已有、但備註還沒被 AI 處理 → 也列進「待補充詳解」
  else if (note) st = ent ? (rec ? 'updated' : 'supplement') : 'waitdetail';
  else st = n.own && !ent && dnMarks().some(m => m.qid !== nwLibId() && dnKey(m.text) === dnKey(n.text)) ? 'waitdetail' : 'removable'; // 獨立詳解已被文章採用、但還沒寫：不能算可移除
  return { st, art, bk, ent, rec, note, lm, supp, lib: libEnt || mvEnt ? 'done' : (lm ? 'wait' : ''), tsl: n.proper ? null : nwTslHit(n.text) };
}
const nwIsDone = n => !!nwDoneRec(n);

/* ---------- 通用詳解（不掛任何文章）：和 TSL 單字一樣，掛在「TSL 字庫」（LIB，w0d1）底下 ----------
   不用等文章採用：按「通用詳解」→ 在字庫建一筆入庫（沒有所在句）→ 複製只含這個字的 AI 提示詞（字庫版：寫多益通用詳解、不提「這篇文章」）。
   AI 回傳存成 w0d1_extra.json → json_merge_合併JSON.py 合併進 daily.json → 重新整理，這個字就有詳解。
   重點：字庫只是「通用詳解」，不算被文章採用 → 這個字仍留在「待採用」，新增文章時照樣優先帶入；之後文章採用它時，會自動入庫並把「本篇用法」補進同一筆詳解。
   備註（n.note）照舊隨提示詞交給 AI，AI 回 nw_done 後顯示「已更新」。 */
/* 每批數量跟「每批最多 N 個字」設定走（dnCopyMax，預設 8）。這裡只「偷看」下一次按會複製第幾批（不會推進批次），給按鈕顯示用；
   sig 必須和 nwLibCopy 裡 dnBatchPick 的一致。 */
function nwLibBatchInfo() {
  const list = nwLibEligible(), total = list.length, N = dnNewMax();
  if (!N || total <= N) return { nb: 1, i: 0, n: total, total };
  const nb = Math.ceil(total / N), st = DN.cb['nwlib'], i = st && st.sig === list.map(n => n.id).join(',') ? st.i % nb : 0;
  return { nb, i, n: Math.min(N, total - i * N), total };
}
const nwLibOn = () => typeof LIB !== 'undefined' && !!LIB;
const nwLibId = () => nwLibOn() ? idOf(LIB) : null;
function nwLibMark(n) { // 這個新單字在字庫的入庫項目
  if (!nwLibOn()) return null; const id = idOf(LIB);
  return dnMarks().find(q => q.qid === id && (q.nw === n.id || dnKey(q.text) === dnKey(n.text))) || null;
}
function nwLibEligible() { // 待採用、且字庫還沒有詳解的新單字（含已在字庫入庫但詳解未寫回的）
  if (!nwLibOn()) return [];
  return nwList().filter(n => { const s = nwStatus(n); return s.st === 'pending' && s.lib !== 'done'; }).sort((a, b) => (a.created || 0) - (b.created || 0));
}
/* ---------- 拼字檢查：新單字本身打錯字 ----------
   通用詳解的提示詞會附「text → id」對照表，要求 AI 先檢查拼字：明顯拼錯就用正確拼法寫詳解，並在 nw_done 加 word_fix（正確拼法）。
   網頁看到 word_fix 與新單字不同 → 這一列顯示「疑似拼錯」+「改正」鈕（同時把字庫入庫項目的字一起改掉，詳解就對得上）。
   json_merge_合併JSON.py 不用改：nw_done 只檢查 id／result，多的欄位原樣保留。 */
function nwTypoRule(ns) {
  return ['【新單字拼字檢查】',
    '下面每個單字／片語都附有 id。請先逐一檢查拼字：',
    '- 拼對了：照一般規則寫，不用多做什麼（沒有備註的字，不需要加 nw_done）。',
    '- 明顯拼錯（打錯或漏掉字母，例如 acommodate）：不要照錯的拼法寫。text 改用「正確拼法」寫這一筆完整詳解，並在這一筆加 \"nw_done\"：{ \"id\": \"（下表對應的 id）\", \"result\": \"added\", \"word_fix\": \"正確拼法\" }；若這一筆本來就要加 nw_done（因為有備註），把 word_fix 放進同一個物件，不要拆成兩個。',
    '- 看不出是哪個字、無法確定正確拼法：這個字不要寫，並在聊天回覆用一句話列出來。',
    '對照表（text → id）：'].concat(ns.map(n => `- ${n.text}  →  ${n.id}`)).join('\n') + '\n\n';
}
const nwWordFix = n => { const r = nwDoneRec(n), w = r && String(r.o.word_fix || '').trim(); return w && dnKey(w) !== dnKey(n.text) ? w : ''; }; // AI 判斷這個字拼錯時給的正確拼法
function nwFixWord(id) {
  const n = nwList().find(q => q.id === id); if (!n) return;
  const w = nwWordFix(n); if (!w) return;
  if (nwList().some(q => q.id !== n.id && dnKey(q.text) === dnKey(w))) { // 正確拼法已經在清單裡 → 直接移除打錯的這筆
    if (!confirm(`新單字裡已經有「${w}」了，要把打錯的「${n.text}」移除嗎？`)) return;
    NW = nwList().filter(q => q.id !== n.id); nwSave(); render(); return;
  }
  const lid = nwLibId();
  dnMarks().forEach(m => { if (m.qid === lid && [].concat(m.nw || []).includes(n.id) && dnKey(m.text) !== dnKey(w)) m.text = w; });
  n.text = w; n.type = /\s/.test(w) ? 'phrase' : 'word'; nwTouch(n); nwSave(); save();
  dnToast(`已改成 ${w}`); render();
}
function nwLibCopy(ids) { // ids：單一 id 字串，或 id 陣列；省略＝全部可請 AI 寫的（最多 NW_LIBCAP 個）
  if (!nwLibOn()) { dnToast('daily.json 裡沒有「TSL 字庫」項目（library:true），無法產生通用詳解'); return; }
  let ns = ids ? [].concat(ids).map(id => nwList().find(q => q.id === id)).filter(Boolean) : nwLibEligible();
  if (!ns.length) { dnToast('沒有需要通用詳解的新單字'); return; }
  const bt = dnBatchPick('nwlib', ns.map(n => n.id).join(','), ns.length, dnNewMax()); ns = ns.slice(bt.lo, bt.hi); // 連按會依序換第 1、2、3… 批
  const keys = new Set();
  ns.forEach(n => {
    const m = nwLibMark(n) || dnLibMark(LIB, n.text);
    if (!m.nw) m.nw = n.id; // 記下來源：之後在入庫彙整刪掉它，就不會又被自動加回來
    if (n.proper) m.proper = 1; // 專有名詞：dnPrompt 才會改用專有名詞模板
    keys.add(dnKey(m.text));
  });
  csQuiet(save);
  let p = dnPrompt(idOf(LIB), keys); const rule = nwTypoRule(ns);
  p = p.includes('【輸出格式】') ? p.replace('【輸出格式】', () => rule + '【輸出格式】') : p + '\n\n' + rule;
  auCopy(p);
  dnToast(bt.nb > 1 ? dnBatchMsg(bt, ns.length) : `已複製通用詳解提示詞（${ns.length} 個），貼給 AI`);
  nwRefresh();
}
function nwNotesFor(m) { // 這筆入庫項目還沒被 AI 處理的新單字備註
  const ks = new Set([dnKey(m.text)].concat(m.keys || [])), ids = new Set(Array.isArray(m.nw) ? m.nw : (m.nw ? [m.nw] : []));
  return nwList().filter(n => nwHasNote(n) && (ids.has(n.id) || ks.has(dnKey(n.text))) && !nwIsDone(n));
}
const nwCfOnly = m => { const ns = nwNotesFor(m); return ns.length > 0 && ns.every(n => n.cf); }; // 這筆待處理的備註全都來自「＋新增易混淆字」→ 提示詞走「只追加」模式（AI 只回新增的易混淆字，由 json_merge_合併JSON.py 接在最後面，不整筆重寫）
function nwNoteTxt(m) { // 提示詞「要寫的項目」每一行後面接的備註
  const solo = m.solo || nwList().some(n => n.own && [].concat(m.nw || []).includes(n.id));
  let t = m.note ? `｜我的備註：${m.note}` : '';
  if (solo && !String(m.note || '').startsWith(NW_OWN_NOTE)) t += '｜' + NW_OWN_NOTE;
  nwNotesFor(m).forEach(n => { t += `｜新單字備註[id=${n.id}]：${String(n.note).trim().replace(/\s+/g, ' ')}`; });
  return t;
}
const nwRules = () => [
  '【新單字備註（很重要）】',
  '- 標有「新單字備註[id=…]」的項目，備註是使用者自己記下的疑問或想學的重點，可能是語音輸入，會有錯字、同音字或中英夾雜（例如把 affect 打成 effect）。請先結合該單字與文章，判斷使用者真正想問什麼；看不懂、或明顯與該單字無關，就不要硬猜。',
  '- 備註主要用來決定「詳解要補強什麼」（用法、文法、易混淆、搭配、記憶方式…），請放進適當的欄位，格式與程度照上面的規則；不要把備註原文貼進去。',
  '- 如果備註想知道的內容，原本的詳解（或你這次要寫的內容）已經涵蓋，就不要為了回應備註硬加新的、也不要重複；一樣算處理完成。',
  '- 每一筆含新單字備註的項目，都要多一個 "nw_done" 陣列，每一條備註各一筆：{ "id": "（備註的 id）", "result": "added｜covered｜unclear", "fix": "（選填）你判斷備註裡打錯的字，例如 effect→affect" }。added＝已補進詳解；covered＝原本就有，沒有新增；unclear＝看不懂或無關，沒有處理。若該筆原本已有 nw_done，既有的一律保留，再加上這次的。',
  '【另一篇的用法 usages】',
  '- 如果備註是「某一篇又出現「這個字」，所在句：「…」」，代表這個字在另一篇文章又被入庫。請在這一筆詳解加上（或更新）"usages" 陣列：每一篇各一筆，格式 { "src": "W3·D6", "ctx": "（所在句，照抄備註裡的句子，不可改寫）", "ctx_zh": "（所在句的整句繁體中文翻譯，通順自然；句首有 Man:／Woman: 就譯成 男：／女：；發音練習視窗會顯示）", "zh": "（一到兩句繁體中文：這句裡這個字的詞性、意思與搭配，以及和現有詳解的關係）" }。',
  '- src 照抄備註開頭的篇名（如 W3·D6）；同一篇只留一筆。usages 只放「別篇」的用法，不要放這個字所在詳解本身那一篇或字庫（W0·D1）。',
  '- 現有詳解已有 usages 的，每一筆都要原樣保留、順序不變，只在最後「追加」這次新的一筆；絕對不可刪除、覆蓋或改寫別篇已經寫好的 usages，也不可把別篇的所在句換成這一篇的。',
  '- zh 只說明這一句用到的詞性、意思、搭配；現有詳解（詞性、意思、搭配、例句）已涵蓋時，zh 寫「已涵蓋在現有詳解的…」並指出對應處，不要為了這句硬加新的例句或意思；真的是現有詳解沒有的詞性或意思，才同時補進 pos_uses、senses 或 collocations。',
  ''
];

/* ---------- 自動入庫：非核心單字被文章採用（只出現在文稿裡）→ 自動加入入庫清單，之後用「入庫彙整」請 AI 補詳解 ---------- */
/* 以前自動入庫時，文章裡是 stated 就用 stated 入庫，結果原形 state 早有詳解、stated 卻一直列在「待補詳解」→ 改成原形，文章裡的拼法記在 form（紀錄不刪、id 不變）。
   只改程式自動入庫的（auto）；新單字本身就是變化形、或使用者要求獨立詳解又找不到原本那個新單字的，不動。 */
function nwAutoFix() {
  if (typeof wfBases !== 'function') return 0; let n = 0;
  dnMarks().forEach(m => {
    if (!m || !m.auto || m.form || m.type !== 'word' || dnMerged(m) || !/^[a-z]+$/i.test(m.text)) return;
    const w = m.text.toLowerCase(), src = nwList().find(q => q.id === m.nw), B = wfBases(w); let b = '';
    if (src) { const t = String(src.text || '').trim(); if (t.toLowerCase() !== w && wfForms(t, true).includes(w)) b = t; }
    else if (B && B.sure && !String(m.note || '').startsWith(NW_OWN_NOTE)) b = B.list[0];
    if (!b) return;
    m.form = m.text; m.text = b; m.updated = Date.now(); n++;
  });
  if (n) { dnPvReset(); save(); dnToast(`已把 ${n} 個變化形改成原形`); }
  return n;
}
function nwCkFix() { // 首頁加入的字（ck）：首頁沒有變化形規則，到這裡才判斷要不要放進「單獨入庫」
  let n = 0; nwList().forEach(q => { if (!q.ck) return; delete q.ck; if (!q.own) Object.assign(q, nwSoloN(q.text, q.proper)); nwTouch(q); n++; });
  if (n) nwSave();
}
function nwAutoMark() {
  nwCkFix(); nwAutoFix();
  let add = 0; const now = Date.now();
  nwList().forEach(n => {
    if (n.noauto || dnMarks().some(m => m.nw === n.id && m.qid !== nwLibId()) || nwBanked(n)) return;
    const a = nwFindArt(n); if (!a || a.via !== 'passage') return;
    const p = String(a.x.passage || ''), inf = !n.proper && /^[a-z]+$/i.test(a.hit) && /^[a-z]+$/i.test(n.text) && a.hit.toLowerCase() !== n.text.toLowerCase(), text = inf ? n.text : a.hit; // 文章裡是變化形 → 用原形入庫
    if (dnMarks().some(m => dnKey(m.text) === dnKey(text))) return;
    dnMarks().push({ id: dnId('m'), qid: idOf(a.x), text, type: /\s/.test(text.trim()) ? 'phrase' : 'word', ctx: dnCtxOf(p, a.from, a.from + a.hit.length, a.hit), from: a.from, to: a.from + a.hit.length, ...(inf ? { form: a.hit } : {}), note: n.own ? NW_OWN_NOTE : '', nw: n.id, ...(n.proper ? { proper: 1 } : {}), auto: 1, created: now, updated: now });
    add++;
  });
  if (add) { save(); dnToast(`新單字已被文章採用，自動入庫 ${add} 個`); }
  return add;
}
function nwOnMarkDel(markId) { // 使用者自己刪掉自動入庫的項目 → 不要再自動加回來
  const m = dnMarks().find(q => q.id === markId); if (!m || !m.nw) return;
  const n = nwList().find(q => q.id === m.nw); if (n) { n.noauto = 1; nwTouch(n); nwSave(); }
}

/* ---------- 補充區：已有詳解、但備註還沒被 AI 處理的新單字 ---------- */
function nwSupGroups() {
  const by = new Map();
  nwList().forEach(n => {
    const s = nwStatus(n); if ((s.st !== 'supplement' && !s.supp) || !s.ent) return;
    const e = s.ent.e, a = s.ent.a, qid = idOf(a), ek = dnKey(e.text || e.word);
    const g = by.get(qid) || { qid, a, ents: new Map() }; by.set(qid, g);
    const it = g.ents.get(ek) || { e, ns: [] }; g.ents.set(ek, it); it.ns.push(n);
  });
  return Array.from(by.values()).sort((p, q) => p.a.week - q.a.week || p.a.day - q.a.day);
}
function nwSupItems(g) {
  return Array.from(g.ents.values()).map(({ e, ns }) => {
    const text = String(e.text || e.word).trim(), type = e.type || (/\s/.test(text) ? 'phrase' : 'word'), p = String(g.a.passage || ''), i = p.toLowerCase().indexOf(text.toLowerCase());
    const m = { id: '~nw-' + dnKey(text), qid: g.qid, text, type, ctx: type === 'sentence' ? text : (i >= 0 ? dnCtxOf(p, i, i + text.length, text) : text), note: '', nw: ns.map(n => n.id), ...(e.proper || ns.some(n => n.proper) ? { proper: 1 } : {}), keys: ns.map(n => dnKey(n.text)).concat(e.lemma ? [dnKey(e.lemma)] : []) };
    return { m, fill: ['nwnote'] };
  });
}
function nwSupPrompt(qid, rng) { const g = nwSupGroups().find(q => q.qid === qid); if (!g) return ''; const its = nwSupItems(g); return dnPrompt(qid, new Set(), false, rng ? its.slice(rng[0], rng[1]) : its); }
function nwSupCopy(qid) {
  const g = nwSupGroups().find(q => q.qid === qid); if (!g) return;
  const its = nwSupItems(g), b = dnBatchPick('sup:' + qid, its.map(o => o.m.id).join(','), its.length), t = nwSupPrompt(qid, b.nb > 1 ? [b.lo, b.hi] : null); if (!t) return;
  auCopy(t); dnToast(b.nb > 1 ? dnBatchMsg(b, b.hi - b.lo) : '已複製新單字補充提示詞，貼給 AI');
}
function nwSupSec() { // 掛在「入庫彙整」頁與「新單字」頁
  const gs = nwSupGroups(); if (!gs.length) return '';
  const n = gs.reduce((s, g) => s + Array.from(g.ents.values()).reduce((t, it) => t + it.ns.length, 0), 0);
  return `<section class="${card} p-4 mb-4"><h3 class="font-bold text-sm">🆕 新單字補充 <span class="text-xs font-normal text-slate-400">${n}</span></h3>
    <p class="text-xs text-slate-500 mt-1 leading-relaxed">這些字已經有詳解，但你記的備註還沒被 AI 處理。按「複製 AI 提示詞」會連同現有詳解與備註交給 AI：AI 會判斷備註有沒有打錯字、原詳解是否已經涵蓋，需要才補，處理完會回傳 nw_done；合併進 daily.json 後，新單字就會顯示「已更新」。</p><div class="mt-2">${dnCapCtl()}</div>`
    + gs.map(g => `<div class="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800"><div class="flex flex-wrap items-center justify-between gap-2"><button onclick="dnGoArt('${g.qid}')" class="font-bold text-sm text-indigo-600 dark:text-indigo-400 underline cursor-pointer">${esc(dnArtLabel(g.qid))}</button><button onclick="nwSupCopy('${g.qid}')" class="${btn} ${dnPri} !py-1 !px-2.5 text-xs">複製 AI 提示詞（${g.ents.size}${dnCapTag(g.ents.size)}）</button></div>
      <div class="mt-2 space-y-1.5">${Array.from(g.ents.values()).map(it => `<div class="text-xs"><button onclick="dnOpenExtra('${g.qid}',this.dataset.t)" data-t="${esc(it.e.text || it.e.word)}" class="font-bold underline decoration-dotted cursor-pointer">${esc(it.e.text || it.e.word)}</button>${it.ns.map(x => `<p class="text-amber-700 dark:text-amber-300 break-words">備註：${esc(x.note)}</p>`).join('')}</div>`).join('')}</div></div>`).join('')
    + `</section>`;
}

/* ---------- 新增文章提示詞：我的新單字（優先）---------- */
function nwPending() { return nwList().map(n => ({ n, s: nwStatus(n) })).filter(o => o.s.st === 'pending').sort((a, b) => (a.n.created || 0) - (b.n.created || 0)).slice(0, NW_POOL); }
function nwPoolKeys() { return new Set(nwPending().map(o => tslNz(o.n.text))); } // 供 tslUnused 排除：已列為新單字的字，不要再當 TSL 候選字重複出現
function nwGenLines() {
  const ps = nwPending(); if (!ps.length) return [];
  const L = ['【我的新單字（優先採用）】', `・以下是使用者自己遇到、想學的新單字／片語（${ps.length} 個，依加入順序）。原則上請用 2–5 個自然地寫進本篇 passage（不是硬性規定，可依文章情境增加或減少），優先順序高於下方的 TSL 候選單字，目標是與 TSL 候選字大約各占一半：`];
  ps.forEach(({ n, s }, i) => L.push(`  ${i + 1}. ${n.text}（${n.type === 'phrase' ? '片語' : '單字'}｜${s.tsl ? 'TSL 核心單字 #' + s.tsl.r : '非 TSL 核心單字'}${s.lib === 'done' ? (n.mv ? '｜已有詳解' : '｜已有通用詳解（字庫）') : ''}）` + (nwHasNote(n) ? `｜備註：${String(n.note).trim().replace(/\s+/g, ' ')}` : '') + (n.own ? '｜獨立詳解：請當成獨立項目，lemma 用它自己，不併進其他字' : '')
    + (n.proper ? '｜專有名詞（地名／人名／公司名）：passage 裡必須保留原本的大小寫與拼法，不要改成小寫、不要加變化形、不要放進 vocab' : '')));
  L.push('・情境真的放不進本篇主題的字可以跳過，不要硬塞（沒用到的會留給之後的文章）；單字可用原形或自然的屈折變化，片語要照原樣出現在 passage 裡。',
    '・標「TSL 核心單字」的字：除了寫進 passage，也要放進 vocab（算在 vocab 總數 3–6 個之內，並優先於 TSL 候選單字）。',
    '・標「非 TSL 核心單字」的字：寫進 passage 即可，不要放進 vocab；文章合併進 daily.json 後，網頁會自動把它入庫，之後再用「入庫彙整」請 AI 補詳解。',
    '・備註主要是之後補詳解用的（使用者的疑問或想學的用法），是否反映在文章裡由你判斷：例如備註說想學某個用法，可以讓文章剛好用到；備註可能有錯字（語音輸入），請自行判斷原意，不要把備註原文抄進文章。', '');
  return L;
}
function nwGenPanel() {
  const ps = nwPending();
  return `<div class="rounded-lg border border-slate-200 dark:border-slate-800 p-3 mb-3 text-xs"><p class="font-bold mb-1">🆕 我的新單字（優先帶入提示詞）</p>${ps.length
    ? `<div class="flex flex-wrap gap-1 mb-1">${ps.map(({ n, s }) => `<span class="inline-block rounded-full px-2 py-0.5 ${s.tsl ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300' : 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300'}" title="${s.tsl ? 'TSL 核心單字：會放進 vocab' : '非核心單字：只寫進文章，之後自動入庫'}">${esc(n.text)}${nwHasNote(n) ? ' 📝' : ''}</span>`).join('')}</div><p class="text-slate-500">藍色＝TSL 核心單字（會放進 vocab）；紫色＝非核心單字（只寫進文章，合併後自動入庫）；📝＝有備註。最多帶 ${NW_POOL} 個，其餘留給之後的文章。</p>`
    : '<p class="text-slate-500">目前沒有待採用的新單字。</p>'}</div>`;
}

/* ---------- 語音輸入（Web Speech API）---------- */
/* 備註欄語音語言：中／EN 切換，記在這台裝置 */
function nwLang() { try { return localStorage.getItem('nwmiclang') === 'en-US' ? 'en-US' : 'zh-TW'; } catch (e) { return 'zh-TW'; } }
const nwLangLbl = () => nwLang() === 'en-US' ? 'EN' : '中';
function nwLangToggle() {
  const n = nwLang() === 'en-US' ? 'zh-TW' : 'en-US';
  try { localStorage.setItem('nwmiclang', n); } catch (e) {}
  try { if (typeof NW_REC !== 'undefined' && NW_REC) NW_REC.stop(); } catch (e) {}
  document.querySelectorAll('[data-nwlang]').forEach(b => { b.textContent = nwLangLbl(); });
  if (typeof dnToast === 'function') dnToast(n === 'en-US' ? '備註語音：English' : '備註語音：中文');
}
const nwNoteMic = (id, cls) => `<div class="flex flex-col gap-1.5 shrink-0"><button onclick="nwMic('${id}',nwLang(),this)" class="${cls}" aria-label="語音輸入">🎤</button><button onclick="nwLangToggle()" data-nwlang class="${cls} !text-xs !font-semibold" aria-label="切換語音語言（中／EN）">${nwLangLbl()}</button></div>`;
const nwCleanWord = t => String(t || '').toLowerCase().replace(/[.,!?;:"“”()]+/g, ' ').replace(/\s+/g, ' ').trim();
function nwMic(id, lang, btnEl) { // 再按一次＝停止；麥克風用 quizart.js 的 qmStart（和發音練習同一套，避免卡麥）
  if (NW_REC) { NW_REC.stop(); return; }
  if (typeof qmStart !== 'function' || !qmSupported()) { dnToast('這個瀏覽器不支援語音輸入，可改用手機鍵盤上的麥克風'); return; }
  const el = document.getElementById(id); if (!el) return;
  const isW = el.tagName === 'INPUT', keep = isW ? '' : el.value, alt = document.getElementById('nw-alt');
  const me = { stop: () => { if (NW_REC === me) qmStop(); } };
  const set = t => { if (!el.isConnected) return; if (isW) NW_HEARD = String(t || '').replace(/[.,!?;:"“”()]+/g, ' ').replace(/\s+/g, ' ').trim(); el.value = isW ? PN.fix(nwCleanWord(t)) : (keep ? keep.replace(/\s+$/, '') + ' ' : '') + t.trim(); nwDraftSync(); nwHint(); };
  const ok = qmStart((heard, err) => {
    if (!heard) { dnToast(err || '沒聽到聲音，再按一次麥克風'); return; }
    if (isW && alt && el.id === 'nw-w' && el.isConnected) { const seen = new Set([el.value]), opts = []; (QM.lastAlts.length === 1 ? QM.lastAlts[0].slice(1) : []).forEach(s => { const c = nwCleanWord(s); if (c && !seen.has(c)) { seen.add(c); opts.push(c); } }); alt.innerHTML = opts.length ? `<span class="text-xs text-slate-500 self-center">其他可能：</span>` + opts.map(c => `<button onclick="nwPickAlt(this.dataset.w)" data-w="${esc(c)}" class="${dnSm}">${esc(c)}</button>`).join('') : ''; }
  }, {
    lang, once: true, onText: set,
    live: () => { if (btnEl) { btnEl.textContent = '⏹'; btnEl.classList.add('animate-pulse', 'text-rose-600'); } if (alt && isW) alt.innerHTML = ''; },
    done: () => { if (NW_REC === me) NW_REC = null; if (btnEl) { btnEl.textContent = '🎤'; btnEl.classList.remove('animate-pulse', 'text-rose-600'); } }
  });
  if (ok && QM.st !== 'idle') { NW_REC = me; if (btnEl && !QM.live) btnEl.textContent = '⏳'; } // ⏳＝麥克風準備中，變成 ⏹ 再開始說
}
function nwPickAlt(w) { const el = document.getElementById('nw-w'); if (!el) return; el.value = w; const a = document.getElementById('nw-alt'); if (a) a.innerHTML = ''; nwDraftSync(); nwHint(); }

/* ---------- 依「網頁移除清單」removed_words.json 清掉這個瀏覽器裡打錯的字 ----------
   清單由 remove_extra_刪除錯誤詳解.py（刪除錯誤詳解）產生：{ v:1, items:[{ text, at }] }，放在 daily.json 旁邊。
   只移除「文字完全相同（忽略大小寫與多餘空白）」且建立時間 ≤ at 的新單字與入庫項目（相近的字不動）；
   之後你再重新加入同一個字（建立時間晚於 at）不會被誤刪。每次進頁面、切回分頁都比對一次（檔案很小；雲端同步把舊資料帶回來時也會再清掉）。 */
let NW_SW_T = 0;
async function nwSweep() {
  if (Date.now() - NW_SW_T < 3000) return; NW_SW_T = Date.now();
  let j = null; try { const r = await fetch('removed_words.json', { cache: 'no-cache' }); if (!r.ok) return; j = await r.json(); } catch (e) { return; }
  const L = j && Array.isArray(j.items) ? j.items : []; if (!L.length) return;
  const nz = s => String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' '), rm = new Map(L.filter(o => o && o.text).map(o => [nz(o.text), +o.at || 0]));
  const hit = (text, born) => { const at = rm.get(nz(text)); return at !== undefined && (+born || 0) <= at; };
  const all = nwList(), keep = all.filter(n => !hit(n.text, n.created)), a = all.length - keep.length;
  if (a) { NW = keep; csQuiet(nwSave); }
  let b = 0;
  if (typeof S === 'object' && S && Array.isArray(S.marks)) { const k2 = S.marks.filter(m => !(m && hit(m.text, m.created || m.t))); b = S.marks.length - k2.length; if (b) { S.marks = k2; if (typeof save === 'function') csQuiet(save); } }
  if (a || b) {
    if (typeof dnToast === 'function') dnToast('已依移除清單清掉 ' + a + ' 個新單字、' + b + ' 筆入庫項目');
    if (typeof render === 'function' && typeof DATA !== 'undefined' && DATA.length) render();
  }
}
window.addEventListener('load', () => { setTimeout(nwSweep, 1500); setTimeout(nwSweep, 7000); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) nwSweep(); });

/* ---------- 新增／編輯／移除 ---------- */
DN.nwDraft = DN.nwDraft || { w: '', n: '', p: 0 }; DN.nwTab = DN.nwTab || 'all';
function nwDraftSync() { const w = document.getElementById('nw-w'), n = document.getElementById('nw-n'), p = document.getElementById('nw-p'); if (w) { if (nwCleanText(w.value).toLowerCase() !== nwCleanText(DN.nwDraft.w).toLowerCase()) { DN.nwDraft.x = null; DN.nwDraft.pu = 0; } DN.nwDraft.w = w.value; } // 換了字：上一個字的選擇作廢
  if (n) DN.nwDraft.n = n.value; if (p) DN.nwDraft.p = p.checked ? 1 : 0; }
const nwCleanText = t => String(t || '').trim().replace(/\s+/g, ' '); // 專有名詞（地名、人名、公司名）：只整理空白，保留大小寫（nwNormText 會把首字大寫的單字轉小寫，Tokyo 會變 tokyo）
const nwNormText = t => PN.fix(t); // 認得的名字、月份、國籍改成正確大小寫（tokyo → Tokyo）；其他首字大寫的單字轉小寫（propernoun.js）
let NW_HEARD = ''; // 🎤 最後聽到的原文（保留大小寫），用來問「這是名字嗎？」
function nwPick(b) { const D = DN.nwDraft; nwDraftSync(); D.x = { k: nwCleanText(D.w).toLowerCase(), t: b.dataset.t, p: +b.dataset.p }; D.pu = 0; nwHint(); }
function nwPnTouch() { const D = DN.nwDraft; D.pu = 1; D.x = null; nwDraftSync(); nwHint(); }
function nwHint() {
  const el = document.getElementById('nw-w'), h = document.getElementById('nw-hint'); if (!el || !h) return;
  const pc = document.getElementById('nw-p'), D = DN.nwDraft, R = PN.resolve(D), isP = !!R.p, t = R.t; if (pc) pc.checked = isP; D.p = R.p; if (!t || !/[A-Za-z]/.test(t)) { h.innerHTML = ''; return; }
  const row = (c, s) => `<span class="block ${c}">${s}</span>`, out = [], tsl = isP ? null : nwTslHit(t);
  const Q = PN.ask(D, NW_HEARD); if (Q) out.push(row('text-sky-700 dark:text-sky-300 mb-1', '🌏 ' + esc(Q.msg) + Q.btns.map(b => ` <button type="button" onclick="nwPick(this)" data-t="${esc(b.t)}" data-p="${b.p}" class="${dnSm} ml-1">${esc(b.label)}</button>`).join('')));
  if (nwList().some(n => dnKey(n.text) === dnKey(t))) out.push(row('text-amber-600 dark:text-amber-400', '⚠ 這個字已經在新單字清單裡（有不同的備註才能再加一筆）'));
  const bk = dnBanked(t), sb = isP ? '' : nwSoloBase(t);
  if (bk) out.push(row('text-emerald-600 dark:text-emerald-400', `✔ 已是入庫單字：${bk.where === 'vocab' ? '文章核心單字' : bk.where === 'extra' ? '已有詳解' : '在入庫清單'}（${esc(dnArtLabel(bk.qid))}）。仍可加入，備註會用來請 AI 補充詳解。`));
  else if (sb) out.push(row('text-emerald-600 dark:text-emerald-400', `✔ 「${esc(sb)}」已在庫，和這個字是同一家族（變化形或衍生字）。加入後會直接放進「單獨入庫」，做自己的詳解。`));
  out.push(row('text-slate-500', tsl ? `多益核心單字（TSL #${tsl.r}）：新增文章時優先排進文章與核心單字。` : '不是 TSL 核心單字：文章採用後會自動入庫。'));
  h.innerHTML = out.join('');
}
function nwAdd() {
  nwDraftSync(); const R = PN.resolve(DN.nwDraft), isP = !!R.p, t = R.t, note = String(DN.nwDraft.n || '').trim();
  if (!t) { dnToast('請先輸入單字'); return; }
  if (!/[A-Za-z]/.test(t) || /[\u4e00-\u9fff]/.test(t)) { dnToast('請輸入英文單字或片語'); return; }
  if (!note && dnBanked(t) && dnAskStudy(t)) return; // 已在庫、又沒有備註要補：問要不要進去學習（有備註就照舊加入，備註會用來請 AI 補詳解）
  if (t.length > 80) { dnToast('太長了，新單字請輸入單字或短片語（句子請在文稿上選取入庫）'); return; }
  const dup = nwList().filter(n => dnKey(n.text) === dnKey(t));
  if (dup.length && (!note || dup.some(n => String(n.note || '').trim() === note))) { dnToast('這個字已經在新單字清單裡'); return; }
  const now = Date.now();
  nwList().push({ id: dnId('n'), text: t, type: /\s/.test(t) ? 'phrase' : 'word', note, ...(isP ? { proper: 1 } : {}), ...nwSoloN(t, isP), created: now, updated: now, t: now, base: DATA.map(idOf) });
  nwSave(); DN.nwDraft = { w: '', n: '', p: 0 };
  const nn = nwList()[nwList().length - 1], s = nwStatus(nn); if (nn.own && cur.view === 'nw') DN.nwTab = 'own';
  dnToast(nn.own ? nwSoloMsg(t) : s.st === 'pending' ? `已加入新單字：${t}${isP ? '（🌏 專有名詞）' : ''}` : '已加入（這個字已在庫' + (nwHasNote(nwList()[nwList().length - 1]) ? '，備註會用來補充詳解）' : '）'));
  render();
}
function nwDel(id) {
  const n = nwList().find(q => q.id === id); if (!n) return;
  const st = nwStatus(n).st;
  if ((st === 'pending' || st === 'supplement' || st === 'waitdetail') && !confirm('這個新單字還沒完成（' + NW_ST[st].label + '），確定要移除嗎？')) return;
  NW = nwList().filter(q => q.id !== id); nwSave(); dnClose(); render();
}
function nwRemoveDone() {
  const done = nwList().filter(n => { const s = nwStatus(n).st; return !n.bk && (s === 'removable' || s === 'updated'); });
  if (!done.length) { dnToast('沒有可移除的'); return; }
  if (!confirm(`移除 ${done.length} 個已完成的新單字？`)) return;
  const ids = new Set(done.map(n => n.id)); NW = nwList().filter(n => !ids.has(n.id)); nwSave(); render();
}
function nwEdit(id) {
  const n = nwList().find(q => q.id === id); if (!n) return; DN.nwEd = id;
  dnModal(`<div class="${card} w-full max-w-lg p-4 md:p-5"><div class="flex items-center justify-between mb-3"><h2 class="font-bold">🆕 編輯新單字</h2><button onclick="dnClose()" class="text-slate-400 hover:text-slate-600 text-xl leading-none cursor-pointer" aria-label="關閉">×</button></div>
    <label class="block text-xs text-slate-500 mb-1">單字／片語</label><div class="flex gap-2 mb-3"><input id="nw-ew" value="${esc(n.text)}" autocapitalize="none" autocomplete="off" spellcheck="false" class="${dnInp} flex-1"><button onclick="nwMic('nw-ew','en-US',this)" class="${btn} ${dnLine} !px-3" aria-label="語音輸入">🎤</button></div>
    <label class="flex items-start gap-1.5 mb-3 -mt-1 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"><input type="checkbox" id="nw-ep" ${n.proper ? 'checked' : ''} class="h-4 w-4 mt-0.5 shrink-0"><span>🌏 專有名詞（地名、人名、公司名；保留大小寫）</span></label>
    <label class="block text-xs text-slate-500 mb-1">備註（給 AI 補詳解用；改了備註會重新列入「待補充」）</label><div class="flex gap-2 items-start mb-3"><textarea id="nw-en" rows="3" class="${dnInp} flex-1">${esc(n.note || '')}</textarea>${nwNoteMic('nw-en', btn + ' ' + dnLine + ' !px-3')}</div>
    <div class="flex justify-between"><button onclick="nwDel('${n.id}')" class="${btn} text-rose-500">移除</button><button onclick="nwEditSave()" class="${btn} ${dnPri}">儲存</button></div></div>`);
}
function nwEditSave() {
  const n = nwList().find(q => q.id === DN.nwEd); if (!n) return dnClose();
  const ep = !!(document.getElementById('nw-ep') || {}).checked, rawW = (document.getElementById('nw-ew') || {}).value, raw0 = nwCleanText(rawW), t = raw0 === n.text || /[A-Z]/.test(raw0) ? raw0 : PN.resolve({ w: raw0, pu: ep ? 1 : 0, p: ep ? 1 : 0 }).t, note = String((document.getElementById('nw-en') || {}).value || '').trim();
  if (!t || !/[A-Za-z]/.test(t) || /[\u4e00-\u9fff]/.test(t)) { dnToast('請輸入英文單字或片語'); return; }
  if (note !== String(n.note || '').trim()) { const old = n.id; n.id = dnId('n'); dnMarks().forEach(m => { if (m.nw === old) m.nw = n.id; }); save(); } // 備註改了 → 換新 id，舊的「已更新」紀錄就不再算數
  if (nwLibOn() && dnKey(t) !== dnKey(n.text)) { const lid = idOf(LIB), idn = n.id; dnMarks().forEach(m => { if (m.qid === lid && [].concat(m.nw || []).includes(idn)) m.text = t; }); save(); } // 字庫的入庫項目跟著改
  const n0 = n.text; if (dnKey(t) !== dnKey(n0)) { if (!ep && nwSoloBase(t)) n.own = 1; else delete n.own; } n.text = t; n.type = /\s/.test(t) ? 'phrase' : 'word'; n.note = note; if (ep || (t !== n0 && !/[A-Z]/.test(raw0) && PN.isName(t))) n.proper = 1; else delete n.proper; nwTouch(n); nwSave(); dnClose(); render();
}
function nwTab(t) { DN.nwTab = t; nwRefresh(); }

/* ---------- 畫面 ---------- */
const NW_ST = {
  pending: { label: '待採用', c: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' },
  waitdetail: { label: '等 AI 詳解', c: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300' },
  supplement: { label: '待補充詳解', c: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300' },
  updated: { label: '已更新・可移除', c: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' },
  removable: { label: '已入庫・可移除', c: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' }
};
const NW_RES = { added: 'AI 已把備註補進詳解', covered: '原詳解已涵蓋備註，沒有重複新增', unclear: 'AI 看不懂備註，沒有處理' };
const nwNeedDetail = o => o.st === 'waitdetail' || o.st === 'supplement' || !!o.supp || (o.st === 'pending' && o.lib !== 'done'); // 還需要 AI 寫（或補）詳解：已入庫等詳解、備註待補，或待採用但還沒有任何詳解
/* 「單獨入庫」分頁：可單獨入庫、且自己的詳解還沒建的字（已標獨立但還在等詳解，或收在別的字衍生字裡、可按「單獨入庫」的字）。詳解建好就不再列入 */
function nwSoloOpen(n) {
  const s = nwStatus(n); if (s.lib === 'done') return false;
  if (n.own) return !s.ent;
  const via = !!(s.ent && dnKey(s.ent.e.text || s.ent.e.word) !== dnKey(n.text) && !(s.ent.e.lemma && dnKey(s.ent.e.lemma) === dnKey(n.text)));
  return !!((s.bk && s.bk.where === 'forms') || (s.st === 'pending' && via));
}
function nwCounts() {
  const c = { all: 0, pending: 0, todo: 0, rem: 0, own: 0 };
  nwList().forEach(n => { const o = nwStatus(n), s = o.st; c.all++; if (nwSoloOpen(n)) c.own++; if (s === 'pending') c.pending++; else if (s !== 'waitdetail' && s !== 'supplement') c.rem++; if (nwNeedDetail(o)) c.todo++; });
  c.own += nwSoloMarks().length;
  return c;
}
const nwMobBtn = () => `<button onclick="dnNav('nw')" class="nv nv-2" aria-label="新單字">🆕</button>`;
function nwWhere(s) {
  if (s.art) return `${s.art.via === 'vocab' ? '文章核心單字' : s.art.via === 'extra' ? '已有詳解' : '文稿裡用到'}：<button onclick="dnGoArt('${idOf(s.art.x)}')" class="underline cursor-pointer">${esc(dnArtLabel(idOf(s.art.x)))}</button>`;
  if (s.bk) return s.bk.where === 'forms' ? `收在「${esc(s.bk.lemma)}」詳解的屈折變化／衍生字` : `在庫：<button onclick="dnGoArt('${s.bk.qid}')" class="underline cursor-pointer">${esc(dnArtLabel(s.bk.qid))}</button>`;
  return '';
}
/* 單獨入庫（獨立詳解）：這個字被判定收在別的字的屈折變化／衍生字裡，但想讓它自己產生詳解。
   不綁舊文章：只是加上 own 旗標 → 維持「待採用」，等新文章採用後才入庫（掛在那篇新文章底下，所在句用新文章的）。再按一次＝取消。 */
function nwOwn(id) {
  const n = nwList().find(q => q.id === id); if (!n) return;
  n.own = n.own ? 0 : 1; nwTouch(n); nwSave();
  dnToast(n.own ? '已設為獨立詳解：可按「通用詳解」複製它自己的提示詞，或等新文章採用後入庫' : '已取消獨立詳解');
  nwRefresh();
}
/* 在別篇再入庫「已有詳解」的字 → 建一筆新單字，備註帶這篇的所在句 → 進「待補充詳解」，AI 看現有詳解判斷要不要補 */
function nwAddSupplement(s, ctx, art) {
  const t = nwNormText(s.text);
  if (!t || !/[A-Za-z]/.test(t) || /[\u4e00-\u9fff]/.test(t) || t.length > 80) return false;
  const lab = art ? dnLabel(art) : '另一篇', note = `${lab} 又出現「${t}」，所在句：「${String(ctx || t).trim().replace(/\s+/g, ' ')}」。請看現有詳解有沒有涵蓋這裡的用法（詞性、意思、搭配），沒有才補。`;
  if (nwList().some(n => dnKey(n.text) === dnKey(t) && String(n.note || '').trim() === note)) return false;
  const now = Date.now();
  nwList().push({ id: dnId('n'), text: t, type: /\s/.test(t) ? 'phrase' : 'word', note, created: now, updated: now, t: now, base: DATA.map(idOf) });
  nwSave(); return true;
}
function nwRow(n) {
  const s = nwStatus(n), st = NW_ST[s.st], done = s.st === 'updated' || s.st === 'removable', om = n.own && !s.ent && s.st === 'waitdetail' ? dnMarks().find(m => m.qid !== nwLibId() && dnKey(m.text) === dnKey(n.text)) : null; // om：獨立詳解已在文章入庫，用那一筆產生提示詞
  const via = !n.own && !!(s.ent && dnKey(s.ent.e.text || s.ent.e.word) !== dnKey(n.text) && !(s.ent.e.lemma && dnKey(s.ent.e.lemma) === dnKey(n.text))); // via：這個字沒有自己的詳解，只是收在別的字詳解的衍生字／屈折變化裡（differentiate ← differ）
  const msg = {
    pending: s.tsl ? `多益核心單字（TSL #${s.tsl.r}）：新增文章時優先排進文章與核心單字` : '非核心單字：被文章採用後會自動入庫',
    waitdetail: n.own ? '已入庫、等 AI 寫它自己的詳解' : '已入庫、詳解還沒寫回：備註會隨詳解提示詞一起交給 AI（到「📌 入庫彙整」複製）',
    supplement: '已有詳解、備註還沒處理：到「📌 入庫彙整」的「新單字補充」複製提示詞',
    updated: s.rec ? esc(NW_RES[s.rec.o.result] || '已處理') + (s.rec.o.fix ? `（AI 判斷備註有誤字：${esc(s.rec.o.fix)}）` : '') : '',
    removable: '已被文章採用或已在庫'
  }[s.st] + (n.own && s.st === 'pending' ? '<br>獨立詳解：按「通用詳解」複製它自己的提示詞，不併入其他字的詳解；也可以等新文章採用' : '')
    + (s.st === 'pending' && via ? `<br>這個字沒有自己的詳解，只收在「${esc(s.ent.e.text || s.ent.e.word)}」的詳解裡：按「單獨入庫」→ 再按「通用詳解」，就能複製它自己的 AI 提示詞` : s.st === 'pending' && s.lib === 'done' && n.mv ? `<br>從 ${esc(String(n.mv).toUpperCase().replace('D', '·D'))} 的詳解延伸移過來；原本的詳解和練習紀錄都還在` : s.st === 'pending' && s.lib === 'done' ? '<br>已有通用詳解（TSL 字庫）；仍留在待採用，新文章會優先帶入，採用後補「本篇用法」' : s.st === 'pending' && s.lib === 'wait' ? '<br>已在 TSL 字庫入庫、等 AI 通用詳解：貼給 AI → w0d1_extra.json → json_merge_合併JSON.py 合併' : '')
    + (nwWordFix(n) ? `<br><span class="text-amber-600 dark:text-amber-400">⚠ AI 判斷這個字拼錯了，應該是 <b>${esc(nwWordFix(n))}</b></span> <button onclick="nwFixWord('${n.id}')" class="${dnSm}">改正</button>` : ''), wh = nwWhere(s);
  return `<div class="py-3 flex items-start gap-2">
    <button onclick="speak(this.dataset.t)" data-t="${esc(n.text)}" class="text-slate-400 hover:text-indigo-600 text-lg shrink-0 mt-0.5" aria-label="發音">🔊</button>
    <div class="min-w-0 flex-1"><div class="flex flex-wrap items-center gap-1.5"><b class="text-base break-words">${esc(n.text)}</b><span class="${dnChip}">${n.type === 'phrase' ? '片語' : '單字'}</span>${n.proper ? `<span class="${dnChip} !bg-teal-100 !text-teal-800 dark:!bg-teal-950 dark:!text-teal-300">🌏 專有名詞</span>` : ''}${s.tsl ? `<span class="${dnChip} !bg-indigo-100 !text-indigo-800 dark:!bg-indigo-950 dark:!text-indigo-300">TSL #${s.tsl.r}</span>` : ''}<span class="text-[0.6875rem] font-semibold rounded px-1.5 py-0.5 ${st.c}">${st.label}</span></div>
      ${nwHasNote(n) ? `<p class="text-xs text-amber-700 dark:text-amber-300 mt-1 break-words">備註：${esc(n.note)}</p>` : ''}
      <p class="text-xs text-slate-500 mt-1 leading-relaxed">${msg}${wh ? `<br>${wh}` : ''}</p></div>
    <div class="flex flex-col gap-1 shrink-0">${!s.ent && s.st === 'pending' && nwLibOn() ? `<button onclick="nwLibCopy('${n.id}')" class="${dnSm}" title="不掛任何文章，直接請 AI 寫通用詳解">${s.lm ? '再複製' : '通用詳解'}</button>` : ''}${om ? `<button onclick="nwSoloCopy('${om.id}')" class="${dnSm}">複製提示詞</button>` : ''}${s.ent ? `<button onclick="dnOpenExtra('${idOf(s.ent.a)}',this.dataset.t)" data-t="${esc(s.ent.e.text || s.ent.e.word)}" class="${dnSm}">詳解</button>` : ''}${s.ent && !via && typeof wqBtn === 'function' ? wqBtn(s.ent.a, s.ent.e.text || s.ent.e.word, s.ent.e.type, dnSm, '') : ''}${n.own ? (s.st === 'pending' && !s.ent && s.lib !== 'done' ? `<button onclick="nwOwn('${n.id}')" class="${dnSm}">取消獨立</button>` : '') : ((s.bk && s.bk.where === 'forms') || (s.st === 'pending' && via) ? `<button onclick="nwOwn('${n.id}')" class="${dnSm}">單獨入庫</button>` : '')}<button onclick="nwEdit('${n.id}')" class="${dnSm}">✎</button><button onclick="nwDel('${n.id}')" class="text-xs ${done ? 'rounded-lg px-2.5 py-1 bg-emerald-600 text-white hover:bg-emerald-700' : 'text-rose-500 hover:underline'} cursor-pointer">移除</button></div></div>`;
}
function nwListHtml() {
  const only = mtTodo(); if (only && DN.nwTab !== 'own') DN.nwTab = 'todo'; // py 開的維護區：只留「待補充詳解」「單獨入庫」
  const c = nwCounts(), tab = DN.nwTab, T = [['all', '全部', c.all], ['pending', '待採用', c.pending], ['todo', '待補充詳解', c.todo], ['own', '單獨入庫', c.own], ['rem', '可移除', c.rem]].filter(t => !only || t[0] === 'todo' || t[0] === 'own');
  const hid = only ? nwList().filter(n => !nwNeedDetail(nwStatus(n)) && !nwSoloOpen(n)).length : 0;
  const tb = ([t, n, k]) => `<button onclick="nwTab('${t}')" class="${btn} !py-1.5 !px-3 text-xs ${tab === t ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}${k ? '' : ' opacity-50'}">${n} <span class="opacity-70">${k}</span></button>`;
  const rows = nwList().slice().sort((a, b) => (b.created || 0) - (a.created || 0)).filter(n => { const o = nwStatus(n), s = o.st; return tab === 'all' || (tab === 'pending' ? s === 'pending' : tab === 'todo' ? nwNeedDetail(o) : tab === 'own' ? nwSoloOpen(n) : s === 'removable' || s === 'updated'); });
  const sm = tab === 'own' ? nwSoloMarks().sort((a, b) => (b.created || 0) - (a.created || 0)) : [];
  return `<div class="flex flex-wrap items-center gap-2 mb-3">${T.map(tb).join('')}${c.rem && !only ? `<button onclick="nwRemoveDone()" class="${btn} !py-1.5 !px-3 text-xs ml-auto bg-emerald-600 text-white hover:bg-emerald-700">移除全部可移除（${c.rem}）</button>` : ''}</div>${mtHid(hid, '個字')}`
    + (nwLibEligible().length ? `<div class="${card} p-3 mb-3 flex flex-wrap items-center justify-between gap-2"><p class="text-xs text-slate-500 leading-relaxed flex-1 min-w-[12rem]"><b>通用詳解（不掛文章）</b>：和 TSL 單字一樣，不用等文章採用，直接請 AI 寫詳解（存成 w0d1_extra.json）。寫完這個字仍留在待採用，之後文章用到時會補「本篇用法」。</p><div class="w-full">${dnQzCtl()}</div><div class="flex flex-col items-end gap-1"><button onclick="nwLibCopy()" class="${btn} ${dnPri} !py-1 !px-2.5 text-xs">${(bi => bi.nb > 1 ? `複製 AI 提示詞（第 ${bi.i + 1}／${bi.nb} 批・${bi.n} 個）` : `複製 AI 提示詞（${bi.total}）`)(nwLibBatchInfo())}</button>${(bi => bi.nb > 1 ? `<span class="text-[0.6875rem] text-slate-400">共 ${bi.total} 個字，分 ${bi.nb} 批；貼完再按一次就換下一批</span>` : '')(nwLibBatchInfo())}</div></div>` : '')
    + (tab === 'todo' ? nwSupSec() + (typeof exSec === 'function' ? exSec() : '') : '')
    + (rows.length + sm.length ? `<div class="${card} px-4 divide-y divide-slate-100 dark:divide-slate-800">${sm.map(nwSoloMarkRow).join('')}${rows.map(nwRow).join('')}</div>` : `<p class="text-sm text-slate-400 text-center py-8">${c.all ? (only && tab === 'todo' ? mtOk : tab === 'own' ? '目前沒有可單獨入庫、還沒建詳解的字。' : '這個分類沒有項目。') : '還沒有新單字。在上面輸入或按 🎤 說出一個單字。'}</p>`);
}
function nwRefresh() { const el = document.getElementById('nw-list'); if (el) el.innerHTML = nwListHtml(); }
function nwRender() {
  csQuiet(nwAutoMark);
  const D = DN.nwDraft, sr = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  const mic = (id, lang) => sr ? `<button onclick="nwMic('${id}','${lang}',this)" class="${btn} ${dnLine} !px-3 shrink-0" aria-label="語音輸入">🎤</button>` : '';
  main.innerHTML = `<header class="mb-4 flex items-center gap-3">${dnBackBtn()}<h2 class="text-xl md:text-2xl font-bold">🆕 新單字</h2></header>
    <div class="${card} p-4 mb-4">
      <label class="block text-xs text-slate-500 mb-1">新單字／片語（英文）</label>
      <div class="flex gap-2"><input id="nw-w" value="${esc(D.w)}" oninput="nwDraftSync();nwHint()" onkeydown="if(event.key==='Enter'){event.preventDefault();nwAdd()}" placeholder="輸入，或按 🎤 說出單字" autocapitalize="none" autocomplete="off" spellcheck="false" class="${dnInp} flex-1">${mic('nw-w', 'en-US')}</div>
      <label class="flex items-start gap-1.5 mt-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"><input type="checkbox" id="nw-p" ${D.p ? 'checked' : ''} onchange="nwPnTouch()" class="h-4 w-4 mt-0.5 shrink-0"><span>🌏 專有名詞（常見地名、公司名會自動勾；人名或沒認出來的名字再自己勾）</span></label>
      <div id="nw-alt" class="flex flex-wrap gap-1.5 mt-2"></div>
      <div id="nw-hint" class="text-xs mt-2 leading-relaxed"></div>
      <label class="block text-xs text-slate-500 mt-3 mb-1">備註（選填，主要給 AI 補詳解用；例如：不懂為什麼用 on、和 affect 有什麼不同）</label>
      <div class="flex gap-2 items-start"><textarea id="nw-n" rows="2" oninput="nwDraftSync()" class="${dnInp} flex-1">${esc(D.n)}</textarea>${sr ? nwNoteMic('nw-n', btn + ' ' + dnLine + ' !px-3') : ''}</div>
      <div class="flex items-center justify-between gap-2 mt-3"><span class="text-[0.6875rem] text-slate-400 leading-relaxed">${sr ? '🎤 單字欄聽英文；備註欄按「中／EN」切換語言（目前選的會記住）；再按一次 🎤 停止。' : '這個瀏覽器沒有語音輸入，可用手機鍵盤上的麥克風。'}</span><button onclick="nwAdd()" class="${btn} ${dnPri} shrink-0">＋ 加入</button></div>
    </div>
    <div id="nw-list">${nwListHtml()}</div>
    <p class="mt-4 text-[0.6875rem] text-slate-400 leading-relaxed"><b>流程：</b>① 加入新單字（備註選填）→ ② 新增文章時，「我的新單字」會優先帶進提示詞；TSL 核心單字放進核心單字，非核心單字寫進文章、合併後自動入庫 → ③ 被文章採用／已在庫後顯示「可移除」→ ④ 有備註的字，到「📌 入庫彙整」複製 AI 提示詞，AI 會判斷備註是否有誤字、原詳解是否已涵蓋，再補詳解；合併 daily.json 後顯示「已更新」。已在庫的字也能加入，備註會用來補充既有詳解。</p>`;
  nwHint();
}
