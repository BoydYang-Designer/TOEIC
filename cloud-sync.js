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
  if (window.parent !== window && /[?&]pop=1/.test(location.search)) {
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

  /* ---- 暫停同步：只影響這台電腦的這個瀏覽器；暫停時修改照常存在本機並標記「待上傳」，恢復後一次補傳 ----
     網址加 ?sync=pause／?sync=on 也能切換（maint_單字維護區.py 的按鈕用這個）；其他已開啟的分頁會自動跟著變。 */
  const PAUSE = 'syncPausedV1';                    // 不以 toeic 開頭，不會被同步到別台
  const paused = () => rawGet.call(ls, PAUSE) === '1';
  function setPaused(v) { try { if (v) rawSet.call(ls, PAUSE, '1'); else rawRemove.call(ls, PAUSE); } catch (e) {} onPause(); }
  function onPause() { clearTimeout(timer); if (paused()) { if (user && !busy) setStatus('pause'); } else if (user) sync(); }

  let user = null, db = null, timer = null, busy = false, again = false, status = 'out';

  /* ---- 攔截 localStorage 寫入，標記為「待上傳」 ---- */
  function markDirty(k) { loadMeta(); meta.dirty[k] = 1; meta.mod[k] = Date.now(); saveMeta(); schedule(); }
  Storage.prototype.setItem = function (k, v) {
    if (this !== ls || !isSync(k)) { rawSet.call(this, k, v); return; }
    v = String(v); rawSet.call(ls, k, guard(k, v)); mem[k] = v; markDirty(k);
  };
  Storage.prototype.removeItem = function (k) { rawRemove.call(this, k); if (this === ls && isSync(k)) { mem[k] = null; markDirty(k); } };
  /* 給便利貼（iframe）用：直接寫入，不更新這個分頁的 mem（這個分頁記憶體裡還是舊的，下次存檔會自動合併） */
  window.csPut = (k, v) => { if (v === null) rawRemove.call(ls, k); else rawSet.call(ls, k, v); if (isSync(k)) markDirty(k); };

  function schedule() { if (!user) return; if (paused()) { setStatus('pause'); return; } clearTimeout(timer); timer = setTimeout(() => sync(), 1500); }
  const pending = () => Object.keys(meta.dirty).length;
  window.addEventListener('pagehide', () => { if (user && pending()) sync(); });
  window.addEventListener('online', () => { if (!db) boot(); else if (user) sync(); });

  /* ---- 紀錄被別的分頁或雲端更新 → 重新載入畫面；正在打字、錄音、作答時改成提示，不打斷 ---- */
  let stale = false, bar = null; const mics = new Set();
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
  window.addEventListener('storage', e => { if (e.storageArea === ls && isSync(e.key) && e.key in mem && rawGet.call(ls, e.key) !== mem[e.key]) stale = true; });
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
    if (paused()) { setStatus('pause'); return; }
    clearTimeout(timer); busy = true; again = false; setStatus('sync');
    try {
      if (navigator.locks) await navigator.locks.request('toeicCloudSync', syncOnce); else await syncOnce();
    } catch (e) {
      console.error('[sync]', e); loadMeta();
      if (!navigator.onLine || (e && e.code === 'unavailable')) { setStatus('off'); timer = setTimeout(() => sync(), 30000); }
      else setStatus('err', e && e.message);
    } finally { busy = false; if (paused()) setStatus('pause'); else if (again) schedule(); }
  }
  async function syncOnce() {
    const col = db.collection('users').doc(user.uid).collection('data');
    const snap = await col.get({ source: 'server' });
    const cloud = {}; snap.forEach(d => { cloud[d.id] = d.data(); });
    loadMeta();
    const keys = new Set(Object.keys(cloud));
    for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (isSync(k)) keys.add(k); }
    Object.keys(meta.dirty).forEach(k => keys.add(k));

    const push = []; let pulled = false;
    const pull = (k, v, ts) => { rawSet.call(ls, k, v); meta.base[k] = ts; delete meta.dirty[k]; pulled = true; };
    const keep = (k, ts) => { meta.base[k] = ts; meta.dirty[k] = 1; push.push(k); };   // 用本機版本：先記成待上傳
    keys.forEach(key => {
      const c = cloud[key], cv = c && c.value != null ? c.value : null, base = meta.base[key];
      const local = rawGet.call(ls, key), dirty = !!meta.dirty[key];
      if (cv === null) { if (local === null) delete meta.dirty[key]; else if (dirty || !isEmpty(local)) push.push(key); return; }
      if (local === cv) { meta.base[key] = c.ts; delete meta.dirty[key]; return; }
      if (isEmpty(local) && !dirty) { pull(key, cv, c.ts); return; }
      if (c.ts === base) { push.push(key); return; }                    // 雲端沒變，本機有改
      if (!dirty && base !== undefined && c.ts > base) { pull(key, cv, c.ts); return; } // 雲端有改，本機沒改（雲端比 base 舊＝舊版程式上傳失敗留下的，往下當衝突處理）
      // 兩邊都有不同內容 → 衝突
      const merged = mergeById(local, cv);
      if (merged) { rawSet.call(ls, key, merged); pulled = true; keep(key, c.ts); }
      else if (confirm('「' + key + '」雲端與本機內容不同。\n\n雲端最後存檔：' + fmtT(c.ts) + '\n本機最後修改：' + fmtT(meta.mod[key]) + '\n\n按「確定」＝使用雲端版本（本機被覆蓋）\n按「取消」＝使用本機版本（雲端被覆蓋）')) pull(key, cv, c.ts);
      else keep(key, c.ts);
    });
    saveMeta();
    let latest = 0; keys.forEach(k => { const c = cloud[k]; if (c && c.ts > latest) latest = c.ts; });

    const errs = [];
    await Promise.all(push.map(async key => {
      const v = rawGet.call(ls, key), seen = cloud[key] ? cloud[key].ts : 0, ts = Math.max(Date.now(), seen + 1), ref = col.doc(key);
      try {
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
    if (pulled) setTimeout(() => {                                      // 讓頁面用新資料重新載入（8 秒內最多一次）
      try { sessionStorage.setItem('syncReload', Date.now()); } catch (e) {}
      if (document.hidden) stale = true; else refreshPage();
    }, Math.max(0, 8000 - (Date.now() - Number(sessionStorage.getItem('syncReload') || 0))));
    if (errs.length) throw errs[0];
    loadMeta(); meta.last = Date.now(); meta.cloudLast = latest || meta.cloudLast;
    saveMeta(); setStatus('ok');
  }

  /* ---- 下載備份：把這台裝置上所有會同步的紀錄存成一個 JSON 檔 ---- */
  function backup() {
    const data = {}; for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (isSync(k)) data[k] = rawGet.call(ls, k); }
    const d = new Date(), p = n => String(n).padStart(2, '0'), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'toeic-daily-coach', v: 1, at: d.toISOString(), data }, null, 1)], { type: 'application/json' }));
    a.download = 'toeic-backup-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + '.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  /* ---- UI ---- */
  let btn, panel;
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
  }
  window.csPlace = place;
  function placePanel() { // 面板跟著按鈕：按鈕在側欄時，面板開在按鈕下方；浮動時維持在按鈕上方
    if (btn.parentNode === document.body) { panel.style.top = 'auto'; panel.style.bottom = '56px'; panel.style.right = '12px'; return; }
    const r = btn.getBoundingClientRect();
    panel.style.bottom = 'auto'; panel.style.top = (r.bottom + 6) + 'px'; panel.style.right = Math.max(8, innerWidth - r.right) + 'px';
  }
  function setStatus(s, msg) {
    status = s; if (!btn) return;
    btn.textContent = { out: '☁ 登入同步', sync: '☁ 同步中…', ok: '☁ ✔ 已同步', err: '☁ ⚠ 同步失敗', off: '☁ 離線' + (pending() ? '，待上傳' : ''), pause: '☁ ⏸ 已暫停' + (pending() ? '（待上傳 ' + pending() + '）' : ''), nocfg: '☁ 尚未設定' }[s];
    btn.title = msg || (user ? user.email + '\n上次同步：' + fmtT(meta.last) : '');
    if (panel) {
      panel.querySelector('#cs-pause').textContent = paused() ? '▶ 恢復同步' : '⏸ 暫停同步';
      panel.querySelector('#cs-now').style.display = paused() ? 'none' : '';
      panel.querySelector('#cs-who').textContent = user ? user.email : '';
      panel.querySelector('#cs-time').innerHTML = user ? '上次同步：' + fmtT(meta.last) + '<br>雲端最後存檔：' + fmtT(meta.cloudLast) : '';
    }
  }
  function buildUI() {
    btn = document.createElement('button'); btn.type = 'button';
    btn.style.cssText = FLOAT_CSS;
    panel = document.createElement('div');
    panel.style.cssText = 'position:fixed;right:12px;bottom:56px;z-index:99999;display:none;padding:12px;border-radius:12px;background:#fff;color:#1e293b;font:13px system-ui,sans-serif;box-shadow:0 2px 12px rgba(0,0,0,.35)';
    panel.innerHTML = '<div id="cs-who" style="margin-bottom:4px;word-break:break-all"></div>' +
      '<div id="cs-time" style="margin-bottom:8px;font-size:12px;color:#64748b;line-height:1.5"></div>' +
      '<button type="button" id="cs-now" style="margin-right:6px;padding:6px 10px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#1e293b">立即同步</button>' +
      '<button type="button" id="cs-pause" style="margin-right:6px;padding:6px 10px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#1e293b"></button>' +
      '<button type="button" id="cs-bak" style="margin-right:6px;padding:6px 10px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#1e293b">下載備份</button>' +
      '<button type="button" id="cs-out" style="padding:6px 10px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#be123c">登出</button>';
    document.body.append(panel, btn);
    place();
    if (window.matchMedia) { const mq = matchMedia('(min-width:768px)'); (mq.addEventListener ? mq.addEventListener('change', place) : mq.addListener(place)); }
    btn.onclick = () => {
      if (status === 'nocfg') { alert('請先在 cloud-sync.js 填入 Firebase 設定。'); return; }
      if (!db) { boot(); return; }
      if (!user) { signIn(); return; }
      placePanel(); panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
    };
    panel.querySelector('#cs-now').onclick = () => { panel.style.display = 'none'; sync(); };
    panel.querySelector('#cs-pause').onclick = () => { panel.style.display = 'none'; setPaused(!paused()); };
    panel.querySelector('#cs-bak').onclick = () => { panel.style.display = 'none'; backup(); };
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
  window.addEventListener('storage', e => { if (e.key === PAUSE) onPause(); });   // 別的分頁切換了暫停
  (function () { // ?sync=pause／on → 套用後把參數拿掉（保留 #wmaint 等）
    const u = new URL(location.href), v = u.searchParams.get('sync'); if (v !== 'pause' && v !== 'on') return;
    try { if (v === 'pause') rawSet.call(ls, PAUSE, '1'); else rawRemove.call(ls, PAUSE); } catch (e) {}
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
      firebase.auth().onAuthStateChanged(u => { user = u; if (u) sync(); else setStatus('out'); });
    } catch (e) { console.error(e); setStatus(navigator.onLine ? 'err' : 'off', '無法載入 Firebase，點一下再試'); }
    finally { booting = false; }
  }
  function start() { buildUI(); boot(); }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
