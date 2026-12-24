/* pronweak.js — 發音弱點紀錄（只記 Azure 評分的結果）
   依賴：pron.js 的 prOpen／prClose／prWc／prNorm；speak.js 的 skCtl／skSeg（沒有也能跑）；notes.js 的 dnToast／dnDownload；daily.js 的 esc。
   載入順序：放在 pron.js 之後。
   紀錄：localStorage「toeicPronWeakV1」＝[{ id, t, ... }]（key 以 toeic 開頭、每筆有 id → cloud-sync.js 自動依 id 合併，手機／電腦同步）
     單字：{ id:'w|cat', kind:'word', w, n, sum, recent:[最近5次分數], err:{Mispronunciation:n,Omission:n}, ph:{'æ':{n,sum}}, ctx:[最多3句], t }
     句子：{ id:'s|雜湊', kind:'sent', text, best, last, n, recent:[…], weak:[弱字], t }
   記錄規則（預設）：
     ・單字：該次分數 < 80、或被標念錯（Mispronunciation）／漏念（Omission）才「開始記錄」；已經有紀錄的字，之後每次出現都會更新（才追蹤得到進步）。多念（Insertion）不記。
     ・句子（4 個字以上）：整句 < 90 或有弱字才開始記錄；已有紀錄的句子每次都更新。
     ・已克服：最近連續 3 次 ≥ 90。之後又掉到 90 以下，自動回到弱點清單。 */
/* 樣式字串：speak.js 有就用它的，沒有就用備用樣式 */
const PW_CTL = (typeof skCtl !== 'undefined' && skCtl) || 'rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-1.5 text-sm cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800';
const pwSeg = on => (typeof skSeg === 'function') ? skSeg(on) : 'rounded-lg px-3 py-1.5 text-sm cursor-pointer border ' + (on ? 'bg-indigo-600 text-white border-indigo-600' : 'border-slate-300 dark:border-slate-600');
const PW_KEY = 'toeicPronWeakV1', PW_WEAK = 80, PW_OK = 90, PW_STREAK = 3;
const PW = { main: 'rec', tab: 'word', q: [], qi: -1, blobs: new Map(), show: 20 };
let PW_L = null;
const pwList = () => { if (PW_L) return PW_L; try { PW_L = JSON.parse(localStorage.getItem(PW_KEY) || '[]'); } catch (e) { PW_L = []; } if (!Array.isArray(PW_L)) PW_L = []; return PW_L; };
const pwSave = () => { try { localStorage.setItem(PW_KEY, JSON.stringify(pwList())); } catch (e) {} };
const pwEsc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pwHash = s => { let h = 5381; s = String(s); for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); };
const pwAvg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const pwOver = r => r.recent && r.recent.length >= PW_STREAK && r.recent.slice(-PW_STREAK).every(s => s >= PW_OK);
const pwRecent = r => pwAvg(r.recent || []);
const pwCol = s => s >= 80 ? '#16a34a' : s >= 60 ? '#d97706' : '#e11d48';

/* ---------- 記錄（prAzFinish 算完分數後呼叫）---------- */
function pwRecord(res, text, ctx) {
  try {
    const a = res && res.az; if (!a || !Array.isArray(a.words)) return;
    const L = pwList(), now = Date.now(), long = prWc(text) > 3, ctxS = long ? String(text).trim() : String(ctx || '').trim(), weakWords = [];
    let changed = false;
    a.words.forEach(w => {
      if (w.e === 'Insertion') return;
      const k = String(w.w || '').toLowerCase().replace(/[^a-z0-9'’-]/g, ''); if (!k) return;
      const om = w.e === 'Omission', s = om ? 0 : (+w.s || 0), bad = om || w.e === 'Mispronunciation' || s < PW_WEAK;
      let r = L.find(x => x.id === 'w|' + k);
      if (!r && !bad) return;
      if (bad) weakWords.push(k);
      if (!r) { r = { id: 'w|' + k, kind: 'word', w: k, n: 0, sum: 0, recent: [], err: {}, ph: {}, ctx: [] }; L.push(r); }
      r.n++; r.sum += s; r.recent = (r.recent || []).concat(s).slice(-5);
      if (w.e && w.e !== 'None') r.err[w.e] = (r.err[w.e] || 0) + 1;
      if (!om) (w.ph || []).forEach(p => {
        if (!p || !p.p) return;
        const o = r.ph[p.p] || (r.ph[p.p] = { n: 0, sum: 0 }); o.n++; o.sum += +p.s || 0;
        if (o.n > 20) { o.sum = o.sum * 20 / o.n; o.n = 20; }
        o.sum = Math.round(o.sum * 10) / 10;
      });
      if (ctxS && !(r.ctx || []).includes(ctxS)) r.ctx = (r.ctx || []).concat(ctxS).slice(-3);
      r.t = now; changed = true;
    });
    if (long) {
      const id = 's|' + pwHash(prNorm(text)), pct = Math.round(res.pct || 0);
      let r = L.find(x => x.id === id);
      if (r || pct < PW_OK || weakWords.length) {
        if (!r) { r = { id, kind: 'sent', text: String(text).trim(), best: 0, last: 0, n: 0, recent: [], weak: [] }; L.push(r); }
        r.n++; r.last = pct; r.best = Math.max(r.best || 0, pct); r.recent = (r.recent || []).concat(pct).slice(-5);
        r.weak = [...new Set(weakWords)]; r.t = now; changed = true;
      }
    }
    if (changed) { pwSave(); if (document.getElementById('pw-ov')) pwRender(); }
  } catch (e) { console.error('pwRecord', e); }
}

/* ---------- 統計 ---------- */
const pwWordPri = r => (100 - pwRecent(r)) * (1 + Math.min(r.n, 10) / 10) + Object.values(r.err || {}).reduce((x, y) => x + y, 0) * 3;
function pwWords(over) { return pwList().filter(r => r.kind === 'word' && pwOver(r) === over); }
function pwPhones() { // 所有單字的音素彙整 → [{ p, n, avg, words:[{w,avg}] }]（至少 3 次樣本）
  const m = new Map();
  pwList().filter(r => r.kind === 'word').forEach(r => Object.keys(r.ph || {}).forEach(p => {
    const o = r.ph[p]; if (!o || !o.n) return;
    const g = m.get(p) || { p, n: 0, sum: 0, words: [] }; g.n += o.n; g.sum += o.sum; g.words.push({ w: r.w, avg: o.sum / o.n }); m.set(p, g);
  }));
  return [...m.values()].filter(g => g.n >= 3).map(g => ({ p: g.p, n: g.n, avg: g.sum / g.n, words: g.words.sort((a, b) => a.avg - b.avg) })).sort((a, b) => a.avg - b.avg);
}

/* ---------- 動作 ---------- */
function pwSay(w) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(w); u.lang = 'en-US'; try { setVoice(u); } catch (e) {} u.rate = 0.9; speechSynthesis.speak(u); } catch (e) {} }
function pwPrac(text) { prOpen(text, null); }
function pwQueueBar() {
  let b = document.getElementById('pw-q');
  if (PW.qi < 0 || !PW.q.length) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('div'); b.id = 'pw-q'; document.body.appendChild(b); }
  b.style.cssText = 'position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:55;background:#4f46e5;color:#fff;border-radius:999px;padding:6px 14px;font:600 13px system-ui,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.35);display:flex;gap:10px;align-items:center;white-space:nowrap';
  const last = PW.qi >= PW.q.length - 1;
  b.innerHTML = `<span>🎯 弱點練習 ${PW.qi + 1}/${PW.q.length}</span><button onclick="pwQNext()" style="background:#fff;color:#4f46e5;border-radius:999px;padding:2px 10px">${last ? '完成' : '下一個 ⏭'}</button><button onclick="pwQEnd()" style="color:#fff" aria-label="結束">✕</button>`;
}
function pwQStart() {
  const L = pwWords(false).sort((a, b) => pwWordPri(b) - pwWordPri(a)).slice(0, 5);
  if (!L.length) { try { dnToast('目前沒有弱字，太棒了！'); } catch (e) {} return; }
  PW.q = L.map(r => r.w); PW.qi = 0; pwClose(); pwPrac(PW.q[0]); pwQueueBar();
}
function pwQNext() {
  if (PW.qi >= PW.q.length - 1) { pwQEnd(); try { dnToast('這一輪練完了'); } catch (e) {} return; }
  PW.qi++; pwPrac(PW.q[PW.qi]); pwQueueBar();
}
function pwQEnd() { PW.qi = -1; PW.q = []; pwQueueBar(); }
function pwDel(id) { if (!confirm('移除這筆紀錄？')) return; PW_L = pwList().filter(r => r.id !== id); pwSave(); pwRender(); }
function pwTab(t) { PW.tab = t; pwRender(); }
function pwExport() {
  const t = JSON.stringify({ app: 'toeic-pron-weak', v: 1, exported: Date.now(), items: pwList() }, null, 2), n = 'pron-weak-' + new Date().toISOString().slice(0, 10) + '.json';
  if (typeof dnDownload === 'function') dnDownload(n, t, 'application/json');
  else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'application/json' })); a.download = n; document.body.appendChild(a); a.click(); a.remove(); }
}
function pwClearAll() { if (!confirm('清空全部發音弱點紀錄？（無法復原）')) return; PW_L = []; pwSave(); pwRender(); }

/* ---------- 畫面 ---------- */
function pwOpen() {
  try { if (document.getElementById('pron-ov')) prClose(); } catch (e) {}
  let ov = document.getElementById('pw-ov');
  if (!ov) { ov = document.createElement('div'); ov.id = 'pw-ov'; document.body.appendChild(ov); }
  PW.show = 20;
  pwRender();
  if (typeof prDirLoad === 'function') prDirLoad().then(pwRender); // 電腦：先讀出已選過的資料夾
}
function pwClose() { try { prMineStop(); } catch (e) {} const ov = document.getElementById('pw-ov'); if (ov) ov.remove(); }
function pwMain(m) { try { prMineStop(); } catch (e) {} PW.main = m; pwRender(); }

/* ---------- 我的錄音檔（資料與存取都在 pron.js）---------- */
function pwLoadBlobs(list) { // 聲音先讀好：iPhone 要在點擊當下就能播
  const need = list.filter(o => !PW.blobs.has(o.id));
  if (!need.length) return;
  need.forEach(o => PW.blobs.set(o.id, undefined)); // undefined＝讀取中
  Promise.all(need.map(async o => { try { PW.blobs.set(o.id, await prAudioOf(o)); } catch (e) { PW.blobs.set(o.id, null); } })).then(pwRender);
}
function pwPlayRec(id) {
  if (prPlaying()) { const same = PR.playId === id; prMineStop(); pwRender(); if (same) return; try { dnToast('已停止，請再按一次播放'); } catch (e) {} return; }
  const b = PW.blobs.get(id);
  if (!b) { if (b === null) { PW.blobs.delete(id); pwRender(); } try { dnToast(b === null ? '讀不到檔案：電腦 push 後等幾分鐘再試' : '讀取中，請稍候'); } catch (e) {} return; }
  prPlayBlob(b, id); pwRender();
}
function pwMore() { PW.show += 20; pwRender(); }
function pwRecRow(o) {
  const ipa = o.ipa || prIpaOf(o.text); // 舊錄音沒存音標：從資料裡查（句子查不到就不顯示）
  const d = new Date(o.c), p = n => String(n).padStart(2, '0'), id = pwEsc(o.id), btn = `${PW_CTL} !px-2.5 !py-1 text-xs`;
  const on = prPlaying() && PR.playId === o.id, b = PW.blobs.get(o.id);
  const score = o.pct != null ? `<span style="font-weight:700;color:${pwCol(o.pct)}">${o.pct} 分</span>` : '<span class="text-xs text-slate-400">沒有分數</span>';
  return `<div style="border:1px solid rgba(148,163,184,.4);border-radius:10px;padding:8px 10px;margin-bottom:8px"><p class="${prWc(o.text) > 3 ? 'leading-relaxed' : 'text-base font-bold'} break-words">${pwEsc(o.text)}</p>${ipa ? `<p class="text-sm text-slate-500 break-words">${pwEsc(ipa)}</p>` : ''}<div class="flex flex-wrap items-center gap-2 mt-1.5">${score}<span class="text-xs text-slate-500">${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())} ${o.file ? '☁' : '📱本機'}</span><span class="ml-auto flex items-center gap-1.5"><button onclick="pwPlayRec('${id}')" class="${btn}">${on ? '⏹ 停止' : b === undefined ? '⏳' : '▶ 播放'}</button><button onclick="pwPrac(this.dataset.t)" data-t="${pwEsc(o.text)}" class="${btn}">🎯 練習</button><button onclick="prDlRec('${id}')" class="${btn}" aria-label="下載">⬇</button><button onclick="prDelRec('${id}')" class="${btn}" style="color:#e11d48;font-weight:700">刪除</button></span></div></div>`;
}
function pwRecBody() {
  const L = prRecAll(), shown = L.slice(0, PW.show);
  pwLoadBlobs(shown);
  let tools = '';
  if (prCanDir()) {
    const nw = prLsGet(PR_LOC).length, nd = prLsGet(PR_IDX).filter(o => o.del && !o.p).length;
    if (nw) tools += `<button onclick="prWriteAll().then(pwRender)" class="${PW_CTL}">📁 寫入資料夾（${nw}）</button>`;
    if (nd) tools += `<button onclick="prPurge().then(pwRender)" class="${PW_CTL}">🧹 清除已刪除的檔案（${nd}）</button>`;
  }
  return (tools ? `<div class="flex flex-wrap gap-2 mb-3">${tools}</div>` : '') +
    (L.length ? `<p class="text-xs text-slate-500 mb-2">共 ${L.length} 筆，新的在前面。</p>` + shown.map(pwRecRow).join('') : '<p class="text-sm text-slate-500 text-center py-10">還沒有錄音。在發音練習視窗按「💾 存檔」，就會出現在這裡。</p>') +
    (L.length > shown.length ? `<div class="text-center"><button onclick="pwMore()" class="${PW_CTL}">顯示更多</button></div>` : '');
}
const pwDots = r => (r.recent || []).map(s => `<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${pwCol(s)}" title="${Math.round(s)} 分"></span>`).join(' ');
const pwErr = r => Object.keys(r.err || {}).map(k => `<span style="font-size:11px;padding:1px 6px;border-radius:4px;border:1px solid #94a3b8;color:#64748b">${k === 'Mispronunciation' ? '念錯' : k === 'Omission' ? '漏念' : pwEsc(k)} ${r.err[k]}</span>`).join(' ');
function pwWordRow(r) {
  const avg = Math.round(r.n ? r.sum / r.n : 0), rec = Math.round(pwRecent(r)), w = pwEsc(r.w);
  const weakPh = Object.keys(r.ph || {}).map(p => ({ p, a: r.ph[p].sum / r.ph[p].n })).filter(o => o.a < PW_WEAK).sort((a, b) => a.a - b.a).slice(0, 4).map(o => `<span style="font-size:12px;color:${pwCol(o.a)};font-weight:700">${pwEsc(o.p)} ${Math.round(o.a)}</span>`).join(' ');
  return `<div style="border:1px solid rgba(148,163,184,.4);border-radius:10px;padding:8px 10px;margin-bottom:8px"><div class="flex flex-wrap items-center gap-2"><b class="text-base">${w}</b><span style="font-weight:700;color:${pwCol(rec)}">近期 ${rec}</span><span class="text-xs text-slate-500">平均 ${avg}・練習 ${r.n} 次</span><span class="ml-auto flex items-center gap-1.5"><button onclick="pwSay('${w}')" class="${PW_CTL} !px-2.5 !py-1 text-xs">🔊</button><button onclick="pwPrac('${w}')" class="${PW_CTL} !px-2.5 !py-1 text-xs">🎯 練習</button><button onclick="pwDel('${pwEsc(r.id)}')" class="text-xs text-slate-400 px-1" aria-label="移除">✕</button></span></div><div class="flex flex-wrap items-center gap-2 mt-1.5">${pwDots(r)}${pwErr(r)}${weakPh ? '<span class="text-xs text-slate-500">弱音：</span>' + weakPh : ''}</div>${(r.ctx || []).length ? `<p class="text-xs text-slate-500 mt-1.5 break-words">例：${pwEsc(r.ctx[r.ctx.length - 1])}</p>` : ''}</div>`;
}
function pwSentRow(r) {
  const t = pwEsc(r.text);
  return `<div style="border:1px solid rgba(148,163,184,.4);border-radius:10px;padding:8px 10px;margin-bottom:8px"><p class="leading-relaxed break-words">${t}</p><div class="flex flex-wrap items-center gap-2 mt-1.5"><span style="font-weight:700;color:${pwCol(r.last)}">最近 ${r.last}</span><span class="text-xs text-slate-500">最高 ${r.best}・練習 ${r.n} 次</span>${pwDots(r)}<span class="ml-auto flex items-center gap-1.5"><button onclick="pwPrac(this.dataset.t)" data-t="${t}" class="${PW_CTL} !px-2.5 !py-1 text-xs">🎯 重練</button><button onclick="pwDel('${pwEsc(r.id)}')" class="text-xs text-slate-400 px-1" aria-label="移除">✕</button></span></div>${(r.weak || []).length ? `<p class="text-xs mt-1.5 text-slate-500">拖後腿的字：${r.weak.map(w => `<button onclick="pwPrac('${pwEsc(w)}')" style="color:#e11d48;font-weight:700;margin-right:6px">${pwEsc(w)}</button>`).join('')}</p>` : ''}</div>`;
}
function pwPhoneRow(g) {
  return `<div style="border:1px solid rgba(148,163,184,.4);border-radius:10px;padding:8px 10px;margin-bottom:8px"><div class="flex flex-wrap items-center gap-3"><span style="font-size:22px;font-weight:700;color:${pwCol(g.avg)}">${pwEsc(g.p)}</span><span style="font-weight:700;color:${pwCol(g.avg)}">平均 ${Math.round(g.avg)}</span><span class="text-xs text-slate-500">樣本 ${g.n} 次・${g.words.length} 個字</span></div><div class="flex flex-wrap gap-2 mt-1.5">${g.words.filter(o => o.avg < PW_OK).slice(0, 8).map(o => `<button onclick="pwPrac('${pwEsc(o.w)}')" class="${PW_CTL} !px-2 !py-0.5 text-xs">${pwEsc(o.w)} <b style="color:${pwCol(o.avg)}">${Math.round(o.avg)}</b></button>`).join('')}</div></div>`;
}
function pwRender() {
  const ov = document.getElementById('pw-ov'); if (!ov) return;
  const tab = PW.tab, W = pwWords(false).sort((a, b) => pwWordPri(b) - pwWordPri(a)), P = pwPhones(), S = pwList().filter(r => r.kind === 'sent' && !pwOver(r)).sort((a, b) => a.last - b.last), D = pwList().filter(r => pwOver(r)).sort((a, b) => b.t - a.t);
  const tb = (k, n, c) => `<button onclick="pwTab('${k}')" class="${pwSeg(tab === k)} !py-1.5">${n} <span class="opacity-70">${c}</span></button>`;
  let body = '';
  if (tab === 'word') body = W.length ? W.map(pwWordRow).join('') : '<p class="text-sm text-slate-500 text-center py-10">還沒有弱字。用 Azure 評分練習後，念不準的字會自動記在這裡。</p>';
  else if (tab === 'phone') body = (P.length ? '<p class="text-xs text-slate-500 mb-2">把所有弱字拆成音素彙整（樣本 ≥ 3 次才列），由最弱的音開始。點單字直接練習。</p>' + P.map(pwPhoneRow).join('') : '<p class="text-sm text-slate-500 text-center py-10">音素樣本還不夠（同一個音至少要出現 3 次）。多練習幾個字後就會出現。</p>');
  else if (tab === 'sent') body = S.length ? S.map(pwSentRow).join('') : '<p class="text-sm text-slate-500 text-center py-10">還沒有弱句。</p>';
  else body = D.length ? '<p class="text-xs text-slate-500 mb-2">最近連續 ' + PW_STREAK + ' 次 ≥ ' + PW_OK + ' 分。之後又掉下去會自動回到弱點清單。</p>' + D.map(r => r.kind === 'word' ? pwWordRow(r) : pwSentRow(r)).join('') : '<p class="text-sm text-slate-500 text-center py-10">還沒有已克服的項目。</p>';
  const weak = `
    <div class="flex flex-wrap items-center gap-2 mb-3"><button onclick="pwQStart()" ${W.length ? '' : 'disabled'} class="${PW_CTL} ${W.length ? '' : 'opacity-40'}">🎯 連續練習最弱 5 個</button><button onclick="pwExport()" class="${PW_CTL}">匯出 JSON</button></div>
    <div class="flex flex-wrap gap-2 mb-3">${tb('word', '弱字', W.length)}${tb('phone', '弱音', P.length)}${tb('sent', '弱句', S.length)}${tb('done', '已克服', D.length)}</div>
    ${body}
    <p class="mt-3 text-[0.6875rem] text-slate-400 text-center">只記錄 Azure 評分的結果（單字 &lt; ${PW_WEAK} 分或念錯／漏念開始記；連續 ${PW_STREAK} 次 ≥ ${PW_OK} 分算已克服）。紀錄會跨裝置同步。<button onclick="pwClearAll()" class="underline ml-1">清空</button></p>`;
  const mt = (k, n) => `<button onclick="pwMain('${k}')" class="${pwSeg(PW.main === k)} !py-1.5 flex-1">${n}</button>`;
  const sc = ov.querySelector('[data-pw-scroll]'), top = sc ? sc.scrollTop : 0;
  ov.innerHTML = `<div class="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/50" onclick="if(event.target===this)pwClose()"><div data-pw-scroll class="w-full md:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-2xl md:rounded-2xl bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 p-5 shadow-xl" style="padding-bottom:max(1.25rem,env(safe-area-inset-bottom))">
    <div class="flex items-center justify-between gap-2 mb-3"><h3 class="font-bold">🎙 我的錄音</h3><button onclick="pwClose()" class="text-slate-400 hover:text-slate-600 text-2xl leading-none px-1 cursor-pointer" aria-label="關閉">×</button></div>
    <div class="flex gap-2 mb-3">${mt('rec', '我的錄音檔')}${mt('weak', '發音弱點')}</div>
    ${PW.main === 'rec' ? pwRecBody() : weak}
  </div></div>`;
  ov.querySelector('[data-pw-scroll]').scrollTop = top;
}

/* 側欄入口已移到 daily.js 的 pwSideBtn()（放在「單字練習」上方） */
