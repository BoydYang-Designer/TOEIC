/* cloud-sync.js — Google 登入 + Firestore 雲端同步 localStorage（鍵名以 toeic 開頭者）
   用法：每個要同步的頁面，在「會讀寫 localStorage 的 script」之前加上
         <script src="cloud-sync.js"></script>
   設定：把下面 FIREBASE_CONFIG 換成你的 Firebase 專案設定（見說明）。 */
(function () {
  'use strict';
  const FIREBASE_CONFIG = {
    apiKey: 'AIzaSyCCur8xvDVVk3VucVQOL67BHFE_3oaS3Ms',
    authDomain: 'toeic-web-5d5c1.firebaseapp.com',
    projectId: 'toeic-web-5d5c1',
    appId: '1:174019544058:web:62e9cd6decc7a0fca65a43'
  };

  const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  const META = 'syncMetaV1';                       // 本機同步狀態（不會被同步）
  const isSync = k => typeof k === 'string' && /^toeic/i.test(k);
  const ls = window.localStorage;
  const rawGet = Storage.prototype.getItem, rawSet = Storage.prototype.setItem, rawRemove = Storage.prototype.removeItem;
  const fmtT = t => t ? new Date(t).toLocaleString('zh-TW', { hour12: false }) : '未知';
  const isEmpty = v => v === null || v === '' || v === '{}' || v === '[]';

  /* ---- 防止分頁互相覆蓋 ----
     網頁會把紀錄讀進記憶體，之後整包存回去。mem 記住「這個分頁手上的版本」；存檔時若發現硬碟上的內容已被別的分頁改過，
     就把兩邊的變更合在一起再存（merge3：三方合併），不會把別人剛存的蓋掉。同一個欄位兩邊都改時，以現在存的這邊為準。 */
  const mem = {};
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
  const objList = a => Array.isArray(a) && a.every(isObj);
  function merge3(base, theirs, mine) {
    if (same(mine, base)) return theirs;
    if (same(theirs, base) || same(theirs, mine)) return mine;
    if (isObj(theirs) && isObj(mine)) {
      const b = isObj(base) ? base : {}, out = {};
      new Set([...Object.keys(theirs), ...Object.keys(mine)]).forEach(k => { const v = merge3(b[k], theirs[k], mine[k]); if (v !== undefined) out[k] = v; });
      return out;
    }
    if (objList(theirs) && objList(mine)) {          // 一筆一筆的清單：依 id 合併；沒有 id 的以整筆內容比對
      const b = objList(base) ? base : [], idk = [...b, ...theirs, ...mine].every(x => x.id != null);
      const key = x => idk ? String(x.id) : JSON.stringify(x), map = L => new Map(L.map(x => [key(x), x]));
      const B = map(b), T = map(theirs), M = map(mine), out = [];
      mine.forEach(x => { const k = key(x); if (M.get(k) !== x && idk) return; const v = merge3(B.get(k), T.get(k), x); if (v !== undefined) out.push(v); });
      theirs.forEach(x => { const k = key(x); if (M.has(k) || (idk && T.get(k) !== x)) return; const v = merge3(B.get(k), x, undefined); if (v !== undefined) out.push(v); });
      return out;
    }
    return mine;
  }
  const parse = v => { if (v == null) return undefined; try { return JSON.parse(v); } catch (e) { return undefined; } };
  function guard(k, v) {                           // 回傳真正要寫進去的內容
    const disk = rawGet.call(ls, k); let out = v;
    if (k in mem && disk !== mem[k] && disk !== null) {
      const t = parse(disk), m = parse(v);
      if (t && m && typeof t === 'object' && typeof m === 'object') out = JSON.stringify(merge3(parse(mem[k]), t, m));
    }
    return out;
  }
  Storage.prototype.getItem = function (k) { const v = rawGet.call(this, k); if (this === ls && isSync(k)) mem[k] = v; return v; };

  /* 單字練習開在 daily 的便利貼（iframe，practice.html?pop=1）裡：存檔交給外層頁面寫入，由外層負責同步，這裡不另外登入、不顯示按鈕 */
  if (window.parent !== window && /[?&](?:pop|vp)=1/.test(location.search)) { // vp=1：反過來，單字練習頁裡只拿來開發音練習視窗的 daily（voicepick.js）
    window.csQuiet = fn => { const P = window.parent; return P.csQuiet ? P.csQuiet(fn) : fn(); };
    window.csBase = (k, v) => { const P = window.parent; if (P.csBase) P.csBase(k, v); };
    const put = (k, v) => { const P = window.parent; if (P.csPut) P.csPut(k, v); else if (v === null) P.localStorage.removeItem(k); else P.localStorage.setItem(k, v); };
    Storage.prototype.setItem = function (k, v) {
      if (this !== ls) { rawSet.call(this, k, v); return; }
      v = String(v); put(k, isSync(k) ? guard(k, v) : v); if (isSync(k)) mem[k] = v;
    };
    Storage.prototype.removeItem = function (k) { if (this !== ls) { rawRemove.call(this, k); return; } put(k, null); if (isSync(k)) mem[k] = null; };
    return;
  }

  /* 同步狀態 meta：base＝上次和雲端一致時的雲端時間、dirty＝還沒上傳的鍵。所有分頁共用同一份，所以每次用之前都重讀 */
  let meta;
  function loadMeta() { meta = { base: {}, dirty: {}, mod: {}, last: 0, cloudLast: 0 }; try { Object.assign(meta, JSON.parse(rawGet.call(ls, META) || '{}')); } catch (e) {} return meta; }
  const saveMeta = () => { try { rawSet.call(ls, META, JSON.stringify(meta)); } catch (e) {} };
  loadMeta();

  /* ---- 隨時同步／暫停同步（☁ 選單）：只影響這台電腦的這個瀏覽器，重開網頁也記得。
     暫停時完全不自動同步，修改照常存在本機並標記「待上傳」；按「立即同步與更新」同步一次（上傳＋抓最新），做完仍是暫停；改回隨時同步就一次補傳 ----
     網址加 ?sync=pause／?sync=on 也能切換（maint_單字維護區.py 的按鈕用這個）；其他已開啟的分頁會自動跟著變。 */
  const PAUSE = 'syncPausedV1';                    // 不以 toeic 開頭，不會被同步到別台
  const paused = () => rawGet.call(ls, PAUSE) === '1';
  function setPaused(v) { try { if (v) rawSet.call(ls, PAUSE, '1'); else rawRemove.call(ls, PAUSE); } catch (e) {} onPause(); }
  /* ---- 只接收：maint_單字維護區.py 用 ?sync=hold 開啟的視窗，不自動同步；按「🔄 更新」（或 ?sync=pull）才把雲端最新紀錄抓下來，不上傳 ----
     在這個視窗改到個人紀錄時，才出現「⬆ 回傳」，按了才上傳。
     這台還沒上傳的修改不會被蓋掉：和雲端合併後留著「待上傳」；沒按回傳的話，一般分頁（首頁、Daily）開著時也會照常上傳。
     只影響這個視窗（sessionStorage），重新整理仍有效，關掉就沒了；其他分頁照常同步。 */
  const HOLD = 'syncHoldV1', PULL_AT = 'syncPullAtV1', PULL_ALL = 'syncPullAllV1'; // 這個視窗的狀態、上次更新時間、通知其他只接收的視窗一起更新
  let mode = '', next = '', lastMode = 'pull', wantPull = false; // mode＝這次同步的方式：pull 只接收、push 回傳（雙向）、空白＝一般同步；next＝同步中又按了一次；wantPull＝登入完成後要更新
  let held = false; try { held = !!sessionStorage.getItem(HOLD); } catch (e) {}
  const stopped = () => held || paused(), stopSt = () => held ? 'hold' : 'pause';
  function update() { if (holdBar) { holdBar.remove(); holdBar = null; } if (!user) { wantPull = true; return; } wantPull = false; run('pull'); }
  function run(m) { if (busy) { next = m; return; } mode = lastMode = m; sync(); }

  /* 這個視窗裡「使用者自己改的」個人紀錄 → 記在 syncEditV1 { 鍵: 1 }，上傳後清掉。
     網頁自動寫入的（csQuiet 包起來的）、顯示設定、看到哪裡、複製提示詞的紀錄都不算；那些照樣標記待上傳，只是不出現回傳提示。 */
  const EDIT = 'syncEditV1', seen = {}; let quiet = 0, sendBar = null, sendBtn = null, sendHide = false;
  window.csQuiet = fn => { quiet++; try { return fn(); } finally { quiet--; } };
  window.csBase = (k, v) => { seen[k] = v; };      // 頁面載入時在記憶體裡自動整理過的內容：之後從這裡開始比對
  const edits = () => { try { return JSON.parse(rawGet.call(ls, EDIT) || '{}') || {}; } catch (e) { return {}; } };
  const editSave = o => { try { if (Object.keys(o).length) rawSet.call(ls, EDIT, JSON.stringify(o)); else rawRemove.call(ls, EDIT); } catch (e) {} };
  const SKIP_KEY = /^toeicDaily(Mode|Th)V1$/, SKIP_S = /^(dark|last|lastV|sig|d8mig|dySort|gen|ext(Got|Ask|Max)|reporter|spk[A-Z]\w*|pr[A-Z]\w*)$/;
  function strip(v) { // 去掉空的內容、固定欄位順序，只比對有意義的差別
    if (Array.isArray(v)) { const a = v.map(strip); return a.some(x => x !== undefined) ? a.map(x => x === undefined ? 0 : x) : undefined; }
    if (v && typeof v === 'object') { const o = {}; let n = 0; Object.keys(v).sort().forEach(k => { const x = strip(v[k]); if (x !== undefined) { o[k] = x; n++; } }); return n ? o : undefined; }
    return v || undefined;
  }
  function gist(k, raw) {
    let v = parse(raw); if (v === undefined) return raw || '';
    if (k === 'toeicCoachV2' && isObj(v)) v = Object.fromEntries(Object.entries(v).filter(e => !SKIP_S.test(e[0])));
    if (k === 'toeicDailyPickV1' && isObj(v)) v = v.done;
    return JSON.stringify(strip(v)) || '';
  }
  function noteEdit(k, prev, v) {
    if (!held || quiet || SKIP_KEY.test(k)) return;
    try { if (gist(k, prev) === gist(k, v)) return; } catch (e) {}
    const o = edits(); o[k] = 1; editSave(o);
  }
  const before = k => k in seen ? seen[k] : k in mem ? mem[k] : rawGet.call(ls, k);
  function onPause() { clearTimeout(timer); if (stopped()) { if (user && !busy) setStatus(stopSt()); } else if (user) sync(); }

  /* 還沒同步時改了資料：先記下「修改前、和雲端一致的那一份」，更新時才能把兩邊的修改合在一起（merge3），不用二選一 */
  const HB = 'syncHoldBaseV1';                     // { 鍵: { ts, v } }；不以 toeic 開頭，不會被同步
  const hbLoad = () => { try { return JSON.parse(rawGet.call(ls, HB) || '{}') || {}; } catch (e) { return {}; } };
  const hbSave = o => { try { if (Object.keys(o).length) rawSet.call(ls, HB, JSON.stringify(o)); else rawRemove.call(ls, HB); } catch (e) {} };
  function holdBase(k) {
    if (!stopped()) return; loadMeta(); if (meta.dirty[k] || meta.base[k] === undefined) return;
    const v = rawGet.call(ls, k); if (v === null) return;
    const o = hbLoad(); o[k] = { ts: meta.base[k], v }; hbSave(o);
  }
  function write(k, v) { // 空間不足時，先丟掉上面那份，確保使用者的修改存得進去
    try { rawSet.call(ls, k, v); } catch (e) { if (rawGet.call(ls, HB) === null) throw e; rawRemove.call(ls, HB); rawSet.call(ls, k, v); }
  }

  let holdBar = null, user = null, db = null, timer = null, busy = false, again = false, status = 'out';

  /* ---- 攔截 localStorage 寫入，標記為「待上傳」 ---- */
  function markDirty(k) { loadMeta(); meta.dirty[k] = 1; meta.mod[k] = Date.now(); saveMeta(); schedule(); }
  Storage.prototype.setItem = function (k, v) {
    if (this !== ls || !isSync(k)) { rawSet.call(this, k, v); return; }
    v = String(v); holdBase(k); const old = before(k); write(k, guard(k, v)); noteEdit(k, old, v); mem[k] = v; if (k in seen) seen[k] = v; markDirty(k);
  };
  Storage.prototype.removeItem = function (k) { if (this === ls && isSync(k)) { holdBase(k); noteEdit(k, before(k), null); delete seen[k]; } rawRemove.call(this, k); if (this === ls && isSync(k)) { mem[k] = null; markDirty(k); } };
  /* 給便利貼（iframe）用：直接寫入，不更新這個分頁的 mem（這個分頁記憶體裡還是舊的，下次存檔會自動合併） */
  window.csPut = (k, v) => { if (isSync(k)) { holdBase(k); noteEdit(k, rawGet.call(ls, k), v); } if (v === null) rawRemove.call(ls, k); else write(k, v); if (isSync(k)) markDirty(k); };

  function schedule() { if (!user) return; if (stopped()) { setStatus(stopSt()); return; } clearTimeout(timer); timer = setTimeout(() => sync(), 1500); }
  const pending = () => Object.keys(meta.dirty).length;
  window.addEventListener('pagehide', () => { if (user && pending()) sync(); });
  window.addEventListener('online', () => { if (!db) boot(); else if (user) sync(); });

  /* ---- 紀錄被別的分頁或雲端更新 → 重新載入畫面；正在打字、錄音、作答時改成提示，不打斷 ---- */
  let stale = false, behind = false, bar = null; const mics = new Set();
  try { // 記住使用中的麥克風
    const md = navigator.mediaDevices, gum = md.getUserMedia.bind(md);
    md.getUserMedia = c => gum(c).then(st => { mics.add(st); return st; });
  } catch (e) {}
  function inUse() {
    try { if (typeof window.csBusy === 'function' && window.csBusy()) return true; } catch (e) {}
    if ([...mics].some(st => st.getTracks().some(t => t.readyState === 'live') || (mics.delete(st), false))) return true;
    return [...document.querySelectorAll('textarea,input:not([type]),input[type=text],input[type=url]')].some(e => e.offsetParent !== null && e.value !== e.defaultValue);
  }
  function refreshPage() {
    if (dlg) { stale = true; return; } // 正在選紀錄或還原：不要重新載入
    if (!inUse()) { location.reload(); return; }
    if (bar) return;
    bar = document.createElement('div');
    bar.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:100000;display:flex;align-items:center;gap:8px;max-width:94vw;padding:10px 14px;border-radius:12px;background:#1e293b;color:#fff;font:14px system-ui,sans-serif;box-shadow:0 2px 12px rgba(0,0,0,.4)';
    bar.innerHTML = '<span>有較新的紀錄。做完手上的事再重新載入就好，現在存檔不會互相覆蓋。</span>' +
      '<button type="button" style="flex-shrink:0;padding:6px 10px;border:0;border-radius:8px;background:#4f46e5;color:#fff;cursor:pointer">重新載入</button>' +
      '<button type="button" style="flex-shrink:0;padding:6px 10px;border:1px solid #64748b;border-radius:8px;background:transparent;color:#fff;cursor:pointer">稍後</button>';
    const b = bar.querySelectorAll('button'); b[0].onclick = () => location.reload(); b[1].onclick = () => { bar.remove(); bar = null; };
    document.body.appendChild(bar);
  }
  const checkStale = () => { if (stale && !document.hidden) { stale = false; refreshPage(); } };
  window.addEventListener('storage', e => { if (e.storageArea === ls && isSync(e.key) && e.key in mem && rawGet.call(ls, e.key) !== mem[e.key]) { if (held) behind = true; else stale = true; } }); // 只接收的視窗：別的分頁同步了也不自動換資料，等按「更新」才重新載入
  document.addEventListener('visibilitychange', checkStale);
  window.addEventListener('focus', checkStale);

  /* ---- 合併：兩邊都有變更時 ---- */
  function mergeById(a, b) {
    try {
      const A = JSON.parse(a), B = JSON.parse(b);
      if (!Array.isArray(A) || !Array.isArray(B) || ![...A, ...B].every(x => x && x.id)) return null;
      const m = new Map(); [...B, ...A].forEach(x => { const o = m.get(x.id); if (!(o && x.au && (o.t || 0) > (x.t || 0))) m.set(x.id, x); }); // au＝音檔重錄標記：同一筆取時間較新的
      return JSON.stringify([...m.values()].sort((x, y) => (y.t || 0) - (x.t || 0)));
    } catch (e) { return null; }
  }

  /* ---- 同步主流程 ----
     · 一定向雲端伺服器讀取（source:'server'）：離線時會失敗，不會把「連不上」當成「雲端沒資料」。
     · 上傳用 transaction：離線時會失敗，不會排隊等連線後才蓋過去；上傳前再確認雲端沒被別台改過。
     · 雲端確定收到後，才把該筆標記為「已上傳」。失敗就保留「待上傳」，之後再傳。
     · 多個分頁同時開著時，用 navigator.locks 輪流同步。 */
  async function sync() {
    if (!user || !db) return;
    if (busy) { again = true; return; }
    if (stopped() && !mode) { setStatus(stopSt()); return; }
    clearTimeout(timer); busy = true; again = false; setStatus('sync');
    try {
      if (navigator.locks) await navigator.locks.request('toeicCloudSync', syncOnce); else await syncOnce();
    } catch (e) {
      console.error('[sync]', e); loadMeta();
      if (!navigator.onLine || (e && e.code === 'unavailable')) { setStatus('off'); timer = setTimeout(() => sync(), 30000); }
      else setStatus(e && e.big ? 'big' : 'err', e && e.message);
    } finally { busy = false; if (OK1) { OK1 = false; setTimeout(() => { if (window.csOk) window.csOk(); }, 0); } if (again && mode === 'push' && status === 'ok') next = next || 'push'; const was = mode; mode = ''; if (stopped()) { if (status === 'ok' && !held && was) { setStatus('done'); setTimeout(() => { if (status === 'done') setStatus(stopSt()); }, 3000); } else if (status === 'sync' || status === 'ok') setStatus(stopSt()); } else if (again) schedule(); if (next) { const m = next; next = ''; setTimeout(() => run(m), 1000); } }
  }
  /* 雲端一份文件上限約 1 MiB：上傳前先量，超過就說是哪一類；到 85% 先提醒（中文一個字佔 3 個位元組） */
  const LIMIT = 1047000, WARN = 890000, bytes = s => s == null ? 0 : new Blob([s]).size, kb = n => Math.round(n / 1024).toLocaleString() + ' KB';
  let OK1 = false, near = '';
  function nearly() { const L = []; for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (!isSync(k)) continue; const v = rawGet.call(ls, k); if (v.length * 3 > WARN && bytes(v) > WARN) L.push(nameOf(k) + ' ' + kb(bytes(v))); } near = L.length ? '⚠ 快滿了：' + L.join('、') + '（上限約 1,024 KB）。滿了就傳不上去，請告訴 Claude。' : ''; }
  /* 給 bankmarks.js：目前的同步狀態、清理前先備份 */
  window.csInfo = () => ({ ok: status === 'ok', held, paused: paused(), pulled: !!pullAt(), fresh: !stale && !behind && !bar && !Object.keys(loadMeta().dirty).length && Object.keys(mem).every(k => rawGet.call(ls, k) === mem[k]) });
  window.csBackup = why => autoSave([{ why, data: snapshot() }]);
  async function syncOnce() {
    const t0 = performance.now();
    const col = db.collection('users').doc(user.uid).collection('data');
    const snap = await col.get({ source: 'server' });
    const cloud = {}; snap.forEach(d => { cloud[d.id] = d.data(); });
    if (held) { try { sessionStorage.setItem('syncPullMs', Math.round(performance.now() - t0)); } catch (e) {} } // 抓雲端花多久：滑鼠移到「更新」上看得到
    loadMeta();
    const keys = new Set(Object.keys(cloud));
    for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (isSync(k)) keys.add(k); }
    Object.keys(meta.dirty).forEach(k => keys.add(k));

    const push = [], asks = [], hb = hbLoad(); let pulled = false;
    const pull = (k, v, ts) => { rawSet.call(ls, k, v); meta.base[k] = ts; delete meta.dirty[k]; pulled = true; };
    const keep = (k, ts) => { meta.base[k] = ts; meta.dirty[k] = 1; if (stopped()) hb[k] = { ts, v: cloud[k].value }; push.push(k); };   // 用本機版本：先記成待上傳
    keys.forEach(key => {
      const c = cloud[key], cv = c && c.value != null ? c.value : null, base = meta.base[key];
      const local = rawGet.call(ls, key), dirty = !!meta.dirty[key];
      if (cv === null) { if (local === null) delete meta.dirty[key]; else if (dirty || !isEmpty(local)) push.push(key); return; }
      if (local === cv) { meta.base[key] = c.ts; delete meta.dirty[key]; return; }
      if (isEmpty(local) && !dirty) { pull(key, cv, c.ts); return; }
      if (c.ts === base) { push.push(key); return; }                    // 雲端沒變，本機有改
      if (!dirty && base !== undefined && c.ts > base) { pull(key, cv, c.ts); return; } // 雲端有改，本機沒改（雲端比 base 舊＝舊版程式上傳失敗留下的，往下當衝突處理）
      // 兩邊都有不同內容 → 衝突
      const h = hb[key], hv = h && h.ts === base && c.ts > base ? [h.v, cv, local].map(parse) : null; // 修改前的那一份還在 → 三方合併；合併前兩邊都先存進自動備份
      const m3 = hv && (hv.every(isObj) || hv.every(objList)) ? JSON.stringify(merge3(hv[0], hv[1], hv[2])) : null;
      if (m3) autoSave([{ why: '更新合併前：雲端那一份', data: { [key]: cv } }, { why: '更新合併前：這台裝置', data: { [key]: local } }]).catch(() => {});
      const merged = m3 || mergeById(local, cv);
      if (merged) { write(key, merged); pulled = true; keep(key, c.ts); }
      else if (picks[key] && picks[key].ts === c.ts) { const p = picks[key].pick; delete picks[key]; if (p === 'cloud') pull(key, cv, c.ts); else keep(key, c.ts); } // 使用者已選好（選之前兩邊都先備份過）
      else asks.push({ key, ts: c.ts, cloud: cv, local, mod: meta.mod[key], first: base === undefined }); // 還沒選：兩邊都先不動
    });
    saveMeta(); if (stopped()) hbSave(hb); if (mode === 'pull') push.length = 0; // 只接收：合併結果留在這台，不上傳
    let latest = 0; keys.forEach(k => { const c = cloud[k]; if (c && c.ts > latest) latest = c.ts; });

    const errs = [];
    await Promise.all(push.map(async key => {
      const v = rawGet.call(ls, key), seen = cloud[key] ? cloud[key].ts : 0, ts = Math.max(Date.now(), seen + 1), ref = col.doc(key);
      try {
        const n = bytes(v); if (n > LIMIT) { const e = new Error(nameOf(key) + '有 ' + kb(n) + '，超過雲端一類最多約 1,024 KB 的上限，所以傳不上去。這台的紀錄都還在，請不要清除瀏覽器資料。'); e.big = 1; throw e; }
        const ok = await db.runTransaction(async tx => {
          const d = await tx.get(ref);
          if ((d.exists ? d.data().ts : 0) !== seen) return false;      // 剛剛被別台改過 → 重新比對
          tx.set(ref, { value: v, ts }); return true;
        });
        if (!ok) { again = true; return; }
        loadMeta(); meta.base[key] = ts;
        if (rawGet.call(ls, key) === v) delete meta.dirty[key]; else { meta.dirty[key] = 1; again = true; } // 上傳途中又改了 → 再傳一次
        saveMeta(); latest = Math.max(latest, ts);
      } catch (e) { errs.push(e); }
    }));
    if (pulled || (mode && behind)) setTimeout(() => {                                      // 讓頁面用新資料重新載入（8 秒內最多一次；自己按更新／回傳的不用等）
      try { sessionStorage.setItem('syncReload', Date.now()); } catch (e) {}
      if (document.hidden) stale = true; else refreshPage();
    }, mode ? 0 : Math.max(0, 8000 - (Date.now() - Number(sessionStorage.getItem('syncReload') || 0))));
    if (errs.length) throw errs.find(e => e && e.big) || errs[0];
    loadMeta(); { const o = hbLoad(); Object.keys(o).forEach(k => { if (!meta.dirty[k]) delete o[k]; }); hbSave(o); const E = edits(), n = Object.keys(E).length; Object.keys(E).forEach(k => { if (!meta.dirty[k]) delete E[k]; }); if (Object.keys(E).length !== n) editSave(E); } // 已上傳的就不用再留
    if (held) { try { sessionStorage.setItem(PULL_AT, Date.now() + (mode === 'push' ? '|1' : '')); } catch (e) {} } if (mode !== 'pull') meta.last = Date.now();
    meta.cloudLast = latest || meta.cloudLast;
    saveMeta();
    ASK = asks; if (asks.length) { setStatus('ask'); if (asks.some(a => later[a.key] !== a.ts)) askOpen(); } else { setStatus('ok'); OK1 = true; }
  }

  /* ---- 兩邊紀錄不同 → 讓使用者選「用雲端的」或「用這台的」 ----
     選之前先把兩邊都存進「自動備份」（IndexedDB，只在這台裝置，不佔 localStorage），選錯可以從「還原備份」救回來。
     按「稍後再選」就兩邊都不動，雲端按鈕會顯示「要選紀錄」，點一下再打開。 */
  const picks = {}, later = {}; let ASK = [], dlg = null;
  const NAMES = { toeicNewWordsV1: '新單字清單', toeicExAddV1: '例句追加待辦', toeicPronWeakV1: '弱點發音', toeicCoachV2: '學習紀錄（文章、入庫單字、收藏、錄音成績）', toeicQuizV1: '綜合測驗紀錄', toeicPracticeV1: '單字練習紀錄', toeicDailyPickV1: '今日推薦單字', toeicSayV1: '自訂唸法', toeicDeepV1: '深入詳解待辦', toeicGroupTodoV1: '深入詳解（整組）待辦', toeicDailyThV1: '單字達標門檻', toeicDailyModeV1: '測驗題型設定' };
  const nameOf = k => NAMES[k] || '其他設定（' + k.replace(/[^\w-]/g, '') + '）';
  function sumOf(key, v) { // 這一份裡有多少紀錄，幫助判斷
    const o = parse(v), n = x => x && typeof x === 'object' ? Object.keys(x).length : 0; if (!o || typeof o !== 'object') return '';
    if (key === 'toeicCoachV2') return '做完隨堂測驗 ' + Object.values(o.ans || {}).filter(a => a && a.done).length + ' 篇・入庫 ' + n(o.marks) + '・收藏 ' + n(o.saved) + '・發音紀錄 ' + n(o.pron);
    return n(o) + ' 筆';
  }
  const snapshot = () => { const d = {}; for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (isSync(k)) d[k] = rawGet.call(ls, k); } return d; };
  const idb = (mode, fn) => new Promise((res, rej) => { // 自動備份：最多留 10 份
    const q = indexedDB.open('toeicBackup', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('b', { keyPath: 'id', autoIncrement: true });
    q.onerror = () => rej(q.error);
    q.onsuccess = () => { const D = q.result, t = D.transaction('b', mode), r = fn(t.objectStore('b')); t.oncomplete = () => { D.close(); res(r && r.result); }; t.onerror = t.onabort = () => { D.close(); rej(t.error); }; };
  });
  const autoList = () => idb('readonly', s => s.getAll()).then(L => (L || []).reverse());
  async function autoSave(items) { // items：[{ why, data }]；沒存成功會丟出錯誤，呼叫端就不繼續覆蓋
    await idb('readwrite', s => { items.forEach(it => s.add({ at: Date.now(), why: it.why, data: it.data })); });
    try { const L = await autoList(); await idb('readwrite', s => { L.slice(10).forEach(o => s.delete(o.id)); }); } catch (e) {}
  }
  function modal(title, body) { // 共用的對話框；body 是 DOM 節點
    if (dlg) dlg.remove();
    dlg = document.createElement('div');
    dlg.style.cssText = 'position:fixed;inset:0;z-index:100001;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(15,23,42,.55);font:15px/1.6 system-ui,sans-serif';
    const box = document.createElement('div'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', title);
    box.style.cssText = 'width:100%;max-width:520px;max-height:90vh;overflow-y:auto;padding:20px;border-radius:14px;background:#fff;color:#1e293b';
    const h = el('h2', title, 'margin:0 0 8px;font-size:19px;font-weight:700'); box.append(h, body); dlg.append(box); document.body.append(dlg);
    ['keydown', 'pointerdown', 'click'].forEach(t => dlg.addEventListener(t, e => e.stopPropagation()));
    return dlg;
  }
  const closeDlg = () => { if (dlg) dlg.remove(); dlg = null; };
  function el(tag, text, css) { const e = document.createElement(tag); if (text != null) e.textContent = text; if (css) e.style.cssText = css; return e; }
  const bigBtn = (t, sub, main) => { const b = el('button', null, 'display:block;width:100%;margin-top:10px;padding:12px 14px;border-radius:10px;text-align:left;cursor:pointer;font:inherit;' + (main ? 'border:1px solid #4f46e5;background:#4f46e5;color:#fff' : 'border:1px solid #94a3b8;background:#fff;color:#1e293b')); b.type = 'button'; b.append(el('b', t, 'display:block'), el('span', sub, 'display:block;font-size:13px;opacity:.9')); return b; };
  const DIM = 'margin:0;font-size:13px;color:#475569';
  function askOpen() {
    if (!ASK.length || dlg) return;
    const list = ASK.slice(), box = el('div'), first = list.some(a => a.first);
    box.append(el('p', '雲端和這台裝置都有各自的新內容，請選要留哪一份。選之前，兩份都會先自動備份在這台裝置。', 'margin:0 0 10px'));
    if (first) box.append(el('p', '這台裝置是第一次同步，通常選「用雲端的」。', 'margin:0 0 10px;padding:8px 10px;border-radius:8px;background:#fef3c7;color:#78350f'));
    list.forEach(a => { const d = el('div', null, 'margin-bottom:8px;padding:10px;border-radius:8px;background:#f1f5f9'); d.append(el('b', nameOf(a.key)), el('p', '雲端：' + fmtT(a.ts) + '　' + sumOf(a.key, a.cloud), DIM), el('p', '這台：' + fmtT(a.mod) + '　' + sumOf(a.key, a.local), DIM)); box.append(d); });
    const C = bigBtn('☁ 用雲端的', '這台裝置改成雲端那一份', first), M = bigBtn('💻 用這台的', '雲端改成這台裝置這一份', false), L = el('button', '稍後再選（兩邊都先不動）', 'display:block;margin:12px auto 0;padding:8px;border:0;background:none;color:#475569;text-decoration:underline;cursor:pointer;font:inherit'), msg = el('p', '', 'margin:10px 0 0;color:#be123c;font-size:13px');
    L.type = 'button'; box.append(C, M, L, msg);
    const go = async pick => {
      C.disabled = M.disabled = L.disabled = true; msg.textContent = '備份中…';
      try { const cd = {}; list.forEach(a => { cd[a.key] = a.cloud; }); await autoSave([{ why: '選擇前：雲端那一份', data: cd }, { why: '選擇前：這台裝置', data: snapshot() }]); }
      catch (e) { C.disabled = M.disabled = L.disabled = false; msg.textContent = '自動備份失敗，所以還沒有更動任何紀錄。可以先按「稍後再選」，再用「下載備份」存一份。'; return; }
      list.forEach(a => { picks[a.key] = { ts: a.ts, pick }; }); closeDlg(); if (stopped()) run(held ? lastMode : 'push'); else sync();
    };
    C.onclick = () => go('cloud'); M.onclick = () => go('local'); L.onclick = () => { list.forEach(a => { later[a.key] = a.ts; }); closeDlg(); };
    modal('兩邊的學習紀錄不一樣', box);
  }

  /* ---- 還原備份：從下載的備份檔，或從自動備份 ---- */
  function readBackup(o) { // 檢查內容，只留下會同步的紀錄；不對就丟出說明
    if (!o || o.app !== 'toeic-daily-coach' || !isObj(o.data)) throw new Error('這不是 TOEIC Daily Coach 的備份檔。');
    const d = {}; Object.keys(o.data).forEach(k => { const v = o.data[k]; if (/^toeic\w+$/i.test(k) && typeof v === 'string') d[k] = v; });
    if (!Object.keys(d).length) throw new Error('備份檔裡沒有學習紀錄。');
    if ('toeicCoachV2' in d && !isObj(parse(d.toeicCoachV2))) throw new Error('備份檔內容不完整，沒有還原。');
    return d;
  }
  function applyBackup(d) { // 全部寫成功才算；中途失敗就還原成原本的樣子
    const old = {}, ks = Object.keys(d).filter(k => rawGet.call(ls, k) !== d[k]);
    try { ks.forEach(k => { old[k] = rawGet.call(ls, k); rawSet.call(ls, k, d[k]); }); }
    catch (e) { Object.keys(old).forEach(k => { try { if (old[k] === null) rawRemove.call(ls, k); else rawSet.call(ls, k, old[k]); } catch (e2) {} }); throw new Error('瀏覽器空間不足，沒有還原，原本的紀錄沒有變。'); }
    const hb = hbLoad(); loadMeta(); ks.forEach(k => { meta.dirty[k] = 1; meta.mod[k] = Date.now(); delete hb[k]; }); saveMeta(); hbSave(hb); return ks.length;
  }
  async function restoreOpen() {
    const box = el('div'), msg = el('p', '', 'margin:10px 0 0;color:#be123c;font-size:13px');
    const confirmRestore = (d, label) => {
      const b = el('div'), now = snapshot(), err = el('p', '', 'margin:10px 0 0;color:#be123c;font-size:13px');
      b.append(el('p', '要還原的備份：' + label, 'margin:0 0 10px'));
      ['toeicCoachV2', 'toeicQuizV1'].filter(k => k in d).forEach(k => { const c = el('div', null, 'margin-bottom:8px;padding:10px;border-radius:8px;background:#f1f5f9'); c.append(el('b', nameOf(k)), el('p', '備份：' + sumOf(k, d[k]), DIM), el('p', '現在：' + (now[k] == null ? '沒有紀錄' : sumOf(k, now[k])), DIM)); b.append(c); });
      b.append(el('p', '還原後，這台裝置的紀錄會換成備份的內容' + (user && !stopped() ? '，並上傳到雲端' : '') + '。現在的紀錄會先自動備份。', 'margin:0'));
      const Y = bigBtn('還原這份備份', '完成後會重新載入網頁', true), N = bigBtn('取消', '不更動任何紀錄', false); b.append(Y, N, err);
      N.onclick = closeDlg;
      Y.onclick = async () => {
        Y.disabled = N.disabled = true;
        try { await autoSave([{ why: '還原前：這台裝置', data: snapshot() }]); } catch (e) { err.textContent = '現在的紀錄備份失敗，所以沒有還原。'; Y.disabled = N.disabled = false; return; }
        try { applyBackup(d); } catch (e) { err.textContent = e.message; Y.disabled = N.disabled = false; return; }
        location.reload();
      };
      modal('確認還原', b);
    };
    const f = el('input'); f.type = 'file'; f.accept = '.json,application/json'; f.style.display = 'none';
    f.onchange = async () => { const F = f.files[0]; f.value = ''; if (!F) return; try { let o; try { o = JSON.parse(await F.text()); } catch (e) { throw new Error('這個檔案讀不出來，請選「下載備份」存下來的 .json 檔。'); } confirmRestore(readBackup(o), fmtT(Date.parse(o.at)) + '（備份檔）'); } catch (e) { msg.textContent = e.message; } };
    box.append(el('p', '把紀錄換回以前存的那一份，之後新增的紀錄會被換掉。換之前會先把現在的自動備份起來，換錯可以再換回來。', DIM));
    const P = bigBtn('選擇備份檔', '你按「下載備份」存在電腦或手機裡的檔案（toeic-backup-….json）', true); P.onclick = () => f.click(); box.append(P, f, msg);
    let L = []; try { L = await autoList(); } catch (e) {}
    box.append(el('h3', '自動備份（只在這台裝置，最多 10 份）', 'margin:16px 0 0;font-size:15px;font-weight:700'));
    if (!L.length) box.append(el('p', '目前沒有。選「用雲端的／用這台的」、還原備份或自動清理之前，會自動存一份。', DIM));
    L.forEach(o => { const b = bigBtn(fmtT(o.at), o.why, false); b.onclick = () => { try { confirmRestore(readBackup({ app: 'toeic-daily-coach', data: o.data }), fmtT(o.at) + '（' + o.why + '）'); } catch (e) { msg.textContent = e.message; } }; box.append(b); });
    const X = el('button', '關閉', 'display:block;margin:12px auto 0;padding:8px 16px;border:0;background:none;color:#475569;text-decoration:underline;cursor:pointer;font:inherit'); X.type = 'button'; X.onclick = closeDlg; box.append(X);
    modal('還原備份', box);
  }

  /* ---- 📊 雲端容量：雲端有哪些資料、各占多少（只讀；畫面在 cloudsize.js，按下才載入） ---- */
  async function sizeOpen() {
    try { if (!window.csSizeOpen) await load('cloudsize.js?v=20261231a'); } catch (e) { alert('讀不到「雲端容量」畫面，請確認網路後再試。'); return; }
    window.csSizeOpen({ el, modal, close: closeDlg, fmtT, local: snapshot, pending, last: () => loadMeta().last,
      cloud: async () => { if (!db || !user) return null; const c = {}; (await db.collection('users').doc(user.uid).collection('data').get({ source: 'server' })).forEach(d => { if (isSync(d.id)) c[d.id] = d.data(); }); return c; } });
  }

  /* ---- 下載備份：把這台裝置上所有會同步的紀錄存成一個 JSON 檔 ---- */
  function backup() {
    const data = snapshot(), d = new Date(), p = n => String(n).padStart(2, '0'), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'toeic-daily-coach', v: 1, at: d.toISOString(), data }, null, 1)], { type: 'application/json' }));
    a.download = 'toeic-backup-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + '.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  /* ---- UI ---- */
  let btn, panel, lastMsg = '';
  const FLOAT_CSS = 'position:fixed;right:12px;bottom:12px;z-index:99999;padding:8px 14px;border-radius:999px;border:0;background:#4f46e5;color:#fff;font:600 13px system-ui,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.3);cursor:pointer';
  const SLOT_CSS = 'position:static;padding:5px 12px;border-radius:999px;border:0;background:#4f46e5;color:#fff;font:600 12px system-ui,sans-serif;white-space:nowrap;cursor:pointer';
  /* 位置：頁面有 .cs-slot（daily.html 的側欄／標題列，字級「Aa」按鈕正下方、靠右）就放進去；沒有（其他頁面）維持右下角浮動。
     側欄每次重畫都會清掉按鈕，所以 daily.js 的 renderSide 結尾會呼叫 csPlace() 把按鈕放回來。
     data-bp：md＝桌機側欄（≥768px），sm＝手機標題列；兩個只會有一個用得到。 */
  function place() {
    if (!btn) return;
    const bp = window.matchMedia && matchMedia('(min-width:768px)').matches ? 'md' : 'sm';
    const slot = [...document.querySelectorAll('.cs-slot')].find(s => s.dataset.bp === bp);
    if (slot) { if (btn.parentNode !== slot) slot.appendChild(btn); btn.style.cssText = SLOT_CSS; }
    else { if (btn.parentNode !== document.body) document.body.appendChild(btn); btn.style.cssText = FLOAT_CSS; }
    paint(); if (sendBtn) { btn.after(sendBtn); sendBtn.style.cssText = slot ? SLOT_CSS + ';background:#b45309;margin-left:6px' : FLOAT_CSS + ';background:#b45309;bottom:56px'; }
  }
  window.csPlace = place;
  function placePanel() { // 面板跟著按鈕：按鈕在側欄時，面板開在按鈕下方；浮動時維持在按鈕上方
    if (btn.parentNode === document.body) { panel.style.top = 'auto'; panel.style.bottom = '56px'; panel.style.right = '12px'; return; }
    const r = btn.getBoundingClientRect();
    panel.style.bottom = 'auto'; panel.style.top = (r.bottom + 6) + 'px'; const W = document.documentElement.clientWidth; panel.style.right = Math.max(8, Math.min(W - r.right, W - 8 - Math.min(300, W - 16))) + 'px'; // 靠左的側欄：往右移，不超出畫面
  }
  function setStatus(s, msg) {
    status = s; lastMsg = s === 'err' || s === 'big' ? msg || lastMsg : ''; msg = msg || lastMsg; if (s === 'ok') nearly(); if (held && window.uxBar) uxBar[s === 'sync' ? 'on' : 'off']('sync'); if (!btn) return;
    btn.textContent = { out: '☁ 登入同步', sync: '☁ 同步中…', ok: near ? '☁ ⚠ 快滿了' : '☁ ✔ 隨時同步', done: '☁ ✔ 同步完成', err: '☁ ⚠ 同步失敗', big: '☁ ⚠ 容量滿了，沒上傳', ask: '☁ ⚠ 要選紀錄', off: '☁ 離線' + (pending() ? '，待上傳' : ''), hold: '🔄 更新' + pullAt(), pause: '☁ ⏸ 暫停同步' + (pending() ? '（' + pending() + ' 類未上傳）' : ''), nocfg: '☁ 尚未設定' }[s];
    paint(); if (s === 'hold') holdOpen();
    sendUI();
    btn.title = msg || (near ? near + '\n' : '') + (s === 'hold' ? '按一下抓雲端最新紀錄。這個視窗只接收、不上傳。\n' + costTxt() + (pending() ? '這台有 ' + pending() + ' 類資料還沒上傳，' + (paused() ? '網頁目前是暫停同步，要按「立即同步與更新」或改回隨時同步才會上傳。\n' : '打開首頁或 Daily 時會自動上傳。\n') : '') : '') + (user ? user.email + '\n上次同步：' + fmtT(meta.last) : '');
    if (panel) {
      const P = paused(), n = pending();
      [['#cs-auto', !P, '隨時同步'], ['#cs-pause', P, '暫停同步']].forEach(([q, on, t]) => { const b = panel.querySelector(q); b.textContent = (on ? '✔ ' : '') + t; b.setAttribute('aria-pressed', on); b.style.background = on ? '#4f46e5' : '#fff'; b.style.color = on ? '#fff' : '#1e293b'; });
      panel.querySelector('#cs-mode').textContent = (P ? '不會自動同步，重開網頁也一樣。修改先存在這台，要同步時按「立即同步與更新」。只影響這台裝置的這個瀏覽器。' : '改了就自動上傳，打開網頁時自動抓最新。') + (n ? '\n還有 ' + n + ' 類紀錄沒上傳。' : '\n這台的修改都上傳了。');
      const M = panel.querySelector('#cs-msg'); M.textContent = lastMsg || near; M.style.display = M.textContent ? 'block' : 'none';
      panel.querySelector('#cs-who').textContent = user ? user.email : '';
      panel.querySelector('#cs-time').innerHTML = user ? '上次同步：' + fmtT(meta.last) + '<br>雲端最後存檔：' + fmtT(meta.cloudLast) : '';
    }
  }
  const paint = () => { const p = !held && !!user && paused() && status !== 'sync' && status !== 'done'; btn.style.setProperty('background', p ? '#b45309' : '#4f46e5', p ? 'important' : ''); btn.style.setProperty('color', '#fff', p ? 'important' : ''); }; // 暫停中＝橘色，一眼看得出來
  function costTxt() { let c = 0; try { c = +sessionStorage.getItem('syncPullMs'); } catch (e) {} const s = n => (n / 1000).toFixed(1) + ' 秒', p = window.csLoadMs; return (c ? '上次抓雲端：' + s(c) + '\n' : '') + (p ? '這次打開網頁：' + s(p) + '\n' : ''); }
  function pullAt() { let t = 0, p = ''; try { [t, p] = (sessionStorage.getItem(PULL_AT) || '').split('|'); t = +t; } catch (e) {} return t ? '（' + new Date(t).toLocaleTimeString('zh-TW', { hour12: false, hour: '2-digit', minute: '2-digit' }) + (p ? ' 已回傳）' : ' 已更新）') : ''; }
  function holdOpen() { // 提示：目前看到的是這台電腦上次的資料
    let v = ''; try { v = sessionStorage.getItem(HOLD); } catch (e) {}
    if (holdBar || sendBar || v === '2' || pullAt()) return;
    holdBar = el('div', null, 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:99998;display:flex;align-items:center;gap:8px;width:max-content;max-width:94vw;padding:10px 14px;border-radius:12px;background:#1e293b;color:#fff;font:14px system-ui,sans-serif;box-shadow:0 2px 12px rgba(0,0,0,.4)');
    const U = el('button', '🔄 更新', 'flex-shrink:0;padding:6px 10px;border:0;border-radius:8px;background:#4f46e5;color:#fff;cursor:pointer'), X = el('button', '先不要', 'flex-shrink:0;padding:6px 10px;border:1px solid #64748b;border-radius:8px;background:transparent;color:#fff;cursor:pointer');
    U.type = X.type = 'button'; U.onclick = update;
    X.onclick = () => { try { sessionStorage.setItem(HOLD, '2'); } catch (e) {} holdBar.remove(); holdBar = null; };
    holdBar.append(el('span', '還沒更新，目前是這台電腦上次的資料。'), U, X); document.body.append(holdBar);
  }
  function sendUI() { // 改到個人紀錄才出現的「⬆ 回傳」：按鈕跟在「更新」旁邊，第一次另外跳出提示
    const on = held && !!user && status !== 'sync' && Object.keys(edits()).length > 0;
    if (!on) { if (sendBtn) sendBtn.remove(); if (sendBar) sendBar.remove(); sendBtn = sendBar = null; return; }
    if (!sendBtn) { sendBtn = el('button', '⬆ 回傳'); sendBtn.type = 'button'; sendBtn.title = '把你在這個視窗改的個人紀錄傳到雲端（也會一起抓最新的）'; sendBtn.onclick = send; place(); }
    if (sendBar || sendHide) return;
    if (holdBar) { holdBar.remove(); holdBar = null; }
    sendBar = el('div', null, 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:99998;display:flex;align-items:center;gap:8px;width:max-content;max-width:94vw;padding:10px 14px;border-radius:12px;background:#1e293b;color:#fff;font:14px system-ui,sans-serif;box-shadow:0 2px 12px rgba(0,0,0,.4)');
    const Y = el('button', '⬆ 回傳', 'flex-shrink:0;padding:6px 10px;border:0;border-radius:8px;background:#b45309;color:#fff;cursor:pointer'), X = el('button', '稍後', 'flex-shrink:0;padding:6px 10px;border:1px solid #64748b;border-radius:8px;background:transparent;color:#fff;cursor:pointer');
    Y.type = X.type = 'button'; Y.onclick = send; X.onclick = () => { sendHide = true; sendBar.remove(); sendBar = null; };
    sendBar.append(el('span', '你改了個人紀錄，還沒回傳。'), Y, X); document.body.append(sendBar);
  }
  function send() { sendHide = false; run('push'); }
  function buildUI() {
    btn = document.createElement('button'); btn.type = 'button';
    btn.style.cssText = FLOAT_CSS;
    panel = document.createElement('div');
    panel.style.cssText = 'position:fixed;right:12px;bottom:56px;z-index:99999;display:none;box-sizing:border-box;width:min(300px,calc(100vw - 16px));line-height:2.6;padding:12px;border-radius:12px;background:#fff;color:#1e293b;font:13px system-ui,sans-serif;box-shadow:0 2px 12px rgba(0,0,0,.35)';
    panel.innerHTML = '<div id="cs-who" style="margin-bottom:4px;word-break:break-all"></div>' +
      '<div id="cs-msg" style="display:none;margin-bottom:8px;padding:8px;border-radius:8px;background:#fef3c7;color:#78350f;font-size:12px;line-height:1.5;word-break:break-word"></div>' +
      '<div id="cs-time" style="margin-bottom:8px;font-size:12px;color:#64748b;line-height:1.5"></div>' +
      '<div style="display:flex;gap:6px"><button type="button" id="cs-auto" style="flex:1;padding:6px 10px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#1e293b"></button><button type="button" id="cs-pause" style="flex:1;padding:6px 10px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#1e293b"></button></div>' +
      '<div id="cs-mode" style="margin:8px 0;font-size:12px;color:#64748b;line-height:1.5;white-space:pre-line"></div>' +
      '<button type="button" id="cs-now" style="display:block;width:100%;margin-bottom:6px;padding:6px 10px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#1e293b">🔄 立即同步與更新</button>' +
      '<button type="button" id="cs-size" style="display:block;width:100%;margin-bottom:6px;padding:6px 10px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#1e293b">📊 雲端容量</button>' +
      '<button type="button" id="cs-bak" style="margin-right:6px;padding:6px 10px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#1e293b">下載備份</button>' +
      '<button type="button" id="cs-res" style="margin-right:6px;padding:6px 10px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#1e293b">還原備份</button>' +
      '<button type="button" id="cs-out" style="padding:6px 10px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#be123c">登出</button>';
    document.body.append(panel, btn);
    place();
    if (window.matchMedia) { const mq = matchMedia('(min-width:768px)'); (mq.addEventListener ? mq.addEventListener('change', place) : mq.addListener(place)); }
    btn.onmouseenter = () => { if (status === 'hold') setStatus('hold'); }; // 更新說明文字裡的時間
    btn.onclick = () => {
      if (status === 'nocfg') { alert('請先在 cloud-sync.js 填入 Firebase 設定。'); return; }
      if (!db) { boot(); return; }
      if (!user) { signIn(); return; }
      if (status === 'ask' && ASK.length) { askOpen(); return; }
      if (held) { update(); return; }
      if (panel.style.display === 'none') { loadMeta(); setStatus(status); }
      placePanel(); panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
    };
    panel.querySelector('#cs-now').onclick = () => { panel.style.display = 'none'; if (paused()) run('push'); else sync(); };
    panel.querySelector('#cs-auto').onclick = () => { panel.style.display = 'none'; if (paused()) setPaused(false); };
    panel.querySelector('#cs-pause').onclick = () => { panel.style.display = 'none'; if (!paused()) setPaused(true); };
    panel.querySelector('#cs-size').onclick = () => { panel.style.display = 'none'; sizeOpen(); };
    panel.querySelector('#cs-bak').onclick = () => { panel.style.display = 'none'; backup(); };
    panel.querySelector('#cs-res').onclick = () => { panel.style.display = 'none'; restoreOpen(); };
    panel.querySelector('#cs-out').onclick = () => { panel.style.display = 'none'; firebase.auth().signOut(); };
    setStatus(FIREBASE_CONFIG.apiKey ? 'out' : 'nocfg');
  }
  async function signIn() {
    const auth = firebase.auth(), p = new firebase.auth.GoogleAuthProvider();
    try { await auth.signInWithPopup(p); }
    catch (e) {
      if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') auth.signInWithRedirect(p);
      else if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') { alert('登入失敗：' + e.message); }
    }
  }

  /* ---- 載入 Firebase SDK ---- */
  const load = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  window.addEventListener('storage', e => { if (e.key === PAUSE) onPause(); if (e.key === META && status === 'pause') { loadMeta(); setStatus('pause'); } if (e.key === PULL_ALL && held) update(); if (e.key === EDIT) sendUI(); });   // 別的分頁切換了暫停／按了更新
  (function () { // ?sync=hold／pull／pause／on → 套用後把參數拿掉（保留 #wmaint 等）
    const u = new URL(location.href), v = u.searchParams.get('sync'); if (v !== 'hold' && v !== 'pull' && v !== 'pause' && v !== 'on') return;
    try {
      held = v === 'hold' || v === 'pull';
      if (held) { sessionStorage.setItem(HOLD, '1'); sessionStorage.removeItem(PULL_AT); if (v === 'pull') { wantPull = true; rawSet.call(ls, PULL_ALL, String(Date.now())); } } else sessionStorage.removeItem(HOLD);
      if (v === 'pause') rawSet.call(ls, PAUSE, '1');
      if (v === 'on') rawRemove.call(ls, PAUSE);
    } catch (e) {}
    u.searchParams.delete('sync'); history.replaceState(history.state, '', u.href);
  })();
  let booting = false;
  async function boot() {                          // 離線開啟時會失敗；恢復連線或點按鈕時再試
    if (db || booting || !FIREBASE_CONFIG.apiKey) return; booting = true;
    try {
      if (!window.firebase) await load(SDK + 'firebase-app-compat.js');
      await Promise.all([load(SDK + 'firebase-auth-compat.js'), load(SDK + 'firebase-firestore-compat.js')]);
      if (!firebase.apps || !firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
      db = firebase.firestore();
      firebase.auth().getRedirectResult().catch(() => {});
      firebase.auth().onAuthStateChanged(u => { user = u; if (u) { if (held && wantPull) update(); else sync(); } else setStatus('out'); });
    } catch (e) { console.error(e); setStatus(navigator.onLine ? 'err' : 'off', '無法載入 Firebase，點一下再試'); }
    finally { booting = false; }
  }
  function start() { buildUI(); boot(); }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
