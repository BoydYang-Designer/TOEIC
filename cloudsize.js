/* cloudsize.js — ☁ 選單的「📊 雲端容量」：雲端有哪些資料、各占多少（cloud-sync.js 按下時才載入）。
   只讀取、不修改任何資料。優先讀雲端實際內容；沒登入、離線或讀不到時改算這台裝置的，畫面會標明。
   雲端是「一個 localStorage 鍵一份」，每一份上限約 1 MB；toeicCoachV2（學習紀錄）一份裡裝很多種，所以拆開列、標「合」。
   新增會同步的資料時：在 DOCS（整份）或 PARTS（學習紀錄裡的一項）補一行；沒補的會列在「其他」。 */
(() => {
  // [鍵, 名稱, 組別 t＝待辦 p＝個人紀錄, bmPlan 的鍵（已完成、等正式網站清）]
  const PARTS = [
    ['marks', '入庫的字', 't', 'marks'], ['gen', '新文章的備註', 't', 'gen'], ['reports', '回報', 't', 'rep'], ['uk', '自己加的英式標籤', 't', 'uk'], ['bkDel', '從題庫刪掉的字（等合併）', 't', 'del'],
    ['pron', '發音成績', 'p'], ['sig', '題目與核心單字比對', 'p'], ['ans', '隨堂測驗作答', 'p'], ['spk', '整篇語音練習', 'p'], ['myph', '自己加的常用句', 'p'], ['saved', '生詞本收藏', 'p'], ['sents', '例句本收藏', 'p'], ['lis', '聽文章次數', 'p'], ['rpDraft', '沒送出的回報草稿', 'p'], ['extOff', '從延伸移走的字', 'p']];
  const DOCS = [
    ['toeicNewWordsV1', '新單字', 't', 'nw'], ['toeicExAddV1', '例句追加', 't', 'ex'], ['toeicSayV1', '自訂唸法', 't', 'say'], ['toeicDeepV1', '深入詳解待辦', 't'], ['toeicGroupTodoV1', '深入詳解（整組）待辦', 't'],
    ['toeicQuizV1', '綜合測驗紀錄', 'p'], ['toeicQuizDrillV1', '測驗加強練習', 'p'], ['toeicPronWeakV1', '弱點發音', 'p'], ['toeicPracticeV1', '單字練習紀錄', 'p'], ['toeicVocabV1', '舊版單字紀錄', 't', 'old'], ['toeicAuRedo', '重錄標記', 'p'], ['toeicLinksV1', '網址紀錄', 'p'], ['toeicRecIndex', '錄音清單', 'p'], ['toeicDailyDrafts', '草稿', 'p'], ['toeicBooksV1', '自己加的本', 'p'], ['toeicArtFlow', '文章步驟勾選', 'p'], ['toeicDailyPickV1', '今日推薦單字', 'p']];
  const CAP = 1048576, COACH = 'toeicCoachV2', SMALL = 1024;
  const B = s => new Blob([s]).size, P = s => { try { return JSON.parse(s); } catch (e) { return null; } };
  const N = v => Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : 0;
  const kb = n => n < 1024 ? '不到 1 KB' : Math.round(n / 1024).toLocaleString() + ' KB', pc = n => { const p = n / CAP * 100; return p < 1 ? '不到 1%' : Math.round(p) + '%'; };
  const color = n => n > .85 * CAP ? '#dc2626' : n > .6 * CAP ? '#d97706' : '#4f46e5';

  function rowsOf(data) { // data：{鍵: 字串} → { rows, coach, total }
    const rows = []; let total = 0, other = 0, on = 0;
    Object.keys(data).forEach(k => {
      const n = B(data[k]); total += n; if (k === COACH) return;
      const d = DOCS.find(x => x[0] === k); if (d) rows.push({ name: d[1], g: d[2], plan: d[3], n, c: N(P(data[k])) }); else { other += n; on++; }
    });
    const c = P(data[COACH]) || {}, coach = data[COACH] ? B(data[COACH]) : 0; let used = 0;
    PARTS.forEach(([k, name, g, plan]) => { if (!N(c[k])) return; const n = B(JSON.stringify(c[k])); used += n; rows.push({ name, g, plan, n, c: N(c[k]), one: 1 }); });
    const rest = coach - used; if (rest > 0) { other += rest; on++; }
    if (other) rows.push({ name: '其他設定與小紀錄', g: 'p', n: other, c: 0, last: 1 });
    return { rows, coach, total };
  }
  function doneOf() { // 已完成、等正式網站清掉的筆數：要題庫才算得出來，只有 Daily 有；算不出來回傳 null
    try { if (typeof bmPlan !== 'function' || typeof BM === 'undefined' || !BM.ok || typeof DATA === 'undefined' || !DATA.length) return null; const p = bmPlan(), o = {}; Object.keys(p).forEach(k => { o[k] = p[k].length; }); return o; } catch (e) { console.error(e); return null; }
  }

  window.csSizeOpen = async ({ el, modal, close, fmtT, local, cloud, pending, last }) => {
    const box = el('div'); box.append(el('p', '讀取雲端中…', 'margin:0')); modal('雲端容量', box);
    let data = null, ts = 0, why = '';
    try { const r = await cloud(); if (r) { data = {}; Object.keys(r).forEach(k => { if (r[k] && r[k].value != null) { data[k] = r[k].value; ts = Math.max(ts, r[k].ts || 0); } }); } else why = '還沒登入'; } catch (e) { why = '現在讀不到雲端'; }
    if (!box.isConnected) return; // 已經關掉
    const real = !!data, mine = local(); data = data || mine;
    const { rows, coach, total } = rowsOf(data), done = doneOf(), n = pending();
    box.textContent = '';
    const sub = (t, css) => el('p', t, 'margin:0;font-size:13px;line-height:1.5;color:#475569;' + (css || ''));
    const bar = v => { const o = el('div', null, 'height:6px;margin-top:5px;border-radius:3px;background:#e2e8f0;overflow:hidden'), i = el('div', null, 'height:100%;border-radius:3px;background:' + color(v) + ';width:' + Math.max(v ? 1 : 0, Math.min(100, v / CAP * 100)) + '%'); o.append(i); return o; };
    const line = (a, b, bold) => { const d = el('div', null, 'display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:0 12px'); d.append(a, el('span', b, 'white-space:nowrap;font-variant-numeric:tabular-nums;font-size:14px;margin-left:auto' + (bold ? ';font-weight:700' : ''))); return d; };
    const warn = t => box.append(el('p', t, 'margin:0 0 10px;padding:8px 10px;border-radius:8px;background:#fef3c7;color:#78350f;font-size:13px;line-height:1.5'));

    if (!real) warn(why + '，下面是「這台裝置」的資料，可能和雲端不一樣。');
    else if (n) warn('這台還有 ' + n + ' 類修改沒上傳，下面是雲端目前的內容，還不含這些修改。');
    box.append(line(el('b', '總共 ' + kb(total), 'font-size:20px'), Object.keys(data).length + ' 份資料'), sub('上次同步：' + fmtT(last()) + (real ? '　雲端最後存檔：' + fmtT(ts) : '')));

    // 上限是「每一份」各自算：把占最多的一份放在最上面
    const top = Object.keys(data).map(k => [k, B(data[k])]).sort((a, b) => b[1] - a[1])[0];
    if (top) {
      const d = el('div', null, 'margin:12px 0 0;padding:10px 12px;border-radius:10px;background:#f1f5f9'), nm = top[0] === COACH ? '學習紀錄' : (DOCS.find(x => x[0] === top[0]) || [0, '其他設定'])[1];
      d.append(line(el('b', '最大的一份：' + nm), kb(top[1]) + '（' + pc(top[1]) + '）', 1), bar(top[1]));
      d.append(sub(top[1] > .85 * CAP ? '快滿了，請告訴 Claude。滿了就傳不上去。' : '每一份的上限約 1,024 KB，各算各的。這一份還夠用。', 'margin-top:5px' + (top[1] > .85 * CAP ? ';color:#b91c1c;font-weight:700' : ''))); box.append(d);
    }
    const group = (g, title, note) => {
      const all = rows.filter(r => r.g === g).sort((a, b) => (a.last || 0) - (b.last || 0) || b.n - a.n), L = all.filter(r => r.c || r.last), few = g === 'p' ? L.filter(r => r.n < 4096) : [];
      box.append(el('h3', title + '　' + kb(all.reduce((s, r) => s + r.n, 0)), 'margin:18px 0 0;font-size:16px;font-weight:700'), sub(note));
      if (!L.length) box.append(sub('目前沒有。', 'margin-top:6px'));
      const put = (r, to) => {
        const d = el('div', null, 'padding:8px 0;border-bottom:1px solid #e2e8f0'), a = el('span', r.name, 'font-weight:600');
        if (r.one) a.append(el('span', '合', 'margin-left:6px;padding:0 5px;border-radius:4px;background:#e0e7ff;color:#3730a3;font-size:11px;font-weight:400'));
        if (r.c) a.append(el('span', '　' + r.c.toLocaleString() + ' 筆', 'font-weight:400;font-size:13px;color:#475569'));
        d.append(line(a, kb(r.n) + '・' + pc(r.n))); if (r.n >= SMALL) d.append(bar(r.n));
        const k = done && r.plan ? Math.min(done[r.plan], r.c) : 0; if (k) d.append(sub('已完成 ' + k.toLocaleString() + ' 筆，等正式網站同步後自動清掉', 'margin-top:4px;color:#047857'));
        to.append(d);
      };
      L.filter(r => !few.includes(r)).forEach(r => put(r, box));
      if (few.length) { const D = el('details', null, 'padding:8px 0'), s = el('summary', '其他 ' + few.length + ' 項小資料，共 ' + kb(few.reduce((t, r) => t + r.n, 0)), 'cursor:pointer;font-weight:600'); D.append(s); few.forEach(r => put(r, D)); box.append(D); }
    };
    group('t', '待辦', '在電腦做完、上線後會自動清掉。' + (done ? '' : '已完成幾筆，要在 Daily 裡打開這個畫面才看得到。'));
    group('p', '個人紀錄', '會一直保留，不會自動清。');
    if (coach) box.append(sub('標「合」的幾項存在同一份「學習紀錄」裡，加起來 ' + kb(coach) + '，合計不能超過 1,024 KB。', 'margin-top:12px'));
    box.append(sub('這個畫面只看不改。錄音檔和文章題庫不在雲端這裡，所以沒有列。', 'margin-top:6px'));
    const X = el('button', '關閉', 'display:block;margin:12px auto 0;padding:8px 16px;border:0;background:none;color:#475569;text-decoration:underline;cursor:pointer;font:inherit'); X.type = 'button'; X.onclick = close; box.append(X);
  };
})();
