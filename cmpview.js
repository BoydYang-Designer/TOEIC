/* cmpview.js — 詳解頁「比較字詞」分類顯示（只改畫面，不改 daily.json）
   載入順序：notes.js 之後。
   把三個欄位合在一起，依分類分區；沒有資料的分類不顯示：
     confusable（易混淆）→ 依 kind 分；沒有 kind 的算「相關字」
     similar（近義片語） → 義近
     family（相關字）    → 相關字
   同一個字只出現一次：放在 CMP_PRI 排最前面的分類，其他分類用小標籤顯示。
   🔊 的後綴沿用原本欄位與原本第幾筆（_cw／_cf、_sm／_sx、_m／_mx），音檔不用重錄。 */
const CMP_SHOW = ['antonym', 'spell', 'sound', 'root', 'zhsame', 'meaning', 'related']; // 畫面上由上到下的順序
const CMP_PRI = CMP_SHOW; // 一個字有多個分類時，放在最前面的那一類
const CMP_SRC = [
  { fld: 'confusable', w: '_cw', ex: '_cf', name: o => o.word || o.phrase, kinds: o => dnArr(o.kind).filter(k => DN_KIND[k]) },
  { fld: 'similar', w: '_sm', ex: '_sx', name: o => o.phrase || o.word, kinds: () => ['meaning'] },
  { fld: 'family', w: '_m', ex: '_mx', name: o => o.w, kinds: () => ['related'] }
];

function cmpGroups(e) { // → [{ name, kinds:[…], parts:[{ src, o, i }] }]
  const map = new Map();
  CMP_SRC.forEach(src => dnArr(e[src.fld]).forEach((raw, i) => {
    const o = typeof raw === 'string' ? { _s: raw } : raw; if (!o) return;
    const name = String((o._s !== undefined ? o._s : src.name(o)) || '').trim();
    const key = name.toLowerCase().replace(/\s+/g, ' ') || src.fld + i;
    if (!map.has(key)) map.set(key, { name, kinds: new Set(), parts: [] });
    const g = map.get(key), ks = src.kinds(o);
    (ks.length ? ks : ['related']).forEach(k => g.kinds.add(k));
    g.parts.push({ src, o, i });
  }));
  return [...map.values()].map(g => ({ name: g.name, parts: g.parts, kinds: CMP_PRI.filter(k => g.kinds.has(k)) }));
}

function cmpItem(xs, e, g, exTail) {
  const uniq = f => { const seen = new Set(); return g.parts.map(p => String(p.o[f] || '').trim()).filter(v => v && !seen.has(v) && seen.add(v)); };
  const first = f => g.parts.map(p => p.o[f]).find(Boolean) || '';
  const zh = uniq('zh'), pos = first('pos'), ipa = first('ipa'), p0 = g.parts[0];
  const cefr = g.parts.map(p => p.o).find(o => o.cefr) || p0.o;
  const head = `<div class="flex items-start gap-2">${g.name ? dnSpk(xs, e, p0.src.w + (p0.i + 1), g.name, zh[0], pos) : ''}<div><b>${esc(g.name)}</b>${dnCefr(cefr)}${ipa ? ` <span class="text-slate-500">${esc(ipa)}</span>` : ''}${pos ? ` <i class="text-slate-500">${esc(pos)}</i>` : ''}${dnKindChips({ kind: g.kinds.slice(1) })}${zh.length ? `　<b>${esc(zh.join('／'))}</b>` : ''}${ukBadge(g.parts.some(p => ukRow(e, p.src.fld, p.o)) ? 'all' : '')}${uniq('diff').map(d => `<p class="leading-relaxed">${esc(d)}</p>`).join('')}</div></div>`;
  const usage = uniq('usage').map(u => `<details class="mt-1 ml-6 text-xs text-slate-600 dark:text-slate-300"><summary class="cursor-pointer select-none text-indigo-600 dark:text-indigo-400">用法／文法差異</summary><p class="mt-1 leading-relaxed whitespace-pre-line">${esc(u)}</p></details>`).join('');
  // 順序：這個字的所有句子（各欄位的例句＋追加的例句）→ 待處理 → 一顆「＋ 例句」。按鈕固定在最下面，不夾在句子中間
  const seen = new Set(); let pend = '', plus = '';
  const rows = g.parts.map(p => {
    const ex = p.o.example, k = ex && ex.en ? ex.en.toLowerCase().replace(/\s+/g, ' ').trim() : '', fld = p.src.fld;
    let h = '';
    if (k && !seen.has(k)) { seen.add(k); h = `<div class="flex items-start gap-2 mt-1 ml-6">${dnSpk(xs, e, p.src.ex + (p.i + 1), ex.en)}<div>${dnExHtml(ex)}</div></div>`; }
    let tail = p.o._s === undefined && typeof exTail === 'function' ? exTail(xs, e, fld, p.i, p.o) : '';
    if (tail) { // exTail＝追加的句子＋待處理＋按鈕：後兩項拿出來，最後再接
      const ml = EX_BLK[fld].ml, pl = exPlusHtml(fld, p.i, ml), pd = exPendHtml(EXC.text, fld, exKeyOf(fld, p.o), ml);
      tail = tail.replace(pl, () => '');
      if (pd) { tail = tail.replace(pd, () => ''); pend += pd; }
      if (p === p0) plus = pl; // 同一個字只留一顆「＋ 例句」
    }
    return h + tail;
  }).join('');
  return `<li>${head}${usage}${rows}${pend}${plus}</li>`;
}

/* sec／exTail 由 dnRenderDetail 傳進來；ex2／cols 給「本字」那一列用 */
function dnCmpHtml(xs, e, sec, exTail, ex2, cols) {
  const groups = cmpGroups(e), ul = rows => `<ul class="space-y-1.5 text-sm">${rows}</ul>`;
  let h = '';
  const can = typeof cfCan === 'function' && cfCan(e);
  if (can) h += sec(cfTitle(e), cfEmpty(e) + (groups.length ? ul(dnCfSelfRow(xs, e, ex2, cols)) : '')); // 最上面：＋、待補提示、本字對照
  CMP_SHOW.forEach(k => {
    const L = groups.filter(g => g.kinds[0] === k);
    const plus = can ? ` <button onclick="cfOpen('${k}')" class="normal-case tracking-normal align-middle ml-1 w-6 h-6 inline-flex items-center justify-center rounded-md border border-slate-300 dark:border-slate-700 text-slate-500 hover:text-indigo-600 hover:border-indigo-400 text-sm leading-none cursor-pointer" aria-label="新增${DN_KIND[k]}的字" title="新增${DN_KIND[k]}的字">＋</button>` : '';
    if (L.length) h += sec(DN_KIND[k] + plus, ul(L.map(g => cmpItem(xs, e, g, exTail)).join('')));
  });
  return h;
}
