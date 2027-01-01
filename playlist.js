/* playlist.js — 文章頁的「播什麼、播完怎樣」，以及「全部」時的單字詳解連續播放（由 daily.html 在 ux.js 之後、daily.js 之前載入）
   四個選擇都存在這台裝置：
     Sp.all ＝播什麼：false 只播文章；true 全部（文章 → 本篇單字詳解 → 延伸）。
     Sp.cont＝播完：false 停止；true 繼續（接下一篇，用同樣的方式播）。
     Sp.full＝單字詳解：true 詳細；false 精簡（單字 → 英文解釋 → 第一個例句）。只在「全部」時出現。
     Sp.ext ＝含延伸：延伸字一律精簡，不然有的文章會播好幾個小時。只在「全部」時出現。
   詳細＝單字 → 英文解釋 → 全部例句 → 常用搭配 → 近義 → 易混淆（後三種都是先念那個字／片語，再念例句）。同一個字裡重複的例句、重複的字只播一次；變化形、中文說明不播。
   單字順序：照文章出現的先後；每個字播完，接從它的詳解入庫的延伸字（入庫紀錄的 head），找不到來源的延伸字排最後。句子類不播（文章裡已經聽過）。
   找 mp3 的規則和詳解頁的 vplay 相同；沒有 mp3 用機器發音，畫面關著（鎖定）時跳過那一段。
   整段沿用文章的同一個 <audio>：手機鎖定時，新的播放器會被擋。這裡播的不算進單字的「聽力次數」。
   樣式在 style.css 最下面「播完後接什麼」。 */
const FL_SEG = { // 二選一按鈕：[值, 按鈕字, 說明]
  all: ['播放', [[false, '文章', '只播文章'], [true, '全部', '文章播完，接著播單字詳解']]],
  cont: ['播完', [[false, '停止', '播完就停'], [true, '繼續', '播完接下一篇']]],
  full: ['單字', [[false, '精簡', '每個單字：單字、英文解釋、第一個例句'], [true, '詳細', '單字詳解全部講完：例句、搭配、近義、易混淆']]]
};
function flLoad() { // 讀上次的選擇（daily.js 開頭呼叫）；第一次用新版時，從舊的「停止／完整／文章」換過來
  const g = k => localStorage.getItem(k); let o = null; try { o = JSON.parse(g('dailyplay') || 'null'); } catch (e) {}
  if (!o) { const f = g('dailyflow') || (g('dailyone') === '0' && g('dailynext') === '1' ? 'art' : 'stop'); o = { all: f === 'full', cont: f !== 'stop', full: true }; }
  return { all: !!o.all, cont: !!o.cont, full: o.full !== false, ext: g('dailyflowext') !== '0' };
}
const FL_GAP = 350, FL_GAPW = 800; // 同一個字的各段之間、換下一個字之前，停幾毫秒
let WL = null; // 正在播的單字清單：{ x 文章, items, i 第幾個字, parts, p 第幾段（每段 { t 文字, src, b 畫面上的哪一塊 }）, au, st playing／paused, live au／tts／'', tok, tm }

let flOpen = ''; // 設定展開中的文章 id；平常收合，只留一顆按鈕。開始播放、換文章就自動收起來
function flFold(id) { flOpen = flOpen === id ? '' : id; spUI(); }
function flHtml(id) { // 播放列第二排：設定按鈕，點開才有下面的選項（daily.js 的 spHtml 呼叫）
  const op = flOpen === id, name = k => FL_SEG[k][1].find(r => r[0] === Sp[k])[1];
  const tog = `<button type="button" class="fl-tg" onclick="flFold('${id}')" aria-expanded="${op}" title="播什麼、播完停止或繼續">${name('all')}・${name('cont')} <i aria-hidden="true">${op ? '▴' : '▾'}</i></button>`;
  if (!op) return `<div id="sp-flow" class="fl-rows">${tog}</div>`;
  const seg = k => `<span>${FL_SEG[k][0]}</span><div class="fl-sg" role="group" aria-label="${FL_SEG[k][0]}">${FL_SEG[k][1].map(([v, t, d]) => `<button type="button" onclick="spFlowSet('${k}',${v})" aria-pressed="${Sp[k] === v}" title="${d}">${t}</button>`).join('')}</div>`;
  return `<div id="sp-flow" class="fl-rows">${tog}<div class="fl-row">${seg('all')}${seg('cont')}</div>${Sp.all ? `<div class="fl-row">${seg('full')}<button type="button" class="fl-ex" onclick="spExtSet()" aria-pressed="${Sp.ext}" title="要不要連詳解延伸的字一起播（延伸字一律精簡）">${Sp.ext ? '☑' : '☐'} 含延伸</button></div>` : ''}</div>`;
}
function spFlowSet(k, v) {
  Sp[k] = v; try { localStorage.setItem('dailyplay', JSON.stringify({ all: Sp.all, cont: Sp.cont, full: Sp.full })); } catch (e) {}
  if (k === 'full' && WL) { // 播到一半切換：從正在念的那一段接下去
    const now = WL.parts[WL.p], L = flParts(WL.items[WL.i]); let i = L.findIndex(c => c.t === now.t); if (i < 0) i = L.push(now) - 1;
    WL.parts = L; WL.p = i;
  }
  if (WL) flDraw(); spUI();
  dnToast(k === 'full' ? FL_SEG.full[1][+v][2] : (Sp.all ? '播文章和單字詳解，' : '只播文章，') + (Sp.cont ? '播完接下一篇' : '播完就停'));
}
function spExtSet() {
  Sp.ext = !Sp.ext; try { localStorage.setItem('dailyflowext', Sp.ext ? '1' : '0'); } catch (e) {}
  if (WL) { // 播到一半切換：留在目前這個字，後面的清單重排
    const now = WL.items[WL.i], old = WL.items.slice(WL.i + 1), L = flItems(WL.x), at = k => L.findIndex(o => o.k === k);
    let i = at(now.k);
    if (i < 0) { const nx = old.find(o => at(o.k) >= 0); i = nx ? at(nx.k) : L.length; L.splice(i, 0, now); } // 正在播延伸字時關掉：播完這個字再接下一個單字
    WL.items = L; WL.i = i; flDraw();
  }
  spUI(); dnToast(Sp.ext ? '單字詳解會連延伸一起播' : '只播本篇單字，不播延伸');
}

/* ---- 清單 ---- */
function flItems(x) {
  const { art, ext } = dyLibItems(x), seen = new Set(), out = [];
  const one = (o, from) => {
    const t = dyText(x, o), k = dnKey(t); if (!t || seen.has(k)) return; seen.add(k);
    const e = dnFindExtraAny(x, t) || null, v = o.k === 'core' ? o.v : null; if (from !== null && !e) return; // 延伸字還沒有詳解：不播
    out.push({ k, t, e, from, pos: (v && v.pos) || (e && e.pos) || '', ipa: (v && v.ipa) || (e && e.ipa) || '', zh: (v && v.zh) || (e && e.zh) || '' });
    if (Sp.ext) kids.filter(c => dnKey(c.m.head || '') === k).forEach(c => one(c, t));
  };
  const kids = Sp.ext ? [...ext.word, ...ext.phrase] : [];
  dyBase(x, 'art', [...art.word, ...art.phrase]).forEach(o => one(o, null));
  kids.forEach(c => one(c, ''));
  return out;
}
function flSrc(text, suf, fb) { // 和 notes.js 的 vplay 同一套順序：文章 mp3 的一段 → words/ → vocab/；都沒有回傳 null
  const { wf, nf } = dnAuFiles(text, suf, fb), c = dnClip(fb, suf), has = (V, f) => !!(f && V.files && V.files.has(f)), v = V => V.v ? '?v=' + V.v : '';
  if (c) return { url: c.url, s: c.s, e: c.e };
  if (has(VW, wf)) return { url: 'audio/daily/words/' + wf + v(VW) };
  return has(VA, nf) ? { url: 'audio/daily/vocab/' + nf + v(VA) } : null;
}
const flN = t => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim();
function flParts(o) { // 這個字要播哪幾段。b＝畫面上的一塊：{ sec 段落, h 字或片語, zh, diff 差別, en 例句, ez 例句中文, n 第幾個, of 共幾個 }
  const e = o.e, T = e && (e.at || e.text) || o.t, L = [{ n: 'w', t: o.t, src: flSrc(o.t, '', o.t) }]; if (!e) return L;
  if (e.en) L.push({ n: 'en', t: e.en, src: flSrc(T, '_en', e.en) });
  const full = Sp.full && o.from === null, seen = new Set(), heads = new Map([[flN(T), {}]]), B = [];
  const ex = (b, r, suf) => { if (!r || !r.en) return; b.en = r.en; b.ez = r.zh || ''; const k = flN(r.en); if (seen.has(k)) return; seen.add(k); L.push({ n: 'x', t: r.en, src: flSrc(T, suf, r.en), b }); };
  const add = (b, go) => { const n = L.length; go(b); if (L.length > n) B.push(b); };
  dnArr(e.examples).map(r => typeof r === 'string' ? { en: r } : r).forEach((r, i) => { if (full || !i) add({ sec: '例句' }, b => ex(b, r, '_e' + (i + 1))); });
  if (full) [['collocations', '搭配', '_cp', '_c'], ['similar', '近義', '_sm', '_sx'], ['confusable', '易混淆', '_cw', '_cf']].forEach(([fld, sec, wS, xS]) => dnArr(e[fld]).forEach((r, i) => {
    if (typeof r === 'string') r = { phrase: r }; const h = String(r && (r.phrase || r.word) || '').trim(); if (!h) return;
    const old = heads.get(flN(h)); if (old) { if (r.diff && !old.diff) old.diff = r.diff; return; } // 近義和易混淆都有的字：只講一次
    add({ sec, h, zh: r.zh || '', diff: r.diff || '' }, b => {
      heads.set(flN(h), b); const ht = fld === 'confusable' && r.word ? flHet(o, r) : null;
      L.push({ n: 'h', t: ht ? ht.t : h, src: ht ? ht.src : flSrc(T, wS + (i + 1), h), b }); ex(b, r.example, xS + (i + 1));
    });
  }));
  B.forEach(b => { const S = B.filter(c => c.sec === b.sec); b.n = S.indexOf(b) + 1; b.of = S.length; });
  return L;
}
function flHet(o, c) { // 易混淆字是同字不同音時，改播念法相符的專屬音檔（和 pron.js 的 htPatchCf 同一套規則）
  const s = c.ipa && dnFindExtraAny(WL && WL.x || find(cur.w, cur.d), c.word), hit = s && [...htHet(s)].find(([, h]) => dnNorm(h.w) === dnNorm(c.word) && htIpaN(h.ipa) === htIpaN(c.ipa)); if (!hit) return null;
  const [k, i] = hit[0].split(':'), src = flSrc(s.text || c.word, { pos_uses: '_hp', senses: '_hs', forms: '_hf' }[k] + (+i + 1), hit[1].say); return src ? { t: hit[1].say, src } : null;
}

/* ---- 播放 ---- */
function flWords(x, au) { // 文章播完（ux.js 的 uxEnded）→ 開始播單字；沒有單字可播回傳 false
  const items = flItems(x); if (!items.length) return false;
  au.onended = au.onerror = au.ontimeupdate = au.onplaying = au.onpause = au.onseeking = null;
  Sp.au = null; Sp.id = null; Sp.st = 'idle'; Sp.mode = ''; Sp.stopAt = null; spClearHl();
  WL = { x, items, i: 0, parts: flParts(items[0]), p: 0, au, st: 'playing', live: '', tok: 0, tm: 0 };
  flPlay(); return true;
}
function flHalt() { // 停掉目前這一段的聲音和計時（清單留著）
  if (!WL) return; const a = WL.au; WL.tok++; clearTimeout(WL.tm); clearInterval(WL.iv);
  a.onended = a.onerror = a.onpause = a.onloadedmetadata = a.onseeked = null; a.muted = false; a.pause();
  if (WL.live === 'tts') try { speechSynthesis.cancel(); } catch (e) {}
}
function flPlay() { // 播目前這一段
  flHalt(); const w = WL, c = w.parts[w.p], a = w.au, tok = w.tok, ok = () => WL === w && w.tok === tok;
  w.st = 'playing'; w.live = ''; flDraw(); spUI();
  const next = () => { if (ok()) { flHalt(); flNext(); } };
  const tts = () => { // 沒有 mp3（或讀不到）：機器發音
    if (!ok()) return; if (document.hidden) { next(); return; }
    flHalt(); const t2 = w.tok, go = () => { if (WL === w && w.tok === t2) { clearTimeout(w.tm); flNext(); } };
    w.live = 'tts'; TTS_LOG.push({ t: new Date().toLocaleTimeString(), why: '連續播單字：沒有 mp3', text: c.t.slice(0, 80) });
    try { const u = w.u = new SpeechSynthesisUtterance(c.t); setVoice(u); u.rate = Sp.rate; u.onend = u.onerror = go; speechSynthesis.speak(u); } catch (e) {}
    w.tm = setTimeout(go, 5000 + c.t.length * 150 / Sp.speed); // 有些瀏覽器念完不會通知：時間到就往下
  };
  if (!c.src) { tts(); return; }
  const { url, s, e } = c.src; w.live = 'au';
  a.onended = next; a.onerror = tts;
  a.onpause = () => { if (ok() && !a.ended) { w.st = 'paused'; flDraw(); spUI(); } }; // 被系統暫停（來電、拔耳機）
  if (e) { // 文章 mp3 的一段：跳到起點才出聲，到終點就換下一段
    a.muted = true; a.onloadedmetadata = () => { a.onseeked = () => { a.muted = false; }; a.currentTime = Math.max(0.01, s); };
    w.iv = setInterval(() => { if (!a.muted && !a.paused && a.currentTime >= e) next(); }, 20);
  }
  a.src = url; a.defaultPlaybackRate = a.playbackRate = Sp.speed;
  a.play().catch(er => {
    if (!ok() || er.name === 'AbortError') return;
    if (er.name === 'NotAllowedError') { w.st = 'paused'; flDraw(); spUI(); dnToast('瀏覽器擋住自動播放，請再按一次 ▶'); } else tts();
  });
}
function flNext() { // 這一段播完
  const last = WL.p + 1 >= WL.parts.length, go = () => { if (last) flStep(1); else { WL.p++; flPlay(); } };
  WL.live = ''; if (document.hidden) go(); else WL.tm = setTimeout(go, last ? FL_GAPW : FL_GAP); // 鎖定畫面時不能停頓，手機會把網頁暫停
}
function flStep(d) { // 上一個／下一個單字
  if (!WL) return; flHalt(); const i = Math.max(0, WL.i + d); if (i >= WL.items.length) { flDone(); return; }
  WL.i = i; WL.p = 0; WL.parts = flParts(WL.items[i]); flPlay();
}
function flSec() { // 跳過這段：例句 → 搭配 → 近義 → 易混淆 → 下一個單字
  if (!WL) return; const of = c => c.b ? c.b.sec : '', now = of(WL.parts[WL.p]), i = WL.parts.findIndex((c, k) => k > WL.p && of(c) !== now);
  if (i < 0) { flStep(1); return; } flHalt(); WL.p = i; flPlay();
}
function flToggle() { // 暫停／繼續
  if (!WL) return;
  if (WL.st === 'playing') { flHold(); return; }
  const a = WL.au; if (WL.live !== 'au' || a.error) { flPlay(); return; }
  WL.st = 'playing'; a.play().catch(e => { if (WL && e.name !== 'AbortError') flPlay(); }); flDraw(); spUI();
}
function flHold() { // 暫停，清單留著；別的聲音要播、換頁時也走這裡（daily.js 的 spStop）
  if (!WL || WL.st !== 'playing') return; WL.st = 'paused';
  if (WL.live === 'au') WL.au.pause(); else { flHalt(); WL.live = ''; } // 機器發音、段落之間：繼續時重播那一段
  flDraw(); spUI();
}
function flDrop() { flOpen = ''; if (!WL) return; flHalt(); WL = null; flDraw(); } // 不播了（改播文章、換到別篇）
function flDone() { // 單字播完，或按「下一篇／結束」
  const { x, au } = WL; flDrop(); spUI();
  if (Sp.cont) {
    if (cur.view !== 'day' || cur.dp || WC.o || find(cur.w, cur.d) !== x) { dnToast('單字播完了'); uxFin(idOf(x)); return; } // 正開著視窗：不換頁
    const y = uxNextArt(x, 1); if (y) { uxListenTo(y, au); return; }
    dnToast('這一本已經聽到最後一篇');
  }
  uxFin(idOf(x));
}
const flOn = () => !!WL && WL.st === 'playing';

/* ---- 畫面下方：正在播的字 ---- */
function flDraw() {
  let b = document.getElementById('fl-box'); const on = WL && cur.view === 'day' && find(cur.w, cur.d) === WL.x;
  document.body.classList.toggle('fl-on', !!on);
  if (!on) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('div'); b.id = 'fl-box'; b.setAttribute('role', 'region'); b.setAttribute('aria-label', '單字詳解連續播放'); document.body.appendChild(b); }
  const o = WL.items[WL.i], c = WL.parts[WL.p] || {}, B = c.b || (WL.parts.find(p => p.b) || {}).b, on_ = n => c.n === n ? ' class="on"' : '', multi = WL.parts.some(p => p.b && p.b.sec !== '例句');
  b.innerHTML = `<div class="fl-h"><span>單字詳解 ${WL.i + 1} / ${WL.items.length}${o.from ? `　${esc(o.from)} 的延伸` : o.from === '' ? '　延伸' : ''}</span><button type="button" onclick="flStop()" aria-label="關閉單字播放">✕</button></div>
    <div class="fl-t"><p${on_('w')}><b>${esc(o.t)}</b> <i>${esc(o.pos)} ${esc(o.ipa)}</i></p><p class="fl-z">${esc(o.zh)}</p>${o.e && o.e.en ? `<p${on_('en')}>${esc(o.e.en)}</p>` : ''}${B ? `<div class="fl-k"><em>${B.sec}${B.of > 1 ? ` ${B.n} / ${B.of}` : ''}</em>${B.h ? `<p${on_('h')}><strong>${esc(B.h)}</strong>　${esc(B.zh)}</p>` : ''}${B.en ? `<p${on_('x')}>${esc(B.en)}${B.ez ? `<small>${esc(B.ez)}</small>` : ''}</p>` : ''}${B.diff ? `<p class="fl-d">${esc(B.diff)}</p>` : ''}</div>` : ''}</div>
    <div class="fl-b"><button type="button" onclick="flStep(-1)" ${WL.i ? '' : 'disabled'} class="nv nv-2">上一個字</button><button type="button" onclick="flToggle()" class="nv nv-1">${WL.st === 'playing' ? '⏸ 暫停' : '▶ 繼續'}</button><button type="button" onclick="flStep(1)" class="nv nv-2">下一個字</button></div>
    <div class="fl-b">${multi ? '<button type="button" onclick="flSec()" class="nv nv-2">跳過這段</button>' : ''}<button type="button" onclick="flDone()" class="nv nv-2">${Sp.cont ? '直接到下一篇' : '結束單字'}</button></div>`;
}
function flStop() { const x = WL && WL.x; flDrop(); spUI(); if (x) uxFin(idOf(x)); }
function flRendered() { // 每次 render 之後（ux.js 的 uxAfterRender）：打開別篇文章就不留清單
  if (WL && cur.view === 'day' && find(cur.w, cur.d) !== WL.x) flDrop(); else flDraw();
}
function flMedia(ms) { // 鎖定畫面、耳機按鍵：上一首／下一首＝上一個／下一個單字（ux.js 的 uxMedia）
  ms.playbackState = WL.st; const o = WL.items[WL.i], k = 'wl:' + idOf(WL.x) + ':' + WL.i; if (UX.ms === k) return; UX.ms = k;
  ms.metadata = new MediaMetadata({ title: o.t + (o.zh ? '　' + o.zh : ''), artist: `單字詳解 ${WL.i + 1} / ${WL.items.length}`, album: 'TOEIC Daily Coach' });
  const tog = s => () => { if (WL && WL.st === s) flToggle(); };
  [['play', tog('paused')], ['pause', tog('playing')], ['seekbackward', null], ['seekforward', null], ['previoustrack', () => flStep(-1)], ['nexttrack', () => flStep(1)]].forEach(([a, f]) => { try { ms.setActionHandler(a, f); } catch (e) {} });
}
document.addEventListener('keydown', e => { // 電腦：空白鍵暫停／繼續，↑ 上一個，↓ 下一個
  if (!WL || cur.view !== 'day' || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || document.getElementById('pron-ov')) return;
  const t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  if (e.key === ' ') { e.preventDefault(); kbSpace = true; flToggle(); } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); flStep(e.key === 'ArrowUp' ? -1 : 1); }
});
