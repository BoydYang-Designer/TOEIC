/* bankmarks.js — 入庫紀錄放進題庫（bank_marks.json）＋雲端待辦的自動清理（daily.html、practice.html 共用；載入順序：cloud-sync.js 之後、daily.js 之前）

   原則（使用者 2026-12-31）：手機上做、要到 PC 才能完成的，先放雲端當待辦；PC 合併、上線後，雲端就清掉。
     手機：入庫、加入本篇／詳解延伸 → S.marks（toeicCoachV2，雲端）
     PC：單字維護區按「🔄 更新」→ bmPost() 把還在雲端的入庫交給 maint_單字維護區.py（本機暫存檔，不在專案裡）
       → json_merge_合併JSON.py 合併時，已有詳解的字連同來源寫進 bank_marks.json → commit、push
     正式網站：讀到公開的 bank_marks.json 已經有這一筆、而且同步成功 → bmTidy() 才從雲端拿掉（先在這台裝置留一份自動備份）

   bank_marks.json：{ v:1, items:[ 和 S.marks 同樣的欄位，沒有 note（我的備註不公開）和 updated ], words:[…], used:{…}, reports:{ 回報 id: 時間 } }（words／used 見下方「新單字」）
   網頁載入時把它併進 S.marks（BM.inj 記住哪些是題庫來的、當時的內容），其他程式照舊讀 S.marks；存檔時 bmOut() 再拿掉，不會存回雲端。
     · 在網頁上改了題庫裡的一筆 → 改過的那筆存進雲端（同 id，以雲端的為準），下次合併寫回題庫
     · 刪掉題庫裡的一筆 → S.bkDel[id]＝時間，只留這一小筆；下次合併時從題庫拿掉，上線後自動清除 */
const BM = { items: [], by: new Map(), key: new Map(), inj: new Map(), ok: false, busy: false, words: [], nwBy: new Map(), nwKey: new Map(), used: new Map(), nwInj: new Map(), pend: null, pendOf: null, rep: {} };
const BM_SITE = /\.github\.io$/i.test(location.hostname); // 正式網站：讀到的一定是已經 push 的題庫，只有這裡會清雲端
const BM_PORT = 5504; // maint_單字維護區.py 收件的埠
const bmAuto = t => /^使用者要求：請當成獨立入庫項目/.test(t); // newwords.js 的 NW_OWN_NOTE：程式自動加的，不是使用者的備註
const bmNote = m => { const t = String(m.note || '').trim(); return bmAuto(t) ? '' : t; };
const bmKey = m => m.qid + '|' + String(m.text || '').trim().toLowerCase().replace(/\s+/g, ' ') + '|' + (m.own ? 1 : 0);
function bmPub(m) { // 可以公開的內容（固定欄位順序）
  const o = {}; Object.keys(m).sort().forEach(k => { if (k !== 'note' && k !== 'updated' && m[k] !== undefined && m[k] !== null) o[k] = m[k]; }); return o;
}
const bmSig = m => JSON.stringify(bmPub(m)) + (bmNote(m) ? '\n' + bmNote(m) : '');
async function bmLoad() {
  try {
    const r = await fetch('bank_marks.json', { cache: 'no-cache' }); if (!r.ok) return;
    const j = await r.json(); if (!j || !Array.isArray(j.items)) return;
    BM.items = j.items.filter(m => m && m.id && m.qid && m.text);
    BM.by = new Map(BM.items.map(m => [m.id, m])); BM.key = new Map(BM.items.map(m => [bmKey(m), m])); 
    BM.words = (Array.isArray(j.words) ? j.words : []).filter(n => n && n.id && n.text); BM.used = new Map(Object.entries(j.used || {})); BM.rep = j.reports || {};
    BM.nwBy = new Map(BM.words.map(n => [n.id, n])); BM.nwKey = new Map(BM.words.map(n => [String(n.k), n])); BM.ok = true;
  } catch (e) {} // 還沒有這個檔、或離線：照舊只用雲端的
}
function bmInject(s) { // 把題庫的入庫併進 s.marks（s 剛從 localStorage 讀出來時呼叫）；雲端已經有同一筆就用雲端的
  BM.inj = new Map(); if (!BM.ok || !s) return;
  const a = Array.isArray(s.marks) ? s.marks : [], del = s.bkDel || {}, id = new Set(a.map(m => m && m.id)), ks = new Set(a.filter(Boolean).map(bmKey)), add = [];
  BM.items.forEach(b => {
    if (del[b.id] || id.has(b.id) || ks.has(bmKey(b))) return;
    const m = Object.assign({}, b, { note: '', updated: b.created }); add.push(m); BM.inj.set(m.id, bmSig(m));
  });
  s.marks = add.concat(a);
}
function bmOut(s) { // 存檔用：拿掉題庫來的，並記下被刪掉的
  if (!BM.inj.size) return s;
  const seen = new Set(), left = (s.marks || []).filter(m => { const g = m && BM.inj.get(m.id); if (g === undefined) return true; seen.add(m.id); return bmSig(m) !== g; });
  if (seen.size || BM.inj.size < 5) { // 一筆都不剩＝s 被換成沒併過題庫的那一份，不是使用者刪的
    const del = Object.assign({}, s.bkDel);
    BM.inj.forEach((g, id) => { if (seen.has(id)) delete del[id]; else if (!del[id]) del[id] = Date.now(); });
    if (Object.keys(del).length) s.bkDel = del; else delete s.bkDel;
  }
  return Object.assign({}, s, { marks: left });
}

/* ---------- 新單字：已有詳解、還沒有文章用過的（words）與已經用過的（used：{ 字: 日期 }）也放在題庫檔，雲端只留還沒寫詳解的 ----------
   words 併進 nwList()，新增文章的提示詞照樣優先帶入；有文章用過就不再列入，下次合併時移到 used（單字練習的「新單字」標籤用）。
   改了 words 裡的一筆 → 改過的存回雲端（同 id）；刪掉 → S.bkDel[id]，下次合併從題庫檔拿掉。 */
function bmNwPub(n) { const o = {}; Object.keys(n).sort().forEach(k => { if (!['note', 'updated', 't', 'k'].includes(k) && n[k] !== undefined && n[k] !== null && n[k] !== 0) o[k] = n[k]; }); return o; } // 備註不公開
const bmNwSig = n => { const o = bmNwPub(n); delete o.base; delete o.bx; return JSON.stringify(o); }; // base 只是寫法不同，不算修改
const bmNwDone = n => !n.bk && dnXi().has(dnKey(n.text)) && !(nwHasNote(n) && !nwDoneRec(n)); // 有自己的詳解（收在別的字裡不算）、備註也處理好了
function bmNwInject(a) { // nwList() 剛從 localStorage 讀出來時呼叫
  BM.nwInj = new Map(); if (!BM.words.length || typeof DATA === 'undefined' || !DATA.length) return a;
  if (BM.pendOf !== DATA) { BM.pend = BM.words.filter(n => nwStatus(n).st === 'pending'); BM.pendOf = DATA; } // 有文章用過的不再列入
  const del = (typeof S === 'object' && S && S.bkDel) || {}, id = new Set(a.map(n => n && n.id)), ks = new Set(a.filter(Boolean).map(n => dnKey(n.text))), add = [];
  BM.pend.forEach(b => { if (del[b.id] || id.has(b.id) || ks.has(dnKey(b.text))) return; const n = Object.assign({}, b, { note: '', updated: b.created, t: b.created }); delete n.k; add.push(n); BM.nwInj.set(n.id, bmNwSig(n)); });
  return add.concat(a);
}
function bmNwOut(a) { // nwSave() 用：題庫來的、沒改過的不存回雲端，並記下被刪掉的
  if (!BM.nwInj.size) return a;
  const seen = new Set(), left = a.filter(n => { const g = n && BM.nwInj.get(n.id); if (g === undefined) return true; seen.add(n.id); return bmNwSig(n) !== g || nwHasNote(n); });
  const del = S.bkDel || {}, n0 = Object.keys(del).length; let ch = 0;
  BM.nwInj.forEach((g, id) => { if (seen.has(id)) { if (del[id]) { delete del[id]; ch = 1; } } else if (!del[id]) { del[id] = Date.now(); ch = 1; } });
  if (ch) { S.bkDel = del; setTimeout(save, 0); }
  return left;
}
const bmNames = () => new Map([...BM.used, ...BM.words.map(n => [n.text, n.created])]); // practice.html：曾經加過的新單字
function bmNwPost() { // 交給合併工具的清單：能不能放進題庫檔（有沒有詳解、備註處理了沒）由合併工具用合併後的 daily.json 判斷
  const w = nwList().filter(n => n && !n.bk && n.id && n.text && !BM.nwInj.has(n.id)).map(n => { nwPack(n); const o = bmNwPub(n); o.k = dnKey(n.text); if (nwHasNote(n) && !nwDoneRec(n)) o.wait = 1; if (n.cf || n.sup || (bmNwDone(n) && nwStatus(n).st !== 'pending')) o.used = 1; return o; });
  nwList(); const live = new Set((BM.pend || []).map(n => n.id));
  return { words: w, used: BM.pend ? BM.words.filter(n => !live.has(n.id)).map(n => n.id) : [] };
}

/* ---------- PC：把還在雲端的入庫交給維護區程式（只有它開的視窗、按過「更新」才送） ---------- */
let BM_PT = null;
function bmPost() {
  clearTimeout(BM_PT); BM_PT = setTimeout(async () => {
    const I = window.csInfo && csInfo(); if (!I || !I.held || !I.pulled || typeof S !== 'object') return;
    const o = bmOut(S);
    try { await fetch(`http://127.0.0.1:${BM_PORT}/marks`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ v: 1, t: Date.now(), marks: (o.marks || []).filter(m => m && m.id && m.qid && m.text).map(bmPub), del: Object.keys(o.bkDel || {}), ...bmNwPost() }) }); } catch (e) {} // 維護區程式沒開：下次再送
  }, 800);
}

/* 舊版首頁的「單字紀錄」（toeicVocabV1，75 字）：早就併進新單字，使用者 2026-12-31 決定刪掉。
   寫成 []、不用 removeItem：移除鍵的話，別台裝置會把舊的又傳回雲端。以前的程式在沒開過的瀏覽器會把舊字再加回新單字（id＝nv_＋舊 id），
   使用者說不要留的 9 個字如果是這樣加回來、又沒改過，也一起拿掉。 */
const BM_OLD = 'toeicVocabV1', BM_OLD9 = new Set(['concerns', 'reapply', 'necessity', 'exclude', 'consultant', 'employ', 'associated', 'managerial', 'excutive']);
const bmOldList = () => { try { const a = JSON.parse(localStorage.getItem(BM_OLD) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
const bmOld9 = n => !!n && /^nv_/.test(n.id) && BM_OLD9.has(String(n.text).trim().toLowerCase()) && (n.updated || 0) === (n.created || 0);

/* ---------- 正式網站：雲端待辦已經在題庫完成 → 清掉 ---------- */
function bmPlan() { // 只算、不改。回傳每一類要清的東西
  const P = { marks: [], del: [], nw: [], ex: [], say: [], uk: [], gen: [], rep: [], old: bmOldList(), old9: nwList().filter(bmOld9) }, X = dnXi();
  (S.marks || []).forEach(m => {
    if (!m || BM.inj.has(m.id) || bmNote(m)) return; // 有自己寫的備註：留在雲端
    const b = BM.by.get(m.id);
    if (b ? bmSig(b) === bmSig(m) : BM.key.has(bmKey(m)) && !(S.saved || {})['m:' + m.qid + ':' + m.id]) P.marks.push(m);
  });
  P.del = Object.keys(S.bkDel || {}).filter(id => !BM.by.has(id) && !BM.nwBy.has(id));
  nwList().forEach(n => { // 已有自己的詳解、題庫檔也有這個字了 → 雲端不留（還沒有文章用過的，之後從題庫檔讀，照樣優先帶入新文章）
    if (!n || BM.nwInj.has(n.id) || !bmNwDone(n)) return;
    const k = dnKey(n.text), b = BM.nwBy.get(n.id);
    if (b ? bmNwSig(b) === bmNwSig(n) : BM.nwKey.has(k) || BM.used.has(k)) P.nw.push(n);
  });
  P.ex = exList().filter(exDone);
  P.say = sayList().filter(r => { const o = X.get(dnKey(r.text)), m = o && dnArr(o.e.says).find(q => q && dnNorm(q.say) === dnNorm(r.say)); return !!m && (!r.zh || sayClean(r.zh) === sayClean(m.zh)) && (!r.ipa || sayClean(r.ipa) === sayClean(m.ipa)); });
  if (VT.loaded) P.uk = Object.keys(S.uk || {}).filter(k => S.uk[k] && ukSame(S.uk[k].v, UKT.file.get(k)));
  const ids = new Set(DATA.map(idOf)); P.gen = Object.keys(S.gen || {}).filter(k => ids.has(k));
  P.rep = (S.reports || []).filter(r => r && (+BM.rep[r.id] >= (r.updated || 0) || // 對應這則回報的修正檔已經合併、上線（rp_done）
    ((r.status === 'fixed' || r.status === 'wontfix') && Date.now() - (r.updated || 0) > (r.me ? 6e5 : 7 * 864e5)))); // 自己標的留 10 分鐘（防按錯）；AI 判斷「不處理」的留 7 天，讓你看得到它的回答
  return P;
}
const bmCount = P => Object.values(P).reduce((n, a) => n + a.length, 0);
function bmApply(P) {
  if (P.old.length) localStorage.setItem(BM_OLD, '[]');
  if (P.old9.length) { const g = new Set(P.old9); P.nw = P.nw.filter(n => !g.has(n)); NW = nwList().filter(n => !g.has(n)); nwSave(); }
  if (P.nw.length) {
    P.nw.forEach(n => { if (n.mv) { const o = S.extOff || (S.extOff = {}); (o[n.mv] = o[n.mv] || {})[dnKey(n.text)] = 1; } }); // 從那篇移走的字：綜合測驗仍不考
    const gone = new Set(P.nw); NW = nwList().filter(n => !gone.has(n)); nwSave(); NW = null; // 重讀：還沒用過的改由題庫檔併進來
  }
  if (P.ex.length) { const g = new Set(P.ex); EXL = exList().filter(r => !g.has(r)); exSave(); }
  if (P.say.length) { const g = new Set(P.say.map(r => r.id)); saySave(sayList().filter(r => !g.has(r.id))); }
  P.marks.forEach(m => { const b = BM.by.get(m.id) || BM.key.get(bmKey(m)); if (b.id !== m.id) { Object.assign(m, b, { note: '' }); } BM.inj.set(m.id, bmSig(m)); }); // 之後算題庫的：存檔時不再寫進雲端
  P.del.forEach(id => { delete S.bkDel[id]; });
  P.uk.forEach(k => { delete S.uk[k]; }); P.gen.forEach(k => { delete S.gen[k]; });
  if (P.rep.length) { const g = new Set(P.rep); S.reports = S.reports.filter(r => !g.has(r)); }
  dnPvReset(); save();
}
async function bmTidy() {
  if (!BM_SITE || BM.busy || !BM.ok || (typeof VPEMB !== 'undefined' && VPEMB) || typeof DATA === 'undefined' || !DATA.length) return;
  const ready = () => { const I = window.csInfo && csInfo(); return !!(I && I.ok && !I.held && !I.paused && I.fresh); }; // 這台的修改都上傳了、畫面上的也是最新的
  if (!ready() || (typeof csBusy === 'function' && csBusy())) return; // 正在練習、錄音、打字：等下次同步
  BM.busy = true;
  try {
    if (!bmCount(bmPlan())) return;
    await csBackup('自動清理前：這台裝置'); // 備份沒存成功就不清
    if (!ready()) return;
    csQuiet(nwAutoMark); const P = bmPlan(), n = bmCount(P); if (!n) return;
    csQuiet(() => bmApply(P)); console.info('[清理雲端待辦]', Object.fromEntries(Object.entries(P).map(([k, a]) => [k, a.length])));
    dnToast(`已完成的 ${n} 筆已在題庫，從雲端清掉`);
  } catch (e) { console.error('[清理雲端待辦]', e); }
  finally { BM.busy = false; }
}
window.csOk = () => { setTimeout(bmPost, 0); setTimeout(bmTidy, 1500); }; // cloud-sync.js 每次同步成功時呼叫
