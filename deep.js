/* deep.js — 深入詳解（試用版）。載入順序：放在 groups.js 之後、daily.js 之前。
   資料：localStorage toeicDeepV1，一題一筆 { id, word, type, quote, words, q, a, t } */
(() => {
  const KEY = 'toeicDeepV1';
  const TYPE = { grammar: '文法', usage: '意思／用法', compare: '單字比較', story: '印象短文' };
  const CHIPS = { grammar: ['這裡為什麼用這個介系詞？', '這個字在這句是什麼詞性？', '為什麼用 the／a？', '為什麼用這個時態？'], usage: ['這是什麼意思？', '這裡為什麼這樣用？', '幫我拆解這一句', '還有哪些常見用法？'], compare: ['什麼時候用哪一個？', '能不能互換？', '搭配差在哪？'] };
  let sel = { text: '', ctx: '' }, draft = null, FILE = []; // FILE＝word_deep.json（json_merge.py 合併出來的回答）
  async function pull() {
    try {
      const res = await fetch('word_deep.json', { cache: 'no-store' }); if (!res.ok) return;
      const j = await res.json(); if (!Array.isArray(j.items)) return;
      FILE = j.items.map(v => ({ id: v.id, word: v.word, type: v.type, words: v.words || [], quote: v.quote, q: v.q, replaces: v.replaces, a: v, file: true }));
      const ids = new Set(FILE.map(v => v.id)), L = load(), rest = L.filter(v => !ids.has(v.id));
      if (rest.length !== L.length) save(rest); // 已有答案的待辦自動結案
      refresh();
    } catch (e) {} // 還沒有檔案
  }

  window.gpBar = () => ''; // 隱藏易混淆區下方的舊入口

  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } };
  const save = L => { try { localStorage.setItem(KEY, JSON.stringify(L)); return true; } catch (e) { dnToast('儲存失敗'); return false; } };
  const data = () => (typeof dnDetailData === 'function' ? dnDetailData() : null);
  const kk = s => String(dnKey(s) || '').toLowerCase();
  const mine = word => { const k = kk(word), gone = new Set(FILE.flatMap(v => v.replaces || [])); return FILE.concat(load().filter(v => !FILE.some(f => f.id === v.id))).filter(r => kk(r.word) === k || (r.words || []).some(w => kk(w) === k)).filter(r => !gone.has(r.id)); };
  const b = (fn, label, cls) => `<button onclick="${fn}" class="text-sm rounded-lg px-3 py-1.5 cursor-pointer ${cls || dnLine}">${label}</button>`;

  document.addEventListener('selectionchange', () => { // 記住最後一次在詳解頁圈選的內容（手機點按鈕時選取會消失）
    const s = getSelection(), text = String(s).trim(), n = s.anchorNode && s.anchorNode.parentElement;
    if (!text || !n || !n.closest('#detail-text') || n.closest('#dp-box')) return;
    const line = (n.closest('p,li') || n).textContent.replace(/🔊/g, '').trim();
    sel = { text: text.slice(0, 200), ctx: line.slice(0, 300) };
  });
  // 在原本的底部入庫列加一顆「＋ 疑問區」
  function inject() {
    const row = document.querySelector('#dn-bar > div');
    if (!row || row.querySelector('#dp-add') || !document.getElementById('dp-box')) return;
    const btnEl = document.createElement('button');
    btnEl.id = 'dp-add'; btnEl.textContent = '＋ 疑問區';
    btnEl.className = 'text-sm rounded-lg px-3 py-1.5 cursor-pointer border border-amber-400 text-amber-700 dark:text-amber-300';
    btnEl.onmousedown = e => e.preventDefault();
    btnEl.onclick = () => {
      if (!DN.sel) return;
      sel = { text: DN.sel.text, ctx: DN.sel.ctx || sel.ctx };
      DN.sel = null; dnBar(); dpAsk('usage');
    };
    row.appendChild(btnEl);
  }

  const spk = en => `<button data-en="${esc(en)}" onclick="dpSay(this.dataset.en)" aria-label="播放" class="cursor-pointer">🔊</button>`;
  window.dpSay = en => { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(en); u.lang = 'en-US'; u.rate = 0.9; speechSynthesis.speak(u); };

  // 把 text 依行首符號排版：一、／【標題】→ 小標題；- 或 1. → 條列（冒號前加粗）；空行 → 間距
  const fmt = s => esc(s).split('\n').map(l => {
    l = l.trim();
    if (!l) return '<div class="h-2"></div>';
    if (/^[一二三四五六七八九十]+、/.test(l) || /^【[^】]*】$/.test(l))
      return `<h4 class="font-bold mt-4 text-indigo-600 dark:text-indigo-400">${l}</h4>`;
    if (/^(-|\d+\.)\s/.test(l))
      return `<p class="mt-1.5 pl-4 -indent-4">${l.replace(/^-\s/, '• ').replace(/^((?:•|\d+\.)\s*)([^：]{1,30})：/, '$1<b>$2</b>：')}</p>`;
    return `<p class="mt-1">${l.replace(/^(【[^】]*】)/, '<b>$1</b>')}</p>`;
  }).join('');

  function item(r, word) {
    const a = r.a, head = r.type === 'story' ? r.q : (r.type === 'compare' ? r.words.join(' / ') + '：' : '') + r.q;
    let body = `<p class="text-xs text-amber-600 dark:text-amber-400 mt-1">${r.draft ? '草稿' : '待回答'}　<button onclick="dpEdit('${esc(r.id)}')" class="underline cursor-pointer">${r.draft ? '繼續寫' : '編輯'}</button></p>`;
    if (a) {
      const hi = s => esc(s).replace(new RegExp('\\b(' + word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + 's?)\\b', 'gi'), '<b class="text-indigo-600 dark:text-indigo-400">$1</b>');
      body = (a.text ? `<div class="mt-2 leading-relaxed">${fmt(a.text)}</div>` : '')
        + (a.en ? `<p class="mt-2 leading-relaxed whitespace-pre-line">${spk(a.en)} ${hi(a.en)}</p>` : '')
        + (a.zh ? `<details class="mt-1"><summary class="cursor-pointer text-slate-500">中文</summary><p class="mt-1 whitespace-pre-line">${esc(a.zh)}</p></details>` : '')
        + (Array.isArray(a.examples) ? a.examples.map(x => `<div class="mt-2 flex gap-2">${x.ok === false ? '<span>✗</span>' : spk(x.en || '')}<div><p>${esc(x.en || '')}</p><p class="text-slate-500">${esc(x.zh || '')}</p></div></div>`).join('') : '');
    }
    return `<li class="border-t border-slate-200 dark:border-slate-800 pt-3 mt-3 text-sm"><div class="flex gap-2 items-start"><p class="flex-1 font-semibold">${TYPE[r.type]}｜${esc(head)}</p>${r.file ? b(`dpRw('${esc(r.id)}')`, '✎ 重寫') : `<button onclick="dpDel('${esc(r.id)}')" class="text-slate-400 cursor-pointer" aria-label="刪除">×</button>`}</div>${r.quote ? `<p class="text-xs text-slate-500 mt-1">${esc(r.quote)}</p>` : ''}${kk(r.word) !== kk(word) ? `<p class="text-xs text-indigo-600 dark:text-indigo-400 mt-1">與「${esc(r.word)}」頁共用同一份深入詳解</p>` : ''}${r.type !== 'compare' && (r.words || []).length > 1 ? `<p class="text-xs text-slate-500 mt-1">綁定單字：${esc(r.words.join(' / '))}</p>` : ''}${body}</li>`;
  }

  let filter = 'all';
  window.dpFilter = k => { filter = k; refresh(); };
  let opened = false; // 預設收合；重畫後保留展開狀態
  window.dpToggle = v => { opened = v; };
  // 同一個字被多個「單字比較」綁定時，每一組是一頁，用頁籤切換（一次只顯示一頁）
  const cmpPick = {};
  const pageLabel = (r, word) => { const o = (r.words || []).filter(w => kk(w) !== kk(word)); return esc((o.length ? o : [r.word]).join(' / ')); };
  const listHtml = (shown, word) => {
    const isRw = r => r.type === 'compare' && !r.a && (r.replaces || []).length; // 待回答的重寫，不算獨立一頁
    const cmp = shown.filter(r => r.type === 'compare' && !isRw(r));
    const chosen = cmp.length > 1 ? (cmp.find(r => r.id === cmpPick[kk(word)]) || cmp[0]) : null;
    const vis = r => !chosen || r.type !== 'compare' || (isRw(r) ? r.replaces.includes(chosen.id) || !cmp.some(c => r.replaces.includes(c.id)) : r === chosen);
    return shown.filter(vis).map(r => {
      const bar = r === chosen ? `<li class="mt-3 list-none"><div class="flex flex-wrap gap-2 items-center" role="tablist" aria-label="比較頁"><span class="text-xs text-slate-500">${esc(word)} 的比較頁</span>${cmp.map(c => `<button role="tab" aria-selected="${c === chosen}" onclick="dpPage('${esc(c.id)}')" class="text-sm rounded-lg px-3 py-1.5 cursor-pointer ${c === chosen ? dnPri : dnLine}">${pageLabel(c, word)}${c.a ? '' : '（待回答）'}</button>`).join('')}</div></li>` : '';
      return bar + item(r, word);
    }).join('');
  };
  window.dpPage = id => { const D = data(); if (!D) return; cmpPick[kk(D.e.text)] = id; refresh(); };

  function html(word) {
    const L = mine(word), wait = L.filter(r => !r.a && !r.draft).length;
    const shown = filter === 'all' ? L : L.filter(r => r.type === filter);
    const tabs = ['all', ...Object.keys(TYPE)].map(k => {
      const n = k === 'all' ? L.length : L.filter(r => r.type === k).length;
      return `<button role="tab" aria-selected="${k === filter}" onclick="dpFilter('${k}')" class="text-sm rounded-lg px-3 py-1.5 cursor-pointer ${k === filter ? dnPri : dnLine}">${k === 'all' ? '全部' : TYPE[k]}${n ? ' ' + n : ''}</button>`;
    }).join('');
    const rewrite = '';
    const add = filter === 'all' ? b("dpAsk('usage')", '＋ 提問') + b("dpAsk('story')", '＋ 印象短文') : b(`dpAsk('${filter}')`, '＋ ' + TYPE[filter]);
    return `<details ${opened ? 'open' : ''} ontoggle="dpToggle(this.open)"><summary class="font-bold cursor-pointer select-none">深入詳解${L.length ? `（${L.length}）` : ''}${wait ? `<span class="ml-2 text-xs font-normal text-amber-600 dark:text-amber-400">待回答 ${wait}</span>` : ''}</summary><div class="flex flex-wrap gap-2 mt-3" role="tablist">${tabs}</div>
      <ul>${listHtml(shown, word)}</ul>${shown.length ? '' : '<p class="text-xs text-slate-500 mt-3">這一類還沒有內容。</p>'}
      <div class="flex flex-wrap gap-2 mt-3">${add}${rewrite}</div>
      <p class="text-xs text-slate-500 mt-2">在詳解裡圈選單字、片語或句子，再按底部的「＋ 疑問區」。</p>
      <div class="flex flex-wrap gap-2 mt-3">${wait ? b('dpCopy()', `複製提示詞（${wait}）`, dnPri) : ''}</div></details>`;
  }

  function mount() {
    const root = document.getElementById('detail-text'); if (!root) return;
    const D = data(); if (!D || D.e.type === 'sentence') return;
    let box = document.getElementById('dp-box');
    const quiz = [...document.querySelectorAll('h2,h3,summary,button')].find(h => /小測驗/.test(h.textContent) && !h.closest('#dp-box'));
    let q = quiz; // 找出小測驗整個區塊
    while (q && q.parentElement && q.parentElement !== root && q.parentElement !== root.parentElement) q = q.parentElement;
    const fresh = !box;
    if (fresh) { box = document.createElement('section'); box.id = 'dp-box'; box.className = card + ' p-3 md:p-4 mb-3 mt-3'; box.innerHTML = html(D.e.text); }
    if (q) { if (q.previousElementSibling !== box) q.before(box); }
    else if (fresh) root.lastElementChild.before(box);
    if (fresh) pull();
  }
  new MutationObserver(() => { mount(); inject(); }).observe(document.documentElement, { childList: true, subtree: true });
  const refresh = () => { const box = document.getElementById('dp-box'), D = data(); if (box && D) box.innerHTML = html(D.e.text); };

  const modal = (title, inner, fn, label, extra = '') => dnModal(`<div class="${card} w-full max-w-lg p-4"><div class="flex justify-between mb-3"><h2 class="font-bold">${title}</h2><button onclick="dnClose()" class="cursor-pointer" aria-label="關閉">×</button></div>${inner}<div class="flex justify-end gap-2 mt-3">${extra}${b(fn, label, dnPri)}</div></div>`);

  // 一起比較的字：目前的字用字塊顯示（可移除），新增的字另外用輸入框加入
  let wl = [];
  const wParse = v => String(v || '').split(/[,，、]/).map(x => x.trim()).filter(Boolean);
  const wTitle = (type, word) => type === 'compare' ? '要和 ' + esc(word) + ' 一起比較的字' : '同時綁定的單字（這些字的頁面也會顯示這一題，可不填）';
  const wBox = title => `<div class="mb-3"><p class="text-sm mb-1">${title}</p><div id="dp-chips" class="flex flex-wrap gap-2 mb-3"></div><label class="block text-xs text-slate-500 mb-1" for="dp-wnew">新增一個字（按 Enter 或逗號加入）</label><div class="flex gap-2"><input id="dp-wnew" class="${dnInp} flex-1" autocapitalize="none" placeholder="例如：revision" onkeydown="if(event.key==='Enter'){event.preventDefault();dpWAdd();}"><button onclick="dpWAdd()" class="text-sm rounded-lg px-3 py-1.5 cursor-pointer ${dnPri}">＋ 加入</button></div></div>`;
  const wDraw = () => {
    const el = document.getElementById('dp-chips'); if (!el || !draft) return;
    el.innerHTML = `<span class="text-sm rounded-lg px-3 py-1.5 ${dnPri}">${esc(draft.word)}</span>`
      + (wl.length ? wl.map((w, i) => `<span class="inline-flex items-center gap-1 text-sm rounded-lg pl-3 pr-1 py-1 ${dnLine}">${esc(w)}<button onclick="dpWDel(${i})" class="cursor-pointer px-1" aria-label="移除 ${esc(w)}">×</button></span>`).join('') : '<span class="text-xs text-slate-500 self-center">還沒有要比較的字</span>');
  };
  const wFlush = () => { // 把輸入框裡還沒按「加入」的字收進字塊
    const el = document.getElementById('dp-wnew'); if (!el || !draft) return;
    wParse(el.value).forEach(v => { if (dnKey(v) !== dnKey(draft.word) && !wl.some(w => dnKey(w) === dnKey(v))) wl.push(v); });
    el.value = '';
  };
  window.dpWAdd = () => { wFlush(); wDraw(); const el = document.getElementById('dp-wnew'); if (el) el.focus(); };
  window.dpWDel = i => { wl.splice(i, 1); wDraw(); };

  window.dpAsk = (type, keep) => {
    const D = data(); if (!D) return;
    const old = keep || {};
    draft = { type, id: old.id, word: old.word || D.e.text, w: old.w, quote: keep ? old.quote : (type === 'story' ? '' : sel.ctx) };
    let f; wl = old.w ? wParse(old.w) : [];
    if (type === 'story') f = `<label class="block text-sm mb-1" for="dp-q">風格</label><select id="dp-q" class="${dnInp}"><option>故事</option><option>演講</option><option>對話</option></select><div class="mt-3"></div>` + wBox(wTitle(type, draft.word));
    else {
      const picked = /^[A-Za-z][A-Za-z' -]{0,39}$/.test(sel.text) && dnKey(sel.text) !== dnKey(draft.word) ? sel.text : '';
      if (!old.w && type === 'compare' && picked) wl = [picked];
      f = (draft.quote ? `<p class="text-xs text-slate-500 mb-2">圈選的句子：${esc(draft.quote)}</p>` : '')
        + wBox(wTitle(type, draft.word))
        + `<div class="flex flex-wrap gap-2 mb-2">${CHIPS[type].map(c => b("document.getElementById('dp-q').value=this.textContent", c)).join('')}</div><textarea id="dp-q" rows="3" class="${dnInp}" placeholder="你的疑問">${type !== 'compare' && sel.text ? '「' + esc(sel.text) + '」' : ''}</textarea>`;
    }
    const tabs = type === 'story' ? '' : `<div class="flex gap-2 mb-3">${['grammar', 'usage', 'compare'].map(k => b(`dpTab('${k}')`, TYPE[k], k === type ? dnPri : dnLine)).join('')}</div>`;
    modal('加入疑問區', tabs + f, 'dpAdd()', '加入', type === 'story' ? '' : b('dpAdd(true)', '暫存'));
    const qEl = document.getElementById('dp-q');
    if (old.q && type !== 'story') qEl.value = old.q;
    wDraw();
  };
  window.dpTab = k => {
    wFlush(); draft.w = wl.join(', ');
    dpAsk(k, { id: draft.id, word: draft.word, quote: draft.quote, q: document.getElementById('dp-q').value, w: draft.w });
  };
  window.dpEdit = id => {
    const x = load().find(v => v.id === id);
    if (x && x.replaces) dpRewrite(x);
    else if (x) dpAsk(x.type, { id, word: x.word, quote: x.quote, q: x.q, w: (x.words || []).slice(1).join(', ') });
  };

  window.dpRw = id => { // 只重寫這一題，不動到其他題目
    const D = data(); if (!D) return;
    const r = mine(D.e.text).find(v => v.id === id);
    if (r) dpRewrite({ type: r.type, word: r.word, words: r.words, quote: r.quote, q: r.q, replaces: [r.id] });
  };

  window.dpRewrite = rec => { // 整頁重寫：新的一篇取代同分類的舊回答（舊的仍留在 word_deep.json）
    const D = data(); if (!D) return;
    const type = rec ? rec.type : filter, word = rec ? rec.word : D.e.text;
    const olds = mine(word).filter(v => v.type === type && v.a);
    const words = rec ? rec.words : [...new Set([word, ...olds.flatMap(v => v.words || [])])];
    draft = { type, word, id: rec && rec.id, replaces: rec ? rec.replaces : olds.map(v => v.id) };
    const chips = ['從頭講清楚，先給結論', '更白話，多舉例', '依情境告訴我該用哪個'];
    wl = words.filter(w => dnKey(w) !== dnKey(word));
    modal('重寫此頁：' + TYPE[type], wBox(type === 'compare' ? '目前一起比較的字（點 × 移除）' : '目前綁定的單字（點 × 移除）')
      + `<div class="flex flex-wrap gap-2 mb-2">${chips.map(c => b("document.getElementById('dp-q').value=this.textContent", c)).join('')}</div><textarea id="dp-q" rows="4" class="${dnInp}" placeholder="希望 AI 怎麼說明這一頁">${rec ? esc(rec.q) : ''}</textarea>`, 'dpAdd()', '加入', b('dpAdd(true)', '暫存'));
    wDraw();
  };

  window.dpAdd = isDraft => {
    const q = document.getElementById('dp-q').value.trim();
    wFlush();
    const other = wl.slice();
    if (!q && !(isDraft && other.length)) return dnToast('請先寫下疑問');
    if (!isDraft && draft.type === 'compare' && !other.length) return dnToast('請填要比較的字');
    const rec = { id: draft.id || dnId('dp'), type: draft.type, word: draft.word, quote: draft.quote || '', replaces: draft.replaces, words: [draft.word, ...other], q, a: null, draft: !!isDraft, t: Date.now() };
    const L = load(), i = L.findIndex(v => v.id === rec.id);
    if (i < 0) L.push(rec); else L[i] = rec;
    if (save(L)) { opened = true; filter = rec.type; sel = { text: '', ctx: '' }; dnClose(); refresh(); if (isDraft) dnToast('已暫存在深入詳解區'); }
  };

  window.dpDel = id => { if (confirm('刪除這一題？')) { save(load().filter(r => r.id !== id)); refresh(); } };

  window.dpCopy = () => {
    const D = data(); if (!D) return;
    const score = (D.x && D.x.level && D.x.level.score) || 600;
    const list = mine(D.e.text).filter(r => !r.a && !r.draft).map(r => ({ id: r.id, word: r.word, type: r.type, words: r.words, quote: r.quote, q: r.q, replaces: r.replaces, old: r.replaces && FILE.filter(v => r.replaces.includes(v.id)).map(v => ({ q: v.q, text: v.a.text, examples: v.a.examples, en: v.a.en })) }));
    const d = new Date(), stamp = [d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()].map(n => String(n).padStart(2, '0')).join('');
    auCopy(`你是 TOEIC 英語老師。程度約 ${score} 分，中文用繁體。請逐題回答下面的項目。
- type 是 grammar（文法）、usage（意思／用法）、compare（單字比較）：text 先直接回答，再說判斷方法；examples 給 2–4 句（8–15 字、商務情境），錯誤示範加 "ok": false。我的前提如果錯了要直接指正；不是絕對規則就說明是「多半如此」。
- type 是 story（q 是風格）：en 寫 80–120 字，word 出現 3–4 次，只挑 2–3 個常見用法；zh 放中文翻譯。
- 題目有 replaces 時是「整頁重寫」：q 是我希望的說明方式。參考 old，但從頭寫成一篇完整、有條理的新說明（words 裡每個字都要講到，修正 old 的錯誤），examples 可給 4–8 句。replaces 照抄，old 不要輸出。
- words 是這一題綁定的單字（第一個是主字），這些字的詳解頁也會顯示這一題；請讓 words 裡每個字都有被講到（grammar／usage 只講和這題有關的部分；story 的 en 讓每個字至少出現 1 次，主字 3–4 次）。各題互不相干，不要把別題的內容寫進來。
- text 請分段：用「一、二、三、」當小標題，條列用「- 」或「1. 」開頭，單字放在冒號前（例如「- addition：…」），段落之間空一行。修正了 old 哪些地方只在聊天回覆說明，不要寫進 text。
【輸出】請產生可下載的 JSON 檔案，檔名 ${D.e.text.replace(/[^A-Za-z0-9]+/g, '_')}_${stamp}_deep.json（UTF-8、純 JSON）。同時在聊天裡用繁體中文條列主要內容（每題結論與重點例句，不要貼出整份 JSON）。無法產生檔案時才附 json 程式碼區塊。
格式：{"items":[{"id":"","word":"","type":"","words":[],"quote":"","q":"","replaces":[],"text":"","examples":[{"en":"","zh":""}],"en":"","zh":""}]}
id、word、type、words、quote、q 照抄下面的題目；用不到的回答欄位省略。

${JSON.stringify(list, null, 2)}`);
    dnToast('已複製，AI 給的 JSON 用 json_merge.py 合併');
  };
})();
