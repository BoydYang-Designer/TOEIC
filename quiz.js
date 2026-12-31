/* quiz.js — TOEIC Daily Coach 的「🧪 綜合測驗」（每一篇一個）：🔤 單字測驗（單字＋聽力，本檔）＋ 📖 文章測驗（quizart.js，需在本檔之後載入）
   載入順序：…→ newwords.js → quiz.js → tsl.js → daily.js（函式都是執行時才用到，放前放後都可以）
   依賴（執行時才用到）：daily.js／notes.js 的全域 S／cur／DATA／main／find／idOf／esc／card／btn／render／up／isLib／setVoice／spStop／skStopAll／
   splitSentences（timing.js，切原文句子）／skPlay（speak.js，播原文句子）／dnNav／dnToast／dnKey／dnExtraOf／dnLine／dnPri／dnSm／dnChip／dnBackBtn／vplay（單字、英文解釋、例句的 mp3 走詳解頁同一套，沒有檔案就機器發音）

   題庫：不寫死，每次打開設定頁時，從「這一篇現在」的詳解資料（核心單字 vocab＋extra_vocab）即時組出來。
     🔤 單字：英文解釋選單字／中文選英文／例句克漏字／詞形／搭配／多義／易混淆／近義／衍生字／相關字／（句子）同義改寫／字族分類（fc，詞性可複選）／介係詞（kind＝介係詞，詳解 grammar_note＋搭配例句，把介係詞挖空，見 qzPrep）；答完可播整句 mp3
     🎧 聽力（題幹只能聽，答完才顯示文字）：聽詞形（-s、-ed、-ing…）／聽音辨字（易混淆裡標 sound／spell 的字）／聽英文解釋選字／聽搭配／聽原文選字
     🗣️ 句子與搭配（QZ_SECS 的 sent，用詳解的所有例句）：看中文說英文（sv，口說，附 2–3 個提示字）／聽例句選中文（lz，無字幕）／中文排列句子（sw，點球標）／搭配詞配對（cm，3–5 組）／你說我念（rp，口說，音檔只播一次、不顯示文字）；
        🔤 單字另有「單字拼音」（sp：聽發音＋詞性＋中文，打字拼出單字；只出單一個字）；「多義配對」（mm：一個字的各個字義例句配意思，右邊多一個干擾意思）；
        口說題可跳過，跳過的不記錄、不計入成績（一回成績＝有作答的題答對數 ÷ 作答題數，沒麥克風也能通過）
   「題目面向」＝最小單位，每個面向各自記錄（鍵 = 文章 id | 字 | 面向 | 內容雜湊，與題目順序無關）。

   選題：每個段落各自套用 沒考過 70%／答錯過 25%／答對過 5%；某一類不夠就依 沒考過 → 答錯過 → 答對過（最久沒考的先）補；
         每個字這一回隨機問 1–3 題（單字、聽力各自算），排序時相鄰兩題盡量不同字、不同題型。
   紀錄：localStorage 鍵 toeicQuizV1（以 toeic 開頭 → cloud-sync 自動同步）。每筆都有 id、t → 兩台裝置依 id 合併。
     面向：{ id:'w1d1|confirm|col|abc', n:考過幾次, ok:答對幾次, last:最近一次對錯(1/0), t:最後考的時間 }
     一回：{ id:'S|w1d1|<ts>', a:'w1d1', n, ok, t, secs:{ vocab:[對,題], listen:[對,題] } }
   出題範圍（單字測驗）：全部／📄 文章內／🔍 詳解延伸（每題建立時標 q.scope：「這題的字有出現在文章裡」＝文章內，其餘＝詳解延伸；依「題目內容」判斷，不是依題型名稱）。
     📄 文章內＝題目的字（q.w）真的出現在文章裡（qzArtWords → q.aw），題型不限：原文題（原文克漏字、原文字義、聽原文選字；句子只用原文、選項只取文章裡的字）、英文解釋→單字／中文→英文／聽解釋選字（選項只取文章裡的字），再加上這些字的詳解題（詞形、搭配、非直覺搭配、易混淆、近義、反義、衍生字、相關字、例句克漏字、多義、聽例句、聽詞形、聽音辨字、聽搭配、AI 補寫的文法題…；句子是詳解例句，選項不限文章裡的字）。
     🔍 詳解延伸＝其他全部：不在文章裡的字的所有題目，以及同義改寫等沒有對應單字的題。
     範圍只影響「抽哪些題」，作答紀錄的鍵不變；一回紀錄多存 scope。
   偏好（段落勾選、題數、範圍、練習進度篩選）：qzPrefV1（只存在這台裝置）。
   練習進度篩選（QZ.pr＝{ l 聽力, s 口說 }，可複選）：只考 pron.js 的 prDetailPct 算出聽力總進度（pl）／口說總分（pct）≥ 90% 的字（qzPrFilter，掛在 qzUse）；兩個都勾＝交集。
   AI 補寫的題目（方案 B）：quiz_items.json（獨立檔，不放在 daily.json 裡；網頁開啟時由 daily.js 的 boot 呼叫 qzLoadItems 讀入，沒有這個檔也不影響）。
     每題 { id, a(文章 w1d1), w(詳解字), src(grammar_note／pattern／sentence／note), kind(重點／片語句型／句型／重點), stem, opts, ans(位置，從 0 算；複選題是陣列), why }；
     qzCustom 把它們轉成題目、和程式自動題混在同一個題池（歸在 🔤 單字）；題目鍵＝文章id|字|qi|id，所以 id 不能改。
     出題提示詞在「📋 資料（給 AI）」頁的第 ③ 項（qzGenPrompt）；合併用 json_merge_合併JSON.py 的「綜合測驗題」（w1d1_quiz.json → quiz_items.json）。
   回報：選擇題答完後（解析區、結果頁錯題卡）的「⚑ 題目有問題？」→ notes.js 的回報視窗（kind＝quiz，存進 S.reports，和「⚑ 回報彙整」同一份）；詳解頁的重整提示詞會附上這個字的題目與回報（qzReviseLines）。 */

const QZ_KEY = 'toeicQuizV1', QZ_PREF = 'qzPrefV1', QZ_PASS = 0.8;
const QZ_SECS = [['vocab', '🔤', '單字', 2], ['listen', '🎧', '聽力', 1], ['sent', '🗣️', '句子與搭配', 1]]; // 最後一欄＝分配題數的權重（15 題＝單字 8＋聽力 4＋句子與搭配 3，湊整數時依餘數分配）
const QZ_MIX = [['never', 0.70], ['wrong', 0.25], ['right', 0.05]];
const QZ_WORD_CAP = 2;
const QZ = { st: 'setup', part: 'word', scope: 'all', a: null, x: null, pool: null, sec: { vocab: 1, listen: 1, sent: 1 }, pr: { l: 0, s: 0 }, n: 15, qs: [], i: 0, picked: null, res: [], t0: 0, X: null, skip: 0, nomic: 0, nosnd: 0, wo: null, woT: '', woW: false, woK: null, cat: null }; // X＝非選擇題（口說／排列／配對／字族）目前的作答狀態；skip＝這一回跳過幾題；nomic＝不出口說題
const QZ_GEN = { src: { grammar_note: 1, pattern: 1, sentence: 1, note: 0 }, n: 10 }; // 「請 AI 補寫題目」提示詞的設定（存在 qzPrefV1.gen）
try { const p = JSON.parse(localStorage.getItem(QZ_PREF) || '{}'); if (Array.isArray(p.mix) && p.mix.length === 3 && p.mix.every(v => Number.isFinite(v) && v >= 0 && v <= 100) && p.mix.some(v => v > 0)) p.mix.forEach((v, i) => { QZ_MIX[i][1] = v; }); if (p.gen) { Object.keys(QZ_GEN.src).forEach(k => { if (p.gen.src && k in p.gen.src) QZ_GEN.src[k] = p.gen.src[k] ? 1 : 0; }); if ([5, 10, 15, 20].includes(p.gen.n)) QZ_GEN.n = p.gen.n; } if (p.sec) Object.keys(QZ.sec).forEach(k => { if (k in p.sec) QZ.sec[k] = p.sec[k] ? 1 : 0; }); if ([10, 15, 20].includes(p.n)) QZ.n = p.n; if (p.pr) { QZ.pr.l = p.pr.l ? 1 : 0; QZ.pr.s = p.pr.s ? 1 : 0; } if (p.nomic) QZ.nomic = 1; if (p.part === 'art') QZ.part = 'art'; if (['all', 'art', 'ext'].includes(p.scope)) QZ.scope = p.scope; else if (p.scope === 'word') QZ.scope = 'art'; /* 舊版的「🎯 文章單字」已併入「📄 文章內」 */ } catch (e) {}
try { if (JSON.parse(localStorage.getItem(QZ_PREF) || '{}').nosnd) QZ.nosnd = 1; } catch (e) {} // 完全靜音（不出口說與聽力題）
const qzPrefSave = () => { try { localStorage.setItem(QZ_PREF, JSON.stringify({ sec: QZ.sec, n: QZ.n, part: QZ.part, scope: QZ.scope, gen: QZ_GEN, mix: QZ_MIX.map(m => m[1]), nomic: QZ.nomic ? 1 : 0, nosnd: QZ.nosnd ? 1 : 0, pr: QZ.pr, ...(typeof qaPrefOut === 'function' ? qaPrefOut() : {}) })); } catch (e) {} };

/* ---------- 選題占比（設定頁可調；存在 qzPrefV1.mix）---------- */
const QZ_MIX_DEF = [70, 25, 5];
const QZ_MIX_PRESETS = [['預設', [70, 25, 5]], ['多考新題', [90, 10, 0]], ['多練錯題', [30, 60, 10]], ['全面複習', [20, 40, 40]]];
const qzMixPct = () => qzLrm(100, QZ_MIX.map(m => m[1])); // 換算成加起來剛好 100 的整數百分比
function qzSetMix(i, v) { v = Math.max(0, Math.min(100, Math.round(Number(v) || 0))); QZ_MIX[i][1] = v; if (!QZ_MIX.some(m => m[1] > 0)) QZ_MIX.forEach((m, j) => { m[1] = QZ_MIX_DEF[j]; }); qzPrefSave(); qzSetup(); }
function qzMixPreset(a) { a.forEach((v, i) => { QZ_MIX[i][1] = v; }); qzPrefSave(); qzSetup(); }

/* ---------- 小工具 ---------- */
const qzShuf = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const qzH = s => { let h = 5381; s = String(s); for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); };
const qzRx = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const qzCap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const qzPad = n => String(n).padStart(2, '0');
const qzBlankStr = '＿＿＿＿';
const qzKey = s => (typeof dnKey === 'function' ? dnKey(s) : String(s).trim().toLowerCase());
const qzArr = v => Array.isArray(v) ? v : (v ? [v] : []);
const qzExtras = x => Array.isArray(x && x.extra_vocab) ? x.extra_vocab : [];
function qzFind(sent, surf) { // 在句子裡找 surf（單字邊界、不分大小寫）→ { from, to, s } 或 null
  if (!surf) return null;
  const m = new RegExp('(^|[^A-Za-z0-9])(' + qzRx(surf) + ')(?![A-Za-z0-9])', 'i').exec(sent);
  return m ? { from: m.index + m[1].length, to: m.index + m[1].length + m[2].length, s: m[2] } : null;
}
const qzBlankAt = (sent, from, to) => sent.slice(0, from) + qzBlankStr + sent.slice(to);
const qzMask = (s, w) => { // 英文解釋裡出現答案（含常見變化形）→ 遮起來
  if (!s || !w || /\s/.test(w)) return s;
  const b = qzRx(w.toLowerCase()), st = qzRx(w.toLowerCase().replace(/e$/, '').replace(/([^aeiou])y$/, '$1'));
  return String(s).replace(new RegExp('\\b(?:' + b + '(?:s|es|d|ed|ing|ly|er|ers)?|' + st + '(?:ing|ed|er|ers|ies|ied|ier|ily))\\b', 'gi'), qzBlankStr);
};

/* ---------- 紀錄 ---------- */
let QZ_R = null;
const qzRecs = () => { if (QZ_R) return QZ_R; try { QZ_R = JSON.parse(localStorage.getItem(QZ_KEY) || '[]'); } catch (e) { QZ_R = []; } if (!Array.isArray(QZ_R)) QZ_R = []; return QZ_R; };
const qzReload = () => { QZ_R = null; return qzRecs(); };
const qzSaveR = () => { try { localStorage.setItem(QZ_KEY, JSON.stringify(qzRecs())); } catch (e) {} };
const qzRecMap = () => { const m = new Map(); qzRecs().forEach(r => { if (r && r.id && !String(r.id).startsWith('S|')) m.set(r.id, r); }); return m; };
function qzRecord(q, ok) {
  if (QZ.demo && typeof cur !== 'undefined' && cur.view === 'quiz') return; // 🧭 題型總覽的試測：不記錄
  const L = qzRecs(); let r = L.find(v => v && v.id === q.key);
  if (!r) { r = { id: q.key, n: 0, ok: 0 }; L.push(r); }
  r.n = (r.n || 0) + 1; r.ok = (r.ok || 0) + (ok ? 1 : 0); r.last = ok ? 1 : 0; r.t = Date.now(); qzSaveR();
}
function qzLast(aid) { let b = null; qzRecs().forEach(r => { if (r && r.a === aid && String(r.id).startsWith('S|') && (!b || r.t > b.t)) b = r; }); return b; }
function qzSaveSession(aid, res) {
  if (QZ.demo) return; // 試測不寫整回成績
  const secs = {}; res.forEach(o => { const s = secs[o.q.sec] || (secs[o.q.sec] = [0, 0]); s[1]++; if (o.ok) s[0]++; });
  const t = Date.now(), n = res.length, ok = res.filter(o => o.ok).length, L = qzRecs();
  L.push({ id: 'S|' + aid + '|' + t, a: aid, n, ok, t, secs, scope: QZ.scope });
  const mine = L.filter(r => r && r.a === aid && String(r.id).startsWith('S|')).sort((p, q) => q.t - p.t).slice(30); // 每篇只留最近 30 回
  if (mine.length) { const drop = new Set(mine.map(r => r.id)); QZ_R = L.filter(r => !drop.has(r && r.id)); }
  qzSaveR();
}

/* ---------- 字池（拿來做干擾選項）---------- */
function qzWords(x) {
  const out = new Map();
  const add = (w, pos, type) => { w = String(w || '').trim(); if (!w || /[一-鿿]/.test(w)) return; const k = w.toLowerCase(); if (!out.has(k)) out.set(k, { w, pos: pos || '', type: type || (/\s/.test(w) ? 'phrase' : 'word') }); };
  (x.vocab || []).forEach(v => add(v.word, v.pos, 'word'));
  qzExtras(x).forEach(e => { if (e.type !== 'sentence') add(e.text, e.pos, e.type); });
  return [...out.values()];
}
let QZ_GW = null;
function qzGlobalWords() {
  const n = (typeof DATA !== 'undefined' ? DATA.length : 0);
  if (QZ_GW && QZ_GW.n === n) return QZ_GW.a;
  const m = new Map(); DATA.forEach(x => qzWords(x).forEach(o => { const k = o.w.toLowerCase(); if (!m.has(k)) m.set(k, o); }));
  QZ_GW = { n, a: [...m.values()] }; return QZ_GW.a;
}
/* ---------- 選項中文：答完題後，每個英文選項下方顯示中文意思 ----------
   字典從資料自動收集：vocab、extra_vocab 的 text／forms／derived／family／similar／confusable／collocations 與各例句（en → zh）。
   先查本篇、再查全部文章；主要字（vocab、text）優先於附屬欄位。查不到就不顯示（詞性題的 n.／v. 等不會有）。 */
const qzCz = z => String(z || '').replace(/【[\s\S]*$/, '').trim();
function qzZhCollect(x, m, m2, main) {
  const put = (w, zh) => { w = String(w || '').trim(); zh = qzCz(zh); if (!w || !zh || /[一-鿿]/.test(w)) return; const k = w.toLowerCase(); if (!m.has(k)) m.set(k, zh); const k2 = qzKey(w); if (!m2.has(k2)) m2.set(k2, zh); };
  const ex = o => o && o.example && put(o.example.en, o.example.zh);
  if (main) { (x.vocab || []).forEach(v => v && put(v.word, v.zh)); qzExtras(x).forEach(e => e && e.type !== 'sentence' && put(e.text, e.zh)); return; }
  qzExtras(x).forEach(e => {
    if (!e) return;
    qzArr(e.examples).forEach(o => o && put(o.en, o.zh));
    qzArr(e.forms).forEach(f => { if (f) { put(f.w, f.zh); ex(f); } });
    ['derived', 'family'].forEach(k => qzArr(e[k]).forEach(o => { if (o) { put(o.w, o.zh); ex(o); } }));
    ['similar', 'confusable'].forEach(k => qzArr(e[k]).forEach(o => { if (o) { put(o.word || o.phrase || o.w, o.zh); ex(o); } }));
    qzArr(e.collocations).forEach(c => { if (c) { put(c.phrase, c.zh); ex(c); } });
    qzArr(e.senses).forEach(ex);
  });
}
let QZ_ZH = null;
function qzZhDict(x) {
  const mk = a => { const m = new Map(), m2 = new Map(); a.forEach(y => qzZhCollect(y, m, m2, true)); a.forEach(y => qzZhCollect(y, m, m2, false)); return [m, m2]; };
  const all = typeof DATA !== 'undefined' ? DATA : [], sig = all.length + ':' + all.reduce((n, y) => n + qzExtras(y).length, 0);
  if (!QZ_ZH || QZ_ZH.sig !== sig) QZ_ZH = { sig, g: mk(all), own: new Map() };
  const id = typeof idOf === 'function' ? idOf(x) : (x.week + '_' + x.day);
  if (!QZ_ZH.own.has(id)) QZ_ZH.own.set(id, mk([x]));
  return [QZ_ZH.own.get(id), QZ_ZH.g];
}
function qzOptZh(x, t) { // 回傳這個選項的中文；中文選項或查不到回傳空字串
  t = String(t || '').trim(); if (!t || /[一-鿿]/.test(t)) return '';
  const k = t.toLowerCase(), k2 = qzKey(t), kp = k.replace(/[.!?]+$/, '');
  for (const [m, m2] of qzZhDict(x)) { const z = m.get(k) || m.get(kp) || m2.get(k2); if (z) return z; }
  return '';
}
/* ---------- 不能互當干擾選項（放進句子都通順，會變成兩個答案）---------- */
const QZ_NO_PAIR = [ // 手動清單：遇到有爭議的題目，在這裡加一組（原形即可，同一組內任兩字都不會互為干擾）
  ['advanced', 'revolutionary'],
];
const qzZhParts = z => qzCz(z).replace(/（[^）]*）|\([^)]*\)/g, '').split(/[；;、，,／/\s]+/).map(t => t.replace(/的$/, '')).filter(Boolean);
let QZ_SIM = null;
function qzSimMap() { // 全部詳解裡標為 similar 的字（雙向）
  const all = typeof DATA !== 'undefined' ? DATA : [], sig = all.length + ':' + all.reduce((n, y) => n + qzExtras(y).length, 0);
  if (QZ_SIM && QZ_SIM.sig === sig) return QZ_SIM.m;
  const m = new Set();
  all.forEach(y => qzExtras(y).forEach(e => e && e.text && qzArr(e.similar).forEach(o => { const w = o && (o.phrase || o.word); if (w) { m.add(qzKey(e.text) + '|' + qzKey(w)); m.add(qzKey(w) + '|' + qzKey(e.text)); } })));
  QZ_SIM = { sig, m }; return m;
}
function qzClash(a, b, za, zb) { // a＝正解、b＝候選干擾字、za／zb＝兩者的中文
  const ka = qzKey(a), kb = qzKey(b);
  if (QZ_NO_PAIR.some(g => { const k = g.map(qzKey); return k.includes(ka) && k.includes(kb); })) return true;
  if (qzSimMap().has(ka + '|' + kb)) return true;
  const A = qzZhParts(za); return qzZhParts(zb).some(t => A.includes(t));
}
function qzDistract(x, ans, pos, type, k, pref, ban) { // 干擾選項：先用 pref（易混淆、近義…），再同詞性，再同類型，最後別篇的字；ban＝不能當干擾的字（近義字：放進句子也通順，會變成兩個答案）
  const seen = new Set([String(ans).toLowerCase(), qzKey(ans)]), out = [];
  qzArr(ban).forEach(b => { seen.add(String(b).toLowerCase()); seen.add(qzKey(b)); });
  const take = a => { for (const o of a) { if (out.length >= k) return; const s = typeof o === 'string' ? o : o.w, key = s.toLowerCase(); if (!s || seen.has(key) || seen.has(qzKey(s)) || qzClash(ans, s, qzOptZh(x, ans), qzOptZh(x, s))) continue; seen.add(key); seen.add(qzKey(s)); out.push(s); } };
  const ty = o => (type === 'phrase') === (o.type === 'phrase');
  take(qzShuf(pref || []));
  const P = qzWords(x).filter(ty), G = qzGlobalWords().filter(ty);
  take(qzShuf(P.filter(o => pos && o.pos === pos))); take(qzShuf(P));
  take(qzShuf(G.filter(o => pos && o.pos === pos))); take(qzShuf(G));
  return out;
}

/* ---------- 文章內：只用原文的字和句子 ---------- */
function qzSents(x) { // 原文句子（切法和 timing 相同，所以有 timing 就能播 mp3 的那一句）；To:／Subject: 等信件標頭不算
  const p = String(x.passage || ''), tm = qzArr(x.timing);
  return splitSentences(p).map(([from, to]) => { const t = tm.find(v => v && v.from === from && v.to === to); return Object.assign({ from, to, t: p.slice(from, to) }, t ? { start: t.start, end: t.end, words: t.words, stress: t.stress, acc: t.acc } : {}); })
    .filter(s => !/^(?:To|From|Subject|Date|Cc|Re)\s*:/i.test(s.t));
}
function qzSurf(e, sent) { // 這句裡出現的這個字：原形，或同詞性的詞形變化（不算衍生成別的詞性）
  const base = qzFind(sent, e.text); if (base) return base;
  for (const f of qzArr(e.forms)) { if (!f || !f.w || (f.pos && e.pos && f.pos !== e.pos)) continue; const m = qzFind(sent, f.w); if (m) return m; }
  return null;
}
function qzArtWords(x) { // Map：qzKey(字) → 出現在原文裡的字（詳解＋核心單字）
  const out = new Map(), p = String(x.passage || '');
  const add = (e, wk) => { if (out.has(qzKey(e.text))) return; const m = qzSurf(e, p); if (m) out.set(qzKey(e.text), { e, wk, w: e.text, surf: m.s, pos: e.pos || '', type: e.type || (/\s/.test(e.text) ? 'phrase' : 'word'), zh: e.zh || '' }); };
  qzExtras(x).forEach(e => { if (e && e.text && e.type !== 'sentence') add(e, qzKey(e.lemma || e.text)); });
  const has = new Set(qzExtras(x).flatMap(e => e ? [qzKey(e.lemma || e.text || ''), qzKey(e.text || '')] : []));
  (x.vocab || []).forEach(v => { if (v && v.word && !has.has(qzKey(v.word))) add({ text: v.word, ipa: v.ipa, pos: v.pos, zh: v.zh, type: /\s/.test(v.word) ? 'phrase' : 'word' }, qzKey(v.word)); });
  return out;
}
function qzArtPick(A, a, field, ban) { // 文章內的干擾選項：只從原文的字裡挑（同類型同詞性 → 同類型 → 其他），不夠就少一個選項，不拿外面的字補
  const seen = new Set([a.wk, qzKey(a.w)].concat(qzArr(ban).map(qzKey))), L = qzShuf([...A.values()]).filter(o => !seen.has(o.wk) && !seen.has(qzKey(o.w)) && o[field] && !qzClash(a.w, o.w, a.zh, o.zh));
  const rank = o => (o.type === a.type ? 0 : 2) + (o.pos === a.pos ? 0 : 1);
  return [...new Set(L.sort((p, q) => rank(p) - rank(q)).map(o => o[field]))].filter(v => v !== a[field]).slice(0, 3);
}
function qzArtSent(x) { // 用原文句子出的題：原文克漏字、原文字義、聽原文選字
  const Q = [], A = qzArtWords(x), S = qzSents(x), list = [...A.values()];
  const au = s => ({ kind: 'passage', seg: s, fb: s.t });
  const add = (sec, q) => { q.sec = sec; q.art = 1; q.min = 3; const r = qzMake(q); if (r) Q.push(r); };
  list.forEach(a => {
    const e = a.e, why0 = qzWhyWord(e), sim = qzArr(e.similar).map(v => v && (v.phrase || v.word));
    S.forEach(s => {
      if (skWcQz(s.t) < 4) return;
      const m = qzSurf(e, s.t); if (!m) return;
      const here = list.filter(o => qzSurf(o.e, s.t)).map(o => o.w), base = 'ps|' + qzH(s.t), h = qzH(s.t); // 同一句原文一回只出一次，避免前一題洩漏答案
      const up = m.from === 0, ds = qzArtPick(A, Object.assign({}, a, { surf: m.s }), 'surf', here.concat(sim));
      add('vocab', { key: `${a.wk}|pc|${h}`, w: a.wk, base, kind: '原文克漏字', sentAu: au(s), stem: qzStemCloze(qzBlankAt(s.t, m.from, m.to), '文章原句'), ans: up ? qzCap(m.s) : m.s, ds: up ? ds.map(qzCap) : ds, why: `<p>${esc(s.t)}</p>${why0}` });
      add('listen', { key: `${a.wk}|pl|${h}`, w: a.wk, base, kind: '聽原文選字', au: au(s), stem: '<p class="text-lg leading-relaxed">🎧 聽文章裡的一句話，選出這句有出現的單字／片語。</p>', ans: a.w, ds: qzArtPick(A, a, 'w', here), why: `<p>${esc(s.t)}</p>${why0}` });
      const sn = qzArr(e.senses).find(v => v && v.in_passage && v.zh);
      if (sn) add('vocab', { key: `${a.wk}|ps|${h}`, w: a.wk, base, kind: '原文字義', sentAu: au(s), stem: `<p class="text-xs text-slate-500 mb-1">文章這句話裡的 <b>${esc(m.s)}</b> 是什麼意思？</p><p class="text-lg leading-relaxed">${esc(s.t)}</p>`, stemAu: au(s), ans: sn.zh, ds: qzArtPick(A, Object.assign({}, a, { zh: sn.zh }), 'zh', here), why: `${sn.en ? `<p class="text-slate-500">${esc(sn.en)}</p>` : ''}${why0}` });
    });
  });
  return Q;
}
const skWcQz = t => (String(t).match(/\S*[A-Za-z0-9]\S*/g) || []).length;

/* ---------- AI 補寫的題目（quiz_items.json）---------- */
let QZ_ITEMS = [], QZ_EXP = new Map(); // QZ_EXP＝quiz_explain.json：題目 key → AI 針對解說
const qzExHtml = q => { const t = QZ_EXP.get(q.key); return t ? `<div class="mt-3 rounded-lg border border-indigo-300 dark:border-indigo-800 p-3 text-sm"><p class="font-semibold mb-1">🤖 針對解說</p><p class="whitespace-pre-line leading-relaxed">${esc(t)}</p></div>` : ''; };
/* AI 建議：勾選本回錯題 → 複製提示詞 → AI 回 JSON → json_merge_合併JSON.py（綜合測驗解說）合併 */
const qzAiPlain = h => { const d = document.createElement('div'); d.innerHTML = String(h).replace(/<\/(p|div|li)>|<br\s*\/?>/g, '$&\n'); return d.textContent.replace(/\n\s*\n+/g, '\n').trim(); };
const qzAiBad = () => QZ.res.filter(o => !o.ok);
function qzAiOpen() {
  dnModal(`<div class="${card} w-full max-w-lg p-4 max-h-[80vh] overflow-y-auto"><div class="flex justify-between mb-2"><h2 class="font-bold">🤖 AI 建議</h2><button onclick="dnClose()" class="cursor-pointer" aria-label="關閉">×</button></div>
    <p class="text-xs text-slate-500 mb-3">勾選要 AI 解說的題目。AI 回傳的 JSON 存成 w1d1_explain.json，用 json_merge_合併JSON.py 的「綜合測驗解說」合併。</p>
    ${qzAiBad().map((o, i) => `<label class="flex gap-2 py-2 border-b border-slate-100 dark:border-slate-800 text-sm"><input type="checkbox" class="qz-ai" value="${i}" checked><span>${esc(qzAiPlain(o.q.stem).slice(0, 90) || o.q.kind)}${QZ_EXP.has(o.q.key) ? '（已有解說，會覆蓋）' : ''}</span></label>`).join('')}
    <button onclick="qzAiCopy()" class="${btn} ${dnPri} mt-3">複製給 AI</button></div>`);
}
async function qzAiCopy() {
  const bad = qzAiBad(), pick = [...document.querySelectorAll('.qz-ai:checked')].map(el => bad[+el.value]);
  if (!pick.length) { dnToast('請至少勾一題'); return; }
  const body = pick.map((o, n) => `【第 ${n + 1} 題】id：${JSON.stringify(o.q.key)}\n${qzAiPlain(o.q.stem)}\n`
    + (qzIsX(o.q) ? qzAiPlain(qzXAns(o)) : `選項：${o.q.opts.map(p => p.t).join(' / ')}\n我選：${qzOptText(o.q, o.i)}\n正解${qzMulti(o.q) ? '（複選）' : ''}：${qzOptText(o.q, o.q.ans)}`)
    + `\n原解析：${qzAiPlain(o.q.why)}`).join('\n\n');
  const text = '我在多益測驗答錯了下面的題目。請逐題用繁體中文寫針對性解說（150 字內）：我為什麼可能選錯、正解的關鍵、下次怎麼判斷。解說會在答完題後顯示，選項順序每次會打亂，不要用 A／B 代號。\n只回傳 JSON（id 原樣照抄）：\n{"explains":[{"id":"…","explain":"…"}]}\n\n' + body;
  try { await navigator.clipboard.writeText(text); dnToast(`已複製 ${pick.length} 題`); } catch (e) { dnToast('複製失敗，請再按一次'); }
}
async function qzLoadItems() { // 讀不到（沒有這個檔、或雙擊開啟 file://）就當作沒有，不影響其他題目
  try { const r = await fetch('quiz_items.json', { cache: 'no-cache' }); if (r.ok) { const j = await r.json(); QZ_ITEMS = Array.isArray(j) ? j : (j && Array.isArray(j.items) ? j.items : []); } } catch (e) { QZ_ITEMS = []; }
  try { const r = await fetch('quiz_explain.json', { cache: 'no-cache' }); if (r.ok) QZ_EXP = new Map(((await r.json()).items || []).map(it => [it.id, it.explain])); } catch (e) {}
  try { if (window.dpPull) await window.dpPull(); } catch (e) {} // 深入詳解的練習題（word_deep.json）
}
const qzLibItem = (it, keys) => { // 題目掛在字庫（a＝w0d1）、而這個字的詳解正好是本篇借來的字庫詳解 → 算本篇的題（字庫字的小測驗是在「正在瀏覽的文章」的題池裡跑；題目鍵沿用本篇 id，和其他字庫題一樣）
  const m = /^w(\d+)d(\d+)$/.exec(String(it.a || '')), lib = m ? find(+m[1], +m[2]) : null;
  return !!(lib && isLib(lib) && keys.has(qzKey(it.w || '')));
};
function qzCustom(x) { // quiz_items.json 裡 a＝這一篇的題目 → 一般題目（和自動題混在同一個題池）
  const aid = idOf(x), ex = qzExtras(x), Q = [];
  const keys = new Set([...ex.flatMap(e => [e.text, e.lemma]), ...(x.vocab || []).map(v => v && v.word)].filter(Boolean).map(qzKey));
  const deep = window.dpQuizItems ? window.dpQuizItems(aid, keys) : [];
  QZ_ITEMS.map(it => [it, 'ai']).concat(deep.map(it => [it, 'deep'])).forEach(([it, org]) => { // org＝題目來源（執行期標記，不寫進檔案）：quiz_items.json＝ai、深入詳解的練習題＝deep
    if (!it || it.retired || !it.id || !it.stem || !Array.isArray(it.opts)) return; // retired＝已淘汰的舊題：不進題池（作答紀錄還留著，只是不再出這題）
    if (it.a !== aid && !(org === 'ai' && qzLibItem(it, keys))) return; // 字庫字（a＝w0d1）的題目：借來的字庫詳解在本篇時也要收
    const opts = it.opts.map(String), A = [].concat(it.ans).map(v => v === null || v === '' ? NaN : Number(v)); // ans＝整數（單選）或整數陣列（複選）
    if (!A.length || new Set(A).size !== A.length || !A.every(i => Number.isInteger(i) && i >= 0 && i < opts.length) || (A.length > 1 && A.length >= opts.length)) return; // 複選至少要留一個錯的選項
    const right = A.map(i => opts[i]);
    const e = ex.find(o => o && qzKey(o.text) === qzKey(it.w || '')); // 找到對應的詳解 → 題目的「字」跟其他題一致（lemma），文章內的範圍才抓得到
    const wk = e ? (e.type === 'sentence' ? 's' + qzH(e.text) : qzKey(e.lemma || e.text)) : qzKey(it.w || it.id);
    const q = qzMake({ key: `${wk}|qi|${it.id}`, org, sec: 'vocab', kind: it.kind || '文法', w: wk, stem: qzStemCloze(String(it.stem).replace(/_{2,}|＿{2,}/g, qzBlankStr), ''), ans: right[0], answers: right, ds: opts.filter((o, i) => !A.includes(i)), fixed: it.fixed, order: it.fixed ? opts : null, min: Math.min(4, opts.length),
      why: `<p>${esc(it.why || '')}</p>${e && e.type !== 'sentence' ? `<p class="text-xs text-slate-400 mt-1"><b>${esc(e.text)}</b>${e.pos ? ' ' + esc(e.pos) : ''}${e.zh ? ' — ' + esc(e.zh) : ''}</p>` : ''}` });
    if (q) Q.push(q);
  });
  return Q;
}

/* ---------- 做一題 ---------- */
/* 單選：q.ans／作答是一個位置；複選（AI 題）：是由小到大的位置陣列。要讀答案一律用下面這幾個，不要直接 opts[q.ans] */
const qzMulti = q => Array.isArray(q.ans);
const qzHas = (a, i) => [].concat(a).includes(i);
const qzAbc = a => [].concat(a).map(i => 'ABCD'[i]).join('、');
const qzOptText = (q, a) => [].concat(a).map(i => q.opts[i] ? q.opts[i].t : '').join(' / ');
const qzOptAbc = (q, a) => [].concat(a).map(i => 'ABCD'[i] + '. ' + (q.opts[i] ? q.opts[i].t : '')).join('、');
const qzRight = (q, a) => [].concat(a).length === [].concat(q.ans).length && [].concat(a).every(i => qzHas(q.ans, i)); // 複選要全部選對、不多不少
const qzSelOf = q => (QZ.M && QZ.M.q === q) ? QZ.M.set : []; // 複選題「還沒按檢查答案」時勾了哪些
function qzMake(o) {
  const right = (o.answers || [o.ans]).map(String), seen = new Set(right.map(t => t.toLowerCase())), ds = []; // right＝全部正解（自動題只有一個）
  for (const d of (o.ds || [])) { const k = String(d).toLowerCase(); if (!d || seen.has(k)) continue; seen.add(k); ds.push(String(d)); if (ds.length >= 4 - right.length) break; }
  const min = o.min || 4; if (ds.length + right.length < min) return null;
  let opts = right.map(t => ({ t, c: 1 })).concat(ds.map(t => ({ t })));
  if (!o.fixed) opts = qzShuf(opts);
  else if (o.order) opts = o.order.map(t => opts.find(p => p.t === t)).filter(Boolean);
  if (o.optAu) opts.forEach(p => { p.au = { kind: 'vplay', text: p.t, suf: '', fb: p.t }; });
  return { key: o.key, art: o.art ? 1 : 0, sec: o.sec, kind: o.kind, w: o.w || '', cap: o.cap || QZ_WORD_CAP, base: o.base || '', stem: o.stem, stemAu: o.stemAu || null, au: o.au || null, opts, ans: right.length > 1 ? opts.map((p, i) => p.c ? i : -1).filter(i => i >= 0) : opts.findIndex(p => p.c), why: o.why || '', sentAu: o.sentAu || null, ansAu: o.ansAu || null, lis: o.lis != null ? o.lis : (o.sec === 'listen' ? 1 : 0), mode: 'mc', ansT: '', org: o.org || '' };
}
const qzWhyWord = e => `<p><b>${esc(e.text)}</b>${e.ipa ? ` <span class="text-slate-400">${esc(e.ipa)}</span>` : ''}${e.pos ? ' ' + esc(e.pos) : ''}${e.zh ? ' — ' + esc(e.zh) : ''}</p>${e.en ? `<p class="text-slate-500">${esc(e.en)}</p>` : ''}${e.grammar_note ? `<p class="text-xs text-slate-500 mt-1 whitespace-pre-line">💡 ${esc(e.grammar_note)}</p>` : ''}`;
const qzStemCloze = (sent, hint) => `<p class="text-lg leading-relaxed">${esc(sent).replace(qzBlankStr, '<span class="inline-block min-w-[4rem] border-b-2 border-indigo-500 text-center text-indigo-500">？</span>')}</p>${hint ? `<p class="text-xs text-slate-400 mt-1">${hint}</p>` : ''}`;

/* ===== 🔗 介係詞題（kind＝「介係詞」，歸在 🔤 單字）=====
   不用 AI 補寫：從詳解資料即時組題（qzBuildOf 呼叫 qzPrep）。
   ① 單字（單一個字）：讀 grammar_note，抓出「這個字接哪些介係詞」（沒有否定語氣的句段＝正解候選 pos；
      有「不能／不是／不接…」的句段＝常見錯誤 neg，優先拿來當干擾選項）→ 在 examples／collocations／forms 的例句裡，
      找「這個字（含詞形變化）後面 0–2 個字內接 pos 介係詞」的句子 → 把那個介係詞挖空。
   ② 片語／搭配（collocations 的 phrase、或詳解本身是片語）：phrase 裡有介係詞（不在第一個字）→ 在例句裡找「前一個字＋介係詞」→ 挖空。
   安全規則：to 只有後面接名詞（限定詞／代名詞／V-ing／大寫字）才算介係詞（排除不定詞 to V）；
             干擾項避開「也常說得通」的介係詞（QZP_ALSO，例如答案是 in 就不放 on／at）；干擾項一律不放 grammar_note 認可的介係詞。
   題目鍵＝字|prep|雜湊（句子＋位置），解析附原句、中文與該字的 grammar_note。 */
const QZP_PREP = ['by', 'to', 'for', 'of', 'on', 'in', 'at', 'with', 'from', 'about', 'into', 'as', 'over', 'under', 'through', 'after', 'before', 'within', 'between', 'against', 'among', 'upon', 'toward', 'towards', 'during', 'across', 'without'];
const QZP_SET = new Set(QZP_PREP), QZP_ALT = QZP_PREP.join('|');
const QZP_FILL = ['in', 'on', 'at', 'for', 'to', 'of', 'with', 'from', 'by', 'about', 'into', 'over'], QZP_TRIO = ['in', 'on', 'at'];
const QZP_NEG = /不能|不可|不是|不接|不要|不用|不會|不得|別用|別寫|錯誤|誤用|而非|而不是|不加/;
const QZP_NP = new Set(['the', 'a', 'an', 'our', 'your', 'their', 'his', 'her', 'its', 'my', 'this', 'that', 'these', 'those', 'all', 'each', 'every', 'any', 'me', 'us', 'them', 'him', 'it', 'you', 'what', 'whom', 'which']);
const QZP_FUNC = new Set(['a', 'an', 'the', 'be', 'is', 'are', 'am', 'was', 'were', 'been', 'being', 'to', 'of', 'in', 'on', 'at', 'and', 'or', 'not', 'no', 'one', 'it']);
function qzpNote(note) { // grammar_note → { pos, neg }（英文介係詞集合）
  const pos = new Set(), neg = new Set();
  const body = String(note || '').split(/\n\s*\n/).filter(p => !/^\s*【(發音|拼字|記法)】/.test(p)).join('\n'); // 這幾類不是在講介係詞
  body.split(/\n|(?=[✓✗])/).flatMap(line => line.split(/[。；;，,]/).map(cl => [cl, /^\s*✗/.test(line)])).forEach(([cl, bad]) => {
    const isNeg = bad || QZP_NEG.test(cl), isPrepNote = /介係詞|介系詞/.test(cl);
    let toks = (cl.match(/[A-Za-z]+/g) || []).map(t => t.toLowerCase()).filter(t => QZP_SET.has(t));
    if (!isPrepNote && /\bto\s*\+?\s*V\b|to\s*\+?\s*原形|不定詞/i.test(cl)) toks = toks.filter(t => t !== 'to'); // 不定詞 to 不算介係詞
    toks.forEach(t => (isNeg ? neg : pos).add(t));
  });
  pos.forEach(t => neg.delete(t));
  return { pos, neg };
}
function qzpToOk(sent, endIdx) { // 答案是 to：後面要像名詞（限定詞／代名詞／V-ing／大寫字）才算介係詞
  const m = /^\s*([A-Za-z][A-Za-z'’-]*)/.exec(sent.slice(endIdx)); if (!m) return false;
  const w = m[1]; return QZP_NP.has(w.toLowerCase()) || /ing$/i.test(w) || /^[A-Z]/.test(w);
}
const QZP_ALSO = { in: ['on', 'at', 'of', 'within', 'into', 'during'], on: ['in', 'at', 'about', 'upon', 'over', 'of'], at: ['in', 'on', 'about', 'by'], for: ['to', 'of', 'on', 'about'], to: ['for', 'of', 'into', 'toward', 'towards', 'on'], of: ['for', 'in', 'about', 'from', 'on', 'to'], about: ['on', 'of', 'over', 'at'], with: ['by'], by: ['with', 'through', 'at'], from: ['of', 'by'], as: ['for'], into: ['in', 'to'], over: ['on', 'about'], upon: ['on'], during: ['in', 'through', 'over', 'within', 'at'], through: ['by', 'during', 'over'], within: ['in'], between: ['among'], among: ['between'], after: ['in'] }; // 常常也說得通的介係詞：不拿來當干擾項
function qzpDs(ans, np) { // 3 個干擾選項：grammar_note 明講「不是」的優先（作者認定是錯的），再從常見介係詞補（避開容易互通的）
  const a = ans.toLowerCase(), also = new Set(QZP_ALSO[a] || []), bad = new Set([a, ...np.pos]);
  const first = qzShuf([...np.neg].filter(p => !bad.has(p))), rest = qzShuf(QZP_FILL.filter(p => !bad.has(p) && !also.has(p) && !first.includes(p)));
  return first.concat(rest).slice(0, 3);
}
function qzpHits(e, np) { // 這個詳解的所有「可挖空」候選：[{ sent, zh, from, to, ans, src }]
  const out = [], seen = new Set(), text = String(e.text || '').trim(), toks = text.split(/\s+/);
  const add = (sent, zh, from, to, src) => {
    const ans = sent.slice(from, to), k = sent + '|' + from; if (seen.has(k)) return;
    if (ans.toLowerCase() === 'to' && !qzpToOk(sent, to)) return;
    seen.add(k); out.push({ sent, zh: zh || '', from, to, ans: ans.toLowerCase(), src });
  };
  const sents = [].concat(qzArr(e.examples), qzArr(e.forms).map(f => f && f.example), qzArr(e.collocations).map(c => c && c.example)).filter(s => s && s.en);
  // ① 單字：grammar_note 的 pos 介係詞，接在字後面 0–2 個字內
  if (toks.length === 1 && /^[A-Za-z'-]+$/.test(text) && np.pos.size) {
    const b = text.toLowerCase(), stem = qzRx(b.length > 4 ? b.slice(0, b.length - 2) : b);
    const rx = new RegExp('\\b' + stem + "[A-Za-z]*\\s+(?:[A-Za-z'’-]+\\s+){0,2}?(" + QZP_ALT + ')\\b', 'i');
    sents.forEach(s => { const m = rx.exec(s.en); if (!m) return; const p = m[1].toLowerCase(); if (!np.pos.has(p)) return; const to = m.index + m[0].length, from = to - m[1].length; add(s.en, s.zh, from, to, 'note'); });
  }
  // ② 片語／搭配：phrase 裡的介係詞（不在第一個字、取最後一個），在例句裡找「前一個字＋介係詞」
  const phrase = (ph, list) => {
    const t = String(ph || '').trim().split(/\s+/); if (t.length < 2 || t.length > 6 || t.some(w => /^(someone|something|sth|sb|one's|someone's|\.\.\.|…)$/i.test(w) || /[\/()]/.test(w))) return;
    let pi = -1; t.forEach((w, i) => { if (i > 0 && QZP_SET.has(w.toLowerCase())) pi = i; }); if (pi < 1) return;
    const ans = t[pi].toLowerCase(), prev = t[pi - 1].replace(/[^A-Za-z'-]/g, '').toLowerCase(); if (!prev || QZP_FUNC.has(prev)) return;
    if (ans === 'to' && pi === t.length - 1) return; // be able to / willing to：多半是不定詞
    const stem = qzRx(prev.length > 4 ? prev.slice(0, prev.length - 2) : prev), rx = new RegExp('\\b' + stem + "[A-Za-z]*\\s+(" + qzRx(ans) + ')\\b', 'i');
    list.forEach(s => { const m = rx.exec(s.en); if (!m) return; const to = m.index + m[0].length, from = to - m[1].length; add(s.en, s.zh, from, to, 'phr'); });
  };
  if (toks.length > 1) phrase(text, sents);
  qzArr(e.collocations).forEach(c => { if (c && c.phrase && c.example && c.example.en) phrase(c.phrase, [c.example]); });
  return out.sort((a, b) => (a.src === 'note' ? 0 : 1) - (b.src === 'note' ? 0 : 1));
}
function qzPrep(x) {
  const Q = [];
  qzExtras(x).forEach(e => {
    if (!e || !e.text || e.type === 'sentence') return;
    const np = qzpNote(e.grammar_note), wk = qzKey(e.lemma || e.text);
    qzpHits(e, np).slice(0, 3).forEach(h => {
      const ds = qzpDs(h.ans, np); if (ds.length < 3) return;
      const q = qzMake({ key: `${wk}|prep|${qzH(h.sent + '|' + h.from)}`, sec: 'vocab', kind: '介係詞', w: wk, sentAu: { kind: 'tts', text: h.sent },
        stem: qzStemCloze(qzBlankAt(h.sent, h.from, h.to), h.zh ? esc(h.zh) : ''), ans: h.ans, ds,
        why: `<p><span class="text-slate-500">${esc(h.sent.slice(0, h.from))}</span><b>${esc(h.sent.slice(h.from, h.to))}</b><span class="text-slate-500">${esc(h.sent.slice(h.to))}</span></p>${h.zh ? `<p class="text-xs text-slate-400">${esc(h.zh)}</p>` : ''}<div class="mt-2">${qzWhyWord(e)}</div>` });
      if (q) Q.push(q);
    });
  });
  return Q;
}

/* ===== 🔤 單字 ===== */
const QZ_POS = { 'n.': '名詞 n.', 'v.': '動詞 v.', 'adj.': '形容詞 adj.', 'adv.': '副詞 adv.' }; // 字族分類（fc）的詞性選項
function qzVocab(x) {
  const Q = [], add = q => { if (q) { q.sec = 'vocab'; Q.push(qzMake(q)); } };
  const A = qzArtWords(x);
  const extras = qzExtras(x), has = new Set(extras.map(e => qzKey(e.lemma || e.text)).concat(extras.map(e => qzKey(e.text))));
  const SW = o => qzArr(o).map(v => v && (v.word || v.phrase || v.w)).filter(Boolean);
  const PREPS = ['by', 'to', 'for', 'of', 'on', 'in', 'at', 'with', 'from', 'about', 'into', 'as', 'over', 'under', 'through', 'after', 'before', 'within'];
  const STOP = new Set(['a', 'an', 'the', 'your', 'our', 'my', 'his', 'her', 'their', 'its', 'some', 'any', 'this', 'that', 'one', "someone's", 'someone', 'something', 'sth', 'sb']);
  const formSurf = (e, sent) => { // 這句裡出現的是原形還是某個屈折形／衍生字
    const base = qzFind(sent, e.text); if (base) return { kind: 'base', m: base };
    for (const f of qzArr(e.forms)) { const m = f && f.w && qzFind(sent, f.w); if (m) return { kind: 'form', m, f }; }
    return null;
  };
  extras.forEach(e => {
    if (!e || !e.text) return;
    const aid = idOf(x), wk = qzKey(e.lemma || e.text), id = (suf) => `${wk}|${suf}`, T = e.text, ph = e.type === 'phrase', pos = e.pos || '';
    const why0 = qzWhyWord(e), a = A.get(qzKey(T)); // a 有值＝這個字出現在原文 → 定義題算「文章內」，選項只用原文的字
    if (e.type === 'sentence') { // 句子：同義改寫
      const pp = qzArr(e.paraphrase)[0]; if (!pp || !pp.en) return;
      const others = extras.filter(o => o !== e && o.type === 'sentence').flatMap(o => [qzArr(o.paraphrase)[0] && qzArr(o.paraphrase)[0].en, o.text]).filter(Boolean);
      add({ key: `${qzH(e.text)}|pp`, w: 's' + qzH(e.text), cap: 1, kind: '同義改寫', stem: `<p class="text-xs text-slate-500 mb-1">哪一句和下面這句意思最接近？</p><p class="text-lg leading-relaxed">${esc(e.text)}</p>`, stemAu: { kind: 'tts', text: e.text }, ans: pp.en, ds: others.filter(s => s !== pp.en), why: `<p>${esc(pp.en)}</p><p class="text-slate-500">${esc(pp.zh || '')}</p><p class="text-slate-500 mt-1">原句：${esc(e.zh || '')}</p>` });
      return;
    }
    const conf = SW(e.confusable), sim = SW(e.similar), fam = SW(e.family);
    const sameTy = a => a.filter(s => /\s/.test(s) === ph);
    /* 英文解釋選單字（可播解釋、可播每個候選字） */
    if (e.en) add({ key: id('en'), w: wk, kind: '英文解釋 → 單字', stem: `<p class="text-xs text-slate-500 mb-1">哪一個字／片語的意思是：</p><p class="text-lg leading-relaxed">${esc(qzMask(e.en, T))}</p>`, stemAu: { kind: 'vplay', text: T, suf: '_en', fb: e.en }, ans: T, art: a, min: a ? 3 : 4, ds: a ? qzArtPick(A, a, 'w') : qzDistract(x, T, pos, e.type, 3, sameTy(conf), sim.concat(fam)), optAu: true, why: why0 }); // 近義字、相關字（family）放進英文解釋也說得通 → 當 ban，不當干擾選項（例：revision 的 en＝a change made to improve or correct something，change／correction 都符合）
    /* 中文選英文 */
    if (e.zh) add({ key: id('zh'), w: wk, kind: '中文 → 英文', stem: `<p class="text-xs text-slate-500 mb-1">哪一個字／片語的意思是：</p><p class="text-xl font-bold">${esc(e.zh)} <span class="text-sm font-normal text-slate-400">${esc(pos)}</span></p>`, ans: T, art: a, min: a ? 3 : 4, ds: a ? qzArtPick(A, a, 'w') : qzDistract(x, T, pos, e.type, 3, sameTy(conf), sim.concat(fam)), optAu: true, why: why0 });
    /* 例句：原形 → 克漏字；出現的是屈折形 → 詞形題 */
    qzArr(e.examples).slice(0, 8).forEach((ex, ei) => {
      if (!ex || !ex.en) return;
      const sa = { kind: 'vplay', text: T, suf: '_e' + (ei + 1), fb: ex.en }; // 詳解頁「例句」的整句 mp3（vocab/<字>_e<第幾句>.mp3），沒有檔案就機器發音
      const hit = formSurf(e, ex.en); if (!hit) return;
      if (hit.kind === 'base') {
        /* 克漏字的干擾字：只收「長得像／念起來像」(spell／sound) 的易混淆字；kind 是 meaning／antonym／沒寫 kind 的一律當成「放進句子也可能通順」→ 不當干擾。
           confusable 單筆加 cloze:false 可手動排除（例如 reviewed 這種 spell 但放進句子也通順的字） */
        const cfLook = o => o && o.cloze !== false && qzArr(o.kind).some(k => k === 'spell' || k === 'sound'), cfName = o => o.word || o.phrase || o.w;
        const cfOk = qzArr(e.confusable).filter(cfLook).map(cfName).filter(Boolean), cfNo = qzArr(e.confusable).filter(o => o && !cfLook(o)).map(cfName).filter(Boolean);
        const up = hit.m.from === 0, ds = qzDistract(x, hit.m.s, pos, e.type, 3, sameTy(cfOk), sim.concat(cfNo));
        add({ key: id('ex|' + qzH(ex.en)), base: 'sn|' + qzH(ex.en), w: wk, kind: '例句克漏字', sentAu: sa, stem: qzStemCloze(qzBlankAt(ex.en, hit.m.from, hit.m.to), ''), stemAu: null, ans: up ? qzCap(hit.m.s) : hit.m.s, ds: up ? ds.map(qzCap) : ds, optAu: true, why: `<p>${esc(ex.en)}</p><p class="text-slate-500">${esc(ex.zh || '')}</p>${why0}` });
      } else qzForm(add, e, wk, ex.en, ex.zh, hit.m, 'fx|' + qzH(ex.en), why0, x, null, sa);
    });
    if (!ph) {
      /* 詞形 */
      qzArr(e.forms).forEach((f, fi) => { if (!f || !f.w || !f.example || !f.example.en) return; const m = qzFind(f.example.en, f.w); if (m) qzForm(add, e, wk, f.example.en, f.example.zh, m, 'fm|' + qzKey(f.w) + qzH(f.label || ''), why0 + `<p class="text-xs text-slate-500">${esc(f.w)}：${esc(f.label || '')} ${esc(f.zh || '')}</p>`, x, f.w, { kind: 'vplay', text: T, suf: '_fx' + (fi + 1), fb: f.example.en }); });
      /* 搭配 */
      qzArr(e.collocations).forEach((c, ci) => {
        if (!c || !c.phrase) return;
        const toks = c.phrase.trim().split(/\s+/), lem = (e.lemma || e.text).toLowerCase(), pre = lem.slice(0, Math.max(3, lem.length - 2));
        const ki = toks.findIndex(t => t.toLowerCase().replace(/[^a-z]/g, '').startsWith(pre)); if (ki < 0) return;
        let bi = toks.findIndex((t, i) => i !== ki && PREPS.includes(t.toLowerCase())), prep = bi >= 0;
        if (bi < 0) { for (let i = toks.length - 1; i >= 0; i--) { const t = toks[i].toLowerCase().replace(/[^a-z']/g, ''); if (i !== ki && t.length >= 3 && !STOP.has(t)) { bi = i; break; } } }
        if (bi < 0) return;
        const ans = toks[bi].replace(/[.,;]/g, ''), blank = toks.map((t, i) => i === bi ? qzBlankStr : t).join(' ');
        const partners = extras.flatMap(o => qzArr(o.collocations)).flatMap(o => String(o && o.phrase || '').split(/\s+/)).map(t => t.replace(/[^A-Za-z]/g, '')).filter(t => t.length >= 3 && !STOP.has(t.toLowerCase()) && !PREPS.includes(t.toLowerCase()));
        const ds = prep ? qzShuf(PREPS.filter(p => p !== ans.toLowerCase())) : qzDistract(x, ans, '', 'word', 3, qzShuf(partners.filter(t => t.toLowerCase() !== ans.toLowerCase())));
        add({ key: id('col|' + qzH(c.phrase)), w: wk, kind: '搭配詞', ansAu: { kind: 'tts', text: c.phrase }, sentAu: c.example && c.example.en ? { kind: 'vplay', text: T, suf: '_c' + (ci + 1), fb: c.example.en } : null, stem: `<p class="text-xs text-slate-500 mb-1">填入空格，完成常用搭配${c.zh ? '（' + esc(c.zh) + '）' : ''}：</p><p class="text-xl font-bold">${esc(blank).replace(qzBlankStr, '<span class="inline-block min-w-[3rem] border-b-2 border-indigo-500 text-center text-indigo-500">？</span>')}</p>`, ans, ds, optAu: true, why: `<p class="font-semibold">${esc(c.phrase)} <span class="font-normal text-slate-500">${esc(c.zh || '')}</span></p>${c.example ? `<p>${esc(c.example.en)}</p><p class="text-slate-500">${esc(c.example.zh || '')}</p>` : ''}` });
      });
      /* 多義：這句的意思是？ */
      const sn = qzArr(e.senses).filter(s => s && s.zh && s.example && s.example.en);
      if (sn.length >= 2) sn.forEach(s => add({ key: id('sn|' + qzH(s.example.en)), w: wk, kind: '多義', sentAu: { kind: 'vplay', text: T, suf: '_s' + (qzArr(e.senses).indexOf(s) + 1), fb: s.example.en }, min: Math.min(4, sn.length), stem: `<p class="text-xs text-slate-500 mb-1">這個句子裡的 <b>${esc(T)}</b> 是什麼意思？</p><p class="text-lg leading-relaxed">${esc(s.example.en)}</p>`, stemAu: { kind: 'tts', text: s.example.en }, ans: s.zh, ds: sn.filter(o => o !== s).map(o => o.zh), why: `<p>${esc(s.example.zh || '')}</p>${s.distinguish ? `<p class="text-slate-500">${esc(s.distinguish)}</p>` : ''}${s.en ? `<p class="text-slate-500">${esc(s.en)}</p>` : ''}` }));
      /* 衍生字 */
      qzArr(e.derived).forEach((d, di) => { if (!d || !d.w || !d.zh) return; add({ key: id('dv|' + qzKey(d.w)), w: wk, kind: '衍生字', sentAu: d.example && d.example.en ? { kind: 'vplay', text: T, suf: '_dx' + (di + 1), fb: d.example.en } : null, stem: `<p class="text-xs text-slate-500 mb-1">和 <b>${esc(T)}</b> 同一個字族，意思是：</p><p class="text-xl font-bold">${esc(d.zh)} <span class="text-sm font-normal text-slate-400">${esc(d.pos || '')}</span></p>`, ans: d.w, ds: [T].concat(qzArr(e.forms).map(f => f && f.w), qzArr(e.derived).map(o => o && o.w), fam).filter(s => s && qzKey(s) !== qzKey(d.w)).concat(qzDistract(x, d.w, d.pos, 'word', 3)), optAu: true, why: `<p><b>${esc(d.w)}</b> ${esc(d.ipa || '')} ${esc(d.pos || '')} ${esc(d.zh)}</p>${d.link ? `<p class="text-slate-500">${esc(d.link)}</p>` : ''}${d.example && d.example.en ? `<p>${esc(d.example.en)}</p><p class="text-slate-500">${esc(d.example.zh || '')}</p>` : ''}` }); });
    }
    /* 近義 */
    qzArr(e.similar).forEach((s, si) => { const sp = s && (s.phrase || s.word); if (!sp) return; add({ key: id('sm|' + qzKey(sp)), w: wk, kind: '近義字', sentAu: s.example && s.example.en ? { kind: 'vplay', text: T, suf: '_sx' + (si + 1), fb: s.example.en } : null, stem: `<p class="text-xs text-slate-500 mb-1">哪一個和 <b>${esc(T)}</b> 意思最接近？</p>`, ans: sp, ds: qzDistract(x, sp, pos, /\s/.test(sp) ? 'phrase' : 'word', 3, []).filter(w => qzKey(w) !== qzKey(T)), optAu: true, why: `<p><b>${esc(T)}</b> ≈ <b>${esc(sp)}</b></p><p class="text-slate-500">${esc(s.diff || '')}</p>${s.example ? `<p>${esc(s.example.en)}</p><p class="text-slate-500">${esc(s.example.zh || '')}</p>` : ''}` }); });
    /* 易混淆：句子填空，選本字還是它 */
    qzArr(e.confusable).forEach((c, ci) => {
      const cw = c && (c.word || c.phrase), ce = c && c.example && c.example.en; if (!cw || !ce) return;
      const m = qzFind(ce, cw); if (!m) return; const up = m.from === 0;
      /* 義近（kind 含 meaning）的易混淆字：句子裡放本字也通順（例：corrected／revised、reward points／voucher），「選本字還是它」會有兩個答案 → 不出這種克漏字。
         例句裡本來就有本字的（如 review 的例句寫了 revise）不受影響；真的要出，在該筆易混淆加 "cloze": true。（詳解頁、其他題型照舊） */
      if (qzArr(c.kind).some(k => k === 'meaning' || k === 'related') && c.cloze !== true && !qzFind(ce, T)) return;
      const near = qzArr(e.confusable).filter(o => o && qzArr(o.kind).some(k => k === 'meaning' || k === 'related')).map(o => o.word || o.phrase).filter(Boolean); // kind＝meaning（義近，如 review／version）放進句子也通順 → 不當干擾選項
      const ds = [T].concat(conf.filter(o => o !== cw && !near.includes(o)), qzDistract(x, cw, pos, /\s/.test(cw) ? 'phrase' : 'word', 3, [], sim.concat(fam, near)));
      add({ key: id('cf|' + qzKey(cw)), w: wk, kind: '易混淆', sentAu: { kind: 'vplay', text: T, suf: '_cf' + (ci + 1), fb: ce }, stem: qzStemCloze(qzBlankAt(ce, m.from, m.to), ''), ans: up ? qzCap(m.s) : m.s, ds: up ? ds.map(qzCap) : ds, optAu: true, why: `<p>${esc(ce)}</p><p class="text-slate-500">${esc(c.example.zh || '')}</p><p class="mt-1"><b>${esc(cw)}</b> vs <b>${esc(T)}</b>：${esc(c.diff || '')}</p>${c.usage ? `<p class="text-slate-500">${esc(c.usage)}</p>` : ''}` });
    });
    /* 反義字：易混淆裡標 antonym 的字（意思相反，常成對出現） */
    qzArr(e.confusable).forEach((c, ci) => {
      const cw = c && (c.word || c.phrase); if (!cw || !qzArr(c.kind).includes('antonym')) return;
      const ban = [T].concat(qzArr(e.forms).map(f => f && f.w)), ce = c.example && c.example.en;
      add({ key: id('an|' + qzKey(cw)), w: wk, kind: '反義字', sentAu: ce ? { kind: 'vplay', text: T, suf: '_cf' + (ci + 1), fb: ce } : null, stem: `<p class="text-xs text-slate-500 mb-1">哪一個字／片語和 <b>${esc(T)}</b> 的意思相反？</p>`, ans: cw, ds: qzDistract(x, cw, pos, /\s/.test(cw) ? 'phrase' : 'word', 3, sameTy(conf.concat(sim, fam)).filter(z => qzKey(z) !== qzKey(cw)), ban), optAu: true, why: `<p><b>${esc(T)}</b> ↔ <b>${esc(cw)}</b></p><p class="text-slate-500">${esc(c.diff || '')}</p>${ce ? `<p>${esc(ce)}</p><p class="text-slate-500">${esc(c.example.zh || '')}</p>` : ''}` });
    });
    if (!ph) {
      /* 非直覺搭配：字面推不出來的意思（collocations.zh 標【非直覺】）→ 選真正的意思 */
      const cz = z => String(z || '').replace(/【[\s\S]*$/, '').trim();
      qzArr(e.collocations).forEach((c, ci) => {
        if (!c || !c.phrase || !/非直覺/.test(c.zh || '')) return; const ans = cz(c.zh); if (!ans) return;
        const others = extras.filter(o => o !== e && qzKey(o.lemma || o.text) !== wk), hard = others.flatMap(o => qzArr(o.collocations)).filter(o => o && /非直覺/.test(o.zh || '')).map(o => cz(o.zh)), more = others.flatMap(o => qzArr(o.collocations)).filter(o => o && o.zh).map(o => cz(o.zh)); // 不取同一個字的其他搭配：意思常相近，會變成兩個答案
        add({ key: id('ci|' + qzH(c.phrase)), w: wk, kind: '非直覺搭配', sentAu: c.example && c.example.en ? { kind: 'vplay', text: T, suf: '_c' + (ci + 1), fb: c.example.en } : null, stem: `<p class="text-xs text-slate-500 mb-1">這個搭配真正的意思是？（字面推不出來）</p><p class="text-xl font-bold">${esc(c.phrase)}</p>`, ans, ds: qzShuf([...new Set(hard)]).concat(qzShuf([...new Set(more)])).filter(z => z && z !== ans), why: `<p class="font-semibold">${esc(c.phrase)}</p><p>${esc(c.zh)}</p>${c.example && c.example.en ? `<p>${esc(c.example.en)}</p><p class="text-slate-500">${esc(c.example.zh || '')}</p>` : ''}` });
      });
    }
    /* 相關字（family）：句子填空 */
    qzArr(e.family).forEach((f, fi) => {
      if (!f || !f.w || !f.example || !f.example.en) return; const m = qzFind(f.example.en, f.w); if (!m) return;
      const up = m.from === 0, ds = qzDistract(x, f.w, f.pos, 'word', 3, [], [T].concat(qzArr(e.forms).map(o => o && o.w), sim, conf)); // 本字、本字的詞形、近義字、易混淆字都和相關字語意相近，放進句子可能也通順 → 一律不當干擾（以前是「優先」當干擾，造成兩個答案）
      add({ key: id('fa|' + qzKey(f.w)), w: wk, kind: '相關字', sentAu: { kind: 'vplay', text: T, suf: '_mx' + (fi + 1), fb: f.example.en }, stem: qzStemCloze(qzBlankAt(f.example.en, m.from, m.to), ''), ans: up ? qzCap(m.s) : m.s, ds: up ? ds.map(qzCap) : ds, optAu: true, why: `<p>${esc(f.example.en)}</p><p class="text-slate-500">${esc(f.example.zh || '')}</p><p><b>${esc(f.w)}</b> ${esc(f.pos || '')} ${esc(f.zh || '')}</p>` });
    });
  });
  /* 核心單字（vocab）：沒有詳解的才補 */
  (x.vocab || []).forEach(v => {
    if (!v || !v.word || has.has(qzKey(v.word))) return;
    const wk = qzKey(v.word), pos = v.pos || '', a = A.get(wk);
    if (v.zh) add({ key: `${wk}|zh`, w: wk, kind: '中文 → 英文', stem: `<p class="text-xs text-slate-500 mb-1">哪一個字的意思是：</p><p class="text-xl font-bold">${esc(v.zh)} <span class="text-sm font-normal text-slate-400">${esc(pos)}</span></p>`, ans: v.word, art: a, min: a ? 3 : 4, ds: a ? qzArtPick(A, a, 'w') : qzDistract(x, v.word, pos, 'word', 3), optAu: true, why: `<p><b>${esc(v.word)}</b> ${esc(v.ipa || '')} ${esc(pos)} — ${esc(v.zh || '')}</p>${v.col ? `<p class="text-slate-500">${esc(v.col)}</p>` : ''}` });
    const seg = String(v.col || '').split('/')[0].trim(), m = seg && qzFind(seg, v.word);
    if (m) { const up = m.from === 0, ds = qzDistract(x, m.s, pos, 'word', 3); add({ key: `${wk}|vc`, w: wk, kind: '搭配詞', sentAu: { kind: 'tts', text: seg }, stem: qzStemCloze(qzBlankAt(seg, m.from, m.to), (v.zh ? esc(v.zh) : '')), ans: up ? qzCap(m.s) : m.s, ds: up ? ds.map(qzCap) : ds, optAu: true, why: `<p>${esc(v.col)}</p><p class="text-slate-500">${esc(v.word)} ${esc(pos)} ${esc(v.zh || '')}</p>` }); }
  });
  return Q.filter(Boolean);
}
function qzForm(add, e, wk, sent, zh, m, suf, why, x, ans0, au) { // 詞形：句子裡的字換成空格，選正確的形態
  const T = e.text, ansS = m.s, up = m.from === 0;
  const pool = [T].concat(qzArr(e.forms).map(f => f && f.w), qzArr(e.derived).map(d => d && d.w), qzArr(e.family).filter(f => f && /^n\.|^v\.|^adj\.|^adv\./.test(f.pos || '') && qzKey(f.w) !== qzKey(T)).map(f => f.w)).filter(s => s && !/\s/.test(s) && s.toLowerCase() !== ansS.toLowerCase());
  if (new Set(pool.map(s => s.toLowerCase())).size < 2) return;
  const ds = qzShuf([...new Set(pool)]).concat(qzDistract(x, ansS, e.pos, 'word', 3));
  add({ key: `${wk}|${suf}`, w: wk, kind: '詞形', sentAu: au || null, stem: qzStemCloze(qzBlankAt(sent, m.from, m.to), ''), ans: ansS, ds: up ? ds.map(qzCap) : ds, optAu: true, why: `<p>${esc(sent)}</p><p class="text-slate-500">${esc(zh || '')}</p>${why}` });
}

/* ===== 🎧 聽力（用詳解的內容；題幹只能聽、不顯示文字，答完才顯示）===== */
const qzFormSurf = (e, sent) => { // 這句裡出現的是原形還是屈折形 → { m: 比對結果 }
  const base = qzFind(sent, e.text); if (base) return { m: base };
  for (const f of qzArr(e.forms)) { const m = f && f.w && qzFind(sent, f.w); if (m) return { m }; }
  return null;
};
function qzListen(x) {
  const Q = [], add = q => { if (q) { q.sec = q.sec || 'listen'; Q.push(qzMake(q)); } };
  const extras = qzExtras(x).filter(e => e && e.text && e.type !== 'sentence');
  const vp = (T, suf, fb) => ({ kind: 'vplay', text: T, suf, fb }); // 詳解頁同一套檔名：vocab/<字><後綴>.mp3，沒有檔案就機器發音
  const stemOf = t => `<p class="text-lg leading-relaxed">🎧 ${t}</p>`;
  const A = qzArtWords(x);
  const allZh = extras.flatMap(o => qzArr(o.examples).map(z => z && z.zh)).filter(Boolean);
  const allCol = extras.flatMap(o => qzArr(o.collocations).map(c => c && c.phrase)).filter(Boolean);
  const SB = ['sound', 'spell'];
  extras.forEach(e => {
    const T = e.text, wk = qzKey(e.lemma || e.text), id = suf => `${wk}|${suf}`, ph = e.type === 'phrase', pos = e.pos || '';
    const exs = qzArr(e.examples).slice(0, 8);
    /* ① 聽例句選中文：播詳解的例句，選正確的中文翻譯 */
    exs.forEach((ex, ei) => {
      if (!ex || !ex.en || !ex.zh) return;
      const own = exs.map(o => o && o.zh).filter(z => z && z !== ex.zh);
      add({ key: id('lz|' + qzH(ex.en)), sec: 'sent', lis: 1, base: 'sn|' + qzH(ex.en), w: wk, kind: '聽例句選中文', au: vp(T, '_e' + (ei + 1), ex.en), stem: stemOf('聽句子，選出正確的中文意思。'),
        ans: ex.zh, ds: qzShuf(own).concat(qzShuf(allZh.filter(z => z !== ex.zh && !own.includes(z)))), why: `<p>${esc(ex.en)}</p><p class="text-slate-500">${esc(ex.zh)}</p><p class="text-xs text-slate-400 mt-1">${esc(T)} ${esc(e.zh || '')}</p>` });
    });
    /* ② 聽詞形：播一句，句子裡這個字是哪一種形態（-s、-ed、-ing、名詞…）*/
    if (!ph) {
      const forms = qzArr(e.forms).filter(f => f && f.w && !/\s/.test(f.w)), srcs = exs.map((ex, ei) => ex && ex.en && { en: ex.en, zh: ex.zh, au: vp(T, '_e' + (ei + 1), ex.en) }).concat(forms.map((f, fi) => f.example && f.example.en ? { en: f.example.en, zh: f.example.zh, au: vp(T, '_fx' + (fi + 1), f.example.en) } : null)).filter(Boolean);
      const pool = [T].concat(forms.map(f => f.w), qzArr(e.derived).map(d => d && d.w)).filter(w => w && !/\s/.test(w));
      srcs.forEach(sr => {
        const hit = qzFormSurf(e, sr.en); if (!hit) return;
        const ans = hit.m.s.toLowerCase(), ds = [...new Set(pool.map(w => w.toLowerCase()))].filter(w => w !== ans);
        const lab = qzArr(e.forms).find(f => f && f.w && f.w.toLowerCase() === ans);
        add({ key: id('lf|' + qzH(sr.en)), base: 'sn|' + qzH(sr.en), w: wk, kind: '聽詞形', min: 3, au: sr.au, stem: stemOf(`聽句子，句子裡的 <b>${esc(e.lemma || T)}</b> 是哪一個詞形？`),
          ans, ds, why: `<p>${esc(sr.en)}</p><p class="text-slate-500">${esc(sr.zh || '')}</p><p class="text-xs text-slate-500 mt-1"><b>${esc(ans)}</b>${lab ? '：' + esc(lab.label || '') + ' ' + esc(lab.zh || '') : (ans === T.toLowerCase() ? '：原形' : '')}</p>` });
      });
    }
    /* ③ 聽音辨字：播一個單字，選拼法。干擾項是易混淆裡標「音似／形似」的字 */
    if (!ph) qzArr(e.confusable).forEach(c => {
      const cw = c && c.word; if (!cw || /\s/.test(cw) || !qzArr(c.kind).some(k => SB.includes(k))) return;
      const played = Math.random() < 0.5 ? T : cw, other = played === T ? cw : T;
      const more = extras.flatMap(o => qzArr(o.confusable).filter(z => z && z.word && !/\s/.test(z.word) && qzArr(z.kind).some(k => SB.includes(k))).map(z => z.word)).filter(w => w !== played && w !== other);
      add({ key: id('ld|' + qzKey(cw)), w: wk, kind: '聽音辨字', au: vp(played, '', played), stem: stemOf('聽單字，選出你聽到的拼法。'),
        ans: played, ds: [other].concat(qzShuf(more), qzDistract(x, played, pos, 'word', 3, [])), optAu: true, why: `<p><b>${esc(T)}</b> ${esc(e.ipa || '')} ${esc(e.zh || '')}</p><p><b>${esc(cw)}</b> ${esc(c.ipa || '')}</p><p class="text-slate-500 mt-1">${esc(c.diff || '')}</p>` });
    });
    /* ④ 聽英文解釋選字：播 _en 解釋（不顯示文字）*/
    if (e.en) {
      const conf = qzArr(e.confusable).map(c => c && (c.word || c.phrase)), sim = qzArr(e.similar).map(c => c && (c.phrase || c.word)), fam = qzArr(e.family).map(c => c && c.w), tyOk = a => a.filter(s => s && /\s/.test(s) === ph);
      add({ key: id('le'), w: wk, kind: '聽解釋選字', au: vp(T, '_en', e.en), stem: stemOf('聽英文解釋，選出它說的單字／片語。'),
        ans: T, art: A.get(qzKey(T)), min: A.has(qzKey(T)) ? 3 : 4, ds: A.has(qzKey(T)) ? qzArtPick(A, A.get(qzKey(T)), 'w') : qzDistract(x, T, pos, e.type, 3, tyOk(conf.concat(sim, fam))), optAu: true, why: qzWhyWord(e) });
    }
    /* ⑤ 聽搭配：播搭配例句，選句子裡用到的搭配 */
    qzArr(e.collocations).forEach((c, ci) => {
      if (!c || !c.phrase || !c.example || !c.example.en) return;
      const own = qzArr(e.collocations).map(o => o && o.phrase).filter(p => p && p !== c.phrase);
      add({ key: id('lc|' + qzH(c.phrase)), w: wk, kind: '聽搭配', au: vp(T, '_c' + (ci + 1), c.example.en), stem: stemOf('聽句子，選出句子裡用到的搭配。'),
        ans: c.phrase, ds: qzShuf(own).concat(qzShuf(allCol.filter(p => p !== c.phrase && !own.includes(p)))), why: `<p>${esc(c.example.en)}</p><p class="text-slate-500">${esc(c.example.zh || '')}</p><p class="mt-1"><b>${esc(c.phrase)}</b> ${esc(c.zh || '')}</p>` });
    });
  });
  return Q.filter(Boolean);
}
/* ===== 🗣️ 句子與搭配、字族分類：不是選擇題的題型 =====
   q.mode：sv＝看中文說英文（口說）、rp＝你說我念（口說）、sp＝單字拼音（打字）、mm＝多義配對、sw＝中文排列句子、cm＝搭配詞配對、fc＝字族分類；選擇題 mode＝mc（lz 聽例句選中文也是選擇題，只是歸在 🗣️ 句子與搭配）。
   這幾種題沒有選項（opts＝[]、ans＝-1），正解文字放 q.ansT；作答中的狀態放 QZ.X；做完用 qzXFinish 記錄（口說題按「下一題」才記錄）。 */
const QZ_STOP = new Set(['the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'will', 'your', 'their', 'there', 'which', 'would', 'could', 'should', 'about', 'been', 'were', 'when', 'what', 'also', 'into', 'than', 'then', 'them', 'they', 'these', 'those', 'before', 'after', 'please', 'every', 'other', 'some', 'more', 'must', 'shall', 'because', 'while', 'where']);
const qzMk = o => Object.assign({ art: 0, cap: QZ_WORD_CAP, w: '', base: '', stemAu: null, au: null, opts: [], ans: -1, why: '', sentAu: null, lis: 0, ansT: '', mode: 'mc' }, o);
const QZ_PAL = ['bg-indigo-100 border-indigo-500 dark:bg-indigo-950/60', 'bg-amber-100 border-amber-500 dark:bg-amber-950/60', 'bg-emerald-100 border-emerald-500 dark:bg-emerald-950/60', 'bg-rose-100 border-rose-500 dark:bg-rose-950/60', 'bg-sky-100 border-sky-500 dark:bg-sky-950/60'];
const QZ_OKC = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200', QZ_NGC = 'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200', QZ_CHIP = 'rounded-lg border px-3 py-2 text-base';
const qzIsX = q => !!(q && q.mode && q.mode !== 'mc');
const qzSrcChip = q => (q && qzOrgOf(q) === 'ai' ? `<span class="${dnChip}">🤖 AI 題</span>` : '')
  + (q && q.srcA ? `<span class="${dnChip}">來自 ${esc(q.srcA)}</span>` : ''); // AI 補寫題標籤；srcA＝題型總覽：這篇題目不夠、從別篇補的題
const qzNeedMic = () => typeof cur !== 'undefined' && cur.view === 'quiz' && QZ.part === 'word' && QZ.st === 'run' && !!QZ.qs[QZ.i] && ['sv', 'rp'].includes(QZ.qs[QZ.i].mode); // quizart.js 的 qaNeedMic 會問這個：口說題進行中，speak.js 不要把常駐麥克風放掉

function qzSentSrc(e) { // 這筆詳解的所有例句 → [{ en, zh, suf, tg }]；suf＝詳解頁同一套 mp3 後綴，tg＝這句要練的字／片語（提示字用）
  const T = e.text, out = [], seen = new Set();
  const add = (ex, suf, tg) => { if (!ex || !ex.en || !ex.zh) return; const k = String(ex.en).trim(); if (!k || seen.has(k)) return; seen.add(k); out.push({ en: k, zh: String(ex.zh), suf, tg: tg || T }); };
  qzArr(e.examples).slice(0, 8).forEach((x, i) => add(x, '_e' + (i + 1), T));
  qzArr(e.collocations).forEach((c, i) => c && add(c.example, '_c' + (i + 1), c.phrase));
  qzArr(e.forms).forEach((f, i) => f && add(f.example, '_fx' + (i + 1), f.w));
  qzArr(e.senses).forEach((s, i) => s && add(s.example, '_s' + (i + 1), T));
  qzArr(e.confusable).forEach((c, i) => c && add(c.example, '_cf' + (i + 1), c.word || c.phrase));
  qzArr(e.similar).forEach((s, i) => s && add(s.example, '_sx' + (i + 1), s.phrase || s.word));
  qzArr(e.family).forEach((f, i) => f && add(f.example, '_mx' + (i + 1), f.w));
  qzArr(e.derived).forEach((d, i) => d && add(d.example, '_dx' + (i + 1), d.w));
  return out;
}
function qzHints(sent, m) { // 口說題的提示字：目標詞（或片語）＋1–2 個內容字，依句中順序；共 2–3 個
  const words = [], re = /[A-Za-z][A-Za-z'’-]*/g; let w;
  while ((w = re.exec(sent))) words.push({ s: w[0], from: w.index, to: w.index + w[0].length });
  const inT = o => m && o.from < m.to && o.to > m.from, free = words.filter(o => !inT(o) && !QZ_STOP.has(o.s.toLowerCase())).sort((a, b) => b.s.length - a.s.length);
  let pick = free.filter(o => o.s.length >= 5).slice(0, m ? 2 : 3);
  if (pick.length + (m ? 1 : 0) < 2) pick = free.filter(o => o.s.length >= 3).slice(0, m ? 1 : 2);
  return (m ? [{ s: m.s, from: m.from, t: 1 }] : []).concat(pick.map(o => ({ s: o.s, from: o.from }))).sort((a, b) => a.from - b.from);
}
function qzCmGroups(e) { // 搭配詞配對：一個字的 collocations 依序切成每組 3–5 個（少於 3 個不出）；中文取 zh 去掉【非直覺】後面的註記，重複的中文不出
  const cz = z => String(z || '').replace(/【[\s\S]*$/, '').trim(), seenP = new Set(), seenZ = new Set(), L = [];
  qzArr(e.collocations).forEach(c => { if (!c || !c.phrase) return; const zh = cz(c.zh), pk = String(c.phrase).trim().toLowerCase(); if (!zh || seenP.has(pk) || seenZ.has(zh)) return; seenP.add(pk); seenZ.add(zh); L.push({ p: String(c.phrase).trim(), zh }); });
  if (L.length < 3) return [];
  const g = Math.ceil(L.length / 5), base = Math.floor(L.length / g), extra = L.length % g, out = []; let k = 0;
  for (let i = 0; i < g; i++) { const sz = base + (i < extra ? 1 : 0); out.push(L.slice(k, k + sz)); k += sz; }
  return out;
}
const qzPosKeys = pos => String(pos || '').split(/[\/,、;；&]|\s+/).map(s => s.trim().toLowerCase()).filter(p => QZ_POS[p]); // "n./v." → ['n.', 'v.']
function qzFcWords(e) { // 字族分類：詞本身＋derived＋forms，每個字的詞性（同拼法多個詞性合併；主字另外併入 pos_uses 的詞性）；取 3–6 個字、至少 2 種詞性，沒有就回 null
  const m = new Map(), add = (w, pos, zh) => { w = String(w || '').trim(); const ps = qzPosKeys(pos); if (!w || /\s/.test(w) || !ps.length) return; const k = w.toLowerCase(); let o = m.get(k); if (!o) { o = { w, set: [], zh: zh || '' }; m.set(k, o); } ps.forEach(p => { if (!o.set.includes(p)) o.set.push(p); }); };
  add(e.text, e.pos, e.zh); qzArr(e.derived).forEach(d => d && add(d.w, d.pos, d.zh)); qzArr(e.forms).forEach(f => f && add(f.w, f.pos, f.zh));
  qzArr(e.pos_uses).forEach(p => { if (!p) return; const o = m.get(String(p.w || e.lemma || e.text || '').trim().toLowerCase()); if (o) qzPosKeys(p.pos).forEach(k => { if (!o.set.includes(k)) o.set.push(k); }); }); // 只補「已經在名單裡的字」的詞性，不新增字（題目鍵不變）
  /* 同一字族裡有動詞時，它的 -s／-ed／-ing 變化形本身也是動詞（reserved 是 reserve 的過去式／過去分詞）：資料只寫 adj. 的也要補上 v.，才和題目提示「變化形本身還是 v.」一致 */
  const vInfl = v => { const s = v.toLowerCase(), r = new Set([s, s + 's', s + 'es', s + 'ed', s + 'd', s + 'ing']); if (/e$/.test(s)) r.add(s.slice(0, -1) + 'ing'); if (/[^aeiou]y$/.test(s)) { r.add(s.slice(0, -1) + 'ies'); r.add(s.slice(0, -1) + 'ied'); } if (/[^aeiou][aeiou][^aeiouwxy]$/.test(s)) { r.add(s + s.slice(-1) + 'ed'); r.add(s + s.slice(-1) + 'ing'); } return r; };
  const vs = [...m.values()].filter(o => o.set.includes('v.')).map(o => vInfl(o.w));
  m.forEach((o, k) => { if (!o.set.includes('v.') && vs.some(r => r.has(k))) o.set.push('v.'); });
  const all = [...m.values()], has = () => new Set(pick.flatMap(o => o.set)), pick = all.length ? [all[0]] : [];
  if (all.length < 3 || new Set(all.flatMap(o => o.set)).size < 2) return null;
  all.slice(1).forEach(o => { if (pick.length < 6 && o.set.some(p => !has().has(p))) pick.push(o); }); // 先讓每一種詞性都有代表
  all.forEach(o => { if (pick.length < 6 && !pick.includes(o)) pick.push(o); });
  return pick.length >= 3 && has().size >= 2 ? pick : null;
}
function qzMmQ(x, e) {
  const T = e.text, wk = qzKey(e.lemma || e.text), seen = new Set(), items = [];
  qzArr(e.senses).forEach(s => {
    const en = s && s.example && String(s.example.en || '').trim(); if (!en || !s.zh || seen.has(en) || seen.has(s.zh) || items.length >= 5) return;
    seen.add(en); seen.add(s.zh);
    const m = qzFind(en, T) || (qzFormSurf(e, en) || {}).m || null;
    items.push({ p: en, m: m ? [m.from, m.to] : null, pzh: s.example.zh || '', en: s.en || '', zh: s.zh, pos: s.pos || e.pos || '' });
  });
  if (items.length < 2) return [];
  const parts = z => String(z).replace(/（[^）]*）/g, '').split(/[、，；,;／/]/).map(v => v.trim()).filter(Boolean), own = new Set(items.flatMap(o => parts(o.zh)));
  const others = qzExtras(x).filter(o => o && o.type !== 'sentence' && o.en && o.zh && qzKey(o.lemma || o.text) !== wk && !parts(o.zh).some(v => own.has(v)));
  const same = others.filter(o => o.pos === items[0].pos), d = qzShuf(same.length ? same : others)[0];
  const right = items.map(o => ({ en: o.en, zh: o.zh })).concat(d ? [{ en: qzMask(d.en, d.text), zh: d.zh }] : []);
  return [qzMk({ key: `${wk}|mm|${qzH(items.map(o => o.p).sort().join('|'))}`, sec: 'vocab', mode: 'mm', kind: '多義配對', w: wk, cap: 1, stem: `<p class="text-xs text-slate-500 mb-1">多義配對：<b>${esc(T)}</b></p><p class="text-sm">每一句裡的 <b>${esc(T)}</b> 是哪個意思？先點左邊的句子，再點右邊的意思；點已配好的可以取消。${d ? '右邊有一個用不到。' : ''}</p>`, items, right, ansT: items.map(o => `${o.p} ＝ ${o.zh}`).join('；'), why: items.map(o => `<p><b>${esc(o.zh)}</b>${o.en ? ` <span class="text-slate-500">${esc(o.en)}</span>` : ''}</p><p class="mb-2">${esc(o.p)}<span class="block text-slate-500">${esc(o.pzh)}</span></p>`).join('') })];
}
const qzMmSent = it => it.m ? `${esc(it.p.slice(0, it.m[0]))}<b class="text-indigo-600 dark:text-indigo-400">${esc(it.p.slice(it.m[0], it.m[1]))}</b>${esc(it.p.slice(it.m[1]))}` : esc(it.p);
const qzMmMean = o => `${o.en ? `<span class="block">${esc(o.en)}</span>` : ''}<span class="block ${o.en ? 'text-xs opacity-80' : ''}">${esc(o.zh)}</span>`;
function qzDrill(x) {
  const Q = [], wc = s => (String(s).match(/\S+/g) || []).length;
  qzExtras(x).filter(e => e && e.text && e.type !== 'sentence').forEach(e => {
    const T = e.text, wk = qzKey(e.lemma || e.text), id = suf => `${wk}|${suf}`, ph = e.type === 'phrase', why0 = qzWhyWord(e);
    /* ① 例句：看中文說英文（sv）、中文排列句子（sw） */
    qzSentSrc(e).forEach(sr => {
      const n = wc(sr.en); if (n < 4) return;
      if (n <= 14) { // 你說我念：只聽一次、不給文字，太長的句子記不住 → 不出
        const m = qzFind(sr.en, sr.tg) || (qzFormSurf(e, sr.en) || {}).m || null;
        Q.push(qzMk({ key: id('rp|' + qzH(sr.en)), sec: 'sent', mode: 'rp', lis: 1, kind: '你說我念', w: wk, base: 'sn|' + qzH(sr.en), stem: '<p class="text-base font-bold">聽一次，然後跟著念出來。</p>', en: sr.en, zh: sr.zh, tr: m ? [m.from, m.to] : null, tgS: m ? m.s : '', sentAu: { kind: 'vplay', text: T, suf: sr.suf, fb: sr.en }, ansT: sr.en, why: `<p>${esc(sr.en)}</p><p class="text-slate-500">${esc(sr.zh)}</p><p class="text-xs text-slate-400 mt-1">${esc(T)} ${esc(e.zh || '')}</p>` }));
      }
      const h = qzH(sr.en), m = qzFind(sr.en, sr.tg) || (qzFormSurf(e, sr.en) || {}).m || null, base = 'sn|' + h, au = { kind: 'vplay', text: T, suf: sr.suf, fb: sr.en };
      const why = `<p>${esc(sr.en)}</p><p class="text-slate-500">${esc(sr.zh)}</p><p class="text-xs text-slate-400 mt-1">${esc(T)} ${esc(e.zh || '')}</p>`;
      Q.push(qzMk({ key: id('sv|' + h), sec: 'sent', mode: 'sv', kind: '看中文說英文', w: wk, base, stem: `<p class="text-xs text-slate-500 mb-1">看中文，用英文把這句話說出來：</p><p class="text-xl font-bold leading-relaxed">${esc(sr.zh)}</p>`, en: sr.en, zh: sr.zh, hints: qzHints(sr.en, m), tr: m ? [m.from, m.to] : null, tgS: m ? m.s : '', sentAu: au, ansT: sr.en, why }));
      if (n <= 16) { // 句子太長就不出排列題（點太多球標很累）
        const mm = /^([\s\S]*?)([.!?]+)$/.exec(sr.en), body = mm ? mm[1] : sr.en, end = mm ? mm[2] : '';
        Q.push(qzMk({ key: id('sw|' + h), sec: 'sent', mode: 'sw', kind: '排列句子', w: wk, base, stem: `<p class="text-xs text-slate-500 mb-1">把單字排成正確的句子：</p><p class="text-xl font-bold leading-relaxed">${esc(sr.zh)}</p>`, tok: body.trim().split(/\s+/), end, sentAu: au, ansT: sr.en, why }));
      }
    });
    /* 單字拼音：聽發音＋看詞性與中文，打出拼法（只出單一個字，片語不出）*/
    if (!ph && e.zh && /^[A-Za-z][A-Za-z'’-]*$/.test(T)) {
      Q.push(qzMk({ key: id('sp|' + qzH(T.toLowerCase())), sec: 'vocab', mode: 'sp', lis: 1, kind: '單字拼音', w: wk, au: { kind: 'vplay', text: T, suf: '', fb: T }, stem: `<p class="text-xs text-slate-500 mb-1">聽發音，把這個單字拼出來：</p><p class="text-xl font-bold leading-relaxed">${e.pos ? `<span class="text-base font-normal text-slate-400 mr-2">${esc(e.pos)}</span>` : ''}${esc(qzMask(e.zh, T))}</p>`, ansT: T, why: why0 }));
    }
    /* 多義配對：這個字的每個字義各一句例句，一次配完；右邊多放一個別的字的意思當干擾，最後一組不能靠刪去法 */
    qzMmQ(x, e).forEach(q => Q.push(q));
    /* ② 搭配詞配對 */
    qzCmGroups(e).forEach(g => {
      const key = id('cm|' + qzH(g.map(o => o.p).join('|')));
      Q.push(qzMk({ key, sec: 'sent', mode: 'cm', kind: '搭配詞配對', w: wk, cap: 1, stem: `<p class="text-xs text-slate-500 mb-1">搭配詞配對：<b>${esc(T)}</b></p><p class="text-sm">把左邊的英文搭配，和右邊的中文意思配成對。先點左邊，再點右邊；點已配好的可以取消。</p>`, items: g, ansT: g.map(o => `${o.p} ＝ ${o.zh}`).join('；'), why: g.map(o => `<p><b>${esc(o.p)}</b> ＝ ${esc(o.zh)}</p>`).join('') + why0 }));
    });
    /* ③ 字族分類（歸 🔤 單字） */
    if (!ph) {
      const fw = qzFcWords(e);
      if (fw) Q.push(qzMk({ key: id('fc|' + qzH(fw.map(o => o.w.toLowerCase()).sort().join('|'))), sec: 'vocab', mode: 'fc', kind: '字族分類', w: wk, cap: 1, stem: `<p class="text-xs text-slate-500 mb-1">字族分類：下面這些字和 <b>${esc(T)}</b> 同一個字族，各是什麼詞性？</p><p class="text-xs text-slate-400">可以複選：同一個拼法有好幾種詞性（例如 update 是 n. 也是 v.），要全部選出來才算對。動詞的 -ed／-ing 變化形本身還是 v.；它也能當形容詞用時（詳解有列 adj.），才要多選 adj.。</p>`, fw, ansT: fw.map(o => `${o.w} ${o.set.join('/')}`).join('；'), why: fw.map(o => `<p><b>${esc(o.w)}</b> ${esc(o.set.join(' / '))} ${esc(o.zh)}</p>`).join('') + why0 }));
    }
  });
  return Q;
}

/* ----- 非選擇題的作答畫面 ----- */
function qzXInit(q) {
  if (QZ.X && QZ.X.q === q) return QZ.X;
  const X = { q, msg: '', res: null, done: false };
  if (q.mode === 'sw') { X.ord = qzShuf(q.tok.map((_, i) => i)); if (X.ord.length > 1 && X.ord.every((v, i) => v === i)) X.ord = X.ord.slice(1).concat(X.ord[0]); X.ans = []; }
  if (q.mode === 'cm' || q.mode === 'mm') { X.ord = qzShuf((q.right || q.items).map((_, i) => i)); if (X.ord.every((v, i) => v === i)) X.ord = X.ord.slice(1).concat(X.ord[0]); X.pair = q.items.map(() => -1); X.sel = -1; } // ord[j]＝右邊第 j 格放的是第幾個搭配的中文；pair[i]＝左邊第 i 個配到右邊第幾格
  if (q.mode === 'fc') { X.ord = qzShuf(q.fw.map((_, i) => i)); X.pick = q.fw.map(() => []); }
  QZ.X = X; return X;
}
/* 作答後的操作列：固定放在題目卡最上方，看完詳解不用捲到底 */
const qzTopBar = inner => `<div id="qz-bar" class="flex items-center gap-2 mb-3">${inner}</div>`;
const qzShowBar = () => { // 只有看不到（含被手機版固定頂端列蓋住）時才捲動
  const e = document.getElementById('qz-bar'); if (!e) return;
  const bx = document.getElementById('qz-box') && document.getElementById('dp-body'), r = e.getBoundingClientRect(); // 便利貼視窗裡：捲視窗的內容
  if (bx) { const o = bx.getBoundingClientRect(); if (r.top < o.top || r.bottom > o.bottom) bx.scrollTop += r.top - o.top - 8; return; }
  const side = window.matchMedia('(max-width:767px)').matches && document.getElementById('side'); // 電腦版 #side 在左側，不會蓋到
  const top = (side ? side.getBoundingClientRect().height : 0) + 8;
  if (r.top < top || r.bottom > window.innerHeight) window.scrollBy(0, r.top - top);
};
function qzXBar(q) {
  const X = QZ.X, sv = q.mode === 'sv', busy = sv && (QM.st === 'rec' || QM.st === 'proc');
  if (!X || !(X.done || (sv && X.res))) return '';
  const say = sv || q.sentAu ? `<button type="button" onclick="qzSay('f')" ${busy ? 'disabled' : ''} class="nv nv-2">${sv ? '🔊 聽正確念法' : '🔊 播放整句'}</button>` : '';
  return qzTopBar(say + `<button onclick="${sv ? 'qzSvNext' : 'qzNext'}()" ${busy ? 'disabled' : ''} class="nv nv-1 flex-1">${QZ.i + 1 >= QZ.qs.length ? (QZ.demo ? '回題型總覽' : '看結果') : '下一題 →'}</button>`);
}
function qzFrame(q, inner) {
  const x = QZ.x, n = QZ.qs.length, si = qzSecInfo(q.sec), bk = QZ.demo ? QZ_BK.demo : (QZ_BK[q.bucket] || QZ_BK.never), done = QZ.picked != null;
  return qzHead(`${wdLab(x, '·')} ${x.tag || ''}`, `<button onclick="qzExit()" class="nv nv-2">離開</button>`)
    + `<div class="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mb-3"><div class="h-full bg-indigo-500" style="width:${Math.round((QZ.i + (done ? 1 : 0)) / n * 100)}%"></div></div>
    <div class="${card} p-4 md:p-5"><div class="flex flex-wrap items-center gap-1.5 mb-3"><span class="${dnChip}">${QZ.i + 1} / ${n}</span><span class="${dnChip}">${si[1]} ${si[2]}</span><span class="${dnChip}">${esc(q.kind)}</span>${qzSrcChip(q)}<span class="text-[0.6875rem] font-semibold rounded px-1.5 py-0.5 ${bk[1]}">${bk[0]}</span></div>${qzXBar(q)}${inner}</div>`;
}
const qzXFoot = (q, ok) => `<div class="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 text-sm"><p class="font-semibold mb-2 ${ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">${ok ? '🎉 答對了' : '❌ 答錯了'}</p><div class="space-y-1 leading-relaxed">${q.why}</div></div>`;
function qzRunX(q) {
  const X = qzXInit(q), inner = { sv: qzRunSv, rp: qzRunRp, sp: qzRunSp, sw: qzRunSw, cm: qzRunCm, mm: qzRunCm, fc: qzRunFc }[q.mode](q, X);
  qzMain().innerHTML = qzFrame(q, inner);
  const mark = X.done ? 'done' : q.mode === 'sv' && X.res; if (mark && X.shown !== mark) { X.shown = mark; qzShowBar(); }
  if (q.mode === 'sp' && !X.done && !X.auto) { // 第一次出現：自動播一次、游標放進輸入框
    X.auto = true; const el = document.getElementById('qz-sp'); if (el) el.focus();
    setTimeout(() => { if (QZ.st === 'run' && QZ.qs[QZ.i] === q && !X.done) qzPlay(); }, 250);
  }
}
function qzXFinish(q, ok, mine, play) { // 不是口說的非選擇題：判完就記錄
  QZ.X.done = true; QZ.picked = -1; qzRecord(q, ok); QZ.res.push({ q, i: -1, ok, mine }); qzStopAudio(); qzRun();
  if (play && q.sentAu) setTimeout(() => { if (QZ.qs[QZ.i] === q) qzSay('f'); }, 150);
}
const qzXAns = o => `<p class="mt-2 text-rose-600 dark:text-rose-400">你的答案：${esc(o.mine || '')}</p><p class="text-emerald-700 dark:text-emerald-300">正解：${esc(o.q.ansT)}</p>`;
function qzSkip() { qzStopAudio(); QZ.skip = (QZ.skip || 0) + 1; qzNext(); } // 跳過＝不記錄、不計入成績

/* ① 看中文說英文（口說） */
function qzRunSv(q, X) {
  const rec = QM.st === 'rec', proc = QM.st === 'proc', r = X.res, can = typeof qmStart === 'function' && typeof qaScore === 'function';
  const hints = q.hints.map(h => `<span class="inline-block rounded-full border px-3 py-1 text-sm ${h.t ? 'border-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-semibold' : 'border-slate-300 dark:border-slate-700'}">${esc(h.s)}</span>`).join(' ');
  const mic = rec ? `<button onclick="qzSvMic()" class="${btn} ${dnPri} flex-1">⏹ 說完了（停止）</button>` : proc ? `<button disabled class="${btn} ${dnPri} flex-1 opacity-40">辨識中…</button>` : `<button onclick="qzSvMic()" ${can ? '' : 'disabled'} class="${btn} ${dnPri} flex-1 disabled:opacity-40">🎤 ${r ? '再說一次' : '開始說'}</button>`;
  return `<div class="flex items-start gap-2"><div class="flex-1 min-w-0">${q.stem}</div></div>
    <div class="mt-3 flex flex-wrap items-center gap-2"><span class="text-xs text-slate-400">提示字</span>${hints}</div>
    <div class="flex gap-2 mt-4">${mic}</div>
    ${rec ? '<p id="qa-heard" class="text-sm min-h-[1.5rem] mt-3 text-slate-600 dark:text-slate-300">…</p>' : ''}
    ${!rec && !proc && X.msg ? `<p class="text-sm text-rose-600 dark:text-rose-400 mt-3">${esc(X.msg)}</p>` : ''}
    ${r && !rec && !proc ? `<div class="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800">${q.tr ? `<p class="text-sm mb-2">目標詞 <b>${esc(q.tgS)}</b>：${r.tok ? '<b class="text-emerald-600">✓ 念對了</b>' : '<b class="text-rose-600">✗ 沒念對</b>'}　整句：${r.ok ? '<b class="text-emerald-600">✓ 通過</b>' : '<b class="text-rose-600">✗ 未通過</b>'}（要 ≥ ${qaPassS()}%）</p>` : `<p class="text-sm mb-2">整句：${r.ok ? '<b class="text-emerald-600">✓ 通過</b>' : '<b class="text-rose-600">✗ 未通過</b>'}（要 ≥ ${qaPassS()}%）</p>`}${qaResH(r)}<p class="text-sm text-slate-500 mt-2">${esc(q.zh)}</p></div>` : ''}
    <div class="flex flex-wrap gap-2 mt-4"><button onclick="qzSkip()" ${rec || proc ? 'disabled' : ''} class="${btn} ${dnLine} disabled:opacity-40">🔇 現在不方便說話，跳過</button><button onclick="qzSvReset()" class="${dnSm} ml-auto">🔧 重置麥克風</button></div>
    <p class="text-xs text-slate-400 mt-2">跳過的題不記錄、不計入成績；可以重說，按「下一題」才記錄最後一次。</p>`;
}
function qzSvScore(q, heard) {
  const r = qaScore(q.en, heard); let tok = true;
  if (q.tr) { // 目標詞（可能是片語）涵蓋的每一個字都要念對
    const ws = q.en.match(/\S+/g) || [], idx = []; let p = 0;
    ws.forEach((w, i) => { const f = q.en.indexOf(w, p); p = f + w.length; if (f < q.tr[1] && f + w.length > q.tr[0]) idx.push(i); });
    tok = idx.length ? idx.every(i => r.words[i] && r.words[i].ok) : true;
  }
  r.tok = tok; r.ok = tok && r.pct >= qaPassS(); return r;
}
function qzSvMic() {
  const q = QZ.qs[QZ.i], X = QZ.X; if (!q || !X || X.q !== q || typeof qmStart !== 'function') return;
  if (QM.st === 'rec') { qmStop(); qzRun(); return; }
  if (QM.st !== 'idle') return;
  const qi = QZ.i; X.msg = '';
  if (qmStart((heard, err) => { if (QZ.st !== 'run' || QZ.i !== qi || QZ.X !== X) return; if (!heard) X.msg = err || '沒有辨識到聲音，靠近麥克風再試一次。'; else X.res = qzSvScore(q, heard); qzRun(); })) qzRun();
}
function qzSvNext() {
  const q = QZ.qs[QZ.i], X = QZ.X; if (!q || !X || X.q !== q || !X.res || QM.st !== 'idle') return;
  qzRecord(q, X.res.ok); QZ.res.push({ q, i: -1, ok: X.res.ok, mine: '（口說，' + X.res.pct + '%）' + (X.res.heard || '') }); QZ.picked = -1; qzNext();
}
async function qzSvReset() { const m = await qmFix(); dnToast(m); if (QZ.st === 'run') qzRun(); } // 收不到聲音時重置（做法在 quizart.js 的 qmFix）

/* 單字拼音 */
function qzRunSp(q, X) {
  return `<button type="button" onclick="qzPlay()" class="${btn} ${dnPri} mb-3">▶ ${X.done ? '再播一次' : '播放'}</button> <span class="text-xs text-slate-400">可以重複播放</span>${q.stem}
    ${X.done && !X.ok && qzSpNorm(X.val) ? `<div class="w-full mt-3 rounded-lg border px-4 py-3 text-xl font-mono tracking-wider break-all ${QZ_NGC} !text-slate-800 dark:!text-slate-100" aria-label="你的答案">${qzSpDiffH(X.val, q.ansT)}</div>` : `<input id="qz-sp" type="text" lang="en" inputmode="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" placeholder="輸入英文字母" value="${esc(X.val || '')}" ${X.done ? 'disabled' : ''} oninput="QZ.X.val=this.value" onkeydown="if(event.key==='Enter'&&!event.isComposing){event.preventDefault();event.stopPropagation();qzSpCheck()}" class="w-full mt-3 rounded-lg border px-4 py-3 text-xl font-mono tracking-wider bg-transparent ${X.done ? (X.ok ? QZ_OKC : QZ_NGC) : 'border-slate-300 dark:border-slate-700'}">`}
    ${X.msg ? `<p class="text-sm text-rose-600 dark:text-rose-400 mt-2">${esc(X.msg)}</p>` : ''}
    ${X.done ? (X.ok ? '' : `<p class="mt-2 text-emerald-700 dark:text-emerald-300">正解：<b class="font-mono text-xl tracking-wider">${esc(q.ansT)}</b></p>`) + qzXFoot(q, X.ok) : `<div class="flex gap-2 mt-4"><button onclick="qzSpCheck()" class="${btn} ${dnPri} flex-1">送出答案</button><button onclick="qzSpGiveUp()" class="${btn} ${dnLine}">不會拼，看答案</button></div>`}`;
}
const qzSpNorm = s => String(s || '').trim().toLowerCase().replace(/’/g, "'");
/* 單字拼音答錯：把「拼錯／多打」的字母標紅（和正解做最長共同子序列對齊，漏字、多字、錯字都能標出來；正確的字母維持原色） */
function qzSpDiffH(mine, ans) {
  const m = String(mine || '').trim(), a = qzSpNorm(ans), ml = qzSpNorm(m);
  const n = ml.length, k = a.length, dp = Array.from({ length: n + 1 }, () => new Array(k + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = k - 1; j >= 0; j--) dp[i][j] = ml[i] === a[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const ok = new Array(n).fill(false);
  for (let i = 0, j = 0; i < n && j < k;) { if (ml[i] === a[j]) { ok[i] = true; i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++; }
  return [...m].map((c, i) => ok[i] ? esc(c) : `<span class="font-bold text-rose-600 dark:text-rose-400 underline decoration-2 underline-offset-4">${esc(c)}</span>`).join('');
}
function qzSpFinish(q, ok) { const X = QZ.X; X.ok = ok; X.msg = ''; qzXFinish(q, ok, X.val || '（沒有作答）'); }
function qzSpCheck() {
  const q = QZ.qs[QZ.i], X = QZ.X; if (!X || X.q !== q || X.done) return;
  if (!qzSpNorm(X.val)) { X.msg = '請先輸入字母。'; return qzRun(); }
  qzSpFinish(q, qzSpNorm(X.val) === qzSpNorm(q.ansT));
}
function qzSpGiveUp() { const q = QZ.qs[QZ.i], X = QZ.X; if (!X || X.q !== q || X.done) return; X.val = ''; qzSpFinish(q, false); }

/* 你說我念：音檔只播一次、作答前不顯示文字；辨識到聲音就判分、記錄（不能重念刷分） */
function qzRunRp(q, X) {
  const rec = QM.st === 'rec', proc = QM.st === 'proc', can = typeof qmStart === 'function' && typeof qaScore === 'function';
  if (X.done) return `${q.stem}<div class="mt-3">${q.tr ? `<p class="text-sm mb-2">目標詞 <b>${esc(q.tgS)}</b>：${X.res.tok ? '<b class="text-emerald-600">✓ 念對了</b>' : '<b class="text-rose-600">✗ 沒念對</b>'}</p>` : ''}<p class="text-sm mb-2">整句（要 ≥ ${qaPassS()}%）</p>${qaResH(X.res)}</div>${qzXFoot(q, X.res.ok)}`;
  return `${q.stem}
    <div class="flex gap-2 mt-3"><button type="button" onclick="qzRpPlay()" ${X.played || rec || proc ? 'disabled' : ''} class="${btn} ${dnPri} flex-1 disabled:opacity-40">${X.played ? '已播放（只播一次）' : '▶ 播放（只播一次）'}</button></div>
    <div class="flex gap-2 mt-2">${rec ? `<button onclick="qzRpMic()" class="${btn} ${dnPri} flex-1">⏹ 說完了（停止）</button>` : `<button onclick="qzRpMic()" ${can && X.played && !proc ? '' : 'disabled'} class="${btn} ${dnPri} flex-1 disabled:opacity-40">${proc ? '辨識中…' : '🎤 聽完後按這裡跟讀'}</button>`}</div>
    ${rec ? '<p id="qm-st" class="text-sm mt-3 text-slate-500">⏳ 準備麥克風…</p>' : ''}
    ${!rec && !proc && X.msg ? `<p class="text-sm text-rose-600 dark:text-rose-400 mt-3">${esc(X.msg)}</p>` : ''}
    <div class="flex flex-wrap gap-2 mt-4"><button onclick="qzSkip()" ${rec || proc ? 'disabled' : ''} class="${btn} ${dnLine} disabled:opacity-40">🔇 現在不方便說話，跳過</button><button onclick="qzSvReset()" class="${dnSm} ml-auto">🔧 重置麥克風</button></div>
    <p class="text-xs text-slate-400 mt-2">跳過的題不記錄、不計入成績；沒辨識到聲音可以重錄，辨識到就直接判分。</p>`;
}
function qzRpPlay() { const q = QZ.qs[QZ.i], X = QZ.X; if (!X || X.q !== q || X.done || X.played) return; X.played = true; qzRun(); qzSay('f'); }
function qzRpMic() {
  const q = QZ.qs[QZ.i], X = QZ.X; if (!q || !X || X.q !== q || X.done || !X.played || typeof qmStart !== 'function') return;
  if (QM.st === 'rec') { qmStop(); qzRun(); return; }
  if (QM.st !== 'idle') return;
  const qi = QZ.i; X.msg = ''; qzStopAudio(); // 還在播就停掉，免得把音檔錄進去
  if (qmStart((heard, err) => {
    if (QZ.st !== 'run' || QZ.i !== qi || QZ.X !== X || X.done) return;
    if (!heard) { X.msg = err || '沒有辨識到聲音，靠近麥克風再試一次。'; return qzRun(); }
    X.res = qzSvScore(q, heard); qzXFinish(q, X.res.ok, '（口說，' + X.res.pct + '%）' + (X.res.heard || ''));
  })) { // 麥克風狀態列不顯示即時文字（避免邊看邊念）
    qzRun();
  }
}

/* ② 中文排列句子（點球標） */
function qzRunSw(q, X) {
  const done = X.done, used = new Set(X.ans);
  const bd = k => !done ? 'border-indigo-400 bg-indigo-50 dark:bg-indigo-950/40' : (q.tok[X.ans[k]] === q.tok[k] ? QZ_OKC : QZ_NGC);
  const ansH = X.ans.map((ti, k) => `<button ${done ? 'disabled' : `onclick="qzSwDel(${k})"`} class="${QZ_CHIP} ${bd(k)}">${esc(q.tok[ti])}</button>`).join('');
  const poolH = X.ord.filter(i => !used.has(i)).map(i => `<button onclick="qzSwAdd(${i})" ${done ? 'disabled' : ''} class="${QZ_CHIP} border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800">${esc(q.tok[i])}</button>`).join('');
  const full = X.ans.length === q.tok.length;
  return `${q.stem}
    <div class="mt-4 min-h-[3.5rem] rounded-lg border-2 border-dashed border-slate-300 dark:border-slate-700 p-2 flex flex-wrap items-center gap-2">${ansH || '<span class="text-sm text-slate-400">點下面的單字，依序排成句子</span>'}${q.end ? `<span class="text-lg font-bold">${esc(q.end)}</span>` : ''}</div>
    ${done ? '' : `<div class="mt-3 flex flex-wrap gap-2">${poolH}</div>
    <div class="flex gap-2 mt-4"><button onclick="qzSwClear()" ${X.ans.length ? '' : 'disabled'} class="${btn} ${dnLine} disabled:opacity-40">清除</button><button onclick="qzSwCheck()" ${full ? '' : 'disabled'} class="${btn} ${dnPri} flex-1 disabled:opacity-40">檢查答案</button></div>
    <p class="text-xs text-slate-400 mt-2">點排好的字可以拿回去。句尾的標點已經幫你放好。</p>`}
    ${done ? qzXFoot(q, X.res) : ''}`;
}
function qzSwAdd(i) { const q = QZ.qs[QZ.i], X = QZ.X; if (!X || X.q !== q || X.done || X.ans.includes(i)) return; X.ans.push(i); qzRun(); }
function qzSwDel(k) { const q = QZ.qs[QZ.i], X = QZ.X; if (!X || X.q !== q || X.done) return; X.ans.splice(k, 1); qzRun(); }
function qzSwClear() { const q = QZ.qs[QZ.i], X = QZ.X; if (!X || X.q !== q || X.done) return; X.ans = []; qzRun(); }
function qzSwCheck() {
  const q = QZ.qs[QZ.i], X = QZ.X; if (!X || X.q !== q || X.done || X.ans.length !== q.tok.length) return;
  X.res = X.ans.every((ti, k) => q.tok[ti] === q.tok[k]); qzXFinish(q, X.res, X.ans.map(ti => q.tok[ti]).join(' ') + q.end, true);
}

/* ③ 搭配詞配對 */
function qzRunCm(q, X) {
  const done = X.done, ok = (i, j) => X.ord[j] === i;
  const L = q.items.map((it, i) => {
    const j = X.pair[i], on = j >= 0;
    const c = done ? (on && ok(i, j) ? QZ_OKC : QZ_NGC) : on ? QZ_PAL[i % 5] : (X.sel === i ? 'border-indigo-500 ring-2 ring-indigo-300 bg-indigo-50 dark:bg-indigo-950/40' : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800');
    return `<button ${done ? 'disabled' : `onclick="qzCmL(${i})"`} class="w-full text-left rounded-lg border px-3 py-3 text-sm ${c}"><span class="inline-block w-5 text-center rounded-full bg-slate-200 dark:bg-slate-700 text-xs mr-1">${i + 1}</span>${q.mode === 'mm' ? qzMmSent(it) : esc(it.p)}${done ? (on && ok(i, j) ? ' <b class="text-emerald-600">✓</b>' : ' <b class="text-rose-600">✗</b>') : ''}</button>`;
  }).join('');
  const R = X.ord.map((oi, j) => {
    const k = X.pair.indexOf(j), on = k >= 0;
    const c = done ? (on ? (ok(k, j) ? QZ_OKC : QZ_NGC) : 'border-slate-200 dark:border-slate-800 opacity-60') : on ? QZ_PAL[k % 5] : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800';
    return `<button ${done ? 'disabled' : `onclick="qzCmR(${j})"`} class="w-full text-left rounded-lg border px-3 py-3 text-sm ${c}">${on ? `<span class="inline-block w-5 text-center rounded-full bg-slate-200 dark:bg-slate-700 text-xs mr-1">${k + 1}</span>` : ''}${q.mode === 'mm' ? qzMmMean(q.right[oi]) : esc(q.items[oi].zh)}</button>`;
  }).join('');
  const full = X.pair.every(j => j >= 0);
  return `${q.stem}
    <div class="grid grid-cols-2 gap-2 mt-4"><div class="space-y-2">${L}</div><div class="space-y-2">${R}</div></div>
    ${done ? '' : `<button onclick="qzCmCheck()" ${full ? '' : 'disabled'} class="${btn} ${dnPri} w-full mt-4 disabled:opacity-40">檢查答案（${X.pair.filter(j => j >= 0).length} / ${q.items.length} 組）</button>`}
    ${done ? qzXFoot(q, X.res) : ''}`;
}
function qzCmL(i) { const q = QZ.qs[QZ.i], X = QZ.X; if (!X || X.q !== q || X.done) return; if (X.pair[i] >= 0) { X.pair[i] = -1; X.sel = i; } else X.sel = X.sel === i ? -1 : i; qzRun(); }
function qzCmR(j) {
  const q = QZ.qs[QZ.i], X = QZ.X; if (!X || X.q !== q || X.done) return; const k = X.pair.indexOf(j);
  if (X.sel >= 0) { if (k >= 0) X.pair[k] = -1; X.pair[X.sel] = j; X.sel = -1; } else if (k >= 0) { X.pair[k] = -1; X.sel = k; }
  qzRun();
}
function qzCmCheck() {
  const q = QZ.qs[QZ.i], X = QZ.X; if (!X || X.q !== q || X.done || !X.pair.every(j => j >= 0)) return;
  X.res = q.items.every((_, i) => X.ord[X.pair[i]] === i);
  qzXFinish(q, X.res, q.items.map((it, i) => `${it.p} → ${(q.right || q.items)[X.ord[X.pair[i]]].zh}`).join('；'), false);
}

/* ④ 字族分類（歸 🔤 單字）：每個字的詞性可以複選，選的組合要和正解「完全一樣」才算對 */
/* 字族分類：字不切斷（不換行），太長的字依長度縮小字級（11 字以內 1.125rem，之後每多一字縮 0.045rem，最小 0.8rem）；
   字加選項一行放不下時，選項整組換到下一行（外層 flex-wrap）。 */
const qzFcFs = w => Math.max(0.8, Math.min(1.125, 1.125 - (String(w).length - 11) * 0.045)).toFixed(3);
function qzRunFc(q, X) {
  const done = X.done, keys = Object.keys(QZ_POS);
  const rows = X.ord.map(i => {
    const f = q.fw[i], pk = X.pick[i];
    const btns = keys.map(k => {
      const on = pk.includes(k), right = f.set.includes(k);
      const c = done ? (right ? QZ_OKC : (on ? QZ_NGC : 'border-slate-200 dark:border-slate-800 opacity-50')) : (on ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-semibold' : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800');
      const mark = done ? (right && on ? ' ✓' : right ? '（漏選）' : on ? ' ✗' : '') : (on ? ' ☑' : '');
      return `<button ${done ? 'disabled' : `onclick="qzFcPick(${i},'${k}')"`} class="rounded-lg border px-3 py-2 text-sm ${c}">${k}${mark}</button>`;
    }).join('');
    return `<div class="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5 border-b border-slate-100 dark:border-slate-800 last:border-0"><span class="shrink-0 max-w-full whitespace-nowrap font-bold" style="min-width:8rem;line-height:1.5;font-size:${qzFcFs(f.w)}rem"><button class="fc-play" onclick="qzFcSay(${i})" aria-label="播放 ${esc(f.w)}" title="播放">🔊</button>${esc(f.w)}</span><div class="flex flex-wrap gap-2">${btns}</div></div>`;
  }).join('');
  const full = X.pick.every(p => p.length);
  return `${q.stem}<div class="mt-3">${rows}</div>
    ${done ? '' : `<button onclick="qzFcCheck()" ${full ? '' : 'disabled'} class="${btn} ${dnPri} w-full mt-4 disabled:opacity-40">檢查答案（${X.pick.filter(p => p.length).length} / ${q.fw.length} 個字已選）</button>`}
    ${done ? qzXFoot(q, X.res) : ''}`;
}
function qzFcSay(i) { const q = QZ.qs[QZ.i], f = q && q.fw && q.fw[i]; if (f) vplay('', f.w, '', f.w); } // 字族分類：逐字播放（共用發音庫，沒有 mp3 用機器發音）
function qzFcPick(i, k) { const q = QZ.qs[QZ.i], X = QZ.X; if (!X || X.q !== q || X.done) return; const p = X.pick[i], j = p.indexOf(k); if (j >= 0) p.splice(j, 1); else p.push(k); qzRun(); }
function qzFcCheck() {
  const q = QZ.qs[QZ.i], X = QZ.X; if (!X || X.q !== q || X.done || !X.pick.every(p => p.length)) return;
  const keys = Object.keys(QZ_POS);
  X.res = q.fw.every((f, i) => f.set.length === X.pick[i].length && f.set.every(p => X.pick[i].includes(p)));
  qzXFinish(q, X.res, q.fw.map((f, i) => `${f.w} ${keys.filter(k => X.pick[i].includes(k)).join('/')}`).join('；'), false);
}
/* 本篇的字（核心單字＋本篇入庫的單字／片語），但詳解放在「別處」的（TSL 字庫，或別週的文章）→ 回傳 [{ e: 詳解, src: 詳解所在的篇 }]，出題時當成本篇的詳解用。
   來源一律是 dnExtraSrc 找到的那一篇（全題庫同一個字只有一份詳解，取最早的）。本篇自己有詳解的字不會出現在這裡。 */
function qzBorrowed(x) {
  if (typeof dnExtraSrc !== 'function' || typeof dnMarksOf !== 'function' || !x || isLib(x)) return [];
  const has = new Set(qzExtras(x).map(e => qzKey((e && e.text) || ''))), out = [];
  (x.vocab || []).map(v => v.word).concat(dnMarksOf(idOf(x)).filter(m => m.type !== 'sentence').map(m => m.text)).forEach(t => {
    const k = qzKey(t || ''); if (!k || has.has(k)) return;
    const src = dnExtraSrc(x, t), e = src && idOf(src) !== idOf(x) ? dnFindExtra(src, t) : null;
    if (e && e.type !== 'sentence' && e.text) { has.add(k); has.add(qzKey(e.text)); out.push({ e, src }); }
  });
  return out;
}
function qzCut(x) { // 使用者從這篇「移除延伸詳解」移走的字 → { x: 拿掉那些詳解的文章, w: 不再出題的字鍵 }；沒有就回傳 null
  const off = typeof extOff === 'function' && x && !isLib(x) ? extOff(x) : null; if (!off || !off.size) return null;
  const out = [], keep = []; qzExtras(x).forEach(e => (e && off.has(dnKey(e.text || e.word)) ? out : keep).push(e)); if (!out.length) return null;
  const k = e => qzKey((e && (e.lemma || e.text)) || ''), has = new Set(keep.map(k).concat((x.vocab || []).map(v => qzKey(v.word))));
  return { x: Object.assign({}, x, { extra_vocab: keep }), w: new Set(out.map(k).filter(q => !has.has(q))) };
}
function qzBuild(x, all) { // 本篇原有的題目不變；另外補上「詳解在別處」的本篇字的題目。all＝連移走的字也要（詳解頁的單字小測驗用）
  const cut = all ? null : qzCut(x); if (cut) return qzBuild(cut.x, true).filter(q => !cut.w.has(q.w));
  /* 來源是 TSL 字庫：成績記在本篇（鍵沿用本篇 id，和以前一樣，舊紀錄不動）。
     來源是別週的文章：只借「詳解題」（不出原文題，因為原文句子屬於那一篇），鍵改用來源那篇的 id →
     和在那一篇考同一題寫同一筆紀錄，成績共用（q.srcA 讓題目標「來自 w?d?」）。整回成績、「✓ 已通過」仍只記在本篇。 */
  const bw = qzBorrowed(x), Q = qzBuildOf(x); if (!bw.length) return Q;
  const srcOf = new Map(bw.map(o => [qzKey(o.e.lemma || o.e.text), o.src])), keys = new Set(Q.map(q => q.key)), own = new Set(Q.map(q => q.w)), pre = idOf(x) + '|';
  const more = qzBuildOf(Object.assign({}, x, { extra_vocab: qzExtras(x).concat(bw.map(o => o.e)) })), add = [];
  more.forEach(q => {
    const src = srcOf.get(q.w); if (!src || own.has(q.w) || keys.has(q.key)) return;
    if (!isLib(src)) { if (q.art) return; q.key = idOf(src) + '|' + q.key.slice(pre.length); q.srcA = idOf(src); }
    add.push(q);
  });
  return Q.concat(add);
}
function qzBuildOf(x) {
  const aid = idOf(x), Q = [].concat(qzVocab(x), qzListen(x), qzArtSent(x), qzCustom(x), qzPrep(x), qzDrill(x)), seen = new Map(), aw = new Set([...qzArtWords(x).values()].map(o => o.wk));
  Q.filter(Boolean).forEach(q => { q.key = aid + '|' + q.key; q.org = q.org || 'computer'; q.aw = !!(q.w && aw.has(q.w)); q.scope = qzScopeOf(q); if (!seen.has(q.key)) seen.set(q.key, q); });
  return [...seen.values()];
}

/* ===== 出題範圍：全部／文章內／詳解延伸 ===== */
const QZ_SCOPES = [['all', '全部'], ['art', '📄 文章內'], ['ext', '🔍 詳解延伸']];
const QZ_SCOPE_DESC = { all: '文章內 ＋ 詳解延伸，全部題型都會出。', art: '只考「出現在文章裡的字」，題型不限：原文克漏字、原文字義、聽原文選字（句子用文章原句），英文解釋、中文、聽英文解釋，再加上這些字的詳解題（詞形、搭配、易混淆、近義、反義、衍生字、相關字、例句、多義、聽例句、聽搭配、字族分類、看中文說英文、排列句子、搭配詞配對…）。詳解題的句子是詳解例句，不一定是文章原句。', ext: '不在文章裡的字的詳解題（例句、詞形、搭配、衍生字、相關字、近義、反義、易混淆、聽力、句子與搭配、字族分類…），以及同義改寫等沒有對應單字的題。' };
const qzScopeOf = q => (q.art || q.aw) ? 'art' : 'ext'; // 原文題（art）或「這題的字有出現在文章裡」（aw）＝文章內；其餘＝詳解延伸。注意：qzBuild 要先設 q.aw 再呼叫
const qzScoped = pool => QZ.scope === 'all' ? pool : pool.filter(q => q.scope === QZ.scope);
const qzIsSpeak = q => q.mode === 'sv' || q.mode === 'rp'; // 要出口說的題型
const qzNoMic = () => !!QZ.nomic || typeof qmSupported !== 'function' || !qmSupported(); // 勾了「不出口說題」，或這個瀏覽器不支援語音辨識 → 不出口說題
const qzUse = pool => qzPrFilter(qzScoped(pool)).filter(q => !(qzIsSpeak(q) && qzNoMic()));
/* ===== 練習進度篩選（設定頁，可複選）：只考「聽力練習／口說練習達 90% 以上」的字 =====
   資料來自 pron.js 的 prDetailPct(文章id, null, 單字文字)：pl＝🔊 聽力總進度（各項 min(聽的次數, PR_PL_FULL)/PR_PL_FULL 的平均）、pct＝🎙 口說總分（各項最高分平均，沒練的算 0）。
   兩個都勾＝兩個條件都要達標（交集）。沒有對應單字的題（同義改寫等，q.w 是句子雜湊）在篩選開啟時不出。偏好存在 qzPrefV1.pr；題型總覽、單字小測驗不受影響。 */
const QZ_PR_PASS = 90;
const qzPrOn = () => typeof prDetailPct === 'function';
function qzPrWords(x) { // Map：字的 key（q.w）→ { pct, pl }
  const m = new Map(); if (!qzPrOn() || !x) return m;
  try {
    wqWords(x).forEach(w => {
      let r = prDetailPct(idOf(x), null, w.text);
      const s = typeof dnExtraSrc === 'function' ? dnExtraSrc(x, w.text) : null; // 詳解在別篇的字：練習進度可能記在來源那篇 → 兩邊各取較高的
      if (s && idOf(s) !== idOf(x)) { const r2 = prDetailPct(idOf(s), null, w.text); if (r2) r = r ? Object.assign({}, r, { pl: Math.max(r.pl, r2.pl), pct: Math.max(r.pct, r2.pct) }) : r2; }
      if (r) m.set(w.key, r);
    });
  } catch (e) {}
  return m;
}
const qzPrPass = r => !!r && (!QZ.pr.l || r.pl >= QZ_PR_PASS) && (!QZ.pr.s || r.pct >= QZ_PR_PASS);
function qzPrFilter(pool) { if (!qzPrOn() || (!QZ.pr.l && !QZ.pr.s)) return pool; const m = qzPrWords(QZ.x); return pool.filter(q => qzPrPass(m.get(q.w))); }
function qzTogglePr(k) { QZ.pr[k] = QZ.pr[k] ? 0 : 1; qzPrefSave(); qzSetup(); }
function qzPrUi(x) {
  const on = qzPrOn(), pm = qzPrWords(x), vs = [...pm.values()], nL = vs.filter(r => r.pl >= QZ_PR_PASS).length, nS = vs.filter(r => r.pct >= QZ_PR_PASS).length, nB = vs.filter(r => r.pl >= QZ_PR_PASS && r.pct >= QZ_PR_PASS).length;
  const row = (k, t, n, d) => `<label class="flex items-start gap-3 rounded-lg border ${QZ.pr[k] ? 'border-indigo-400 bg-indigo-50/50 dark:bg-indigo-950/30' : 'border-slate-200 dark:border-slate-800'} p-3 cursor-pointer"><input type="checkbox" ${QZ.pr[k] ? 'checked' : ''} ${on ? '' : 'disabled'} onchange="qzTogglePr('${k}')" class="mt-1"><span class="flex-1"><b>${t}</b> <span class="text-xs text-slate-500">本篇 ${n} / ${vs.length} 個字達標</span><span class="block text-xs text-slate-400">${d}</span></span></label>`;
  return `<p class="text-sm font-bold mb-2">練習進度（可複選，不勾＝不限制）</p><div class="space-y-2 mb-4">${row('l', '🔊 聽力練習 ≥ ' + QZ_PR_PASS + '%', nL, '詳解頁的 🔊 聽力總進度（每項聽滿次數才算滿格）')}${row('s', '🎤 口說練習 ≥ ' + QZ_PR_PASS + '%', nS, '詳解頁的 🎙 語音練習總分（沒練的項目算 0 分）')}</div>${QZ.pr.l && QZ.pr.s ? `<p class="text-xs text-slate-400 -mt-2 mb-4">兩個都勾＝兩項都要達標的字（本篇 ${nB} 個）。</p>` : ''}${!on ? '<p class="text-xs text-amber-600 -mt-2 mb-4">讀不到發音練習紀錄（pron.js 沒載入），這個篩選暫時不能用。</p>' : ''}`;
}

/* ===== 選題：每個段落 70% 沒考過／25% 答錯過／5% 答對過 ===== */
function qzLrm(total, ws) { // 最大餘數法：把 total 依權重分成整數，加總剛好 = total
  const sum = ws.reduce((a, b) => a + b, 0) || 1, raw = ws.map(w => total * w / sum), out = raw.map(Math.floor);
  let rest = total - out.reduce((a, b) => a + b, 0);
  raw.map((r, i) => [r - out[i], i]).sort((a, b) => b[0] - a[0]).forEach(([_, i]) => { if (rest > 0) { out[i]++; rest--; } });
  return out;
}
/* 題目來源：computer＝電腦題、ai＝AI 補寫題（quiz_items.json）、deep＝深入詳解的練習題（word_deep.json）。q.org 是執行期標記（qzCustom／qzBuildOf 設定）；
   沒有標記時（例如舊的快照）才用題目鍵推斷：|qi|deep- 是 deep、|qi| 是 ai、其他是 computer。 */
const qzOrgOf = q => (q && q.org) || (q && String(q.key || '').includes('|qi|deep-') ? 'deep' : q && String(q.key || '').includes('|qi|') ? 'ai' : 'computer');
function qzBucketOf(rm, q) { const r = rm.get(q.key); return !r ? 'never' : (r.last ? 'right' : 'wrong'); }
function qzTake(list, n, ctx, tcap, capAdd) { // 依序挑 n 個：守「同字上限（可加寬 capAdd 題）＋同題型上限（先守、不夠再放寬）」；capAdd = Infinity＝不限（最後手段）。同一個句子／題目（base）絕不重複
  const got = [], tc = {};
  const ok = (q, strict, wordStrict) => {
    if (q.base && ctx.base.has(q.base)) return false;
    if (wordStrict && q.w && (ctx.wc[q.sec + q.w] || 0) >= ctx.capOf(q) + (capAdd || 0)) return false;
    if (strict && (tc[q.kind] || 0) >= tcap) return false;
    return true;
  };
  (capAdd === Infinity ? [[false, false]] : [[true, true], [false, true]]).forEach(([st, ws]) => {
    for (const q of list) {
      if (got.length >= n) return;
      if (got.includes(q) || ctx.taken.has(q) || !ok(q, st, ws)) continue;
      got.push(q); ctx.taken.add(q); if (q.base) ctx.base.add(q.base); if (q.w) ctx.wc[q.sec + q.w] = (ctx.wc[q.sec + q.w] || 0) + 1; tc[q.kind] = (tc[q.kind] || 0) + 1;
    }
  });
  return got;
}
function qzSpread(list) { // 打散順序：相鄰兩題盡量不是同一個字、同一種題型（交錯）
  const left = qzShuf(list), out = [];
  while (left.length) {
    const last = out[out.length - 1];
    let i = left.findIndex(q => !last || (q.w !== last.w && q.kind !== last.kind));
    if (i < 0) i = left.findIndex(q => !last || q.w !== last.w);
    out.push(left.splice(i < 0 ? 0 : i, 1)[0]);
  }
  return out;
}
function qzRoundRobin(list) { // 依題型輪流排（題型順序、每個題型內的順序都是隨機的）
  const g = new Map(); qzShuf(list).forEach(q => { if (!g.has(q.kind)) g.set(q.kind, []); g.get(q.kind).push(q); });
  const ks = qzShuf([...g.keys()]), out = [];
  for (let i = 0; out.length < list.length; i++) ks.forEach(k => { const a = g.get(k); if (i < a.length) out.push(a[i]); });
  return out;
}
function qzSecPick(items, k, ctx, rm) {
  const B = { never: [], wrong: [], right: [] };
  items.forEach(q => { q.bucket = qzBucketOf(rm, q); B[q.bucket].push(q); });
  B.never = qzRoundRobin(B.never); // 沒考過的：各種題型輪流出，不會被題數最多的題型（例如詞形）佔滿
  const tm = q => (rm.get(q.key) || {}).t || 0; B.wrong.sort((a, b) => tm(a) - tm(b)); B.right.sort((a, b) => tm(a) - tm(b));
  const tcap = Math.max(2, Math.ceil(k / 4)), want = qzLrm(k, QZ_MIX.map(m => m[1])), out = [], names = ['never', 'wrong', 'right'];
  const got = QZ_MIX.map(([name], i) => qzTake(B[name], want[i], ctx, tcap)); // ① 70／25／5，同字上限 2 題
  QZ_MIX.forEach(([name], i) => { if (got[i].length < want[i]) got[i] = got[i].concat(qzTake(B[name], want[i] - got[i].length, ctx, tcap, 1)); }); // ② 這一類題目集中在少數字：同字放寬到 3 題，比例優先
  got.forEach(g => out.push(...g));
  names.forEach(name => { if (out.length < k) out.push(...qzTake(B[name], k - out.length, ctx, tcap)); }); // ③ 這一類真的不夠：名額依 沒考過 → 答錯過 → 答對過（最久沒考的先）補
  names.forEach(name => { if (out.length < k) out.push(...qzTake(B[name], k - out.length, ctx, tcap, Infinity)); }); // ④ 最後才完全不限同字
  return qzSpread(out);
}
function qzSelect(pool, secs, n) {
  const rm = qzRecMap(), chosen = QZ_SECS.filter(s => secs[s[0]]);
  if (!chosen.length) return [];
  const per = {}; chosen.forEach(s => { per[s[0]] = pool.filter(q => q.sec === s[0]); });
  const quota = qzLrm(n, chosen.map(s => s[3])), caps = {}, got = {};
  const ctx = { wc: {}, base: new Set(), taken: new Set(), capOf: q => q.w ? (caps[q.sec + q.w] || (caps[q.sec + q.w] = 1 + Math.floor(Math.random() * 3))) : q.cap }; // 每個字這一回隨機問 1–3 題（單字、聽力各自算），再跳到別的字
  chosen.forEach((s, i) => { got[s[0]] = qzSecPick(per[s[0]], Math.min(quota[i], per[s[0]].length), ctx, rm); });
  let short = n - Object.values(got).reduce((a, b) => a + b.length, 0);
  for (const s of chosen) { // 某段題庫不夠：名額讓給還有題的段落
    if (short <= 0) break;
    const left = per[s[0]].filter(q => !ctx.taken.has(q));
    if (left.length) { const more = qzSecPick(left, Math.min(short, left.length), ctx, rm); got[s[0]] = got[s[0]].concat(more); short -= more.length; }
  }
  return chosen.flatMap(s => got[s[0]]);
}

/* ===== 播放（整篇／單句 mp3；解釋與單字走詳解頁同一套 vplay）===== */
let QT = 0;
function qzStopAudio() { QT++; try { if (typeof PR !== 'undefined' && PR.ex === 'play') prExFinish(true); } catch (e) {} try { if (typeof dnAu !== 'undefined' && dnAu) dnAu.pause(); } catch (e) {} try { if (typeof qmCancel === 'function') qmCancel(); } catch (e) {} try { speechSynthesis.cancel(); } catch (e) {} try { if (typeof spStop === 'function') spStop(); if (typeof skStopAll === 'function') skStopAll(); } catch (e) {} }
function qzTts(text) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(String(text)); if (typeof setVoice === 'function') setVoice(u); else u.lang = 'en-US'; u.rate = 0.9; speechSynthesis.speak(u); } catch (e) { dnToast('這個瀏覽器不支援語音朗讀'); } }
function qzVplay(text, suf, fb) { // iPhone：用 <audio> 播過之後語音辨識會聽不到，所以借用 pron.js「聽範例」的 Web Audio 播法；其他裝置照原本的 vplay
  try { if (prKeepOn() && S.prGate !== 0) { if (PR.ex !== '') prExAbort(); if (prCanPlay()) { PR.text = fb || text; prExBegin(false); } } } catch (e) {}
  vplay(QZ.a, text, suf, fb);
}
function qzPlayPassage(sp) { // 原文的一句：有 timing 播文章 mp3 的那一段，沒有就機器發音
  if (typeof skPlay === 'function') skPlay(QZ.x, sp.seg, 'qz' + sp.seg.from); else qzTts(sp.fb);
}
function qzPlay() { // 聽力題的「▶ 播放」：用詳解頁同一套 mp3（單字、英文解釋、例句、搭配例句），沒有檔案就機器發音
  const q = QZ.qs[QZ.i], sp = q && q.au; if (!sp) return;
  qzStopAudio(); if (sp.kind === 'passage') return qzPlayPassage(sp);
  if (typeof vplay === 'function') qzVplay(sp.text, sp.suf, sp.fb); else qzTts(sp.fb || sp.text);
}
function qzSay(which, q) { // q 省略＝目前這一題（結果頁會指定那一題）
  q = q || QZ.qs[QZ.i]; if (!q) return;
  const sp = which === 's' ? q.stemAu : which === 'f' ? q.sentAu : which === 'n' ? q.ansAu : which === 'a' ? q.au : (q.opts[which] && q.opts[which].au); if (!sp) return;
  qzStopAudio();
  if (sp.kind === 'passage') return qzPlayPassage(sp);
  if (sp.kind === 'vplay' && typeof vplay === 'function') qzVplay(sp.text, sp.suf, sp.fb); else qzTts(sp.text);
}
const qzSpk = (arg, cls, ri) => `<button type="button" onclick="event.stopPropagation();qzSay(${arg}${ri == null ? '' : ',QZ.res[' + ri + '].q'})" class="${cls || 'text-slate-400 hover:text-indigo-600 text-lg shrink-0'}" aria-label="發音">🔊</button>`;

/* ===== 畫面 ===== */
const qzSecInfo = k => QZ_SECS.find(s => s[0] === k);
function qzOpen(w, d) { const x = find(w, d); if (!x) return; QZ.demo = false; QZ.cat = null; QZ.woK = null; QZ.catHome = null; QZ.wo = null; QZ.x = x; QZ.a = idOf(x); QZ.st = 'setup'; QZ.pool = null; if (typeof qaReset === 'function') qaReset(); cur.w = w; cur.d = d; dnNav('quiz'); }
function qzEntry(x) { // 文章頁便利貼按鈕（daily.js dayBtnsHtml）；onclick 要以 qzOpen( 開頭，wqPatchArt 靠它找位置
  if (!x || !x.passage || isLib(x)) return '';
  const l = qzLast(idOf(x)), pc = l ? Math.round(l.ok / l.n * 100) : 0, pass = l && l.ok / l.n >= QZ_PASS;
  return `<button onclick="qzOpen(${x.week},${x.day})" aria-haspopup="dialog"><b>🧪 綜合測驗${pass ? ' <em>✓ 已通過</em>' : ''}</b><span>${l ? `最近一次 ${pc}%（${l.ok}/${l.n}）· ${new Date(l.t).toLocaleDateString('zh-TW')}` : '約 10 分鐘'}</span></button>`;
}
function qzRender() {
  if (!QZ.x || idOf(QZ.x) !== idOf(find(cur.w, cur.d) || QZ.x)) { const x = find(cur.w, cur.d); if (x) { QZ.x = x; QZ.a = idOf(x); QZ.st = 'setup'; QZ.pool = null; if (typeof qaReset === 'function') qaReset(); } }
  if (!QZ.x) { qzMain().innerHTML = '<p class="text-sm text-slate-500">找不到這一篇。</p>'; return; }
  if (!QZ_READY && QZ.st !== 'run' && QZ.st !== 'result') { qzMain().innerHTML = '<p class="text-sm text-slate-500 p-4">⏳ 考題載入中，馬上就好…</p>'; qzEnsure(); return; } // 考題延後下載（ux.js）
  if (QZ.st === 'info') return qzInfo();
  if (QZ.st === 'rec') return qzRecView();
  if (QZ.st === 'cat') return qzCatRender();
  if (QZ.part === 'art' && typeof qaRender === 'function') return qaRender();
  if (QZ.st === 'run') return qzRun(); if (QZ.st === 'result') return qzResult(); qzSetup();
}
const qzHead = (t, back) => `${qzDemoBar()}<header class="mb-4 flex items-center gap-3">${back || dnBackBtn()}<div class="min-w-0"><h2 class="text-xl md:text-2xl font-bold">🧪 綜合測驗</h2><p class="text-xs text-slate-500 mt-0.5">${esc(t)}${QZ.wo && QZ.woT ? ' ・ 🔤 單字測驗：' + esc(QZ.woT) + (QZ.woK ? '・🧭 ' + esc(QZ.woK) : '') : ''}${QZ.cat ? ' ・ 🧭 題型：' + esc(QZ.cat.kind) : ''}</p></div></header>`;
const qzTabs = () => `<div class="flex gap-2 mb-2">${[['word', '🔤 單字測驗'], ['art', '📖 文章測驗']].map(([k, t]) => `<button onclick="qzPart('${k}')" class="${btn} flex-1 ${QZ.part === k ? dnPri : dnLine}">${t}</button>`).join('')}</div><div class="flex justify-end gap-2 mb-3"><button onclick="qzCatOpen()" class="${btn} ${dnLine} !py-1.5 text-xs">🧭 題型總覽</button><button onclick="qzShowInfo()" class="${btn} ${dnLine} !py-1.5 text-xs">📋 資料（給 AI）</button><button onclick="qzShowRec()" class="${btn} ${dnLine} !py-1.5 text-xs">📊 測驗紀錄</button></div>`;
function qzPart(k) { if (QZ.part === k) return; qzStopAudio(); QZ.part = k; qzPrefSave(); if (typeof qaReset === 'function') qaReset(); QZ.st = 'setup'; qzRender(); qzTop(); }
function qzMixUi() {
  const pct = qzMixPct(), sum = QZ_MIX.reduce((a, m) => a + m[1], 0), same = a => { const t = qzLrm(100, a); return t.every((v, i) => v === pct[i]); };
  return `<div class="mt-4 text-sm"><div class="flex flex-wrap items-center gap-2"><span>抽題占比</span>${QZ_MIX_PRESETS.map(([nm, a]) => `<button onclick="qzMixPreset([${a}])" class="${dnSm} ${same(a) ? '!bg-indigo-600 !text-white !border-indigo-600' : ''}">${nm}</button>`).join('')}</div>
    <div class="flex flex-wrap items-center gap-3 mt-2 text-xs text-slate-600 dark:text-slate-300">${[['沒考過（新題）', 0], ['答錯過', 1], ['答對過（複習）', 2]].map(([nm, i]) => `<label class="flex items-center gap-1">${nm}<input type="number" min="0" max="100" value="${QZ_MIX[i][1]}" onchange="qzSetMix(${i},this.value)" class="w-14 rounded border border-slate-300 dark:border-slate-700 bg-transparent px-1.5 py-0.5 text-right"><span class="text-slate-400">→ ${pct[i]}%</span></label>`).join('')}</div>
    <p class="text-xs text-slate-400 mt-1">${sum === 100 ? '' : '三個數字加起來不是 100 也沒關係，會自動換算成 100%。'}某一類的題目不夠時，名額會依 沒考過 → 答錯過 → 答對過 補上。</p></div>`;
}
/* ===== 🧭 題型總覽（試測）=====
   從「🧭 題型總覽」進來：列出目前所有題型（單字／聽力／句子與搭配／文章測驗），每一種都可以點「試測」。
   試測＝用真實資料（先用目前這篇，沒有這種題就自動找別篇）出最多 3 題，可作答、可播音；QZ.demo＝true 期間不記錄（qzRecord／qzSaveSession／qaFinish 都不寫）。
   試測做完或按「離開」回到這一頁；「結束試測」回到一般測驗設定。新增題型時，到 QZ_CATS 補一列（kind 要和題目的 kind 文字一致）；沒補也不會漏，會出現在該段落最後面。 */
const QZ_CATS = [
  ['vocab', '🔤', '單字', [
    ['原文克漏字', '文章原句挖空，選出正確的字／片語'], ['原文字義', '文章原句裡的字，選出它在這裡的意思'],
    ['英文解釋 → 單字', '看英文解釋，選出是哪個字／片語'], ['中文 → 英文', '看中文意思，選出英文'],
    ['例句克漏字', '詳解例句挖空，選出正確的字'], ['詞形', '句子挖空，選出正確的詞形（時態、詞性變化）'],
    ['搭配詞', '填入空格，完成常用搭配'], ['非直覺搭配', '字面推不出來的搭配，選出真正的意思'],
    ['多義', '這個句子裡的字是哪一個意思'], ['多義配對', '同一個字的幾句例句，配上各自的意思（互動題）'], ['衍生字', '同一字族的衍生字'],
    ['近義字', '哪一個字和題目的字意思最接近'], ['易混淆', '易混淆字，句子填空'],
    ['反義字', '哪一個字和題目的字意思相反'], ['相關字', '相關字，句子填空'],
    ['字族分類', '把同一字族的字，依詞性分類（互動題）'], ['單字拼音', '聽發音、看詞性與中文，打出單字拼法'], ['同義改寫', '哪一句和題幹意思最接近（句子類詳解）'], ['介係詞', '句子挖空，選出正確的介係詞（abide ＿ the rules）']]],
  ['listen', '🎧', '聽力', [
    ['聽原文選字', '聽文章裡的一句話，選出這句有出現的單字'], ['聽詞形', '聽句子，選出句子裡用到的詞形'],
    ['聽音辨字', '聽單字，選出你聽到的拼法'], ['聽解釋選字', '聽英文解釋，選出它說的單字／片語'], ['聽搭配', '聽句子，選出句子裡用到的搭配']]],
  ['sent', '🗣️', '句子與搭配', [
    ['聽例句選中文', '聽句子，選出正確的中文意思'], ['看中文說英文', '看中文，用英文說出來（口說，需要麥克風；可按跳過）'], ['你說我念', '音檔只播一次、不顯示文字，跟著念（口說，需要麥克風；可按跳過）'],
    ['排列句子', '把單字排成正確的句子（互動題）'], ['搭配詞配對', '把英文搭配和中文意思配成對（互動題）']]]
];
const QZ_ART_MODES = [['a', 'A 文章克漏字', '整篇文章挖空，把球標填進空格'], ['b', 'B 口說挖空', '文章句子挖空，用口說補上（需要麥克風）'], ['c', 'C 跟讀', '逐句跟讀原文並評分（需要麥克風）']];
function qzDemoBar() {
  return QZ.demo && QZ.st !== 'cat' ? `<div class="mb-3 rounded-lg border border-violet-300 dark:border-violet-700 bg-violet-50 dark:bg-violet-950/40 px-3 py-2 text-xs flex flex-wrap items-center gap-2"><span class="font-semibold text-violet-700 dark:text-violet-300">🧭 試測模式：不記錄成績</span>${QZ.st !== 'cat' ? `<button onclick="qzCatOpen()" class="${dnSm}">回題型總覽</button>` : ''}<button onclick="qzCatClose()" class="${dnSm}">結束試測</button></div>` : '';
}
function qzCatGoHome() { // 試測可能跑到別篇的題目：回到一開始的那一篇
  const h = QZ.catHome, hx = h && find(h.w, h.d);
  if (hx) { QZ.x = hx; QZ.a = idOf(hx); cur.w = hx.week; cur.d = hx.day; } else if (QZ.x && !QZ.catHome) QZ.catHome = { w: QZ.x.week, d: QZ.x.day };
}
/* ===== 題型總覽：直接測驗（可選題數、記錄成績）=====
   每種題型一列：「測驗 N 題」（N 在上方選 3／5／10／20）。勾「記錄成績」（預設）＝正式測驗：每題照常寫進 toeicQuizV1（和單字測驗、單字小測驗同一份），
   這一回另存一筆到 toeicQuizDrillV1（{ id:'T|題型|時間', k:題型, a:文章, n, ok, t }，只留最近 300 筆），顯示在每個題型旁邊的「最近一次」；
   不寫整回紀錄（S|…），所以不會蓋掉文章的「最近一次／已通過」。不勾＝試測（QZ.demo，什麼都不記）。QZ.cat＝{ kind }：目前是題型總覽的正式測驗。
   這篇該題型不夠 N 題時，從別篇補（題目標「來自 w?d?」，q.srcA）；排序：沒考過 → 答錯過 → 答對過。 */
const QZ_CATP = { n: 5, rec: 1, wsrc: 'auto' }; // wsrc＝單字小測驗的題庫來源：auto（AI＋深入詳解題 ≥ 3 題就只考這些，否則考電腦題）／computer（只考電腦題）／ai（只考 AI 題＋深入詳解題） // 存在 qzCatPrefV1（只存在這台裝置）；詳解頁「這個字的題型總覽」的題數也用這個
try { const p = JSON.parse(localStorage.getItem('qzCatPrefV1') || '{}'); if (Number.isInteger(p.n) && p.n >= 1 && p.n <= 50) QZ_CATP.n = p.n; if (p.rec === 0) QZ_CATP.rec = 0; if (p.wsrc === 'computer' || p.wsrc === 'ai' || p.wsrc === 'auto') QZ_CATP.wsrc = p.wsrc; } catch (e) {}
const qzCatPrefSave = () => { try { localStorage.setItem('qzCatPrefV1', JSON.stringify(QZ_CATP)); } catch (e) {} };
const QZ_DRILL = 'toeicQuizDrillV1';
const qzDrillList = () => { try { const a = JSON.parse(localStorage.getItem(QZ_DRILL) || '[]'); return Array.isArray(a) ? a.filter(r => r && r.k) : []; } catch (e) { return []; } };
const qzDrillLast = kind => qzDrillList().filter(r => r.k === kind).sort((p, q) => q.t - p.t)[0] || null;
function qzDrillSave() {
  const c = QZ.cat, R = QZ.res; if (!c || !R.length) return;
  const t = Date.now(), L = qzDrillList(); L.push({ id: 'T|' + c.kind + '|' + t, k: c.kind, a: QZ.a, n: R.length, ok: R.filter(o => o.ok).length, t });
  try { localStorage.setItem(QZ_DRILL, JSON.stringify(L.sort((p, q) => q.t - p.t).slice(0, 300))); } catch (e) {}
}
function qzCatSetN(v) { v = Math.round(Number(v)); if (!(v >= 1)) return; QZ_CATP.n = Math.min(50, v); qzCatPrefSave(); if (QZ.st === 'cat') qzCatRender(); }
function qzCatSetRec(v) { QZ_CATP.rec = v ? 1 : 0; qzCatPrefSave(); if (QZ.st === 'cat') qzCatRender(); }
function qzCatOpen() {
  qzStopAudio(); try { if (typeof qaReset === 'function') qaReset(); } catch (e) {}
  qzCatGoHome(); QZ.demo = true; QZ.cat = null; QZ.wo = null; QZ.woK = null; QZ.part = 'word'; QZ.X = null; QZ.st = 'cat';
  render(); qzTop();
}
function qzCatClose() {
  qzStopAudio(); QZ.X = null; try { if (typeof qaReset === 'function') qaReset(); } catch (e) {}
  qzCatGoHome(); QZ.demo = false; QZ.cat = null; QZ.catHome = null; QZ.st = 'setup'; QZ.pool = null;
  render(); qzTop();
}
function qzCatPoolOf(x) { const c = QZ.catPool, n = QZ_ITEMS.length + ':' + (typeof extOff === 'function' ? [...extOff(x)].join() : ''); if (c && c.a === idOf(x) && c.n === n) return c.q; const q = qzBuild(x); QZ.catPool = { a: idOf(x), n, q }; return q; }
function qzCatRender() {
  const x = QZ.x; if (!x) { qzMain().innerHTML = '<p class="text-sm text-slate-500">找不到這一篇。</p>'; return; }
  qzReload(); const rm = qzRecMap(), N = QZ_CATP.n, rec = !!QZ_CATP.rec;
  const pool = qzCatPoolOf(x), cnt = {}, kSec = {}, ks = {}; pool.forEach(q => { cnt[q.kind] = (cnt[q.kind] || 0) + 1; kSec[q.kind] = q.sec; const g = ks[q.kind] || (ks[q.kind] = { never: 0, wrong: 0, right: 0 }); g[qzBucketOf(rm, q)]++; });
  const known = new Set(); QZ_CATS.forEach(c => c[3].forEach(k => known.add(k[0])));
  const rows = QZ.catRows = [];
  const li = (kind, desc, act) => {
    const i = rows.push({ kind, act }) - 1, n = act ? 0 : (cnt[kind] || 0), g = ks[kind], last = act ? null : qzDrillLast(kind);
    const stat = n ? `這篇 ${n} 題・✅ ${g.right}　❌ ${g.wrong}　⬜ ${g.never}` : '這篇沒有，會找別篇補';
    return `<li class="flex flex-wrap items-center gap-2 py-2 border-b border-slate-100 dark:border-slate-800 last:border-0"><div class="min-w-0 flex-1"><div class="text-sm font-semibold">${esc(kind)}${act ? '' : ` <span class="text-xs font-normal ${n ? 'text-slate-500' : 'text-amber-600 dark:text-amber-400'}">${stat}</span>`}</div><div class="text-xs text-slate-500">${esc(desc)}</div>${last ? `<div class="text-[0.6875rem] text-slate-400 mt-0.5">最近一次測驗 ${last.ok}/${last.n}（${new Date(last.t).toLocaleDateString('zh-TW')}）</div>` : ''}</div><button onclick="qzCatTry(${i})" class="${dnSm}">${act ? '試測' : (rec ? '測驗' : '試測') + ' ' + N + ' 題'}</button></li>`;
  };
  let total = 0;
  const secs = QZ_CATS.map(([sk, ic, nm, ks2]) => {
    const list = ks2.slice(); Object.keys(cnt).filter(k => !known.has(k) && kSec[k] === sk).forEach(k => list.push([k, 'AI 補寫或新增的題型']));
    total += list.length;
    return `<details open class="${card} p-4 mb-3"><summary class="cursor-pointer select-none font-bold">${ic} ${nm} <span class="text-xs font-normal text-slate-500">${list.length} 種題型</span></summary><ul class="mt-2">${list.map(([k, d]) => li(k, d)).join('')}</ul></details>`;
  }).join('');
  total += QZ_ART_MODES.length;
  const art = `<details open class="${card} p-4 mb-3"><summary class="cursor-pointer select-none font-bold">📖 文章測驗 <span class="text-xs font-normal text-slate-500">${QZ_ART_MODES.length} 種</span></summary><ul class="mt-2">${QZ_ART_MODES.map(([k, nm, d]) => li(nm, d, k)).join('')}</ul><p class="text-[0.6875rem] text-slate-400 mt-2">文章測驗會進到它自己的設定頁，按「開始」才出題；在這裡進去一律是試測，不記錄成績（要記錄請回「測驗設定」的文章測驗）。</p></details>`;
  const chips = [3, 5, 8, 10, 20].map(v => `<button onclick="qzCatSetN(${v})" class="${dnSm} ${N === v ? '!bg-indigo-600 !text-white !border-indigo-600' : ''}">${v}</button>`).join('') + `<span class="text-xs text-slate-400 ml-1">或自己輸入</span><input type="number" min="1" max="50" value="${N}" onchange="qzCatSetN(this.value)" class="w-16 rounded border border-slate-300 dark:border-slate-700 bg-transparent px-1.5 py-1 text-right text-sm">`;
  qzMain().innerHTML = qzHead(`${wdLab(x, '·')} ${x.tag || ''} ・ 題型總覽`, `<button onclick="qzCatClose()" class="nv nv-2">← 回測驗設定</button>`)
    + `<div class="${card} p-4 mb-3 text-sm"><p><b>🧭 題型總覽</b>：共 ${total} 種題型，分 4 類。選好題數，每一種題型都能直接測驗（可以作答、播音）。</p>
      <div class="flex flex-wrap items-center gap-2 mt-3"><span>每種題型出</span>${chips}<span>題</span></div>
      <label class="flex items-start gap-2 mt-3 cursor-pointer"><input type="checkbox" ${rec ? 'checked' : ''} onchange="qzCatSetRec(this.checked)" class="mt-1"><span>記錄成績<span class="block text-xs text-slate-400">勾選：每題成績寫進綜合測驗的紀錄（和單字測驗、單字小測驗同一份），這一回另記在題型旁邊的「最近一次測驗」，不影響文章的「最近一次／已通過」。不勾＝試測，什麼都不記。</span></span></label>
      <p class="text-xs text-slate-500 mt-3">這篇某種題型不夠題數時，會自動從別篇補（題目上會標「來自 w?d?」）；優先出沒考過的、答錯過的。口說題需要麥克風，也可以按「跳過」（跳過不計分）。</p>
      <p class="text-xs text-slate-500 mt-2"><b>和詳解頁「🧪 單字小測驗」的差別：</b>這裡是「固定一種題型」，題目來自很多不同的字；單字小測驗是「固定一個字」，各種題型（單字、聽力、句子與搭配）混在一起考。兩邊用同一個題庫、同一份紀錄，成績互通。詳解頁的小測驗卡片裡也有「🧭 這個字的題型總覽」，可以指定這個字的某一種題型來考。</p></div>` + secs + art;
}
function qzCatPick(qs, n, rm) { // 先沒考過、再答錯過、最後答對過；同一個字／同一句盡量不重複，不夠再補
  const rank = { never: 0, wrong: 1, right: 2 }, arr = qzShuf(qs), out = [], used = new Set();
  arr.forEach(q => { q.bucket = qzBucketOf(rm, q); });
  arr.sort((a, b) => rank[a.bucket] - rank[b.bucket]);
  arr.forEach(q => { const k = q.base || q.w || q.key; if (out.length < n && !used.has(k)) { used.add(k); out.push(q); } });
  arr.forEach(q => { if (out.length < n && !out.includes(q)) out.push(q); });
  return qzShuf(out);
}
function qzCatStart(kind) {
  const ax = QZ.x, N = QZ_CATP.n, rec = !!QZ_CATP.rec, hit = q => q.kind === kind; qzReload(); const rm = qzRecMap();
  let qs = qzCatPick(qzBuild(ax).filter(hit), N, rm);
  if (qs.length < N) {
    for (const a of qzShuf(typeof DATA !== 'undefined' ? DATA : [])) {
      if (qs.length >= N) break; if (!a || !a.passage || isLib(a) || idOf(a) === idOf(ax)) continue;
      const p = qzBuild(a).filter(hit); if (!p.length) continue;
      qzCatPick(p, N - qs.length, rm).forEach(q => { if (!q.srcA) q.srcA = idOf(a); qs.push(q); });
    }
  }
  if (!qs.length) { dnToast('每一篇都沒有這種題型的題目'); return; }
  if (qs.length < N) dnToast(`這種題型全部只有 ${qs.length} 題`);
  qzStopAudio(); QZ.catHome = QZ.catHome || { w: ax.week, d: ax.day };
  QZ.demo = !rec; QZ.cat = rec ? { kind } : null; QZ.wo = null; QZ.woK = null; QZ.part = 'word'; QZ.pool = null;
  QZ.qs = qs; QZ.i = 0; QZ.picked = null; QZ.res = []; QZ.X = null; QZ.skip = 0; QZ.t0 = Date.now(); QZ.st = 'run';
  render(); qzTop();
}
function qzCatTry(i) { const r = QZ.catRows && QZ.catRows[i]; if (!r) return; if (r.act) return qzCatArt(r.act); qzCatStart(r.kind); }
function qzCatAgain() { if (QZ.cat) qzCatStart(QZ.cat.kind); }
function qzCatArt(k) { // 文章測驗的試測：進它的設定頁，QZ.demo 維持開著（qaFinish 不寫紀錄）
  qzStopAudio(); QZ.demo = true; QZ.wo = null; QZ.part = 'art'; QZ.st = 'setup';
  if (typeof qaReset === 'function') qaReset(); if (typeof QA !== 'undefined') QA.mode = k;
  qzPrefSave(); render(); qzTop();
}

function qzSetup() {
  if (QZ.part === 'art' && typeof qaRender === 'function') return qaRender();
  const x = QZ.x; qzReload();
  if (!QZ.pool) QZ.pool = qzBuild(x);
  const rm = qzRecMap(), st = {}, pool = qzUse(QZ.pool), cnt = { all: QZ.pool.length, art: QZ.pool.filter(q => q.scope === 'art').length, ext: QZ.pool.filter(q => q.scope === 'ext').length }; QZ_SECS.forEach(([k]) => { st[k] = { never: 0, wrong: 0, right: 0 }; });
  pool.forEach(q => { st[q.sec][qzBucketOf(rm, q)]++; });
  const tot = k => st[k].never + st[k].wrong + st[k].right, on = QZ_SECS.filter(s => QZ.sec[s[0]]), avail = on.reduce((a, s) => a + tot(s[0]), 0), n = avail ? qzSelect(pool, QZ.sec, QZ.n).length : 0; // 試抽一次，算出實際會出幾題（有些題共用同一句，會互斥）
  const l = qzLast(QZ.a);
  qzMain().innerHTML = qzHead(`${wdLab(x, '·')} ${x.tag || ''}`) + qzTabs() + `<div class="${card} p-4 mb-4"><p class="text-sm font-bold mb-2">出題範圍</p><div class="flex flex-wrap gap-2">${QZ_SCOPES.map(([k, nm]) => `<button onclick="qzSetScope('${k}')" class="${dnSm} ${QZ.scope === k ? '!bg-indigo-600 !text-white !border-indigo-600' : ''}">${nm}（${cnt[k]}）</button>`).join('')}</div><p class="text-xs text-slate-400 mt-1.5 mb-4">${QZ_SCOPE_DESC[QZ.scope]}</p>${qzPrUi(x)}<p class="text-sm font-bold mb-2">測驗項目</p><div class="space-y-2">${QZ_SECS.map(([k, ic, nm]) => `<label class="flex items-start gap-3 rounded-lg border ${QZ.sec[k] ? 'border-indigo-400 bg-indigo-50/50 dark:bg-indigo-950/30' : 'border-slate-200 dark:border-slate-800'} p-3 cursor-pointer"><input type="checkbox" ${QZ.sec[k] ? 'checked' : ''} ${tot(k) ? '' : 'disabled'} onchange="qzToggle('${k}')" class="mt-1"><span class="flex-1"><b>${ic} ${nm}</b> <span class="text-xs text-slate-500">${tot(k) ? `題庫 ${tot(k)} 題：沒考過 ${st[k].never}・答錯過 ${st[k].wrong}・答對過 ${st[k].right}` : '這篇沒有可出的題'}</span><span class="block text-xs text-slate-400">${{ listen: '聽原文選字、聽詞形、聽音辨字、聽英文解釋選字、聽搭配（題幹只能聽，答完才顯示文字）', vocab: '英文解釋、中文、原文克漏字、原文字義、例句克漏字、詞形、搭配、多義、易混淆、近義、衍生字、字族分類、AI 補寫的重點／片語題', sent: '看中文說英文（口說，附 2–3 個提示字）、聽英文例句選中文（無字幕）、中文排列句子、搭配詞配對；口說題可以跳過（不計分）' }[k]}</span></span></label>`).join('')}</div>
    <div class="flex flex-wrap gap-2 mt-3"><button onclick="qzPreset('all')" class="${dnSm}">全部</button><button onclick="qzPreset('vocab')" class="${dnSm}">只考單字</button><button onclick="qzPreset('listen')" class="${dnSm}">只考聽力</button><button onclick="qzPreset('sent')" class="${dnSm}">只考句子與搭配</button></div>
    <label class="flex items-start gap-2 mt-3 text-sm cursor-pointer"><input type="checkbox" ${QZ.nomic ? 'checked' : ''} ${typeof qmSupported === 'function' && qmSupported() ? '' : 'disabled'} onchange="qzToggleMic()" class="mt-1"><span>🔇 不出口說題（安靜場合用）<span class="block text-xs text-slate-400">${typeof qmSupported === 'function' && qmSupported() ? '作答時遇到口說題也可以按「跳過」，跳過的不記錄、不計入成績；排列、配對、選擇題不需要麥克風。' : '這個瀏覽器不支援語音辨識，所以不會出口說題。'}</span></span></label>
    <div class="flex flex-wrap items-center gap-2 mt-4 text-sm"><span>題數</span>${[10, 15, 20].map(v => `<button onclick="qzSetN(${v})" class="${dnSm} ${QZ.n === v ? '!bg-indigo-600 !text-white !border-indigo-600' : ''}">${v}</button>`).join('')}<span class="text-xs text-slate-500">約 ${Math.max(1, Math.round(n * 0.7))} 分鐘</span></div>
    ${qzMixUi()}
    <p class="text-xs text-slate-500 mt-3 leading-relaxed">每個項目的題目：約 ${qzMixPct()[0]}% 沒考過的、${qzMixPct()[1]}% 答錯過的、${qzMixPct()[2]}% 答對過的；某一類不夠就依序補（沒考過 → 答錯過 → 最久沒考的答對題）。每個字這一回隨機問 1–3 題，再跳到別的字，相鄰題盡量不重複同一個字或題型。${l ? `<br>最近一次：${Math.round(l.ok / l.n * 100)}%（${l.ok}/${l.n}），${new Date(l.t).toLocaleString('zh-TW', { hour12: false })}` : ''}</p>
    <button onclick="qzStart()" ${avail ? '' : 'disabled'} class="${btn} ${dnPri} w-full mt-4 disabled:opacity-40">開始（${n} 題）</button></div>`;
}
/* ===== 資料頁：之後要請 AI 增修綜合測驗時，需要提供哪些檔案（按鈕＝下載檔案）＋給 AI 的說明（可下載或複製） ===== */
/* 注意：修改綜合測驗後，要同步檢查這份說明（QZ_AI_TEXT）和下面的 QZ_FILES 是否需要更新，才不會誤導下一位 AI */
/* ===== 詳解欄位 → 題型對照（daily.json 的 extra_vocab）=====
   用途：daily.json 會一直擴充。新增「文章」或「單字」不用改程式（題庫每次開測驗時即時組出）；只有出現「新欄位」「新 type」「新的 confusable.kind」才需要比對這張表。
   值的開頭「✗」＝目前沒有拿來出題（有的只顯示在解析）。在 console 執行 qzAudit() 會掃 DATA，列出：表裡沒有的欄位／type／kind，以及 ✗ 欄位各有幾筆資料。 */
const QZ_FIELDS = {
  word: {
    text: '單字本身（答案／題幹）', type: '分類', lemma: '題目鍵用原形（變化形與原形合併）', ipa: '解析顯示', pos: '中文→英文、解析', zh: '中文→英文、解析',
    en: '英文解釋→單字、聽解釋選字', note: '只顯示在詳解頁；可選：由 AI 補寫成題目（quiz_items.json，src＝note）', grammar_note: '程式不自動出題（會有多個合理答案）；答完在解析顯示 💡（qzWhyWord）。由 AI 補寫成題目，存在 quiz_items.json（src＝grammar_note）',
    forms: '詞形、聽詞形、字族分類（fc）、看中文說英文／排列句子的例句', collocations: '搭配詞、聽搭配、非直覺搭配（zh 含【非直覺】）、搭配詞配對（cm，≥3 組）、看中文說英文／排列句子的例句', examples: '例句克漏字、聽例句選中文、聽詞形、（出現屈折形時）詞形、看中文說英文（sv）、排列句子（sw）',
    confusable: '易混淆（句子填空）、聽音辨字（kind 含 sound／spell）、反義字（kind 含 antonym）；diff／usage 只顯示在解析；kind 為 meaning／root／zhsame 沒有專屬題型',
    similar: '近義字（example 也當 sv／sw 的例句）', family: '相關字（example 也當 sv／sw 的例句）', derived: '衍生字（link 只顯示在解析）、字族分類（fc）', pos_uses: '字族分類（fc）複選詞性的依據（主字多詞性）；其餘只顯示在詳解頁', senses: '多義、多義配對（≥2 筆）、原文字義（in_passage）',
    nw_done: '（網頁內部標記，不出題）', ex_done: '（網頁內部標記，不出題）', usages: '✗ 資料很少，用途待確認'
  },
  phrase: {
    text: '片語本身', type: '分類', zh: '中文→英文、解析', en: '英文解釋→單字、聽解釋選字', note: '只顯示在詳解頁；可選：由 AI 補寫成題目（src＝note）', pattern: '句型模板；由 AI 補寫成題目（quiz_items.json，src＝pattern）', grammar_note: '同 word.grammar_note（src＝grammar_note）',
    examples: '例句克漏字、聽例句選中文', similar: '近義字', confusable: '易混淆、反義字', nw_done: '（網頁內部標記，不出題）', ex_done: '（網頁內部標記，不出題）', en2: '✗ 資料很少，用途待確認'
  },
  sentence: {
    text: '同義改寫題的題幹', type: '分類', zh: '解析', paraphrase: '同義改寫（需 ≥1 筆）', note: '可選：由 AI 補寫成題目（src＝note）', chunks: '句型類：由 AI 補寫成題目（src＝sentence）', structure: '句型類（同 chunks）', grammar: '句型類（同 chunks）', pattern: '句型類（同 chunks）', examples: '✗', key_words: '句型類（同 chunks）'
  }
};
const QZ_CONF_KINDS = ['spell', 'sound', 'meaning', 'root', 'zhsame', 'antonym', 'related'];
function qzAudit() { // 掃 DATA 的 extra_vocab（不含單字庫）；回傳結果物件，並在 console 印出
  const R = { unknownTypes: {}, unknownFields: {}, unknownKinds: {}, unusedFields: {}, extras: 0 }, inc = (o, k) => { o[k] = (o[k] || 0) + 1; };
  (typeof DATA !== 'undefined' ? DATA : []).forEach(x => {
    if (!x || (typeof isLib === 'function' && isLib(x))) return;
    qzExtras(x).forEach(e => {
      if (!e) return; R.extras++; const t = e.type || 'word', F = QZ_FIELDS[t]; if (!F) { inc(R.unknownTypes, t); return; }
      Object.keys(e).forEach(k => {
        const v = e[k]; if (v == null || v === '' || (Array.isArray(v) && !v.length)) return;
        if (!(k in F)) inc(R.unknownFields, t + '.' + k); else if (String(F[k])[0] === '✗') inc(R.unusedFields, t + '.' + k);
      });
      qzArr(e.confusable).forEach(c => qzArr(c && c.kind).forEach(k => { if (!QZ_CONF_KINDS.includes(k)) inc(R.unknownKinds, k); }));
    });
  });
  console.log('[qzAudit] 詳解 ' + R.extras + ' 筆\n新 type（表裡沒有）：', R.unknownTypes, '\n新欄位（表裡沒有）：', R.unknownFields, '\n新 confusable.kind：', R.unknownKinds, '\n未出題的欄位（筆數）：', R.unusedFields);
  return R;
}
const QZ_AI_TEXT = [
  '【TOEIC Daily Coach — 綜合測驗（quiz.js）修改說明】',
  '我會一併提供：quiz.js、quizart.js、speak.js（B／C 與原文句子播放借用它的函式）、speechmatch.js（口說題的語音評分和同音字清單）、daily.js、notes.js、daily.html、timing.js，以及 daily.json 的一小段（某一篇有 extra_vocab 的文章）和「單字詳解 AI 提示檔」（說明每個詳解欄位的意思）。',
  '',
  '■ 單字測驗的項目（QZ_SECS）：🔤 單字、🎧 聽力（只用單字詳解內容出題，每題都有現成 mp3）、🗣️ 句子與搭配（sec＝sent；看中文說英文／聽例句選中文／排列句子／搭配詞配對，見下面「句子與搭配」那一條）。閱讀／文法的出題已移除；文章內容的出題改由「文章測驗」負責（見下一條）。',
  '■ 文章測驗（quizart.js，狀態物件 QA）：綜合測驗分「單字測驗」（quiz.js）與「文章測驗」（quizart.js）兩個分頁（QZ.part：word／art）；文章測驗再分 A／B／C 三種（QA.mode，存在 qzPrefV1）。A 文章克漏字：整篇文章（超過約 170 字依段落／句子分頁）隨機挖空單字／片語／詞形，來源是該篇 vocab＋extra_vocab，不足時補「別篇詳解的字剛好出現在這篇」；下方球標池＝答案＋約 50% 干擾字（取易混淆、詞形、同詞性，近義字不當干擾）；點空格→點球標填入，點已填的空格球標回池，交卷後逐空顯示對錯與詳解。B 口說挖空：整篇顯示，部分句子（一句最多一個空格）挖掉一個字或片語，點句子→🎤把整句念出來，語音辨識後用 speak.js 的 skCompare 逐字比對；空格題算對＝空格字念對且整句 ≥ 80%（SK_PASS）；有 💡 提示。C 跟讀：一次一句、隨機，🔊 用 skPlay 播 mp3 的那一句（最多 3 次）→🎤 跟讀→評分，可重念、可遮住文字。B、C 的句子清單用 speak.js 的 skBuild（和語音練習頁同一份）。選空格／選句子都依 沒考過 70／答錯（句子＝上次沒到 80）25／答對 5。紀錄與單字測驗同存 toeicQuizV1：A 空格鍵＝文章id|字|az|雜湊，B 空格鍵＝文章id|字|sb|雜湊，句子（B、C 共用）＝文章id|ss|句子雜湊（多存 p 最近分數、b 最佳分數）；一回總成績鍵＝A|文章id|時間（mode：az／sb／ss；不影響「✓ 已通過」）。B、C 的麥克風是 quizart.js 自己的小型辨識器（QM），不走 speak.js 的 SK 錄音流程；speak.js 的「常駐麥克風定時釋放」多了一個條件 !(qaNeedMic())，口說測驗進行中不放掉。借用 quiz.js 的 qzRecord／qzDistract／qzWhyWord／qzHead／qzTabs 等，所以 quizart.js 要在 quiz.js 之後載入，B／C 還需要 speak.js。',
  '■ 出題範圍（單字測驗設定頁最上方）：全部／📄 文章內／🔍 詳解延伸（QZ.scope，存在 qzPrefV1；舊版的「🎯 文章單字」已併入文章內，載入偏好時 word 會轉成 art）。依題目內容判斷（qzScopeOf）：q.art（建題時確認句子出自原文）或 q.aw（題目的字 q.w 有出現在 passage；qzBuild 用 qzArtWords 的 wk 集合設定，要先設 aw 再算 scope）任一成立＝文章內，其餘＝詳解延伸。原文題規則：答案的字（原形或同詞性詞形）要出現在 passage（qzArtWords）；句子只用原文（qzSents，用 timing.js 的 splitSentences，略過 To:／Subject: 標頭）；干擾選項只取原文的字或其中文（qzArtPick，不足時只出 3 個選項，不拿文章外的字補）。原文題型：原文克漏字、原文字義（詳解 senses 標 in_passage 的字）、聽原文選字（用 speak.js 的 skPlay 播原文那一句），以及原文字的英文解釋→單字、中文→英文、聽解釋選字。同一句原文一回只出一題（base）。文章裡的字的其他詳解題（詞形、搭配、非直覺搭配、易混淆、近義、反義、衍生字、相關字、例句克漏字、多義、聽例句、聽詞形、聽音辨字、聽搭配、AI 補寫題）也算文章內，但句子是詳解例句、干擾選項不限文章裡的字。不在文章裡的字的題、同義改寫等沒有對應單字的題算詳解延伸。範圍只影響抽題（qzScoped，先篩範圍再依紀錄分類）；作答紀錄的鍵不變，一回紀錄多存 scope（舊紀錄的 scope 可能是 word，顯示時當成文章內）。新增題型只要 q.w 設成詳解字的 lemma（qzKey(e.lemma || e.text)），就會自動依「字有沒有在文章裡」歸類。',
  '■ 單字測驗題庫：每次開測驗時，從該篇「當下」的資料（核心單字 + extra_vocab 詳解）即時產生；新增單字只要有詳解就自動進題庫。',
  '■ 單字測驗題型與題目鍵（key 後綴；key 不可改，改了舊紀錄會失效）：qzVocab＝英文解釋→單字(en)、中文→英文(zh)、例句克漏字(ex|)、詞形(fx|、fm|)、搭配詞(col|、vc)、多義(sn|)、衍生字(dv|)、近義字(sm|)、易混淆(cf|)、反義字(an|)、相關字(fa|)、非直覺搭配(ci|，collocations.zh 含【非直覺】；干擾選項只取別的字的搭配意思)、同義改寫(pp)；qzListen＝聽詞形(lf|)、聽音辨字(ld|)、聽解釋選字(le)、聽搭配(lc|)（聽例句選中文 lz| 也在 qzListen 產生，但 sec＝sent，q.lis＝1 代表題幹只能聽）；qzArtSent＝原文克漏字(pc|)、原文字義(ps|)、聽原文選字(pl|)。grammar_note 目前只在解析顯示 💡，不出題。',
  '■ 句子與搭配、字族分類（qzDrill；不是選擇題）：q.mode＝mc（預設，選擇題）／sv／rp／sp／mm／sw／cm／fc；qzRun 遇到非 mc 會交給 qzRunX。這些題沒有選項（opts＝[]、ans＝-1），正解文字放 q.ansT，作答中的狀態放 QZ.X，判完用 qzXFinish 記錄（口說題按「下一題」才記錄）。結果頁的錯題用 qzXAns 顯示。'+
  '例句來源 qzSentSrc：詳解的 examples、collocations、forms、senses、confusable、similar、family、derived 的 example（音檔後綴 _e／_c／_fx／_s／_cf／_sx／_mx／_dx）；同一句例句一回只出一題（base＝sn|句子雜湊，例句克漏字 ex|、聽詞形 lf|、聽例句選中文 lz|、sv、sw 共用）。'+
  'sv 看中文說英文（鍵 sv|句子雜湊，sec＝sent，4 個字以上的例句）：顯示中文＋2–3 個提示字（目標詞＋1–2 個內容字，依句中順序，qzHints）；🎤 用 quizart.js 的 QM（qmStart／qmStop）＋ qaScore（→ speechmatch.js 的 skScoreHeard／skCompare）；算對＝整句 ≥ qaPassS()（80）且目標詞念對（qzSvScore）；可重說，按「下一題」才記錄最後一次；可「跳過」＝不記錄、不計入成績；設定頁可勾「不出口說題」（QZ.nomic，存在 qzPrefV1），瀏覽器不支援語音辨識時自動不出（qzNoMic／qzUse）。quizart.js 的 qaNeedMic 會多問 qzNeedMic，口說題進行中 speak.js 不放掉常駐麥克風。'+
  'sw 中文排列句子（鍵 sw|句子雜湊，4–16 個字的例句；點球標排成句子，句尾標點固定；全部位置都對才算對）。cm 搭配詞配對（鍵 cm|雜湊；一個字的 collocations 依序每 3–5 組一題，少於 3 組不出；中文＝zh 去掉【非直覺】後面的註記，重複的中文不出；先點左邊英文再點右邊中文，全部配對正確才算對）。fc 字族分類（鍵 fc|雜湊，sec＝vocab；詞本身＋derived＋forms，3–6 個字、至少 2 種詞性，歸 n./v./adj./adv.，同拼法有多個詞性如 update n./v.，詞性取自主字 pos、derived／forms 的 pos 與 pos_uses；介面可複選，選的組合要和正解完全一樣才算對）。'+
  '這些題都以 q.w＝詳解字 lemma 歸類文章內／詳解延伸。',
  'mm 多義配對（鍵 字|mm|雜湊，sec＝vocab）：senses 中有 zh＋例句的 ≥2 筆才出（最多 5 句）；左＝例句、右＝英文解釋＋中文，另加本篇別的字的一個意思當干擾；全部配對正確才算對；畫面與 cm 共用 qzRunCm。',
  'rp 你說我念（鍵 字|rp|句子雜湊，sec＝sent，4–14 個字的例句）：音檔按鈕只能按一次，作答前不顯示文字；辨識到聲音就用 qzSvScore 判分並記錄（不能重念），沒辨識到可重錄；qzIsSpeak 與 sv 一起受「不出口說題」控制。sp 單字拼音（鍵 字|sp|雜湊，sec＝vocab）：自動播單字、可重播，顯示詞性與中文，打字作答，不分大小寫。',
  '■ 題型總覽（🧭，QZ.st＝cat，QZ_CATS 列出題型）：每種題型可「測驗 N 題」（N＝QZ_CATP.n：預設選項 3／5／8／10／20，也可輸入 1–50，存在 qzCatPrefV1）。勾「記錄成績」（預設）＝QZ.cat＝{ kind }、QZ.demo＝false：每題照常 qzRecord，結束時 qzDrillSave 另存一筆 T|題型|時間 到 toeicQuizDrillV1（顯示在題型旁邊的「最近一次測驗」），不呼叫 qzSaveSession；不勾＝試測（QZ.demo）。題型的題目先取這一篇，不夠 N 題再從別篇補（q.srcA）。詳解頁小測驗卡片裡的「🧭 這個字的題型總覽」（wqKindHtml／wqStartKind）是同一個概念，但固定一個字、指定一種題型（WQ.kind／QZ.woK），成績一樣只記每題。兩者和一般單字小測驗共用 qzBuild 題庫與 toeicQuizV1 紀錄。',
  '■ AI 補寫的題目（方案 B，qzCustom）：程式自動出題做不到的「重點說明／片語句型／句型類／重點說明」題，由 AI 寫成選擇題，存在獨立檔 quiz_items.json（不放在 daily.json；daily.js 的 boot 呼叫 qzLoadItems 讀入，檔案不存在也沒關係）。每題 {id, a, w, src, kind, stem, opts, ans, why}：a＝文章代號（w1d1）、w＝對應的詳解字（要等於 extra_vocab 的 text，文章內的範圍才抓得到）、src＝來源欄位（grammar_note／pattern／sentence／note，用來統計「這篇還有哪些沒出過題」）、kind＝題型標籤（重點／片語句型／句型／重點）、ans＝正解在 opts 的位置（從 0 算；網頁會自動打亂選項）；複選題的 ans 是陣列（如 [0,2]，至少留一個錯的選項），畫面標「複選」、按「檢查答案」後全部選對才算對。題目鍵＝文章id|字|qi|id，所以 id 不能改（改同一題請用同一個 id 覆蓋）。這些題和自動題混在同一個題池，歸在 🔤 單字，範圍依「w 這個字有沒有出現在文章裡」判斷：有＝📄 文章內，沒有＝🔍 詳解延伸。流程：本頁第 ③ 項「請 AI 補寫重點／片語題」複製提示詞（會排除已有題目的字，一批 5–20 個字）→ AI 回傳 w1d1_quiz.json → json_merge_合併JSON.py 選「綜合測驗題」合併進 quiz_items.json（會檢查格式，但無法檢查「答案是否唯一」）。',
  '■ 詳解欄位 → 題型對照在程式裡的 QZ_FIELDS。daily.json 會擴充：新增文章或單字不用改程式（每次開測驗即時組題）；只有出現新欄位、新 type、新 confusable.kind 才要處理。比對方法：我會給你最新的 daily.json（或一小段）和 quiz.js，請先對照 QZ_FIELDS 找出表裡沒有的欄位／type／kind（console 的 qzAudit() 也能列出），再決定哪些要出題；要出題就在 qzVocab／qzListen 加題型（維持 key 規則、選項要能唯一判斷答案），並同步更新 QZ_FIELDS、這份說明與 QZ_SCOPE_DESC。標 ✗ 的欄位是已知還沒出題的，不算遺漏。',
  '■ 練習進度篩選（設定頁「練習進度」，QZ.pr＝{ l, s }，存在 qzPrefV1.pr；qzPrFilter 掛在 qzUse）：可複選「聽力練習 ≥ 90%」「口說練習 ≥ 90%」，只考達標的字（兩個都勾＝交集）。資料來自 pron.js 的 prDetailPct（pl＝詳解頁 🔊 聽力總進度，pct＝🎙 口說總分），所以 pron.js 要載入；字清單用 wqWords。q.w 不是字的題（同義改寫）在篩選開啟時不出；題型總覽與單字小測驗不受影響。',
  '■ 選題：各項目預設依 70% 沒考過 / 25% 答錯過 / 5% 答對過（設定頁可調，預設值與四個快選在 QZ_MIX_DEF／QZ_MIX_PRESETS，存在 qzPrefV1.mix）；不足時依 沒考過→答錯→答對（最久沒考的先）補。每個字每回隨機 1–3 題再換字，相鄰題避免同字、同題型。題數可選 10/15/20（約 10 分鐘）。',
  '■ 記錄：localStorage「toeicQuizV1」（跨裝置雲端同步，key 以 toeic 開頭）；題目 key＝「文章id|單字|題型|hash」（原文題：pc 克漏字、ps 字義、pl 聽原文）；偏好在「qzPrefV1」（僅本機）。分頁下方的「📊 測驗紀錄」（qzShowRec／qzRecView，QZ.st＝rec）顯示這一篇或全部文章的成績摘要、最近 12 回趨勢、每一回明細與單字易錯字，再往下是「📚 題庫與作答」（qzBankView：這一篇或全部文章的每一題，分 🤖 AI 補寫（題目鍵含 |qi|）／⚙️ 程式出題，可依來源、狀態（未考／考過／最近答錯）、題型篩選，顯示次數、答對率與最近作答時間；上方三個統計的百分比＝通過題數（考過且最近一次答對）÷ 目前全部題數，另列考過比例與「考過的裡面通過幾 %」；全部文章要把每一篇的題庫即時組出來，約數秒，所以分批建立並顯示進度）；頁面底部的「⬇️ 下載全部紀錄」（qzDownRecs）才是把全部紀錄存成 JSON 檔（只有匯出，沒有匯入）。通過門檻 80%，通過後入口卡顯示「✓ 已通過」。一回成績＝有作答的題答對數 ÷ 作答題數；口說題跳過的不記錄、不計入，所以沒開麥克風也能通過。',
  '■ 音檔：用 notes.js 的 vplay(qid, text, suf, fallback)；檔案 audio/daily/vocab/<slug(text)><suf>.mp3。suf：_en 英文解釋；_e{i} 例句；_c{i} 搭配例句；_fx{i} 詞形例句；_s{i} 多義例句；_cf{i} 易混淆例句；_sx{i} 近義例句；_mx{i} 相關字例句；_dx{i} 衍生字例句；空字串＝單字本身。',
  '■ 接點：daily.js 的 qzEntry(x)（文章頁的便利貼按鈕）、render 的 V map 的 quiz、從文章頁開時畫在便利貼視窗 #qz-box（畫面一律用 qzMain() 寫入、qzTop() 捲到頂）、離開頁面時呼叫 qzStopAudio()；notes.js 的 dnUp 把 quiz 視為子頁（返回鍵）。',
  '■ 改檔注意：原檔是 CRLF 換行（notes.js 有 12 行是 LF），請保留原換行，不要整檔轉換；請直接回傳「完整檔案」供我覆蓋。介面為繁體中文、Tailwind、純前端靜態網站。',
  '■ 選項中文：答完題後，單字測驗每個英文選項下方顯示中文（qzOptZh；字典 qzZhDict 從 DATA 的 vocab／extra_vocab 的 text、forms、derived、family、similar、confusable、collocations 與例句自動收集，查不到就不顯示）。',
  '■ ⚑ 回報這題（quiz.js 的 qzRepHtml／qzRepGo／qzReviseLines）：選擇題（mc）答完後，解析區和結果頁的錯題卡有「⚑ 題目有問題？」預設收合，點開有四個快速理由（多個選項都對／答案有誤／題幹不通順／解析有誤）和一個自己輸入的欄位（其他問題），按下去開 notes.js 的 dnOpenReport 視窗（kind＝quiz），不另存一份：回報存在 S.reports，和「⚑ 回報彙整」同一份（有狀態、可匯出匯入）。snap＝{ q, opts, ans, sel, why, w（q.w，詳解字的 key）, key（題目鍵）, src（ai＝AI 補寫題、auto＝程式自動題）, kind }；ref＝AI 補寫題填 quiz_items.json 的 id，自動題填題目鍵。sv／sw／cm／fc 沒有回報鈕。詳解頁「重整提示詞」（notes.js dnRevisePrompt）會呼叫 qzReviseLines(C)，附上這個字現有的 AI 補寫題和還沒處理的題目回報；AI 若發現題目要修，另外輸出 w?d?_quiz.json（id 不變，json_merge_合併JSON.py「綜合測驗題」合併，同 id 覆蓋）。src＝auto 的回報要改程式或詳解資料，不是改 quiz_items.json。',
  '■ 給 AI 的資料：「📋 資料（給 AI）」頁的檔案清單有「題目回報」（qzFileData 的 reports：待處理的 kind＝quiz 回報）與 quiz_items.json；詳解頁回報視窗的「⬇ 這個字的測驗題」（qzWordQuizDl）下載這個字的 AI 補寫題＋待處理回報。',
  '■ 干擾選項規則：「英文解釋→單字」「中文→英文」（qzVocab 的 en／zh）的干擾選項優先取易混淆（confusable），不取 similar、family（它們放進英文解釋也說得通，會變成兩個答案；qzDistract 的 ban 參數）。易混淆的句子填空（cf|）也一樣：kind 含 meaning（義近）的易混淆字不當干擾選項，只留 sound／spell／root／antonym 等句意會明顯不通的字。',
  '■ 維護提醒（給接手的 AI）：每次更新綜合測驗後，請一併檢查本頁「資料（給 AI）」的內容是否還正確——這份說明（QZ_AI_TEXT）和「需要提供的檔案」清單（QZ_FILES）——有變動就在同一次修改裡更新，並在回覆中告訴我改了哪些，這樣下一位 AI 拿到的資料才不會過時。'
].join('\n');
const QZ_FILES = [
  ['quiz.js', '綜合測驗全部的出題、選題、記錄和畫面邏輯都在這裡，大部分修改只動這個檔。', 1, ['quiz.js']],
  ['quizart.js', '綜合測驗「文章測驗」（A 文章克漏字、B 口說挖空、C 跟讀）的出題、畫面、記錄、麥克風都在這裡；會借用 quiz.js 和 speak.js 的函式。單字測驗的口說題（sv）也借用這裡的麥克風辨識器 QM、qaScore、qaResH、qaPassS。', 1, ['quizart.js']],
  ['speak.js', '文章測驗 B／C 借用它的句子清單（skBuild）、原音播放（skPlay）；另有一處小改動：常駐麥克風定時釋放要放行口說測驗（qaNeedMic）。', 1, ['speak.js']],
  ['speechmatch.js', '語音評分的唯一入口（skScoreHeard／skCompare／skEq：逐字比對、同音字、所有格、縮寫、數字、整點時間、多候選取最高分）。口說題的評分規則都在這裡；文章語音練習、單字念讀、單字練習頁共用同一份。', 1, ['speechmatch.js']],
  ['daily.js', '綜合測驗有三個地方接在這裡：入口卡片（qzEntry）、頁面登記（quiz）、離開頁面時停止播放。', 1, ['daily.js']],
  ['notes.js', '裡面有 quiz.js 用到的 vplay（播 mp3）、dnKey、dnExtraOf 等函式，還有返回鍵對 quiz 頁的處理；題目回報用它的 dnOpenReport／S.reports（回報彙整），重整提示詞 dnRevisePrompt 會附上測驗題（qzReviseLines）。', 1, ['notes.js']],
  ['daily.html', '要看 quiz.js 的載入順序。', 1, ['daily.html']],
  ['timing.js', '「文章內」的原文題用它的 splitSentences 切句子（和 timing 的切法一致，才能播到 mp3 的同一句）。', 1, ['timing.js']],
  ['daily.json 的一小段', '只貼一篇有 extra_vocab 的文章（例如 W1D1）即可，整個檔案太大不需要。內容是目前這一篇（extra_vocab 只取前 5 筆）。', 1, 'json'],
  ['單字詳解 AI 提示檔', '說明每個詳解欄位的意思，AI 才知道能出哪些題型。內容是目前這一篇第 1 個核心單字的提示詞（含完整欄位規則）。', 1, 'prompt'],
  ['題目回報', '回報彙整裡 kind＝quiz、還沒處理（待處理／處理中）的題目回報，附當時的題幹、選項、正解、你選的答案（匯出自這個瀏覽器的 S.reports）。要請 AI 修題目、或查「為什麼這題有歧義」時一起給。沒有回報時不能下載。', 1, 'reports'],
  ['quiz_items.json', 'AI 補寫的重點／片語選擇題（方案 B）。回報指向 AI 補寫題（src＝ai）、或要改它的出題與格式時需要；檔案可能很大，可以只貼一小段（回報裡那幾題的 id 附近）。', 1, ['quiz_items.json']],
  ['json_merge_合併JSON.py', '合併工具（「綜合測驗題」會依 id 覆蓋 quiz_items.json 的舊題）。要改合併規則或檢查時才需要。', 0, ['json_merge_合併JSON.py']],
  ['pron.js', '詳解頁的「發音練習」；只有改 B／C 的麥克風流程、想參考它時才需要。', 0, ['pron.js']],
  ['audio.js', '只有要改音檔命名時才需要。', 0, ['audio.js']]
];
function qzShowInfo() { QZ.st = 'info'; qzInfo(); qzTop(); }
function qzInfoBack() { QZ.st = 'setup'; qzSetup(); }
function qzInfo() {
  const back = `<button onclick="qzInfoBack()" class="nv nv-2">← 返回</button>`;
  qzMain().innerHTML = qzHead('要請 AI 增修綜合測驗時，請提供這些資料', back)
    + `<div class="${card} p-4 mb-4"><p class="text-sm font-bold mb-2">① 需要提供的檔案</p><ul class="space-y-2 text-sm">${QZ_FILES.map((f, i) => `<li class="flex items-start gap-2"><span class="shrink-0">${f[2] ? '✅' : '➕'}</span><span class="flex-1 min-w-0"><b>${esc(f[0])}</b>${f[2] ? '' : ' <span class="text-xs text-slate-400">（視需求）</span>'}<br><span class="text-xs text-slate-500">${esc(f[1])}</span></span><button onclick="qzDownFile(this,${i})" class="${btn} ${dnLine} !py-1 !px-2 text-xs shrink-0">⬇️ 下載</button></li>`).join('')}</ul></div>`
    + `<div class="${card} p-4 mb-4"><div class="flex items-center justify-between gap-2 mb-2"><p class="text-sm font-bold">② 給 AI 的說明</p><div class="flex gap-2 shrink-0"><button onclick="qzDownInfo(this)" class="${btn} ${dnPri}">⬇️ 下載</button><button onclick="qzCopyInfo(this)" class="${btn} ${dnLine}">📋 複製</button></div></div><textarea id="qzAiText" readonly rows="14" class="w-full text-xs leading-relaxed rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent p-2" onclick="this.select()">${esc(QZ_AI_TEXT)}</textarea><p class="text-xs text-slate-500 mt-2">把這份說明和①下載的檔案一起附給 AI 即可。</p></div>`
    + qzGenCard();
}
/* ===== ③ 請 AI 補寫重點／片語選擇題（方案 B）：提示詞產生器 ===== */
const QZ_GEN_SRC = [['grammar_note', '重點說明（發音、用法、搭配、文法…）', '文法', 'g'], ['pattern', '片語句型', '片語句型', 'p'], ['sentence', '句型類（意群、句型、文法重點、重點字）', '句型', 's'], ['note', '說明（可選，量大）', '重點', 'n']];
const qzSlug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28) || 'x';
function qzGenText(e, k) { // 這筆詳解在來源 k 的內容（沒有就回 ''）
  const t = e.type || 'word', s = v => String(v || '').trim();
  if (k === 'grammar_note') return t === 'sentence' ? '' : s(e.grammar_note);
  if (k === 'pattern') return t === 'phrase' ? s(e.pattern) : '';
  if (k === 'note') return s(e.note);
  if (k === 'sentence') {
    if (t !== 'sentence') return '';
    const g = qzArr(e.grammar).map(o => o && o.point ? `・${o.point}：${o.explain || ''}` : '').filter(Boolean), c = qzArr(e.chunks).map(o => o && o.en).filter(Boolean), kw = qzArr(e.key_words).map(o => o && o.w).filter(Boolean);
    return [e.pattern ? '句型：' + e.pattern : '', e.structure ? '結構：' + e.structure : '', g.length ? '文法重點：\n' + g.join('\n') : '', c.length ? '意群：' + c.join(' / ') : '', kw.length ? '重點字：' + kw.join('、') : ''].filter(Boolean).join('\n');
  }
  return '';
}
function qzGenPlan(x) { // 這一篇：各來源共有幾個、已經有題目幾個；這一批要出的字（依文章裡的順序、排除已有題目的）
  const aid = idOf(x), have = new Set(QZ_ITEMS.filter(it => it && it.a === aid).map(it => qzKey(it.w || '') + '|' + (it.src || ''))), rows = [], stat = {};
  QZ_GEN_SRC.forEach(([k]) => { stat[k] = { all: 0, done: 0 }; });
  qzExtras(x).forEach(e => {
    if (!e || !e.text) return;
    const srcs = [];
    QZ_GEN_SRC.forEach(([k, nm, kind, code]) => {
      const txt = qzGenText(e, k); if (!txt) return; stat[k].all++;
      if (have.has(qzKey(e.text) + '|' + k)) { stat[k].done++; return; }
      if (QZ_GEN.src[k]) srcs.push({ k, kind, txt, id: `${aid}-${e.type === 'sentence' ? 's' + qzH(e.text) : qzSlug(e.text)}-${code}-1` });
    });
    if (srcs.length) rows.push({ e, srcs });
  });
  return { aid, rows, stat };
}
function qzGenPrompt(x) {
  const P = qzGenPlan(x), pick = P.rows.slice(0, QZ_GEN.n), aid = P.aid; if (!pick.length) return '';
  const nq = pick.reduce((a, r) => a + r.srcs.length, 0), mine = QZ_ITEMS.filter(it => it && it.a === aid), L = [];
  L.push(`你是 TOEIC 英語教材編輯。請替文章 ${aid} 下面列出的詳解項目，寫「重點說明／片語句型」選擇題。這些題目會和程式自動出的單字題混在同一個題庫（程式自動出題做不到這類題，因為要判斷哪個選項「也說得通」）。`, '');
  L.push('【出題規則】',
    '1. 每個項目的每個「src」寫 1 題；id、w、src、kind 請照下面的標示原樣填入，不要改。',
    '2. 每題 4 個選項，單選題只有 1 個正確。選項順序網頁會自動打亂，ans 是正確選項在 opts 裡的位置（從 0 算），放哪個位置都可以。' + QZ_CASE_RULE + QZ_MULTI_RULE,
    '3. 考的是 src 內容裡最值得考的重點（用法、搭配、文法、語域、考點等，依內容決定，不要硬套成文法題），不是單字的中文意思（單字意思程式已經會考）。發音、拼字、記法類的重點，能出成答案唯一的筆試題才出，否則列在 skipped。',
    '4. 題幹是自然的多益風格英文句子（商務或日常情境），要考的地方用 ______ 挖空；不要直接抄文章原句。句型類（sentence）可以出理解題（例如問「省略了什麼」），題幹不需要空格。',
    '5. 干擾選項要在文法或用法上「確實錯誤」（常見學習者錯誤：複數或詞形、介系詞、冠詞、詞序、詞性），不可以是放進句子也說得通的近義字或另一種合理寫法。',
    '6. 想不出能保證正解明確的題目，就不要硬寫，改列在 skipped（寫 w、src、reason）。',
    '7. why：繁體中文，1–2 句，說明規則，以及其他選項為什麼錯。', '');
  L.push('【文章（只供參考情境）】', String(x.passage || '').trim(), '');
  L.push(`【這一批要出題的項目：${pick.length} 個字，共 ${nq} 題】`);
  pick.forEach((r, i) => {
    const e = r.e, ex = qzArr(e.examples)[0];
    L.push(`${i + 1}. w＝${JSON.stringify(e.text)}｜${e.type || 'word'}${e.pos ? ' ' + e.pos : ''}${e.zh ? '｜' + e.zh : ''}`);
    if (e.en) L.push('   英文解釋：' + e.en);
    if (ex && ex.en) L.push('   詳解例句：' + ex.en);
    r.srcs.forEach(s => { L.push(`   ▸ src＝${s.k}｜kind＝${s.kind}｜id＝${s.id}`); L.push('     ' + s.txt.replace(/\n/g, '\n     ')); });
  });
  L.push('');
  if (mine.length) { L.push(`【這一篇已經有的題目（${mine.length} 題；新題的題幹與考法請避免重複）】`); mine.slice(-60).forEach(it => L.push(`- ${it.id}｜${it.w}｜${String(it.stem).slice(0, 70)}`)); L.push(''); }
  L.push('【輸出】',
    '・只輸出 JSON，放在單一 json 程式碼區塊內，區塊外不加任何說明文字。',
    `・格式：{"a":"${aid}","quiz_items":[{"id":"…","a":"${aid}","w":"…","src":"grammar_note","kind":"文法","stem":"…","opts":["…","…","…","…"],"ans":0,"why":"…"}],"skipped":[{"w":"…","src":"…","reason":"…"}]}`,
    '・w 要和上面標示的完全一樣（含大小寫與標點）；沒有 skipped 就給空陣列。不要輸出整份資料。',
    `・存成 ${aid}_quiz.json，放在 daily.json 同資料夾，再用 json_merge_合併JSON.py（選「綜合測驗題」）合併。`);
  return L.join('\n');
}
function qzGenCard() {
  const x = QZ.x, P = qzGenPlan(x), txt = qzGenPrompt(x), nm = k => QZ_GEN_SRC.find(s => s[0] === k)[1];
  const total = QZ_GEN_SRC.reduce((a, [k]) => a + P.stat[k].all, 0), done = QZ_GEN_SRC.reduce((a, [k]) => a + P.stat[k].done, 0);
  return `<div class="${card} p-4 mb-4"><p class="text-sm font-bold mb-1">③ 請 AI 補寫重點／片語題</p><p class="text-xs text-slate-500 mb-3 leading-relaxed">程式自動出不好的題目（重點說明、片語句型、句型類、重點說明），請 AI 寫成選擇題，存進 quiz_items.json，和自動題混在同一個題庫。已經有題目的字會自動排除。${QZ_ITEMS.length ? `目前題庫共 ${QZ_ITEMS.length} 題。` : '目前還沒有 quiz_items.json（或讀不到），合併第一批後才會出現。'}</p>
    <div class="space-y-1.5 mb-3">${QZ_GEN_SRC.map(([k, n2]) => `<label class="flex items-center gap-2 text-sm cursor-pointer"><input type="checkbox" ${QZ_GEN.src[k] ? 'checked' : ''} onchange="qzGenToggle('${k}')"><span class="flex-1">${esc(n2)}</span><span class="text-xs text-slate-500">這篇已出題 ${P.stat[k].done} / ${P.stat[k].all}</span></label>`).join('')}</div>
    <div class="flex flex-wrap items-center gap-2 mb-3 text-sm"><span>這一批</span>${[5, 10, 15, 20].map(v => `<button onclick="qzGenN(${v})" class="${dnSm} ${QZ_GEN.n === v ? '!bg-indigo-600 !text-white !border-indigo-600' : ''}">${v}</button>`).join('')}<span>個字（一批太多，AI 的題目品質會下降）</span></div>
    ${txt ? `<div class="flex flex-wrap items-center justify-between gap-2 mb-2"><p class="text-xs text-slate-500">這一批：${txt.match(/這一批要出題的項目：(\d+) 個字，共 (\d+) 題/).slice(1).join(' 個字，共 ')} 題；存檔檔名 <b>${esc(P.aid)}_quiz.json</b></p><div class="flex gap-2 shrink-0"><button onclick="qzGenDown(this)" class="${btn} ${dnPri}">⬇️ 下載</button><button onclick="qzGenCopy(this)" class="${btn} ${dnLine}">📋 複製提示詞</button></div></div><textarea id="qzGenText" readonly rows="8" class="w-full text-xs leading-relaxed rounded-lg border border-slate-200 dark:border-slate-800 bg-transparent p-2" onclick="this.select()">${esc(txt)}</textarea>`
      : `<p class="text-sm ${total && done >= total ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}">${total ? (QZ_GEN_SRC.some(([k]) => QZ_GEN.src[k] && P.stat[k].all) ? '勾選的項目這一篇都已經有題目了 🎉' : '勾選的項目這一篇沒有內容，換勾別的看看。') : '這一篇沒有可以出題的內容。'}</p>`}
    <p class="text-xs text-slate-500 mt-3 leading-relaxed">AI 回傳後：存成 ${esc(P.aid)}_quiz.json → 放進 daily.json 同資料夾 → 執行 json_merge_合併JSON.py 選「綜合測驗題」→ 重新整理網頁。程式只能檢查格式，檢查不了「答案是不是唯一」，合併前請自己抽看幾題。</p></div>`;
}
function qzGenToggle(k) { QZ_GEN.src[k] = QZ_GEN.src[k] ? 0 : 1; qzPrefSave(); qzInfo(); }
function qzGenN(v) { QZ_GEN.n = v; qzPrefSave(); qzInfo(); }
function qzGenDown(b) { const t = qzGenPrompt(QZ.x); if (!t) return; qzSave(`${idOf(QZ.x)}_出題提示詞.txt`, qzTextBlob(t)); qzSay1(b, '✓ 已下載'); }
function qzGenCopy(b) {
  const ta = document.getElementById('qzGenText'); if (!ta) return;
  const ok = () => qzSay1(b, '✓ 已複製'), fb = () => { ta.select(); try { document.execCommand('copy'); ok(); } catch (e) { dnToast('請手動長按選取複製'); } };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ta.value).then(ok, fb); else fb();
}
function qzJsonSample() { // daily.json 的一小段：目前這一篇，extra_vocab 只留前 5 筆
  const x = QZ.x; if (!x) return '';
  const o = {}; Object.keys(x).forEach(k => { if (k[0] !== '_') o[k] = x[k]; });
  const ev = Array.isArray(o.extra_vocab) ? o.extra_vocab : [], n = ev.length; o.extra_vocab = ev.slice(0, 5);
  return `【daily.json 的一小段：${idOf(x)}（extra_vocab 共 ${n} 筆，這裡只附前 ${o.extra_vocab.length} 筆）】\n` + JSON.stringify(o, null, 2);
}
function qzSave(name, blob) { // 下載成檔案
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
const qzTextBlob = t => new Blob([t], { type: 'text/plain;charset=utf-8' });
async function qzFileData(f) { // → { name, blob }；程式檔原封不動下載（保留原本的換行與內容）
  const id = QZ.x ? idOf(QZ.x) : '';
  if (f === 'reports') { const rs = (typeof dnReports === 'function' ? dnReports() : []).filter(r => r.kind === 'quiz' && (r.status === 'open' || r.status === 'fixing')); return rs.length ? { name: `題目回報_${id || 'all'}.json`, blob: new Blob([JSON.stringify({ app: 'toeic-daily-reports', v: 1, kind: 'quiz', reports: rs }, null, 2)], { type: 'application/json' }) } : null; }
  if (f === 'json') { const t = qzJsonSample(); return t ? { name: `daily.json片段_${id}.txt`, blob: qzTextBlob(t) } : null; }
  if (f === 'prompt') { const x = QZ.x, v = x && (x.vocab || [])[0], t = v ? dnTempPrompt(id, [v]) : ''; return t ? { name: `單字詳解AI提示_${id}.txt`, blob: qzTextBlob(t) } : null; }
  const r = await fetch(f[0], { cache: 'no-store' }); if (!r.ok) throw new Error(f[0]);
  return { name: f[0], blob: new Blob([await r.arrayBuffer()], { type: 'application/octet-stream' }) };
}
const qzSay1 = (b, s) => { const o = b.dataset.o || b.textContent; b.dataset.o = o; b.textContent = s; clearTimeout(b._t); b._t = setTimeout(() => { b.textContent = o; }, 1500); };
async function qzDownFile(b, i) {
  try {
    const d = await qzFileData(QZ_FILES[i][3]);
    if (!d) { dnToast('這一篇沒有可下載的內容'); return; }
    qzSave(d.name, d.blob); qzSay1(b, '✓ 已下載');
  } catch (e) { dnToast('讀不到檔案：' + (e && e.message || e) + '（請用 https 或 localhost 開啟，不要直接開檔案）'); }
}
/* ===== 📊 測驗紀錄頁（原本的「下載測驗紀錄」改成點進來看；下載按鈕移到頁面底部）===== */
const QZ_REC = { scope: 'this', f: 'all', more: false, sec: 'all', src: 'all', st: 'all', scp: 'all', kind: '', lim: 40, open: {}, glim: {} }; // open＝各個可收闔區塊的展開狀態（id → true／false）；glim＝題庫每一組目前顯示幾題
const QZ_KINDS = { S: ['🔤', '單字測驗'], az: ['📖', '克漏字'], sb: ['🎤', '口說挖空'], ss: ['🗣️', '跟讀'] };
const qzKindOf = r => String(r.id).startsWith('S|') ? 'S' : (r.mode || 'az');
const qzArtName = a => String(a).replace(/^w(\d+)d8-(\d+)$/i, (m, w, n) => wdLab({ week: +w, day: 7 + Number(n) })).replace(/^w(\d+)d(\d+)$/i, 'W$1·D$2');
const qzPcTx = p => p >= 80 ? 'text-emerald-600 dark:text-emerald-400' : p >= 60 ? 'text-amber-600 dark:text-amber-400' : 'text-rose-600 dark:text-rose-400';
const qzPcBg = p => p >= 80 ? 'bg-emerald-500' : p >= 60 ? 'bg-amber-500' : 'bg-rose-500';
const qzDate = t => new Date(t).toLocaleString('zh-TW', { hour12: false, month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
function qzSessions(aid) { // 每一「回」的成績（S| 單字測驗、A| 文章測驗），新的在前；aid 省略＝全部文章
  return qzReload().filter(r => r && /^[SA]\|/.test(String(r.id)) && r.n > 0 && (!aid || r.a === aid))
    .map(r => Object.assign({}, r, { kind: qzKindOf(r) })).sort((p, q) => q.t - p.t);
}
function qzWordStats(aid) { // 把「面向」紀錄（文章id|字|題型|雜湊）依「字」合併
  const m = new Map();
  qzRecs().forEach(r => {
    if (!r || !r.id || /^[SA]\|/.test(String(r.id))) return;
    const p = String(r.id).split('|'); if (p.length < 4 || (aid && p[0] !== aid)) return; // 句子紀錄（文章id|ss|雜湊）只有 3 段，不算字
    const k = p[0] + '|' + p[1]; let o = m.get(k); if (!o) { o = { a: p[0], w: p[1], n: 0, ok: 0, bad: 0 }; m.set(k, o); }
    o.n += r.n || 0; o.ok += r.ok || 0; if (r.last === 0) o.bad++;
  });
  return [...m.values()];
}
/* 「這頁在看什麼」說明（預設收起）：測驗紀錄頁目前規劃的內容 */
function qzRecHelp() {
  return qzDet('help', '<b class="text-sm">ℹ️ 這一頁規劃了哪些內容？</b><span class="text-xs text-slate-500 ml-2">點開看說明</span>', () => `<div class="text-sm leading-relaxed space-y-2 text-slate-600 dark:text-slate-300">
    <p><b>📚 題庫的「項目」</b>：🔤 單字／🎧 聽力／🗣️ 句子與搭配，選了之後上面三個統計和下面的清單都只算那個項目。<b>最上面的選項</b>：「這一篇／全部文章」切換範圍；「全部類型／🔤 單字測驗／📖 克漏字／🎤 口說挖空／🗣️ 跟讀」只影響下面的「成績」區塊。</p>
    <p><b>📊 成績總覽</b>：四種測驗各自最近一次的分數、最佳分數、考過幾回，加上最近 12 回的長條趨勢（虛線 ${Math.round(QZ_PASS * 100)}% ＝ 通過門檻）。</p>
    <p><b>🕘 每一回的成績</b>：每考一回一筆（每篇每種最多留 30 回），顯示分數、日期、單字／聽力／句子與搭配各對幾題、當時選的出題範圍。</p>
    <p><b>🔤 單字掌握度</b>：把作答紀錄依「字」合併，列出答錯過或正確率偏低的字（最多 10 個），標「待加強」。</p>
    <p><b>📚 題庫與作答</b>：目前這一篇（或全部文章）的每一題，和你考過沒有、次數、答對率。分成兩邊看：</p>
    <ul class="list-disc pl-5 space-y-1">
      <li><b>📄 文章內</b>：題目的字有出現在文章裡，題型不限。包含原文題（原文克漏字、原文字義、聽原文選字、英文解釋→單字、中文→英文、聽解釋選字），也包含這些字的詳解題（詞形、搭配、易混淆、近義／反義、衍生字、相關字、例句克漏字、多義、聽例句、聽搭配、字族分類、看中文說英文、排列句子、搭配詞配對、AI 補寫題）。詳解題的句子是詳解例句，不一定是原文。</li>
      <li><b>🔍 詳解延伸</b>：不在文章裡的字的詳解題，以及同義改寫等沒有對應單字的題。</li>
    </ul>
    <p>每一邊再依「題型」分組，全部預設收起，點開才會列出題目（題幹＋正解）。狀態：<b>未考</b>（灰）、<b>通過</b>＝最近一次作答是對的（綠）、<b>最近答錯</b>＝考過但最近一次錯（黃）。</p>
    <p class="text-xs text-slate-400">測驗設定頁的「出題範圍」用同一套分法：全部／📄 文章內／🔍 詳解延伸。</p>
  </div>`, false);
}
/* ===== 可收闔區塊（<details>）：展開狀態存在 QZ_REC.open；內容用函式延後組（沒展開的不組，題庫很大時才不會卡）===== */
const QZ_G = {};
let QZ_DET_CSS = false;
function qzDet(id, head, body, def, cls) {
  if (!QZ_DET_CSS) { QZ_DET_CSS = true; const st = document.createElement('style'); st.textContent = 'details.qzd>summary{list-style:none;cursor:pointer}details.qzd>summary::-webkit-details-marker{display:none}details.qzd>summary .qzch{display:inline-block;transition:transform .15s;color:#94a3b8}details.qzd[open]>summary .qzch{transform:rotate(90deg)}'; document.head.appendChild(st); }
  QZ_G[id] = body; const open = id in QZ_REC.open ? QZ_REC.open[id] : !!def;
  return `<details class="qzd ${cls == null ? card + ' p-4 mb-4' : cls}" data-g="${esc(id)}" ${open ? 'open' : ''} ontoggle="qzGTog(this)"><summary class="flex items-center gap-2 select-none"><span class="qzch">▶</span><span class="flex-1 min-w-0">${head}</span></summary><div class="qzgb mt-3" ${open ? 'data-f="1"' : ''}>${open ? body() : ''}</div></details>`;
}
function qzGTog(d) {
  const id = d.dataset.g; QZ_REC.open[id] = d.open; const b = d.querySelector(':scope > .qzgb');
  if (d.open && b && !b.dataset.f && QZ_G[id]) { b.innerHTML = QZ_G[id](); b.dataset.f = '1'; }
}
function qzMore(id) { QZ_REC.glim[id] = (QZ_REC.glim[id] || 60) + 60; const b = document.querySelector('details[data-g="' + id + '"] > .qzgb'); if (b && QZ_G[id]) b.innerHTML = QZ_G[id](); }
function qzShowRec() { qzStopAudio(); QZ.st = 'rec'; QZ_REC.scope = 'this'; QZ_REC.f = 'all'; QZ_REC.more = false; QZ_REC.sec = 'all'; QZ_REC.src = 'all'; QZ_REC.st = 'all'; QZ_REC.kind = ''; QZ_REC.scp = QZ.scope || 'all'; QZ_REC.lim = 40; QZ_REC.open = {}; QZ_REC.glim = {}; qzRecView(); qzTop(); }
function qzRecBack() { QZ.st = 'setup'; qzRender(); qzTop(); }
function qzRecSet(k, v) { QZ_REC[k] = v; QZ_REC.more = false; qzRecView(); }
function qzRecView() {
  const x = QZ.x, all = QZ_REC.scope === 'all', S = qzSessions(all ? null : QZ.a), pc = r => Math.round(r.ok / r.n * 100);
  const list = QZ_REC.f === 'all' ? S : S.filter(r => r.kind === QZ_REC.f);
  const chip = (on, oc, t) => `<button onclick="${oc}" class="${dnSm} ${on ? '!bg-indigo-600 !text-white !border-indigo-600' : ''}">${t}</button>`;
  const back = `<button onclick="qzRecBack()" class="nv nv-2">← 返回</button>`;
  // ① 各類型摘要
  const tiles = Object.keys(QZ_KINDS).map(k => {
    const a = S.filter(r => r.kind === k), [ic, nm] = QZ_KINDS[k];
    if (!a.length) return `<div class="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-3 text-center text-xs text-slate-400">${ic} ${nm}<br>尚未考過</div>`;
    const last = pc(a[0]), best = Math.max(...a.map(pc));
    return `<div class="rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-center"><div class="text-xs text-slate-500">${ic} ${nm}</div><div class="text-2xl font-bold ${qzPcTx(last)}">${last}%</div><div class="text-[0.6875rem] text-slate-500">最近一次・最佳 ${best}%・共 ${a.length} 回</div></div>`;
  }).join('');
  // ② 趨勢（最近 12 回，左舊右新；虛線＝通過門檻）
  const rec12 = list.slice(0, 12).reverse();
  const trend = rec12.length >= 2 ? `<p class="text-sm font-bold mb-2 mt-4">最近 ${rec12.length} 回的分數</p><div class="relative flex items-end gap-1 h-20 border-b border-slate-200 dark:border-slate-800"><div class="absolute inset-x-0 border-t border-dashed border-emerald-400/60" style="bottom:${Math.round(QZ_PASS * 100)}%"></div>${rec12.map(r => `<div class="flex-1 rounded-t ${qzPcBg(pc(r))}" style="height:${Math.max(pc(r), 4)}%" title="${esc(QZ_KINDS[r.kind][1] + ' ' + pc(r) + '%・' + qzDate(r.t))}"></div>`).join('')}</div><p class="text-[0.6875rem] text-slate-400 mt-1">虛線＝通過門檻 ${Math.round(QZ_PASS * 100)}%</p>` : '';
  // ③ 每一回明細
  const rowsAll = list.map(r => {
    const p = pc(r), [ic, nm] = QZ_KINDS[r.kind];
    let det = `${r.ok} / ${r.n} 題`;
    if (r.kind === 'S') {
      const sc = typeof QZ_SCOPES !== 'undefined' && QZ_SCOPES.find(s => s[0] === (r.scope === 'word' ? 'art' : r.scope));
      det += QZ_SECS.map(([k, i2, n2]) => r.secs && r.secs[k] ? `・${i2} ${n2} ${r.secs[k][0]}/${r.secs[k][1]}` : '').join('') + (sc ? `・${sc[1]}` : '');
    }
    return `<div class="flex items-center gap-3 py-2.5 border-b border-slate-100 dark:border-slate-800 last:border-0"><div class="w-14 shrink-0 text-right text-lg font-bold ${qzPcTx(p)}">${p}%</div><div class="flex-1 min-w-0"><div class="flex flex-wrap items-center gap-1.5 text-xs"><span class="${dnChip}">${ic} ${nm}</span>${all ? `<span class="${dnChip}">${esc(qzArtName(r.a))}</span>` : ''}${r.kind === 'S' && p >= QZ_PASS * 100 ? '<span class="text-emerald-600 dark:text-emerald-400 font-semibold">✓ 通過</span>' : ''}<span class="text-slate-500">${qzDate(r.t)}</span></div><div class="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 mt-1.5 overflow-hidden"><div class="h-full ${qzPcBg(p)}" style="width:${p}%"></div></div><div class="text-xs text-slate-500 mt-1">${det}</div></div></div>`;
  });
  const shown = QZ_REC.more ? rowsAll : rowsAll.slice(0, 15);
  const hist = list.length ? shown.join('') + (rowsAll.length > shown.length ? `<button onclick="QZ_REC.more=true;qzRecView()" class="${dnSm} w-full mt-3">顯示全部 ${rowsAll.length} 回</button>` : '') : '<p class="text-sm text-slate-400 py-6 text-center">這個條件下還沒有紀錄</p>';
  // ④ 單字：易錯字
  const W = qzWordStats(all ? null : QZ.a), weak = W.filter(o => o.bad > 0 || (o.n >= 2 && o.ok / o.n < 0.6)).sort((p, q) => p.ok / p.n - q.ok / q.n || q.n - p.n).slice(0, 10);
  const words = W.length ? `<p class="text-xs text-slate-500 mb-2">考過 ${W.length} 個字，其中 ${W.filter(o => o.bad > 0).length} 個目前還有答錯的題目面向</p>${weak.length ? weak.map(o => { const p = Math.round(o.ok / o.n * 100); return `<div class="flex items-center gap-2 text-sm py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0"><span class="flex-1 min-w-0 truncate font-medium">${esc(o.w)}${all ? ` <span class="text-xs text-slate-400">${esc(qzArtName(o.a))}</span>` : ''}</span><span class="text-xs text-slate-500 shrink-0">答對 ${o.ok}/${o.n}</span><span class="w-10 text-right text-xs font-bold ${qzPcTx(p)}">${p}%</span>${o.bad ? `<span class="text-[0.6875rem] rounded px-1.5 py-0.5 bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 shrink-0">待加強</span>` : ''}</div>`; }).join('') : '<p class="text-sm text-emerald-600 dark:text-emerald-400">目前沒有易錯的字 🎉</p>'}` : '';
  qzMain().innerHTML = qzHead(`測驗紀錄・${all ? '全部文章' : `${wdLab(x, '·')} ${x.tag || ''}`}`, back)
    + `<div class="flex flex-wrap items-center gap-2 mb-3">${chip(!all, "qzRecSet('scope','this')", '這一篇')}${chip(all, "qzRecSet('scope','all')", '全部文章')}<span class="mx-1 text-slate-300">|</span>${chip(QZ_REC.f === 'all', "qzRecSet('f','all')", '全部類型')}${Object.keys(QZ_KINDS).map(k => chip(QZ_REC.f === k, `qzRecSet('f','${k}')`, QZ_KINDS[k][0] + ' ' + QZ_KINDS[k][1])).join('')}</div>`
    + qzRecHelp()
    + (S.length ? qzDet('ov', '<b class="text-sm">📊 成績總覽</b><span class="text-xs text-slate-500 ml-2">各類型最近一次・最佳・趨勢</span>', () => `<div class="grid grid-cols-2 md:grid-cols-4 gap-2">${tiles}</div>` + trend, true)
      + qzDet('hist', `<b class="text-sm">🕘 每一回的成績</b><span class="text-xs text-slate-500 ml-2">${list.length} 回</span>`, () => hist, false)
      + (words ? qzDet('wk', '<b class="text-sm">🔤 單字掌握度</b><span class="text-xs text-slate-500 ml-2">易錯的字</span>', () => words, false) : '') : `<div class="${card} p-8 mb-4 text-center text-sm text-slate-500">${all ? '' : '這一篇'}還沒有測驗紀錄，考完一回就會出現在這裡。</div>`)
    + qzBankView(all)
    + `<div class="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500"><span>每篇每種只保留最近 30 回的成績；紀錄存在這個瀏覽器並跨裝置同步。</span><button onclick="qzDownRecs(this)" class="${btn} ${dnLine} !py-1.5 text-xs">⬇️ 下載全部紀錄（JSON）</button></div>`;
}
/* ===== 📚 題庫與作答（測驗紀錄頁下方）：這一篇／全部文章的每一題，分 🤖 AI 補寫／⚙️ 程式出題，以及考過沒有、次數、正確率 ===== */
const QZ_BANK = { rows: new Map(), busy: false }; // aid → { n: 建立當時的 QZ_ITEMS 數量, r: 輕量題目清單 }
const qzPlain = h => String(h || '').replace(/<span[^>]*>？<\/span>/g, '＿＿').replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const qzTrunc = (s, n) => s.length > n ? s.slice(0, n) + '…' : s;
function qzBankReady(x) { const c = QZ_BANK.rows.get(idOf(x)); return !!(c && c.n === QZ_ITEMS.length); }
function qzBankRows(x) { // 一篇的題庫（只留顯示要用的欄位）；題目鍵就是作答紀錄的鍵，AI 補寫的題目鍵含 |qi|
  const aid = idOf(x); if (qzBankReady(x)) return QZ_BANK.rows.get(aid).r;
  const pool = (QZ.x && idOf(QZ.x) === aid && QZ.pool) || qzBuild(x);
  const r = pool.map(q => ({ a: aid, key: q.key, sec: q.sec, kind: q.kind, scope: q.scope || (q.art ? 'art' : 'ext'), ai: q.key.includes('|qi|'), org: qzOrgOf(q), stem: qzPlain(q.mode === 'rp' ? q.zh : q.stem), ans: q.ansT || qzOptText(q, q.ans) }));
  QZ_BANK.rows.set(aid, { n: QZ_ITEMS.length, r }); return r;
}
function qzBankKick(arts) { // 全部文章：每篇的題庫要即時組出來（約數秒），分批做、做完重畫
  if (QZ_BANK.busy) return; QZ_BANK.busy = true;
  setTimeout(() => {
    QZ_BANK.busy = false;
    if (QZ.st !== 'rec' || QZ_REC.scope !== 'all' || (typeof cur !== 'undefined' && cur.view !== 'quiz')) return;
    let n = 0; for (const x of arts) { if (qzBankReady(x)) continue; qzBankRows(x); if (++n >= 3) break; }
    qzRecView();
  }, 30);
}
function qzBankSet(k, v) { QZ_REC[k] = v; QZ_REC.lim = 40; qzRecView(); const e = document.getElementById('qzBank'); if (e) e.scrollIntoView({ block: 'start' }); }
function qzBankView(all) {
  const arts = all ? DATA.filter(x => x && x.passage && !isLib(x)) : [QZ.x];
  const done = arts.filter(qzBankReady).length;
  if (done < arts.length) { if (all) { qzBankKick(arts); return `<div id="qzBank" class="${card} p-4 mb-4"><p class="text-sm font-bold mb-1">📚 題庫與作答</p><p class="text-sm text-slate-500">正在建立全部文章的題庫… ${done} / ${arts.length} 篇</p></div>`; } }
  const rm = qzRecMap(), allX = arts.flatMap(qzBankRows), all0 = allX.filter(r => QZ_REC.sec === 'all' || r.sec === QZ_REC.sec); // 項目篩選（單字／聽力／句子與搭配）會影響下面全部的統計與清單
  const secN = k => allX.filter(r => k === 'all' || r.sec === k).length;
  allX.forEach(r => { const o = rm.get(r.key); r.n = o ? (o.n || 0) : 0; r.ok = o ? (o.ok || 0) : 0; r.last = o ? o.last : null; r.t = o ? (o.t || 0) : 0; });
  all0.forEach(r => { const o = rm.get(r.key); r.n = o ? (o.n || 0) : 0; r.ok = o ? (o.ok || 0) : 0; r.last = o ? o.last : null; r.t = o ? (o.t || 0) : 0; });
  const sum = rows => { const tried = rows.filter(r => r.n > 0).length, passed = rows.filter(r => r.n > 0 && r.last === 1).length, t = rows.length; return { total: t, tried, passed, pPass: t ? Math.round(passed / t * 100) : 0, pTried: t ? Math.round(tried / t * 100) : 0, pOfTried: tried ? Math.round(passed / tried * 100) : null, wPass: t ? passed / t * 100 : 0, wTried: t ? (tried - passed) / t * 100 : 0 }; };
  const tile = (nm, rows) => { const m = sum(rows); return `<div class="rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-center"><div class="text-xs text-slate-500">${nm}（${m.total} 題）</div><div class="text-2xl font-bold text-indigo-600 dark:text-indigo-400">${m.pPass}%</div><div class="text-[0.6875rem] text-slate-500">通過 ${m.passed} / ${m.total} 題</div><div class="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 mt-1.5 overflow-hidden flex"><div class="bg-emerald-500" style="width:${m.wPass}%"></div><div class="bg-amber-500" style="width:${m.wTried}%"></div></div><div class="text-[0.6875rem] text-slate-500 mt-1">考過 ${m.tried}（${m.pTried}%）${m.pOfTried == null ? '' : `・考過的裡 ${m.pOfTried}% 通過`}</div></div>`; };
  const artRows = all0.filter(r => r.scope === 'art'), extRows = all0.filter(r => r.scope !== 'art');
  const aiRows = all0.filter(r => r.org === 'ai'), deepRows = all0.filter(r => r.org === 'deep'), autoRows = all0.filter(r => r.org === 'computer');
  const bySrc = all0.filter(r => QZ_REC.src === 'all' || r.org === QZ_REC.src); // 來源三分：computer／ai／deep（只影響這個紀錄頁；單字小測驗的「只考 AI 題」仍是 ai＋deep）
  const stOf = { all: () => true, never: r => r.n === 0, tried: r => r.n > 0, pass: r => r.n > 0 && r.last === 1, wrong: r => r.n > 0 && r.last === 0 };
  const inScp = r => QZ_REC.scp === 'all' || (QZ_REC.scp === 'art') === (r.scope === 'art');
  const cn = k => bySrc.filter(inScp).filter(stOf[k]).length;
  const view = bySrc.filter(inScp).filter(stOf[QZ_REC.st]);
  const scN = sc => bySrc.filter(stOf[QZ_REC.st]).filter(r => sc === 'all' || (sc === 'art') === (r.scope === 'art')).length;
  const chip = (on, oc, t) => `<button onclick="${oc}" class="${dnSm} ${on ? '!bg-indigo-600 !text-white !border-indigo-600' : ''}">${t}</button>`;
  const row = r => { const pc = r.n ? Math.round(r.ok / r.n * 100) : 0;
    const st = r.n ? `<div class="text-lg font-bold ${qzPcTx(pc)}">${pc}%</div><div class="text-[0.6875rem] text-slate-500">${r.ok}/${r.n} 次${r.last === 0 ? '・最近錯' : ''}</div><div class="text-[0.6875rem] text-slate-400">${qzDate(r.t)}</div>` : '<span class="text-xs rounded px-1.5 py-0.5 bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300">未考</span>';
    return `<div class="flex items-start gap-3 py-2.5 border-b border-slate-100 dark:border-slate-800 last:border-0"><div class="w-20 shrink-0 text-center">${st}</div><div class="flex-1 min-w-0">${r.org !== 'computer' || all ? `<div class="flex flex-wrap items-center gap-1.5 text-xs mb-1">${r.org === 'ai' ? `<span class="${dnChip}">🤖 AI 補寫</span>` : r.org === 'deep' ? `<span class="${dnChip}">📘 深入詳解</span>` : ''}${all ? `<span class="${dnChip}">${esc(qzArtName(r.a))}</span>` : ''}</div>` : ''}<div class="text-sm leading-snug">${esc(qzTrunc(r.stem, 110))}</div>${r.ans ? `<div class="text-xs text-slate-500 mt-0.5">正解：${esc(qzTrunc(r.ans, 60))}</div>` : ''}</div></div>`; };
  const stat = rows => { const m = sum(rows); return `<span class="text-xs text-slate-500 ml-2">${rows.length} 題・通過 ${m.passed}・考過 ${m.tried}・未考 ${rows.length - m.tried}</span>`; };
  const group = (sc, ico, nm, desc, rows) => { // 一邊（文章內／詳解延伸）→ 依題型分組，每組可收闔
    const mine = rows.filter(r => (sc === 'art') === (r.scope === 'art')), kinds = {};
    mine.forEach(r => { (kinds[r.kind] || (kinds[r.kind] = [])).push(r); });
    const ks = Object.keys(kinds).sort((p, q) => kinds[q].length - kinds[p].length);
    return qzDet('g|' + sc, `<b class="text-sm">${ico} ${nm}</b>${stat(mine)}`, () => `<p class="text-xs text-slate-500 mb-3 leading-relaxed">${desc}</p>` + (ks.length ? ks.map(k => {
      const id = 'b|' + sc + '|' + qzH(k), L = kinds[k].slice().sort((p, q) => q.t - p.t || (q.ai ? 1 : 0) - (p.ai ? 1 : 0));
      return qzDet(id, `<span class="text-sm font-medium">${esc(k)}</span>${stat(L)}`, () => { const lim = QZ_REC.glim[id] || 60; return L.slice(0, lim).map(row).join('') + (L.length > lim ? `<button onclick="qzMore('${id}')" class="${dnSm} w-full mt-3">再顯示 60 題（目前 ${lim} / ${L.length}）</button>` : ''); }, false, 'rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 mb-2');
    }).join('') : '<p class="text-sm text-slate-400 py-4 text-center">這個條件下沒有題目</p>'), QZ_REC.scp !== 'all' || sc === 'art', 'rounded-lg border border-slate-200 dark:border-slate-800 p-3 mb-3');
  };
  return `<div id="qzBank" class="${card} p-4 mb-4"><p class="text-sm font-bold mb-1">📚 題庫與作答（${all ? '全部文章' : '這一篇'}）</p><p class="text-xs text-slate-500 mb-3">目前題庫的每一題，以及你考過沒有、次數與答對率。百分比＝「通過的題數 ÷ 全部題數」；通過＝這題最近一次作答是對的（綠色），考過但最近答錯是黃色，未考是灰色。「項目」可以只看單字、聽力或句子與搭配（句子與搭配的題很多，混在一起會把百分比拉低）。題庫是開啟時即時組出來的。</p>
    <div class="grid grid-cols-3 gap-2 mb-3">${tile('全部題目', all0)}${tile('📄 文章內', artRows)}${tile('🔍 詳解延伸', extRows)}</div>
    <div class="flex flex-wrap items-center gap-2 mb-2"><span class="text-xs text-slate-500">項目</span>${chip(QZ_REC.sec === 'all', "qzBankSet('sec','all')", `全部（${secN('all')}）`)}${QZ_SECS.map(([k, ic, nm]) => chip(QZ_REC.sec === k, `qzBankSet('sec','${k}')`, `${ic} ${nm}（${secN(k)}）`)).join('')}</div>
    <div class="flex flex-wrap items-center gap-2 mb-2"><span class="text-xs text-slate-500">範圍</span>${QZ_SCOPES.map(([k, nm]) => chip(QZ_REC.scp === k, `qzBankSet('scp','${k}')`, `${nm}（${scN(k)}）`)).join('')}</div>
    <div class="flex flex-wrap items-center gap-2 mb-2"><span class="text-xs text-slate-500">來源</span>${chip(QZ_REC.src === 'all', "qzBankSet('src','all')", `全部（${all0.length}）`)}${chip(QZ_REC.src === 'computer', "qzBankSet('src','computer')", `⚙️ 電腦題（${autoRows.length}）`)}${chip(QZ_REC.src === 'ai', "qzBankSet('src','ai')", `🤖 AI 題（${aiRows.length}）`)}${chip(QZ_REC.src === 'deep', "qzBankSet('src','deep')", `📘 深入詳解題（${deepRows.length}）`)}</div>
    <div class="flex flex-wrap items-center gap-2 mb-3"><span class="text-xs text-slate-500">狀態</span>${chip(QZ_REC.st === 'all', "qzBankSet('st','all')", `全部（${cn('all')}）`)}${chip(QZ_REC.st === 'never', "qzBankSet('st','never')", `未考（${cn('never')}）`)}${chip(QZ_REC.st === 'tried', "qzBankSet('st','tried')", `考過（${cn('tried')}）`)}${chip(QZ_REC.st === 'pass', "qzBankSet('st','pass')", `✓ 通過（${cn('pass')}）`)}${chip(QZ_REC.st === 'wrong', "qzBankSet('st','wrong')", `最近答錯（${cn('wrong')}）`)}</div>
    ${QZ_REC.scp === 'ext' ? '' : group('art', '📄', '文章內', '題目的字有出現在文章裡：原文題，加上這些字的詳解題（詞形、搭配、易混淆…）。', view)}
    ${QZ_REC.scp === 'art' ? '' : group('ext', '🔍', '詳解延伸', '不在文章裡的字的詳解題，以及同義改寫等沒有對應單字的題。', view)}</div>`;
}
function qzDownRecs(b) { // 下載這個瀏覽器目前的全部測驗紀錄（所有文章；單字測驗＋文章測驗）
  const L = qzReload(); if (!L.length) { dnToast('目前還沒有測驗紀錄'); return; }
  const d = new Date(), day = d.getFullYear() + qzPad(d.getMonth() + 1) + qzPad(d.getDate()) + '-' + qzPad(d.getHours()) + qzPad(d.getMinutes());
  qzSave(`${QZ_KEY}_${day}.json`, new Blob([JSON.stringify(L, null, 2)], { type: 'application/json' })); qzSay1(b, `✓ 已下載（${L.length} 筆）`);
}
function qzDownInfo(b) { qzSave('綜合測驗修改說明.txt', qzTextBlob(QZ_AI_TEXT)); qzSay1(b, '✓ 已下載'); }
function qzCopyInfo(b) {
  const t = QZ_AI_TEXT, ok = () => { const o = b.textContent; b.textContent = '✓ 已複製'; setTimeout(() => { b.textContent = o; }, 1500); };
  const fb = () => { const ta = document.getElementById('qzAiText'); ta.select(); try { document.execCommand('copy'); ok(); } catch (e) { dnToast('請手動長按選取複製'); } };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, fb); else fb();
}
function qzToggle(k) { QZ.sec[k] = QZ.sec[k] ? 0 : 1; qzPrefSave(); qzSetup(); }
function qzSetScope(k) { if (QZ.scope === k) return; QZ.scope = k; qzPrefSave(); qzSetup(); }
function qzSetN(v) { QZ.n = v; qzPrefSave(); qzSetup(); }
function qzToggleMic() { QZ.nomic = QZ.nomic ? 0 : 1; qzPrefSave(); qzSetup(); }
function qzPreset(p) { const m = { all: ['vocab', 'listen', 'sent'], vocab: ['vocab'], listen: ['listen'], sent: ['sent'] }[p]; QZ_SECS.forEach(([k]) => { QZ.sec[k] = m.includes(k) ? 1 : 0; }); qzPrefSave(); qzSetup(); }
function qzStart() {
  qzReload(); if (!QZ.pool) QZ.pool = qzBuild(QZ.x);
  const qs = qzSelect(qzUse(QZ.pool), QZ.sec, QZ.n); if (!qs.length) { dnToast('沒有可出的題目'); return; }
  QZ.qs = qs; QZ.i = 0; QZ.picked = null; QZ.res = []; QZ.X = null; QZ.skip = 0; QZ.t0 = Date.now(); QZ.st = 'run'; qzStopAudio(); render(); qzTop();
}
function qzAgain() { QZ.pool = null; QZ.st = 'setup'; qzSetup(); qzStart(); }
function qzExit() { QZ.M = null; if (QZ.demo) { qzStopAudio(); QZ.X = null; qzCatOpen(); return; } if (QZ.cat) { if (QZ.st === 'run' && QZ.res.length && !confirm('離開測驗？已作答的題目會保留紀錄，但這一回不會計入成績。')) return; qzStopAudio(); QZ.X = null; qzCatOpen(); return; } if (QZ.st === 'run' && QZ.res.length && !confirm('離開測驗？已作答的題目會保留紀錄，但這一回不會計入成績。')) return; qzStopAudio(); QZ.X = null; if (QZ.wo) { wqBack(); return; } QZ.st = 'setup'; QZ.pool = null; render(); }
const QZ_BK = { demo: ['試測', 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300'], never: ['新題', 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'], wrong: ['錯題複習', 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'], right: ['複習', 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'] };
function qzRun() {
  if (qzIsX(QZ.qs[QZ.i])) return qzRunX(QZ.qs[QZ.i]);
  const q = QZ.qs[QZ.i], x = QZ.x, n = QZ.qs.length, si = qzSecInfo(q.sec), picked = QZ.picked, done = picked != null, bk = QZ.demo ? QZ_BK.demo : (QZ_BK[q.bucket] || QZ_BK.never);
  const multi = qzMulti(q), sel = multi && !done ? qzSelOf(q) : [];
  const opt = (o, i) => {
    const zh = done ? qzOptZh(x, o.t) : '', right = qzHas(q.ans, i), mine = done ? qzHas(picked, i) : sel.includes(i);
    let c = 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800';
    if (done) c = right ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 font-medium' : mine ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200' : 'border-slate-200 dark:border-slate-800 opacity-60';
    else if (mine) c = 'border-indigo-500 ring-2 ring-indigo-300 bg-indigo-50 dark:bg-indigo-950/40';
    const box = multi && !done ? `<span class="mr-1" aria-hidden="true">${mine ? '☑' : '☐'}</span>` : '';
    const mark = !done ? '' : right ? ' <span class="text-emerald-600 font-bold">✓</span>' + (multi && !mine ? ' <span class="text-xs font-bold text-amber-600">漏選</span>' : '') : mine ? ' <span class="text-rose-600 font-bold">✗</span>' : '';
    return `<div class="flex items-center gap-2"><button ${done ? 'disabled' : `onclick="qzAnswer(${i})"`}${multi && !done ? ` aria-pressed="${mine}"` : ''} class="flex-1 text-left rounded-lg border px-4 py-3 md:py-2.5 text-sm ${c}">${box}<span class="text-slate-400 mr-1">${'ABCD'[i]}.</span>${esc(o.t)}${mark}${zh ? `<span class="block text-xs font-normal opacity-80 mt-0.5 ml-5">${esc(zh)}</span>` : ''}</button>${o.au && (!q.lis || done) ? qzSpk(i) : ''}</div>`;
  };
  const ok = done && qzRight(q, picked);
  qzMain().innerHTML = qzHead(`${wdLab(x, '·')} ${x.tag || ''}`, `<button onclick="qzExit()" class="nv nv-2">離開</button>`)
    + `<div class="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mb-3"><div class="h-full bg-indigo-500" style="width:${Math.round((QZ.i + (done ? 1 : 0)) / n * 100)}%"></div></div>
    <div class="${card} p-4 md:p-5"><div class="flex flex-wrap items-center gap-1.5 mb-3"><span class="${dnChip}">${QZ.i + 1} / ${n}</span><span class="${dnChip}">${si[1]} ${si[2]}</span><span class="${dnChip}">${esc(q.kind)}</span>${multi ? `<span class="${dnChip}">☑ 複選</span>` : ''}${qzSrcChip(q)}<span class="text-[0.6875rem] font-semibold rounded px-1.5 py-0.5 ${bk[1]}">${bk[0]}</span></div>
    ${done ? qzTopBar((q.sentAu ? `<button type="button" onclick="qzSay('f')" class="nv nv-2">🔊 播放整句</button>` : '') + `<button onclick="qzNext()" class="nv nv-1 flex-1">${QZ.i + 1 >= n ? (QZ.demo ? '回題型總覽' : '看結果') : '下一題 →'}</button>`) : ''}
    ${q.au ? `<button onclick="qzPlay()" class="${btn} ${dnPri} mb-3">▶ ${done ? '再播一次' : '播放'}</button> <span class="text-xs text-slate-400">可以重複播放（鍵盤 P）</span>` : ''}
    <div class="flex items-start gap-2"><div class="flex-1 min-w-0">${q.stem}</div>${q.stemAu ? qzSpk("'s'") : ''}</div>
    ${multi && !done ? '<p class="text-xs text-slate-500 mt-3">複選題：選出所有可以成立的答案，全部選對才算對。</p>' : ''}
    <div class="space-y-2 mt-4">${q.opts.map(opt).join('')}</div>
    ${multi && !done ? `<button type="button" onclick="qzCheck()" ${sel.length ? '' : 'disabled'} class="${btn} ${dnPri} w-full mt-3 disabled:opacity-40">檢查答案</button>` : ''}
    ${done ? `<div class="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 text-sm"><p class="font-semibold mb-2 ${ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">${ok ? '🎉 答對了' : '❌ 答錯了，正解是 ' + qzAbc(q.ans)}</p><div class="space-y-1 leading-relaxed">${q.why}</div>${qzRepHtml(q)}</div>` : ''}</div>`;
  if (!done && q.au && q.lis && !(QZ.M && QZ.M.q === q)) setTimeout(() => { if (QZ.st === 'run' && QZ.qs[QZ.i] === q && QZ.picked == null) qzPlay(); }, 250);
}
function qzAnswer(i) {
  const q = QZ.qs[QZ.i]; if (!q || QZ.picked != null) return;
  if (qzMulti(q)) { // 複選：點選項只是勾選／取消，按「檢查答案」才判分
    const set = qzSelOf(q); QZ.M = { q, set: set.includes(i) ? set.filter(k => k !== i) : set.concat(i).sort((a, b) => a - b) }; qzRun(); return;
  }
  qzSubmit(q, i);
}
function qzCheck() { const q = QZ.qs[QZ.i]; if (!q || QZ.picked != null || !qzMulti(q)) return; const set = qzSelOf(q); if (set.length) qzSubmit(q, set); }
function qzSubmit(q, i) { // i＝單選的位置，或複選勾選的位置陣列
  QZ.picked = i; QZ.M = null; const ok = qzRight(q, i); QZ.res.push({ q, i, ok }); qzRecord(q, ok);
  qzStopAudio(); qzRun(); qzShowBar();
  /* 答完自動播音：搭配詞、介係詞這類「填空補一個字」的題目，只念那一個字（in）學不到用法 → 改念整句（例句或整個搭配）；其他題型照舊念正解那個字 */
  const phraseKind = q.kind === '搭配詞' || q.kind === '介係詞';
  if (q.sec === 'vocab' && phraseKind && q.ansAu) setTimeout(() => { if (QZ.qs[QZ.i] === q) qzSay('n'); }, 150); // 題目是片語：念「題目＋答案」＝補好空格的整個搭配
  else if (q.sec === 'vocab' && phraseKind && q.sentAu) setTimeout(() => { if (QZ.qs[QZ.i] === q) qzSay('f'); }, 150); // 題目是句子：念整句
  else if (q.sec === 'vocab' && !qzMulti(q) && q.opts[q.ans] && q.opts[q.ans].au) setTimeout(() => { if (QZ.qs[QZ.i] === q) qzSay(q.ans); }, 150);
}
function qzNext() {
  qzStopAudio(); QZ.X = null; QZ.M = null;
  if (QZ.demo && QZ.st === 'run' && QZ.i + 1 >= QZ.qs.length) { dnToast('這個題型試測完了'); qzCatOpen(); return; } // 試測：回題型總覽，不進成績頁
  if (QZ.i + 1 >= QZ.qs.length) {
    if (!QZ.res.length) { dnToast('這一回的題目都跳過了，沒有成績'); if (QZ.cat) { qzCatOpen(); return; } if (QZ.wo) { wqBack(); return; } QZ.st = 'setup'; QZ.pool = null; render(); qzTop(); return; }
    if (QZ.cat) qzDrillSave(); else if (!QZ.wo) qzSaveSession(QZ.a, QZ.res); /* 單字小測驗（wordquiz.js）只記每題紀錄，不寫整回紀錄，才不會蓋掉文章的「最近一次／已通過」 */ QZ.st = 'result'; render(); qzTop(); return;
  }
  QZ.i++; QZ.picked = null; qzRun(); qzTop();
}
function qzResult() {
  const x = QZ.x, R = QZ.res, ok = R.filter(o => o.ok).length, n = R.length, pc = Math.round(ok / n * 100), pass = ok / n >= QZ_PASS;
  const bySec = QZ_SECS.map(([k, ic, nm]) => { const r = R.filter(o => o.q.sec === k); return r.length ? `<div class="flex items-center justify-between text-sm py-1"><span>${ic} ${nm}</span><span><b>${r.filter(o => o.ok).length}</b> / ${r.length}</span></div>` : ''; }).join('');
  const byB = ['never', 'wrong', 'right'].map(b => { const r = R.filter(o => o.q.bucket === b); return r.length ? `${QZ_BK[b][0]} ${r.filter(o => o.ok).length}/${r.length}` : ''; }).filter(Boolean).join(' ・ ');
  const bad = R.map((o, ri) => Object.assign({ ri }, o)).filter(o => !o.ok);
  qzMain().innerHTML = qzHead(`${wdLab(x, '·')} ${x.tag || ''}`) + `<div class="${card} p-5 mb-4 text-center"><div class="text-4xl font-bold ${pass ? 'text-emerald-600' : 'text-amber-600'}">${pc}%</div><div class="text-sm text-slate-500 mt-1">${ok} / ${n} 題${pass ? '・✓ 通過（≥ ' + Math.round(QZ_PASS * 100) + '%）' : '・再加油'}・用時 ${Math.max(1, Math.round((Date.now() - QZ.t0) / 60000))} 分鐘${QZ.skip ? `・跳過 ${QZ.skip} 題（不計分）` : ''}</div>
    <div class="mt-3 text-left max-w-xs mx-auto">${bySec}</div>${byB ? `<p class="text-xs text-slate-500 mt-2">${byB}</p>` : ''}
    ${QZ.cat ? `<div class="flex flex-wrap justify-center gap-2 mt-4"><button onclick="qzCatAgain()" class="nv nv-1">再考一回（同題型）</button><button onclick="qzCatOpen()" class="nv nv-2">回題型總覽</button></div><p class="text-xs text-slate-500 mt-3">這個題型最近幾回：${qzDrillList().filter(r => r.k === QZ.cat.kind).sort((p, q) => q.t - p.t).slice(0, 5).map(r => r.ok + '/' + r.n).join('・')}</p><p class="text-[0.6875rem] text-slate-400 mt-1">每題成績已同步到綜合測驗的單字測驗紀錄。</p></div>` : QZ.wo ? `<div class="flex flex-wrap justify-center gap-2 mt-4"><button onclick="wqAgain()" class="nv nv-1">再考一回</button><button onclick="wqBack()" class="nv nv-2">${QZ.wo === '*' ? '回到文章' : QZ.woL ? '回到單字列表' : '回到詳解'}</button></div><p class="text-[0.6875rem] text-slate-400 mt-2">每題成績已同步到綜合測驗的單字測驗紀錄。</p></div>` : `<div class="flex flex-wrap justify-center gap-2 mt-4"><button onclick="qzAgain()" class="nv nv-1">再考一回</button><button onclick="QZ.st='setup';QZ.pool=null;render()" class="nv nv-2">調整項目</button><button onclick="up()" class="nv nv-2">回到文章</button></div></div>`}`
    + (bad.length ? `<button onclick="qzAiOpen()" class="${btn} ${dnPri} mb-3">🤖 AI 建議（錯題解說）</button><h3 class="font-bold text-sm mb-2">答錯的題目（${bad.length}）</h3><div class="space-y-3">${bad.map(o => `<div class="${card} p-4 text-sm"><div class="flex flex-wrap gap-1.5 mb-2"><span class="${dnChip}">${qzSecInfo(o.q.sec)[1]} ${esc(o.q.kind)}</span></div>${o.q.stem}${qzIsX(o.q) ? qzXAns(o) : `<p class="mt-2 text-rose-600 dark:text-rose-400">你選：${esc(qzOptText(o.q, o.i))}</p><p class="text-emerald-700 dark:text-emerald-300">正解：${esc(qzOptText(o.q, o.q.ans))} ${!qzMulti(o.q) && o.q.opts[o.q.ans].au ? qzSpk(o.q.ans, 'text-base align-middle', o.ri) : ''}</p>`}${o.q.au ? `<p class="mt-1">${qzSpk("'a'", 'text-base align-middle', o.ri)} <span class="text-xs text-slate-400">播放音檔</span></p>` : ''}${o.q.sentAu ? `<p class="mt-1">${qzSpk("'f'", 'text-base align-middle', o.ri)} <span class="text-xs text-slate-400">播放整句</span></p>` : ''}<div class="mt-2 text-slate-600 dark:text-slate-300 leading-relaxed">${o.q.why}</div>${qzRepHtml(o.q, o.ri)}</div>`).join('')}</div>` : '<p class="text-center text-emerald-600 font-semibold">全對！🎉</p>');
}
/* ===== ⚑ 回報這題（接上 notes.js 的「⚑ 回報彙整」：S.reports，kind＝quiz，不另存一份）=====
   答完題的解析區、結果頁的錯題卡，各有一列快速理由（多個選項都對／答案有誤／題幹不通順／解析有誤）→ 開 dnOpenReport 視窗，描述先帶入一句開頭，可改可補。
   snap＝{ q, opts, ans, sel, why, w, key, src, kind }：q／opts／ans／sel／why 和文章題的回報同格式（回報彙整頁、CSV 直接能顯示）；
     w＝q.w（詳解字的 key，詳解頁的「重整提示詞」靠它找到這個字的題目回報）、key＝題目鍵、src＝ai（AI 補寫題）或 auto（程式自動題）。
   ref＝AI 補寫題填 quiz_items.json 的 id（AI 用同一個 id 覆蓋舊題）；自動題填題目鍵。只有選擇題（mc）有回報鈕。 */
const QZ_REP = [['multi', '多個選項都對'], ['ans', '答案有誤'], ['stem', '題幹不通順'], ['why', '解析有誤']];
const qzRepAid = () => QZ.a || (QZ.x ? idOf(QZ.x) : '');
const qzRepRef = q => { const m = /\|qi\|(.+)$/.exec(String(q.key)); return m ? m[1] : String(q.key); };
const qzRepOpen = q => typeof dnReports === 'function' ? dnReports().find(r => r.kind === 'quiz' && r.qid === qzRepAid() && r.ref === qzRepRef(q) && (r.status === 'open' || r.status === 'fixing')) : null;
const qzRepSnap = (q, picked) => ({ q: qzPlain(q.stem), opts: q.opts.map(o => String(o.t)), ans: q.ans, sel: picked == null ? null : picked, why: [qzPlain(q.why)], w: q.w || '', key: String(q.key), src: /\|qi\|/.test(String(q.key)) ? 'ai' : 'auto', org: qzOrgOf(q), kind: q.kind || '' }); // src 保留舊格式（ai／auto）；org 是三種來源
function qzRepGo(ri, code, txt) { // ri＝結果頁第幾筆作答（null＝目前這一題）
  const R = ri == null ? null : QZ.res[ri], q = R ? R.q : QZ.qs[QZ.i], picked = R ? R.i : QZ.picked;
  if (!q || qzIsX(q) || typeof dnOpenReport !== 'function') return;
  const A = qzOptAbc(q, q.ans), wrong = picked == null ? [] : [].concat(picked).filter(i => !qzHas(q.ans, i) && q.opts[i]), P = wrong.length ? qzOptAbc(q, wrong) : ''; // P＝我選了、但不在正解裡的
  const hint = { multi: P ? `多個選項都對：我選的 ${P} 也說得通（和正解 ${A} 都成立）。` : `多個選項都對：除了正解 ${A}，還有別的選項也說得通（請補充是哪一個）：`, ans: `答案有誤：正解不該是 ${A}，應該是（請補充）：`, stem: '題幹不通順或有錯字：', why: '解析有誤：', custom: '其他問題：' + (txt || '') }[code] || '';
  dnOpenReport(qzRepAid(), qzRepRef(q), 'quiz');
  if (DN.rp) { DN.rp.snap = qzRepSnap(q, picked); if (!DN.rp.note) DN.rp.note = hint; dnRpModal(); }
}
function qzRepHtml(q, ri) { return qzExHtml(q) + qzRepBar(q, ri); }
function qzRepBar(q, ri) {
  if (!q || qzIsX(q) || typeof dnOpenReport !== 'function') return '';
  const open = qzRepOpen(q), c = 'text-[0.6875rem] rounded-lg px-2 py-1 border border-slate-300 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer';
  if (open) return `<p class="mt-3 text-xs text-slate-500">⚑ 這題已回報（${esc((typeof DRS !== 'undefined' && DRS[open.status]) || open.status)}）<button type="button" onclick="event.stopPropagation();dnEditReport('${open.id}')" class="${c} ml-1">看／編輯</button></p>`;
  const id = 'qzrp-' + (ri == null ? 'cur' : ri), go = `qzRepCustom(${ri == null ? 'null' : ri},'${id}')`;
  // 預設收合（<details>），要回報再點開：快速理由＋自己輸入的欄位（理由不一定在選項裡）
  return `<details class="mt-3" onclick="event.stopPropagation()"><summary class="text-xs text-slate-500 cursor-pointer select-none">⚑ 題目有問題？（點開回報）</summary><div class="mt-2 flex flex-wrap items-center gap-1.5">${QZ_REP.map(([k, t]) => `<button type="button" onclick="event.stopPropagation();qzRepGo(${ri == null ? 'null' : ri},'${k}')" class="${c}">${t}</button>`).join('')}</div><div class="mt-2 flex items-center gap-1.5"><input id="${id}" type="text" autocomplete="off" enterkeyhint="send" placeholder="其他問題，自己輸入…" onkeydown="event.stopPropagation();if(event.key==='Enter'&&!event.isComposing){event.preventDefault();${go}}" class="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2 py-1 text-xs"><button type="button" onclick="event.stopPropagation();${go}" class="${c}">送出</button></div></details>`;
}
function qzRepCustom(ri, id) { const el = document.getElementById(id); qzRepGo(ri, 'custom', el ? el.value.trim() : ''); }
/* 三種出題／修題提示詞共用的複選規則 */
const QZ_CASE_RULE = '4 個選項的文字要真的不同：不可以只差大小寫、空白或標點（例如 June 和 june），合併工具會當成重複而擋下；考大小寫規則時，改問規則本身，或讓選項在其他地方也不同。';
const QZ_MULTI_RULE = '複選題（少用，預設仍出單選）：只有當同一題有 2 個以上選項「都明確正確」、而且差異值得一起學（例如兩個近義字放進這句都通）時，才出複選；ans 寫成陣列（例如 [0,2]），至少保留 1 個確實錯誤的選項，why 要說明各個正解的語意或用法差異，以及錯誤選項錯在哪。「勉強可以」或「有爭議」的不算正解，這種題不要出。題幹不要寫有幾個正解，也不用寫「複選」（網頁會自動標示）。';
/* ===== 詳解考點（cov）：程式從詳解產生考點清單，AI 出題時只能選清單裡的 ID；網頁用「清單 − 現有 AI 題 cov 的聯集」算出還沒出題的內容 =====
   考點 ID 格式「類型:鍵」，鍵取自內容本身（不用順序編號），所以改例句／翻譯、調整順序、在中間插入新項目，既有 ID 都不變：
     col:<搭配 phrase>　cf:<易混淆字>　sim:<近義>　der:<衍生字>　sn:<詞性>:<中文意思>（多義）　pos:<詞性>:<中文意思>（多詞性）
     gn:<grammar_note 每一段的第一個 ✓／✗ 英文例子>（句型類是 grammar 每一點的 point）　pat:<pattern>　note:main（詳解的「說明」）
     deep:<深入詳解記錄 id>:<小標題>（沒有小標題的整篇是 all）
   鍵一律「小寫、只留英數與中文、空白合併」；同類型鍵重複時第二個起加 #2、#3。詳解裡實質改了鍵的那一項（例如搭配換了一個說法）視為新考點。
   不列入：ipa、zh、forms、family、examples、chunks 等（不是值得另外出題的知識點）。
   json_merge_合併JSON.py 的 cov_points 是同一套規則（詳解附考題時用），改這裡要一起改。 */
const qzCovNorm = s => String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ').trim().replace(/\s+/g, ' ');
function qzCovPoints(ex, recs) { // ex＝詳解（extra_vocab 的一筆）；recs＝這個字的深入詳解記錄（dpWordRecs）→ [{ id, label }]
  const out = [], seen = new Set(), e = ex || {}, A = v => Array.isArray(v) ? v : [];
  const add = (pre, key, label) => { key = String(key || '').trim(); if (!key) return; let id = pre + ':' + key, n = 1; while (seen.has(id)) id = pre + ':' + key + '#' + (++n); seen.add(id); out.push({ id, label }); };
  const trunc = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };
  const first = (s, n) => qzCovNorm(s).split(' ').slice(0, n).join(' ');
  A(e.collocations).forEach(c => { if (c) add('col', qzCovNorm(c.phrase || c.p), '搭配：' + (c.phrase || c.p)); });
  A(e.confusable).forEach(c => { if (c) add('cf', qzCovNorm(c.word || c.phrase), '易混淆：' + (c.word || c.phrase)); });
  A(e.similar).forEach(c => { if (c) add('sim', qzCovNorm(c.phrase || c.word), '近義：' + (c.phrase || c.word)); });
  A(e.derived).forEach(c => { if (c) add('der', qzCovNorm(c.w), '衍生字：' + c.w); });
  A(e.senses).forEach(c => { if (c) add('sn', qzCovNorm(c.pos) + ':' + qzCovNorm(c.zh), '多義：' + (c.pos || '') + ' ' + (c.zh || '')); });
  A(e.pos_uses).forEach(c => { if (c) add('pos', qzCovNorm(c.pos) + ':' + qzCovNorm(c.zh), '詞性用法：' + (c.pos || '') + ' ' + (c.zh || '')); });
  if (e.type === 'sentence') A(e.grammar).forEach(g => { if (g && g.point) add('gn', first(g.point, 8) || qzCovNorm(g.point).slice(0, 16), '文法重點：' + trunc(g.point, 24)); });
  else if (String(e.grammar_note || '').trim()) String(e.grammar_note).split(/\n\s*\n/).map(p => p.trim()).filter(Boolean).forEach(p => {
    const lines = p.split('\n').map(l => l.trim()).filter(Boolean), m = lines.map(l => /^[✓✗✔✘×○]\s*(.+)$/.exec(l)).find(Boolean);
    const en = m ? m[1].replace(/[（(].*$/, '') : (/[A-Za-z][A-Za-z' -]{3,}/.exec(p) || [''])[0];
    add('gn', first(en, 6) || qzCovNorm(lines[0]).slice(0, 12), '重點：' + trunc(lines[0], 30));
  });
  if (String(e.pattern || '').trim()) add('pat', qzCovNorm(e.pattern).slice(0, 40), '句型：' + trunc(e.pattern, 30));
  if (String(e.note || '').trim()) add('note', 'main', '說明');
  A(recs).forEach(r => {
    const text = String(r.text || ''), hs = []; let cur = null;
    text.split('\n').forEach(raw => { const m = /^\s*([一二三四五六七八九十]+)、\s*(.+?)\s*$/.exec(raw); if (m) { cur = { h: m[2], n: 0 }; hs.push(cur); } if (cur && raw.trim() && !m) cur.n++; });
    const secs = hs.filter(s => !/練習|小測驗/.test(s.h) && s.n > 0);
    if (!hs.length) { if (text.trim()) add('deep', r.id + ':all', '深入詳解：' + trunc(r.q, 20)); } else secs.forEach(s => add('deep', r.id + ':' + qzCovNorm(s.h).slice(0, 12), '深入詳解：' + trunc(r.q, 14) + '／' + trunc(s.h, 12)));
  });
  return out;
}
function qzCovStat(C) { // C＝dnReviseCtx() → 這個字的考點涵蓋情形（只看這個字在詳解所在那一篇的、沒淘汰的 AI 題）
  const recs = window.dpWordRecs ? window.dpWordRecs(C.text) : [], pts = qzCovPoints(C.ex, recs), aid = idOf(C.s);
  const keys = new Set([qzKey(C.text), qzKey((C.ex && C.ex.lemma) || C.text)]);
  const items = QZ_ITEMS.filter(it => it && it.a === aid && !it.retired && keys.has(qzKey(it.w || '')));
  const have = new Set(); let legacy = 0;
  items.forEach(it => { if (Array.isArray(it.cov) && it.cov.length) it.cov.forEach(c => have.add(String(c))); else legacy++; });
  const ids = new Set(pts.map(p => p.id));
  return { aid, recs, pts, items, legacy, covered: pts.filter(p => have.has(p.id)), uncovered: pts.filter(p => !have.has(p.id)), stale: [...have].filter(c => !ids.has(c)), have };
}
function qzCovHtml(C) { // 回報視窗 ④⑤ 的統計
  const S = qzCovStat(C), n = S.pts.length, u = S.uncovered.length, lg = S.legacy;
  const parts = [`考點共 ${n} 項`, `已涵蓋 ${S.covered.length}`, `${lg ? '至多 ' : ''}尚未出題 ${u}`, `AI 題 ${S.items.length} 題`];
  if (lg) parts.push(`無法判斷的舊題 ${lg} 題（沒有 cov）`); if (S.stale.length) parts.push(`失效的考點碼 ${S.stale.length} 個`);
  const msg = !n ? '這個字沒有可列為考點的詳解內容。' : u ? `💡 這個字有${lg ? '至多 ' : ' '}${u} 項詳解內容還沒出題${lg ? '（舊題沒有 cov，補上 cov 之後才能確定）' : ''}，可以用「更新 AI 題庫」。` : lg ? '✔ 所有考點都有題目涵蓋；但有舊題沒有 cov，建議用「更新 AI 題庫」補上。' : '✔ 所有詳解考點都已經有 AI 題涵蓋。';
  const list = S.uncovered.length ? `<details class="mt-1"><summary class="cursor-pointer text-xs text-indigo-600 dark:text-indigo-400">看尚未出題的考點（${u}）</summary><ul class="mt-1 text-xs text-slate-500 space-y-0.5">${S.uncovered.slice(0, 40).map(p => `<li>・${esc(p.label)}</li>`).join('')}${u > 40 ? `<li>…還有 ${u - 40} 項</li>` : ''}</ul></details>` : '';
  return `<p class="mt-1 text-xs text-slate-500 leading-relaxed">${esc(parts.join('・'))}</p><p class="mt-1 text-xs ${u || lg ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}">${esc(msg)}</p>${list}`;
}
/* 出題品質規則與各考點的出題提示：單字的「出新題／更新」提示詞和詳解提示詞（qzInline）共用 */
const QZ_RULES = {
  sure: '1. 只出「正解明確、沒有爭議」的選擇題；題目必須符合實際英文用法，題幹和選項要自然、合理。不要為了增加題數而出品質不佳的題。',
  opts: '3. 每題 4 個選項，單選題只有 1 個正確；不算正解的選項要在文法或用法上「確實錯誤」，不可以是放進句子也說得通的近義字或另一種合理寫法。選項順序網頁會自動打亂，ans 是正解在 opts 裡的位置（從 0 算；單選寫整數，複選寫陣列）。' + QZ_CASE_RULE,
  stem: '4. 題幹是自然的多益風格英文句子（商務或日常情境），要考的地方用 ______ 挖空；不要直接抄文章原句或詳解例句。',
  why: '6. why：繁體中文，1–2 句，說明規則，以及其他選項為什麼錯。'
};
const QZ_COV_HINT = {
  col: '搭配（col）：挖掉搭配中的一個字（動詞、形容詞或介系詞）；干擾選項是詞性相同、但和這個字「確實搭不起來」的字。',
  cf: '易混淆（cf）：句意只容許本字；干擾選項用詳解裡的易混淆字，且必須在這個句子裡確實不成立（拼字、詞性或意思不符）。',
  sim: '近義（sim）：優先考語氣、正式程度或搭配上的差異，出單選；如果兩個近義字放進去都明確成立，改出複選題，在 why 說明兩者差別。',
  der: '衍生字（der）：詞類題。由句子結構決定要名詞、形容詞、副詞或動詞形式，選出正確詞形；干擾選項是同字根的其他詞形（多益 Part 5 的常見考法）。',
  sn: '多義（sn）：用情境句考「這個情境用的是哪個意思」，不是單純的中英對譯。',
  pos: '詞性用法（pos）：用句子的結構考這個字此處是形容詞還是動詞等，不是單純的中英對譯。',
  gn: '重點說明（gn）：依該點的內容出題，不要硬套成文法題。有「✓ 正確／✗ 錯誤」的，把規則換成新句子來考，正解符合 ✓、干擾選項是 ✗ 的典型錯誤；沒有例子的，用情境句考用法、搭配或語域。發音、拼字、記法類能出成答案唯一的筆試題才出，否則列在 skipped。',
  pat: '句型（pat）：用新句子考這個句型的結構填空，不要直接抄詳解的例句。',
  note: '說明（note）：依說明裡的情境、語氣或使用限制出題。',
  deep: '深入詳解（deep）：依深入詳解的比較或規則出題，不要和它自己附的練習題重複。'
};

/* 詳解提示詞用：新的字寫詳解時，請 AI 在同一份 JSON 的 "quiz" 順便出考題（notes.js 的 dnPrompt）。texts＝這次全新寫詳解的單字／片語；沒有就回 null。
   這時詳解還不存在，沒有考點 ID，所以請 AI 標「區塊:第幾筆」；json_merge_合併JSON.py 的 patch_quiz 換成考點 ID，並補上 id／a／w／src／kind。 */
function qzInline(texts) {
  const ks = Array.from(new Set(texts.map(qzKey))).filter(Boolean); if (!ks.length) return null;
  const nm = { col: 'collocations', cf: 'confusable', sim: 'similar', der: 'derived', sn: 'senses', pos: 'pos_uses', gn: 'grammar_note', pat: 'pattern', note: 'note' };
  return {
    lines: [
      `【考題（同一份 JSON 的 "quiz"）】`,
      `寫完詳解後，請順便替下面 ${ks.length} 個新的詞條出多益選擇題，寫在同一個 JSON 物件最外層的 "quiz"（和 extra_vocab 並列，不要放進 extra_vocab 裡，也不要另外產生檔案）。`,
      `要出題的詞條：${ks.map(k => JSON.stringify(k)).join('、')}`,
      '',
      '【出題規則】',
      QZ_RULES.sure,
      '2. 哪些選項算對有爭議、或想不出好題的，就不要出那一題，也不用說明。' + QZ_MULTI_RULE,
      QZ_RULES.opts,
      QZ_RULES.stem,
      '5. 不要出單純的中英對譯題（單字的意思程式已經會考）。',
      QZ_RULES.why,
      '7. 涵蓋目標：你這次寫的詳解裡，collocations、confusable、similar、derived、senses、pos_uses 的「每一筆」，grammar_note 的「每一段」（段與段之間空一行），以及 pattern、note，都至少被一題考到。同一項不用出兩題；一題真的同時考到幾項，就一起標。',
      '8. cov 標這一題實際考到哪幾項，寫「區塊:第幾筆」，從 1 算（例如 "collocations:2"、"grammar_note:1"；pattern 和 note 固定寫 "pattern:1"、"note:1"）。主要考的放第一個；沒有真正考到的不要標；每題至少一個。',
      '9. 每題只寫 cov、stem、opts、ans、why 五個欄位；id、文章代號、題型由合併程式自動補，不要寫。',
      '',
      '【依考點類型出題的提示】',
      ...Object.keys(nm).map(t => '・' + QZ_COV_HINT[t].replace(`（${t}）`, `（${nm[t]}）`).replace('列在 skipped', '不要出')),
      `"quiz" 的 key 和該筆詳解的 text 相同（小寫）；不要加其他字。`,
      ''
    ],
    sample: `, "quiz": { "（詞條，小寫）": [ { "cov": ["collocations:1"], "stem": "… ______ …", "opts": ["…", "…", "…", "…"], "ans": 0, "why": "…" } ] }`
  };
}
const qzCovMap = isSent => ({ col: ['pattern', '片語句型', 'p', '搭配'], pat: isSent ? ['sentence', '句型', 's', '句型'] : ['pattern', '片語句型', 'p', '句型'], gn: isSent ? ['sentence', '句型', 's', '文法重點'] : ['grammar_note', '文法', 'g', '文法'], cf: ['note', '重點', 'n', '易混淆'], sim: ['note', '重點', 'n', '近義'], der: ['note', '重點', 'n', '衍生字'], sn: ['note', '重點', 'n', '多義'], pos: ['note', '重點', 'n', '詞性用法'], note: ['note', '重點', 'n', '重點說明'], deep: ['note', '重點', 'n', '深入詳解'] }); // 考點類型 → [src, kind, id 碼, 名稱]
/* 一批好幾個字的出題提示詞（notes.js「🎯 AI 考題維護」的按週／按篇／按字母複製）：規則只寫一次，AI 只回一個檔案。
   為了縮短長度：詳解只附出題用得到的欄位（不含例句、音標、詞形、家族字），考點只列還沒出題的，文章只附字所在的那一句。
   Cs＝dnQbC() 的陣列；fname＝這一批專用的檔名（含 _quiz，json_merge 才認得；每批不同，不會互相蓋掉）。 */
const QZ_BATCH_DROP = new Set(['nw_done', 'ex_done', 'in_passage', 'usages', 'ipa', 'cefr', 'lemma', 'example', 'examples', 'extra_examples', 'forms', 'family', 'added']);
function qzBatchPrompt(Cs, fname) {
  const L = [], Ss = Cs.map(qzCovStat), types = new Set(), sent = C => !!(C.ex && C.ex.type === 'sentence');
  let nu = 0; Ss.forEach(S => { nu += S.uncovered.length; S.uncovered.forEach(p => types.add(p.id.split(':')[0])); });
  const anySent = Cs.some(sent), anyWord = Cs.some(C => !sent(C)), slim = (k, v) => QZ_BATCH_DROP.has(k) || v === '' || (Array.isArray(v) && !v.length) ? undefined : v;
  L.push(`你是 TOEIC 英語教材編輯。請替下面 ${Cs.length} 個單字／片語補寫 AI 選擇題，共 ${nu} 個考點還沒有題目。只新增題目，不改動現有題目。全部的題目放進「同一個」JSON 檔案。`, '');
  L.push('【出題品質規則】', QZ_RULES.sure,
    '2. 哪些選項算對有爭議時，不得勉強出題，改放進 skipped（寫 w、reason，說明跳過原因）。' + QZ_MULTI_RULE,
    QZ_RULES.opts, QZ_RULES.stem + (anySent ? '句型類（sentence）也可以出理解題，題幹不需要空格。' : ''),
    '5. 不要出單純的中英對譯題（單字的意思程式已經會考）；多義、詞性這類考點，用情境句考「這裡該用哪個意思或詞形」。',
    QZ_RULES.why,
    '7. 每個字列出的「待出題考點」，每一項都至少被一題考到（一題真的同時考到幾項，可以一起標）。只有答案有爭議、或想不出好題的考點，才放進 skipped。', '');
  const hints = [...types].filter(t => QZ_COV_HINT[t]).map(t => '・' + QZ_COV_HINT[t]);
  if (hints.length) L.push('【依考點類型出題的提示】', ...hints, '');
  const tbl = isSent => { const M = qzCovMap(isSent); return [...types].filter(t => M[t]).map(t => `  - ${t}（${M[t][3]}）→ src＝"${M[t][0]}"、kind＝"${M[t][1]}"、id 碼＝${M[t][2]}`); };
  L.push('【欄位規則】',
    '・cov：這一題「實際考到」的考點 ID（1 個或多個），只能從同一個字的「待出題考點」原樣複製「｜」前面的部分，不可以自己新增、改寫或翻譯。每題都必須有 cov。',
    '・src、kind、id 碼：跟著這題主要考的考點類型（考點 ID 冒號前面那段）走：',
    ...(anyWord ? tbl(false) : []), ...(anySent ? [anyWord ? '  type 是 sentence 的項目改用這張表：' : '', ...tbl(true)].filter(Boolean) : []),
    '・id：該字的「id 開頭」＋id 碼＋「-」＋編號。編號從該字「編號起始」裡同一個 id 碼的數字開始，依序往上，不可以重複。',
    '・w、a：照每個字標示的原樣填入（含大小寫與標點）。', '');
  Cs.forEach((C, i) => {
    const S = Ss[i], pre = `${S.aid}-${qzSlug(C.text)}-`, next = QZ_GEN_SRC.map(([, , , code]) => { let mx = 0; QZ_ITEMS.forEach(it => { if (it && typeof it.id === 'string' && it.id.startsWith(pre + code + '-')) { const n = parseInt(it.id.slice(pre.length + code.length + 1), 10); if (n > mx) mx = n; } }); return `${code}→${mx + 1}`; });
    L.push(`==================== ${i + 1}／${Cs.length} ====================`, `w＝${JSON.stringify(C.text)}　a＝"${S.aid}"　id 開頭＝${pre}　編號起始：${next.join('　')}`);
    if (C.ctx) L.push('文章裡的句子（只供參考情境，不要直接抄）：' + String(C.ctx).replace(/\s+/g, ' ').trim());
    L.push('詳解：' + JSON.stringify(C.ex, slim));
    if (S.uncovered.some(p => p.id.startsWith('deep:'))) S.recs.forEach(r => { L.push(`深入詳解（記錄 id＝${r.id}）｜問題：${r.q || ''}`, String(r.text || '').trim()); if (Array.isArray(r.quiz) && r.quiz.length) L.push('它自己附的練習題（請不要出雷同的題）：', ...r.quiz.map((x, j) => `  ${j + 1}) ${x && x.q}`)); });
    L.push(`待出題考點（${S.uncovered.length} 項）：`, ...S.uncovered.map(p => `- ${p.id}${/^(col|cf|sim|der|sn|pos):/.test(p.id) ? '' : '｜' + p.label}`));
    if (S.items.length) L.push(`已有的題目（${S.items.length} 題；不要輸出，新題請避免雷同）：`, ...S.items.map(it => '- ' + String(it.stem || '').replace(/\s+/g, ' ').slice(0, 90)));
    L.push('');
  });
  L.push('==================== 輸出 ====================',
    `・請直接產生「一個」可下載的 JSON 檔案，檔名必須剛好是 ${fname}（不要改名），${Cs.length} 個字的題目全部放在裡面。內容必須是合法 JSON：不含註解、不含 markdown 圍欄、不含多餘文字。`,
    `・如果你的環境無法產生檔案，才改成在單一 json 程式碼區塊內輸出同樣的內容，區塊上方只寫一行「請存成 ${fname}」。`,
    '・對話裡只用一兩句話回報（出了幾題、跳過幾題），不要再把題目貼一遍。',
    `・格式：{"quiz_items":[{"id":"…","a":"…","w":"…","src":"…","kind":"…","stem":"… ______ …","opts":["…","…","…","…"],"ans":0,"why":"…","cov":["…"]}],"skipped":[{"w":"…","reason":"…"}]}`,
    '・沒有 skipped 就給空陣列。篇幅不夠時，寧可少做後面幾個字，也不要輸出不完整的 JSON；沒做到的字寫進 skipped，下次會再出。');
  return L.join('\n');
}
function qzWordBankPrompt(C, mode) { // mode＝new（④ 出新題）／update（⑤ 增量更新）
  const S = qzCovStat(C), aid = S.aid, upd = mode === 'update', slug = qzSlug(C.text), lib = isLib(C.s), L = [];
  const next = {}; QZ_GEN_SRC.forEach(([k, , , code]) => { const pre = `${aid}-${slug}-${code}-`; let mx = 0; QZ_ITEMS.forEach(it => { if (it && typeof it.id === 'string' && it.id.startsWith(pre)) { const n = parseInt(it.id.slice(pre.length), 10); if (n > mx) mx = n; } }); next[code] = mx + 1; });
  L.push(`你是 TOEIC 英語教材編輯。請替單字／片語「${C.text}」${upd ? '更新它的 AI 題庫（增量更新：能保留的舊題原封不動，只處理有變動的部分）' : '補寫 AI 選擇題（只新增，不改動舊題）'}。這些題目會存進 quiz_items.json，和程式自動題、深入詳解的練習題混在同一個題庫。`, '');
  const ty = new Set(S.pts.map(p => p.id.split(':')[0])), isSent = !!(C.ex && C.ex.type === 'sentence');
  const MAP = qzCovMap(isSent);
  L.push('【出題品質規則】',
    QZ_RULES.sure,
    '2. 哪些選項算對有爭議時，不得勉強出題，改放進 skipped（寫 w、reason，說明跳過原因）。' + QZ_MULTI_RULE,
    QZ_RULES.opts,
    QZ_RULES.stem + (isSent ? '句型類（sentence）也可以出理解題，題幹不需要空格。' : ''),
    '5. 題目要涵蓋：單字詳解、常見搭配、文法、情境用法，以及深入詳解中的重要知識。不要出單純的中英對譯題（單字的意思程式已經會考）；多義、詞性這類考點，用情境句考「這裡該用哪個意思或詞形」。',
    QZ_RULES.why,
    '7. 涵蓋目標：' + (upd ? '讓考點清單裡每一項都至少被一題涵蓋（一題可以同時標多個 cov）；已涵蓋的考點不用重出。' : '讓「尚未出題」的考點每一項都至少被一題涵蓋（一題可以同時標多個 cov）；已涵蓋的考點不用重出。') + '只有答案有爭議、或想不出好題的考點，才放進 skipped 並說明原因，不要為了湊數硬出。', '');
  const hints = [...ty].filter(t => QZ_COV_HINT[t]).map(t => '・' + QZ_COV_HINT[t]);
  if (hints.length) L.push('【依考點類型出題的提示】', ...hints, '');
  L.push('【考點標記 cov 的規則】',
    '・下面的「考點清單」是程式從詳解產生的，每一項有一個固定的考點 ID。每題的 cov 填這一題「實際考到」的考點 ID（1 個或多個），只能從清單裡原樣複製，不可以自己新增、改寫或翻譯 ID。',
    '・不能標沒有真正考到的考點。一題只考一個規則就只標一個。',
    '・每題都必須有 cov；沒有適合的清單考點就不要出這一題。', '');
  L.push('【id、src、kind 的規則】',
    `・src 是「這一題考詳解的哪一段」，kind 是題型標籤，兩者都跟著這題「主要考的考點類型」走（cov 有多種類型時，以主要考的那一個為準）：`,
    ...[...ty].filter(t => MAP[t]).map(t => `  - ${t}（${MAP[t][3]}）→ src＝"${MAP[t][0]}"、kind＝"${MAP[t][1]}"、id 碼＝${MAP[t][2]}`),
    `・id 格式：${aid}-${slug}-<id 碼>-<編號>（例如 ${aid}-${slug}-${(MAP[[...ty][0]] || MAP.note)[2]}-${next[(MAP[[...ty][0]] || MAP.note)[2]]}）。`,
    `・新題的編號從下面開始，依序往上（不可以和現有題目重複，包含已淘汰的題）：${QZ_GEN_SRC.map(([k, , , code]) => `${code}→${next[code]}`).join('　')}。`,
    `・w 一律填 ${JSON.stringify(C.text)}（含大小寫與標點），a 一律填 "${aid}"。`, '');
  L.push('【這個字完整的詳解 JSON（最新）】', '```json', JSON.stringify(C.ex, (k, v) => (k === 'nw_done' || k === 'ex_done' || k === 'in_passage') ? undefined : v, 2), '```', '');
  L.push(lib ? '【所在文章全文】\n（這個字是 TSL 字庫的通用詳解，沒有所屬文章；請只依詳解內容出題。）' : '【所在文章全文（只供參考情境）】\n' + String(C.s.passage || '').trim(), '');
  if (S.recs.length) {
    L.push(`【這個字的深入詳解（${S.recs.length} 筆；文法、用法、比較與短文）】`);
    S.recs.forEach((r, i) => {
      L.push(`${i + 1}. 記錄 id＝${r.id}｜${r.type || ''}｜問題：${r.q || ''}${r.words && r.words.length > 1 ? '｜比較的字：' + r.words.join(' / ') : ''}`, String(r.text || '').trim(), ...(Array.isArray(r.examples) && r.examples.length ? ['例句：', ...r.examples.map(o => '- ' + (o.en || '') + (o.zh ? '（' + o.zh + '）' : ''))] : []));
      if (Array.isArray(r.quiz) && r.quiz.length) L.push('這筆深入詳解自己附的練習題（已經是題庫的一部分，請不要出重複或雷同的題）：', ...r.quiz.map((x, j) => `  ${j + 1}) ${x && x.q}`));
      L.push('');
    });
  } else L.push('【這個字的深入詳解】\n（目前沒有。）', '');
  L.push(`【考點清單（共 ${S.pts.length} 項；cov 只能用這些 ID）】`);
  if (S.pts.length) S.pts.forEach(p => L.push(`- ${p.id}｜${p.label}｜${S.have.has(p.id) ? '已涵蓋' : '尚未出題'}`)); else L.push('（沒有考點；請回傳空的 quiz_items，並在 skipped 說明。）');
  L.push('');
  const act = S.items;
  if (act.length) { L.push(`【現有 AI 題（${act.length} 題）${upd ? '' : '：新題的題幹與考法請避免重複'}】`, '```json', JSON.stringify(act.map(it => ({ id: it.id, src: it.src, kind: it.kind, stem: it.stem, opts: it.opts, ans: it.ans, why: it.why, cov: Array.isArray(it.cov) ? it.cov : null })), null, 2), '```', ''); }
  else L.push('【現有 AI 題】\n（目前沒有。）', '');
  if (upd) {
    const noCov = act.filter(it => !(Array.isArray(it.cov) && it.cov.length)).map(it => it.id);
    if (noCov.length) L.push(`【沒有 cov 的舊題（${noCov.length} 題）】`, noCov.join('、'), '請逐題判斷它實際考到清單裡的哪些考點，用「同一個 id、其他欄位原樣」輸出並補上 cov（只補 cov 不算改題）；如果這一題對不到任何清單考點，就依下面規則處理。', '');
    if (S.stale.length) L.push(`【失效的考點碼（${S.stale.length} 個）】`, S.stale.join('、'), '這些 ID 已經不在最新的考點清單裡（詳解改過）。用到它們的題目請對照最新清單重新標 cov（只改 cov 不換 id）；如果那一題考的內容已經不存在或不再正確，依下面規則淘汰。', '');
    L.push('【更新規則（增量更新，不要整批重寫）】',
      '・舊題仍然正確、cov 也有、詳解沒有影響它 → 不要輸出（保留）。',
      '・舊題只缺 cov、或只是文字潤飾而考點與正確答案都沒變 → 用「同一個 id」輸出新版本（會覆蓋舊題）。',
      `・舊題的正確答案或考的規則實質改變了 → 建立「新 id」輸出新題（編號接續上面的起始編號），同時把舊題「原樣抄回並加上 "retired": true」輸出（同一個 id，網頁就不再出這題，但作答紀錄會保留）。`,
      '・舊題已經不符合最新詳解（內容被刪除或改成相反）→ 同上：原樣抄回並加 "retired": true。',
      '・最新詳解有新增內容、對應考點目前「尚未出題」→ 補新題。優先補尚未出題的考點，已涵蓋的考點不需要再出題。',
      '・有爭議 → 放進 skipped 並說明原因。舊的單選題如果其實有兩個明確正解 → 舊題淘汰，用新 id 改出複選題。',
      '・不可以隨意更換仍然有效的舊題 id（id 是作答紀錄的鍵）。', '');
  } else {
    L.push('【新增規則】',
      '・只新增題目，不要改動、也不要輸出任何現有題目。',
      S.uncovered.length ? '・為「尚未出題」的考點出題；已涵蓋的考點不需要再出。想不出好題或有爭議的考點放進 skipped 並說明原因。' : '・所有考點都已有題目涵蓋；只有在能出出不重複、品質好的新考法時才新增，否則回傳空的 quiz_items。', '');
  }
  L.push('【輸出】',
    `・請直接產生一個「可下載的 JSON 檔案」，檔名必須剛好是 ${aid}_quiz.json（不要改名、不要加日期或編號），用檔案附件或下載連結交給我。檔案內容必須是合法 JSON：不含註解、不含 markdown 圍欄、不含多餘文字。不要輸出 lv 或難度欄位。`,
    `・如果你的環境無法產生檔案，才改成在單一 json 程式碼區塊內輸出同樣的內容，區塊上方只寫一行「請存成 ${aid}_quiz.json」。`,
    '・對話裡只用一兩句話回報（出了幾題、跳過幾題），不要再把題目貼一遍。',
    `・格式：{"a":"${aid}","quiz_items":[{"id":"…","a":"${aid}","w":${JSON.stringify(C.text)},"src":"${(MAP[[...ty][0]] || MAP.note)[0]}","kind":"${(MAP[[...ty][0]] || MAP.note)[1]}","stem":"…","opts":["…","…","…","…"],"ans":0,"why":"…","cov":["…"]}],"skipped":[{"w":${JSON.stringify(C.text)},"reason":"…"}]}${upd ? '；淘汰的舊題多一個欄位 "retired": true' : ''}`,
    '・沒有 skipped 就給空陣列；不要輸出整份資料。',
    '・拿到檔案後，我會放在 daily.json 同資料夾，再用 json_merge_合併JSON.py（選「綜合測驗題」）合併。');
  return L.join('\n');
}
function qzWordQuizData(C) { // 「📦 資料」面板：這個字的 AI 題庫（有效／已淘汰分開）、深入詳解自己的練習題、待處理的題目回報
  const keys = new Set([qzKey(C.text), qzKey((C.ex && C.ex.lemma) || C.text)]);
  const all = QZ_ITEMS.filter(it => it && keys.has(qzKey(it.w || '')));
  const reps = (typeof dnReports === 'function' ? dnReports() : []).filter(r => r.kind === 'quiz' && (r.status === 'open' || r.status === 'fixing') && r.snap && keys.has(qzKey(r.snap.w || '')));
  const recs = window.dpWordRecs ? window.dpWordRecs(C.text) : [];
  return { a: idOf(C.s), w: C.text, 說明: 'quiz_items＝目前有效的 AI 題；retired_items＝已淘汰的舊題（不再出題，但作答紀錄還在，id 不可重複使用）；deep_practice＝深入詳解自己附的練習題（來源是「深入詳解題」，不在 quiz_items.json）；reports＝還沒處理的題目回報。cov＝這題考到的詳解考點 ID，沒有 cov 的是舊題（網頁顯示「無法判斷」）。',
    quiz_items: all.filter(it => !it.retired), retired_items: all.filter(it => it.retired),
    deep_practice: recs.map(r => ({ 深入詳解記錄: r.id, 問題: r.q, 練習題: r.quiz })).filter(o => Array.isArray(o.練習題) && o.練習題.length),
    reports: reps.map(r => ({ ref: r.ref, kind: r.snap.kind, 回報: r.note, 題幹: r.snap.q, 選項: r.snap.opts, 正解: r.snap.ans, 回報人選: r.snap.sel })) };
}
function qzWordCovData(C) { // 「📦 資料」面板：這個字的考點清單與涵蓋狀態
  const S = qzCovStat(C);
  return { a: S.aid, w: C.text, 說明: '考點清單由程式從詳解產生；cov 只能用這些 ID。狀態：covered＝已有 AI 題涵蓋、uncovered＝尚未出題、stale＝AI 題的 cov 裡有、但目前清單已不存在的 ID（詳解改過）。legacy_items＝沒有 cov 的舊 AI 題（無法判斷涵蓋了什麼）。',
    統計: { 考點總數: S.pts.length, 已涵蓋: S.covered.length, 尚未出題: S.uncovered.length, AI題數: S.items.length, 無法判斷的舊題: S.legacy, 失效的考點碼: S.stale.length },
    points: S.pts.map(p => ({ id: p.id, label: p.label, status: S.have.has(p.id) ? 'covered' : 'uncovered' })), stale: S.stale,
    legacy_items: S.items.filter(it => !(Array.isArray(it.cov) && it.cov.length)).map(it => it.id) };
}
function qzWordBankCopy(mode) {
  const C = typeof dnReviseCtx === 'function' ? dnReviseCtx() : null; if (!C) return;
  const t = qzWordBankPrompt(C, mode), S = qzCovStat(C);
  auCopy(t); dnToast((mode === 'update' ? '已複製「更新 AI 題庫」提示詞' : '已複製「出題庫」提示詞') + '（考點 ' + S.pts.length + '、現有 AI 題 ' + S.items.length + '），貼給 AI');
}
function qzWordQuizDl() { // 詳解頁回報視窗的「⬇ 這個字的測驗題」：這個字的 AI 補寫題＋待處理回報，存成 JSON 附件
  const C = typeof dnReviseCtx === 'function' ? dnReviseCtx() : null; if (!C) return;
  const keys = new Set([qzKey(C.text), qzKey((C.ex && C.ex.lemma) || C.text)]), aid = idOf(C.s);
  const items = QZ_ITEMS.filter(it => it && keys.has(qzKey(it.w || ''))), reports = dnReports().filter(r => r.kind === 'quiz' && (r.status === 'open' || r.status === 'fixing') && r.snap && keys.has(qzKey(r.snap.w || '')));
  if (!items.length && !reports.length) { dnToast('這個字沒有測驗題或題目回報'); return; }
  qzSave(`${aid}_${qzSlug(C.text)}_quiz_current.json`, new Blob([JSON.stringify({ a: aid, quiz_items: items, reports }, null, 2)], { type: 'application/json' })); dnToast('已下載「' + C.text + '」的測驗題與回報');
}
/* 詳解頁「重整提示詞」（notes.js dnRevisePrompt）會呼叫這個：附上這個字現有的 AI 補寫題＋還沒處理的題目回報；沒有就回 []。
   AI 發現題目要修時，另外輸出 w?d?_quiz.json（格式和「請 AI 補寫重點／片語題」一樣，id 不變），用 json_merge_合併JSON.py 的「綜合測驗題」合併。 */
function qzReviseLines(C, now) {
  try {
    const keys = new Set([qzKey(C.text), qzKey((C.ex && C.ex.lemma) || C.text)]), aid = idOf(C.s);
    const items = QZ_ITEMS.filter(it => it && !it.retired && keys.has(qzKey(it.w || '')));
    const reps = (typeof dnReports === 'function' ? dnReports() : []).filter(r => r.kind === 'quiz' && (r.status === 'open' || r.status === 'fixing') && r.snap && keys.has(qzKey(r.snap.w || '')));
    if (!items.length && !reps.length) return [];
    const O = ['【這個字的測驗題（綜合測驗）：改詳解時要一起檢查】',
      '- 下面是題庫裡和這個字有關的 AI 補寫題（來自 quiz_items.json），以及還沒處理的題目回報。詳解是題目的根據：你改了 grammar_note／pattern／note 等內容後，若某題的答案、干擾選項或解析跟著不對，或回報指出題目有問題，請「另外」輸出 ' + aid + '_quiz.json（和 ' + aid + '_extra.json 是兩個檔案）：{"a":"' + aid + '","quiz_items":[…]}，只放要修的題；沒有題目要修就不要輸出這個檔案。修題的 id 規則：只改文字、或只是修正干擾選項，而「正確答案和考的規則」都沒變 → id 照原樣（同一個 id 會覆蓋舊題）；正確答案或考的規則實質改變 → 用新 id（編號接在該字現有最大編號之後）輸出新題，並把舊題「原樣抄回再加 "retired": true」（網頁不再出舊題，作答紀錄才不會亂掉）。每題的 cov（考點 ID）原樣保留；若修完後考的考點變了，請省略這一題的 cov、不要自己編（之後用詳解頁的「更新 AI 題庫」補）。',
      '- ' + QZ_MULTI_RULE,
      '- 題目規則：' + QZ_CASE_RULE + '4 個選項，單選題只有 1 個正確；不算正解的選項必須在文法或用法上「確實錯誤」，不可以是放進句子也說得通的近義字、family 或 similar 裡的字；why 用繁體中文 1–2 句，說明規則與其他選項為什麼錯；opts 的順序不重要，ans 是正解在 opts 裡的位置（從 0 算）。',
      '- 回報裡 src＝auto 的是「程式自動出的題」（不在 quiz_items.json，AI 不能直接改題目）：請在聊天裡說明問題出在詳解的哪個欄位（例如 en／zh 的寫法讓兩個選項都符合），能靠改詳解解決的就在 ' + aid + '_extra.json 修正，其餘說明即可。'];
    if (items.length) O.push('', '【現有 AI 補寫題（' + items.length + ' 題）】', '```json', JSON.stringify(items.map(it => ({ id: it.id, a: it.a, w: it.w, src: it.src, kind: it.kind, stem: it.stem, opts: it.opts, ans: it.ans, why: it.why, cov: Array.isArray(it.cov) ? it.cov : undefined })), null, 2), '```');
    if (reps.length) { O.push('', '【還沒處理的題目回報（' + reps.length + ' 筆）】'); reps.forEach(r => { const s = r.snap; O.push('- ' + (s.src === 'ai' ? 'AI 補寫題 id＝' : '程式自動題 key＝') + r.ref + (now ? '｜回報碼＝' + dnRpTok(r, now) : '') + '｜' + (s.kind || '') + '｜回報：' + String(r.note || '').replace(/\s+/g, ' '), '  題幹：' + s.q, '  選項：' + (s.opts || []).map((t, i) => 'ABCD'[i] + '. ' + t + (qzHas(s.ans, i) ? '（正解）' : '') + (qzHas(s.sel, i) && !qzHas(s.ans, i) ? '（回報人選）' : '')).join('　')); }); }
    O.push('');
    return O;
  } catch (e) { return []; }
}
document.addEventListener('keydown', e => {
  if (typeof cur === 'undefined' || cur.view !== 'quiz' || QZ.st !== 'run' || /INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || '')) return;
  const q = QZ.qs[QZ.i]; if (!q) return;
  if (QZ.picked == null) { if (qzIsX(q)) return; if (/^[1-4]$/.test(e.key) && q.opts[+e.key - 1]) { e.preventDefault(); qzAnswer(+e.key - 1); } else if (e.key === 'Enter' && qzMulti(q) && (e.target || {}).tagName !== 'BUTTON') { e.preventDefault(); qzCheck(); } else if (e.key === 'p' || e.key === 'P') { if (q.au) qzPlay(); else if (q.stemAu) qzSay('s'); } }
  else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); qzNext(); }
});

/* ======================= 單字小測驗（詳解頁：標題下方的 🧪 按鈕＋底部的測驗現況卡片）=======================
   只考這一個字，成績與「綜合測驗 → 🔤 單字測驗」同步。
   同步原理：綜合測驗每一題的紀錄鍵＝文章id|字|面向|雜湊（localStorage 的 toeicQuizV1），題目的 q.w＝這個字的 key。
     這裡從 qzBuild(x) 的題池篩出 q.w === 這個字，作答照樣走 qzRecord → 兩邊寫同一份紀錄（抽題比例、📊 測驗紀錄、題庫通過率都互通）。
   不寫「整回紀錄」（S|…）：單字小測驗只有幾題，寫了會蓋掉整篇文章的「最近一次 xx%／✓ 已通過」。
     以 QZ.wo（這個字的 key）判斷目前是不是單字小測驗：qzNext 不呼叫 qzSaveSession、qzExit 與結果頁的按鈕改回詳解。
   卡片內容：掌握度／已考題數／累計答對率、答對・答錯・未考進度條、依題型統計、題目明細（可篩選）、「只考弱點」。
   掌握度＝這個字「考過的題」裡最近一次答對的比例；至少考過 8 題且 ≥ 80%（QZ_PASS）顯示「✓ 已掌握」。
   只在「詳解頁、字或片語、這篇文章能出 ≥ 3 題」時顯示；句型、單字庫的字不出。卡片預設收合，手動打開。
   本篇文章頁（「🧪 綜合測驗」便利貼按鈕那一排下方）也有一張「📚 本篇單字測驗現況」：全部單字的掌握度、逐字列表（點字開詳解）、考本篇全部單字（QZ.wo＝'*'）。
   詳解頁：電腦版右上角「← 返回」旁邊（手機版在標題下方）有「← 上一個／下一個 →」，鍵盤 ← → 也能切換（切換不增加返回堆疊）。
     順序＝「外面列表目前的順序」：文章頁（或入庫總覽等）畫好列表時，wqCapture 從畫面上抓出每個項目（onclick 的 dnOpenVocab／dnOpenExtra、或 dnGoExtra／dnOpenPhraseEl 的 data 屬性）的先後順序存進 WQ.order，
     所以不管外面選「原順序／等級／字母／練習度／入庫時間」哪一種，詳解裡都照同一個順序走；外面換排序、列表重畫就重新抓。找不到外面的列表（直接開網址進詳解…）才退回「本篇核心單字 → extra_vocab」的順序。
     抓不準時：console 執行 wqOrderDump() 看抓到的順序。 */
const WQ = { order: null, n: 8, na: 10, min: 3, cache: new Map(), f: 'all', lim: 15, open: false, card: false, aOpen: false, wk: '' }; // n＝單字一回題數；na＝本篇全部單字一回題數；card／aOpen＝卡片展開狀態（預設收合）

function wqKey(e) { return qzKey(e.lemma || e.text); } // 與 quiz.js qzVocab 的 wk 相同

function wqGroups(x) { // 這一篇的題池依字分組（有快取；詳解資料或 AI 補寫題變了就重建）
  const aid = idOf(x), sig = aid + '|' + (typeof QZ_ITEMS !== 'undefined' ? QZ_ITEMS.length : 0) + '|' + (window.dpSig ? window.dpSig() : '') + '|' + qzExtras(x).length + '|' + (x.vocab || []).length + '|' + qzBorrowed(x).map(o => qzKey(o.e.text) + '@' + idOf(o.src)).join(',');
  const c = WQ.cache.get(aid); if (c && c.sig === sig) return c.g;
  const g = new Map();
  try { qzBuild(x, true).forEach(q => { if (!q.w) return; if (!g.has(q.w)) g.set(q.w, []); g.get(q.w).push(q); }); } catch (e) { console.error('wordquiz', e); }
  WQ.cache.set(aid, { sig, g }); return g;
}
const wqUsable = q => !(qzIsSpeak(q) && qzNoMic()) && !(QZ.nosnd && (qzIsSpeak(q) || q.lis || q.sec === 'listen')); // 沒麥克風／勾了不出口說題 → 不算進這個字的題數

function wqWords(x) { // 本篇的字／片語（順序：核心單字，再接 extra_vocab）→ [{ key, text, det }]；key＝題庫的 q.w，det＝開詳解用的 cur.det
  const V = x.vocab || [], vk = new Set(V.map(v => qzKey(v.word))), out = [], seen = new Set();
  const add = (key, text, det) => { if (!key || seen.has(key)) return; seen.add(key); out.push({ key, text, det }); };
  V.forEach((v, i) => { const k = qzKey(v.word), ex = qzExtras(x).find(e => e && e.type !== 'sentence' && qzKey(e.text) === k) || (typeof dnFindExtraAny === 'function' ? [dnFindExtraAny(x, v.word)].find(e => e && e.type !== 'sentence') : null); add(qzKey(ex ? (ex.lemma || ex.text) : v.word), v.word, { kind: 'vocab', i }); });
  const cut = qzCut(x); // 移走的延伸單字不列
  qzExtras(cut ? cut.x : x).forEach(e => { if (!e || e.type === 'sentence' || !e.text || vk.has(qzKey(e.text))) return; add(qzKey(e.lemma || e.text), e.text, { kind: 'extra', text: e.text }); });
  if (typeof dnMarksOf === 'function' && typeof dnExtraSrc === 'function') dnMarksOf(idOf(x)).forEach(m => { // 本篇入庫、但詳解寫在別篇的字（例如 W1D1 的 revised → W2D4）
    if (m.type === 'sentence') return;
    const s = dnExtraSrc(x, m.text), e = s && dnFindExtra(s, m.text);
    if (e) add(qzKey(e.lemma || e.text), m.text, { kind: 'extra', text: m.text });
  });
  return out;
}

/* ----- 單字小測驗的題庫來源（QZ_CATP.wsrc）：只過濾「這一回考哪些題」與「統計算哪些題」，不動題目鍵與作答紀錄 -----
   電腦題＝computer；AI 題＋深入詳解題＝ai 模式的合併題庫（統計時仍分開顯示題數）。
   自動：AI＋深入詳解題 ≥ WQ.min 就只考這些，否則只考電腦題（不混在同一回合）。
   整篇「考本篇全部單字」（方案 B）：整回合統一來源；自動／AI 模式只納入 AI＋深入詳解題 ≥ WQ.min 的字，不足的字略過，不偷偷改考電腦題；
   自動模式整篇沒有任何字達標才整回合退回電腦題；AI 模式沒有任何字達標就只提示、不開始。 */
const wqSrcSet = () => QZ_CATP.wsrc === 'computer' || QZ_CATP.wsrc === 'ai' ? QZ_CATP.wsrc : 'auto';
const wqSplit = qs => { const by = { computer: [], ai: [], deep: [] }; qs.forEach(q => { by[qzOrgOf(q)].push(q); }); return by; };
const wqOrgIn = (q, mode) => mode === 'ai' ? qzOrgOf(q) !== 'computer' : qzOrgOf(q) === 'computer';
function wqWordPool(x, wk) { // 這個字目前採用的題庫 → { setting, mode: 'ai'|'computer', qs, cnt, total, short, fb, note }
  const qs = (wqGroups(x).get(wk) || []).filter(wqUsable), by = wqSplit(qs), aiAll = by.ai.concat(by.deep), S = wqSrcSet();
  let mode, fb = false;
  if (S === 'computer') mode = 'computer'; else if (S === 'ai') mode = 'ai'; else if (aiAll.length >= WQ.min) mode = 'ai'; else { mode = 'computer'; fb = true; }
  const pool = mode === 'ai' ? aiAll : by.computer, short = mode === 'ai' && pool.length < WQ.min;
  const note = S === 'computer' ? '只考電腦題。' : S === 'ai' ? (short ? `AI 題＋深入詳解題只有 ${aiAll.length} 題，至少要 ${WQ.min} 題才能開始測驗。可改選「自動」或「只考電腦題」。` : '只考 AI 題＋深入詳解題。') : (fb ? `自動：這個字的 AI 題＋深入詳解題只有 ${aiAll.length} 題（不足 ${WQ.min} 題），改考電腦題。` : `自動：AI 題＋深入詳解題有 ${aiAll.length} 題（達 ${WQ.min} 題），只考這些。`);
  return { setting: S, mode, qs: pool, cnt: { ai: by.ai.length, deep: by.deep.length, computer: by.computer.length }, total: qs.length, short, fb, note };
}
function wqArtPlan(x) { // 本篇全部單字：整回合統一來源 → { setting, mode, words: [{ w, qs }], skipped: [w…], keys, cnt, total, fb, note }
  const g = wqGroups(x), S = wqSrcSet(), info = [], cnt = { ai: 0, deep: 0, computer: 0 };
  wqWords(x).forEach(w => { const qs = (g.get(w.key) || []).filter(wqUsable); if (!qs.length) return; const by = wqSplit(qs); cnt.ai += by.ai.length; cnt.deep += by.deep.length; cnt.computer += by.computer.length; info.push({ w, by, aiAll: by.ai.concat(by.deep) }); });
  const ok = info.filter(o => o.aiAll.length >= WQ.min);
  const mode = S === 'computer' ? 'computer' : S === 'ai' ? 'ai' : (ok.length ? 'ai' : 'computer'), fb = S === 'auto' && mode === 'computer';
  const words = (mode === 'ai' ? ok : info.filter(o => o.by.computer.length)).map(o => ({ w: o.w, qs: mode === 'ai' ? o.aiAll : o.by.computer }));
  const skipped = mode === 'ai' ? info.filter(o => !ok.includes(o)).map(o => o.w) : [];
  const total = cnt.ai + cnt.deep + cnt.computer;
  const note = mode === 'computer' ? (fb ? `自動：本篇沒有任何字的 AI 題＋深入詳解題達 ${WQ.min} 題，整回合改考電腦題。` : '只考電腦題。')
    : `${S === 'auto' ? '自動：' : ''}整回合只考 AI 題＋深入詳解題；納入 ${words.length} 個字${skipped.length ? `，略過 ${skipped.length} 個字（AI 題＋深入詳解題不足 ${WQ.min} 題）` : ''}。${words.length ? '' : `目前沒有任何字達標，無法開始。可改選「自動」或「只考電腦題」。`}`;
  return { setting: S, mode, words, skipped, keys: new Set(words.map(o => o.w.key)), cnt, total, fb, note };
}
function wqSrcHtml(P) { // 題庫來源切換（單字卡片與文章面板共用）＋三種來源的題數＋這一回採用的來源
  const c = (k, t) => `<button onclick="wqSetSrc('${k}')" class="${dnSm} ${P.setting === k ? '!bg-indigo-600 !text-white !border-indigo-600' : ''}">${t}</button>`;
  return `<div class="mt-3"><p class="text-xs text-slate-500 mb-1">題庫來源（只影響單字小測驗）</p><div class="flex flex-wrap gap-2">${c('auto', '自動')}${c('computer', '只考電腦題')}${c('ai', '只考 AI 題')}</div>
    <p class="text-xs text-slate-500 mt-1.5">🤖 AI 題：${P.cnt.ai} 題・📘 深入詳解題：${P.cnt.deep} 題・⚙️ 電腦題：${P.cnt.computer} 題</p>
    <p class="text-[0.6875rem] ${P.short || (P.words && !P.words.length) ? 'text-amber-700 dark:text-amber-400' : 'text-slate-400'} mt-0.5">${esc(P.note)}「只考 AI 題」＝AI 題＋深入詳解題。</p></div>`;
}
function wqSetSrc(v) { if (v !== 'auto' && v !== 'computer' && v !== 'ai') return; QZ_CATP.wsrc = v; qzCatPrefSave(); WQ.card = true; WQ.aOpen = true; render(); }
function wqEmptyMsg(x, wk, weak) { // wqPick 挑不到題時的提示（來源不足要講清楚，不偷偷換來源）
  if (wk === '*') { const P = wqArtPlan(x); if (!P.words.length) return P.setting === 'ai' ? `沒有任何單字的 AI 題＋深入詳解題達 ${WQ.min} 題，無法開始（可改選「自動」或「只考電腦題」）` : '這一篇沒有可出的題目'; }
  else { const P = wqWordPool(x, wk); if (P.short) return `這個字的 AI 題＋深入詳解題只有 ${P.cnt.ai + P.cnt.deep} 題（至少要 ${WQ.min} 題），無法開始；可改選「自動」或「只考電腦題」`; }
  return weak ? '沒有答錯或沒考過的題了 🎉' : '這個字沒有可出的題目';
}
function wqStats(x, wk) { // 這個字每一題的作答狀態與彙總（只算目前題庫來源的題；wqWordPool）
  qzReload(); const rm = qzRecMap(), P = wqWordPool(x, wk);
  const rows = P.qs.map(q => { const r = rm.get(q.key) || null; return { q, r, st: !r ? 'never' : (r.last ? 'right' : 'wrong') }; });
  const s = { rows, pool: P, n: rows.length, never: 0, wrong: 0, right: 0, att: 0, ok: 0, lastT: 0 };
  rows.forEach(o => { s[o.st]++; if (o.r) { s.att += o.r.n || 0; s.ok += o.r.ok || 0; if ((o.r.t || 0) > s.lastT) s.lastT = o.r.t; } });
  s.tried = s.right + s.wrong; s.pct = s.tried ? Math.round(s.right / s.tried * 100) : 0; s.acc = s.att ? Math.round(s.ok / s.att * 100) : 0;
  s.pass = s.tried >= Math.min(WQ.n, s.n) && s.right / Math.max(1, s.tried) >= QZ_PASS;
  return s;
}

function wqPick(x, wk, weak) { // 重新建題（題目物件每回都用新的），再依 新題／錯題／複習 比例挑 WQ.n 題；同字不設上限。weak＝只從沒考過／答錯的題抽
  qzReload(); const rm = qzRecMap();
  const all = wk === '*', P = all ? wqArtPlan(x) : wqWordPool(x, wk), ks = all ? P.keys : null; // 先決定這一回用哪個來源／哪些字，再從新建的題池裡取
  if (all ? !P.words.length : P.short) return [];
  let pool = qzBuild(x, true).filter(q => (all ? ks.has(q.w) : q.w === wk) && wqUsable(q) && wqOrgIn(q, P.mode)); if (weak) pool = pool.filter(q => qzBucketOf(rm, q) !== 'right'); if (WQ.only === 'sv') pool = pool.filter(qzIsSpeak); if (WQ.kind) pool = pool.filter(q => q.kind === WQ.kind); if (!pool.length) return [];
  if (all) return qzSelect(pool, { vocab: 1, listen: 1, sent: 1 }, Math.min(WQ.na, pool.length)); // 本篇全部單字：沿用綜合測驗的選題（每字 1–3 題、相鄰不同字）
  const ctx = { wc: {}, base: new Set(), taken: new Set(), capOf: () => Infinity };
  const k = Math.min(WQ.kind ? QZ_CATP.n : WQ.n, pool.length); let got = qzSecPick(pool, k, ctx, rm);
  if (!WQ.kind && !qzNoMic() && !got.some(q => q.mode === 'sv')) { // 開了麥克風卻沒抽到口說題 → 換一題口說進來
    const svs = pool.filter(q => q.mode === 'sv'); if (svs.length) {
      const s = svs[Math.floor(Math.random() * svs.length)], j = got.map(q => q.base !== s.base).lastIndexOf(true);
      if (j >= 0 && got.length >= k) got[j] = s; else got.push(s);
    }
  }
  return got;
}

function wqRun(x, wk, t, weak) {
  if (!QZ_READY) { const o = WQ.only, v = cur.view; dnToast('考題載入中，好了就開始'); qzEnsure().then(() => { if (cur.view !== v || !QZ_READY) return; WQ.only = o; try { wqRun(x, wk, t, weak); } finally { WQ.only = null; } }); return; }
  const qs = wqPick(x, wk, weak); if (!qs.length) { dnToast(wqEmptyMsg(x, wk, weak)); return false; }
  qzStopAudio();
  QZ.demo = false; QZ.cat = null; QZ.catHome = null;
  QZ.x = x; QZ.a = idOf(x); QZ.part = 'word'; QZ.wo = wk; QZ.woT = t || wk; QZ.woW = !!weak; QZ.woK = WQ.kind || null; QZ.pool = null;
  QZ.qs = qs; QZ.i = 0; QZ.picked = null; QZ.res = []; QZ.X = null; QZ.skip = 0; QZ.t0 = Date.now(); QZ.st = 'run';
  return true;
}
function wqStart(weak) { // 詳解頁的「開始」（weak＝1 只考弱點）
  const D = dnDetailData(); if (!D || !D.e) return;
  const qx = (D.src && !isLib(D.src)) ? D.src : D.x; // 題池取「詳解所在那一篇」
  if (!wqRun(qx, wqKey(D.e), D.e.text, weak)) return;
  QZ.woL = false;
  cur.w = qx.week; cur.d = qx.day; // qzRender 會比對 cur 和 QZ.x，不一致就把測驗重設回設定頁
  dnNav('quiz'); // dnNav 記的是畫面上那一篇（例如 W1D1 的詳解），返回時會回到原處
}
function wqStartArt(weak) { // 文章頁的「考本篇全部單字」
  const x = find(cur.w, cur.d); if (!x) return;
  if (!wqRun(x, '*', '本篇全部單字', weak)) return;
  dnNav('quiz');
}
function wqAgain() { // 單字小測驗結果頁的「再考一回」：同一個範圍重新抽題（沒有題可抽時 wqRun 會提示，停在結果頁）
  let ok; WQ.kind = QZ.woK || null; try { ok = wqRun(QZ.x, QZ.wo, QZ.woT, QZ.woW); } finally { WQ.kind = null; } if (!ok) return;
  render(); qzTop();
}
function wqBack() { // 單字小測驗的「回到詳解／回到文章」：清掉小測驗狀態，回到進來前的頁面
  qzStopAudio(); QZ.wo = null; QZ.X = null; QZ.pool = null; QZ.st = 'setup';
  up();
}
/* ----- 單字總覽卡片的「🧪 小測驗」按鈕（取代「詳解 ›」；點單字仍可進詳解）----- */
function wqCardTarget(x, text, type) { // 和詳解頁同一套判斷 → { qx, wk }；不能考（句子、沒詳解的句型、少於 WQ.min 題）回傳 null
  const ex = dnFindExtraAny(x, text), t = (ex && ex.type) || type || (/\s/.test(text) ? 'phrase' : 'word');
  if (t !== 'word' && t !== 'phrase') return null;
  const src = ex ? dnExtraSrc(x, text) : null, qx = (src && !isLib(src)) ? src : x;
  if (!qx.passage) return null; // TSL 字庫（isLib）也可以考：成績記在 w0d1
  const wk = wqKey({ lemma: ex && ex.lemma, text });
  return wqWordPool(qx, wk).total >= WQ.min ? { qx, wk } : null; // 三種來源合計達標才顯示；實際能不能開始看目前題庫來源（wqWordPool）
}
function wqBtn(x, text, type, cls, fallback) { // 能考 → 小測驗按鈕（底色＝進度：綠＝最近一次答對、紅＝答錯、空白＝沒考過）；不能考 → 原本的按鈕
  let ok = null, s = null; try { ok = wqCardTarget(x, text, type); if (ok) s = wqStats(ok.qx, ok.wk); } catch (e) { console.error(e); }
  if (!s) return fallback;
  if (!s.n) return s.pool.short ? `<button onclick="wqStartCard(this)" data-q="${esc(idOf(x))}" data-t="${esc(text)}" data-ty="${esc(type || '')}" class="${cls}" title="${esc(s.pool.note)}">🧪 小測驗（AI 題不足）</button>` : fallback;
  const g = s.right / s.n * 100, r = g + s.wrong / s.n * 100;
  const bg = `linear-gradient(to right, rgba(16,185,129,.4) ${g}%, rgba(244,63,94,.35) ${g}% ${r}%, transparent ${r}%)`;
  return `<button onclick="wqStartCard(this)" data-q="${esc(idOf(x))}" data-t="${esc(text)}" data-ty="${esc(type || '')}" class="${cls}" style="background-image:${bg}" title="答對 ${s.right}・答錯 ${s.wrong}・沒考 ${s.never}">${s.right === s.n ? '✅' : '🧪'} 小測驗 ${s.right}/${s.n}${s.wrong ? `（錯 ${s.wrong}）` : ''}</button>`;
}
function wqStartCard(el) {
  const x = dnArt(el.dataset.q), t = x && wqCardTarget(x, el.dataset.t, el.dataset.ty); if (!t) return;
  if (!wqRun(t.qx, t.wk, el.dataset.t)) return;
  QZ.woL = true; cur.w = t.qx.week; cur.d = t.qx.day;
  dnNav('quiz');
}
function wqOpenWord(key) { // 文章頁的逐字列表 → 開該字詳解（和 dnOpenVocab／dnOpenExtra 一樣會記住返回位置）
  const x = find(cur.w, cur.d), w = x && wqWords(x).find(o => o.key === key); if (!w) return;
  const pd = cur.det; cur.det = w.det; dnNav('detail', pd);
}
function wqNav(D) { // 目前這個字在「外面列表順序」的位置 → { list, idx, src }；外面沒有列表就用本篇字表；都不在（句型卡等）→ null
  if (!D || !D.x || !D.e) return null;
  const ks = new Set([D.e.text, D.e.at, D.e.lemma].filter(Boolean).map(qzKey)), aid = idOf(D.x), O = WQ.order && WQ.order.items;
  if (O) { let idx = O.findIndex(it => it.qid === aid && ks.has(qzKey(it.text))); if (idx < 0) idx = O.findIndex(it => ks.has(qzKey(it.text))); if (idx >= 0) return { list: O, idx, src: 'list' }; }
  const list = wqWords(D.x), k = wqKey(D.e), idx = list.findIndex(o => o.key === k || qzKey(o.text) === qzKey(D.e.text));
  return idx < 0 ? null : { list, idx, src: 'art' };
}
function wqGo(dir) { // 詳解頁：上一個／下一個單字（直接換掉這一筆詳解，不加返回堆疊）
  let D = null; try { D = dnDetailData(); } catch (e) {} const nv = wqNav(D); if (!nv || nv.list.length < 2) return;
  const t = nv.list[(nv.idx + dir + nv.list.length) % nv.list.length];
  qzStopAudio();
  const a = t.qid && typeof dnArt === 'function' ? dnArt(t.qid) : null; if (a && (cur.w != a.week || cur.d != a.day)) { cur.w = a.week; cur.d = a.day; } // 外面列表是跨文章的（入庫總覽等）→ 先切到那一篇
  cur.det = t.det; try { if (typeof push === 'function') push(); } catch (e) {} render(); window.scrollTo({ top: 0 });
}
/* ----- 抓「外面列表」的順序 ----- */
const wqInProse = el => { // 文章內文裡的標示字（在長段落或一整串文字裡）不是列表項目
  const p = el.closest('p'); if (p && p.textContent.length > 120) return true;
  if (/^(SPAN|MARK|U|B|I|EM|STRONG|A)$/.test(el.tagName)) { let n = 0; [...(el.parentNode ? el.parentNode.childNodes : [])].forEach(c => { if (c.nodeType === 3) n += c.textContent.trim().length; }); if (n >= 25) return true; }
  return false;
};
function wqCapture() {
  const m = document.getElementById('main'); if (typeof cur === 'undefined' || !m || cur.view === 'detail' || cur.view === 'quiz') return;
  const x0 = typeof find === 'function' ? find(cur.w, cur.d) : null, items = [], seen = new Set();
  m.querySelectorAll('[onclick]').forEach(el => {
    const oc = el.getAttribute('onclick') || '', ds = el.dataset; let it = null, mt;
    if ((mt = /dnOpenVocab\(\s*(\d+)\s*\)/.exec(oc))) { const v = x0 && x0.vocab && x0.vocab[+mt[1]]; if (v) it = { qid: idOf(x0), det: { kind: 'vocab', i: +mt[1] }, text: v.word }; }
    else if ((mt = /dnOpenExtra\(\s*(['"])(.*?)\1\s*,\s*(['"])(.*?)\3\s*\)/.exec(oc))) it = { qid: mt[2], det: { kind: 'extra', text: mt[4] }, text: mt[4] };
    else if (/dnGoExtra\(/.test(oc) && ds.q) { if (ds.i != null && ds.i !== '') { const a = typeof dnArt === 'function' ? dnArt(ds.q) : null, v = a && a.vocab && a.vocab[+ds.i]; if (v) it = { qid: ds.q, det: { kind: 'vocab', i: +ds.i }, text: v.word }; } else if (ds.t) it = { qid: ds.q, det: { kind: 'extra', text: ds.t }, text: ds.t }; }
    else if (/dnOpenPhraseEl\(/.test(oc) && ds.qid && ds.pt && !ds.mid) it = { qid: ds.qid, det: { kind: 'extra', text: ds.pt }, text: ds.pt };
    else if ((mt = /dnOpenMark\(\s*(['"])(.*?)\1\s*\)/.exec(oc))) { const mk = dnMarks().find(q => q.id === mt[2]); if (mk && dnMerged(mk)) it = { qid: mk.qid, det: { kind: 'extra', text: mk.text }, text: mk.text }; } // 入庫字卡（詳解可能在別篇）
    else if ((mt = /dnOpenPP\(\s*(\d+)\s*\)/.exec(oc))) { const p = x0 && x0.presentation_phrases && x0.presentation_phrases[+mt[1]]; if (p) it = { qid: idOf(x0), det: { kind: 'pp', i: +mt[1], text: p.phrase }, text: p.phrase }; } // 常用句型卡
    if (!it || wqInProse(el)) return;
    const k = it.qid + '|' + qzKey(it.text); if (seen.has(k)) return; seen.add(k); items.push(it);
  });
  if (items.length >= 2) WQ.order = { items, view: cur.view };
}
function wqOrderDump() { console.table((WQ.order ? WQ.order.items : []).map((o, i) => ({ '#': i + 1, 文章: o.qid, 字: o.text, 種類: o.det.kind }))); return WQ.order; }
/* ----- 測驗現況卡片 ----- */
const wqDate = t => { if (!t) return '—'; const d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); };
const wqPrev = q => { // 題目摘要（去掉 HTML 標籤）
  let t = String(q.stem || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
  if (q.mode === 'rp') t = q.zh; if (!t) t = q.kind || ''; return t.length > 48 ? t.slice(0, 48) + '…' : t;
};
const WQ_ST = { never: ['⬜', '未考', 'text-slate-500'], wrong: ['❌', '答錯', 'text-rose-600 dark:text-rose-400'], right: ['✅', '答對', 'text-emerald-600 dark:text-emerald-400'] };
const wqSeg = (s, h) => `<div class="${h || 'h-2'} rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex"><div class="bg-emerald-500" style="width:${s.right / (s.n || 1) * 100}%"></div><div class="bg-rose-500" style="width:${s.wrong / (s.n || 1) * 100}%"></div></div>`;

const wqTile = (big, nm, sub, cls) => `<div class="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 text-center"><div class="text-[0.6875rem] text-slate-500">${nm}</div><div class="text-xl font-bold ${cls || 'text-indigo-600 dark:text-indigo-400'}">${big}</div><div class="text-[0.6875rem] text-slate-500">${sub}</div></div>`;
function wqCardHtml(x, e) {
  const wk = wqKey(e), s = wqStats(x, wk), P = s.pool; if (P.total < WQ.min) return ''; // 三種來源合計不到 3 題才不顯示（目前來源題數不足時，仍顯示卡片說明原因）
  if (s.n < 1) return `<details id="wq-card" data-wq="${esc(wk)}|0|0|0" class="${card} p-4 md:p-5 mb-3" ${WQ.card ? 'open' : ''} ontoggle="WQ.card=this.open"><summary class="wq-sum"><span class="wq-ico" aria-hidden="true">🧪</span><span class="wq-main"><span class="wq-t">單字小測驗</span><span class="wq-s">目前題庫來源沒有可考的題</span></span><span class="wq-chev" aria-hidden="true">⌄</span></summary><div class="mt-3">${wqSrcHtml(P)}</div></details>`;
  const can = s.n >= WQ.min, k = Math.min(WQ.n, s.n), weak = s.never + s.wrong;
  const tile = wqTile;
  const tiles = `<div class="grid grid-cols-3 gap-2 mt-3">${tile(s.tried ? s.pct + '%' : '—', '掌握度', s.tried ? `考過的題最近答對 ${s.right}/${s.tried}` : '還沒考過', s.pass ? 'text-emerald-600 dark:text-emerald-400' : '')}${tile(`${s.tried}<span class="text-sm font-normal text-slate-400"> / ${s.n}</span>`, '已考題數', `還有 ${s.never} 題沒考`)}${tile(s.att ? s.acc + '%' : '—', '累計答對率', s.att ? `作答 ${s.att} 次・最近 ${wqDate(s.lastT)}` : '尚無作答')}</div>`;
  const bar = `<div class="mt-3">${wqSeg(s, 'h-2.5')}<div class="flex flex-wrap gap-x-3 text-[0.6875rem] text-slate-500 mt-1"><span>✅ 最近答對 ${s.right}</span><span>❌ 最近答錯 ${s.wrong}</span><span>⬜ 未考 ${s.never}</span></div><p class="text-xs mt-1.5 ${weak ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}">${weak ? `💡 優先複習：答錯 ${s.wrong} 題、未考 ${s.never} 題（開始測驗會優先出這些）` : '🎉 每一題最近一次都答對了'}</p></div>`;
  const kinds = new Map(); s.rows.forEach(o => { const kk = o.q.kind || '其他'; if (!kinds.has(kk)) kinds.set(kk, { n: 0, never: 0, wrong: 0, right: 0 }); const g = kinds.get(kk); g.n++; g[o.st]++; });
  const byKind = [...kinds.entries()].sort((a, b) => (b[1].wrong - a[1].wrong) || (b[1].never - a[1].never)).map(([kk, g]) => `<div class="py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0"><div class="flex items-center justify-between gap-2 text-sm"><span>${esc(kk)}</span><span class="text-xs text-slate-500 shrink-0">${g.n} 題・<span class="text-emerald-600 dark:text-emerald-400">對 ${g.right}</span>・<span class="text-rose-600 dark:text-rose-400">錯 ${g.wrong}</span>・未考 ${g.never}</span></div>${wqSeg(g, 'h-1 mt-1')}</div>`).join('');
  const order = { wrong: 0, never: 1, right: 2 }, f = WQ.f;
  const list = s.rows.filter(o => f === 'all' || o.st === f).sort((a, b) => (order[a.st] - order[b.st]) || (((a.r || {}).t || 0) - ((b.r || {}).t || 0)));
  const chip = (id, t, c) => `<button onclick="wqF('${id}')" class="${dnSm} ${f === id ? '!bg-indigo-600 !text-white !border-indigo-600' : ''}">${t}（${c}）</button>`;
  const rowsH = list.slice(0, WQ.lim).map(o => { const st = WQ_ST[o.st]; return `<li class="flex items-start gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0"><span class="shrink-0" title="${st[1]}">${st[0]}</span><div class="min-w-0 flex-1"><div class="flex flex-wrap items-center gap-1.5"><span class="${dnChip}">${esc(o.q.kind || '')}</span><span class="text-sm break-words">${esc(wqPrev(o.q))}</span></div><div class="text-[0.6875rem] ${st[2]} mt-0.5">${o.r ? `${st[1]}・作答 ${o.r.n || 0} 次、答對 ${o.r.ok || 0} 次・最近 ${wqDate(o.r.t)}` : '還沒考過'}</div></div></li>`; }).join('');
  const detail = `<details class="mt-3" ${WQ.open ? 'open' : ''} ontoggle="WQ.open=this.open"><summary class="cursor-pointer select-none text-sm text-indigo-600 dark:text-indigo-400">📊 看每一題的紀錄（${s.n} 題）</summary>
    <p class="text-xs font-bold text-slate-400 mt-3 mb-1">依題型</p><div>${byKind}</div>
    <p class="text-xs font-bold text-slate-400 mt-4 mb-2">題目明細（答錯 → 未考 → 答對）</p><div class="flex flex-wrap gap-1.5 mb-2">${chip('all', '全部', s.n)}${chip('never', '⬜ 未考', s.never)}${chip('wrong', '❌ 答錯', s.wrong)}${chip('right', '✅ 答對', s.right)}</div>
    <ul>${rowsH || '<li class="text-sm text-slate-500 py-2">這個分類沒有題目。</li>'}</ul>${list.length > WQ.lim ? `<button onclick="wqMore()" class="${dnSm} mt-2">再顯示 15 題（還有 ${list.length - WQ.lim} 題）</button>` : ''}
    <p class="text-[0.6875rem] text-slate-400 mt-3">這些紀錄和「綜合測驗 → 📊 測驗紀錄」是同一份；在那邊考過的題這裡也會算。</p></details>`;
  const sum = `<summary class="wq-sum"><span class="wq-ico" aria-hidden="true">🧪</span><span class="wq-main"><span class="wq-t">單字小測驗${s.pass ? ' <small>✓ 已掌握</small>' : ''}</span><span class="wq-s">${P.mode === 'ai' ? 'AI＋深入詳解題' : '電腦題'}・${s.tried ? `掌握度 ${s.pct}%・已考 ${s.tried}/${s.n} 題` : '還沒考過'}</span></span><span class="wq-count">${s.n}</span><span class="wq-chev" aria-hidden="true">⌄</span></summary>`;
  return `<details id="wq-card" data-wq="${esc(wk)}|${s.tried}|${s.right}|${s.n}" class="${card} p-4 md:p-5 mb-3" ${WQ.card ? 'open' : ''} ontoggle="WQ.card=this.open">${sum}<div class="mt-3">
    <div class="flex flex-wrap gap-2"><button onclick="wqStart()" ${can ? '' : 'disabled'} class="${btn} ${dnPri} ${can ? '' : 'opacity-50 cursor-not-allowed'}">${s.tried ? '再測一次' : '開始測驗'}（${k} 題）</button>${s.tried && weak ? `<button onclick="wqStart(1)" class="${btn} ${dnLine}">🎯 只考弱點</button>` : ''}${!qzNoMic() && P.qs.some(q => qzIsSpeak(q)) ? `<button onclick="wqStartSpeak()" class="${btn} ${dnLine}">🎤 只練口說</button>` : ''}</div>
    ${wqVoiceHtml()}${wqSrcHtml(P)}${can ? '' : `<p class="text-xs text-amber-700 dark:text-amber-400 mt-2">這個來源只有 ${s.n} 題（至少 ${WQ.min} 題才能開始測驗）。</p>`}${tiles}${bar}${wqKindHtml(kinds)}${detail}</div></details>`;
}
/* ----- 🧭 這個字的題型總覽（詳解頁的小測驗卡片裡）：指定這個字的某一種題型來考；題數用 QZ_CATP.n（和綜合測驗的題型總覽共用）；成績照常記進綜合測驗的紀錄，不寫整回紀錄 ----- */
function wqKindHtml(kinds) {
  const N = QZ_CATP.n, desc = new Map(), order = [];
  QZ_CATS.forEach(c => c[3].forEach(k => { desc.set(k[0], k[1]); order.push(k[0]); })); kinds.forEach((_, k) => { if (!order.includes(k)) order.push(k); });
  const has = order.filter(k => kinds.has(k)), no = order.filter(k => !kinds.has(k));
  const chip = v => `<button onclick="wqSetKn(${v})" class="${dnSm} ${N === v ? '!bg-indigo-600 !text-white !border-indigo-600' : ''}">${v}</button>`;
  const li = k => { const g = kinds.get(k); return `<li class="py-2 border-b border-slate-100 dark:border-slate-800 last:border-0"><div class="flex flex-wrap items-center gap-2"><div class="min-w-0 flex-1"><div class="text-sm font-semibold">${esc(k)} <span class="text-xs font-normal text-slate-500">${g.n} 題・<span class="text-emerald-600 dark:text-emerald-400">對 ${g.right}</span>・<span class="text-rose-600 dark:text-rose-400">錯 ${g.wrong}</span>・未考 ${g.never}</span></div><div class="text-xs text-slate-500">${esc(desc.get(k) || 'AI 補寫或新增的題型')}</div></div><button onclick="wqStartKind(this.dataset.k)" data-k="${esc(k)}" class="${dnSm}">測驗 ${Math.min(N, g.n)} 題</button></div>${wqSeg(g, 'h-1 mt-1.5')}</li>`; };
  return `<details class="mt-3" ${WQ.kOpen ? 'open' : ''} ontoggle="WQ.kOpen=this.open"><summary class="cursor-pointer select-none text-sm text-indigo-600 dark:text-indigo-400">🧭 這個字的題型總覽（${has.length} 種題型）</summary>
    <div class="flex flex-wrap items-center gap-2 mt-3 text-sm"><span>每種題型出</span>${[3, 5, 8, 10, 20].map(chip).join('')}<span>題</span><input type="number" min="1" max="50" value="${N}" onchange="wqSetKn(this.value)" class="w-16 rounded border border-slate-300 dark:border-slate-700 bg-transparent px-1.5 py-1 text-right text-sm"></div>
    <ul class="mt-2">${has.map(li).join('')}</ul>${no.length ? `<p class="text-[0.6875rem] text-slate-400 mt-2">這個字沒有的題型：${no.map(k => esc(k)).join('、')}</p>` : ''}
    <p class="text-[0.6875rem] text-slate-400 mt-2">只考這個字的這一種題型；成績和「綜合測驗」同一份。想看所有字的某一種題型，到綜合測驗的「🧭 題型總覽」。</p></details>`;
}
function wqSetKn(v) { v = Math.round(Number(v)); if (!(v >= 1)) return; QZ_CATP.n = Math.min(50, v); qzCatPrefSave(); WQ.kOpen = true; WQ.card = true; wqRedraw(); }
function wqStartKind(kind) { // 詳解頁：只考這個字的某一種題型
  const D = dnDetailData(); if (!D || !D.e) return;
  const qx = (D.src && !isLib(D.src)) ? D.src : D.x; let ok; WQ.kind = kind;
  try { ok = wqRun(qx, wqKey(D.e), D.e.text, 0); } finally { WQ.kind = null; }
  if (!ok) return; QZ.woL = false; cur.w = qx.week; cur.d = qx.day; dnNav('quiz');
}
function wqRedraw() { // 換篩選／展開更多：只重畫這張卡片
  const old = document.getElementById('wq-card'); if (!old) return;
  let D = null; try { D = dnDetailData(); } catch (e) {} if (!D || !D.e) return;
  const html = wqCardHtml((D.src && !isLib(D.src)) ? D.src : D.x, D.e); if (!html) return;
  const tmp = document.createElement('div'); tmp.innerHTML = html; old.replaceWith(tmp.firstElementChild);
}
function wqVoiceHtml() { // 測驗前選擇：完整／不說話／完全靜音（與綜合測驗的「不出口說題」是同一個開關）
  const m = QZ.nosnd ? 's' : (QZ.nomic ? 'm' : 'a');
  const c = (k, t) => `<button onclick="wqSetVoice('${k}')" class="${dnSm} ${m === k ? '!bg-indigo-600 !text-white !border-indigo-600' : ''}">${t}</button>`;
  const noRec = typeof qmSupported === 'function' && !qmSupported();
  return `<div class="mt-3"><p class="text-xs text-slate-500 mb-1">現在方便用語音嗎？${noRec ? '（這個瀏覽器不支援語音辨識，不會出口說題）' : ''}</p><div class="flex flex-wrap gap-2">${c('a', '🎧🎤 完整')}${c('m', '🔇 不說話')}${c('s', '🤫 完全靜音')}</div></div>`;
}
function wqSetVoice(m) { QZ.nomic = m === 'a' ? 0 : 1; QZ.nosnd = m === 's' ? 1 : 0; qzPrefSave(); WQ.card = true; WQ.aOpen = true; render(); }
function wqStartSpeak() { WQ.only = 'sv'; try { wqStart(); } finally { WQ.only = null; } } // 只練口說：這一回 8 題全是口說題
function wqF(k) { WQ.f = k; WQ.lim = 15; WQ.open = true; WQ.card = true; wqRedraw(); }
function wqMore() { WQ.lim += 15; WQ.open = true; WQ.card = true; wqRedraw(); }

const wqNavHtml = nv => `<button onclick="wqGo(-1)" class="nv nv-1" title="鍵盤 ←">← 上一個</button><span class="text-xs text-slate-500" title="可用鍵盤 ← → 切換（${nv.src === 'list' ? '依外面列表順序' : '依本篇字表順序'}）">${nv.idx + 1} / ${nv.list.length}</span><button onclick="wqGo(1)" class="nv nv-1" title="鍵盤 →">下一個 →</button>`;
function wqTopHtml(D, nv, hasQuiz) { // 詳解頁最上方（.nv-row，和「← 返回」同一列）的「上一個 23 / 109 下一個」
  const b = [];
  if (nv && nv.list.length > 1) b.push(wqNavHtml(nv));
  return b.length ? `<div id="wq-top" data-k="${esc(wqKey(D.e))}" data-q="${hasQuiz ? 1 : 0}" class="nv-pair">${b.join('')}</div>` : '';
}
function wqPatch() {
  const root = document.getElementById('detail-text');
  if (typeof cur === 'undefined' || cur.view !== 'detail' || !root) return;
  let D = null; try { D = dnDetailData(); } catch (e) {}
  const old = root.querySelector('#wq-card'), top = root.querySelector('#wq-top');
  if (!D || !D.e || !D.x) { if (old) old.remove(); if (top) top.remove(); return; }
  const qx = (D.src && !isLib(D.src)) ? D.src : D.x; // 詳解寫在別篇時，用那一篇的題池（字庫來源維持用本篇）
  const wk = wqKey(D.e), quizOk = qx.passage && (D.e.type === 'word' || D.e.type === 'phrase'); // 測驗只給字／片語；上一個／下一個連句子詳解也有
  if (!quizOk && old) old.remove();
  if (top && top.dataset.k === wk && (!quizOk || top.dataset.q === '0' || (old && String(old.dataset.wq || '').startsWith(wk + '|')))) return; // 已經畫好（避免 MutationObserver 重複觸發）
  if (old) old.remove(); if (top) top.remove();
  if (WQ.wk !== wk) { WQ.wk = wk; WQ.f = 'all'; WQ.lim = 15; WQ.open = false; WQ.card = false; WQ.kOpen = false; } // 換了一個字：篩選與展開狀態重設
  const html = quizOk ? wqCardHtml(qx, D.e) : '', nv = wqNav(D);
  const h2 = root.querySelector('header h2'), th = wqTopHtml(D, nv, !!html);
  if (h2 && th) { const t = document.createElement('div'); t.innerHTML = th; const row = root.querySelector('.nv-row'); if (row) row.append(t.firstElementChild); else h2.after(t.firstElementChild); }
  if (!html) return;
  const tmp = document.createElement('div'); tmp.innerHTML = html; const el = tmp.firstElementChild;
  const last = root.lastElementChild; // 最後一列是「← 返回／回報／音檔修復」按鈕
  if (last && last.querySelector('button[onclick^="up("]')) root.insertBefore(el, last); else root.appendChild(el);
}

/* ----- 本篇文章頁：全部單字的測驗現況 ----- */
function wqArtHtml(x) {
  const plan = wqArtPlan(x); qzReload(); const rm = qzRecMap(), rows = []; // 整篇：整回合統一來源（wqArtPlan），統計只算納入的字與該來源的題
  plan.words.forEach(({ w, qs }) => { const o = { w, n: qs.length, never: 0, wrong: 0, right: 0 }; qs.forEach(q => { const r = rm.get(q.key); o[!r ? 'never' : (r.last ? 'right' : 'wrong')]++; if (r) { o.att = (o.att || 0) + (r.n || 0); o.ok = (o.ok || 0) + (r.ok || 0); o.t = Math.max(o.t || 0, r.t || 0); } }); o.tried = o.right + o.wrong; o.pass = o.tried >= Math.min(WQ.n, o.n) && o.right / Math.max(1, o.tried) >= QZ_PASS; rows.push(o); });
  const S = { n: 0, never: 0, wrong: 0, right: 0, att: 0, ok: 0, t: 0 }; rows.forEach(o => { ['n', 'never', 'wrong', 'right'].forEach(k => { S[k] += o[k]; }); S.att += o.att || 0; S.ok += o.ok || 0; S.t = Math.max(S.t, o.t || 0); });
  if (plan.total < WQ.min) return '';
  if (rows.length < 1 || S.n < WQ.min) return `<details id="wq-art" data-a="${esc(idOf(x))}" class="${card} p-4 mb-4" ${WQ.aOpen ? 'open' : ''} ontoggle="WQ.aOpen=this.open"><summary class="cursor-pointer select-none flex flex-wrap items-center gap-x-2 gap-y-1"><span class="font-bold">📚 本篇單字測驗現況</span><span class="text-xs text-amber-700 dark:text-amber-400">目前題庫來源沒有足夠的題</span><span class="text-xs text-indigo-600 dark:text-indigo-400 ml-auto">點開看詳情</span></summary><div class="mt-3">${wqSrcHtml(plan)}</div></details>`;
  S.tried = S.right + S.wrong; S.pct = S.tried ? Math.round(S.right / S.tried * 100) : 0; S.acc = S.att ? Math.round(S.ok / S.att * 100) : 0;
  const mastered = rows.filter(o => o.pass).length, weak = S.never + S.wrong, k = Math.min(WQ.na, S.n);
  const list = rows.slice().sort((a, b) => (b.wrong - a.wrong) || (b.never - a.never) || (a.w.text < b.w.text ? -1 : 1)).map(o => `<li class="py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0"><div class="flex items-center justify-between gap-2 text-sm"><span class="min-w-0"><button onclick="wqOpenWord('${esc(o.w.key).replace(/'/g, '&#39;')}')" class="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline text-left">${esc(o.w.text)}</button>${o.pass ? ' <span class="text-emerald-600 dark:text-emerald-400 text-xs">✓ 已掌握</span>' : ''}</span><span class="text-xs text-slate-500 shrink-0"><span class="text-emerald-600 dark:text-emerald-400">對 ${o.right}</span>・<span class="text-rose-600 dark:text-rose-400">錯 ${o.wrong}</span>・未考 ${o.never}</span></div>${wqSeg(o, 'h-1 mt-1')}</li>`).join('');
  const sum = `<summary class="cursor-pointer select-none flex flex-wrap items-center gap-x-2 gap-y-1"><span class="font-bold">📚 本篇單字測驗現況</span><span class="text-xs text-slate-500">${rows.length} 個字・已掌握 ${mastered}・已考 ${S.tried}/${S.n} 題</span><span class="text-xs text-indigo-600 dark:text-indigo-400 ml-auto">點開看詳情</span></summary>`;
  return `<details id="wq-art" data-a="${esc(idOf(x))}" class="${card} p-4 mb-4" ${WQ.aOpen ? 'open' : ''} ontoggle="WQ.aOpen=this.open">${sum}<div class="mt-3">
    ${wqVoiceHtml()}${wqSrcHtml(plan)}<div class="flex flex-wrap gap-2 mt-3"><button onclick="wqStartArt()" class="${btn} ${dnPri}">考本篇全部單字（${k} 題）</button>${S.tried && weak ? `<button onclick="wqStartArt(1)" class="${btn} ${dnLine}">🎯 只考弱點</button>` : ''}</div>
    <div class="grid grid-cols-3 gap-2 mt-3">${wqTile(`${mastered}<span class="text-sm font-normal text-slate-400"> / ${rows.length}</span>`, '已掌握的字', '考過 8 題且 ≥ 80% 答對', mastered === rows.length ? 'text-emerald-600 dark:text-emerald-400' : '')}${wqTile(`${S.tried}<span class="text-sm font-normal text-slate-400"> / ${S.n}</span>`, '已考題數', `還有 ${S.never} 題沒考`)}${wqTile(S.att ? S.acc + '%' : '—', '累計答對率', S.att ? `作答 ${S.att} 次・最近 ${wqDate(S.t)}` : '尚無作答')}</div>
    <div class="mt-3">${wqSeg(S, 'h-2.5')}<div class="flex flex-wrap gap-x-3 text-[0.6875rem] text-slate-500 mt-1"><span>✅ 最近答對 ${S.right}</span><span>❌ 最近答錯 ${S.wrong}</span><span>⬜ 未考 ${S.never}</span></div></div>
    <p class="text-xs font-bold text-slate-400 mt-4 mb-1">每個字（答錯多的排前面，點字開詳解）</p><ul>${list}</ul>
    <p class="text-[0.6875rem] text-slate-400 mt-3">紀錄與「綜合測驗」同一份；這裡的測驗只記每題成績，不影響上方「綜合測驗」的最近一次與通過標記。</p></div></details>`;
}
function wqPatchArt() {
  const m = document.getElementById('main'); if (typeof cur === 'undefined' || !m || cur.view === 'quiz' || cur.view === 'detail') return;
  const btn0 = m.querySelector('button[onclick^="qzOpen("]'), old = m.querySelector('#wq-art');
  if (!btn0) { if (old) old.remove(); return; }
  const x = find(cur.w, cur.d); if (!x || !x.passage || isLib(x)) return;
  if (old && old.dataset.a === idOf(x)) return;
  if (old) old.remove();
  const html = wqArtHtml(x); if (!html) return;
  const tmp = document.createElement('div'); tmp.innerHTML = html;
  const box = m.querySelector('#dt-body'); if (box) { box.prepend(tmp.firstElementChild); return; } // 文章頁最下方的「🧰 工具列」（daily.js dayToolsHtml）
  const sec = btn0.closest('section') || btn0.parentElement; sec.after(tmp.firstElementChild);
}
document.addEventListener('keydown', e => { // 詳解頁：← → 切換上一個／下一個單字
  if (typeof cur === 'undefined' || cur.view !== 'detail' || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
  if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.defaultPrevented) return;
  if (document.getElementById('pron-ov')) return; // 語音練習視窗開著：← → 歸它用（上下＝上／下一句、左＝開關英文、右＝開關中文），關掉之後才切單字
  const t = e.target || {}; if (/INPUT|TEXTAREA|SELECT/.test(t.tagName || '') || t.isContentEditable) return;
  if (document.getElementById('wq-top') && !document.querySelector('#wq-top button[onclick^="wqGo"]')) return; // 沒有上一個／下一個（字表只有一個字）
  e.preventDefault(); wqGo(e.key === 'ArrowRight' ? 1 : -1);
});
(function () {
  let q = 0;
  const run = () => { q = 0; try { wqCapture(); } catch (e) { console.error(e); } try { wqPatch(); } catch (e) { console.error(e); } try { wqPatchArt(); } catch (e) { console.error(e); } };
  const start = () => {
    const m = document.getElementById('main'); if (!m) return;
    new MutationObserver(() => { if (!q) q = requestAnimationFrame(run); }).observe(m, { childList: true, subtree: true });
    run();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
