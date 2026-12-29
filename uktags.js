/* uktags.js — 「英式」標籤：判斷、你自己加的標籤、修改視窗（daily.html、practice.html 共用；daily 要在 notes.js、vocabtags.js 之前載入）

   一個字是不是英式，依下面順序決定（語音工具 auto_speech_產生語音mp3.py 用同一套：is_uk／uk_over／uk_row，改一邊要改兩邊）：
   ① 你在網頁上改過的標籤：S.uk = { 單字: { v, t } }，跟著帳號同步；語音工具讀不到這裡，所以下載 audio-redo.json 時會一起帶上
   ② vocab_tags.json 那個字的 "uk"：重錄（audio-redo.json）或按「複製給電腦」合併後寫在這裡，網頁和語音工具都讀得到
   ③ 都沒有 → 看詳解有沒有寫「英式」（ukMark）
   值：true＝整個字都是英式（lorry）；["公寓"]＝只有這幾個意思是英式（flat，寫的是那個意思的 zh）；false＝不是英式；null＝拿掉 ①②，恢復 ③ */
const UK_BLOCKS = ['pos_uses', 'senses', 'forms', 'collocations', 'similar', 'confusable', 'family', 'derived'];
const UK_OWN = UK_BLOCKS.slice(0, 4), UK_MEAN = ['pos_uses', 'senses'];
const UK_RULE = 'uk（選填，英式用法）：這個字「整個」是英式說法、美式會用別的字（例：lorry、car park、rucksack）才寫 "uk": true。美式也通用、只是拼法不同（centre）、或只有其中一個意思是英式（flat 的「公寓」），都不要寫 uk。';
const UK_ZH_RULE = '- 英式用法標示（單字、片語）：凡是英式說法、英式拼法，或只有英式才有的意思，都要在「那一筆」的 zh 最後加上「（英式）」，例如 similar 的 lift：「電梯（英式）」、senses 裡 flat 的「公寓（英式）」、confusable 的 colour：「顏色（英式拼法）」。頂部的 zh 只有整個字都是英式時才加。美式也常用的不要加；不確定就不要加。網頁的「英式」標籤和語音的英國聲音都靠這個標示。';

const UKT = { file: new Map(), auto: new WeakMap() };
const ukKey = s => String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' ');
const ukZh = s => String(s == null ? '' : s).replace(/[（(]英式[）)]/g, '').replace(/\s+/g, ''); // 比對意思用：「公寓」和「公寓（英式）」算同一個
const ukObjs = a => (Array.isArray(a) ? a : []).filter(o => o && typeof o === 'object' && !Array.isArray(o));
const ukWord = o => { const w = o.w || o.word || o.phrase || o.p || ''; return typeof w === 'string' ? w.trim() : ''; };
function ukFile(items) { UKT.say = null; UKT.file = new Map(); (items || []).forEach(t => { if (t && t.word && t.uk != null) UKT.file.set(ukKey(t.word), t.uk); }); } // 讀到 vocab_tags.json 後呼叫

/* 這一筆詳解有沒有明確標成英式（不用 lookbehind：舊 iPhone 不支援，整個檔案會壞掉） */
function ukMark(o, w) {
  for (const f of ['zh', 'label']) { const s = String(o[f] || ''); if (s.includes('英式') && !s.includes('美式') && !/英式[^，。；】）]*說\s*[A-Za-z]/.test(s)) return true; }
  const own = w ? new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[」”"\']?\\s*(?:是|為|屬於|多用於|主要用於|偏|多見於)\\s*(?:偏)?英式(?![^，。；]*(?:較常見|(?:和|與|、|也|都)美式))', 'gi') : null;
  for (const f of ['note', 'diff', 'usage', 'distinguish', 'grammar_note', 'link']) {
    const s = String(o[f] || ''); if (!s.includes('英式')) continue;
    if (own) { own.lastIndex = 0; for (let m; (m = own.exec(s)); own.lastIndex = m.index + 1) if (!/[A-Za-z] ?$/.test(s.slice(0, m.index))) return true; }
    if (/^(?:(?:偏|多用於|主要用於|多見於)英式|英式(?:英語|英文)?(?:常用|較常用|用法|說法|拼法|口語)(?=[，。；、（]|$))/.test(s)) return true;
  }
  return false;
}
function ukAuto(e) { // 只看詳解 → { self：這個字自己有標, whole：整個字都是英式 }
  let r = UKT.auto.get(e); if (r) return r;
  const self = ukMark(e, String(e.at || e.text || e.word || '').trim());
  r = { self, whole: self && new Set(ukObjs(e.pos_uses).map(o => String(o.pos || ''))).size < 2 }; // 好幾種詞性（transport 只有名詞偏英式）不整個算
  UKT.auto.set(e, r); return r;
}
const ukMine = t => { const m = typeof S !== 'undefined' && S.uk; const r = m && Object.prototype.hasOwnProperty.call(m, ukKey(t)) ? m[ukKey(t)] : null; return r && typeof r === 'object' ? r : null; };
const ukOver = t => { const m = ukMine(t); return m ? m.v : UKT.file.has(ukKey(t)) ? UKT.file.get(ukKey(t)) : null; };
const ukName = e => e.at || e.text || e.word;
const ukWhole = e => { const v = ukOver(ukName(e)); return v === true || (v == null && ukAuto(e).whole); };
/* 詳解 e 的某一區塊 b 裡的這一筆 o 是不是英式 */
function ukRow(e, b, o) {
  if (!o || typeof o !== 'object') return false;
  const v = ukOver(ukName(e)), w = ukWord(o);
  if (UK_MEAN.includes(b) && v != null && v !== true) return Array.isArray(v) && v.some(z => ukZh(z) === ukZh(o.zh));
  return ukMark(o, w) || (UK_OWN.includes(b) && ukWhole(e)) || (!UK_OWN.includes(b) && !!w && ukOver(w) === true);
}
/* → 'all' 整個字／'part' 部分意思／'' 不是 */
function ukLevel(e) {
  if (!e || e.type === 'sentence') return '';
  if (ukWhole(e)) return 'all';
  return UK_MEAN.some(b => ukObjs(e[b]).some(o => ukRow(e, b, o))) || (ukOver(ukName(e)) == null && ukAuto(e).self) ? 'part' : '';
}
const ukMeans = e => [...new Set(UK_MEAN.flatMap(b => ukObjs(e[b]).filter(o => o.zh && ukRow(e, b, o)).map(o => String(o.zh).replace(/[（(]英式[）)]/g, '').trim())))]; // 哪幾個意思是英式
const UK_CLS = 'inline-block text-[0.6875rem] font-semibold rounded px-1.5 py-0.5 align-middle bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300';
const ukBadge = lv => lv ? ` <span class="${UK_CLS}" title="${lv === 'part' ? '只有部分意思是英式' : '英式用法'}">${lv === 'part' ? '部分英式' : '英式'}</span>` : '';
const ukChip = (e, b, o) => ukBadge(ukRow(e, b, o) ? 'all' : '');

/* ---------- 以下只有 daily.html 用 ---------- */
const ukHead = e => { const lv = ukLevel(e), z = lv === 'part' ? ukMeans(e) : []; return ukBadge(lv).trim().replace('</span>', (z.length ? '：' + esc(z.join('、')) : '') + '</span>'); }; // 標題旁只顯示；加上、修改、拿掉都在單字旁的「＋」（groups.js 的 spOpen）
function ukPanel(e) { // 「＋」選單最上面的「英式用法」
  const t = ukName(e), v = ukOver(t), lv = ukLevel(e), zhs = [...new Map(UK_MEAN.flatMap(b => ukObjs(e[b])).filter(o => o.zh).map(o => [ukZh(o.zh), String(o.zh)])).values()];
  const on = new Set(ukMeans(e).map(ukZh)), T = esc(t), b = (val, now, lab) => `<button onclick="ukSet(this.dataset.t,${val})" data-t="${T}" aria-pressed="${now}" class="${btn} !py-1.5 text-xs ${now ? 'bg-indigo-600 text-white' : dnLine}">${lab}</button>`;
  return `<div class="rounded-lg border border-slate-300 dark:border-slate-700 p-3 mb-4"><p class="text-sm font-bold mb-2">英式用法</p><div class="flex flex-wrap gap-2">${b('false', !lv, '不是英式')}${b('true', lv === 'all', '整個字是英式')}${v != null ? b('null', false, '恢復自動判斷') : ''}</div>
    ${zhs.length > 1 ? `<details class="mt-2" ${lv === 'part' ? 'open' : ''}><summary class="text-xs text-slate-500 cursor-pointer select-none">只有部分意思是英式</summary>${zhs.map(z => `<label class="flex items-start gap-2 mt-1.5 text-sm cursor-pointer"><input type="checkbox" data-ukz="${esc(z)}" ${lv === 'part' && on.has(ukZh(z)) ? 'checked' : ''} class="w-4 h-4 mt-0.5"><span>${esc(z)}</span></label>`).join('')}<button onclick="ukSetPart(this.dataset.t)" data-t="${T}" class="${btn} ${dnPri} !py-1 text-xs mt-2">儲存勾選的意思</button></details>` : ''}
    <p class="text-xs text-slate-500 mt-2">${v != null ? '目前是你設定的。' : '目前是依詳解的文字自動判斷。'}</p></div>`;
}
const ukSame = (a, b) => JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b);
function ukSet(t, v) {
  const k = ukKey(t), m = S.uk || (S.uk = {}), f = UKT.file.get(k);
  Object.keys(m).forEach(q => { if (VT.loaded && ukSame(m[q].v, UKT.file.get(q))) delete m[q]; }); // 已經合併進 vocab_tags.json 的不用再留
  if (VT.loaded && ukSame(v, f)) delete m[k]; else m[k] = { v, t: Date.now() };
  UKT.say = null; save(); dnClose(); render();
  if (cur.view === 'detail') ukAskRedo(t); else dnToast('已更新');
}
function ukAskRedo(t) { // 改完標籤：音檔還是原本的口音，問要不要重錄
  const D = dnDetailData(), r = D && dnAuSlots().find(s => s.suf === '' && s.has); if (!D) return;
  const lv = ukLevel(D.e), k = r ? r.dir + r.name : '', uk = r && ukSays(r.text);
  dnModal(`<div class="${card} w-full max-w-sm p-4 md:p-5"><h2 class="font-bold mb-2">${lv === 'all' ? '已改成英式' : lv === 'part' ? '已標成部分英式' : '已改成不是英式'}</h2><p class="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">已經錄好的音檔不會自動換口音。${r && lv !== 'part' ? `要把「${esc(r.text)}」重錄成${uk ? '英國' : '美國'}聲音嗎？` : '要換的話，打開音檔修復勾選。'}</p>
    <div class="flex flex-wrap gap-2 mt-4 justify-end"><button onclick="dnClose()" class="${btn} ${dnLine} !py-1.5 text-sm">先不用</button><button onclick="dnOpenAudioFix('acc')" class="${btn} ${r && lv !== 'part' ? dnLine : dnPri} !py-1.5 text-sm">選要重錄的音檔</button>${r && lv !== 'part' ? `<button data-k="${esc(k)}" onclick="ukRedo(this.dataset.k)" class="${btn} ${dnPri} !py-1.5 text-sm">🚩 重錄這個單字</button>` : ''}</div></div>`);
}
function ukRedo(k) { dnAuSet([k], true); dnClose(); dnBar(); dnToast('已標記重錄。全部標好後，到「🔧 音檔修復」下載 audio-redo.json'); }
/* 哪些文字要用英國聲音念：和 auto_speech_產生語音mp3.py 的 uk_texts 同一套（改一邊要改兩邊） */
const ukSayKey = t => ukKey(String(t == null ? '' : t).replace(/\.{2,}|…/g, ' '));
function ukSaySet() {
  if (UKT.say) return UKT.say;
  const words = new Set(), sents = new Set(), plain = new Set();
  const add = o => [o.example, ...(Array.isArray(o.examples) ? o.examples : []), ...(Array.isArray(o.extra_examples) ? o.extra_examples : [])].map(x => x && typeof x === 'object' ? x.en : x).concat(o.en, o.en2).forEach(s => { if (typeof s === 'string' && s.trim()) sents.add(ukSayKey(s)); });
  dnArts().forEach(a => dnExtraOf(a).forEach(e => {
    const t = String(e.text || e.word || '').trim(), wh = ukWhole(e); if (t) (wh ? words : plain).add(ukSayKey(t)); if (wh) add(e);
    UK_BLOCKS.forEach(b => ukObjs(e[b]).forEach(o => { if (!ukRow(e, b, o)) return; add(o); const w = ukWord(o); if (w) words.add(ukSayKey(w)); }));
  }));
  words.forEach(w => { if (!plain.has(w)) sents.add(w); });
  return UKT.say = sents;
}
const ukSays = t => ukSaySet().has(ukSayKey(t));
const ukVoice = v => /^b[fm]_|en-GB/.test(v || '') ? 'uk' : /^a[fm]_|en-US/.test(v || '') ? 'us' : ''; // 錄音紀錄裡的聲音是哪種口音
function ukSetPart(t) {
  const z = [...document.querySelectorAll('#dn-modal [data-ukz]:checked')].map(i => i.dataset.ukz.replace(/[（(]英式[）)]/g, '').trim());
  if (!z.length) { dnToast('請先勾選哪個意思是英式'); return; }
  ukSet(t, z);
}
/* 還沒寫進 vocab_tags.json 的標籤（語音工具還看不到） */
const ukPend = () => VT.loaded ? Object.keys(S.uk || {}).filter(k => S.uk[k] && !ukSame(S.uk[k].v, UKT.file.get(k))).sort() : [];
function ukCopy() {
  const p = ukPend(), ok = p.filter(k => VT.map.has(k)), no = p.filter(k => !VT.map.has(k)); if (!ok.length) { dnToast(no.length ? '這些字還沒分類，請先補分類：' + no.join('、') : '沒有要複製的標籤'); return; }
  auCopy(JSON.stringify({ words: Object.fromEntries(ok.map(k => [k, { uk: S.uk[k].v }])) }, null, 1));
  dnToast(`已複製 ${ok.length} 個英式標籤。到 maint_單字維護區.py 按 ② 貼上並存檔 → ③ 合併` + (no.length ? `（${no.length} 個字還沒分類，先不複製）` : ''));
}
function ukBar() { // 單字分類、單字總覽「英式」分頁共用的提示列；沒有待寫入的就不顯示
  const p = ukPend(); if (!p.length) return '';
  return `<div class="${card} p-3 mb-3"><div class="flex flex-wrap items-center gap-2"><button onclick="ukCopy()" class="${btn} ${dnPri} !py-1.5 text-xs">複製給電腦（${p.length} 個英式標籤）</button><span class="text-xs text-slate-500">${esc(p.slice(0, 8).join('、'))}${p.length > 8 ? '…' : ''}</span></div>
    <p class="text-xs text-slate-500 mt-2 leading-relaxed">網頁上已經生效。重錄時下載的 audio-redo.json 會自動帶上這些標籤，錄完這一列就會消失。不重錄、只想先存起來，才需要按這顆：複製後到電腦的 <code>maint_單字維護區.py</code>：② 貼上並存檔 → ③ 合併 → 回來按 Ctrl+F5。</p></div>`;
}
/* 別的字的詳解裡提到的英式說法（例：elevator 的近義字 lift）；自己已有詳解又標了英式的不重複列 */
function ukMentions() {
  const m = new Map(), have = new Set();
  dnArts().forEach(a => dnExtraOf(a).forEach(e => { if (ukLevel(e)) have.add(ukKey(e.text)); }));
  dnArts().forEach(a => dnExtraOf(a).forEach(e => { if (e.type === 'sentence') return; const wh = ukWhole(e); UK_BLOCKS.slice(2).forEach(b => ukObjs(e[b]).forEach(o => {
    const w = ukWord(o), k = ukKey(w); if (!k || have.has(k) || (wh && UK_OWN.includes(b)) || !ukRow(e, b, o)) return;
    if (!m.has(k)) m.set(k, { w, zh: String(o.zh || ''), at: [] });
    const r = m.get(k); if (!r.at.some(q => q.t === e.text)) r.at.push({ q: idOf(a), t: e.text });
  })); }));
  return [...m.values()].sort((a, b) => ukKey(a.w).localeCompare(ukKey(b.w)));
}
function ukMentionHtml(q) {
  const L = ukMentions().filter(r => !q || `${r.w} ${r.zh} ${r.at.map(a => a.t).join(' ')}`.toLowerCase().includes(q)); if (!L.length) return '';
  return `<section class="${card} p-3 mb-3"><h3 class="text-sm font-bold mb-1">寫在別的字裡的英式說法 <span class="text-xs font-normal text-slate-400">${L.length}</span></h3><div class="divide-y divide-slate-100 dark:divide-slate-800">${L.map(r => `<div class="py-2 text-sm"><b>${esc(r.w)}</b>${ukBadge('all')} ${esc(r.zh)}<span class="block text-xs text-slate-500 mt-0.5">出現在 ${r.at.map(a => `<button onclick="dnBankOpen(this)" data-q="${a.q}" data-t="${esc(a.t)}" class="underline text-indigo-600 dark:text-indigo-400 cursor-pointer">${esc(a.t)}</button>`).join('、')} 的詳解</span></div>`).join('')}</div></section>`;
}
