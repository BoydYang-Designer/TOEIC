/* voicepick.js — 單字練習頁（practice.html）的「🎙 語音練習」分頁：依練習紀錄挑題、決定順序
   這裡只負責「挑哪些題」；聽範例、錄音、評分、記最高分全部用 daily.html 原本的發音練習視窗（pron.js 的 prOpen），紀錄也是同一份 S.pron，格式不變。
   流程：按「開始」→ 題目清單放在 VPC → pron.js 的 vpResume() 用 vpTake() 拿走，一題一題開視窗。
         · 開在 daily 的便利貼裡（?pop=1）：視窗直接疊在上面，關掉就回到這裡。
         · 單獨開 practice.html：用透明的 iframe（daily.html?vp=1）把同一個視窗疊在這一頁上，不換頁；第一次打開要等一下，之後重複使用。
   兩種模式：🆕 練新的＝還沒達標（含完全沒練過的），題目來自整個題庫（vpBank）；🔁 複習＝已達標。達標＝口說 95 分以上而且聽滿 3 次，每題只屬於其中一種。
   練過的題目另外由 vpScan 整理：S.pron 的鍵是小寫，所以要到 daily.json／word_deep.json 找回原本的大小寫（每次進分頁紀錄有增加才重算）。 */
const VP_PL = 3; // 「聽 3 次以上」的 3（和 pron.js 的 PR_PL_FULL 一致）
const VP_PT = 95; // 「口說 95 分以上」的 95
const VP_MODE = [['new', '🆕 練新的', '還沒達標的，包含沒練過的'], ['rev', '🔁 複習', '已達標：' + VP_PT + ' 分以上，也聽滿 ' + VP_PL + ' 次']];
const VP_ORD = [['art', '文章順序（W1 D1 起）'], ['az', 'A–Z'], ['rand', '隨機'], ['b0', '分數高→低'], ['b1', '分數低→高'], ['c0', '次數多→少'], ['c1', '次數少→多']]; // 出題順序；次數＝口說次數＋聽的次數
const VP_N = [[10, '10'], [20, '20'], [50, '50'], [0, '全部']]; // 每輪幾題
const VP_TYPE = [['d', '英文解釋＋單字／片語'], ['x', '沒有英文解釋的單字／片語'], ['s', '句子']]; // 範圍，分類方式見 vpCat
const VPK = 'practiceVoiceV4'; // 上次的選擇（只存這台裝置）
let VPO = { m: 'new', t: ['d', 'x', 's'], n: 20, hard: false, ear: false, o: { new: 'art', rev: 'rand' } }; // m 模式、t 範圍、n 每輪題數、hard 加強模式（只用在複習）、ear 只練聽過沒念的（只用在練新的）、o 兩種模式各自的順序
try {
  const o = JSON.parse(localStorage.getItem(VPK) || 'null'), one = (v, L, d) => L.some(x => x[0] === v) ? v : d;
  if (o && Array.isArray(o.t) && o.o) VPO = { m: one(o.m, VP_MODE, 'new'), t: VP_TYPE.map(v => v[0]).filter(k => o.t.includes(k) || k !== 's' && /[wp]/.test(o.t.join(''))), /* 舊的「單字」「片語」換成新的兩類 */ n: one(o.n, VP_N, 20), hard: !!o.hard, ear: !!o.ear, o: { new: one(o.o.new, VP_ORD, 'art'), rev: one(o.o.rev, VP_ORD, 'rand') } };
} catch (e) {}
const vpSave = () => { try { localStorage.setItem(VPK, JSON.stringify(VPO)); } catch (e) {} };
let VPL = null, VPLOST = 0, VPSIG = -1, VPDEEP = null, vpBusyT = 0; // VPL＝[{ k, t 文字, y 類型, w 所屬單字, u 音檔後綴, g 文章順序 }]

const vpDone = k => { const o = (S.pron || {})[k]; return !!o && (o.b || 0) >= VP_PT && (o.pl || 0) >= VP_PL; }; // 達標
const vpEar = k => { const o = (S.pron || {})[k]; return !!o && (o.pl || 0) >= VP_PL && !o.b && !o.n; }; // 聽滿 3 次，但口說還沒念過
const vpCnt = k => { const o = (S.pron || {})[k] || {}; return (o.n || 0) + (o.pl || 0); };
function vpArts(items) { // 文章順序：W1 D1 往後 → 其他本（照本的順序、編號）→ 字庫
  const V = projVols().map(v => v.id), key = a => { if (a.library) return [9]; if (a.day < 8) return [0, a.week, a.day]; const p = projOf(a.week) || {}, i = V.indexOf(p.id); return [1, i < 0 ? 99 : i, p.no || 0, a.week, a.day]; };
  return items.map(a => [key(a), a]).sort((x, y) => { for (let i = 0; i < 5; i++) { const d = (x[0][i] || 0) - (y[0][i] || 0); if (d) return d; } return 0; }).map(x => x[1]);
}
function vpScan() {
  let at = 0; // 目前整理到第幾篇（依文章順序）；同一句出現在好幾篇，算最前面那一篇
  const pron = S.pron || {}, need = new Set(Object.keys(pron).filter(k => pron[k] && (pron[k].n || pron[k].pl))), out = new Map();
  const put = (t, y, w, u) => {
    if (typeof t !== 'string' || t.length > 600 || !need.size) return;
    const k = pk(t); if (!need.has(k)) return;
    need.delete(k); t = t.replace(/\s+/g, ' ').trim();
    if (!/[a-z]/i.test(t) || /[\u4e00-\u9fff]/.test(t)) return;
    out.set(k, { k, t, y: y || (!/\s/.test(t) ? 'w' : /[.?!]["'\u201d\u2019)]*$/.test(t) ? 's' : 'p'), w: w || '', u: u || '', g: at * 1e5 + out.size });
  };
  const arr = a => Array.isArray(a) ? a : [], def = (o, w, u) => { if (o && typeof o.en === 'string' && !/[.?!]$/.test(o.en.trim())) put(o.en, 'd', w, u); };
  const skip = new Set(['timing', 'questions', 'prosody', 'passage', 'ipa', 'zh', 'en_zh', 'note', 'pos', 'cefr', 'diff', 'label', 'tag', 'type', 'kind', 'id', 'level']);
  const walk = o => { if (typeof o === 'string') put(o); else if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') for (const f in o) if (!skip.has(f)) walk(o[f]); };
  const items = vpArts(VPALL || []);
  items.forEach((a, i) => { // 先放文章裡的句子和每篇自己的單字，再放詳解裡的其他內容，單字才會算在自己那一篇
    at = i; const p = String(a.passage || ''); if (p && need.size && typeof splitSentences === 'function') splitSentences(p).forEach(s => put(p.slice(s[0], s[1]), 's'));
    arr(a.vocab).forEach(v => v && put(v.word));
    arr(a.extra_vocab).forEach(e => { if (!e) return; put(e.text, e.type === 'sentence' ? 's' : ''); def(e, e.text, '_en'); arr(e.pos_uses).forEach((o, i) => def(o, e.text, '_pe' + (i + 1))); arr(e.senses).forEach((o, i) => def(o, e.text, '_se' + (i + 1))); });
  });
  items.forEach((a, i) => { // 簡報句型的省略號不念（和 pron.js 的 prTextOf 相同）
    at = i; walk(a);
    arr(a.presentation_phrases).forEach(o => put(String(o && o.phrase || '').replace(/\.{2,}|…/g, ' '), 'p'));
  });
  at = items.length; walk(VPDEEP); arr(S.marks).forEach(m => { if (m) { put(m.text); put(m.ctx, 's'); } }); arr(S.myph).forEach(m => m && put(m.text, 's'));
  [...need].forEach(k => { // 資料裡沒有、但看得出是單字的（從句子的錯字卡單獨練的字；同字不同音的 the record／to record）：直接用紀錄的文字
    if (/^[a-z][a-z'’-]*$/.test(k)) put(k, 'w'); else if (/^(to|the|a|an|very) [a-z-]+$/.test(k)) { put(k, 'w'); const x = out.get(k); if (x) x.h = 1; }
  });
  VPL = [...out.values()]; VPLOST = need.size;
}
let VPALL = null; // daily.json 的全部文章（含字庫）；boot() 讀完後放進來
const vpSig = () => Object.keys(S.pron || {}).length;
function vpNeed() { // 還沒整理過、或有新的紀錄：先顯示「整理中」再算，畫面才不會卡住
  if (VPL && VPSIG === vpSig()) return false;
  if (!vpBusyT && VPALL) vpBusyT = setTimeout(async () => {
    try { if (VPDEEP === null) { VPDEEP = []; const r = await fetch('word_deep.json', { cache: 'no-cache' }); if (r.ok) VPDEEP = await r.json(); } } catch (e) {}
    try { VPSIG = vpSig(); vpScan(); } catch (e) { console.error(e); VPL = VPL || []; }
    vpBusyT = 0; if (tab === 'voice') paint();
  }, 30);
  return true;
}
const vpRaw = m => m === 'rev' ? VPL.filter(x => vpDone(x.k)) : VPA.concat(VPL.filter(x => !VPAK.has(x.k))).filter(x => !vpDone(x.k)); // 這個模式的全部題目，不分範圍
/* 範圍分三類（VP_TYPE）：d＝英文解釋和它的單字／片語；x＝沒有英文解釋的單字和片語（搭配詞、變化形、易混淆字…）；s＝句子 */
const vpCat = x => x.y === 'd' || VPDW.has(x.k) ? 'd' : x.y === 's' ? 's' : 'x';
/* 英文解釋和它的單字／片語算一組，整組只屬於一種模式：
   練新的＝其中一個還沒達標就整組出（這裡補上缺的那一個）；複習＝兩個都達標才出 */
function vpAll(m, ear) { // ear：只練聽過沒念的，其中一個符合就整組出
  const L = ear ? vpRaw(m).filter(x => vpEar(x.k)) : vpRaw(m);
  if (m === 'rev') {
    const R = L.filter(x => x.y !== 'd' || !x.w || vpDone(pk(x.w))), H = new Set(R.filter(x => x.y === 'd' && x.w).map(x => pk(x.w)));
    return R.filter(x => x.y === 'd' || !VPDW.has(x.k) || H.has(x.k));
  }
  const D = L.filter(x => x.y === 'd' && x.w), H = new Set(D.map(x => pk(x.w))), K = new Set(L.map(x => x.k)), add = [];
  L.forEach(x => { if (x.y !== 'd' && VPDW.has(x.k) && !H.has(x.k)) add.push(VPDW.get(x.k)); });
  D.forEach(x => { const k = pk(x.w); if (!K.has(k)) { K.add(k); add.push(vpWord(x)); } });
  return L.concat(add);
}
const vpPick = () => vpAll(VPO.m, VPO.m === 'new' && VPO.ear).filter(x => VPO.t.includes(vpCat(x)));
/* 整個題庫（練新的用）：每個單字詳解裡有 🎙 的項目，和詳解頁算進度的是同一批（practice.html 的 itemKeys）。約 8 萬題，分段整理，畫面才不會卡住；整理一次就留著 */
let VPA = null, VPAK = null /* 文字 → 題目 */, VPDW = null /* 單字／片語 → 它的英文解釋那一題 */, vpaRun = null, vpaPct = 0; // VPA 的每一筆和 VPL 相同，另有 j＝第幾筆（重新載入後用來找回清單）
function vpBank() {
  if (VPA) return Promise.resolve();
  if (!vpaRun) vpaRun = (async () => {
    const m = new Map(), by = new Map(), arts = vpArts(VPALL), put = (t, g, y, w, u) => {
      t = String(t || '').replace(/^🎙\s*/u, '').replace(/\s+/g, ' ').trim(); const k = pk(t); if (m.has(k) || t.length > 600 || !/[a-z]/i.test(t) || /[\u4e00-\u9fff]/.test(t)) return;
      m.set(k, { k, t, y: y || (!/\s/.test(t) ? 'w' : /[.?!]["'\u201d\u2019)]*$/.test(t) ? 's' : 'p'), w: w || '', u: u || '', g: g * 1e5 + m.size, j: m.size });
    };
    POOL.forEach(x => { if (!by.has(x.it)) by.set(x.it, []); by.get(x.it).push(x); });
    arts.forEach((a, i) => (by.get(a) || []).forEach(x => put(x.w, i))); // 先放每篇自己的單字，才不會被算到別篇的詳解裡
    let n = 0, t0 = performance.now();
    for (let i = 0; i < arts.length; i++) for (const x of by.get(arts[i]) || []) {
      const en = x.en && !/[.?!]$/.test(x.en.trim()) ? pk(x.en) : '';
      itemKeys(x.e, x.it, true).forEach((t, k) => k === en ? put(t, i, 'd', String(x.w).replace(/^🎙\s*/u, ''), '_en') : put(t, i));
      n++; if (performance.now() - t0 > 40) { vpaPct = Math.round(n / POOL.length * 100); const p = document.getElementById('vp-pct'); if (p) p.textContent = vpaPct + '%'; await new Promise(r => setTimeout(r, 0)); t0 = performance.now(); }
    }
    VPDW = new Map(); m.forEach(x => { if (x.y === 'd' && x.w && !VPDW.has(pk(x.w))) VPDW.set(pk(x.w), x); });
    VPAK = m; VPA = [...m.values()];
  })();
  return vpaRun;
}
let vpMore = false; // 「更多設定」有沒有展開
function vpView() {
  if (!VPA) { if (VPALL) vpBank().then(() => { if (tab === 'voice') paint(); }, e => console.error(e)); return `<div class="${bd} bg-white dark:bg-slate-900 p-4 text-sm text-slate-500">正在整理整個題庫… <span id="vp-pct">${vpaPct}%</span></div>`; }
  if (vpNeed()) return `<div class="${bd} bg-white dark:bg-slate-900 p-4 text-sm text-slate-500">正在整理練習紀錄…</div>`;
  const rev = VPO.m === 'rev', all = { new: vpAll('new'), rev: vpAll('rev') }, ears = rev ? [] : vpAll('new', true), inM = !rev && VPO.ear ? ears : all[VPO.m], cnt = L => L.filter(x => VPO.t.includes(vpCat(x))).length, n = cnt(inM), n2 = n + vpMoreN(inM), go = VPO.n ? Math.min(VPO.n, n2) : n2;
  const on = 'bg-indigo-600 border-indigo-600 text-white', off = 'hover:bg-slate-100 dark:hover:bg-slate-800', chip = (d, x, t) => `<button ${d} aria-pressed="${x}" class="${bd} px-3 py-1.5 ${x ? on : off}">${t}</button>`;
  const why = !VPO.t.length ? '請至少選一種範圍。' : inM.length ? '這個範圍沒有題目，可以多選幾種範圍。' : rev ? '還沒有達標的題目，先按「練新的」。' : VPO.ear ? '目前沒有聽滿 ' + VP_PL + ' 次、還沒念過的題目，可以關掉「只練聽過沒念的」。' : '全部都達標了 🎉 可以按「複習」。';
  return `<div class="${bd} bg-white dark:bg-slate-900 p-4 space-y-3 text-sm">
  <div class="grid grid-cols-2 gap-2">${VP_MODE.map(([m, t, s]) => `<button data-vpm="${m}" aria-pressed="${VPO.m === m}" class="${bd} p-3 text-center ${VPO.m === m ? on : off}"><span class="block text-base font-semibold">${t}</span><span class="block">${cnt(all[m])} 題</span><span class="block text-xs">${s}</span></button>`).join('')}</div>
  ${rev ? `<button data-vph="1" role="checkbox" aria-checked="${VPO.hard}" class="w-full flex items-center gap-2 ${bd} px-3 py-2 text-left ${VPO.hard ? on : off}"><span class="w-4">${VPO.hard ? '☑' : '☐'}</span><span>💪 加強模式：從練得最少的開始</span></button>` : `<button data-vpe="1" role="checkbox" aria-checked="${VPO.ear}" class="w-full flex items-center gap-2 ${bd} px-3 py-2 text-left ${VPO.ear ? on : off}"><span class="w-4">${VPO.ear ? '☑' : '☐'}</span><span>🎧 只練聽過沒念的（聽滿 ${VP_PL} 次）</span><span class="ml-auto shrink-0">${cnt(ears)} 題</span></button>`}
  <p class="font-semibold">範圍（可以選好幾個）</p>
  <div class="flex flex-wrap gap-1.5">${VP_TYPE.map(([k, t]) => chip(`data-vpt="${k}"`, VPO.t.includes(k), `${VPO.t.includes(k) ? '✓ ' : ''}${t} ${inM.filter(x => vpCat(x) === k).length}`)).join('')}</div>
  ${VPO.t.includes('d') ? `<p class="text-xs text-slate-400">英文解釋和它的單字或片語是一組：先出解釋，再出字。${rev ? '兩個都達標，才會在這裡出現。' : '只要其中一個還沒達標，兩個就一起出。'}</p>` : ''}
  ${VPO.t.includes('x') ? '<p class="text-xs text-slate-400">沒有英文解釋的，直接出單字或片語，例如搭配詞、變化形。</p>' : ''}
  <p class="font-semibold">每輪幾題</p>
  <div class="flex flex-wrap gap-1.5">${VP_N.map(([v, t]) => chip(`data-vpn="${v}"`, VPO.n === v, t)).join('')}</div>
  <button data-vpmore="1" aria-expanded="${vpMore}" class="text-slate-500">${vpMore ? '▾' : '▸'} 更多設定</button>
  ${!vpMore ? '' : rev && VPO.hard ? '<p class="text-xs text-slate-400">加強模式開著，固定從次數最少的開始。關掉才能選其他順序。</p>' : `<div class="flex flex-wrap items-center gap-2"><span class="font-semibold">出題順序</span>${sel('fvpo', VP_ORD, VPO.o[VPO.m])}</div>`}
  ${n ? '' : `<p class="text-amber-600 dark:text-amber-400">${why}</p>`}
  <button data-vpgo="1" ${n ? '' : 'disabled'} class="w-full rounded-lg bg-indigo-600 text-white py-2 disabled:opacity-40">開始練習（${go} 題）</button>
  <p class="text-xs text-slate-400">目前排法：${vpHow()}。按 ↓ 換下一題，練完一輪再按 ↓ 就接下一輪。${VPLOST && rev ? `另有 ${VPLOST} 筆舊紀錄在目前的資料裡找不到原文，沒有列入。` : ''}</p></div>`;
}
const vpOrd = () => VPO.m === 'rev' && VPO.hard ? 'c1' : VPO.o[VPO.m];
function vpSort(L) { // 分數或次數相同的隨機排
  const o = vpOrd(), P = S.pron || {}; L = shuf(L);
  if (o === 'art') return L.sort((a, b) => a.g - b.g);
  if (o === 'az') { const c = new Intl.Collator('en', { numeric: true, ignorePunctuation: true }); return L.sort((a, b) => c.compare(a.y === 'd' && a.w ? pk(a.w) : a.k, b.y === 'd' && b.w ? pk(b.w) : b.k)); } // 英文解釋照它的字排
  if (o === 'rand') return L;
  const v = o[0] === 'b' ? x => (P[x.k] || {}).b || 0 : x => vpCnt(x.k), d = o[1] === '1' ? 1 : -1;
  return L.sort((a, b) => (v(a) - v(b)) * d);
}
/* 英文解釋的下一題固定是它的單字／片語（單向：單字後面不用接解釋）。兩個都在清單裡時，排在前面那一個的位置，單字不再另外單獨出現；
   單字已達標或不符合篩選，也照樣接在解釋後面（反過來，單字沒達標、解釋已達標時，解釋由 vpAll 補進清單，算題數時才會一致）。max＝每輪題數；最後剛好是一組時不拆開，會多一題 */
const vpWord = d => { const k = pk(d.w), x = VPAK.get(k); return x && x.y !== 'd' ? x : { k, t: d.w, y: /\s/.test(d.w) ? 'p' : 'w', w: '', u: '', g: d.g }; };
function vpPair(R, max) {
  const D = new Map(), out = [], used = new Set(); R.forEach(x => { if (x.y === 'd' && x.w) { const k = pk(x.w); if (D.has(k)) D.get(k).push(x); else D.set(k, [x]); } });
  for (const x of R) {
    if (max && out.length >= max) break; if (used.has(x.k)) continue;
    const d = x.y === 'd' ? (x.w ? x : null) : (D.get(x.k) || []).find(v => !used.has(v.k));
    if (d) { const w = vpWord(d); out.push(d, w); used.add(d.k); used.add(w.k); } else { out.push(x); used.add(x.k); }
  }
  return out;
}
function vpMoreN(L) { // 同一個字有好幾個英文解釋時，每個解釋後面都會接一次字：多出來的題數
  if (!VPO.t.includes('d')) return 0; const W = new Set(); let n = 0;
  L.forEach(x => { if (x.y === 'd' && x.w) { n++; W.add(pk(x.w)); } }); return n - W.size;
}
function vpHow() { const o = vpOrd(); return VP_ORD.find(v => v[0] === o)[1] + (/^[bc]/.test(o) ? '，一樣的隨機排' : '') + (o[0] === 'c' ? '（次數＝口說＋聽）' : ''); }
document.addEventListener('change', e => { if (e.target.id === 'fvpo') { VPO.o[VPO.m] = e.target.value; vpSave(); paint(); } });
/* 這一輪的清單 VPC＝{ L 題目, seen 這次按「開始」之後出過的 }。pron.js 用 vpTake／vpNext 來拿；另外存一份在 sessionStorage 的 vpQ，重新載入才能接著做。
   選「全部」可能有好幾萬題，sessionStorage 放不下整份，所以題庫裡的題目只存在 VPA 的編號 j */
let VPC = null;
function vpKeep() {
  const o = { back: POP ? 'pop' : 'page', n: VPA.length, x: VPC.L.map(x => x.j === undefined ? x : x.j), seen: VPC.L.length > 500 ? [] : [...VPC.seen] };
  try { sessionStorage.setItem('vpQ', JSON.stringify(o)); } catch (e) { try { sessionStorage.removeItem('vpQ'); } catch (e2) {} } // 放不下就算了：照樣能練，只是重新載入後要重新開始
}
function vpTake() { let i = 0; try { i = +sessionStorage.getItem('vpI') || 0; } catch (e) {} return VPC && VPC.L.length ? { L: VPC.L, i } : null; }
function vpRound(seen) { // 用最新的紀錄挑下一輪：先出這次還沒出過的，都出過了才從頭來。沒有題目了回 null
  loadS(); let L = vpPick(), R = L.filter(x => !seen.has(x.k)); if (!R.length) { seen = new Set(); R = L; } if (!R.length) return null;
  R = vpPair(vpSort(R), VPO.n); R.forEach(x => seen.add(x.k)); VPC = { L: R, seen }; vpKeep(); return R;
}
function vpNext() { return vpRound(VPC.seen); }
function vpGo() {
  if (!vpRound(new Set())) { paint(); return; }
  try { sessionStorage.setItem('vpI', '0'); } catch (e) {}
  uiSave(); vpStart();
}
function vpStart() { if (POP) window.parent.vpResume(); else vpOpen(); }
function vpClick(d) { // practice.html 的按鈕事件轉過來；處理了回 true
  const flip = (a, k) => a.includes(k) ? a.filter(v => v !== k) : a.concat(k);
  if (d.vpm) VPO.m = d.vpm; else if (d.vph) VPO.hard = !VPO.hard; else if (d.vpe) VPO.ear = !VPO.ear; else if (d.vpn) VPO.n = +d.vpn; else if (d.vpmore) vpMore = !vpMore; else if (d.vpt) VPO.t = flip(VPO.t, d.vpt); else if (d.vpgo) { vpGo(); return true; } else if (d.vpx) { vpClosed(); return true; } else return false;
  vpSave(); paint(); return true;
}
const vpHold = () => { try { return VPF.on || POP && !!window.parent.vpBusy && window.parent.vpBusy(); } catch (e) { return false; } }; // 練習視窗疊在上面時，這一頁先不要一直重算（關掉視窗時 pron.js 會叫 refresh）

/* ---------- 單獨的 practice.html：把發音練習視窗疊在這一頁上 ---------- */
const VPF = { el: null, ok: false, on: false };
function vpOpen() {
  VPF.on = true; document.documentElement.style.overflow = 'hidden'; stopQ();
  if (!(history.state && history.state.vp)) try { history.pushState({ vp: 1 }, ''); } catch (e) {} // 手機的返回鍵＝關視窗，不會離開這一頁
  if (VPF.ok) { VPF.el.style.display = ''; VPF.el.focus(); VPF.el.contentWindow.vpResume(); return; }
  let w = document.getElementById('vp-wait');
  if (!w) { w = document.createElement('div'); w.id = 'vp-wait'; w.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.5)'; w.innerHTML = `<div class="${bd} bg-white dark:bg-slate-900 p-4 text-sm">正在打開練習視窗… <button data-vpx="1" class="ml-3 underline">取消</button></div>`; document.body.appendChild(w); }
  if (VPF.el) VPF.el.remove();
  const f = VPF.el = document.createElement('iframe'); f.src = 'daily.html?vp=1'; f.title = '語音練習'; f.allow = 'microphone; autoplay';
  f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;background:transparent;z-index:99999;visibility:hidden'; document.body.appendChild(f);
}
function vpItems() { return VPALL; } // 給 iframe 用：題庫只讀一次
function vpUnwait() { const w = document.getElementById('vp-wait'); if (w) w.remove(); }
function vpReady(ok) { // iframe 準備好了
  vpUnwait(); if (!VPF.on || !ok) { vpClosed(); return; }
  VPF.ok = true; VPF.el.style.visibility = ''; VPF.el.focus();
}
function vpClosed() { // 視窗關掉（✕、Esc、點外面、返回鍵）
  VPF.on = false; vpUnwait(); document.documentElement.style.overflow = '';
  if (VPF.el) { if (VPF.ok) VPF.el.style.display = 'none'; else { VPF.el.remove(); VPF.el = null; } }
  try { sessionStorage.removeItem('vpQ'); sessionStorage.removeItem('vpI'); } catch (e) {}
  if (history.state && history.state.vp) history.back();
  refresh();
}
window.addEventListener('popstate', () => { if (!VPF.on) return; if (VPF.ok) VPF.el.contentWindow.prClose(); else vpClosed(); });
function vpGoWord(w) { // 在視窗裡選字按「看詳解」
  VPF.on = false; document.documentElement.style.overflow = ''; if (VPF.el) VPF.el.style.display = 'none'; uiSave(); try { sessionStorage.setItem('vocabFromV1', 'practice.html'); } catch (e) {}
  location.href = 'daily.html' + (w ? '#vocab=' + encodeURIComponent(w) : '');
}
async function vpAgain() { // practice.html 載入完：練到一半重新載入的、或從視窗去看詳解又回來的（vpB），接著做
  let o = null, re = false, bk = ''; try { bk = sessionStorage.getItem('vpB'); sessionStorage.removeItem('vpB'); } catch (e) {} try { o = JSON.parse(sessionStorage.getItem('vpQ') || 'null'); re = ((POP ? window.parent : window).performance.getEntriesByType('navigation')[0] || {}).type === 'reload'; } catch (e) {}
  if (!o) return;
  if ((re || bk) && o.back === (POP ? 'pop' : 'page')) try {
    await vpBank(); while (vpNeed()) await new Promise(r => setTimeout(r, 50));
    if (VPA.length === o.n) VPC = { L: o.x.map(j => typeof j === 'number' ? VPA[j] : j), seen: new Set(o.seen) };
    if (VPC) { vpStart(); return; }
  } catch (e) { console.error(e); }
  try { sessionStorage.removeItem('vpQ'); sessionStorage.removeItem('vpI'); } catch (e) {}
}
window.addEventListener('pageshow', e => { let b = ''; try { b = sessionStorage.getItem('vpB'); } catch (x) {} if (e.persisted && b) vpAgain(); }); // 用瀏覽器的返回鍵回來，頁面沒有重新載入
if (!POP) window.csBusy = () => VPF.on; // 練習中，雲端同步不要自動重新載入這一頁
