/* deep.js — 深入詳解（試用版）。載入順序：放在 groups.js 之後、daily.js 之前。
   資料：localStorage toeicDeepV1，一題一筆 { id, word, type, quote, words, q, a, t } */
(() => {
  const KEY = 'toeicDeepV1';
  const TYPE = { grammar: '文法', usage: '意思／用法', compare: '單字比較', story: '印象短文' };
  const CHIPS = { grammar: ['這裡為什麼用這個介系詞？', '這個字在這句是什麼詞性？', '為什麼用 the／a？', '為什麼用這個時態？'], usage: ['這是什麼意思？', '這裡為什麼這樣用？', '幫我拆解這一句', '還有哪些常見用法？'], compare: ['什麼時候用哪一個？', '能不能互換？', '搭配差在哪？'] };
  let sel = { text: '', ctx: '' }, draft = null, FILE = []; // FILE＝word_deep.json（json_merge_合併JSON.py 合併出來的回答）
  async function pull() {
    try {
      const res = await fetch('word_deep.json', { cache: 'no-cache' }); if (!res.ok) return;
      const j = await res.json(); if (!Array.isArray(j.items)) return;
      FILE = j.items.map(v => ({ id: v.id, word: v.word, type: v.type, words: v.words || [], quote: v.quote, q: v.q, replaces: v.replaces, a: v, file: true }));
      const ids = new Set(FILE.map(v => v.id)), L = load(), rest = L.filter(v => !ids.has(v.id));
      if (rest.length !== L.length) save(rest); // 已有答案的待辦自動結案
      refresh();
      if (cur.view === 'bank' && DN.bk.tab === 'deep') render(); // 單字總覽先畫好、資料才到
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
    const wrap = document.createElement('div');
    const dk = document.documentElement.classList.contains('dark'); // 行內樣式：不依賴 Tailwind 有沒有編進這些 class
    wrap.id = 'dp-add'; wrap.className = 'basis-full flex flex-wrap items-center gap-1';
    Object.assign(wrap.style, { marginTop: '6px', padding: '4px 6px', borderRadius: '8px', border: '1px dashed ' + (dk ? '#a16207' : '#fbbf24'), background: dk ? 'rgba(120,53,15,.25)' : '#fffbeb' }); // 和上面的入庫列分開：虛線框＋淡琥珀底
    wrap.innerHTML = '<span style="font-size:0.6875rem;color:' + (dk ? '#fcd34d' : '#b45309') + ';font-weight:600">🔗 加到深入詳解</span>';
    const n = basket().words.length;
    [['grammar', '＋ 文法'], ['usage', '＋ 意思／用法'], ['compare', '＋ 單字比較' + (n ? '（' + n + '）' : '')], ['story', '＋ 印象短文']].forEach(([type, label]) => {
      const c = document.createElement('button');
      if (type === 'compare') c.id = 'dp-cmp';
      c.textContent = label;
      c.className = 'rounded-md cursor-pointer border border-amber-400 text-amber-700 dark:text-amber-300';
      Object.assign(c.style, { fontSize: '0.75rem', padding: '2px 7px', lineHeight: '1.4' }); // 比入庫列的按鈕小一級
      c.onmousedown = e => e.preventDefault();
      c.onclick = type === 'compare' ? cmpAdd : () => askSel(type);
      wrap.appendChild(c);
    });
    row.appendChild(wrap);
  }
  function askSel(type) {
    const D = data(); if (!D || !DN.sel) return;
    sel = { text: DN.sel.raw || DN.sel.text, ctx: DN.sel.ctx || sel.ctx };
    DN.sel = null; dnBar();
    if (type !== 'story') return dpAsk(type);
    const w = /^[A-Za-z][A-Za-z' -]{0,39}$/.test(sel.text) && kk(sel.text) !== kk(D.e.text) ? sel.text : ''; // 短文：圈到的字一起綁定
    dpAsk('story', { word: D.e.text, w, quote: '' });
  }

  /* 比較籃：圈選的字先收在這裡（存在 localStorage，換頁、重新整理都還在），收齊再一次開比較頁 */
  const BKEY = KEY + '-basket';
  const basket = () => { try { const x = JSON.parse(localStorage.getItem(BKEY)); if (x && Array.isArray(x.words)) return x; } catch (e) {} return { word: '', words: [] }; };
  const keepB = x => { try { if (x.words.length) localStorage.setItem(BKEY, JSON.stringify(x)); else localStorage.removeItem(BKEY); } catch (e) { dnToast('儲存失敗'); } tray(); };
  function cmpAdd() {
    const D = data(); if (!D || !DN.sel) return;
    let t = (DN.sel.raw || DN.sel.text).trim();
    if (!/^[A-Za-z][A-Za-z' -]{0,39}$/.test(t)) return dnToast('比較籃只收單字或短片語');
    t = t.replace(/^[A-Z](?=[a-z' -]*$)/, ch => ch.toLowerCase()); // 句首大寫改回小寫（Edit → edit）
    const B = basket(); if (!B.words.length) B.word = D.e.text; // 第一次加入時的那一頁＝主字
    if (kk(t) === kk(B.word) || B.words.some(w => kk(w) === kk(t))) return dnToast('這個字已經在比較裡了');
    B.words.push(t); keepB(B); dnSelClear(); dnToast('已加入比較：' + t + '（共 ' + B.words.length + ' 個）');
  }
  function tray() {
    let el = document.getElementById('dp-tray');
    const B = basket(), box = document.getElementById('dp-box'), bar = document.getElementById('dn-bar');
    const show = B.words.length && box && box.getClientRects().length && !(bar && bar.style.display !== 'none'); // 圈選列出現時先讓位
    if (!show) { if (el && el.style.display !== 'none') el.style.display = 'none'; return; }
    if (!el) {
      el = document.createElement('div'); el.id = 'dp-tray';
      el.className = 'fixed inset-x-2 md:inset-x-auto md:left-1/2 md:-translate-x-1/2 md:w-[30rem] rounded-xl border border-emerald-400 bg-white dark:bg-slate-900 shadow-xl p-2.5';
      Object.assign(el.style, { position: 'fixed', zIndex: '40', bottom: 'calc(4.5rem + env(safe-area-inset-bottom, 0px))' });
      document.body.appendChild(el);
    }
    const key = JSON.stringify(B);
    if (el.dataset.k !== key) { // 內容有變才重畫，避免 MutationObserver 一直觸發自己
      el.dataset.k = key;
      el.innerHTML = `<p class="text-xs text-slate-500 mb-1.5">比較籃（主字：${esc(B.word)}）</p><div class="flex flex-wrap items-center gap-1.5">`
        + B.words.map((w, i) => `<span class="inline-flex items-center gap-1 text-sm rounded-lg pl-3 pr-1 py-1 ${dnLine}">${esc(w)}<button onclick="dpBDel(${i})" class="cursor-pointer px-1" aria-label="移除 ${esc(w)}">×</button></span>`).join('')
        + `<span class="ml-auto flex gap-1.5">${b('dpBClear()', '清空')}${b('dpBOpen()', '開比較頁', dnPri)}</span></div>`;
    }
    if (el.style.display === 'none') el.style.display = '';
  }
  window.dpBDel = i => { const B = basket(); B.words.splice(i, 1); keepB(B); };
  window.dpBClear = () => { if (confirm('清空比較籃？')) keepB({ word: '', words: [] }); };
  window.dpBOpen = () => { const B = basket(); if (B.words.length) dpAsk('compare', { word: B.word, w: B.words.join(', '), quote: '' }); };
  new MutationObserver(tray).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'hidden'] });

  /* 🔊：詳解頁上已經有同一個字／同一句的 🔊 → 照抄它的播放設定（同一個 mp3）；沒有 → 單字查共用發音庫 words/，再沒有就機器發音。
     一律走 vplay，pron.js 的 🎙 與錄音保護才會一起生效。aria-label 刻意不用「發音」，避免被音檔修復清單當成詳解的音檔格。 */
  // 一行「- 單字：English phrase（中文）、English phrase（中文）。」→ 搭配字塊（整行都符合才算，其他條列不受影響）
  const CPH = /([A-Za-z][\x20-\x7E’‘“”]*?)（([^）]*)）/g;
  const parseColl = raw => {
    const m = /^-\s+([A-Za-z][A-Za-z' -]*)：(.+)$/.exec(raw);
    if (!m) return null;
    const items = [...m[2].matchAll(CPH)].map(x => [x[1].trim(), x[2].trim()]);
    if (!items.length || m[2].replace(CPH, '').replace(/[、，,\s。]/g, '')) return null;
    return { word: m[1].trim(), items };
  };
  const EGL = /^([A-Za-z][\x20-\x7E’‘“”]*?[.!?])（(.*)）$/; // 一行「English sentence.（中文）」＝說明裡的例句
  const norm = t => String(t || '').toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim().replace(/^["']+|[.!?。"']+$/g, '');
  const source = text => { const k = norm(text); return [...document.querySelectorAll('#detail-text button[onclick^="vplay("]')].find(el => !el.closest('#dp-box') && norm(el.dataset.w) === k); };
  const spk = (text, isWord) => {
    const s = source(text);
    const oc = s ? s.getAttribute('onclick') : `vplay('', this.dataset.t, '${isWord ? '_kw0' : '_ctx'}', this.dataset.w)`;
    return `<button onclick="${esc(oc)}" data-t="${esc(s ? s.dataset.t : 'deep')}" data-w="${esc(s ? s.dataset.w : text)}" aria-label="播放" class="indent-0 shrink-0 text-xs text-slate-400 hover:text-indigo-600 cursor-pointer">🔊</button>`;
  };

  /* 搭配字塊：刻意不用 <button> 也不把 onclick 寫成 vplay(…)，避免被全站「播放鈕」樣式（圓形圖示）與 pron.js（自動加 🎙）改掉外觀。
     發音規則和詳解的「搭配片語」(_cp) 完全相同：共用單字庫 words/{slug}.mp3（詳解已經錄過的直接沿用）→ 沒有就機器發音；缺的由 auto_speech_產生語音mp3.py 補錄到同一個位置。 */
  const collChip = (en, zh) => `<span role="button" tabindex="0" onclick="dpSay(this)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();dpSay(this)}" data-w="${esc(en)}" aria-label="播放" class="dp-coll indent-0 inline-flex items-baseline gap-1.5 rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-1.5 mr-2 mb-2 text-base leading-snug cursor-pointer hover:border-indigo-400"><span>${esc(en)}</span><span class="text-sm text-slate-500">${esc(zh)}</span></span>`;
  window.dpSay = el => { try { vplay('', 'deep', '_cp0', el.dataset.w); } catch (e) {} };

  /* 🔧 音檔修復用：這個字的深入詳解會念到的每一項（規則與畫面上的 🔊、auto_speech_產生語音mp3.py 的 deep_jobs 一致）。
     回傳 { slots: 和 dnAuSlots 同格式, used: 全部深入詳解用到的句子檔名 } */
  const speakables = r => {
    const a = r.a || {}, out = [];
    (r.words && r.words.length ? r.words : [r.word]).filter(Boolean).forEach(w => out.push({ text: w, isWord: true, label: '單字' }));
    String(a.text || '').split('\n').forEach(l => { const m = /^(?:-|\d+\.)\s+([^：]{1,30})：/.exec(l.trim()); if (m && /^[A-Za-z][A-Za-z' -]*$/.test(m[1].trim())) out.push({ text: m[1].trim(), isWord: true, label: '條列單字' }); });
    String(a.text || '').split('\n').forEach(l => { const c = parseColl(l.trim()); if (c) c.items.forEach(([en]) => out.push({ text: en, isWord: true, label: '搭配' })); });
    String(a.text || '').split('\n').forEach(l => { const m = EGL.exec(l.trim()); if (m) out.push({ text: m[1].trim(), label: '說明裡的例句' }); });
    (Array.isArray(a.examples) ? a.examples : []).forEach((x, i) => { if (x && x.en && x.ok !== false) out.push({ text: x.en, label: '例句 #' + (i + 1) }); });
    if (a.en) out.push({ text: a.en, label: '短文' });
    return out;
  };
  /* 語音練習的中文翻譯：深入詳解裡成對的英中（例句、說明裡的例句、搭配、短文）。pron.js 的 prZhOf 查不到時才來這裡找 */
  window.dpZhOf = text => {
    const want = prNorm(text); if (!want) return '';
    const cut = (t, re) => String(t || '').split(re).map(x => x.trim()).filter(Boolean);
    for (const r of FILE.concat(load())) {
      const a = r.a; if (!a) continue;
      const pairs = (Array.isArray(a.examples) ? a.examples : []).filter(x => x && x.ok !== false).map(x => [x.en, x.zh]);
      String(a.text || '').split('\n').forEach(l => {
        const m = EGL.exec(l.trim()); if (m) pairs.push([m[1], m[2]]);
        const c = parseColl(l.trim()); if (c) pairs.push(...c.items);
      });
      if (a.en && a.zh) {
        pairs.push([a.en, a.zh]);
        const es = cut(a.en, /(?<=[.!?])\s+|\n+/), zs = cut(a.zh, /(?<=[。！？][」”]?)\s*|\n+/);
        if (es.length === zs.length) es.forEach((e, i) => pairs.push([e, zs[i]])); // 句數相同才逐句對照
      }
      const hit = pairs.find(([en, zh]) => zh && prNorm(en) === want);
      if (hit) return String(hit[1]).trim();
    }
    return '';
  };

  /* 綜合測驗：把深入詳解附的練習題（a.quiz）轉成 quiz_items 格式。keys＝這一篇的單字（qzKey 後的 Set）；綁定的任一個字在這篇就收 */
  window.dpPull = pull;
  window.dpWordRecs = word => mine(word).filter(r => r.a).map(r => ({ id: r.id, type: r.type, q: r.q, words: [r.word, ...(r.words || [])].filter(Boolean), text: String(r.a.text || ''), examples: Array.isArray(r.a.examples) ? r.a.examples : [], quiz: Array.isArray(r.a.quiz) ? r.a.quiz : [] })); // 提示詞用：這個字的深入詳解（已被取代的不列）
  window.dpSig = () => FILE.length + ':' + FILE.reduce((n, v) => n + (v.a && Array.isArray(v.a.quiz) ? v.a.quiz.length : 0), 0) + ':' + load().length; // 小測驗題池快取的簽章（深入詳解的題數變了就重建）
  window.dpQuizItems = (aid, keys) => {
    const all = FILE.concat(load().filter(v => !FILE.some(f => f.id === v.id)));
    const gone = new Set(all.flatMap(v => v.replaces && v.a ? v.replaces : [])), out = [];
    all.forEach(r => {
      if (!r.a || gone.has(r.id) || !Array.isArray(r.a.quiz)) return;
      const w = [r.word, ...(r.words || [])].find(v => v && keys.has(qzKey(v))); if (!w) return;
      r.a.quiz.forEach((x, i) => {
        if (!x || !x.q || !Array.isArray(x.options) || x.options.length < 2) return;
        const ans = typeof x.answer === 'number' ? x.answer : 'ABCDEF'.indexOf(String(x.answer || '').trim().toUpperCase()[0]);
        const why = String(x.why || '');
        out.push({ id: `deep-${r.id}-${i + 1}`, org: 'deep', a: aid, w, kind: '深入詳解', stem: String(x.q), opts: x.options, ans, why,
          fixed: /[(（][A-F][)）]|選項\s*[A-F]/.test(why) }); // 解析有提到代號就不打亂選項
      });
    });
    return out;
  };

  window.dpAudioSlots = () => {
    const D = data(); if (!D) return { slots: [], used: new Set() };
    const slots = [], seen = new Set();
    mine(D.e.text).filter(r => r.a).forEach(r => speakables(r).forEach(o => {
      const s = source(o.text);
      let wf = '', nf = '';
      if (s) {
        const m = /this\.dataset\.(\w),\s*'([^']*)'/.exec(s.getAttribute('onclick') || '') || [];
        ({ wf, nf } = dnAuFiles(m[1] === 'w' ? s.dataset.w : s.dataset.t, m[2], s.dataset.w));
      } else if (o.isWord) wf = dnSlug(o.text) + '.mp3';
      else nf = dnSentFile(o.text) || dnSlug(o.text) + '.mp3'; // 新檔名優先
      const inW = !!(wf && VW.files && VW.files.has(wf)), inV = !!(nf && VA.files && VA.files.has(nf));
      const useW = inW || (!inV && !!wf), name = useW ? wf : nf, dir = useW ? 'audio/daily/words/' : 'audio/daily/vocab/';
      if (seen.has(dir + name)) return;
      seen.add(dir + name);
      slots.push({ label: o.label, text: s ? s.dataset.w : o.text, dir, name: !(inW || inV) && !useW && !s ? dnNewName(o.text, r.words && r.words.length ? r.words : [r.word]) : name, has: inW || inV, clip: !useW && !!dnClip(s ? s.dataset.w : o.text, '_ctx'), tag: !(inW || inV) ? (!useW && dnClip(s ? s.dataset.w : o.text, '_ctx') ? '🔊 播文章 mp3（不用補錄）' : '無 mp3') : s ? '沿用詳解音檔' : inW ? '共用單字庫' : '深入詳解例句' });
    }));
    const all = FILE.concat(load()), gone = new Set(all.flatMap(v => v.replaces && v.a ? v.replaces : []));
    const used = new Set(all.filter(r => r.a && !gone.has(r.id)).flatMap(speakables).filter(o => !o.isWord).map(o => dnSentFile(o.text) || dnSlug(o.text) + '.mp3'));
    return { slots, used };
  };

  /* 關鍵單字標示：標出這一題綁定的字（主字＋一起比較的字）以及它的變化形，例如 exhibit → exhibits／exhibition。
     只改「標籤外的文字」，不會動到 🔊 的 data-w 等屬性。 */
  // 一個字的各種變化形：defer → deferred／deferring、postpone → postponing、apply → applied
  const kwForms = (w, long) => {
    const out = [w + (long ? '[a-z]*' : '(?:s|es|ed|ing|d|er)?')];
    if (/e$/i.test(w)) out.push(w.slice(0, -1) + (long ? '(?:ing|ion|ions|ation|ations|able)' : 'ing'));
    if (/[^aeiou]y$/i.test(w)) out.push(w.slice(0, -1) + '(?:ies|ied|ier|iest)');
    if (/[^aeiou][aeiou][^aeiouwxy]$/i.test(w) || /^[aeiou][^aeiouwxy]$/i.test(w) || /qu[aeiou][^aeiouwxy]$/i.test(w)) out.push(w + w.slice(-1) + '(?:ed|ing|er)');
    return '(?:' + out.join('|') + ')';
  };
  const kwRe = ws => {
    const ps = [...new Set(ws.map(w => String(w || '').trim()).filter(w => /^[A-Za-z][A-Za-z' -]*$/.test(w)))].sort((a, b) => b.length - a.length)
      .map(w => {
        const t = w.split(/\s+/);
        if (t.length === 1) return kwForms(w, w.length >= 6 && !w.includes('-'));
        // 片語：第一個字或最後一個字可以變化（puts off、putting off、business trips）；中間可夾代名詞（put it off）
        const last = t.length - 1, gap = t.length === 2 && /^(off|on|up|out|down|back|over|away|in)$/i.test(t[1]) ? '(?: (?:it|them|him|her|us|me|you))?' : '';
        return kwForms(t[0]) + gap + ' ' + t.slice(1, last).map(x => x + ' ').join('') + kwForms(t[last]);
      });
    return ps.length ? new RegExp('\\b(' + ps.join('|') + ')\\b', 'gi') : null;
  };
  const mark = (html, re) => !re ? html : html.split(/(<[^>]+>)/).map(p => p[0] === '<' ? p : p.replace(re, '<mark class="dp-kw">$1</mark>')).join('');

  // 把 text 依行首符號排版：一、／【標題】→ 小標題；- 或 1. → 條列（冒號前加粗）；空行 → 間距
  const fmt = (s, re) => String(s).split('\n').map(raw => {
    raw = raw.trim(); const l = esc(raw);
    if (!l) return '<div class="dp-gap"></div>';
    // 「English sentence.（中文）」→ 英文前加 🔊；和下方「例句」是同一句時，播放設定與 mp3 都沿用，不另外錄
    const eg = EGL.exec(raw);
    // 和單字條列行同一個 class、同樣寬度的（看不見的）「• 」，讓 🔊 與單字條列的 🔊 左右對齊
    if (eg) return `<p class="dp-li"><span style="visibility:hidden" aria-hidden="true">• </span>${spk(eg[1].trim())} ${esc(eg[1].trim())}（${esc(eg[2])}）</p>`;
    if (/^[一二三四五六七八九十]+、/.test(l) || /^【[^】]*】$/.test(l))
      return `<h4 class="dp-h">${l}</h4>`;
    const co = parseColl(raw);
    if (co) return `<p class="dp-li">• ${spk(co.word, true)} <b>${esc(co.word)}</b>：<span class="block indent-0 mt-1">${co.items.map(([en, zh]) => collChip(en, zh)).join('')}</span></p>`;
    if (/^(-|\d+\.)\s/.test(l))
      return `<p class="dp-li">${l.replace(/^-\s/, '• ').replace(/^((?:•|\d+\.)\s*)([^：]{1,30})：/, (m, mark, term) => {
        const w = term.replace(/&#0?39;|&#x27;|&apos;/g, "'").trim(); // 冒號前是英文單字／片語才加 🔊
        return mark + (/^[A-Za-z][A-Za-z' -]*$/.test(w) ? spk(w, true) + ' ' : '') + `<b>${term}</b>：`;
      })}</p>`;
    return `<p class="dp-p">${l.replace(/^(【[^】]*】)/, '<b>$1</b>')}</p>`;
  }).map(h => mark(h, re)).join('');

  /* 練習題：a.quiz = [{ q, options:[…], answer:正確選項索引（0 起算，也可寫 "B"）, why }]，顯示在說明（text）之後 */
  const qz = a => {
    if (!Array.isArray(a.quiz) || !a.quiz.length) return '';
    const L = 'ABCDEF';
    return `<div class="dp-quiz mt-2 mb-3">${a.quiz.map((x, i) => {
      const opts = Array.isArray(x.options) ? x.options : [];
      const ans = typeof x.answer === 'number' ? x.answer : L.indexOf(String(x.answer || '').trim().toUpperCase()[0]);
      return `<div class="dp-qz mb-3" data-ans="${ans}" data-why="${esc(x.why || '')}"><p class="dp-p">${i + 1}. ${esc(x.q || '')}</p><div class="flex flex-col gap-1.5 mt-1">${opts.map((o, j) => `<button type="button" onclick="dpQz(this,${j})" class="dp-qo text-left text-sm rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-1.5 cursor-pointer">(${L[j]}) ${esc(o)}</button>`).join('')}</div><p class="dp-qr hidden text-sm mt-1.5"></p></div>`;
    }).join('')}<button type="button" onclick="dpQzReset()" class="text-xs underline cursor-pointer text-slate-500">重做這組練習</button></div>`;
  };
  window.dpQz = (btn, j) => {
    const box = btn.closest('.dp-qz'); if (!box || box.dataset.done) return;
    box.dataset.done = '1';
    const ans = +box.dataset.ans;
    [...box.querySelectorAll('.dp-qo')].forEach((el, k) => {
      el.disabled = true; el.classList.remove('cursor-pointer');
      if (k === ans) el.classList.add('border-emerald-500', 'bg-emerald-50', 'dark:bg-emerald-950', 'text-emerald-800', 'dark:text-emerald-200');
      else if (k === j) el.classList.add('border-red-400', 'bg-red-50', 'dark:bg-red-950', 'text-red-700', 'dark:text-red-300');
    });
    const r = box.querySelector('.dp-qr'); r.classList.remove('hidden');
    r.textContent = (j === ans ? '✓ 答對了。' : '✗ 答錯了，正確答案是 (' + 'ABCDEF'[ans] + ')。') + (box.dataset.why ? ' ' + box.dataset.why : '');
  };
  window.dpQzReset = () => refresh();

  // 標題由 AI 寫（a.title）。r.q 是「問 AI 的問題」，不拿來當標題；還沒回答時另外標成「問 AI：…」。後半是 AI 沒寫標題時的備用
  const headOf = r => (r.a && String(r.a.title || '').trim()) || (r.type === 'compare' ? r.words.join(' / ') + ' 的差別' : r.word + ' 的' + TYPE[r.type]);

  function item(r, word) {
    const re = kwRe([word, r.word, ...(r.words || [])]);
    // 圈選的句子只在「不是單純圈了某個綁定單字」、也沒有重複出現在問題裡時才顯示（否則和標題、字詞膠囊重複）
    const qn = norm(r.quote), showQuote = !!qn && ![word, r.word, ...(r.words || [])].some(w => norm(w) === qn) && !norm(r.q).includes(qn);
    const a = r.a, head = headOf(r);
    let body = `<p class="dp-meta" style="white-space:pre-line"><b>問 AI：</b>${esc(r.q || '（還沒寫問題）')}</p><p class="dp-pending">${r.draft ? '草稿' : '待回答（標題會由 AI 依回答內容來寫）'}　<button onclick="dpEdit('${esc(r.id)}')" class="underline cursor-pointer">${r.draft ? '繼續寫' : '編輯'}</button></p>`;
    if (a) {
      const hi = s => mark(esc(s), re);
      body = (a.text ? `<div class="dp-text">${fmt(a.text, re)}</div>` : '') + qz(a)
        + (a.en ? `<div class="dp-story"><p class="whitespace-pre-line">${spk(a.en)} ${hi(a.en)}</p></div>` : '')
        + (a.zh ? `<details class="dp-zh"><summary>中文翻譯</summary><p class="whitespace-pre-line">${esc(a.zh)}</p></details>` : '')
        + (Array.isArray(a.examples) && a.examples.length ? `<div class="dp-exs"><p class="dp-exs-t">例句</p>${a.examples.map(x => `<div class="dp-ex${x.ok === false ? ' dp-bad' : ''}">${x.ok === false ? '<span class="dp-x" title="錯誤示範" aria-label="錯誤示範">✗</span>' : spk(x.en || '')}<div><p class="dp-en">${hi(x.en || '')}</p><p class="dp-zh-s">${esc(x.zh || '')}</p></div></div>`).join('')}</div>` : '');
    }
    const words = [...new Set((r.words && r.words.length ? r.words : [r.word]).filter(Boolean))];
    const ipaMap = (r.a && r.a.ipa && typeof r.a.ipa === 'object') ? r.a.ipa : {}, ipaOf = w => { const k = Object.keys(ipaMap).find(x => kk(x) === kk(w)); return k ? String(ipaMap[k]) : ''; }; // 選填：a.ipa = { 單字: '/音標/' }，顯示在單字膠囊裡
    body = `<div class="dp-words">${words.map(w => `<span class="dp-word">${spk(w, true)}<b>${esc(w)}</b>${ipaOf(w) ? `<span class="dp-ipa" style="font-weight:400;font-size:0.8rem;opacity:.75;margin-left:.1rem">${esc(ipaOf(w))}</span>` : ''}</span>`).join('')}</div>` + body;
    return `<li class="dp-item dp-t-${r.type}"><div class="dp-head"><span class="dp-chip">${TYPE[r.type]}</span><h4 class="dp-q">${esc(head)}</h4>${r.file ? `<button onclick="dpRw('${esc(r.id)}')" class="dp-act">✎ 重寫</button>` : `<button onclick="dpDel('${esc(r.id)}')" class="dp-act" aria-label="刪除">×</button>`}</div>${showQuote ? `<blockquote class="dp-quote">${esc(r.quote)}</blockquote>` : ''}${kk(r.word) !== kk(word) ? `<p class="dp-meta dp-shared">與「${esc(r.word)}」頁共用同一份深入詳解</p>` : ''}${r.type !== 'compare' && (r.words || []).length > 1 ? `<p class="dp-meta">綁定單字：${esc(r.words.join(' / '))}</p>` : ''}${body}</li>`;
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
  /* 單字總覽的「深入詳解」分頁用（notes.js dnDeepWords）：目前有效（已回答、沒被重寫取代）的每一篇 */
  window.dpAll = () => {
    const gone = new Set(FILE.flatMap(v => v.replaces || []));
    return FILE.filter(r => r.a && !gone.has(r.id)).map(r => ({ id: r.id, type: r.type, kind: TYPE[r.type] || '', title: headOf(r), word: r.word, words: [...new Map([r.word, ...(r.words || [])].filter(Boolean).map(w => [kk(w), w])).values()] }));
  };
  window.dpOpenAt = (text, id) => { // 開這個字的詳解頁，展開深入詳解並切到指定那一篇
    const rec = window.dpAll().find(r => r.id === id); if (!rec) return;
    const to = [text, ...rec.words].find(w => dnStudyTarget(w)); // 這個字自己沒有詳解頁時，改開同一篇裡有詳解頁的字
    if (!to) { dnToast('這幾個字都還沒有詳解頁'); return; }
    opened = true; filter = 'all'; cmpPick[kk(to)] = id;
    dnStudyTarget(to)();
    if (kk(to) !== kk(text)) dnToast(`「${text}」還沒有自己的詳解，先開「${to}」的頁面`);
    setTimeout(() => { const el = document.getElementById('dp-box'); if (el) el.scrollIntoView({ block: 'start' }); }, 60);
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
    return `<details ${opened ? 'open' : ''} ontoggle="dpToggle(this.open)"><summary class="dp-sum"><span class="dp-ico" aria-hidden="true"></span><span class="dp-sum-main"><span class="dp-sum-t">深入詳解</span><span class="dp-sum-s">這個字的文法、用法、比較與短文</span></span>${L.length ? `<span class="dp-count">${L.length}</span>` : ''}${wait ? `<span class="dp-wait">待回答 ${wait}</span>` : ''}<span class="dp-chev" aria-hidden="true"></span></summary><div class="dp-inner"><div class="flex flex-wrap gap-2 mt-3" role="tablist">${tabs}</div>
      <ul>${listHtml(shown, word)}</ul>${shown.length ? '' : '<p class="text-xs text-slate-500 mt-3">這一類還沒有內容。</p>'}
      <div class="dp-foot"><div class="flex flex-wrap gap-2">${add}${rewrite}${b('dpSuggest()', sugLabel(filter)) + b('dpSugHelp()', '❔ 建議範圍')}</div>
      <p class="text-xs text-slate-500 mt-2">在詳解裡圈選單字、片語或句子，再按底部的「＋ 文法／意思／用法／單字比較／印象短文」。</p>
      <div class="flex flex-wrap gap-2 mt-3">${wait ? b('dpCopy()', `複製提示詞（${wait}）`, dnPri) : ''}${L.some(r => r.a) ? b('dpDl()', '⬇ 下載目前深入詳解（JSON）') : ''}</div>${L.some(r => r.a) ? '<p class="text-xs text-slate-500 mt-2">下載的 JSON 已附上給 AI 的修改指示：把它和你的修改要求一起交給 AI，AI 回傳的 JSON 再用 json_merge_合併JSON.py 合併。</p>' : ''}</div></div></details>`;
  }

  function mount() {
    const root = document.getElementById('detail-text'); if (!root) return;
    const D = data(); if (!D || D.e.type === 'sentence') return;
    let box = document.getElementById('dp-box');
    const quiz = [...document.querySelectorAll('h2,h3,summary,button')].find(h => /小測驗/.test(h.textContent) && !h.closest('#dp-box'));
    let q = quiz; // 找出小測驗整個區塊
    while (q && q.parentElement && q.parentElement !== root && q.parentElement !== root.parentElement) q = q.parentElement;
    const fresh = !box;
    if (fresh) { box = document.createElement('section'); box.id = 'dp-box'; box.className = 'mb-3 mt-3'; box.innerHTML = html(D.e.text); }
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
    if (save(L)) { if (rec.type === 'compare') { cmpPick[kk(rec.word)] = rec.id; if (kk(basket().word) === kk(rec.word)) keepB({ word: '', words: [] }); } opened = true; filter = rec.type; sel = { text: '', ctx: '' }; dnClose(); refresh(); if (isDraft) dnToast('已暫存在深入詳解區'); }
  };

  window.dpDel = id => { if (confirm('刪除這一題？')) { save(load().filter(r => r.id !== id)); refresh(); } };

  /* ⬇ 下載目前深入詳解：把這個字頁面上「已經有回答」的每一題（含和別的字共用的）匯出成一個 JSON，檔案裡附給 AI 的修改指示。
     格式沿用「整頁重寫」：每題一筆新 id＋replaces＝[舊 id]，old＝目前內容 → AI 照樣回 {"items":[…]}，json_merge_合併JSON.py 合併後新的取代舊的（舊的仍留在 word_deep.json），和 dpCopy 的流程一致。 */
  window.dpDl = () => {
    const D = data(); if (!D) return;
    const word = D.e.text, L = mine(word).filter(r => r.a);
    if (!L.length) return dnToast('這個字還沒有已回答的深入詳解');
    const META = ['id', 'word', 'type', 'words', 'quote', 'q', 'replaces', 'file', 't', 'draft'];
    const items = L.map(r => {
      const old = {}; Object.keys(r.a).forEach(k => { if (!META.includes(k) && r.a[k] != null && r.a[k] !== '') old[k] = r.a[k]; });
      return { id: dnId('dp'), word: r.word, type: r.type, words: r.words && r.words.length ? r.words : [r.word], quote: r.quote || '', q: r.q || '', replaces: [r.id], old };
    });
    const d = new Date(), stamp = [d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()].map(n => String(n).padStart(2, '0')).join('');
    const slug = word.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'word';
    const out = {
      給AI的指示: [
        `這是「${word}」目前的深入詳解（每題的 old 是現有內容）。請照我在聊天裡提的修改要求，修改後輸出新的 JSON。`,
        '沒被要求修改的題目：old 的內容原樣照抄到新題，不要省略、不要改字（句子改一個字，🔊 音檔就要重錄）；有要求的題目才改，而且只改被要求的部分，其餘照抄。',
        '輸出請產生可下載的純 JSON 檔（UTF-8），檔名 ' + slug + '_' + stamp + '_deep.json；同時在聊天裡用繁體中文條列「每題改了什麼」，不要貼整份 JSON。無法產生檔案時才附 json 程式碼區塊。',
        '輸出格式：{"items":[{"id":"","word":"","type":"","words":[],"quote":"","q":"","replaces":[],"title":"","text":"","examples":[{"en":"","zh":""}],"quiz":[],"en":"","zh":""}]}。id、word、type、words、quote、q、replaces 照抄；old 不要輸出；用不到的回答欄位省略。',
        '每題都必填 title（沒有就無法合併）：繁體中文短標題（20 字以內），依回答的重點來寫，看標題就知道關鍵差別。q 是我問的問題，不是標題，不要照抄或改寫 q，也不要寫「兩個字的差別」這種通用標題。old 已有 title 就照抄（除非我要求改）；old 沒有 title 的請補寫，這不算改動內容。',
        'type：grammar 文法、usage 意思／用法、compare 單字比較、story 印象短文（story 用 en 放短文、zh 放中文翻譯，沒有 text）。',
        '說明裡的例句：單獨一行寫成「English sentence.（中文）」（英文句句尾要有標點，中文放全形括號），同一句也要放進 examples（錯誤示範加 "ok": false）。詞性一律用縮寫 n.、v.、adj.、adv.。',
        'text 請分段：用「一、二、三、」當小標題，條列用「- 」或「1. 」開頭，單字放在冒號前，段落之間空一行。compare 的 text 依序是：一、總表（每個字一行「- 單字：詞性縮寫 意思。畫面：…」，下一行放一句例句）；二、判斷方法；三、常考搭配（每個字一行「- 單字：English phrase（中文）、English phrase（中文）」）；四、最容易混的地方；五、練習（只放小標題與一句說明，題目放 quiz）。',
        'quiz 陣列，每題 {"q":"含 ____ 的句子","options":[4 個選項],"answer":正確選項索引（0 起算）,"why":"一行理由"}；答案和理由只放在 quiz，不要寫進 text。',
        '程度約 ' + (((D.x && D.x.level && D.x.level.score) || 600)) + ' 分，中文用繁體；例句 8–15 字、商務情境；我的前提如果錯了要直接指正；不是絕對規則就說明是「多半如此」。'
      ],
      word, 匯出時間: d.toISOString(), items
    };
    dnDownload(slug + '_' + stamp + '_deep_edit.json', JSON.stringify(out, null, 2), 'application/json');
    dnToast('已下載 ' + slug + '_' + stamp + '_deep_edit.json（' + items.length + ' 題）');
  };

  // 回答的排版規則：「複製提示詞」和「請 AI 建議」共用
  const RULES = `- title：每一題都必填，沒有 title 的檔案無法合併。q 是我問你的問題，不是標題；請先寫完回答，再依「回答的重點」下一個繁體中文短標題（20 字以內），讓我不看內容也知道這篇的關鍵差別。
  好的例子：「延後怎麼選：改期、耽擱、暫緩、叫停」「一件展品，還是整場展覽」。不好的例子：「這兩個字的用法差異」「A 和 B 的比較」（照抄問題，或換成別的字也通用）。單字已經顯示在標題下方，不用在標題裡列出來。
- 練習題：type 是 compare 時請附 3–5 題，其他類型適合時才加。quiz 陣列，每題 {"q":"含 ____ 的句子","options":[4 個選項],"answer":正確選項的索引（0 起算）,"why":"一行理由"}。答案和理由只放在 quiz，不要寫進 text；text 最後一段可以是「練習」小標題，題目會顯示在它後面，讓我選答案看對錯。
- 說明裡的例句：單獨一行寫成「English sentence.（中文）」（英文句句尾要有標點，中文放全形括號），這一行會自動加上發音鈕；同一句也要放進 examples，才不會重複錄音檔。
- type 是 compare 時，text 依序寫：一、先看總表（每個字一行「- 單字：詞性縮寫 意思。畫面：…」，例如「- extend：v. 延長、延伸。畫面：一條線被拉長。」，下一行放一句例句）；二、判斷方法；三、常考搭配（每個字一行「- 單字：English phrase（中文）、English phrase（中文）」，英文搭配寫在全形括號前，每個搭配會變成可點擊發音的字塊）；四、最容易混的地方；五、練習（只放小標題與一句說明，題目放 quiz）。
- 詞性一律用縮寫 n.、v.、adj.、adv.（例如「- extend：v. 延長」），不要寫「名詞」「動詞」「形容詞」「副詞」。
- text 請分段：用「一、二、三、」當小標題，條列用「- 」或「1. 」開頭，單字放在冒號前（例如「- addition：…」），段落之間空一行。修正了 old 哪些地方只在聊天回覆說明，不要寫進 text。`;

  /* 「請 AI 建議」的設定：提示詞、按鈕文字、「建議範圍」說明表都從這裡讀。
     ⚠️ 之後改建議規則（數量、類型、方向）只改這一段，說明表會自動跟著變；
        如果改的是這段以外的行為（例如改成不分組、不用回覆編號），要一併更新 dpSugHelp() 的文字。 */
  const SUG_EACH = 2; // 「全部」時每一類最多幾個
  const SUG_ONE = 6;  // 單一頁籤最多幾個
  const SUG_ALL = SUG_EACH * Object.keys(TYPE).length;
  const SUG = {
    grammar: { unit: '個', hint: word => `只挑「${word}」這個字常考或容易用錯的文法點。` },
    usage: { unit: '個', hint: word => `只挑「${word}」常考或容易用錯的意思、搭配與用法。` },
    compare: { unit: '組', hint: word => `找和「${word}」意思相近、拼字或發音容易混、或考試常放在同一組選項的字，每組 2–5 個字。` },
    story: { unit: '個', hint: () => '建議用哪種風格（故事／演講／對話）、練哪些用法、綁哪些字。' }
  };
  const sugLine = (k, word) => `- ${k}（${TYPE[k]}）：${SUG[k].hint(word)}`;
  const sugLabel = k => `✨ 請 AI 建議${k === 'all' ? '全部' : TYPE[k]}（複製提示詞）`;

  window.dpSugHelp = () => {
    const rows = ['all', ...Object.keys(TYPE)].map(k => {
      const name = k === 'all' ? '全部' : TYPE[k];
      const what = k === 'all'
        ? `${Object.values(TYPE).join('、')}四類都評估，分組列出。每類最多 ${SUG_EACH} 個（合計最多 ${SUG_ALL} 個），某一類沒有值得做的要說明原因`
        : `只建議${TYPE[k]}，最多 ${SUG_ONE} ${SUG[k].unit}`;
      const on = k === filter; // 目前的頁籤整列標示
      const td = 'border-bottom:1px solid rgba(148,163,184,.4);padding:6px 4px;vertical-align:top;';
      return `<tr style="${on ? 'background:rgba(251,191,36,.18)' : ''}"><td style="${td}white-space:nowrap;font-weight:600">${name}${on ? '<br><span style="font-size:0.6875rem;font-weight:400">目前頁籤</span>' : ''}</td><td style="${td}">${sugLabel(k)}</td><td style="${td}">${what}</td></tr>`;
    }).join('');
    const th = 'text-align:left;padding:4px;border-bottom:2px solid rgba(148,163,184,.6)';
    modal('✨ 請 AI 建議：各頁籤的範圍', `<div style="max-height:60vh;overflow:auto"><table class="text-sm" style="width:100%;border-collapse:collapse"><thead><tr><th style="${th}">頁籤</th><th style="${th}">按鈕文字</th><th style="${th}">AI 會建議什麼</th></tr></thead><tbody>${rows}</tbody></table></div><p class="text-xs text-slate-500 mt-2">AI 會先列出建議；你回覆編號後，它才產生 JSON，再用 json_merge_合併JSON.py 合併。</p>`, 'dnClose()', '知道了');
  };

  /* ✨ 請 AI 建議：範圍跟著目前的頁籤（全部＝四類都評估；單一頁籤＝只建議那一類）。AI 先列候選，我回覆編號後才產生 JSON（格式同 dpCopy，json_merge_合併JSON.py 照常合併）。 */
  window.dpSuggest = () => {
    const D = data(); if (!D) return;
    const word = D.e.text, score = (D.x && D.x.level && D.x.level.score) || 600;
    const have = mine(word).map(r => ({ type: r.type, words: r.words && r.words.length ? r.words : [r.word], q: r.q || '' })); // 已有的（含待回答、草稿），避免重複
    const only = filter === 'all' ? '' : filter; // 目前的頁籤
    const max = only ? SUG_ONE : SUG_ALL;
    const ids = Array.from({ length: max }, () => dnId('dp'));
    const d = new Date(), stamp = [d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()].map(n => String(n).padStart(2, '0')).join('');
    const file = (word.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'word') + '_' + stamp + '_deep.json';
    auCopy(`你是 TOEIC 英語老師。程度約 ${score} 分，中文用繁體。我正在學「${word}」，但想不到可以深入學什麼，請幫我規劃。

【第一步：只列建議，先不要產生 JSON】
${only ? `這次只要「${TYPE[only]}」（type: ${only}）的建議，其他類型不要列。
列出最多 ${max} 個，依 TOEIC 實用度排序` : `這次四種類型都要評估：${Object.values(TYPE).join('、')}。
依這四類分組列出，每類最多 ${SUG_EACH} 個、合計最多 ${max} 個，組內依 TOEIC 實用度排序；某一類沒有值得做的，也要寫一句原因`}，每個一行：編號、類型、單字、要解決的疑問、為什麼值得學。編號從 1 連續排下去。
${(only ? [only] : Object.keys(SUG)).map(k => sugLine(k, word)).join('\n')}
- 下面「已經有的」不要重複。沒有值得做的就少列，不要湊數。
列完後停下來，等我回覆要做哪幾個（例如「1、3」）。

已經有的：
${JSON.stringify(have, null, 2)}

【第二步：我回覆編號後，才照下面的規則產生內容】
- 每個選中的建議是一題。id 依序從這裡取用，不要自己編：${ids.join('、')}
- word 一律填「${word}」；words 是這一題綁定的單字，第一個是「${word}」，每個字都要講到。
- type ${only ? `一律填 ${only}` : '是 grammar、usage、compare、story'}。q 寫這一題的疑問；story 的 q 只寫風格（故事／演講／對話）。quote 填空字串，replaces 填空陣列。
- grammar、usage、compare：text 先直接回答，再說判斷方法；examples 給 2–4 句（8–15 字、商務情境），錯誤示範加 "ok": false。不是絕對規則就說明是「多半如此」。
- story：en 寫 80–120 字，「${word}」出現 3–4 次，words 裡其他字至少各 1 次，只挑 2–3 個常見用法；zh 放中文翻譯。
${RULES}
【輸出】請產生可下載的 JSON 檔案，檔名 ${file}（UTF-8、純 JSON）。同時在聊天裡用繁體中文條列主要內容（每題結論與重點例句，不要貼出整份 JSON）。無法產生檔案時才附 json 程式碼區塊。
格式：{"items":[{"id":"","word":"","type":"","words":[],"quote":"","q":"","replaces":[],"title":"","text":"","examples":[{"en":"","zh":""}],"quiz":[],"en":"","zh":""}]}
用不到的回答欄位省略。`);
    dnToast('已複製「' + (only ? TYPE[only] : '全部') + '」建議提示詞，貼給 AI 後回覆編號');
  };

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
${RULES}
【輸出】請產生可下載的 JSON 檔案，檔名 ${D.e.text.replace(/[^A-Za-z0-9]+/g, '_')}_${stamp}_deep.json（UTF-8、純 JSON）。同時在聊天裡用繁體中文條列主要內容（每題結論與重點例句，不要貼出整份 JSON）。無法產生檔案時才附 json 程式碼區塊。
格式：{"items":[{"id":"","word":"","type":"","words":[],"quote":"","q":"","replaces":[],"title":"","text":"","examples":[{"en":"","zh":""}],"quiz":[],"en":"","zh":""}]}
id、word、type、words、quote、q 照抄下面的題目；用不到的回答欄位省略。

${JSON.stringify(list, null, 2)}`);
    dnToast('已複製，AI 給的 JSON 用 json_merge_合併JSON.py 合併');
  };
})();
