/* projects.js — 專案文章（daily.json 裡 day 8 以上）在畫面上的編號、名稱與所屬的「本」。daily.html、practice.html、vocab.html 共用。
   只影響顯示：文章 id（w1d8-1…）、mp3 檔名、學習紀錄都不變。要改就改下面的 PROJ_VOLS：
   · 換代號：改 code（例如 'V' 改成 'S'）
   · 換到另一本、換順序：移動 [週次, 名稱] 那一筆；編號＝在該本裡的第幾個（週次＝daily.json 的 week）
   「未歸檔」是還不知道放哪一本時的暫放處；專案要改放別的本，用 media.html「影音維護」的「專案改放別的本」。
   以後新增的專案不用寫在這裡：新增文章時選的本會存在文章的 book 欄位 { id 本, name 本名, code 代號, no 第幾個專案 }；沒有 book 的排在「工作專案本」最後面。專案名稱用文章裡的 project。改完把三個 html 裡 projects.js?v= 的版本號加一。 */
const PROJ_VOLS = [
  { id: 'work', name: '工作專案本', code: 'P', list: [[1, 'Nimble'], [2, 'Magic Connect'], [3, 'Nano／Pocket Click'], [4, 'Super Lite']] },
  { id: 'speak', name: '口說練習本', code: 'V', list: [[5, '短影音'], [7, 'My Speech Collection'], [8, 'Small talk practice']] },
  { id: 'case', name: '實際案例本', code: 'C', list: [[6, 'Azure 退款']] },
  { id: 'binbox', name: '未歸檔', code: 'U', list: [] }
];
/* 自己按「＋」新增的本：localStorage toeicBooksV1（會雲端同步）。代號：存過的照用，沒存過的依新增順序給還沒用過的字母 */
const VOL_KEY = 'toeicBooksV1';
/* 本改名：舊名 → 新名。瀏覽器／雲端裡存的舊名照新名顯示，不用改瀏覽器資料；daily.json 文章的 book.name 要一起改成新名 */
const VOL_RENAME = { 'Dylan Page 專頁': '影音專頁', 'GreybearDesign': 'Design 專頁' };
const volName = n => { n = String(n || '').trim(); return VOL_RENAME[n] || n; };
function volMine() {
  let a = []; try { a = JSON.parse(localStorage.getItem(VOL_KEY) || '[]'); } catch (e) {}
  a = (Array.isArray(a) ? a : []).filter(b => b && b.name && /^b\w+$/.test(b.id)).map(b => Object.assign({}, b, { name: volName(b.name) })).sort((x, y) => (x.t || 0) - (y.t || 0));
  const used = new Set(['W', 'D', ...PROJ_VOLS.map(v => v.code), ...a.map(b => b.code), ...Object.values(PROJ_MAP).map(m => m.id !== 'work' && m.code)]);
  return a.map(b => { if (b.code) return b; const m = Object.values(PROJ_MAP).find(q => q.id === b.id && q.code), c = m ? m.code : [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find(k => !used.has(k)) || 'X'; used.add(c); return Object.assign({}, b, { code: c }); });
}
/* 沒列在 PROJ_VOLS 的專案：{ 週次: { id, name, code, no } }，由 daily.json 算出；存一份在這台裝置（projMapV1，不同步），給不讀 daily.json 的 vocab.html 用 */
let PROJ_MAP = {}; try { PROJ_MAP = JSON.parse(localStorage.getItem('projMapV1') || '{}') || {}; } catch (e) {}
const projListed = week => PROJ_VOLS.some(v => v.list.some(a => a[0] === Number(week)));
const projBookOk = b => !!b && typeof b === 'object' && (PROJ_VOLS.some(v => v.id === b.id) || /^b\w+$/.test(b.id || '')) && Number(b.no) >= 1;
function projSet(items) { // 讀到 daily.json 後呼叫
  const M = {}, first = {}, used = {}, take = (id, no) => { const u = used[id] = used[id] || new Set((PROJ_VOLS.find(v => v.id === id) || { list: [] }).list.map((a, i) => i + 1)); while (u.has(no)) no++; u.add(no); return no; };
  items.filter(x => x.day >= 8 && !projListed(x.week)).sort((a, b) => a.week - b.week || a.day - b.day).forEach(x => { if (!first[x.week] || (!projBookOk(first[x.week]) && projBookOk(x.book))) first[x.week] = x.book || 1; });
  const ws = Object.keys(first).map(Number).sort((a, b) => a - b);
  const mine = volMine(), vid = b => { const m = !mine.some(a => a.id === b.id) && mine.find(a => a.name === volName(b.name)); return m ? m.id : b.id; }; // 文章寫的本和這台自己按「＋」新增的本同名 → 視為同一本（不會變成兩本）
  ws.filter(w => projBookOk(first[w])).forEach(w => { const b = first[w], id = vid(b); M[w] = { id, name: volName(b.name), code: /^[A-Z]{1,2}$/.test(b.code || '') ? b.code : 'X', no: take(id, Math.floor(Number(b.no))) }; });
  ws.filter(w => !M[w]).forEach(w => { M[w] = { id: 'work', no: take('work', 1) }; });
  PROJ_MAP = M; try { localStorage.setItem('projMapV1', JSON.stringify(M)); } catch (e) {}
}
function projVols() { // 所有的本 { id, name, code }：內建 → 自己新增的 → 只出現在文章裡的（例如還沒同步到這台的本）
  const L = PROJ_VOLS.map(v => ({ id: v.id, name: v.name, code: v.code })), mine = volMine().filter(b => !L.some(a => a.name === b.name));
  mine.forEach(b => { if (!L.some(a => a.name === b.name)) L.push({ id: b.id, name: b.name, code: b.code }); }); // 同名只列一本
  Object.values(PROJ_MAP).forEach(m => { if (!L.some(a => a.id === m.id)) L.push({ id: m.id, name: m.name || '其他', code: m.code }); });
  return L;
}
function projOf(week) { // → { vol 哪一本, code 代號, no 第幾個專案, name 名稱（沒列在 PROJ_VOLS 的是空字串） }
  week = Number(week);
  for (const v of PROJ_VOLS) { const i = v.list.findIndex(a => a[0] === week); if (i >= 0) return { vol: v.id, code: v.code, no: i + 1, name: v.list[i][1] }; }
  const m = PROJ_MAP[week] || { id: 'work', no: projNext('work') }, v = projVols().find(a => a.id === m.id);
  return { vol: m.id, code: v ? v.code : m.code, no: m.no, name: '' };
}
function projNext(id) { // 這一本的下一個專案編號
  const v = PROJ_VOLS.find(a => a.id === id);
  return Math.max(v ? v.list.length : 0, ...Object.values(PROJ_MAP).filter(m => m.id === id).map(m => m.no)) + 1;
}
function wdLab(x, sep) { // 畫面上的文章編號：一般 W1 · D1；專案 P1-1、V1-1。sep＝W 與 D 中間的字，預設「 · 」
  if (Number(x.day) < 8) return `W${x.week}${sep === undefined ? ' · ' : sep}D${x.day}`;
  const p = projOf(x.week); return `${p.code}${p.no}-${x.day - 7}`;
}
