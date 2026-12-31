/* dailydata.js — 讀題庫 daily.json。daily.html、practice.html、index.html 共用（在用到的程式之前載入）
   正式網站（https）：先問有沒有新版；沒有新版就用存在這台裝置的那一份，有才下載。存放在 Cache Storage「toeicDailyJson」，只留一份，不佔學習紀錄的空間。
   Go Live（http）：一律直接讀檔，改了 daily.json 重新整理就看得到。

   怎麼判斷新版：daily-ver.txt（一行「大小 識別碼」，合併工具和「更新音檔清單」會自動寫）。
   · 不能只看伺服器給的檔案時間（etag）：每次 push 任何檔案，時間都會變，題庫沒改也會重抓。
   · 伺服器上 daily.json 的大小要和 daily-ver.txt 相同才相信它；不同（例如忘了更新、Git 合併過）就照舊直接下載。
   · 存的那一份每次都核對大小和識別碼；不完整、太舊（7 天）、空間不足存不進去，都改成直接下載。
   · 沒有網路、問不到新版時不拿存的來用：開網頁時會依題庫整理收藏紀錄（sigSync），題庫不是最新的會改錯。 */
const DJ_CACHE = 'toeicDailyJson', DJ_MAX = 7 * 864e5;
async function djHash(b) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', b)).subarray(0, 8)].map(n => n.toString(16).padStart(2, '0')).join(''); }
const djKey = v => 'daily.json?saved=' + v.size + '-' + v.sha;
async function djLatest() { // 伺服器上目前的版本 {size, sha}；不能確定就回傳 null
  if (location.protocol !== 'https:' || !window.caches || !(window.crypto && crypto.subtle)) return null;
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 8000), o = { cache: 'no-store', signal: ac.signal };
  try {
    const [txt, tag] = await Promise.all([
      fetch('daily-ver.txt', o).then(r => (r.ok ? r.text() : '')),
      fetch('daily.json', Object.assign({ method: 'HEAD' }, o)).then(r => (r.ok && r.headers.get('etag')) || '')]);
    const m = /^(\d+) ([0-9a-f]{16})\s*$/.exec(txt), e = /-([0-9a-f]+)"?$/i.exec(tag); // GitHub Pages 的 etag＝時間-大小（16 進位、壓縮前）
    return m && e && parseInt(e[1], 16) === +m[1] ? { size: +m[1], sha: m[2] } : null;
  } catch (e) { return null; } finally { clearTimeout(t); }
}
async function djSaved(v) { // 這台裝置存的同一版；沒有或不完整就回傳 null
  try {
    const c = await caches.open(DJ_CACHE), r = await c.match(djKey(v)); if (!r) return null;
    if (!(Date.now() - r.headers.get('x-saved') < DJ_MAX)) return null;
    const b = await r.arrayBuffer(); if (b.byteLength === v.size && await djHash(b) === v.sha) return b;
    await c.delete(djKey(v));
  } catch (e) { console.warn('讀不到存在這台的題庫，改成下載', e); }
  return null;
}
async function djSave(v, b) { // 內容和版本相符才存；存不進去沒關係，下次再下載
  try {
    if (b.byteLength !== v.size || await djHash(b) !== v.sha) return;
    const c = await caches.open(DJ_CACHE); for (const k of await c.keys()) await c.delete(k);
    await c.put(djKey(v), new Response(b, { headers: { 'Content-Type': 'application/json', 'x-saved': String(Date.now()) } }));
  } catch (e) { console.warn('題庫沒有存進這台裝置，下次會再下載', e); }
}
async function djDown(total, on) { // 下載並回報進度
  const r = await fetch('daily.json', { cache: 'no-cache' }); if (!r.ok) throw new Error('HTTP ' + r.status);
  if (!r.body || !r.body.getReader) return new Uint8Array(await r.arrayBuffer());
  const rd = r.body.getReader(); let b = new Uint8Array(total || 3e7), n = 0;
  for (;;) {
    const { done, value } = await rd.read(); if (done) break;
    if (n + value.length > b.length) { const q = new Uint8Array(Math.ceil((n + value.length) * 1.3)); q.set(b.subarray(0, n)); b = q; }
    b.set(value, n); n += value.length;
    on({ mb: Math.floor(n / 1048576), pct: total ? Math.min(99, Math.floor(n / total * 100)) : 0 });
  }
  return b.subarray(0, n);
}
/* 讀題庫 → 解析好的 JSON；失敗自動再試 2 次，還是不行就丟出最後的錯誤。
   on(o) 回報進度：o.no＝第幾次、o.mb／o.pct＝下載了多少（pct 0＝不知道總大小）、o.parse＝下載完，正在整理 */
async function djGet(on) {
  on = on || (() => {}); if (location.protocol === 'file:') throw new Error('file://');
  const v = await djLatest(), old = v && await djSaved(v), read = b => JSON.parse(new TextDecoder().decode(b));
  if (old) { on({ no: 1, parse: true }); return read(old); }
  let err;
  for (let no = 1; no <= 3; no++) {
    if (no > 1) await new Promise(r => setTimeout(r, (no - 1) * 1500));
    on({ no, mb: 0, pct: 0 });
    try {
      const b = await djDown(v ? v.size : 0, o => on(Object.assign({ no }, o))); on({ no, parse: true });
      const j = read(b); if (v) djSave(v, b); // 存檔不用等
      return j;
    } catch (e) { err = e; console.error('daily.json', e); }
  }
  throw err;
}
