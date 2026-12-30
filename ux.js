/* ux.js — 使用體驗：載入畫面、考題延後載入、點單字先看小卡片、手機文章頁縮成一排、重新整理留在原文章、電腦的「上一頁」、鎖定畫面控制、記住每篇聽到哪
   由 daily.html 在 daily.js 之前載入；裡面只在執行時才用到 daily.js／notes.js／quiz.js 的函式。樣式在 style.css 最下面「使用體驗」。 */

/* ===== 1. 載入題庫：顯示進度；先放上次的總表（只供看與預先點選），題庫好了才換成真的 ===== */
const UX = { ready: false, pend: null, snapT: 0, snapSig: '' };
async function uxFetchJson(url) { // 讀大檔並回報進度。伺服器有壓縮時拿不到總大小，所以用上一次的大小估計
  const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error('HTTP ' + r.status);
  if (!r.body || !r.body.getReader) return r.json();
  let total = 0; try { total = +localStorage.getItem('dailyDataLen') || 0; } catch (e) {}
  const rd = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; uxLoadPct(total ? Math.min(99, Math.round(n / total * 100)) : 0); }
  try { localStorage.setItem('dailyDataLen', n); } catch (e) {}
  uxLoadPct(100);
  return new Response(new Blob(parts)).json();
}
function uxLoadPct(p) {
  const b = document.getElementById('ux-ld'); if (!b) return;
  b.querySelector('i').style.width = (p || 8) + '%';
  b.querySelector('span').textContent = p >= 100 ? '整理題庫中…' : '正在載入題庫…' + (p ? ' ' + p + '%' : '（第一次比較久）');
}
const uxSnapUrl = 'ux-home-snapshot'; // 上次總表的畫面，只存在這台裝置（Cache Storage，不佔學習紀錄的空間）
async function uxLoadStart(useSnap) {
  document.documentElement.classList.toggle('dark', !!S.dark);
  main.innerHTML = '<div id="ux-ld" role="status"><span>正在載入題庫…</span><div><i></i></div></div>';
  if (!useSnap || !window.caches) return;
  try {
    const r = await (await caches.open('dailyUx')).match(uxSnapUrl), o = r && await r.json();
    if (!o || UX.ready || !document.getElementById('ux-ld')) return;
    side.innerHTML = o.side; const d = document.createElement('div'); d.id = 'ux-snap'; d.innerHTML = o.main; main.appendChild(d);
    if (window.csPlace) csPlace();
  } catch (e) {}
}
function uxSnapSave() { // 總表畫好後，記下來給下次開啟時先顯示
  if (!window.caches || cur.view !== 'home' || inMaint() || VOLID !== 'daily' || VOLADD !== null) return;
  clearTimeout(UX.snapT); UX.snapT = setTimeout(async () => {
    if (cur.view !== 'home' || inMaint() || VOLID !== 'daily' || VOLADD !== null) return;
    const s = side.cloneNode(true); s.querySelectorAll('.cs-slot').forEach(e => { e.innerHTML = ''; });
    const body = JSON.stringify({ side: s.innerHTML, main: main.innerHTML }); if (body === UX.snapSig) return; UX.snapSig = body;
    try { await (await caches.open('dailyUx')).put(uxSnapUrl, new Response(body, { headers: { 'Content-Type': 'application/json' } })); } catch (e) {}
  }, 1200);
}
document.addEventListener('click', e => { // 題庫還沒好就點了：記住要去的文章，好了自動打開；其他按鈕先不動作
  if (UX.ready) return;
  const b = e.target.closest && e.target.closest('#main [onclick],#side [onclick]'); if (!b || !document.getElementById('ux-ld')) return;
  e.preventDefault(); e.stopPropagation();
  const m = /^(?:openFromMatrix|go)\((\d+),(\d+)\)$/.exec((b.getAttribute('onclick') || '').trim());
  if (m) UX.pend = [+m[1], +m[2]];
  dnToast(m ? '題庫載入好就會打開這一篇' : '題庫還在載入，請稍等');
}, true);
function uxReady() { // boot 畫完第一個畫面後呼叫
  UX.ready = true; window.csLoadMs = Math.round(performance.now()); uxPlayTrim();
  if (UX.pend && find(UX.pend[0], UX.pend[1])) openFromMatrix(UX.pend[0], UX.pend[1]);
  UX.pend = null;
}

/* ===== 1b. 畫面最上面的載入條：點維護工具、下載考題、按「更新／回傳」時顯示，真的做完才收掉（不另外等待） =====
   同時有好幾件事在跑時，全部做完才收。用法：uxBar.on('名稱') … uxBar.off('名稱') */
window.uxBar = (() => {
  const run = new Set(); let el = null, t = 0;
  return {
    on(k) { run.add(k); clearTimeout(t); if (!el) { el = document.createElement('div'); el.id = 'ux-bar'; el.setAttribute('role', 'progressbar'); el.setAttribute('aria-label', '載入中'); el.innerHTML = '<i></i>'; document.body.appendChild(el); } el.className = 'on'; },
    off(k) { if (!run.delete(k) || run.size || !el) return; el.className = 'end'; t = setTimeout(() => { el.className = ''; }, 350); }
  };
})();
function uxPaint(fn) { // 先讓載入條畫出來再做事；分頁在背景時不會畫，用計時器補
  let done = false; const go = () => { if (done) return; done = true; fn(); };
  requestAnimationFrame(() => setTimeout(go)); setTimeout(go, 120);
}
let UX_MT = false;
function mtRun(fn) { // 點維護工具
  if (UX_MT) return; UX_MT = true; uxBar.on('tool');
  uxPaint(() => { UX_MT = false; try { fn(); } finally { uxBar.off('tool'); } });
}

/* ===== 2. 考題（quiz_items.json）延後載入：離開總表、進到文章／詳解／維護時才下載 ===== */
let QZ_READY = false, QZ_P = null;
function qzEnsure() {
  if (QZ_P) return QZ_P;
  const first = !QZ_READY;
  if (inMaint()) uxBar.on('quiz');
  return QZ_P = (async () => {
    try { await qzLoadItems(); } catch (e) {}
    uxBar.off('quiz');
    QZ_READY = true; if (!QZ_ITEMS.length) QZ_P = null; // 沒讀到（例如斷網）：下次需要時再試
    if (first || QZ_ITEMS.length) uxQuizReady();
  })();
}
function uxQuizReady() {
  if (QZ.st !== 'run' && QZ.st !== 'result') QZ.pool = null;
  if (cur.view === 'home' || cur.view === 'launch' || cur.view === 'topics' && !inMaint()) { if (cur.view === 'home') { PG_REC = null; const y = scrollY; renderMatrix(); window.scrollTo({ top: y }); } return; }
  const a = document.activeElement, typing = a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
  if (typing || (typeof DN !== 'undefined' && DN.sel) || (window.csBusy && csBusy())) { if (cur.view === 'quiz' && QZ.st !== 'run') render(); return; }
  const y = scrollY; render(); window.scrollTo({ top: y });
}
const uxNeedQuiz = () => inMaint() || !['home', 'launch', 'topics'].includes(cur.view);
/* 每個字的題數：記在這台裝置，開總表時不必為了算進度而下載整個考題檔。只記不到 PG_QN 題的字 */
const PG_SAVE = 'dailyPgCntV1'; let PG_OLD = null;
const pgBaseSig = x => dfHash(idOf(x) + '|' + dnExtraOf(x).length + '|' + pgWords(x).qs.join(','));
function pgSaved(x) {
  if (!PG_OLD) { try { PG_OLD = JSON.parse(localStorage.getItem(PG_SAVE) || '{}'); } catch (e) { PG_OLD = {}; } }
  const o = PG_OLD[idOf(x)]; if (!o || o.s !== pgBaseSig(x)) return null;
  return new Map(pgWords(x).qs.map(k => [k, k in o.l ? o.l[k] : PG_QN]));
}
function pgStore(x, n) {
  pgSaved(x); const l = {}; pgWords(x).qs.forEach(k => { const c = n.get(k) || 0; if (c < PG_QN) l[k] = c; });
  PG_OLD[idOf(x)] = { s: pgBaseSig(x), l }; try { localStorage.setItem(PG_SAVE, JSON.stringify(PG_OLD)); } catch (e) {}
}

/* ===== 3. 點文章裡的單字：先跳小卡片（中文、音標、發音、收藏），要深入再開完整詳解 ===== */
const WC = { o: null, at: null };
function wcOpen(ev, o) { // o＝{ i }（核心單字）或 { w }（詳解延伸／入庫的字）
  const t = ev && ev.target && ev.target.closest ? ev.target.closest('mark') : null;
  const all = [...document.querySelectorAll('#passage-text mark.hl,#pair-text mark.hl')];
  const el = t || all.find(m => o.i != null ? +m.dataset.vi === o.i : m.dataset.vx === o.w);
  WC.o = Object.assign({ w0: cur.w, d0: cur.d }, o); WC.at = el ? el.getBoundingClientRect() : null; wcDraw();
}
function wcDraw() {
  const o = WC.o, x = o && find(o.w0, o.d0); if (!x) return wcClose();
  const v = o.i != null ? x.vocab[o.i] : null, word = v ? v.word : o.w, e = dnFindExtraAny(x, word) || {}, id = idOf(x);
  const mk = v ? null : dnMarksOf(id).find(m => dnKey(m.text) === dnKey(word));
  o.key = v ? `v:${id}:${o.i}` : mk && /^[\w-]+$/.test(String(mk.id)) ? dnSaveKey(mk) : ''; o.word = word;
  const sv = o.key && S.saved[o.key], pos = (v && v.pos) || e.pos || '', ipa = (v && v.ipa) || e.ipa || '', zh = (v && v.zh) || e.zh || '';
  let c = document.getElementById('wc'); if (!c) { c = document.createElement('div'); c.id = 'wc'; c.setAttribute('role', 'dialog'); document.body.appendChild(c); }
  c.setAttribute('aria-label', '單字小卡片');
  c.innerHTML = `<div class="wc-h"><b>${esc(word)}</b><i>${esc(pos)}</i><button type="button" onclick="wcClose()" aria-label="關閉">✕</button></div>
    <div class="wc-p"><button type="button" onclick="wcSay()" aria-label="發音">🔊</button><span>${esc(ipa)}</span></div>
    <p class="wc-z">${zh ? esc(zh) : '這個字還沒有詳解'}</p>${e.en ? `<p class="wc-e">${esc(e.en)}</p>` : ''}
    <div class="wc-b">${o.key ? `<button type="button" onclick="wcSave()" class="nv nv-2" aria-pressed="${!!sv}">${sv ? '★ 已收藏' : '☆ 收藏'}</button>` : ''}<button type="button" onclick="wcFull()" class="nv nv-1">看完整詳解 →</button></div>`;
  if (isMobile() || !WC.at) { c.style.left = c.style.top = ''; c.classList.toggle('wc-m', true); return; }
  c.classList.remove('wc-m'); const r = WC.at, h = c.offsetHeight, w = c.offsetWidth;
  c.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left)) + 'px';
  c.style.top = (r.bottom + 8 + h > innerHeight && r.top - h - 8 > 0 ? r.top - h - 8 : Math.min(r.bottom + 8, Math.max(8, innerHeight - h - 8))) + 'px';
}
function wcClose() { const c = document.getElementById('wc'); if (c) c.remove(); WC.o = null; }
function wcSave() { const k = WC.o && WC.o.key; if (!k) return; const y = scrollY; toggleSave(k); window.scrollTo({ top: y }); wcDraw(); }
function wcFull() { const o = WC.o; wcClose(); if (!o) return; if (o.i != null) dnOpenVocab(o.i); else { const x = find(o.w0, o.d0); if (x) dnOpenExtra(idOf(x), o.w); } }
function wcSay() { // 發音：文章正在播就先暫停（保留位置，之後可以按「繼續」）
  const w = WC.o && WC.o.word; if (!w) return;
  const f = dnAuFiles(w, '', w).wf;
  if (Sp.mode === 'audio' && Sp.id && f && VW.files && VW.files.has(f)) {
    if (Sp.st === 'playing' || Sp.st === 'loading') spToggle(Sp.id);
    try { if (dnAu) dnAu.pause(); } catch (e) {}
    const done = spkBtn(), a = dnAu = new Audio('audio/daily/words/' + f + (VW.v ? '?v=' + VW.v : '')); a.onended = a.onpause = a.onerror = done; a.play().catch(done); return;
  }
  vplay('', w, '', w);
}
document.addEventListener('pointerdown', e => { if (WC.o && !e.target.closest('#wc') && !e.target.closest('mark.hl')) wcClose(); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && WC.o) { e.preventDefault(); e.stopImmediatePropagation(); wcClose(); } }, true);

/* ===== 4. 手機文章頁：往下捲時上方縮成一排（返回／倒轉／播放／單句），往上捲或回到頂端就全部出現 ===== */
let uxY = 0;
function uxMin(on) {
  const c = document.body.classList; if (c.contains('rd-min') === on) return;
  const b = document.getElementById('sp-bar'); if (on && !b) return;
  if (on) { const h = b.offsetHeight; c.add('rd-min'); document.body.style.setProperty('--sp-gap', Math.max(0, h - b.offsetHeight) + 'px'); } // 縮掉的高度補在下方，文章不會跳動
  else c.remove('rd-min');
}
window.addEventListener('scroll', () => {
  const y = Math.max(0, scrollY), d = y - uxY;
  if (typeof cur === 'undefined' || cur.view !== 'day' || !isMobile()) { uxY = y; uxMin(false); return; }
  const card = document.getElementById('sp-bar'), sec = card && card.parentNode, start = sec ? sec.getBoundingClientRect().top + y : 0;
  if (!sec || y < start - 60) { uxY = y; uxMin(false); return; }
  if (Math.abs(d) < 10) return; // 小幅晃動不切換
  uxY = y;
  if (d > 0) uxMin(true); else if (!spAnim) uxMin(false); // 播放時的自動捲動往回捲：不展開
}, { passive: true });

/* ===== 5. 重新整理留在原本的文章（只記在這個分頁；重新開網頁仍先看總表） ===== */
const UX_POS = 'dailyPos';
function uxPosSave() {
  if (!UX.ready) return;
  try {
    const v = cur.view === 'speak' ? 'day' : cur.view;
    if (SEC === 'learn' && (v === 'day' || v === 'home' || v === 'topics')) sessionStorage.setItem(UX_POS, JSON.stringify({ v, w: cur.w, d: cur.d, dp: v === 'day' && cur.view !== 'speak' && cur.dp || '', y: Math.round(scrollY), tb: TBACK, vb: VBACK }));
    else sessionStorage.removeItem(UX_POS);
  } catch (e) {}
}
function uxPosLoad() {
  const t = (performance.getEntriesByType('navigation')[0] || {}).type; if (t !== 'reload' && t !== 'back_forward') return null;
  try { const o = JSON.parse(sessionStorage.getItem(UX_POS) || 'null'); return o && ['day', 'home', 'topics'].includes(o.v) ? o : null; } catch (e) { return null; }
}
function uxPosApply(o) { // 第一次 render 之前呼叫；回傳要捲到的位置
  if (o.v === 'day') {
    if (!find(o.w, o.d)) return 0;
    TBACK = o.tb || null; VBACK = o.vb || null;
    cur = Object.assign({ w: o.w, d: o.d, nw: o.w, view: 'day', showTranscript: false }, TXPREF || {}); if (o.dp) cur.dp = o.dp;
  } else cur.view = o.v;
  return o.y || 0;
}
const uxScrollBack = y => { if (y) [0, 200].forEach(t => setTimeout(() => window.scrollTo({ top: y, behavior: 'instant' }), t)); };
window.addEventListener('pagehide', uxPosSave);

/* ===== 6. 電腦：瀏覽器的「上一頁」先關視窗、再回上一層，不會直接離開（手機原本就是這樣） =====
   只在「不是最外層」時放一筆紀錄（history.state.ux）；用網頁上的按鈕回到最外層時，再把那一筆收掉。 */
let uxSilent = false;
const uxPops = () => !!(WC.o || document.getElementById('pr-pop') || BKOPEN || cur.dp && cur.view === 'day');
function uxNeedBack() {
  if (isMobile() || !SEC || !UX.ready) return false;
  if (uxPops()) return true;
  if (vFrom() && VBACK.page !== '#pr' && (cur.stk || []).length <= 1) return false; // 從 TSL 總表、單字練習、首頁搜尋進來：讓瀏覽器自己回去
  return SEC === 'learn' ? !['home', 'launch', 'topics'].includes(cur.view) : cur.view !== 'maint';
}
function uxGuard() {
  if (isMobile() || uxSilent || !UX.ready) return;
  const has = !!(history.state && history.state.ux), need = uxNeedBack();
  if (need && !has) { try { history.pushState({ ux: 1 }, ''); } catch (e) {} } else if (!need && has) { uxSilent = true; history.back(); }
}
function uxPop() { // popstate；回傳 true＝已處理
  if (WC.o && isMobile()) { wcClose(); push(); return true; }
  if (isMobile()) return false;
  if (uxSilent) { uxSilent = false; uxGuard(); return true; }
  if (history.state && history.state.ux) { uxGuard(); return true; } // 按了「下一頁」
  if (!uxNeedBack()) return true;
  if (WC.o) wcClose();
  else if (document.getElementById('pr-pop')) closePractice();
  else if (BKOPEN) closeBook();
  else if (cur.view === 'quiz') dpClose();
  else if (cur.view === 'day' && !cur.dp && !tFrom() && !vFrom()) { cur.view = 'home'; cur.nw = cur.w; render(); window.scrollTo({ top: 0 }); }
  else up();
  uxGuard(); return true;
}
document.addEventListener('click', () => setTimeout(uxGuard, 0));

/* ===== 7. 連續聽：播完接下一篇；鎖定畫面、耳機按鍵可以控制 ===== */
function uxNextArt(x, step) { // 同一本裡，下一篇有 mp3 的文章
  for (let y = neighborOf(x, step); y; y = neighborOf(y, step)) if (dyHas(y)) return y;
  return null;
}
function uxListenTo(y, au) { // 換到另一篇繼續播。沿用同一個播放器：手機鎖定時，新的播放器會被擋
  if (!y || !au) return false;
  uxPlaySave();
  Sp.au = null; Sp.id = null; Sp.st = 'idle'; Sp.mode = ''; Sp.stopAt = null; au.onended = au.onerror = au.ontimeupdate = au.onplaying = au.onpause = null;
  const keep = TBACK; cur = Object.assign({ w: y.week, d: y.day, nw: y.week, view: 'day', showTranscript: false }, TXPREF || {}); SEC = 'learn';
  if (keep) TBACK = Object.assign({}, keep, { w: y.week, d: y.day });
  lastSet(y.week, y.day); save(); uxLastInfo(y); render(); window.scrollTo({ top: 0, behavior: 'instant' });
  spFollowSet(true); Sp.id = idOf(y); Sp.text = y.passage; Sp.cps = 0; Sp.mode = 'audio'; Sp.st = 'loading';
  uxPlayDel(idOf(y)); // 接下一篇（播下一篇、連續聽、鎖定畫面的上／下一首）：一律從第一句開始
  au.src = audioSrc(y); spWire(au, y); au.playbackRate = au.defaultPlaybackRate = Sp.speed; spPlay(au); spUI(); return true;
}
function uxEnded(au) { // 整篇播完；回傳 true＝已接下一篇
  if (!Sp.next || cur.view !== 'day' || cur.dp || WC.o) return false;
  const x = find(cur.w, cur.d), y = x && idOf(x) === Sp.id && uxNextArt(x, 1);
  if (!y) { dnToast('這一本已經聽到最後一篇'); return false; }
  return uxListenTo(y, au);
}
function uxMedia() { // 更新鎖定畫面的標題與狀態
  const ms = navigator.mediaSession; if (!ms) return;
  try {
    if (Sp.mode !== 'audio' || !Sp.id || Sp.st === 'idle') { ms.playbackState = 'none'; return; }
    ms.playbackState = Sp.st === 'paused' ? 'paused' : 'playing'; if (UX.ms === Sp.id) return; UX.ms = Sp.id;
    const x = DATA.find(d => idOf(d) === Sp.id); if (!x) return;
    ms.metadata = new MediaMetadata({ title: x.tag || wdLab(x), artist: wdLab(x), album: 'TOEIC Daily Coach' });
    const tog = want => () => { if (Sp.id && Sp.mode === 'audio' && (Sp.st === 'paused') === want) spToggle(Sp.id); };
    const jump = s => () => { const a = Sp.au, c = find(cur.w, cur.d); if (a && c) uxListenTo(uxNextArt(c, s), a); };
    [['play', tog(true)], ['pause', tog(false)], ['seekbackward', () => spSkip(-4)], ['seekforward', () => spSkip(4)], ['previoustrack', jump(-1)], ['nexttrack', jump(1)]].forEach(([k, f]) => { try { ms.setActionHandler(k, f); } catch (e) {} });
  } catch (e) {}
}

/* ===== 8. 給首頁「今天」卡片用：上次那一篇的標題（只存在這台裝置） ===== */
function uxLastInfo(x) { try { localStorage.setItem('dailyLastInfo', JSON.stringify({ w: x.week, d: x.day, t: wdLab(x), s: x.tag || '' })); } catch (e) {} }

/* ===== 9. 每篇 mp3 記住聽到哪、從頭播、播完出現「播下一篇」 =====
   位置只存在這台裝置（不跨裝置同步）：dailyListen＝{ 文章id: 秒數 }，只記最近在聽的那一篇：
   只是打開別篇不算，別篇開始播（滿 3 秒）才換成那篇，之前那篇就不記了。常用句播放（spQuiet）不算 */
const UX_LS = 'dailyListen'; let uxLsT = 0;
function uxPlayMap() { try { const o = JSON.parse(localStorage.getItem(UX_LS) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
function uxPlayPut(id, t) { let o = uxPlayMap(); if (t) o = { [id]: Math.round(t * 10) / 10 }; else if (id in o) delete o[id]; else return; try { localStorage.setItem(UX_LS, JSON.stringify(o)); } catch (e) {} }
function uxPlayTrim() { // 舊版每篇都記：只留最近打開的那一篇
  const o = uxPlayMap(), ks = Object.keys(o); if (ks.length < 2) return;
  const x = S.last && find(S.last.w, S.last.d), k = x && idOf(x) in o ? idOf(x) : ks[ks.length - 1]; uxPlayPut(k, +o[k] || 0); if (uxPlayAt(k) === 0) try { localStorage.removeItem(UX_LS); } catch (e) {}
}
function uxLastEnd(id) { const x = DATA.find(d => idOf(d) === id), tm = x && x.timing && tmOk(x) ? x.timing : null; return tm && tm.length ? tm[tm.length - 1].end : Infinity; } // 最後一句唸完的秒數
/* 有的 mp3 唸完後還有很長的空白（S1-4 有 5 分多鐘）：最後一句唸完 1.5 秒後，檔案還剩 8 秒以上就當作播完 */
const uxTail = (au, x) => !spQuiet && Sp.st === 'playing' && Sp.stopAt == null && au.currentTime > uxLastEnd(idOf(x)) + 1.5 && au.duration - au.currentTime > 8;
function uxLastSent() { // 單句模式：最後一句播完暫停時，也出現「播下一篇」
  const x = DATA.find(d => idOf(d) === Sp.id); if (!spQuiet && x && x.timing && Sp.endIdx != null && Sp.endIdx === tmOf(x).length - 1) uxFin(Sp.id);
}
const uxPlayAt = id => +uxPlayMap()[id] || 0;
const uxPlayDel = id => uxPlayPut(id, 0);
const uxClock = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
function uxPlaySave(gap) { // gap＝距離上次至少幾毫秒才存（播放中）；沒給＝馬上存（暫停、離開）
  if (!gap) lisSave();
  const a = Sp.au; if (!a || Sp.mode !== 'audio' || !Sp.id || spQuiet || Sp.st === 'loading') return;
  if (gap && Date.now() - uxLsT < gap) return;
  const t = a.currentTime; if (!t) return; // 還沒載入：不要蓋掉原本的紀錄
  uxLsT = Date.now(); uxPlayPut(Sp.id, t < 3 || a.duration && t > a.duration - 1 || t >= uxLastEnd(Sp.id) - 0.1 ? 0 : t); // 剛開頭、已到結尾：下次從頭
}
function uxPlayFrom(au, x) { // 從上次的位置接著播：退到那一句的開頭；停在句尾時從下一句開始
  const id = idOf(x); let t = uxPlayAt(id); if (!t) return;
  if (t >= uxLastEnd(id) - 0.1) { uxPlayDel(id); return; }
  const tm = x.timing && tmOk(x) ? tmOf(x) : null;
  if (tm) {
    let i = -1; tm.forEach((s, k) => { if (s.start <= t + 0.05) i = k; });
    if (i >= 0) { if (t >= tm[i].end - 0.1 && tm[i + 1]) i++; t = Math.max(0, tm[i].start - (tm[i].ld != null ? Math.min(0.1, tm[i].ld) : 0.1)); }
  } else t = Math.max(0, t - 2);
  if (t < 1) return;
  au.addEventListener('loadedmetadata', () => {
    if (Sp.au !== au || Sp.id !== id || au.duration && t > au.duration - 1) return;
    try { au.currentTime = t; } catch (e) { return; }
    dnToast('從上次聽到的 ' + uxClock(t) + ' 接著播');
  }, { once: true });
}
function uxRestart(id) { // 「從頭播」：整篇從頭，單句模式也會一路播到完
  uxPlayDel(id);
  if (Sp.id !== id || Sp.st === 'idle' || Sp.st === 'loading') { if (Sp.id) spStop(); uxPlayDel(id); spToggle(id); return; }
  spQuiet = false; Sp.jumpIdx = -1; Sp.endIdx = null; Sp.stopAt = null; spFollowSet(true);
  if (Sp.mode !== 'audio' || !Sp.au) { spRun(0); return; }
  try { Sp.au.currentTime = 0; } catch (e) {}
  if (Sp.st === 'paused') { Sp.st = 'playing'; spPlay(Sp.au); }
  spUI();
}
function uxFin(id) { // 整篇播完：文章下方出現「播下一篇」，畫面捲到那裡
  const x = find(cur.w, cur.d); if (cur.view !== 'day' || !x || idOf(x) !== id) return;
  UX.fin = id; uxFinDraw();
  const b = document.getElementById('sp-fin'); if (!b || cur.dp || BKOPEN || WC.o) return;
  if (!spFollowOn) { dnToast('這篇播完了，文章最下面可以播下一篇'); return; } // 自己滑到別處看：不拉走畫面
  spScrollTo(scrollY + b.getBoundingClientRect().bottom - innerHeight + 24);
}
function uxFinDraw() {
  const b = document.getElementById('sp-fin'); if (!b) return;
  const x = find(cur.w, cur.d), id = x && idOf(x); if (UX.fin && UX.fin !== id) UX.fin = '';
  const on = !!UX.fin && (Sp.st === 'idle' || Sp.st === 'paused' && Sp.id === id && Sp.endIdx != null && Sp.endIdx === tmOf(x).length - 1), y = on && uxNextArt(x, 1);
  const again = `<button type="button" onclick="uxRestart('${id}')" class="nv nv-2">⏮ 再播一次</button>`;
  const h = !on ? '' : y ? `<p>✓ 這篇播完了</p><div>${again}<button type="button" onclick="uxPlayNext()" class="nv nv-1">▶ 播下一篇</button></div><small>下一篇：${esc(wdLab(y))}　${esc(y.tag || '')}</small>` : `<p>✓ 這篇播完了，這一本已經聽到最後一篇</p><div>${again}</div>`;
  if (b.dataset.h !== h) { b.dataset.h = h; b.innerHTML = h; }
}
function uxPlayNext() {
  const x = find(cur.w, cur.d), y = x && uxNextArt(x, 1); if (!y) return;
  if (Sp.id) spStop();
  const au = new Audio(); try { au.preservesPitch = true; au.webkitPreservesPitch = true; } catch (e) {}
  uxListenTo(y, au);
}

/* ===== 10. 整篇聽過幾次（總表「🎧 文章語音」左半條） =====
   次數存在 S.lis＝{ 文章id: 次數 }，跟著學習紀錄一起同步。
   怎麼算一次：mp3 每一秒都記有沒有真的播過，整篇播過 LIS_PART 以上、而且最後一秒也播過 → 加 1 次，再重新累計。
   可以分幾次聽、可以用單句模式；直接跳到結尾、一直重播同一句都不會加。常用句播放（spQuiet）不算。
   還沒聽完的那一次只存在這台裝置（dailyHeard，不同步），最多留 40 篇 */
const LIS_FULL = 3;    // 整篇聽幾次算滿格
const LIS_PART = 0.9;  // 整篇要播過幾成才算聽過一次
const LIS_LS = 'dailyHeard', LIS = { id: '', b: [], at: null, au: null, hold: false, sv: 0, ch: false };
const lisN = id => +(S.lis || {})[id] || 0;
function lisAdd(id) { if (!id) return; S.lis = S.lis || {}; S.lis[id] = lisN(id) + 1; save(); lisPaint(id); }
/* 文章區最上面的聽力進度條（style.css 的 .day-read::before 讀 --p），和總表 🎧 左半條同一份次數 */
const lisPct = id => Math.min(100, Math.round(lisN(id) / LIS_FULL * 100));
const lisTx = id => lisN(id) > LIS_FULL ? `🎧 整篇聽過 ${lisN(id)} 次（${LIS_FULL} 次滿格）` : `🎧 整篇聽過 ${lisN(id)}/${LIS_FULL} 次`;
function lisPaint(id) { // 聽完一次馬上更新，不重畫文章
  const p = document.getElementById('lis-n'), x = p && find(cur.w, cur.d); if (!x || idOf(x) !== id) return;
  p.textContent = lisTx(id); p.closest('.day-read').style.setProperty('--p', lisPct(id) + '%');
}
function lisMap() { try { const o = JSON.parse(localStorage.getItem(LIS_LS) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
function lisSave() { // 把這一次聽到哪些秒數存起來
  if (!LIS.id || !LIS.ch) return;
  const o = lisMap(); delete o[LIS.id]; if (LIS.b.includes(1)) o[LIS.id] = LIS.b.join('');
  const ks = Object.keys(o); ks.slice(0, Math.max(0, ks.length - 40)).forEach(k => delete o[k]);
  LIS.ch = false; LIS.sv = Date.now(); try { localStorage.setItem(LIS_LS, JSON.stringify(o)); } catch (e) {}
}
function lisClear(id) { // 清除某一篇的聽力紀錄
  if (S.lis) delete S.lis[id]; if (LIS.id === id) { LIS.id = ''; LIS.ch = false; }
  const o = lisMap(); delete o[id]; try { localStorage.setItem(LIS_LS, JSON.stringify(o)); } catch (e) {}
}
function lisTick(au, x) { // 播放中一直呼叫（daily.js 的 spWire）
  if (spQuiet || au.seeking) { LIS.at = null; return; }
  const id = idOf(x), end = Math.min(au.duration || Infinity, uxLastEnd(id)), t = au.currentTime; if (!isFinite(end) || !t) return;
  const n = Math.max(1, Math.floor(end));
  if (LIS.id !== id || LIS.b.length !== n) { lisSave(); const s = String(lisMap()[id] || ''); Object.assign(LIS, { id, at: null, hold: false, b: Array.from({ length: n }, (_, i) => s.length === n && s[i] === '1' ? 1 : 0) }); }
  const from = LIS.au === au && LIS.at != null && t >= LIS.at && t - LIS.at < 5 ? LIS.at : t; LIS.au = au; LIS.at = t;
  if (LIS.hold && t >= n - 1) return; // 剛加完一次、還停在結尾：不要算進下一次
  LIS.hold = false;
  for (let i = Math.floor(from); i <= Math.min(n - 1, Math.floor(t)); i++) if (!LIS.b[i]) { LIS.b[i] = 1; LIS.ch = true; }
  if (LIS.b[n - 1] && LIS.b.reduce((a, v) => a + v, 0) >= n * LIS_PART) { LIS.b.fill(0); LIS.hold = true; LIS.ch = true; lisSave(); lisAdd(id); }
  else if (Date.now() - LIS.sv > 3000) lisSave();
}

/* 每次 render 之後（daily.js 呼叫） */
function uxAfterRender() {
  if (WC.o && (cur.view !== 'day' || cur.w != WC.o.w0 || cur.d != WC.o.d0)) wcClose();
  if (cur.view !== 'day' || scrollY < 60) uxMin(false);
  if (UX.ready && uxNeedQuiz()) qzEnsure();
  uxFinDraw(); uxSnapSave(); uxPosSave(); uxGuard();
}
