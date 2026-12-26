/* quizart.js — TOEIC Daily Coach「🧪 綜合測驗」的第二部分：📖 文章測驗（A 文章克漏字／B 口說挖空／C 跟讀）
   載入順序：…→ quiz.js → quizart.js → tsl.js → daily.js（一定要在 quiz.js 之後；函式都是執行時才用到）
   借用 quiz.js 的：QZ／QZ_PREF／QZ_PASS／qzHead／qzTabs／qzRecs／qzSaveR／qzRecMap／qzRecord／qzBucketOf／qzDistract／qzWhyWord／
                    qzExtras／qzArr／qzKey／qzRx／qzH／qzShuf／qzCap／qzStopAudio／qzTts／qzShowInfo
   借用 daily.js／notes.js 的：DATA／idOf／esc／card／btn／main／render／dnPri／dnLine／dnSm／dnChip／dnToast／vplay
   借用 speak.js 的：splitSent／skBuild（句子清單，含 timing 起訖秒）／skWc／（逐字比對評分在 speechmatch.js：skScoreHeard／skCompare；同音字清單也在 speechmatch.js）／skPlay（原音一句）／skPlayPrep 相關／skWordsH／skDiffH／
                    skPctCls／skMsg／skSR／skKeepOn／skKeepGet／skKeepFree／skReleaseAudio／skAudioSession／SK／SK_PASS（B、C 要有 speak.js 才能用）
   speak.js 有一處小改動：常駐麥克風的定時釋放（setInterval）多一個條件 !(qaNeedMic())，口說測驗進行中不要放掉。

   A 文章克漏字
     畫面：整篇文章顯示（超過約 170 字依段落／句子分頁），隨機挖空；下方是球標池（答案＋約 50% 干擾字）。
           點空格（選取）→ 點球標（填入空格，空格顯示該字）；點已填的空格 → 球標回到池裡。交卷後逐空顯示對錯＋詳解。
     挖什麼：單字、片語、詞形（例：文中是 confirmed，答案就是 confirmed，干擾字有 confirm／confirms／confirmation）。
             來源＝這一篇的 vocab＋extra_vocab；再補「別篇詳解裡的字剛好出現在這篇」（這篇自己的字優先）。To:／Subject: 等信件標頭不挖。
     干擾字：本字的易混淆（單字／片語分開）→ 詞形（文中是變化形時）→ 同詞性 → 別篇的字；近義字不當干擾（放進去也通順，會有兩個答案）。
     選空格：每個空格依「沒考過 70%／答錯過 25%／答對過 5%」抽；空格不重疊、彼此至少隔 2 個字、同一個答案或同一個字的變化形不重複挖。
     紀錄：沿用 quiz.js 的 localStorage 鍵 toeicQuizV1（雲端同步）
       空格：{ id:'w1d1|confirm|az|<文中位置前 30 字＋答案的雜湊>', n, ok, last, t }（與單字測驗同一種結構）
       一回：{ id:'A|w1d1|<ts>', a:'w1d1', n, ok, t, mode:'az' }（只算文章測驗；不影響文章頁的「✓ 已通過」，那個只看單字測驗的 S| 紀錄）
     偏好：空格密度存在 qzPrefV1 的 den（0 少／1 標準／2 多）。

   B 口說挖空（QA.mode='b'）
     畫面：整篇文章（分頁方式同 A，但頁面以 skBuild 的句子為單位），隨機挑一些句子「挖掉一個單字／片語」（一句最多一個空格，句子 4–28 字）。
           點有底色的句子 → 🎤 把整句念出來（含被挖掉的那個字）→ 語音辨識＋skCompare 逐字比對；💡 提示＝中文意思＋第一個字母。
     計分：整句相符率（pct）＋空格那個字有沒有念對。「空格題」答對＝空格字念對 且 整句 ≥ SK_PASS（80）；整句另存一筆「句子紀錄」。
     紀錄：空格 id:'w1d1|<字>|sb|<雜湊>'；句子 id:'w1d1|ss|<句子雜湊>'（B、C 共用，欄位多 p＝最近一次分數、b＝最佳分數）。
   C 跟讀（QA.mode='c'）
     畫面：一次一句，依「句子紀錄」70/25/5 隨機抽（沒練過／上次沒到 80／到過 80），不照順序。🔊 播 mp3 的那一句（skPlay；最多聽 3 次，念完後可不限次聽原音）
           → 🎤 跟讀一次 → 評分；可重念，按「下一句」時以最後一次結果記錄。可選擇遮住／顯示句子文字（qzPrefV1 的 ctxt）。
   麥克風：quizart.js 的辨識器 QM（qmStart／qmStop／qmCancel；做法和 pron.js 發音練習同一套，說完停頓 2.2 秒自動結束；新單字、單字總覽的 🎤 語音輸入也用它），不走 speak.js 的 SK 錄音流程（那套綁死語音練習頁）。
           iPhone 需要常駐麥克風時，用 skKeepGet 取得、skKeepFree 釋放，所以 speak.js 的定時釋放要放行（qaNeedMic）。
   記錄的一回：{ id:'A|w1d1|<ts>', a, n, ok, t, mode:'az'|'sb'|'ss' }。 */

const QA = { st: 'setup', mode: 'a', x: null, a: null, den: 1, cn: 5, ctxt: 1, pages: [], pi: 0, res: [], cq: [], ci: 0, rec: null, t0: 0 };
const QA_DEN = [['少', 20], ['標準', 12], ['多', 8]]; // A：平均每幾個字挖一格
const QB_DEN = [45, 30, 20]; // B：平均每幾個字有一個「要念的空格句」
const QC_N = [5, 8, 12];
const QA_MAXW = 170, QA_MAXB = 10, QA_OK = /^[A-Za-z][A-Za-z' -]{2,}$/;
try { const p = JSON.parse(localStorage.getItem(QZ_PREF) || '{}'); if ([0, 1, 2].includes(p.den)) QA.den = p.den; if (['a', 'b', 'c'].includes(p.mode)) QA.mode = p.mode; if (QC_N.includes(p.cn)) QA.cn = p.cn; if (p.ctxt === 0) QA.ctxt = 0; } catch (e) {}
const qaPrefOut = () => ({ den: QA.den, mode: QA.mode, cn: QA.cn, ctxt: QA.ctxt });
const qaPassS = () => typeof SK_PASS === 'number' ? SK_PASS : 80;
const qaNeedMic = () => (QA.st === 'run' && (QA.mode === 'b' || QA.mode === 'c') && typeof cur !== 'undefined' && cur.view === 'quiz') || (typeof qzNeedMic === 'function' && qzNeedMic()); // 單字測驗的口說題（quiz.js qzNeedMic）進行中也不要放掉麥克風
const qaReset = () => { qmCancel(); QA.st = 'setup'; QA.pages = []; QA.pi = 0; QA.res = []; QA.cq = []; QA.ci = 0; QA.rec = null; };

/* ---------- 字庫：文章裡哪些字可以挖 ---------- */
let QA_G = null;
function qaLex(x) { // Map：小寫字形 → { e: 詳解（或核心單字做的簡易詳解）, own: 是不是這一篇自己的字 }
  const n = DATA.length;
  if (!QA_G || QA_G.n !== n) {
    const m = new Map();
    DATA.forEach(a => qzExtras(a).forEach(e => {
      if (!e || !e.text || e.type === 'sentence') return;
      [e.text].concat(qzArr(e.forms).map(f => f && f.w)).forEach(s => { s = String(s || '').trim(); const k = s.toLowerCase(); if (QA_OK.test(s) && !m.has(k)) m.set(k, { e, own: false }); });
    }));
    QA_G = { n, m };
  }
  const out = new Map(QA_G.m);
  qzExtras(x).forEach(e => {
    if (!e || !e.text || e.type === 'sentence') return;
    [e.text].concat(qzArr(e.forms).map(f => f && f.w)).forEach(s => { s = String(s || '').trim(); if (QA_OK.test(s)) out.set(s.toLowerCase(), { e, own: true }); });
  });
  (x.vocab || []).forEach(v => { const s = String(v && v.word || '').trim(), k = s.toLowerCase(); if (QA_OK.test(s) && !(out.get(k) && out.get(k).own)) out.set(k, { e: { text: s, ipa: v.ipa, pos: v.pos, zh: v.zh, type: 'word' }, own: true }); });
  return out;
}
function qaCands(text, lex) { // 這段文字裡所有可以挖的位置
  const low = text.toLowerCase(), hd = [], out = [];
  text.replace(/^(?:To|From|Subject|Date|Cc|Re)\s*:.*$/gim, (m, i) => { hd.push([i, i + m.length]); return m; });
  lex.forEach((v, k) => {
    if (!low.includes(k)) return;
    const re = new RegExp('(^|[^A-Za-z0-9])(' + qzRx(k) + ')(?![A-Za-z0-9])', 'gi'); let m;
    while ((m = re.exec(text))) {
      const s = m.index + m[1].length, e = s + m[2].length;
      if (hd.some(h => s < h[1] && e > h[0])) continue;
      out.push({ s, e, surf: m[2], lex: v });
    }
  });
  return out;
}
const qaKeyOf = (aid, p, abs, o, mode) => `${aid}|${qzKey(o.lex.e.lemma || o.lex.e.text)}|${mode}|${qzH((p.slice(Math.max(0, abs - 30), abs) + '|' + o.surf).toLowerCase())}`; // abs＝這個字在「整篇 passage」的位置（不受分頁影響）

/* ---------- 分頁 ---------- */
function qaRanges(p) { // → [[from, to], …]
  const wc = (a, b) => (p.slice(a, b).match(/[A-Za-z0-9']+/g) || []).length, paras = [], sep = /\n[ \t]*\n+/g;
  let st = 0, m; while ((m = sep.exec(p))) { if (m.index > st) paras.push([st, m.index]); st = m.index + m[0].length; }
  if (st < p.length) paras.push([st, p.length]);
  const units = [];
  paras.forEach(([a, b]) => {
    if (wc(a, b) <= QA_MAXW) { units.push([a, b]); return; }
    const ss = typeof splitSent === 'function' ? splitSent(p, a, b).map(o => [o.from, o.to]) : [[a, b]];
    let ca = null, cb = null;
    ss.forEach(([s, e]) => { if (ca != null && wc(ca, e) > QA_MAXW * 0.8) { units.push([ca, cb]); ca = null; } if (ca == null) ca = s; cb = e; });
    if (ca != null) units.push([ca, cb]);
  });
  const out = [];
  units.forEach(([a, b]) => { const l = out[out.length - 1]; if (l && wc(l[0], b) <= QA_MAXW) l[1] = b; else out.push([a, b]); });
  return out;
}

/* ---------- 選空格 ---------- */
function qaDraw(items, want, rm, fit, took) { // 通用抽題：沒考過 70%／答錯過 25%／答對過 5%；fit(o, picks) 決定能不能選
  const bk = { never: [], wrong: [], right: [] }, tm = o => (rm.get(o.key) || {}).t || 0;
  items.forEach(o => { o.bucket = qzBucketOf(rm, o); bk[o.bucket].push(o); });
  bk.never = qzShuf(bk.never).sort((a, b) => ((b.lex && b.lex.own) ? 1 : 0) - ((a.lex && a.lex.own) ? 1 : 0)); // 這篇自己的字優先
  bk.wrong.sort((a, b) => tm(a) - tm(b)); bk.right.sort((a, b) => tm(a) - tm(b)); // 最久沒考的先
  const W = [['never', 0.70], ['wrong', 0.25], ['right', 0.05]], picks = [];
  while (picks.length < want) {
    const live = W.filter(([k]) => bk[k].length); if (!live.length) break;
    let r = Math.random() * live.reduce((a, [, w]) => a + w, 0), name = live[0][0];
    for (const [k, w] of live) { if ((r -= w) < 0) { name = k; break; } }
    const o = bk[name].shift();
    if (fit(o, picks)) { picks.push(o); if (took) took(o); }
  }
  return picks;
}
function qaPick(c, want, rm, text, sentOf) { // 挑空格：不重疊、彼此隔 2 個字、同答案／同字不重複；sentOf（可省略）＝一個句子最多一個空格
  const used = new Set(), lems = new Set(), sus = new Set();
  const lem = o => qzKey(o.lex.e.lemma || o.lex.e.text), gap = (a, b) => (text.slice(a, b).match(/[A-Za-z0-9]+/g) || []).length >= 2;
  const fit = (o, picks) => !used.has(o.surf.toLowerCase()) && !lems.has(lem(o)) && !(sentOf && sus.has(sentOf(o))) && picks.every(p => o.e <= p.s ? gap(o.e, p.s) : o.s >= p.e ? gap(p.e, o.s) : false);
  return qaDraw(c, want, rm, fit, o => { used.add(o.surf.toLowerCase()); lems.add(lem(o)); if (sentOf) sus.add(sentOf(o)); }).sort((a, b) => a.s - b.s);
}
const qaLow = s => /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s; // 句首大寫的字，球標上一律小寫（避免用大小寫猜答案）
function qaDs(x, o) { // 干擾字
  const e = o.lex.e, surf = o.surf, ph = /\s/.test(surf), low = surf.toLowerCase(), T = e.text, sw = a => qzArr(a).map(v => v && (v.word || v.phrase || v.w)).filter(Boolean);
  const isForm = !ph && low !== T.toLowerCase();
  /* 易混淆字只收 spell／sound（長得像、念起來像）；kind 是 meaning／antonym／沒寫的，放進句子也可能通順 → 不當干擾（和 quiz.js 例句克漏字一致）。confusable 單筆加 cloze:false 可手動排除 */
  const cfLook = o => o && o.cloze !== false && qzArr(o.kind).some(k => k === 'spell' || k === 'sound'), cfName = o => o && (o.word || o.phrase || o.w);
  const cfOk = qzArr(e.confusable).filter(cfLook).map(cfName).filter(Boolean), cfNo = qzArr(e.confusable).filter(o => o && !cfLook(o)).map(cfName).filter(Boolean);
  const pref = (isForm ? [T].concat(sw(e.forms), sw(e.derived)) : cfOk).filter(s => s.toLowerCase() !== low && /\s/.test(s) === ph);
  return qzDistract(x, surf, e.pos || '', ph ? 'phrase' : 'word', 6, pref, isForm ? [] : sw(e.similar).concat(cfNo)).filter(s => QA_OK.test(s)).slice(0, 3); // 全題庫的字池裡有「annual / annually」這種寫法，不能當球標
}

/* ---------- 做出每一頁 ---------- */
function qaBuild(x) {
  const lex = qaLex(x), rm = qzRecMap(), aid = idOf(x), den = QA_DEN[QA.den][1], pages = [];
  qaRanges(x.passage).forEach(([a, b]) => {
    const text = x.passage.slice(a, b), words = (text.match(/[A-Za-z0-9']+/g) || []).length;
    const c = qaCands(text, lex); c.forEach(o => { o.key = qaKeyOf(aid, x.passage, a + o.s, o, 'az'); });
    const picks = qaPick(c, Math.max(2, Math.min(QA_MAXB, Math.round(words / den))), rm, text);
    if (picks.length < 2) return; // 這段能挖的字太少：不出題
    const blanks = picks.map(o => { const up = /^[A-Z][a-z]/.test(o.surf); return { s: o.s, e: o.e, surf: o.surf, label: up ? qaLow(o.surf) : o.surf, up, key: o.key, lex: o.lex, ds: qaDs(x, o) }; });
    const nb = blanks.length, total = Math.max(nb + 1, Math.ceil(nb * 1.5)), balls = blanks.map((b, i) => ({ t: b.label, b: i })), seen = new Set(balls.map(o => o.t.toLowerCase())), lists = blanks.map(b => b.ds.slice());
    for (let g = 0; balls.length < total && lists.some(l => l.length) && g < 200; g++) {
      lists.forEach(l => { if (balls.length >= total) return; while (l.length) { const d = qaLow(l.shift()), k = d.toLowerCase(); if (!seen.has(k)) { seen.add(k); balls.push({ t: d, b: -1 }); break; } } });
    }
    pages.push({ text, blanks, balls: qzShuf(balls).map((o, i) => ({ t: o.t, b: o.b, id: i })), fill: blanks.map(() => null), sel: 0, done: false });
  });
  return pages;
}

/* ---------- 畫面 ---------- */
const qaShow = (b, ball) => b.up ? qzCap(ball.t) : ball.t;
const qaSent = (t, b) => { let s = b.s, e = b.e; while (s > 0 && !/[.!?\n]/.test(t[s - 1])) s--; while (e < t.length && !/[.!?\n]/.test(t[e])) e++; if (e < t.length && t[e] !== '\n') e++; return { pre: t.slice(s, b.s).replace(/^\s+/, ''), post: t.slice(b.e, e) }; };
const qaIsOk = (P, i) => { const f = P.fill[i]; return f != null && P.balls[f].b === i; };
function qaBlank(P, i) {
  const b = P.blanks[i], f = P.fill[i], ball = f == null ? null : P.balls[f];
  const base = 'inline-flex items-baseline gap-1 rounded-md border-b-2 px-1.5 mx-0.5 min-w-[4.5rem] justify-center leading-7 ', no = `<sup class="text-[0.625rem] opacity-60">${i + 1}</sup>`;
  if (P.done) {
    const ok = qaIsOk(P, i);
    return `<span class="${base}${ok ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200' : 'border-rose-500 bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200'}">${no}${ok ? esc(qaShow(b, ball)) : `${ball ? `<s class="opacity-60">${esc(qaShow(b, ball))}</s> ` : ''}<b>${esc(qaShow(b, { t: b.label }))}</b>`}</span>`;
  }
  const cls = P.sel === i ? 'border-indigo-500 bg-indigo-50 ring-2 ring-indigo-300 dark:bg-indigo-950/40' : ball ? 'border-indigo-400 text-indigo-700 dark:text-indigo-300' : 'border-slate-400 border-dashed text-slate-400';
  return `<button type="button" onclick="qaSel(${i})" class="${base}${cls}">${no}${ball ? esc(qaShow(b, ball)) : '＿＿'}</button>`;
}
function qaTabsHead(t, back) { return qzHead(t, back) + qzTabs(); }
const QA_MODES = [['a', '📖 A 文章克漏字'], ['b', '🎤 B 口說挖空'], ['c', '🎧 C 跟讀']], QA_MC = { a: 'az', b: 'sb', c: 'ss' };
const qaModeBar = () => `<div class="flex gap-2 mb-3">${QA_MODES.map(([k, t]) => `<button onclick="qaMode('${k}')" class="${dnSm} flex-1 ${QA.mode === k ? '!bg-indigo-600 !text-white !border-indigo-600' : ''}">${t}</button>`).join('')}</div>`;
const qaSupWarn = () => qmSupported() ? '' : `<p class="text-xs text-rose-600 dark:text-rose-400 mt-2">這個瀏覽器不支援語音辨識，B、C 無法使用（請用 Chrome、Edge，或 iPhone 的 Safari）。</p>`;
const qaLastH = l => l ? `<br>最近一次：${Math.round(l.ok / l.n * 100)}%（${l.ok}/${l.n}），${new Date(l.t).toLocaleString('zh-TW', { hour12: false })}` : '';
const qaInfoBtn = () => `<button onclick="qzShowInfo()" class="${dnSm} ml-auto">📋 資料（給 AI）</button>`;
const qaDenH = lb => `<div class="flex flex-wrap items-center gap-2 mt-3 text-sm"><span>${lb}</span>${QA_DEN.map(([n], i) => `<button onclick="qaSetDen(${i})" class="${dnSm} ${QA.den === i ? '!bg-indigo-600 !text-white !border-indigo-600' : ''}">${n}</button>`).join('')}${qaInfoBtn()}</div>`;
function qaSetup() {
  const x = QZ.x; qzReload(); QA.x = x; QA.a = idOf(x);
  main.innerHTML = qaTabsHead(`W${x.week}·D${x.day} ${x.tag || ''}`) + qaModeBar() + ({ a: qaSetupA, b: qbSetupBody, c: qcSetupBody }[QA.mode] || qaSetupA)(x);
}
function qaSetupA(x) {
  const lex = qaLex(x), rm = qzRecMap(), aid = idOf(x), st = { never: 0, wrong: 0, right: 0 }, seen = new Set();
  const pgs = qaRanges(x.passage).filter(([a, b]) => { const text = x.passage.slice(a, b), c = qaCands(text, lex); let k = 0; c.forEach(o => { o.key = qaKeyOf(aid, x.passage, a + o.s, o, 'az'); if (!seen.has(o.key)) { seen.add(o.key); st[qzBucketOf(rm, o)]++; } k++; }); return k >= 2; });
  const nc = st.never + st.wrong + st.right;
  return `<div class="${card} p-4 mb-4"><p class="text-sm font-bold mb-1">📖 A 文章克漏字</p>
    <p class="text-xs text-slate-500 leading-relaxed">整篇文章隨機挖空（單字、片語、詞形），下方是球標。<b>點空格 → 點球標</b>填入；點已填的空格，球標就回到下方。文章太長會分頁。</p>
    <p class="text-xs text-slate-500 mt-2">${nc ? `這篇約 ${pgs.length} 頁，可挖空 ${nc} 處：沒考過 ${st.never}・答錯過 ${st.wrong}・答對過 ${st.right}` : '這篇沒有可挖空的字'}</p>
    ${qaDenH('空格數')}
    <p class="text-xs text-slate-500 mt-3 leading-relaxed">空格的挑選：約 70% 沒考過的、25% 答錯過的、5% 答對過的；每次都重新隨機。${qaLastH(qaLast(aid, 'az'))}</p>
    <button onclick="qaStart()" ${nc >= 2 ? '' : 'disabled'} class="${btn} ${dnPri} w-full mt-4 disabled:opacity-40">開始</button></div>`;
}
function qbSetupBody(x) {
  const aid = idOf(x), lex = qaLex(x), rm = qzRecMap(), ss = qaSents(x).filter(q => q.wc >= 4 && q.wc <= 28), hit = new Set(), st = { never: 0, wrong: 0, right: 0 }, seen = new Set();
  qaCands(x.passage, lex).forEach(o => { const q = ss.find(v => o.s >= v.from && o.e <= v.to); if (!q) return; hit.add(q.idx); o.key = qaKeyOf(aid, x.passage, o.s, o, 'sb'); if (!seen.has(o.key)) { seen.add(o.key); st[qzBucketOf(rm, o)]++; } });
  const ok = hit.size >= 1 && qmSupported();
  return `<div class="${card} p-4 mb-4"><p class="text-sm font-bold mb-1">🎤 B 口說挖空</p>
    <p class="text-xs text-slate-500 leading-relaxed">整篇文章顯示，有些句子被挖掉一個單字或片語。<b>點有底色的句子 → 按 🎤 把整句念出來</b>（要連被挖掉的字一起念），語音辨識會評整句的相符率，也檢查空格那個字有沒有念對。看不出來可以按 💡 提示。</p>
    <p class="text-xs text-slate-500 mt-2">${hit.size ? `這篇有 ${hit.size} 句可以挖空來念，共 ${seen.size} 個空格：沒考過 ${st.never}・答錯過 ${st.wrong}・答對過 ${st.right}` : '這篇沒有適合挖空念的句子'}</p>
    ${qaDenH('要念的句數')}${qaSupWarn()}
    <p class="text-xs text-slate-500 mt-3 leading-relaxed">空格題算對＝空格字念對，而且整句相符率 ≥ ${qaPassS()}%。空格的挑選：約 70% 沒考過的、25% 答錯過的、5% 答對過的。${qaLastH(qaLast(aid, 'sb'))}</p>
    <button onclick="qaStart()" ${ok ? '' : 'disabled'} class="${btn} ${dnPri} w-full mt-4 disabled:opacity-40">開始</button></div>`;
}
function qcSetupBody(x) {
  const aid = idOf(x), rm = qzRecMap(), all = qaSents(x).filter(q => q.wc >= 3 && /[A-Za-z]/.test(q.t)), st = { never: 0, wrong: 0, right: 0 };
  all.forEach(q => { q.key = qaSentKey(aid, q); st[qzBucketOf(rm, q)]++; });
  const ok = all.length >= 1 && qmSupported();
  return `<div class="${card} p-4 mb-4"><p class="text-sm font-bold mb-1">🎧 C 跟讀</p>
    <p class="text-xs text-slate-500 leading-relaxed">一次一句，隨機不照順序。<b>按 🔊 聽原音（每句最多 3 次）→ 按 🎤 跟著念一次</b>，語音辨識會評相符率；可以重念，按「下一句」時記錄最後一次的結果。</p>
    <p class="text-xs text-slate-500 mt-2">${all.length ? `這篇有 ${all.length} 句可練：沒練過 ${st.never}・上次沒到 ${qaPassS()}% 的 ${st.wrong}・到過 ${qaPassS()}% 的 ${st.right}` : '這篇沒有可練的句子'}</p>
    <div class="flex flex-wrap items-center gap-2 mt-3 text-sm"><span>句數</span>${QC_N.map(n => `<button onclick="qcSetN(${n})" class="${dnSm} ${QA.cn === n ? '!bg-indigo-600 !text-white !border-indigo-600' : ''}">${n}</button>`).join('')}<span class="ml-2">文字</span><button onclick="qcTxt()" class="${dnSm}">${QA.ctxt ? '顯示' : '遮住'}</button>${qaInfoBtn()}</div>${qaSupWarn()}
    <p class="text-xs text-slate-500 mt-3 leading-relaxed">句子的挑選：約 70% 沒練過的、25% 上次沒到 ${qaPassS()}% 的、5% 到過的。播放用文章的 mp3（沒有 timing 時是機器發音）。${qaLastH(qaLast(aid, 'ss'))}</p>
    <button onclick="qaStart()" ${ok ? '' : 'disabled'} class="${btn} ${dnPri} w-full mt-4 disabled:opacity-40">開始</button></div>`;
}

function qaRun() {
  const x = QZ.x, P = QA.pages[QA.pi], n = P.blanks.length, filled = P.fill.filter(f => f != null).length, np = QA.pages.length;
  let h = '', pos = 0; P.blanks.forEach((b, i) => { h += esc(P.text.slice(pos, b.s)) + qaBlank(P, i); pos = b.e; }); h += esc(P.text.slice(pos));
  const okN = P.blanks.filter((_, i) => qaIsOk(P, i)).length;
  let bottom = '';
  if (!P.done) {
    const pool = P.balls.map(o => P.fill.includes(o.id)
      ? `<span class="rounded-full border border-dashed border-slate-300 dark:border-slate-700 px-3 py-1.5 text-sm text-slate-300 dark:text-slate-600 select-none">${esc(o.t)}</span>`
      : `<button type="button" onclick="qaBall(${o.id})" class="rounded-full border border-indigo-300 bg-white dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-slate-700 px-3 py-1.5 text-sm shadow-sm">${esc(o.t)}</button>`).join('');
    bottom = `<div class="sticky bottom-0 md:bottom-3 z-20 -mx-3 md:mx-0 mt-3 p-3 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-t md:border md:rounded-xl border-slate-200 dark:border-slate-800"><div class="flex flex-wrap gap-2 max-h-40 overflow-y-auto">${pool}</div><button onclick="qaSubmit()" class="${btn} ${dnPri} w-full mt-3">交卷（${filled}/${n}）</button></div>`;
  } else {
    const li = P.blanks.map((b, i) => {
      const ok = qaIsOk(P, i), ball = P.fill[i] == null ? null : P.balls[P.fill[i]], e = b.lex.e, s = qaSent(P.text, b);
      return `<li class="rounded-lg border p-3 ${ok ? 'border-emerald-300 dark:border-emerald-800' : 'border-rose-300 dark:border-rose-800'}"><div class="flex items-center gap-2 mb-1"><span class="${dnChip}">${i + 1}</span><span class="font-bold ${ok ? 'text-emerald-600' : 'text-rose-600'}">${ok ? '✓' : '✗'}</span>${ok ? '' : `<span class="text-xs text-slate-500">你選：${ball ? esc(qaShow(b, ball)) : '（沒填）'}</span>`}<span class="ml-auto flex gap-2"><button type="button" onclick="qaSay(${i})" class="text-slate-400 hover:text-indigo-600 text-lg" aria-label="播放單字">🔊</button><button type="button" onclick="qaSay(${i},1)" class="text-slate-400 hover:text-indigo-600 text-lg" aria-label="朗讀這一句">🗣</button></span></div>
        <p class="text-sm text-slate-600 dark:text-slate-300 mb-1">${esc(s.pre)}<b class="text-indigo-600 dark:text-indigo-400">${esc(b.surf)}</b>${esc(s.post)}</p>
        ${b.surf.toLowerCase() !== e.text.toLowerCase() ? `<p class="text-xs text-slate-500">文中用的是 <b>${esc(b.surf)}</b>（${esc(e.text)} 的變化形）</p>` : ''}<div class="text-sm space-y-0.5">${qzWhyWord(e)}</div></li>`;
    }).join('');
    bottom = `<div class="${card} p-4 mt-4"><p class="font-bold mb-2">本頁 ${okN}/${n}</p><ul class="space-y-2">${li}</ul></div>`;
  }
  main.innerHTML = qzHead(`W${x.week}·D${x.day} ${x.tag || ''} · 文章克漏字`, `<button onclick="qaExit()" class="${btn} ${dnLine} !py-1.5 text-xs">離開</button>`)
    + `<div class="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mb-3"><div class="h-full bg-indigo-500" style="width:${Math.round((QA.pi + (P.done ? 1 : 0)) / np * 100)}%"></div></div>
    <div class="${card} p-4 md:p-5">${P.done ? qzTopBar(`<button onclick="qaNext()" class="${btn} ${dnPri} flex-1">${QA.pi < np - 1 ? '下一頁' : '看成績'}</button>`) : ''}<div class="flex flex-wrap items-center gap-1.5 mb-3"><span class="${dnChip}">第 ${QA.pi + 1} / ${np} 頁</span><span class="${dnChip}">${n} 個空格</span>${P.done ? '' : '<span class="text-xs text-slate-500">點空格 → 點下方球標</span>'}</div><div class="whitespace-pre-wrap leading-8 text-base">${h}</div></div>` + bottom;
}
function qaResultA() {
  const x = QZ.x, n = QA.res.length, ok = QA.res.filter(r => r.ok).length, pc = n ? Math.round(ok / n * 100) : 0, pass = n && ok / n >= QZ_PASS, bad = QA.res.filter(r => !r.ok);
  const li = bad.map(r => { const P = QA.pages[r.p], b = r.b, s = qaSent(P.text, b); return `<li class="rounded-lg border border-rose-300 dark:border-rose-800 p-3 text-sm"><p class="text-slate-600 dark:text-slate-300">${esc(s.pre)}<b class="text-indigo-600 dark:text-indigo-400">${esc(b.surf)}</b>${esc(s.post)}</p><p class="text-xs text-slate-500 mt-1">${r.ball ? `你選：${esc(qaShow(b, r.ball))}　` : '沒填　'}<b>${esc(b.lex.e.text)}</b>${b.lex.e.zh ? ' — ' + esc(b.lex.e.zh) : ''}</p></li>`; }).join('');
  main.innerHTML = qzHead(`W${x.week}·D${x.day} ${x.tag || ''} · 文章克漏字`, `<button onclick="qaExit()" class="${btn} ${dnLine} !py-1.5 text-xs">回設定</button>`)
    + `<div class="${card} p-5 text-center mb-4"><p class="text-4xl font-bold ${pass ? 'text-emerald-600' : 'text-amber-600'}">${pc}%</p><p class="text-sm text-slate-500 mt-1">${ok} / ${n} 空格答對${pass ? '　✓ 通過' : `　（${Math.round(QZ_PASS * 100)}% 通過）`}</p></div>`
    + (bad.length ? `<div class="${card} p-4 mb-4"><p class="text-sm font-bold mb-2">答錯的空格</p><ul class="space-y-2">${li}</ul></div>` : '')
    + `<div class="flex gap-2"><button onclick="qaAgain()" class="${btn} ${dnPri} flex-1">再測一次</button><button onclick="qaExit()" class="${btn} ${dnLine} flex-1">回設定</button></div>`;
}
function qaResult() { if (QA.mode === 'a') return qaResultA(); return qaResultBC(); }
function qaRender() {
  if (!QZ.x) return;
  if (QA.st === 'run') { if (QA.mode === 'a' && QA.pages[QA.pi]) return qaRun(); if (QA.mode === 'b' && QA.pages[QA.pi]) return qbRun(); if (QA.mode === 'c' && QA.cq[QA.ci]) return qcRun(); }
  if (QA.st === 'result') return qaResult();
  QA.st = 'setup'; qaSetup();
}

/* ---------- 動作 ---------- */
function qaLast(aid, mode) { let b = null; qzRecs().forEach(r => { if (r && String(r.id).startsWith('A|' + aid + '|') && (r.mode || 'az') === mode && (!b || r.t > b.t)) b = r; }); return b; }
function qaMode(k) { if (QA.mode === k) return; QA.mode = k; qzPrefSave(); qaRender(); }
function qaSetDen(i) { QA.den = i; qzPrefSave(); qaSetup(); }
function qaStart() {
  qzReload(); const x = QZ.x; QA.res = []; QA.pi = 0; QA.ci = 0; QA.rec = null; QA.pages = []; QA.cq = [];
  if (QA.mode !== 'a' && !qmSupported()) { dnToast('這個瀏覽器不支援語音辨識'); return; }
  if (QA.mode === 'a') QA.pages = qaBuild(x); else if (QA.mode === 'b') QA.pages = qbBuild(x); else QA.cq = qcBuild(x);
  if (!QA.pages.length && !QA.cq.length) { dnToast('這篇沒有可出題的內容'); return; }
  QA.st = 'run'; QA.t0 = Date.now(); qzStopAudio(); qaRender(); window.scrollTo({ top: 0 });
}
function qaAgain() { qaReset(); qaStart(); }
function qaExit() {
  const prog = QA.res.length || QA.cq.some(q => q.res) || QA.pages.some(P => P.sents && P.sents.some(q => q.res));
  if (QA.st === 'run' && prog && !confirm('離開測驗？已交卷的空格／已完成的句子會保留紀錄，但這一回不會計入成績。')) return;
  qmCancel(); if (typeof skKeepFree === 'function') skKeepFree(); qzStopAudio(); qaReset(); qaRender();
}
const qaNextEmpty = (P, from) => { const n = P.fill.length; for (let k = 1; k <= n; k++) { const j = (from + k) % n; if (P.fill[j] == null) return j; } return -1; };
function qaSel(i) { // 點空格：空的 → 選取；已填的 → 球標回到池裡，並選取這格
  const P = QA.pages[QA.pi]; if (!P || P.done) return;
  P.fill[i] = null; P.sel = i; qaRender();
}
function qaBall(id) { // 點池裡的球標：填進目前選取的空格（沒選或那格已填 → 第一個空格）
  const P = QA.pages[QA.pi]; if (!P || P.done || P.fill.includes(id)) return;
  let t = P.sel; if (t < 0 || P.fill[t] != null) t = P.fill.findIndex(f => f == null); if (t < 0) return;
  P.fill[t] = id; P.sel = qaNextEmpty(P, t); qaRender();
}
function qaSubmit() {
  const P = QA.pages[QA.pi]; if (!P || P.done) return;
  const empty = P.fill.filter(f => f == null).length;
  if (empty && !confirm(`還有 ${empty} 個空格沒填，沒填的算答錯，確定交卷？`)) return;
  P.blanks.forEach((b, i) => { const ok = qaIsOk(P, i); qzRecord({ key: b.key }, ok); QA.res.push({ p: QA.pi, i, ok, b, ball: P.fill[i] == null ? null : P.balls[P.fill[i]] }); });
  P.done = true; P.sel = -1; qaRender(); window.scrollTo({ top: 0 });
}
function qaNext() {
  if (QA.pi < QA.pages.length - 1) { QA.pi++; qzStopAudio(); qaRender(); window.scrollTo({ top: 0 }); return; }
  qaFinish();
}
function qaFinish() {
  const aid = QA.a, t = Date.now(), n = QA.res.length, ok = QA.res.filter(r => r.ok).length, mode = QA_MC[QA.mode], L = qzRecs();
  if (!QZ.demo) { // 🧭 題型總覽的試測不寫紀錄
  L.push({ id: 'A|' + aid + '|' + t, a: aid, n, ok, t, mode });
    const drop = new Set(L.filter(r => r && String(r.id).startsWith('A|' + aid + '|') && (r.mode || 'az') === mode).sort((p, q) => q.t - p.t).slice(30).map(r => r.id)); // 每篇每種只留最近 30 回
    if (drop.size) { const keep = L.filter(r => !drop.has(r && r.id)); L.length = 0; keep.forEach(r => L.push(r)); }
  qzSaveR(); }
  QA.st = 'result'; qmCancel(); qzStopAudio(); qaRender(); window.scrollTo({ top: 0 });
}
function qaSay(i, sent) { // 🔊 單字（詳解的 mp3，沒有就機器發音）／🗣 這一句（機器發音）
  const P = QA.pages[QA.pi], b = P && P.blanks[i]; if (!b) return; qzStopAudio();
  if (sent) { const s = qaSent(P.text, b); qzTts(s.pre + b.surf + s.post); return; }
  if (typeof vplay === 'function') vplay(QA.a, b.lex.e.text, '', b.lex.e.text); else qzTts(b.surf);
}

/* ================= 麥克風：測驗口說題（B、C、看中文說英文、你說我念）與 🎤 語音輸入（新單字、單字總覽搜尋）共用 =================
   做法和「發音練習」視窗（pron.js 的 PR）同一套，避免卡麥：
   ① 開麥克風前先放掉所有播放資源（prRelease），等音檔真的關閉，並和上一次收麥克風隔一小段時間。
   ② 辨識自己斷線就用「新物件」接回去；6 秒內沒有 soundstart／speechstart／result 就重開辨識（最多 2 次）。
   ③ iPhone 用常駐麥克風（skKeepGet，整頁重用同一條串流，用完保留 10 分鐘），並量音量：全靜音＝串流死了，直接講清楚。
   停頓 2.2 秒自動結束；20 秒沒有任何字、或 45 秒上限也會結束。這裡不錄音檔，只做辨識。
   qmStart(cb, opt)：opt.lang 語言；opt.once＝語音輸入（說完一段就結束）；opt.onText(文字)；opt.live()＝麥克風真的開了；opt.done()＝結束或取消都會呼叫。 */
const QM = { st: 'idle', r: null, final: '', interim: '', alts: [], lastAlts: [], lastHeard: '', err: '', tk: 0, cb: null, opt: null, t1: null, t2: null, t3: null, wd: null, mt: null, m: null, up: false, live: false, wdN: 0, rsT: [], pk: 0, blk: 0, fail: 0, dead: false }; // alts＝每個定稿片段的候選（maxAlternatives＝5）；lastAlts／lastHeard＝剛結束那一次，給 qaScore 用
const QM_DEAD = '麥克風被系統卡住了（收到的是全靜音）。請按「🔧 重置麥克風」再試；還是不行，請重新載入頁面。';
const qmSupported = () => typeof skSR === 'function' && !!skSR();
const qmOn = tk => tk === QM.tk && QM.st === 'rec';
const qmText = () => (QM.final + ' ' + QM.interim).trim();
function qmTimers() { ['t1', 't2', 't3', 'wd', 'mt'].forEach(k => { clearTimeout(QM[k]); QM[k] = null; }); }
function qmRelease() { // 收掉辨識、音量計、計時器
  qmTimers(); const r = QM.r, m = QM.m; QM.r = null; QM.m = null;
  if (r || m) SK.lastEnd = Date.now();
  if (r) { r.onresult = r.onend = r.onerror = r.onstart = r.onsoundstart = r.onspeechstart = null; try { r.abort(); } catch (e) {} }
  if (m) { try { m.stop(); } catch (e) {} }
}
function qmDone() { const o = QM.opt; QM.opt = null; if (o && o.done) { try { o.done(); } catch (e) { console.error(e); } } }
function qmCancel() { QM.tk++; qmRelease(); QM.st = 'idle'; QM.cb = null; qmDone(); }
function qmLbl() { // 等麥克風真的開了才提示開始說（太早說會漏掉前面的字）
  if (QM.st !== 'rec') return;
  const el = document.getElementById('qa-heard'), s = document.getElementById('qm-st');
  if (el && !qmText()) el.textContent = QM.live ? '🔴 請開始說…' : '⏳ 準備麥克風…';
  if (s) s.textContent = QM.live ? '🔴 錄音中…請說出剛剛聽到的句子。' : '⏳ 準備麥克風…';
}
function qmStart(cb, opt) { // cb(heard, err)；回傳 false＝沒辦法開始
  if (!qmSupported()) { dnToast('這個瀏覽器不支援語音辨識（請用 Chrome、Edge 或 iPhone 的 Safari）'); return false; }
  qmCancel();
  try { if (PR.ex === 'play') prExFinish(true); if (PR.st !== 'idle') prCancel(); } catch (e) {}
  let busy = false; try { busy = !!(SK.playing || SK.ctx || (typeof dnAu !== 'undefined' && dnAu) || speechSynthesis.speaking); } catch (e) {}
  try { skStopAll(); prRelease(); } catch (e) {}
  const keep = prKeepOn(), wait = Math.max(typeof S.spkWait === 'number' ? S.spkWait : QM.fail ? 700 : SK_MOB ? 350 : 0, keep ? 0 : 400);
  if (busy) SK.lastEnd = Date.now(); // 剛剛還在播音檔：也要隔一下才開麥克風
  prKeepTouch(); skAudioSession('play-and-record');
  const tk = QM.tk;
  Object.assign(QM, { st: 'rec', final: '', interim: '', alts: [], err: '', cb, opt: opt || null, up: false, live: false, dead: false, wdN: 0, rsT: [], pk: 0, blk: 0 });
  skLog('QM 準備錄音');
  const go = n => {
    if (!qmOn(tk)) return;
    if ((PR.ex !== '' || SK.mineRel) && n < 30) { setTimeout(() => go(n + 1), 100); return; } // 音檔還在關閉
    const w = wait - (Date.now() - (SK.lastEnd || 0)); if (w > 0) { setTimeout(() => go(n), w); return; }
    qmOpen(tk, 0);
    if (keep && qmOn(tk)) qmMeter(tk); // 順序和發音練習一樣：先開辨識，再要麥克風
    QM.t1 = setTimeout(() => { if (qmOn(tk) && !qmText()) { QM.err = '沒有聽到聲音。靠近麥克風再試一次。'; qmFinish(tk); } }, 20000);
    QM.t3 = setTimeout(() => { if (qmOn(tk)) qmStop(); }, 45000);
  };
  setTimeout(qmLbl, 0);
  go(0); // 不用等的時候會同步開始（保留使用者手勢，iPhone 需要）
  return true;
}
function qmOpen(tk, n) { // 每次（含重開）都建新的辨識物件；start 失敗（上一個還沒完全結束）就等一下再試
  if (!qmOn(tk)) return;
  const r = new (skSR())(), o = QM.opt || {}; QM.r = r;
  r.lang = o.lang || 'en-US'; r.continuous = !o.once; r.interimResults = true; r.maxAlternatives = 5;
  r.onstart = () => { if (r !== QM.r) return; if (!QM.live) { QM.live = true; if (o.live) o.live(); } qmLbl(); };
  r.onsoundstart = r.onspeechstart = () => { if (r === QM.r) QM.up = true; };
  r.onresult = e => {
    if (r !== QM.r || tk !== QM.tk) return;
    QM.up = true; QM.rsT = [];
    let fin = '', itm = '';
    for (let k = e.resultIndex; k < e.results.length; k++) { if (e.results[k].isFinal) { fin += ' ' + e.results[k][0].transcript; QM.alts.push(Array.from(e.results[k]).map(a => a.transcript)); } else itm += ' ' + e.results[k][0].transcript; }
    if (fin.trim()) QM.final = (QM.final + ' ' + fin).trim();
    QM.interim = itm.trim();
    const t = qmText(), el = document.getElementById('qa-heard'); if (el && t) el.textContent = t;
    if (o.onText && t) o.onText(t);
    clearTimeout(QM.t2); if (t && QM.st === 'rec') QM.t2 = setTimeout(() => { if (qmOn(tk)) qmStop(); }, 2200);
  };
  r.onerror = e => {
    skLog('QM ERROR ' + e.error);
    if (r !== QM.r || e.error === 'no-speech' || e.error === 'aborted') return;
    QM.err = ({ 'not-allowed': '麥克風權限被拒絕：請點網址列左邊的圖示（🔒 或 ⚙）→「麥克風」→ 允許，然後重新整理頁面。', 'service-not-allowed': '此瀏覽器不允許語音辨識服務。', 'audio-capture': '找不到麥克風，或被其他程式佔用。', network: '語音辨識需要網路連線。' })[e.error] || ('語音辨識錯誤（' + e.error + '），請再試一次。');
    qmFinish(tk);
  };
  r.onend = () => {
    if (r !== QM.r || tk !== QM.tk) return;
    if (QM.st !== 'rec') { qmFinish(tk); return; }
    if (QM.interim) { QM.final = qmText(); QM.interim = ''; }
    if (o.once && QM.final) { qmFinish(tk); return; }
    const now = Date.now(); QM.rsT = QM.rsT.filter(t => now - t < 8000); QM.rsT.push(now);
    if (QM.rsT.length > 6) { if (!QM.final) QM.err = '語音辨識一直中斷，請再按一次 🎤。'; qmFinish(tk); return; } // 8 秒內連續斷 6 次以上才放棄
    skLog('QM 自動重開辨識'); setTimeout(() => { if (r === QM.r) qmOpen(tk, 0); }, 60);
  };
  try { r.start(); }
  catch (e) {
    skLog('QM start() 失敗 ' + (e && e.name));
    if (n < 8) { setTimeout(() => { if (r === QM.r) qmOpen(tk, n + 1); }, 250); return; }
    QM.err = '語音辨識沒有啟動成功，請再按一次 🎤；還是不行請重新載入頁面。'; qmFinish(tk); return;
  }
  clearTimeout(QM.wd); if (QM.up) return;
  QM.wd = setTimeout(() => { // 看門狗：麥克風沒真正收到聲音
    if (r !== QM.r || !qmOn(tk) || QM.up) return;
    const k = ++QM.wdN; skLog('QM 看門狗：6 秒內沒有收到聲音（第 ' + k + ' 次）');
    if (k > 2) { QM.err = '一直沒有聽到聲音。請靠近麥克風再試一次。'; qmFinish(tk); return; }
    r.onresult = r.onend = r.onerror = r.onstart = r.onsoundstart = r.onspeechstart = null; try { r.abort(); } catch (e) {}
    setTimeout(() => { if (r === QM.r) qmOpen(tk, 0); }, 300 * k);
  }, 6000);
}
async function qmMeter(tk) { // iPhone 常駐麥克風＋音量計（真的麥克風連環境雜音都不會是精確的 0）
  let st; try { st = await skKeepGet(); } catch (e) { skLog('QM 取不到常駐麥克風 ' + (e && e.name)); return; }
  if (!qmOn(tk) || !skPcmOk()) return;
  try {
    const m = new SkPcmRec(st);
    m.proc.onaudioprocess = e => { const d = e.inputBuffer.getChannelData(0); let p = 0; for (let i = 0; i < d.length; i += 8) { const v = Math.abs(d[i]); if (v > p) p = v; } if (p > QM.pk) QM.pk = p; QM.blk++; }; // 只量音量，不存聲音
    m.start(); QM.m = m;
    QM.mt = setTimeout(() => { if (qmOn(tk) && !qmText() && !(QM.blk > 0 && QM.pk > 0.0001)) { skLog('QM 麥克風全靜音 blocks=' + QM.blk); QM.dead = true; QM.err = QM_DEAD; qmFinish(tk); } }, 1800);
  } catch (e) { skLog('QM 音量計失敗 ' + (e && (e.name || e.message))); }
}
function qmStop() {
  if (QM.st !== 'rec') return;
  const tk = QM.tk; QM.st = 'proc'; qmTimers();
  if (!QM.r) { setTimeout(() => qmFinish(tk), 0); return; } // 麥克風還沒開就按停止
  try { QM.r.stop(); } catch (e) {}
  QM.t3 = setTimeout(() => { if (tk === QM.tk) qmFinish(tk); }, 1500);
}
function qmFinish(tk) {
  if (tk !== QM.tk || QM.st === 'idle') return;
  const heard = qmText(), err = QM.err, cb = QM.cb;
  qmRelease(); QM.st = 'idle'; QM.cb = null; QM.tk++;
  QM.fail = heard ? 0 : QM.fail + 1; if (heard) QM.dead = false;
  if (QM.dead) { PR.holdUntil = 0; skKeepFree(); } // 放掉死掉的串流，下次再按會重新取
  QM.lastAlts = QM.alts.slice(); QM.lastHeard = heard; // cb 裡呼叫 qaScore(t, heard) 時用得到（heard 一致才採用）
  qmDone();
  if (typeof cb === 'function') cb(heard, err);
}
async function qmFix() { // 🔧 重置：回傳要顯示的訊息。iPhone 上「放掉再重取」反而會變成全靜音，所以常駐麥克風還正常時就留著，只重開辨識與播放
  qmCancel(); try { if (PR.ex === 'play') prExFinish(true); skStopAll(); prRelease(); } catch (e) {}
  const keep = prKeepOn(), t = SK.keepSt && SK.keepSt.getAudioTracks()[0], dead = QM.dead; QM.dead = false;
  if (keep && !dead && t && t.readyState === 'live' && !t.muted) return '已重置，請再按一次 🎤';
  PR.holdUntil = 0; skKeepFree(); skAudioSession('play-and-record');
  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    try { if (keep) { await skKeepGet(); prKeepTouch(); } else { const st = await navigator.mediaDevices.getUserMedia({ audio: true }); st.getTracks().forEach(x => x.stop()); SK.lastEnd = Date.now(); } }
    catch (e) { return e && e.name === 'NotAllowedError' ? '麥克風權限被拒絕：請點網址列左邊的圖示（🔒 或 ⚙）→「麥克風」→ 允許，然後重新整理頁面。' : '已重置，但還是取不到麥克風：請先關掉通話、錄音、語音助理等佔用麥克風的 App。'; }
  }
  return dead ? '已重新取得麥克風，請再按一次 🎤；還是沒聲音請重新載入頁面' : '已重置，請再按一次 🎤';
}
async function qmReset() { QA.rec = null; dnToast(await qmFix()); qaRender(); }
document.addEventListener('visibilitychange', () => { if (document.hidden && QM.st !== 'idle') { const tk = QM.tk; if (!qmText()) QM.err = '切到別的畫面，錄音已停止，請再按一次 🎤。'; qmFinish(tk); } });

/* ---------- B、C 共用：句子清單、評分、原音 ---------- */
const qaSents = x => skBuild(x).map((s, i) => Object.assign({ idx: i, wc: skWc(s.t) }, s)); // 和語音練習頁同一份句子（編號一致，剪裁微調也一樣）
const qaSentKey = (aid, s) => `${aid}|ss|${qzH(s.t)}`; // 句子紀錄：B、C 共用
/* 評分走 speechmatch.js 的 skScoreHeard（同音字等放寬規則、多候選都在那裡）；heard 與剛結束那一次辨識相同時，才帶入它的候選 */
function qaScore(t, heard) { const b = skScoreHeard([{ t }], heard, QM.lastHeard === heard ? QM.lastAlts : null), c = b.c; return { pct: c.pct, words: c.sents[0].words, diff: c.diff, heard: b.h || heard }; }
function qaRecSent(key, pct) { // 句子紀錄：沿用 qzRecord（≥ 通過分數算對），再多存 p＝最近一次分數、b＝最佳分數
  qzRecord({ key }, pct >= qaPassS());
  const r = qzRecs().find(v => v && v.id === key); if (r) { r.p = pct; r.b = Math.max(r.b || 0, pct); qzSaveR(); }
}
const qaResH = r => `<div class="mb-3"><div class="flex flex-wrap items-center gap-2 mb-2"><span class="rounded-full px-3 py-1 text-sm font-bold ${skPctCls(r.pct)}">${r.pct}%</span><span class="text-sm">${skMsg(r.pct)}</span></div><p class="leading-relaxed text-sm">${skWordsH(r.words)}</p>${skDiffH(r)}</div>`;
let QA_WP = null;
function qaPlaySeg(s) { // 播這一句的原音（skPlay：有 mp3＋timing 播片段，否則機器發音）；播完自動重畫按鈕
  if (typeof skPlay !== 'function') return;
  skPlay(QZ.x, s, s.idx);
  clearInterval(QA_WP); QA_WP = setInterval(() => { if (QA.st !== 'run' || typeof SK === 'undefined' || !SK.playing) { clearInterval(QA_WP); if (QA.st === 'run' && QM.st === 'idle') qaRender(); } }, 300);
  qaRender();
}
const qaPlaying = s => typeof SK !== 'undefined' && SK.playing === 'model' && SK.pk === s.idx;
const qaExitBtn = () => `<button onclick="qaExit()" class="${btn} ${dnLine} !py-1.5 text-xs">離開</button>`; // 要用函式：btn、dnLine 是 daily.js 的，載入 quizart.js 時還沒有

/* ================= B 口說挖空 ================= */
function qbBuild(x) {
  const aid = idOf(x), lex = qaLex(x), rm = qzRecMap(), sents = qaSents(x), groups = [], out = [];
  let g = null; sents.forEach(q => { if (!g || (g.w + q.wc > QA_MAXW && g.list.length)) { g = { list: [], w: 0 }; groups.push(g); } g.list.push(q); g.w += q.wc; });
  groups.forEach(g => {
    const base = g.list[0].from, text = x.passage.slice(base, g.list[g.list.length - 1].to);
    const ss = g.list.map(q => { const raw = text.slice(q.from - base, q.to - base); return { idx: q.idx, from: q.from - base, to: q.to - base, lead: raw.length - raw.replace(/^\s+/, '').length, t: q.t, wc: q.wc, seg: q, key: qaSentKey(aid, q), blank: null, res: null, hint: false, msg: '' }; });
    const sentOf = o => ss.findIndex(q => q.wc >= 4 && q.wc <= 28 && o.s >= q.from && o.e <= q.to);
    const c = qaCands(text, lex).filter(o => sentOf(o) >= 0); c.forEach(o => { o.key = qaKeyOf(aid, x.passage, base + o.s, o, 'sb'); });
    const picks = qaPick(c, Math.max(1, Math.min(6, Math.round(g.w / QB_DEN[QA.den]))), rm, text, sentOf);
    if (!picks.length) return;
    picks.forEach(o => {
      const q = ss[sentOf(o)], bs = o.s - q.from - q.lead, be = bs + (o.e - o.s), toks = []; let k = 0;
      q.t.replace(/\S+/g, (w, ofs) => { if (ofs < be && ofs + w.length > bs) toks.push(k); k++; return w; }); // 空格在「念出來的字」裡是第幾個字（可能不只一個）
      q.blank = { s: o.s, e: o.e, surf: o.surf, key: o.key, lex: o.lex, toks };
    });
    out.push({ text, sents: ss, sel: -1, done: false });
  });
  return out;
}
const qbBlankOk = s => !!(s.res && s.blank.toks.length && s.blank.toks.every(k => s.res.words[k] && s.res.words[k].ok));
const qbSentOk = s => qbBlankOk(s) && s.res.pct >= qaPassS();
const qbNo = (P, s) => P.sents.filter(q => q.blank).indexOf(s) + 1;
function qbHole(P, s) {
  if (!P.done && !s.res) return `<span class="inline-block min-w-[3.5rem] text-center border-b-2 border-dashed border-slate-400 text-slate-400"><sup class="text-[0.625rem]">${qbNo(P, s)}</sup>＿＿</span>`;
  return `<b class="${qbBlankOk(s) ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">${esc(s.blank.surf)}</b>`;
}
function qbPanel(P) {
  const i = P.sel, s = i >= 0 ? P.sents[i] : null;
  if (!s) return '<p class="text-sm text-slate-500">點一個有底色的句子，再按 🎤 把整句念出來。</p>';
  const act = QM.st !== 'idle' && QA.rec && QA.rec.i === i, e = s.blank.lex.e;
  let h = `<div class="flex flex-wrap items-center gap-2 mb-2"><span class="${dnChip}">第 ${qbNo(P, s)} 個空格</span>${s.hint ? '' : `<button onclick="qbHint(${i})" class="${dnSm}">💡 提示</button>`}<button onclick="qmReset()" class="${dnSm} ml-auto">🔧 重置麥克風</button></div>`;
  if (s.hint) h += `<p class="text-xs text-slate-500 mb-2">提示：${esc(e.zh || e.en || '')}　${esc(s.blank.surf[0])} ${esc(s.blank.surf.slice(1).replace(/[A-Za-z]/g, '_'))}</p>`;
  if (act && QM.st === 'rec') return h + `<p id="qa-heard" class="text-sm min-h-[1.5rem] mb-2 text-slate-600 dark:text-slate-300">…</p><button onclick="qbMic(${i})" class="${btn} ${dnPri} w-full">⏹ 念完了（停止）</button>`;
  if (act) return h + '<p class="text-sm text-slate-500">辨識中…</p>';
  if (s.msg) h += `<p class="text-sm text-rose-600 dark:text-rose-400 mb-2">${esc(s.msg)}</p>`;
  if (s.res) h += `<p class="text-sm mb-2">空格那個字：${qbBlankOk(s) ? '<b class="text-emerald-600">✓ 念對了</b>' : '<b class="text-rose-600">✗ 沒念對</b>'}　整句：${qbSentOk(s) ? '✓' : '✗'}</p>` + qaResH(s.res);
  return h + `<div class="flex gap-2"><button onclick="qbMic(${i})" class="${btn} ${dnPri} flex-1">🎤 ${s.res ? '重念' : '開始念這一句'}</button>${s.res ? `<button onclick="qbSay(${i})" class="${btn} ${dnLine}">${qaPlaying(s.seg) ? '⏹' : '🔊 聽原音'}</button>` : ''}</div>`;
}
function qbRun() {
  const x = QZ.x, P = QA.pages[QA.pi], np = QA.pages.length, bs = P.sents.filter(q => q.blank), doneN = bs.filter(q => q.res).length;
  let h = '', pos = 0;
  P.sents.forEach((s, i) => {
    h += esc(P.text.slice(pos, s.from)); pos = s.to;
    if (!s.blank) { h += esc(P.text.slice(s.from, s.to)); return; }
    const b = s.blank, st = s.res ? (qbSentOk(s) ? 'bg-emerald-50 dark:bg-emerald-950/30' : 'bg-rose-50 dark:bg-rose-950/30') : 'bg-amber-50 dark:bg-amber-950/30';
    const cls = P.done ? st : P.sel === i ? `${st} ring-2 ring-indigo-400` : `${st} hover:bg-amber-100 dark:hover:bg-amber-950/60 cursor-pointer`;
    h += `<span ${P.done ? '' : `onclick="qbSel(${i})"`} class="rounded px-0.5 ${cls}">${esc(P.text.slice(s.from, b.s))}${qbHole(P, s)}${esc(P.text.slice(b.e, s.to))}</span>`;
  });
  h += esc(P.text.slice(pos));
  let bottom;
  if (!P.done) bottom = `<div class="sticky bottom-0 md:bottom-3 z-20 -mx-3 md:mx-0 mt-3 p-3 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-t md:border md:rounded-xl border-slate-200 dark:border-slate-800">${qbPanel(P)}<button onclick="qbSubmit()" class="${btn} ${dnLine} w-full mt-3">完成本頁（已念 ${doneN}/${bs.length}）</button></div>`;
  else {
    const li = bs.map(s => { const ok = qbSentOk(s), e = s.blank.lex.e; return `<li class="rounded-lg border p-3 ${ok ? 'border-emerald-300 dark:border-emerald-800' : 'border-rose-300 dark:border-rose-800'}"><div class="flex flex-wrap items-center gap-2 mb-1"><span class="${dnChip}">${qbNo(P, s)}</span><span class="font-bold ${ok ? 'text-emerald-600' : 'text-rose-600'}">${ok ? '✓' : '✗'}</span>${s.res ? `<span class="rounded-full px-2 py-0.5 text-xs font-bold ${skPctCls(s.res.pct)}">${s.res.pct}%</span><span class="text-xs">空格字${qbBlankOk(s) ? '念對' : '沒念對'}</span>` : '<span class="text-xs text-slate-500">沒念</span>'}<button type="button" onclick="qbSay(${s.idx},1)" class="ml-auto text-slate-400 hover:text-indigo-600 text-lg" aria-label="聽原音">${qaPlaying(s.seg) ? '⏹' : '🔊'}</button></div><p class="text-sm leading-relaxed mb-1">${s.res ? skWordsH(s.res.words) : esc(s.t)}</p><div class="text-sm space-y-0.5">${qzWhyWord(e)}</div></li>`; }).join('');
    bottom = `<div class="${card} p-4 mt-4"><p class="font-bold mb-2">本頁 ${bs.filter(qbSentOk).length}/${bs.length}</p><ul class="space-y-2">${li}</ul></div>`;
  }
  main.innerHTML = qzHead(`W${x.week}·D${x.day} ${x.tag || ''} · 口說挖空`, qaExitBtn())
    + `<div class="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mb-3"><div class="h-full bg-indigo-500" style="width:${Math.round((QA.pi + (P.done ? 1 : 0)) / np * 100)}%"></div></div>
    <div class="${card} p-4 md:p-5">${P.done ? qzTopBar(`<button onclick="qaNext()" class="${btn} ${dnPri} flex-1">${QA.pi < np - 1 ? '下一頁' : '看成績'}</button>`) : ''}<div class="flex flex-wrap items-center gap-1.5 mb-3"><span class="${dnChip}">第 ${QA.pi + 1} / ${np} 頁</span><span class="${dnChip}">${bs.length} 句要念</span>${P.done ? '' : '<span class="text-xs text-slate-500">點有底色的句子 → 🎤 念整句</span>'}</div><div class="whitespace-pre-wrap leading-8 text-base">${h}</div></div>` + bottom;
}
function qbSel(i) {
  const P = QA.pages[QA.pi]; if (!P || P.done || !P.sents[i] || !P.sents[i].blank) return;
  if (QM.st !== 'idle' && QA.rec && QA.rec.i !== i) { qmCancel(); QA.rec = null; }
  if (typeof skStopPlay === 'function') skStopPlay();
  P.sel = i; qaRender();
}
function qbHint(i) { const P = QA.pages[QA.pi]; if (P && P.sents[i]) { P.sents[i].hint = true; qaRender(); } }
function qbMic(i) {
  const P = QA.pages[QA.pi], s = P && P.sents[i]; if (!P || P.done || !s) return;
  if (QM.st === 'rec') { qmStop(); qaRender(); return; }
  if (QM.st !== 'idle') return;
  const pi = QA.pi; s.msg = ''; P.sel = i; QA.rec = { pi, i };
  if (qmStart((heard, err) => { QA.rec = null; if (QA.st !== 'run' || QA.pi !== pi) return; if (!heard) s.msg = err || '沒有辨識到聲音，靠近麥克風再試一次。'; else s.res = qaScore(s.t, heard); qaRender(); })) qaRender(); else QA.rec = null;
}
function qbSay(i, byIdx) { const P = QA.pages[QA.pi]; if (!P) return; const s = byIdx ? P.sents.find(q => q.idx === i) : P.sents[i]; if (s) qaPlaySeg(s.seg); }
function qbSubmit() {
  const P = QA.pages[QA.pi]; if (!P || P.done) return;
  const bs = P.sents.filter(q => q.blank), miss = bs.filter(q => !q.res).length;
  if (miss && !confirm(`還有 ${miss} 句沒念，沒念的算答錯，確定完成本頁？`)) return;
  qmCancel(); QA.rec = null; if (typeof skStopPlay === 'function') skStopPlay();
  bs.forEach(q => { const ok = qbSentOk(q); qzRecord({ key: q.blank.key }, ok); if (q.res) qaRecSent(q.key, q.res.pct); QA.res.push({ p: QA.pi, s: q, ok, pct: q.res ? q.res.pct : 0, res: q.res }); });
  P.done = true; P.sel = -1; qaRender(); window.scrollTo({ top: 0 });
}

/* ================= C 跟讀 ================= */
function qcBuild(x) {
  const aid = idOf(x), rm = qzRecMap(), all = qaSents(x).filter(q => q.wc >= 3 && /[A-Za-z]/.test(q.t));
  all.forEach(q => { q.key = qaSentKey(aid, q); });
  return qaDraw(all, QA.cn, rm, () => true).map(q => ({ s: q, plays: 0, res: null, msg: '' }));
}
function qcRun() {
  const x = QZ.x, it = QA.cq[QA.ci], n = QA.cq.length, rec = QM.st === 'rec', proc = QM.st === 'proc', playing = qaPlaying(it.s), left = Math.max(0, 3 - it.plays), show = QA.ctxt || it.res;
  const listen = `<button onclick="qcPlay()" ${rec || proc || (!playing && !it.res && left <= 0) ? 'disabled' : ''} class="${btn} ${dnLine} flex-1 disabled:opacity-40">${playing ? '⏹ 停止' : it.res ? '🔊 聽原音' : `🔊 聽（剩 ${left} 次）`}</button>`;
  const mic = rec ? `<button onclick="qcMic()" class="${btn} ${dnPri} flex-1">⏹ 念完了（停止）</button>` : proc ? `<button disabled class="${btn} ${dnPri} flex-1 opacity-40">辨識中…</button>` : `<button onclick="qcMic()" ${playing ? 'disabled' : ''} class="${btn} ${dnPri} flex-1 disabled:opacity-40">🎤 ${it.res ? '重念' : '開始跟讀'}</button>`;
  main.innerHTML = qzHead(`W${x.week}·D${x.day} ${x.tag || ''} · 跟讀`, qaExitBtn())
    + `<div class="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mb-3"><div class="h-full bg-indigo-500" style="width:${Math.round((QA.ci + (it.res ? 1 : 0)) / n * 100)}%"></div></div>
    <div class="${card} p-4 md:p-5"><div class="flex flex-wrap items-center gap-1.5 mb-3"><span class="${dnChip}">第 ${QA.ci + 1} / ${n} 句</span><button onclick="qcTxt(1)" class="${dnSm}">文字：${QA.ctxt ? '顯示' : '遮住'}</button><button onclick="qmReset()" class="${dnSm} ml-auto">🔧 重置麥克風</button></div>
    ${it.res ? qzTopBar(listen.replace(' flex-1', '') + `<button onclick="qcNext()" ${rec || proc ? 'disabled' : ''} class="${btn} ${dnPri} flex-1 disabled:opacity-40">${QA.ci < n - 1 ? '下一句' : '看成績'}</button>`) : ''}
    <p class="text-lg leading-8 mb-4 whitespace-pre-line ${show ? '' : 'text-slate-400'}">${show ? esc(it.s.t) : '🙈 文字已遮住：先聽，再跟著念'}</p>
    <div class="flex gap-2">${it.res ? '' : listen}${mic}</div>
    ${rec ? '<p id="qa-heard" class="text-sm min-h-[1.5rem] mt-3 text-slate-600 dark:text-slate-300">…</p>' : ''}
    ${!rec && !proc && it.msg ? `<p class="text-sm text-rose-600 dark:text-rose-400 mt-3">${esc(it.msg)}</p>` : ''}
    ${it.res && !rec && !proc ? `<div class="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800">${qaResH(it.res)}</div>` : ''}</div>
    ${it.res ? '' : `<div class="flex justify-end mt-4"><button onclick="qcNext(1)" ${rec || proc ? 'disabled' : ''} class="${btn} ${dnLine} disabled:opacity-40">跳過（0 分）</button></div>`}`;
}
function qcPlay() {
  const it = QA.cq[QA.ci]; if (!it || QM.st !== 'idle') return;
  if (!qaPlaying(it.s) && !it.res) { if (it.plays >= 3) { dnToast('每句最多聽 3 次'); return; } it.plays++; } // 按停止不算次數；念過之後聽原音不限次
  qaPlaySeg(it.s);
}
function qcMic() {
  const it = QA.cq[QA.ci]; if (!it) return;
  if (QM.st === 'rec') { qmStop(); qaRender(); return; }
  if (QM.st !== 'idle') return;
  const ci = QA.ci; it.msg = ''; QA.rec = { ci };
  if (qmStart((heard, err) => { QA.rec = null; if (QA.st !== 'run' || QA.ci !== ci) return; if (!heard) it.msg = err || '沒有辨識到聲音，靠近麥克風再試一次。'; else it.res = qaScore(it.s.t, heard); qaRender(); if (it.res) qzShowBar(); })) qaRender(); else QA.rec = null;
}
function qcNext(skip) {
  const it = QA.cq[QA.ci]; if (!it || (!it.res && !skip) || QM.st !== 'idle') return;
  if (typeof skStopPlay === 'function') skStopPlay();
  const pct = it.res ? it.res.pct : 0; qaRecSent(it.s.key, pct); QA.res.push({ s: it.s, pct, ok: pct >= qaPassS(), res: it.res });
  if (QA.ci < QA.cq.length - 1) { QA.ci++; qaRender(); window.scrollTo({ top: 0 }); } else qaFinish();
}
function qcSetN(n) { QA.cn = n; qzPrefSave(); qaSetup(); }
function qcTxt(inRun) { QA.ctxt = QA.ctxt ? 0 : 1; qzPrefSave(); if (inRun) qaRender(); else qaSetup(); }

/* ================= B、C 的成績 ================= */
function qaResultBC() {
  const x = QZ.x, n = QA.res.length, ok = QA.res.filter(r => r.ok).length, pc = n ? Math.round(ok / n * 100) : 0, pass = n && ok / n >= QZ_PASS, isB = QA.mode === 'b';
  const avg = n ? Math.round(QA.res.reduce((a, r) => a + r.pct, 0) / n) : 0, bad = QA.res.filter(r => !r.ok);
  const li = bad.map(r => { const w = r.res && r.res.words; return `<li class="rounded-lg border border-rose-300 dark:border-rose-800 p-3 text-sm"><div class="flex items-center gap-2 mb-1"><span class="rounded-full px-2 py-0.5 text-xs font-bold ${skPctCls(r.pct)}">${r.pct}%</span>${isB ? `<span class="text-xs text-slate-500">空格：<b>${esc(r.s.blank.surf)}</b>${r.res ? (qbBlankOk(r.s) ? '（念對）' : '（沒念對）') : '（沒念）'}</span>` : ''}</div><p class="leading-relaxed">${w ? skWordsH(w) : esc(r.s.t)}</p></li>`; }).join('');
  main.innerHTML = qzHead(`W${x.week}·D${x.day} ${x.tag || ''} · ${isB ? '口說挖空' : '跟讀'}`, `<button onclick="qaExit()" class="${btn} ${dnLine} !py-1.5 text-xs">回設定</button>`)
    + `<div class="${card} p-5 text-center mb-4"><p class="text-4xl font-bold ${pass ? 'text-emerald-600' : 'text-amber-600'}">${pc}%</p><p class="text-sm text-slate-500 mt-1">${ok} / ${n} ${isB ? '個空格題答對' : '句達標'}${pass ? '　✓ 通過' : `　（${Math.round(QZ_PASS * 100)}% 通過）`}</p><p class="text-xs text-slate-500 mt-1">平均相符率 ${avg}%（單句 ≥ ${qaPassS()}% 算達標）</p></div>`
    + (bad.length ? `<div class="${card} p-4 mb-4"><p class="text-sm font-bold mb-2">${isB ? '沒過的空格題' : '還要再練的句子'}</p><ul class="space-y-2">${li}</ul></div>` : '')
    + `<div class="flex gap-2"><button onclick="qaAgain()" class="${btn} ${dnPri} flex-1">再測一次</button><button onclick="qaExit()" class="${btn} ${dnLine} flex-1">回設定</button></div>`;
}
