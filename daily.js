/* 7 大主題輪動常數（D8＝我的專案：自備文本、選填，不計入每週進度／下一篇建議） */
const THEMES = [
  '辦公室與商務溝通',
  '差旅、交通、餐飲與休閒',
  '求職、人資與職涯',
  '採購、製造與供應鏈',
  '行銷、銷售與客服',
  '財務、合約與商業管理',
  '會議、簡報與提案',
  '我的專案（自備文本）'
];
const CORE_DAYS = 7; // D1–D7 為每週固定輪動；D8 為選填
/* 各 D 的子題材輪替清單（與 daily.json 的 _spec.subtopics 保持一致） */
const SUBTOPICS = {"D1": ["郵件與備忘錄", "公告與公司規定", "設備與設施維修", "電話與語音留言", "辦公資訊系統與用品", "訪客與安全門禁"], "D2": ["航班與機場", "訂房與住宿", "交通異動與租車", "餐廳訂位與宴請", "出差行程與參展", "休閒娛樂與旅遊", "天氣與行程"], "D3": ["徵才廣告", "履歷與面試", "升遷與績效", "薪資與福利", "培訓與工作坊", "健康與醫療保險"], "D4": ["訂貨與採購", "運送與物流", "貿易與報關", "庫存與發票", "材料與品質檢驗", "供應商評選", "製造與生產線"], "D5": ["廣告與促銷", "客訴與退換貨", "市場調查與客戶回饋", "展覽與活動", "公益與社區行銷", "零售與電商"], "D6": ["合約條款", "預算與成本", "銀行與帳單", "稽核與報告", "投資與經濟趨勢", "保險與稅務", "房地產與租賃"], "D7": ["專案提案", "成果報告", "新產品簡報", "環保與永續提案", "社區與都市發展", "公司政策說明"]};

/* 題庫資料 */


/* 題庫資料由 daily.json 載入（生成規則見 daily.json 的 _spec，題目在 items） */
let DATA = [], LIB = null; // LIB＝「TSL 字庫」虛擬項目（library:true、week 0）：裝沒有文章的 TSL 字的通用詳解。不放進 DATA，所以週次表、統計、mp3／timing 都看不到它
const isLib = x => !!(x && x.library);
function setItems(items) { LIB = items.find(isLib) || null; DATA = items.filter(x => !isLib(x)); projSet(DATA); try { scPurge(); } catch (e) { console.error(e); } try { extPull(); } catch (e) { console.error(e); } }
const itemsOf = j => Array.isArray(j) ? j : (j && j.items) || []; // daily.json 可為陣列，或 { _spec, items }

/* 狀態管理 */
const KEY = 'toeicCoachV2';
let S = { dark: false, ans: {}, saved: {}, gen: {} };
try { S = Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch(e){}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(bmOut(S))); } catch(e){} bmPost(); }; // bmOut：題庫裡的入庫不存回雲端（bankmarks.js）
/* 一次性搬家：舊的 w{N}d8 → w1d8-{N}（作答、語音、入庫、回報、草稿、上次位置）。做過會記在 S.d8mig，不會重複 */
const D8_RE = /^w(\d+)d8(?!\d|-\d)/;
function d8Walk(v) {
  if (Array.isArray(v)) return v.map(d8Walk);
  if (v && typeof v === 'object') { const o = {}; Object.keys(v).forEach(k => { o[d8Key(k)] = d8Walk(v[k]); }); return o; }
  return typeof v === 'string' && v.length <= 60 ? d8Key(v) : v;
}
function d8Key(s) { const m = D8_RE.exec(s); return m ? 'w1d8-' + m[1] + s.slice(m[0].length) : s; }
(function d8Migrate() {
  try {
    if (S.d8mig) return;
    const keep = S.dark; S = Object.assign({ dark: false, ans: {}, saved: {}, gen: {} }, d8Walk(S));
    if (S.last && S.last.d == 8 && S.last.w > 1) S.last = { w: 1, d: 7 + Number(S.last.w) };
    S.dark = keep; S.d8mig = 1; save();
    const raw = localStorage.getItem('toeicDailyDrafts'); if (raw) localStorage.setItem('toeicDailyDrafts', JSON.stringify(d8Walk(JSON.parse(raw))));
  } catch (e) {}
})();

let cur = { w: 1, d: 1, view: 'launch', showTranscript: false }; /* cur.hl：文章裡的單字標示，預設開（只有 === false 才是關），每次換頁、重設 cur 都不受影響 */
/* D8＝專案：每一週的 D8 是一個專案（W1＝第 1 個專案、W2＝第 2 個…）。專案內第 1、2、3 篇存成 day 8、9、10…，id 是 w{週}d8-1、w{週}d8-2…（資料仍是整數 week/day，其他 js 不用改） */
const d8n = x => x.day >= 8 ? x.day - 7 : 0;
const dShow = x => d8n(x) ? '8-' + d8n(x) : x.day; // 顯示用的「天」：專案文章 8-1、8-2…，其他 1–7
const dTh = d => Math.min(d, 8) - 1; // 主題索引：day 9 以上都屬於 D8 專案
/* 專案文章的編號、名稱、屬於哪一本都在 projects.js（projOf、wdLab），畫面上不叫 D8；給 AI 的提示詞仍用真正的 week／day */
const projName = x => projOf(x.week).name || String(x.project || '').trim() || '新專案';
const volOf = x => d8n(x) ? projOf(x.week).vol : 'daily';
const volCmp = (a, b) => (d8n(a) && d8n(b) ? projOf(a.week).no - projOf(b.week).no : a.week - b.week) || a.day - b.day; // 同一本裡的順序
const volIdx = x => { const i = volList().findIndex(v => v.id === volOf(x)); return i < 0 ? 99 : i; };
const artCmp = (a, b) => volIdx(a) - volIdx(b) || volCmp(a, b); // 畫面列表用：Toeic Daily → 工作專案本 → 口說練習本 → …，同一本照編號
const thName = x => x && x.week && x.day > CORE_DAYS ? projName(x) : THEMES[dTh(x ? x.day : 1)]; // 專案文章用專案名當標題
const idOf = x => `w${x.week}d${dShow(x)}`;
const AUDIO_DIR = 'audio/daily/'; // daily 的 mp3 放這個資料夾（題目有 audio 欄位時以該欄位為準）
const audioPath = x => x.audio || AUDIO_DIR + idOf(x) + '.mp3';
const audioSrc = x => audioPath(x) + (AU.idx && AU.idx.v ? '?v=' + AU.idx.v : ''); // AU / auLoad / auCopy 來自 audio.js（audio/index.json 由 scan_audio_更新音檔索引.py 產生）
// 複製全文用：兩人以上對話時，行首的「人名:」改成「(人名:)」，避免被當成要唸出來的字
const spkParen = t => { t = String(t || ''); const re = /^([A-Z][A-Za-z.'\- ]{0,20}):(?=\s|$)/gm; const names = new Set((t.match(re) || []).map(m => m.slice(0, -1))); return names.size >= 2 ? t.replace(re, '($1:)') : t; };
const dyHas = x => !!(AU.idx && AU.idx.daily && (AU.idx.daily.complete || []).includes(idOf(x)));
const find = (w, d) => DATA.find(x => x.week == w && x.day == d) || (LIB && LIB.week == w && LIB.day == d ? LIB : undefined);
const L = 'ABCD';

/* 聲音：優先 Zoe（增強/高品質），找不到就挑分數最高的英文語音 */
const VBAD=/novelty|fred|albert|bad news|good news|bahh|bells|boing|bubbles|cellos|jester|organ|superstar|trinoids|whisper|wobble|zarvox|junior|ralph|kathy|grandma|grandpa|eddy|flo|reed|rocko|sandy|shelley/i;
const vsc=v=>{const n=v.name+' '+v.voiceURI;let s=0;if(/premium|enhanced|增強|高品質|進階|natural|online/i.test(n))s+=10;if(/google/i.test(n))s+=5;if(/^en[-_]US$/i.test(v.lang))s+=3;if(/^en[-_](IN|ZA|IE|SG|PH)$/i.test(v.lang))s-=5;if(VBAD.test(v.name))s-=50;return s};
const isTZ=v=>!!v&&/\b(Tom|Zoe)\b/i.test(v.name);
const bestVoice=()=>{try{const vs=speechSynthesis.getVoices().filter(v=>/^en/i.test(v.lang)).sort((a,b)=>vsc(b)-vsc(a));return vs.find(v=>/^en[-_]US$/i.test(v.lang)&&/\bZoe\b/i.test(v.name))||vs[0]||null}catch(e){return null}};
const setVoice=u=>{const v=bestVoice();u.lang=v?v.lang:'en-US';if(v)u.voice=v};
const Sp = { hlIdx:-2, au:null, mode:'', id:null, text:'', st:'idle', offset:0, pos:0, gotB:false, t0:0, cps:0, tok:0, rate:0.9, speed:1, stopAt:null, one:true, flow:'stop', ext:true, jumpIdx:-1, endIdx:null };
try { Sp.one = localStorage.getItem('dailyone') !== '0'; const f = localStorage.getItem('dailyflow'); Sp.flow = FLOWS.some(r => r[0] === f) ? f : !Sp.one && localStorage.getItem('dailynext') === '1' ? 'art' : 'stop'; Sp.ext = localStorage.getItem('dailyflowext') !== '0'; } catch(e) {} // one：點句子後播完該句就暫停（預設開）；flow：播完後接什麼（playlist.js；舊的「連續聽」＝art）
const SP_SPEEDS = [0.75, 1, 1.25];
try { const v = parseFloat(localStorage.getItem('dailyspeed')); if (SP_SPEEDS.includes(v)) Sp.speed = v; } catch(e) {}
Sp.rate = Math.max(0.5, Math.min(2, 0.9 * Sp.speed)); // 語音合成：1× ＝ 原本的 0.9
function spSetSpeed(v) {
  v = parseFloat(v); if (!SP_SPEEDS.includes(v)) return;
  Sp.speed = v; Sp.rate = Math.max(0.5, Math.min(2, 0.9 * v));
  try { localStorage.setItem('dailyspeed', v); } catch(e) {}
  if (Sp.au) { try { Sp.au.defaultPlaybackRate = v; Sp.au.playbackRate = v; } catch(e) {} }       // mp3：立即生效
  else if (Sp.mode === 'tts' && Sp.st === 'playing') { spCps(); const p = spSnap(Math.round(spNow())); Sp.cps = 0; spRun(p); } // 語音合成：從目前位置換速度重播
  else Sp.cps = 0;
  if (WL) WL.au.defaultPlaybackRate = WL.au.playbackRate = v; // 正在播單字詳解（playlist.js）
  spUI();
}
/* 機器發音提示：只要走到語音合成（沒有 mp3），就跳一個 🤖 提示並記進 TTS_LOG。
   在 Console 輸入 ttsLog() 可看到這次開啟頁面以來「哪些字／句是機器念的」與原因，方便你去補 mp3。 */
const TTS_LOG = []; let _ttsAt = 0;
function ttsNote(text, why) {
  try { TTS_LOG.push({ t: new Date().toLocaleTimeString(), why: why || '沒有 mp3', text: String(text || '').slice(0, 80) }); } catch (e) {}
  const n = Date.now(); if (n - _ttsAt < 1200) return; _ttsAt = n; // 連續觸發（例如逐句點播）不洗版
  if (typeof dnToast === 'function') dnToast('🤖 機器發音：' + (why || '沒有 mp3'));
}
window.ttsLog = () => { console.table(TTS_LOG); return TTS_LOG.map(r => r.text).join('\n'); };
const speak = (text, ext, why) => { // 單字發音（一次性，不含控制列）；ext＝呼叫端已建立的「結束脈動」函式；why＝為什麼用機器念
  const done = ext || spkBtn();
  ttsNote(text, why);
  try { spStop(); const u = new SpeechSynthesisUtterance(text); setVoice(u); u.rate=0.9; u.onend = u.onerror = done; speechSynthesis.speak(u); }
  catch(e) { done(); alert('您的瀏覽器不支援即時語音朗讀'); }
};
const spSnap = i => { while (i > 0 && !/\s/.test(Sp.text[i-1])) i--; return i; };
function spNow() {
  if (Sp.st !== 'playing' || Sp.gotB) return Sp.pos;
  return Math.min(Sp.text.length, Sp.offset + (Date.now()-Sp.t0)/1000 * (Sp.cps || 14*Sp.rate));
}
function spCps() { // 每秒朗讀字元數（有邊界事件時實測，否則估算）
  const el = (Date.now()-Sp.t0)/1000;
  if (Sp.st === 'playing' && Sp.gotB && el > 2 && Sp.pos > Sp.offset) Sp.cps = (Sp.pos-Sp.offset)/el;
  return Sp.cps || 14*Sp.rate;
}
function spRun(from, end) { // end＝只念到這個字元位置就暫停（單句模式）
  try {
    speechSynthesis.cancel();
    const tok = ++Sp.tok;
    from = Math.max(0, Math.min(from, Sp.text.length));
    const u = new SpeechSynthesisUtterance(end ? Sp.text.slice(from, end) : Sp.text.slice(from));
    setVoice(u); u.rate = Sp.rate;
    UX.fin = ''; Sp.endIdx = null; Sp.offset = from; Sp.pos = from; Sp.gotB = false; Sp.t0 = Date.now(); Sp.st = 'playing';
    u.onboundary = e => { if (tok === Sp.tok) { Sp.gotB = true; Sp.pos = from + e.charIndex; } };
    u.onend = () => { if (tok === Sp.tok) { if (end) { Sp.st = 'paused'; Sp.pos = end; spMarkEnd(end, true); } else { if (!from && !spQuiet) lisAdd(Sp.id); if (!spQuiet && uxEnded(new Audio())) return; Sp.st = 'idle'; Sp.pos = 0; spUI(); uxFin(Sp.id); return; } spUI(); } };
    u.onerror = e => { if (tok === Sp.tok && e.error !== 'canceled' && e.error !== 'interrupted') { Sp.st = 'idle'; spUI(); } };
    speechSynthesis.speak(u);
  } catch(e) { alert('您的瀏覽器不支援即時語音朗讀'); Sp.st = 'idle'; }
  spUI();
}
function spAudioFail(au) { // 找不到／無法播放 mp3 → 自動改用瀏覽器語音合成
  if (Sp.au !== au) return;
  Sp.au = null; Sp.mode = 'tts'; spRun(0);
  try { TTS_LOG.push({ t: new Date().toLocaleTimeString(), why: 'mp3 讀不到', text: Sp.id + '（整篇）' }); } catch (e) {}
  if (typeof dnToast === 'function') dnToast('🤖 mp3 讀不到，改用機器發音');
}
function spWire(au, x) { // 播放器的事件（第一次播放、連續聽換下一篇共用）
  const id = idOf(x); Sp.au = au; UX.fin = '';
  au.ontimeupdate = () => { if (Sp.au === au) { lisTick(au, x); spHl(id, au.currentTime); uxPlaySave(2000); if (uxTail(au, x)) { au.pause(); au.onended(); } } };
  au.onseeking = () => { if (Sp.au === au) LIS.at = null; }; // 跳到別處：中間跳過的不算聽過
  au.onended = () => { if (Sp.au !== au) return; lisTick(au, x); lisSave(); const q = spQuiet; if (!q) uxPlayDel(id); if (uxEnded(au)) return; Sp.au = null; Sp.mode = ''; Sp.st = 'idle'; Sp.id = null; spClearHl(); spUI(); if (!q) uxFin(id); };
  au.onerror = () => spAudioFail(au);
  au.onplaying = () => { if (Sp.au === au && Sp.st === 'loading') { Sp.st = 'playing'; spUI(); } };
  au.onpause = () => { if (Sp.au === au && Sp.st === 'playing' && !au.ended) { Sp.st = 'paused'; uxPlaySave(); spUI(); } }; // 被系統暫停（來電、拔耳機）：按鈕跟著變
}
function spPlay(au) {
  au.play().catch(e => {
    if (e.name === 'NotAllowedError') { if (Sp.au === au) { Sp.st = 'paused'; spUI(); if (typeof dnToast === 'function') dnToast('瀏覽器擋住自動播放，請再按一次 ▶'); } }
    else if (e.name !== 'AbortError') spAudioFail(au);
  });
}
function spToggle(id, startAt, stopAt, quiet) {
  flDrop(); spQuiet = !!quiet; Sp.endIdx = null; // 播放／暫停／繼續；startAt = 從指定秒數開始（點句子時使用）
  spFollowSet(true);
  if (Sp.id !== id) {
    spStop(); const x = DATA.find(d => idOf(d) === id);
    Sp.id = id; Sp.text = x.passage; Sp.cps = 0; Sp.stopAt = stopAt || null;
    const au = new Audio(audioSrc(x));
    try { au.defaultPlaybackRate = Sp.speed; au.playbackRate = Sp.speed; au.preservesPitch = true; au.webkitPreservesPitch = true; } catch(e) {}
    Sp.au = au; Sp.mode = 'audio'; Sp.st = 'loading'; // 先顯示「載入中」，真的出聲（playing 事件）才切成播放中
    if (startAt) { const go = () => { try { au.currentTime = startAt; } catch (e) {} }; au.addEventListener('loadedmetadata', go, { once: true }); }
    else if (startAt == null) uxPlayFrom(au, x); // 按「播放」：從上次聽到的地方接著播
    spWire(au, x); spPlay(au);
    spUI(); return;
  }
  if (Sp.mode === 'audio') {
    if (Sp.st === 'playing' || Sp.st === 'loading') { Sp.au.pause(); Sp.st = 'paused'; uxPlaySave(); } else { Sp.au.play(); Sp.st = 'playing'; }
    spUI(); return;
  }
  if (Sp.st === 'playing') { spCps(); Sp.pos = spNow(); Sp.tok++; speechSynthesis.cancel(); Sp.st = 'paused'; spUI(); }
  else spRun(Sp.st === 'paused' ? Sp.pos : 0);
}
function spBack() { spSkip(-4); } // 倒轉 4 秒：mp3 為精準倒轉，語音合成為估算
function spMarkEnd(end, tts) { // 單句模式播完暫停：記住剛播完的是哪一句，讓上一句／下一句以它為基準
  const x = DATA.find(d => idOf(d) === Sp.id), tm = x && tmOf(x); Sp.endIdx = null; if (!tm) return;
  tm.forEach((s, i) => { if (tts ? s.to === end : Math.abs(spSentEnd(x, i) - end) < 1e-6) Sp.endIdx = i; });
}
function spSkip(sec, keep) {
  Sp.jumpIdx = -1; Sp.endIdx = null; // 前後跳 sec 秒（負數＝倒轉）。keep＝true：暫停中就維持暫停（鍵盤用）；mp3 精準，語音合成為估算
  if (Sp.st === 'idle' || !Sp.id) return;
  Sp.stopAt = null;
  if (Sp.mode === 'audio' && Sp.au) {
    const a = Sp.au, d = a.duration, t = a.currentTime + sec;
    try { a.currentTime = Math.max(0, isFinite(d) ? Math.min(Math.max(0, d - 0.2), t) : t); } catch (e) {}
    if (Sp.st === 'paused' && !keep) { a.play(); Sp.st = 'playing'; }
    spUI(); return;
  }
  const to = spSnap(Math.max(0, Math.min(Math.max(0, Sp.text.length - 1), Math.round(spNow() + spCps() * sec))));
  if (Sp.st === 'paused' && keep) { Sp.pos = to; spUI(); } else spRun(to);
}
const SP_LEAD = 0.45; // 跳句：句首再多往前 SP_LEAD 秒
function spSentGo(dir) { // dir＝-1 上一句／+1 下一句（需要 timing；沒有 timing 就退回前後 4 秒）。回傳 false＝沒有可跳的句子
  if (Sp.st === 'idle' || !Sp.id) return false;
  const x = DATA.find(d => idOf(d) === Sp.id), tm = x && x.timing && tmOk(x) ? tmOf(x) : null, lead = s => Math.min(SP_LEAD, s.ld != null ? s.ld : SP_LEAD);
  if (!tm || !tm.length) { spSkip(dir * 4); return true; }
  const audio = Sp.mode === 'audio' && Sp.au;
  let idx = -1, to;
  if (audio) {
    const t = Sp.au.currentTime;
    tm.forEach((s, i) => { if (s.start - lead(s) <= t + 0.05) idx = i; });
  } else {
    const f = spNow();
    tm.forEach((s, i) => { if (s.from != null && s.from <= f) idx = i; });
  }
  // ↑／⏮：這一句播完了（停在句尾）→ 重播這一句（可連按，一直重播同一句）；還沒播完 → 跳回上一句。↓：下一句開頭
  const fin = Sp.st === 'paused' && Sp.endIdx != null; // 剛播完一句、停在句尾
  if (fin) idx = Sp.endIdx;
  Sp.endIdx = null;
  to = dir > 0 ? idx + 1 : (fin ? idx : idx - 1);
  if (to >= tm.length) return false;
  to = Math.max(0, to);
  spFollowSet(true);
  if (audio) {
    Sp.stopAt = Sp.one ? spSentEnd(x, to) : null;
    try { Sp.au.currentTime = Math.max(0, tm[to].start - lead(tm[to])); } catch (e) {}
    if (Sp.st === 'paused') { Sp.au.play(); Sp.st = 'playing'; }
    spUI();
  } else spRun(tm[to].from, Sp.one && tm[to].to ? tm[to].to : undefined);
  return true;
}
function spStop() {
  flHold(); // 正在播單字詳解：先暫停
  uxPlaySave();
  Sp.jumpIdx = -1; Sp.endIdx = null; Sp.stopAt = null; Sp.tok++; Sp.st = 'idle'; Sp.pos = 0; Sp.id = null; Sp.mode = ''; spClearHl();
  if (Sp.au) { Sp.au.onerror = null; Sp.au.onended = null; Sp.au.pause(); Sp.au = null; }
  try { speechSynthesis.cancel(); } catch(e) {}
  spUI();
}
function spHtml(id) {
  const mine = Sp.id === id && Sp.st !== 'idle', playing = Sp.id === id && Sp.st === 'playing', loading = Sp.id === id && Sp.st === 'loading';
  // 主要操作列：倒轉／播放／單句連播（大按鈕）＋語速下拉（一格）。手機四欄填滿，桌面固定寬度
  const base = 'flex flex-col items-center justify-center gap-1 min-w-0 w-full h-14 md:flex-row md:gap-1.5 rounded-xl text-xs font-bold leading-none whitespace-nowrap transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ';
  const soft = base + 'bg-indigo-50 hover:bg-indigo-100 text-indigo-600 dark:bg-indigo-950 dark:hover:bg-indigo-900 dark:text-indigo-300';
  const on = base + 'bg-indigo-600 text-white';
  const line = base + 'border-2 border-indigo-500 bg-white hover:bg-indigo-50 text-indigo-700 dark:bg-slate-900 dark:hover:bg-indigo-950 dark:text-indigo-200';
  const ic = c => `<span class="text-xl md:text-base leading-none" aria-hidden="true">${c}</span>`;
  const tip = Sp.mode === 'audio' ? '音檔' : '語音合成';
  const wl = WL && idOf(WL.x) === id, wlGo = wl && WL.st === 'playing'; // 正在播這篇的單字詳解：播放鈕改成控制單字
  const at = mine ? 0 : uxPlayAt(id); // 上次聽到的秒數（沒有＝0）
  const font = typeof rdBarH === 'function' ? rdBarH() : '';
  return `<div class="sp-grid grid gap-2 w-full md:flex-1 md:min-w-[18rem] md:max-w-[26rem]">
        <button id="sp-back" onclick="spBack()" ${!mine ? 'disabled' : ''} title="倒轉 4 秒（鍵盤 ←）" aria-label="倒轉 4 秒（鍵盤 ←）" class="${soft}">${ic('⏪')}<span>4 秒</span></button>
        <button id="sp-play" onclick="${wl ? 'flToggle()' : `spToggle('${id}')`}" title="${wl ? '單字詳解' : mine ? tip : at ? '從上次聽到的 ' + uxClock(at) + ' 接著播' : ''}（鍵盤 空白鍵）" class="${playing || loading || wlGo ? on : soft}${loading ? ' animate-pulse' : ''}">${ic(loading ? '⏳' : playing || wlGo ? '⏸' : '▶')}<span>${loading ? '載入' : playing || wlGo ? '暫停' : (mine || wl ? '繼續' : at ? '接著聽' : '播放')}${mine && Sp.mode === 'tts' ? '<span title="沒有 mp3，目前是機器發音">🤖</span>' : ''}</span></button>
        <button id="sp-top" onclick="uxRestart('${id}')" title="整篇從頭播" aria-label="整篇從頭播" class="${soft}">${ic('⏮')}<span>從頭播</span></button>
        <button id="sp-one" onclick="spOneSet()" aria-pressed="${Sp.one}" title="${Sp.one ? '目前：點句子只播該句，播完暫停（點一下改成連播）' : '目前：點句子從該句一直播到文章結束（點一下改成單句）'}" class="${line}">${ic(Sp.one ? '🔂' : '🔁')}<span>${Sp.one ? '單句' : '連播'}</span></button>
        <div class="flex flex-col gap-1 min-w-0 h-14">
          <select id="sp-speed" onchange="this.blur(); spSetSpeed(this.value)" aria-label="語速" title="語速" class="block min-w-0 w-full min-h-0 flex-1 basis-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-center cursor-pointer" style="text-align-last:center">${SP_SPEEDS.map(v => `<option value="${v}"${v === Sp.speed ? ' selected' : ''}>${v}×</option>`).join('')}</select>
          ${font ? `<div class="flex flex-1 basis-0 min-h-0 gap-1 [&>*]:flex-1 [&>*]:min-w-0 [&>*]:h-full [&>span]:!w-full [&>span]:!gap-0.5 [&_[data-rdlbl]]:!w-auto [&_[data-rdlbl]]:!px-0 [&_[data-rdlbl]]:shrink-0 [&_[data-rdlbl]]:!text-[0.625rem] [&_button]:!flex-1 [&_button]:!h-full [&_button]:!min-h-0 [&_button]:!min-w-0 [&_button]:!px-0 [&_button]:!py-0">${font}</div>` : ''}
        </div>
        ${flHtml()}
      </div>`;
}
const SP_TS = '#passage-text .tsent, #pair-text .tsent', SP_ZS = '#zh-text .zsent, #pair-text .zsent'; // 英文句／中文句（單語模式或中英對照）
function spClearHl() { Sp.hlIdx = -2; document.querySelectorAll(SP_TS.replace(/\.tsent/g, '.tsent.active') + ', ' + SP_ZS.replace(/\.zsent/g, '.zsent.active')).forEach(e => e.classList.remove('active')); }
/* ===== 播放時畫面跟著高亮句子「滑順追蹤」（桌機／手機通用）=====
   - 每換一句，就用緩動動畫把畫面帶到「高亮句子停在可視範圍偏上 30%」的位置（像提詞機，下一句永遠看得到）
   - 可視範圍會扣掉手機上方 sticky 的 #side 與底部浮動播放列 #mini，句子不會被擋住
   - 使用者自己滑動（滾輪／觸控）→ 立刻停止動畫並暫停跟隨，出現「回到播放位置」按鈕；按播放、點句子或按該按鈕 → 重新跟隨
   - 想調整手感：pos＝停留位置（0.3＝偏上 30%，0.5＝正中間）、tol＝偏離超過可視高度多少比例才再捲（越小越黏、越大越少動） */
const SP_FOLLOW = { pos: 0.3, tol: 0.08 };
let spFollowOn = true, spAnim = 0, spQuiet = false; // spQuiet：常用句播放時不捲動、不跳「回到播放位置」
function spFollowSet(v) { spFollowOn = v; if (!v) spAnimStop(); spJumpUpdate(); }
['wheel', 'touchmove'].forEach(ev => window.addEventListener(ev, () => { if (spFollowOn) spFollowSet(false); }, { passive: true })); // 程式捲動不會觸發這兩個事件
function spAnimStop() { if (spAnim) { cancelAnimationFrame(spAnim); spAnim = 0; } }
function spScrollTo(y) { // 自製緩動捲動：連續多句時不會互相打斷，手機（iOS／Android）表現一致
  spAnimStop();
  const y0 = scrollY, max = Math.max(0, document.documentElement.scrollHeight - innerHeight);
  y = Math.max(0, Math.min(max, y));
  const d = y - y0; if (Math.abs(d) < 2) return;
  const jump = v => { try { window.scrollTo({ top: v, left: 0, behavior: 'instant' }); } catch (e) { window.scrollTo(0, v); } };
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { jump(y); return; }
  const dur = Math.min(700, 260 + Math.abs(d) * 0.5), t0 = performance.now();
  const ease = p => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
  const step = now => { const p = Math.min(1, (now - t0) / dur); jump(y0 + d * ease(p)); spAnim = p < 1 ? requestAnimationFrame(step) : 0; };
  spAnim = requestAnimationFrame(step);
}
function spFollow(el, zel) {
  if (spQuiet) return;
  if (!spFollowOn) { spJumpUpdate(); return; }
  const vis = e => e && e.getClientRects().length > 0;
  const hit = vis(el) ? el : vis(zel) ? zel : null; if (!hit) return;
  const tgt = hit.closest('.pair-row') || hit; // 中英對照：整組（英文＋中文）一起保持在畫面內
  let top = 0, bot = innerHeight;
  const side = document.getElementById('side');
  if (side && getComputedStyle(side).position === 'sticky') { const sr = side.getBoundingClientRect(); if (sr.bottom > 0) top = Math.min(sr.bottom, innerHeight * 0.4); }
  const bar = document.getElementById('sp-bar');
  if (bar) { const br = bar.getBoundingClientRect(); if (br.bottom > 0) top = Math.max(top, Math.min(br.bottom, innerHeight * 0.5)); } // 固定播放列不要擋到高亮句
  const mini = document.getElementById('mini');
  if (mini && mini.firstElementChild && getComputedStyle(mini).display !== 'none') bot = Math.max(top + 80, mini.getBoundingClientRect().top);
  const h = bot - top, r = tgt.getBoundingClientRect(), pad = 12;
  const want = top + Math.max(pad, h * SP_FOLLOW.pos);
  const hidden = r.top < top + pad || r.bottom > bot - pad;            // 被擋住或出畫面：一定要捲
  if (!hidden && r.top <= want + Math.max(24, h * SP_FOLLOW.tol)) return; // 在目標位置附近（或更上方的舒適區）就不動
  spScrollTo(scrollY + r.top - want);
}
function spFollowNow() { spFollow(document.querySelector(SP_TS.replace(/\.tsent/g, '.tsent.active')), document.querySelector(SP_ZS.replace(/\.zsent/g, '.zsent.active'))); }
function spJumpUpdate() { // 跟隨被暫停時，浮出「回到播放位置」按鈕（浮在手機底部播放列上方）
  let b = document.getElementById('sp-jump');
  const live = (Sp.st === 'playing' || Sp.st === 'paused') && document.querySelector(SP_TS.replace(/\.tsent/g, '.tsent.active') + ', ' + SP_ZS.replace(/\.zsent/g, '.zsent.active'));
  if (spQuiet || spFollowOn || !live) { if (b) b.style.display = 'none'; return; }
  if (!b) {
    b = document.createElement('button'); b.id = 'sp-jump'; b.textContent = '⤓ 回到播放位置';
    b.className = 'fixed right-3 z-40 rounded-full shadow-lg px-4 py-2 text-xs font-semibold bg-indigo-600 text-white cursor-pointer';
    b.onclick = () => { spFollowSet(true); spFollowNow(); };
    document.body.appendChild(b);
  }
  const mini = document.getElementById('mini'), mh = mini && mini.firstElementChild && getComputedStyle(mini).display !== 'none' ? mini.offsetHeight : 0;
  b.style.bottom = (mh + 12) + 'px'; b.style.display = '';
}
function spHl(id, t) { // 依播放秒數標示目前句子（資料來自 daily.json 的 timing）
  const x = DATA.find(d => idOf(d) === id); if (!x || !x.timing || !tmOk(x)) return;
  let idx = -1; const tm = tmOf(x);
  tm.forEach((s, i) => { if (s.start <= t + Math.min(0.05, s.ld != null ? s.ld : 0.05)) idx = i; });
  if (idx >= 0 && t > tm[idx].end + 1) idx = -1;
  if (Sp.id === id && Sp.st === 'paused' && Sp.endIdx != null) idx = Sp.endIdx; // 單句播完停住：亮剛播完的這一段，不是下一段
  if (idx === Sp.hlIdx) return;
  Sp.hlIdx = idx;
  document.querySelectorAll(SP_TS).forEach(el => el.classList.toggle('active', +el.dataset.i === idx));
  document.querySelectorAll(SP_ZS).forEach(el => { const z = +el.dataset.z, z2 = el.dataset.z2 != null ? +el.dataset.z2 : z; el.classList.toggle('active', idx >= z && idx <= z2); }); // 中文翻譯：和英文同一句一起亮（一句中文對應多句英文時，整段期間都亮）
  const el = idx >= 0 && document.querySelector(`#passage-text .tsent[data-i="${idx}"], #pair-text .tsent[data-i="${idx}"]`);
  const zel = idx >= 0 && [...document.querySelectorAll(SP_ZS)].find(e => idx >= +e.dataset.z && idx <= (e.dataset.z2 != null ? +e.dataset.z2 : +e.dataset.z));
  spFollow(el, zel); // 畫面跟著高亮句子捲動（英文收合時改跟中文）
}
/* ===== 我的常用句：選句 → 加入 → 用原 mp3 的時間點播放，可微調起訖 ===== */
const myAll = () => S.myph || (S.myph = []);
const myOf = qid => myAll().filter(o => o.qid === qid);
function myRange(x, from, to) {
  if (!tmOk(x)) return null;
  const tm = x.timing; let i0 = -1, i1 = -1;
  tm.forEach((s, i) => { if (s.from < to && s.to > from) { if (i0 < 0) i0 = i; i1 = i; } });
  if (i0 < 0) return null;
  const a = tm[i0], b = tm[i1];
  const fr = (s, p) => s.start + (s.end - s.start) * Math.min(1, Math.max(0, (p - s.from) / Math.max(1, s.to - s.from)));
  return { s: from <= a.from ? a.start : fr(a, from), e: to >= b.to ? b.end : fr(b, to) };
}
function myphAdd(qid, from, to) {
  const x = DATA.find(d => idOf(d) === qid); if (!x) return;
  const text = String(x.passage).slice(from, to).trim(); if (!text) return;
  if (myOf(qid).some(o => o.text === text)) { dnToast('已經在常用句裡了'); return; }
  const r = myRange(x, from, to) || { s: 0, e: 0 };
  myAll().push({ id: 'mp' + Date.now().toString(36), qid, from, to, text, s: r.s, e: r.e, ds: 0, de: 0, t: Date.now() });
  cur.myOpen = true; save(); dnToast('已加入常用句'); render();
}
function myPlay(id) {
  const o = myAll().find(a => a.id === id); if (!o) return;
  const x = DATA.find(d => idOf(d) === o.qid); if (!x) return;
  if (!dyHas(x) || !o.e) { speak(o.text, null, '常用句沒有對時音檔'); return; }
  const t0 = Math.max(0, o.s + o.ds), t1 = o.e + o.de + SP_TAIL;
  Sp.jumpIdx = -1; Sp.endIdx = null; spQuiet = true; spJumpUpdate();
  if (Sp.id === o.qid && Sp.mode === 'audio' && Sp.au) {
    Sp.au.currentTime = t0; Sp.stopAt = t1;
    if (Sp.st === 'paused') { Sp.au.play(); Sp.st = 'playing'; }
    spUI();
  } else spToggle(o.qid, t0, t1, true);
}
function myNudge(id, k, d) { const o = myAll().find(a => a.id === id); if (!o) return; o[k] = Math.round((o[k] + d) * 100) / 100; save(); myPlay(id); render(); }
function myReset(id) { const o = myAll().find(a => a.id === id); if (o) { o.ds = o.de = 0; save(); render(); } }
function myDel(id) { if (!confirm('刪除這個常用句？')) return; S.myph = myAll().filter(a => a.id !== id); save(); render(); }
function myPractice(id) {
  const o = myAll().find(a => a.id === id); if (!o) return;
  const x = DATA.find(d => idOf(d) === o.qid);
  const seg = x && dyHas(x) && o.e ? { url: audioSrc(x), s: Math.max(0, o.s + o.ds), e: o.e + o.de + SP_TAIL } : null;
  prOpen(o.text, null, seg);
}
function mySection(x) {
  const L = myOf(idOf(x)); if (!L.length) return '';
  const nb = `${btn} border border-slate-300 dark:border-slate-700 !py-1 !px-2 text-xs`;
  const nudge = (o, k, lbl) => `<span class="inline-flex items-center gap-1 text-xs text-slate-500">${lbl}
    <button onclick="myNudge('${o.id}','${k}',-0.1)" class="${nb}">−0.1</button>
    <b class="w-12 text-center">${o[k] >= 0 ? '+' : ''}${o[k].toFixed(2)}s</b>
    <button onclick="myNudge('${o.id}','${k}',0.1)" class="${nb}">+0.1</button></span>`;
  const open = !!cur.myOpen; // 與核心多益單字、常用句型相同：預設收合
  const head = `<div class="flex items-center justify-between ${open ? 'mb-3' : 'mb-8'} gap-2"><button onclick="toggleSec('my')" class="font-bold text-lg cursor-pointer">${open ? '▾' : '▸'} ⭐ 我的常用句（${L.length}）</button></div>`;
  if (!open) return head;
  return head + `<div class="space-y-3 mb-8">` + L.map(o => `
    <div class="${card} p-4"><p class="font-medium">${esc(o.text)}</p>
      <div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button onclick="myPlay('${o.id}')" class="${btn} bg-indigo-600 text-white !py-1.5 text-xs">▶ 聽</button>
        <button onclick="myPractice('${o.id}')" class="${btn} border border-slate-300 dark:border-slate-700 !py-1.5 text-xs">🎙 練習</button>${prBadge(prNorm(o.text))}
        ${nudge(o, 'ds', '起點')}${nudge(o, 'de', '終點')}
        <button onclick="myReset('${o.id}')" class="${nb}">重設</button>
        <button onclick="myDel('${o.id}')" class="${nb} text-rose-500">刪除</button>
      </div></div>`).join('') + '</div>';
}

const SP_TAIL = 0.45; // 單句模式：句尾多留幾秒再暫停（timing 的 end 常比實際唸完早一點）；覺得太晚就調小、太早就調大
function spSentEnd(x, i) { // 該句暫停的位置＝end ＋ 緩衝，但不超過下一句開頭（避免念到下一句）
  const tm = tmOf(x), s = tm[i], nx = tm[i + 1];
  let e = s.end + SP_TAIL;
  if (nx && nx.start > s.end) e = Math.min(e, nx.start - 0.02);
  else if (nx) e = s.end;
  return Math.max(e, s.end);
}
function spSeek(id, i) {
  Sp.jumpIdx = -1; Sp.endIdx = null; // 點文稿句子：播放該句；單句模式（預設）播完就暫停，按「繼續」或空白鍵再往下聽
  spFollowSet(true);
  const x = DATA.find(d => idOf(d) === id), s = tmOf(x)[i], t = s.start, end = Sp.one ? spSentEnd(x, i) : null;
  if (Sp.id === id && Sp.mode === 'tts') { spRun(s.from, Sp.one && s.to ? s.to : undefined); return; } // 語音合成：從該句的字元位置重播
  if (Sp.id === id && Sp.mode === 'audio' && Sp.au) {
    Sp.au.currentTime = t; Sp.stopAt = end;
    if (Sp.st === 'paused') { Sp.au.play(); Sp.st = 'playing'; }
    spUI();
  } else spToggle(id, t, end);
}
function spOneSet() { // 點句子時：單句 ↔ 連播。整篇播完後接什麼，由「停止／完整／文章」決定（playlist.js）
  Sp.one = !Sp.one;
  if (!Sp.one) Sp.stopAt = null;
  try { localStorage.setItem('dailyone', Sp.one ? '1' : '0'); } catch(e) {}
  spUI(); if (typeof dnToast === 'function') dnToast(Sp.one ? '點句子：播完該句就暫停' : '點句子：從該句連續播放');
}
// 單句模式的「句尾暫停」：每 20ms 檢查一次（timeupdate 約 250ms 一次，太粗會多念到下一句）
setInterval(() => {
  const a = Sp.au;
  if (Sp.stopAt == null || Sp.mode !== 'audio' || !a || Sp.st !== 'playing' || a.currentTime < Sp.stopAt) return;
  const end = Sp.stopAt; Sp.stopAt = null; a.pause();
  try { a.currentTime = end; } catch (e) {}
  Sp.st = 'paused'; uxPlaySave(); spMarkEnd(end, false); spHl(Sp.id, end - 0.01); spUI(); uxLastSent();
}, 20);
// 播放列固定在畫面上方（手機要避開最上面的 #side）：把 #side 的高度寫進 --side-h
(function () { const s = document.getElementById('side'); if (!s) return; const set = () => document.documentElement.style.setProperty('--side-h', (matchMedia('(max-width:767px)').matches ? s.offsetHeight : 0) + 'px'); set(); addEventListener('resize', set); if (window.ResizeObserver) new ResizeObserver(set).observe(s); })();
const SP_MINI = false; // 手機底部浮動播放列：已有固定在上方的播放組，預設關閉；想要回來改成 true
function spMini() { // 手機底部浮動播放列：捲到測驗區時仍可暫停／倒轉
  const el = document.getElementById('mini'); if (!el) return;
  if (!SP_MINI || Sp.st === 'idle' || !Sp.id) { el.innerHTML = ''; return; }
  const b = 'shrink-0 whitespace-nowrap rounded-lg px-3 py-2.5 text-sm font-medium cursor-pointer bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300';
  el.innerHTML = `<div class="mx-3 mb-3 rounded-2xl shadow-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur p-2 flex items-center gap-2" style="margin-bottom:max(0.75rem,env(safe-area-inset-bottom))">
    <span class="flex-1 min-w-0 truncate px-2 text-xs text-slate-500">${Sp.st === 'loading' ? '⏳ 載入中 · ' : Sp.st === 'playing' ? '● ' : '⏸ '}${Sp.id.toUpperCase()} · ${Sp.mode === 'audio' ? '音檔' : '語音合成'}</span>
    <button onclick="spBack()" class="${b}">⏪ 4秒</button>
    <button onclick="spToggle(Sp.id)" class="${b}${Sp.st === 'loading' ? ' animate-pulse' : ''}">${Sp.st === 'loading' ? '⏳' : Sp.st === 'playing' ? '⏸' : '▶'}</button>
    <button onclick="spStop()" class="${b}">⏹</button></div>`;
}
function spRender(el) { // 語速選單開著時（例如單句播完自動暫停），只換按鈕，避免選單被重繪關掉
  const html = spHtml(el.dataset.id), a = document.activeElement;
  if (!a || a.id !== 'sp-speed' || !el.contains(a)) { el.innerHTML = html; return; }
  const t = document.createElement('div'); t.innerHTML = html;
  ['sp-back', 'sp-play', 'sp-top', 'sp-one', 'sp-flow'].forEach(k => el.querySelector('#' + k).replaceWith(t.querySelector('#' + k)));
}
function spUI() { const el = document.getElementById('sp-ctl'); if (el) spRender(el); spMini(); spJumpUpdate(); uxMedia(); uxFinDraw(); }
document.addEventListener('visibilitychange', () => { if (document.hidden && !flOn() && !(Sp.flow !== 'stop' && Sp.mode === 'audio' && (Sp.st === 'playing' || Sp.st === 'loading'))) spStop(); }); // 完整／文章：鎖定畫面、切到別的 App 也繼續播
window.addEventListener('pagehide', () => { try { speechSynthesis.cancel(); } catch(e) {} });
/* 鍵盤（閱讀頁、正在播放／暫停中才生效）：空白鍵＝暫停／繼續，← 倒轉 4 秒，→ 快轉 4 秒，↑ 這句播完＝重播這句、沒播完＝上一句，↓ 下一句。
   沒在播放時不攔截，空白鍵照常捲動頁面；輸入框、發音練習視窗開著、按住 Ctrl／Alt／Shift 時也不處理。 */
let kbSpace = false;
document.addEventListener('keydown', e => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
  const t = e.target, tag = t && t.tagName;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(tag))) return;
  if (typeof cur === 'undefined' || cur.view !== 'day' || !Sp.id || Sp.st === 'idle') return;
  if (document.getElementById('pron-ov')) return;
  const k = e.key;
  if (k === ' ' || k === 'Spacebar') { e.preventDefault(); kbSpace = true; spToggle(Sp.id); }
  else if (k === 'ArrowUp' || k === 'ArrowDown') { // 上／下箭頭：上一句／下一句
    e.preventDefault();
    const ok = spSentGo(k === 'ArrowUp' ? -1 : 1);
    if (typeof dnToast === 'function') dnToast(ok ? (k === 'ArrowUp' ? '⏮ 上一句' : '⏭ 下一句') : '已經是最後一句');
  } else if (k === 'ArrowLeft' || k === 'ArrowRight') {
    e.preventDefault();
    spSkip(k === 'ArrowLeft' ? -4 : 4, true);
    if (typeof dnToast === 'function') dnToast(k === 'ArrowLeft' ? '⏪ 倒轉 4 秒' : '⏩ 快轉 4 秒');
  }
});
document.addEventListener('keyup', e => { // 焦點在按鈕上時，空白鍵放開會再觸發一次「點擊」→ 擋掉，避免暫停後又立刻繼續
  if (kbSpace && (e.key === ' ' || e.key === 'Spacebar')) { kbSpace = false; e.preventDefault(); }
});

const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
/* 多益等級標籤（資料來自 daily.json 的 level 欄位）：<650 綠、650–749 琥珀、≥750 玫瑰紅 */
function lvColor(sc) {
  return sc < 650 ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
    : sc < 750 ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
    : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300';
}
function lvBadge(x) {
  const l = x && x.level; if (!l) return '';
  return `<span class="inline-block text-xs rounded-full px-3 py-1 font-medium ${lvColor(l.score)}" title="預估難度，非官方分級">多益約 ${l.score} 分${l.cefr ? ' · ' + esc(l.cefr) : ''}</span>`;
}
const card = 'rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900';
const btn = 'rounded-lg px-4 py-2.5 md:py-2 text-sm font-medium transition cursor-pointer';

function rec(x) {
  const n = (x.questions || []).length, r = S.ans[idOf(x)] || (S.ans[idOf(x)] = { sel: Array(n).fill(null), done: false, score: 0 });
  if (!Array.isArray(r.sel)) r.sel = [];
  if (r.sel.length !== n) { r.sel = r.sel.slice(0, n); while (r.sel.length < n) r.sel.push(null); } // 題數變了（修正補丁換過題目）：補齊／截斷避免畫面壞掉；要不要清除舊作答由 qStaleBanner 詢問
  return r;
}

const isMobile = () => !!(window.matchMedia && !window.matchMedia('(min-width: 768px)').matches);
function weekDone(w) { return THEMES.slice(0, CORE_DAYS).filter((t, i) => { const x = find(w, i + 1); return x && S.ans[idOf(x)] && S.ans[idOf(x)].done; }).length; }


/* 手機首頁：D1–D7 垂直（左，含主題標題）× W 週次水平（可左右捲動）；點交叉格直接進入內文 */
window.addEventListener('popstate', () => { if (document.getElementById('ws-pop')) { wsClose(); return; } if (uxPop()) return; if (isMobile()) up(); }); // 手機搜尋開著時，返回＝先關搜尋
if (window.matchMedia) { const mq = matchMedia('(min-width: 768px)'), f = () => { if (render.m === undefined) return; wsClose(); renderSide(); }; mq.addEventListener ? mq.addEventListener('change', f) : mq.addListener(f); } // 轉橫向／拉寬視窗：搜尋框換位置
window.addEventListener('resize', () => { if (render.m !== undefined && isMobile() !== render.m) render(); }); // render.m 還沒有值＝題庫還在載入：不能先畫，否則會閃出「文章 0 篇」的選單
function setNavWeek(w) {
  /* 正在看某一天（例如 W1D3）時點側欄的週次（W2）→ 右邊直接換成同一天（W2D3）；那週沒有這一天的文章就只切換側欄的週次 */
  if ((cur.view === 'day' || cur.view === 'mitem') && navVol() === 'daily' && cur.d <= CORE_DAYS && w != cur.w && find(w, cur.d)) { (cur.view === 'mitem' ? openItem : go)(w, cur.d); return; }
  cur.nw = w; cur.view === 'home' ? render() : renderSide();
}
function openBook() { BKOPEN = true; renderBook(); } // 便利貼視窗：疊在目前頁面上，不換頁

/* ===== 頁面架構：選單（launch）→ 學習（learn）／維護（maint） =====
   cur.view：launch 選單｜home 手機週次表｜day 內文｜speak 語音練習｜book 生詞本｜bank 單字總覽
            maint 維護總覽｜pmaint 文章待補（維護工具）｜mitem 單篇維護｜gen 新增文章｜audio 音檔／Timing 清單 */
let SEC = null; // null＝選單；'learn'＝學習；'maint'＝維護
let WM = false; // true＝單字維護區（daily.html#wmaint）：維護頁只顯示 4 個單字維護方塊，返回回 index.html
const inMaint = () => SEC === 'maint';
/* maint_單字維護區.py 開的視窗（cloud-sync.js 的 syncHoldV1）裡的單字維護區：只列需要處理的項目。只是不顯示，不刪資料；從首頁進單字維護區照樣全部列出 */
const mtTodo = () => { try { return WM && !!sessionStorage.getItem('syncHoldV1'); } catch (e) { return false; } };
const mtHid = (n, u = '個') => mtTodo() && n ? `<p class="text-xs text-slate-400 mb-3">另有 ${n} ${u}不用處理，這裡不列出；要看的話，從首頁進單字維護區。</p>` : '';
const mtOk = '✔ 都完成了，沒有需要處理的。';
const push = () => { if (isMobile()) try { history.pushState({ v: 1 }, ''); } catch (e) {} }; // 手機：每往下一層就記一筆，返回鍵才能一層一層退
function showLaunch() { SEC = null; WM = false; cur = Object.assign({}, cur, { view: 'launch' }); render(); window.scrollTo({ top: 0 }); }
/* 從 vocab.html（TSL 單字總表）點進來：記住進入的那一天，之後「返回」就回到總表（總表會自動還原篩選與捲動位置） */
let VBACK = null;
const vFrom = () => !!VBACK && VBACK.w == cur.w && VBACK.d == cur.d;
function backToVocab() {
  const pg = (VBACK && VBACK.page) || 'vocab.html'; VBACK = null;
  if (pg === '#pr') { const o = PR_SNAP; PR_SNAP = null; if (!o || !prRestore(o)) render(); openPractice(); return; } // 從便利貼的單字練習進來
  location.href = pg;
} // 從 practice.html（單字練習）進來就回單字練習，其餘回 TSL 總表
function up() { // 往上一層
  const v = cur.view, m = isMobile();
  if (v === 'launch') return;
  if (v === 'day' && cur.dp) { dpDrop(); return; } // 便利貼視窗開著：返回＝先關視窗
  const fromBk = v === 'detail' && !!((cur.stk || [])[(cur.stk || []).length - 1] || {}).bk;
  if (dnUp()) { if (fromBk) { BKOPEN = true; renderBook(); } else if (vFrom()) backToVocab(); return; } // 入庫彙整／回報彙整／詳解頁：回到上一層並還原捲動位置（從 vocab.html 進來則直接回總表）
  if ((v === 'day' || v === 'mitem') && tFrom()) return backToMatrix();
  if (v === 'day' && vFrom()) return backToVocab();
  if (v === 'speak') { cur.view = 'day'; render(); window.scrollTo({ top: SPY, behavior: 'instant' }); return; }
  if (v === 'maint' && WM) { location.href = 'index.html'; return; } // 單字維護區：返回＝回首頁
  if (SEC === 'maint') { if (v === 'maint') return showLaunch(); cur.view = 'maint'; cur.nw = cur.w; render(); window.scrollTo({ top: 0 }); return; }
  if (v === 'home' || (v === 'day' && !m)) return showLaunch();
  cur.view = m ? 'home' : 'day'; cur.nw = cur.w; render(); window.scrollTo({ top: 0 });
}
function goBack() { if (isMobile() && history.state && history.state.v) history.back(); else up(); }
function backHome() { goBack(); }
function enterSec(s) {
  const from = cur.view, keep = { w: cur.w, d: cur.d };
  if (s === 'learn' && from === 'mitem' && find(keep.w, keep.d)) return go(keep.w, keep.d); // 維護某篇 → 立刻變成該篇的學習
  if (s === 'maint' && from === 'day' && find(keep.w, keep.d)) return openItem(keep.w, keep.d); // 學習某篇 → 立刻變成該篇的維護
  SEC = s; if (s !== 'maint') WM = false;
  if (s === 'maint') cur = Object.assign(keep, { nw: keep.w, view: 'maint' });
  else { const l = S.last && find(S.last.w, S.last.d) ? S.last : keep; cur = { w: l.w, d: l.d, nw: l.w, view: 'home', showTranscript: false }; } // 進學習區一律先看「▦ 總表（進度）」（手機、電腦相同）
  if (from === 'launch') push();
  render(); window.scrollTo({ top: 0 });
}
function openAudio() { SEC = 'maint'; cur = Object.assign({}, cur, { view: 'audio' }); push(); render(); window.scrollTo({ top: 0 }); }
function openItem(w, d) { TBACK = TKEEP; TKEEP = null; SEC = 'maint'; cur = { w, d, nw: w, view: 'mitem' }; push(); render(); window.scrollTo({ top: 0 }); }
function goSpeak(w, d) { SEC = 'learn'; cur = { w, d, nw: w, view: 'speak' }; SPY = 0; lastSet(w, d); save(); push(); render(); window.scrollTo({ top: 0 }); }
async function recheckAudio() { await auLoad(); render(); }

/* ===== 狀態小標籤：mp3／timing ===== */
const mp3State = x => AU.idx ? (dyHas(x) ? 'ok' : 'none') : 'unk';
const chipCls = st => st === 'ok' ? TM_COLOR.ok : st === 'partial' ? TM_COLOR.partial : st === 'unk' ? TM_COLOR.none : TM_COLOR.bad;
const chip = (txt, st, tip) => `<span ${tip ? `title="${esc(tip)}"` : ''} class="text-[0.6875rem] font-semibold rounded px-1.5 py-0.5 whitespace-nowrap ${chipCls(st)}">${txt}</span>`;
function stChips(x) {
  const m = mp3State(x), t = tmInfo(x).state;
  return chip('♪' + (m === 'ok' ? '✔' : m === 'unk' ? '?' : '✖'), m, m === 'ok' ? '有 mp3' : m === 'unk' ? '尚未讀到 audio/index.json' : '缺 mp3')
    + chip('⏱' + (t === 'ok' ? '✔' : t === 'partial' ? '△' : '✖'), t === 'none' ? 'bad' : t, 'timing：' + TM_LABEL[t])
    + (x.review_pending ? chip('✎待檢查', 'partial', '文稿改過，翻譯／單字／題目待檢查') : '') + (lackOf(x).length ? chip('🧩待補', 'partial', '還缺：' + lackOf(x).join('、')) : '');
}
const itemOk = x => mp3State(x) === 'ok' && tmInfo(x).state === 'ok';
function todoOf(x) { // 這篇還缺什麼
  const m = mp3State(x), t = tmInfo(x).state, r = [];
  if (m === 'none') r.push('缺 mp3');
  if (t === 'none') r.push(m === 'none' ? 'timing 未做（需先有 mp3）' : 'timing 未做');
  else if (t === 'bad') r.push('timing 異常');
  else if (t === 'partial') r.push('timing 只涵蓋部分句子');
  if (x.review_pending) r.push('文稿已改，待檢查翻譯／單字／題目');
  const lk = lackOf(x); if (lk.length) r.push('缺' + lk.join('、'));
  return r;
}
function nextEmpty() { const mw = Math.max(4, ...DATA.map(x => x.week)); for (let w = 1; w <= mw + 1; w++) for (let d = 1; d <= CORE_DAYS; d++) if (!find(w, d)) return { w, d }; return { w: mw + 1, d: 1 }; }
const isNextGen = (w, d) => { const n = nextEmpty(); return n.w == w && n.d == d; }; // 「＋」只放在下一篇；那一篇合併進 daily.json 後自動往後移（D7 之後是下一週的 D1）
const mtWeeks = () => Math.max(mxWeeks(), nextEmpty().w); // 維護總表要顯示幾週

/* ===== 題材總覽：每個 D 的小主題（SUBTOPICS）× 已用過的文章；一眼看出覆蓋進度與缺口 ===== */
const stAbbr = t => String(t || '').split(/與|、/)[0].slice(0, 4); // 週次表格子用的縮寫，例如「公告與公司規定」→「公告」
function topicUse() { // { D1: { 子題材: [x, ...] }, ... }；daily.json 內出現、但不在清單內的子題材歸入「其他」
  const U = {};
  Object.keys(SUBTOPICS).forEach(k => { U[k] = {}; SUBTOPICS[k].forEach(t => { U[k][t] = []; }); });
  [...DATA].sort((a, b) => a.week - b.week || a.day - b.day).forEach(x => {
    const k = 'D' + x.day; if (!U[k]) U[k] = {};
    const t = x.subtopic || '（未標子題材）'; (U[k][t] = U[k][t] || []).push(x);
  });
  return U;
}
const topicCover = () => { const U = topicUse(); let t = 0, u = 0; Object.keys(SUBTOPICS).forEach(k => SUBTOPICS[k].forEach(n => { t++; if (U[k][n].length) u++; })); return `已涵蓋 ${u} / ${t}`; };
/* ===== 統一矩陣：週次（列）× D1–D7（欄），三種模式共用同一套骨架 =====
   progress（學習：完成度）｜ media（維護：mp3／timing）｜ topics（題材：子題材與覆蓋）
   模式＝目前的 cur.view：home→progress、maint→media、topics→topics（不另存狀態，up()／dnUp() 照舊運作）
   新增模式：在 MX 加一個條目（label／weeks／cell／empty／head／top／legend／extra） */
let TBACK = null; // 從矩陣點進文章時記住來源（哪個模式、捲動位置），「返回」就回到原處
const tFrom = () => !!TBACK && TBACK.w == cur.w && TBACK.d == cur.d && (cur.view === 'day' || cur.view === 'mitem');
const tLabel = () => TBACK && TBACK.v === 'pmaint' ? '回文章待補' : TBACK && TBACK.v === 'topics' ? '回題材總覽' : TBACK && TBACK.v === 'maint' ? '回維護總覽' : '回文章總表';
let TKEEP = null; // openFromMatrix → go／openItem 之間暫存，讓文章第一次繪製時就能顯示「← 回…」連結
function openFromMatrix(w, d) { TKEEP = { w, d, y: window.scrollY, v: cur.view }; (inMaint() ? openItem : go)(w, d); }
function backToMatrix() { const t = TBACK; TBACK = null; cur.view = t.v; cur.nw = cur.w; render(); window.scrollTo({ top: t.y }); }
function openTopics() { cur.view = 'topics'; push(); render(); window.scrollTo({ top: 0 }); }
const MX_VIEW = { progress: 'home', media: 'maint', topics: 'topics' };
function mxSet(m) { cur.view = MX_VIEW[m]; render(); }
const mxMode = () => cur.view === 'topics' ? 'topics' : inMaint() ? 'media' : 'progress';
const mxWeeks = () => Math.max(4, ...DATA.filter(x => !d8n(x)).map(x => x.week)); // 只算 Toeic Daily
const mxTitle = x => (x.project ? '📁' + x.project + '｜' : '') + (x.subtopic ? x.subtopic + '｜' : '') + (x.tag || '');
const mxMedia = () => { // 維護模式用的統計
  const xs = [...DATA].sort(artCmp), tm = { ok: 0, partial: 0, bad: 0, none: 0 };
  xs.forEach(x => tm[tmInfo(x).state]++);
  return { xs, N: xs.length, mpOk: xs.filter(x => mp3State(x) === 'ok').length, tm, todo: xs.filter(x => !itemOk(x) || x.review_pending || lackOf(x).length), ne: nextEmpty() };
};
function topicSections() { // 題材模式：每個 D 的小主題清單（✔ 已用／未用）
  const U = topicUse();
  return `<div class="space-y-3">` + THEMES.slice(0, CORE_DAYS).map((name, i) => {
    const k = 'D' + (i + 1), names = Object.keys(U[k] || {}), n = names.filter(t => U[k][t].length && SUBTOPICS[k].includes(t)).length;
    return `<section class="${card} p-4"><div class="flex items-baseline justify-between gap-2 mb-2"><h3 class="font-bold text-sm"><span class="text-indigo-600 dark:text-indigo-400">D${i + 1}</span> ${name}</h3><span class="text-xs text-slate-500 shrink-0">${n} / ${SUBTOPICS[k].length}</span></div><ul class="divide-y divide-slate-100 dark:divide-slate-800">`
      + names.map(t => {
        const xs = U[k][t], ok = xs.length > 0, odd = !SUBTOPICS[k].includes(t);
        return `<li class="py-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"><span class="shrink-0 w-4 text-center ${ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-300 dark:text-slate-600'}">${ok ? '✔' : '○'}</span>
        <span class="${ok ? '' : 'text-slate-500'}">${esc(t)}${odd ? ' <span class="text-xs text-amber-600 dark:text-amber-400">（不在清單內）</span>' : ''}</span>
        ${ok ? xs.map(x => `<button onclick="openFromMatrix(${x.week},${x.day})" title="${esc(x.tag || '')}" class="text-[0.6875rem] font-semibold rounded px-1.5 py-0.5 bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 hover:ring-1 hover:ring-indigo-400 cursor-pointer">w${x.week}d${dShow(x)}</button>`).join('')
        : '<span class="text-[0.6875rem] font-semibold rounded px-1.5 py-0.5 bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">未用</span>'}</li>`;
      }).join('') + '</ul></section>';
  }).join('') + '</div>';
}
/* ===== 每篇文章的三種學習進度（文章總表用；只讀現有紀錄，不寫入，也不改紀錄格式） =====
   🎧 文章語音：S.spk[文章]，句子達標數／總句數；達標標準與 speak.js 的 skDone 相同（每句都 ≥80，或整篇 ≥80）
   📝 綜合測驗掌握度（不含隨堂測驗、不看單次成績）：讀 toeicQuizV1 每一題「最近一次」的對錯，同一題只算一次。
      每個字的分數＝最近答對的題數 ÷ PG_QN 題（考超過 PG_QN 題就除以考過的題數；題庫不到 PG_QN 題就除以題庫題數），整篇＝所有字的平均。
      不用「全部題目」當分母：一篇的題庫中位數約 500 題、W1D1 超過 9,000 題，永遠不會滿。PG_QN 與詳解頁「✓ 已掌握」的 8 題相同
      要算的字＝文章頁「📄 本篇文章」＋「🔗 詳解延伸」的單字、片語；移除的延伸詳解就不算
   🔤 單字語音：核心單字＋詳解延伸（單字、片語）的「詳解語音總分」（pron.js 的 prDetailPct，和單字卡右上角的數字相同）達門檻的字數／總字數
   🎧 和 🔤 各分左右兩段：左＝聽力、右＝口說（上面說的是口說）。聽力只影響進度條，不影響「已完成」的判斷：
      🎧 左＝整篇聽過的次數 ÷ LIS_FULL（ux.js 第 10 段）；🔤 左＝每個字按 🔊 聽的次數 ÷ PR_PL_FULL（pron.js，都是 3 次滿）的平均
   三項都達標＝已完成；都沒有紀錄＝未開始；其他＝學習中。要調整標準改 PG_QUIZ、PG_WORD、PG_WORDS 就好 */
const PG_QUIZ = 80;   // 綜合測驗掌握度達標（%）
const PG_QN = 8;      // 每個字至少要答對幾題不同的題目才算滿
const PG_WORD = 60;   // 單字詳解語音總分達標（%），與「單字練習」今日推薦的預設門檻相同
const PG_WORDS = 0.8; // 要有幾成的字達標
/* 🔤 要算的字＝核心單字＋「🔗 詳解延伸」的單字、片語（句子不算）。每個字的詳解練習項目只算一次就記住，入庫有變動才重算 */
const PG_KEYS = new Map(); let PG_DATA = null;
function pgWords(x) {
  if (PG_DATA !== DATA) { PG_KEYS.clear(); PG_DATA = DATA; }
  const id = idOf(x), sig = dnMarksOf(id).map(m => m.id + ':' + m.text + ':' + (m.updated || 0)).join('|'), c = PG_KEYS.get(id);
  if (c && c.sig === sig) return c.L;
  const { art, ext } = dyLibItems(x), seen = new Set(), L = [], qs = new Set();
  (x.vocab || []).concat(ext.word.concat(ext.phrase).map(o => ({ word: o.m.text }))).forEach(v => {
    const k = dnKey(v.word); if (!k || seen.has(k)) return; seen.add(k);
    let keys = []; try { keys = prDetailKeys(x, v); } catch (e) {}
    L.push({ k: prNorm(v.word), keys });
  });
  art.word.concat(art.phrase, ext.word, ext.phrase).forEach(o => { // 綜合測驗的字鍵（與 quiz.js 的 q.w 相同：有詳解用原形）；還沒有詳解的入庫字沒有題目，不算
    const t = o.k === 'core' ? o.v.word : o.m.text, e = [dnFindExtraAny(x, t)].find(q => q && q.type !== 'sentence');
    if (e || o.k === 'core') qs.add(qzKey(e ? e.lemma || e.text : t));
  });
  L.qs = [...qs]; PG_KEYS.set(id, { sig, L }); return L;
}
/* 每個字的題庫題數（只有不到 PG_QN 題的字才需要）：組題庫很花時間，先當作 PG_QN 題，空閒時一篇一篇算好再更新畫面 */
const PG_CNT = new Map(); let PG_TODO = new Set(), PG_TM = 0, PG_REC = null;
const pgCntSig = x => idOf(x) + '|' + dnExtraOf(x).length + '|' + pgWords(x).qs.join(',') + '|' + QZ_ITEMS.length;
function pgCount(x) {
  const c = PG_CNT.get(idOf(x)); if (c && c.sig === pgCntSig(x)) return c.n;
  if (!QZ_READY) { const o = pgSaved(x); if (!o) qzEnsure(); return o; } // 考題還沒下載：用上次算好的題數；沒算過才下載
  PG_TODO.add(x); if (!PG_TM) PG_TM = setTimeout(pgCountRun, 300); return null;
}
function pgCountRun() {
  PG_TM = 0; const x = [...PG_TODO][0]; if (!x) return; PG_TODO.delete(x);
  const n = new Map(); try { qzBuild(x).forEach(q => { if (q.w) n.set(q.w, (n.get(q.w) || 0) + 1); }); } catch (e) {}
  PG_CNT.set(idOf(x), { sig: pgCntSig(x), n }); pgStore(x, n);
  if (PG_TODO.size) { PG_TM = setTimeout(pgCountRun, 30); return; }
  dpBarsSoon();
  if (cur.view === 'home' && VOLADD === null) { PG_REC = null; const y = window.scrollY, t = main.querySelector('.overflow-x-auto'), l = t ? t.scrollLeft : 0; renderMatrix(); const t2 = main.querySelector('.overflow-x-auto'); if (t2) t2.scrollLeft = l; window.scrollTo({ top: y }); pctSweep(); }
}
function pgRecs() { // 文章id|字 → { ok 最近答對的題數, n 考過的題數 }；畫一次總表只整理一次
  if (PG_REC) return PG_REC;
  const m = new Map(); qzReload().forEach(r => {
    if (!r || !r.id || /^[SA]\|/.test(String(r.id))) return;
    const p = String(r.id).split('|'); if (p.length < 3) return;
    const k = p[0] + '|' + p[1], o = m.get(k) || { ok: 0, n: 0 }; o.n++; if (r.last) o.ok++; m.set(k, o);
  });
  PG_REC = m; setTimeout(() => { PG_REC = null; }, 0); return m;
}
function pgQuiz(x) {
  const id = idOf(x), ks = pgWords(x).qs, R = pgRecs();
  const rs = ks.map(k => { // 詳解在別篇的字：題目的紀錄記在那一篇，兩邊合計
    const src = dnExtraSrc(x, k), a = R.get(id + '|' + k), b = src && src !== x && !isLib(src) ? R.get(idOf(src) + '|' + k) : null;
    return { k, ok: (a ? a.ok : 0) + (b ? b.ok : 0), n: (a ? a.n : 0) + (b ? b.n : 0) };
  });
  const on = rs.some(r => r.n > 0), cnt = on ? pgCount(x) : null;
  const v = rs.map(r => { const have = cnt ? cnt.get(r.k) || 0 : PG_QN; return r.n || have ? Math.min(1, r.ok / Math.max(r.n, Math.min(PG_QN, have), 1)) : null; }).filter(q => q !== null);
  const pct = v.length ? Math.round(v.reduce((t, q) => t + q, 0) / v.length * 100) : 0;
  return { pct, words: v.length, full: v.filter(q => q * 100 >= PG_QUIZ).length, tried: rs.reduce((t, r) => t + r.n, 0), ok: rs.reduce((t, r) => t + r.ok, 0), on, done: v.length > 0 && pct >= PG_QUIZ };
}
function pgOf(x) {
  const id = idOf(x), r = (S.spk || {})[id] || {}, wk = r.wk || {}, sc = r.s || {};
  const sn = skList(x).length, sok = scOn(x) ? scOkN(x) : Math.min(sn, Object.keys(sc).filter(k => sc[k] >= SK_PASS && !wk[k]).length);
  const avg = sn ? Math.round(skList(x).reduce((t, q, i) => t + (skGet(id, q, i, 's') || 0), 0) / sn) : 0; // 每句平分 100 分、照得分比例累加，沒練的句子算 0
  const voice = { n: sn, ok: sok, avg, whole: r.w || 0, done: skDone(x), on: (r.w || 0) > 0 || Object.keys(sc).some(k => sc[k] > 0) || Object.values((r.c || {}).s || {}).some(v => v > 0) };
  const quiz = pgQuiz(x);
  const ws = pgWords(x).map(o => ({ own: prBest(o.k), pl: Math.min(1, prPlays(o.k) / PR_PL_FULL), pct: o.keys.length ? Math.round(o.keys.reduce((t, k) => t + prBest(k), 0) / o.keys.length) : 0 })); // 與 prDetailPct 同一套算法
  const wok = ws.filter(o => o.pct >= PG_WORD).length;
  const word = { n: ws.length, ok: wok, avg: ws.length ? Math.round(ws.reduce((t, o) => t + o.pct, 0) / ws.length) : 0, done: ws.length > 0 && wok >= Math.ceil(ws.length * PG_WORDS), on: ws.some(o => o.own > 0 || o.pct >= PG_WORD) }; // 練過單字本身才算開始（例句、搭配詞會和別篇共用紀錄，只有那些不算）
  /* bar＝進度條長度 0–100：滿格就是達標（不是滿分）；🎧🔤 的口說是照實際分數 */
  const bar = (g, v) => { g.bar = g.done ? 100 : g.on ? Math.max(8, Math.min(95, Math.round(v * 100))) : 0; };
  voice.bar = voice.on ? Math.max(4, Math.min(100, Math.max(avg, voice.whole))) : 0; // 🎧 口說：長度＝實際分數（句子平均、整篇錄音最佳，取高的），達標只變綠、不會拉成滿格
  bar(quiz, quiz.pct / PG_QUIZ);
  word.bar = word.on ? Math.max(4, Math.min(100, word.avg)) : 0; // 🔤 口說：長度＝所有字的平均分數，達標只變綠、不會拉成滿格
  const ln = lisN(id), wl = ws.filter(o => o.pl >= 1).length;
  voice.lis = { n: ln, on: ln > 0, done: ln >= LIS_FULL }; bar(voice.lis, ln / LIS_FULL);
  word.lis = { ok: wl, on: ws.some(o => o.pl > 0), done: ws.length > 0 && wl === ws.length }; bar(word.lis, ws.length ? ws.reduce((t, o) => t + o.pl, 0) / ws.length : 0);
  const g = { voice, quiz, word, st: voice.done && quiz.done && word.done ? 'done' : voice.on || quiz.on || word.on || voice.lis.on || word.lis.on ? 'doing' : 'new' };
  pctKeep(id, g); return g;
}
/* ===== 綜合完成度（書本、主題標題列、D1–D7 的黃色進度）=====
   一篇＝5 條進度條的平均（已完成的文章算 100，還沒完成最多 99）；主題、本、D＝裡面所有文章的平均，全部完成才是 100。
   全部文章重算要幾百毫秒，所以先用上次算好的（localStorage dayPctV1，只存在這台、不同步），回到總表時在空閒時間分批重算，再直接更新畫面上的數字 */
let PCT = {}; try { PCT = JSON.parse(localStorage.getItem('dayPctV1') || '{}') || {}; } catch (e) {}
let PCT_TM = 0, PCT_Q = [];
function pctKeep(id, g) { PCT[id] = g.st === 'done' ? 100 : Math.min(99, Math.round((g.voice.lis.bar + g.voice.bar + g.word.lis.bar + g.word.bar + g.quiz.bar) / 5)); }
function pctAvg(xs) { // → 0–100；還沒算過回傳 null
  const v = xs.map(x => PCT[idOf(x)]).filter(n => n >= 0); if (!v.length) return null;
  const a = v.reduce((t, n) => t + n, 0) / v.length; return a > 0 && a < 1 ? 1 : v.some(n => n < 100) ? Math.min(99, Math.round(a)) : 100;
}
const pctXs = k => { const t = k.slice(0, 2), q = k.slice(2); return DATA.filter(x => t === 'd:' ? x.day === +q : t === 'p:' ? x.day > CORE_DAYS && x.week === +q : q === 'daily' ? x.day <= CORE_DAYS : x.day > CORE_DAYS && volOf(x) === q); }; // d:星期幾｜p:專案週次｜v:哪一本
const pctAt = (k, n) => `data-pct="${k}" style="--p:${n || 0}%"`;
const pctTx = n => n === null ? '' : n + '%';
const pctOkN = xs => xs.filter(x => PCT[idOf(x)] === 100).length;
function pctPaint() { // 只改數字和進度長度，不重畫總表
  main.querySelectorAll('[data-pct]').forEach(e => {
    const xs = pctXs(e.dataset.pct), n = pctAvg(xs), t = e.querySelector('.pct-t'), c = e.querySelector('.pct-n');
    e.style.setProperty('--p', (n || 0) + '%'); if (t) t.textContent = pctTx(n); if (c) c.textContent = `完成 ${pctOkN(xs)}/${xs.length}`;
  });
}
function pctSweep() { clearTimeout(PCT_TM); PCT_Q = DATA.slice(); PCT_TM = setTimeout(pctStep, 200); }
function pctStep() { // 每次最多算 25 毫秒，不卡住畫面；離開總表就停
  if (cur.view !== 'home') { PCT_Q = []; return; }
  const t0 = performance.now(); while (PCT_Q.length && performance.now() - t0 < 25) { try { pgOf(PCT_Q.shift()); } catch (e) {} }
  if (PCT_Q.length) { PCT_TM = setTimeout(pctStep, 15); return; }
  const ids = new Set(DATA.map(idOf)); Object.keys(PCT).forEach(k => { if (!ids.has(k)) delete PCT[k]; });
  try { localStorage.setItem('dayPctV1', JSON.stringify(PCT)); } catch (e) {} pctPaint();
}
const PG_ST = { done: ['已完成', 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'], doing: ['學習中', 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'], new: ['未開始', 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'] };
function pgLines(g) { // 格子裡的三條進度條（🎧🔤 分左右：左＝聽力、右＝口說）：灰＝還沒開始、黃＝進行中、綠＝達標
  const seg = o => `<span class="flex-1 rounded-full overflow-hidden" style="height:6px;background:rgba(148,163,184,.35)"><span class="block rounded-full" style="height:6px;width:${o.bar}%;background:${o.done ? 'var(--bar-done,#2f4bc7)' : 'var(--bar-part,#7f9bf0)'}"></span></span>`;
  return [['🎧', g.voice.lis, g.voice], ['🔤', g.word.lis, g.word], ['📝', g.quiz]].map(([ic, ...os]) => `<span class="flex items-center gap-1 text-[0.6875rem] leading-4 px-0.5"><span class="shrink-0">${ic}</span>${os.map(seg).join('')}</span>`).join('');
}
function pgTip(g) { // 滑鼠停留時的說明
  const v = g.voice, q = g.quiz, w = g.word;
  return `\n【${PG_ST[g.st][0]}】\n🎧 文章聽力：整篇聽過 ${v.lis.n} 次（${LIS_FULL} 次滿格）\n🎧 文章口說：句子平均 ${v.avg} 分（沒練的算 0），達標 ${v.ok}/${v.n} 句${v.whole ? `，整篇最佳 ${v.whole}%` : ''}\n🔤 單字聽力：${w.lis.ok}/${w.n} 個聽滿 ${PR_PL_FULL} 次\n🔤 單字口說：${w.ok}/${w.n} 個達標，平均 ${w.avg}%\n📝 綜合測驗掌握度 ${q.pct}%：考過 ${q.tried} 題、最近答對 ${q.ok} 題，${q.full}/${q.words} 個字已掌握`;
}
const pgLeg = () => `🎧 文章語音：左＝聽力（整篇聽 ${LIS_FULL} 次滿格）、右＝口說（每句得分的平均，沒練的算 0）<br>🔤 單字語音（核心單字＋詳解延伸）：左＝聽力（每個字聽 ${PR_PL_FULL} 次滿格）、右＝口說（每個字得分的平均，沒練的算 0）<br>📝 綜合測驗掌握度`;

/* 「繼續上次」：每一本各記各的（S.lastV＝{ 本: { w, d } }，跟學習紀錄一起同步）；S.last＝全部裡面最後一篇（首頁、選單用）。還沒有紀錄的本不顯示 */
const lastVol = x => x.day <= CORE_DAYS ? 'daily' : volOf(x);
function lastSet(w, d) { S.last = { w, d }; const x = find(w, d); if (x) S.lastV = Object.assign({}, S.lastV, { [lastVol(x)]: { w, d } }); }
function lastBox(id) {
  const l = (S.lastV || {})[id], g = S.last && find(S.last.w, S.last.d), x = l && find(l.w, l.d) || (g && lastVol(g) === id ? g : null);
  if (!x || lastVol(x) !== id) return '';
  return `<button onclick="go(${x.week},${x.day})" class="w-full mb-4 rounded-xl px-4 py-3 text-left bg-indigo-600 text-white cursor-pointer">
      <span class="block text-xs text-indigo-100">▶ 繼續上次</span>
      <span class="block font-semibold">${wdLab(x)} ${id === 'daily' ? thName(x) : esc(projName(x))}</span>
      <span class="block text-xs text-indigo-100 truncate">${esc(x.tag || '')}</span></button>`;
}

const MX = {
  progress: {
    label: '📖 進度', weeks: mxWeeks,
    h: '4.75rem', // 格子高度（三條進度條＋小主題）
    rowSub: (w, ctx) => { let n = 0; for (let d = 1; d <= CORE_DAYS; d++) { const x = find(w, d); if (x && (ctx[idOf(x)] = pgOf(x)).st === 'done') n++; } return `${n}/7`; }, // D1–D7 三項都達標的篇數
    cell(x, w, d, ctx) {
      const g = ctx[idOf(x)] || pgOf(x), sub = x.project ? '📁' + String(x.project).slice(0, 5) : x.subtopic ? stAbbr(x.subtopic) : '';
      return { title: mxTitle(x) + pgTip(g), cls: PG_ST[g.st][1],
        html: pgLines(g) + (sub ? `<span class="block text-[0.5625rem] font-normal leading-3 opacity-70 truncate px-0.5">${esc(sub)}</span>` : '') };
    },
    top: () => lastBox('daily'),
    legend: pgLeg
  },
  media: {
    label: '🎧 音檔', weeks: () => mtWeeks(), // 下一篇在新的一週時，多一列給「＋」
    cell(x) {
      const m = mp3State(x), t = tmInfo(x).state;
      return { title: mxTitle(x), cls: 'text-xs font-semibold ' + (itemOk(x) ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' : ((m === 'none' && t !== 'ok') || t === 'bad') ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'),
        html: `${x.type === 'Listening' ? '🎧' : '📄'}<span class="block text-[0.6875rem] font-normal leading-4">♪${m === 'ok' ? '✔' : m === 'unk' ? '?' : '✖'} ⏱${t === 'ok' ? '✔' : t === 'partial' ? '△' : '✖'}</span>` };
    },
    empty: (w, d) => !isNextGen(w, d) ? null : ({ title: `新增 W${w} D${d}`, onclick: `openGen(${w},${d})`, cls: 'border border-dashed border-indigo-400 text-indigo-600 dark:text-indigo-400 text-lg', html: '＋' }),
    head: () => '🛠 維護總覽',
    top() {
      const { N, mpOk, tm } = mxMedia();
      return `<div class="${card} p-4 mb-4 text-sm"><div class="flex flex-wrap gap-x-6 gap-y-1">
    <span>文章 <b>${N}</b> 篇</span>
    <span>mp3：${AU.idx ? `<b class="text-emerald-600 dark:text-emerald-400">${mpOk}</b> / ${N}${mpOk < N ? ` <span class="text-rose-600 dark:text-rose-400">（缺 ${N - mpOk}）</span>` : ' ✔'}` : '<span class="text-amber-600 dark:text-amber-400">尚未讀到 audio/index.json</span>'}</span>
    <span>timing 完成：<b class="text-emerald-600 dark:text-emerald-400">${tm.ok}</b> / ${N}</span></div>
    ${tm.ok < N ? `<p class="mt-1 text-xs text-slate-500">未完成的 timing：未做 <b>${tm.none}</b>　部分 <b>${tm.partial}</b>　異常 <b>${tm.bad}</b></p>` : ''}
    <div class="flex flex-wrap items-center gap-2 mt-2 text-xs"><button onclick="recheckAudio()" class="${btn} border border-slate-300 dark:border-slate-700 !py-0.5 !px-2 text-xs">重新讀取 audio/index.json</button><span class="text-slate-400">timing 看 daily.json 內的 timing 欄位；放好 mp3 並執行 daily_timestamps_文章對時.py、重新整理後更新</span></div></div>`;
    },
    legend: () => '格子：♪＝有沒有 mp3，⏱＝timing（✔ 完成、△ 只涵蓋部分句子、✖ 未做或異常）。綠＝都完成，黃＝其中一項未完成，紅＝都沒有或 timing 異常。點格子看細節；「＋」是下一篇要新增的文章，合併進來後會自動移到再下一篇。',
    extra() {
      const { todo, ne } = mxMedia();
      let h = `<section class="mb-5"><button onclick="toggleMTools()" aria-expanded="${MTOPEN}" class="w-full flex items-center justify-between gap-2 text-left text-sm font-bold mb-2 cursor-pointer"><span>${MTOPEN ? '▾' : '▸'} 維護工具</span></button>${MTOPEN ? `<div class="grid grid-cols-2 sm:grid-cols-4 gap-3">${mtItems().map(mtTile).join('')}</div>` : ''}</section>`;
      if (todo.length) {
        h += `<section class="${card} p-4 mb-4"><h3 class="font-bold text-sm mb-2">待處理（${todo.length}）</h3><div class="space-y-1">${todo.slice(0, 12).map(x => `<button onclick="openItem(${x.week},${x.day})" class="w-full text-left rounded-lg px-2 py-1.5 flex items-center gap-2 text-sm cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"><b class="shrink-0">${wdLab(x, '·')}</b><span class="truncate flex-1 text-slate-500">${esc(x.tag || '')}</span><span class="shrink-0 text-xs text-rose-600 dark:text-rose-400">${todoOf(x).join('、') || '確認 mp3 狀態'}</span></button>`).join('')}${todo.length > 12 ? `<p class="text-xs text-slate-400 px-2">…還有 ${todo.length - 12} 篇，<button onclick="openLack()" class="underline cursor-pointer text-indigo-600 dark:text-indigo-400">到「🧩 文章待補」看全部</button></p>` : ''}</div></section>`;
      }
      return h + tslSection() + `<div class="grid sm:grid-cols-2 gap-3"><button onclick="openAudio()" class="${btn} border border-slate-300 dark:border-slate-700">🎧 音檔／Timing 清單</button><button onclick="openGen(${ne.w},${ne.d})" class="${btn} bg-indigo-600 text-white">＋ 新增下一篇（W${ne.w} · D${ne.d}）</button></div>
  <a href="vocab.html" onclick="tslPreset()" class="${card} flex items-center gap-3 p-4 mt-3 hover:ring-2 hover:ring-indigo-400"><span class="text-3xl">📚</span><span class="flex-1 min-w-0"><span class="block font-bold">TSL 單字總表</span><span class="block text-xs text-slate-500 dark:text-slate-400">New TOEIC Service List 1250 字 · 看還缺哪些</span></span><span class="text-indigo-600 dark:text-indigo-400 text-xl shrink-0">→</span></a>`;
    }
  },
  topics: {
    label: '🗂 題材', weeks: mxWeeks,
    cell(x, w, d, ctx) { // 同一個 D 之前已用過的子題材標琥珀色
      const seen = ctx.seen = ctx.seen || {}, k = d + '|' + x.subtopic, dup = d <= CORE_DAYS && !!seen[k]; seen[k] = 1;
      return { title: mxTitle(x) + (dup ? '（此 D 已用過）' : ''), cls: 'text-[0.6875rem] leading-4 font-medium ' + (dup ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'),
        html: `<span class="line-clamp-2">${esc(x.project ? '📁' + x.project : x.subtopic || '未標')}</span>` };
    },
    head: () => '🗂 題材總覽',
    top() {
      const U = topicUse(); let total = 0, used = 0;
      Object.keys(SUBTOPICS).forEach(k => SUBTOPICS[k].forEach(t => { total++; if (U[k][t].length) used++; }));
      return `<p class="mb-3 text-sm text-slate-500 dark:text-slate-400">已涵蓋 <b class="text-emerald-600 dark:text-emerald-400">${used}</b> / ${total} 個小主題，還有 <b class="${total - used ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}">${total - used}</b> 個未用。點文章編號可直接開啟。</p>`;
    },
    legend: () => '每格是該篇的子題材；<span class="text-amber-600 dark:text-amber-400">琥珀色</span>＝同一個 D 之前已用過。滑鼠停留看完整標題。',
    extra: topicSections
  }
};
/* ===== 文章總表的「本」=====
   Toeic Daily（daily）＝D1–D7；工作專案本、口說練習本、實際案例本＝專案文章（day 8 以上），分法見 projects.js；新增文章時選本（genBook），存在文章的 book 欄位。
   自己新增的本存在 localStorage 鍵 toeicBooksV1：[{ id, name, t, code 代號 }]（讀取在 projects.js 的 volMine；toeic 開頭會自動雲端同步；每筆都有 id，兩台都有新增時會依 id 合併，不跳衝突視窗）。
   內建的本寫在程式裡，不存。目前看哪一本只記在這個分頁（sessionStorage），重新開網頁會回到 Toeic Daily。文章、學習紀錄都不受影響 */
const VOL_BASE = [{ id: 'daily', name: 'Toeic Daily' }];
let VOLID = 'daily', VOLADD = null; // VOLADD＝新增中的名稱（null＝沒有在新增）
try { VOLID = sessionStorage.getItem('dailyBook') || 'daily'; } catch (e) {}
const volList = () => VOL_BASE.concat(projVols()).sort((a, b) => (a.name === '未歸檔') - (b.name === '未歸檔')); // 「未歸檔」永遠排最後
const volNow = () => mxMode() === 'topics' ? VOL_BASE[0] : volList().find(b => b.id === VOLID) || VOL_BASE[0]; // 題材只有 Toeic Daily
function volSet(id) { if (id !== VOLID) projShut(); VOLID = id; VOLADD = null; try { sessionStorage.setItem('dailyBook', id); } catch (e) {} cur.view = inMaint() ? 'maint' : 'home'; delete cur.nv; render(); }
function volAdd() { VOLADD = ''; renderMatrix(); document.getElementById('vol-name').focus(); }
function volCancel() { VOLADD = null; renderMatrix(); }
function volSave() {
  const name = String(VOLADD || '').trim().replace(/\s+/g, ' '), t = Date.now();
  if (!name) { dnToast('請先輸入這一本的名稱'); return; }
  if (volList().some(b => b.name.toLowerCase() === name.toLowerCase())) { dnToast('已經有「' + name + '」這一本'); return; }
  const id = 'b' + t.toString(36) + Math.random().toString(36).slice(2, 6);
  try { localStorage.setItem(VOL_KEY, JSON.stringify(volMine().concat({ id, name, t }))); localStorage.setItem(VOL_KEY, JSON.stringify(volMine())); } catch (e) { dnToast('存檔失敗，沒有新增'); return; }
  volSet(id); dnToast('已新增「' + name + '」');
}
function volKey(e) { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter') volSave(); else if (e.key === 'Escape') volCancel(); } // 中文選字時的 Enter 不算送出
function volBar() {
  const now = volNow().id, off = 'bg-slate-100 dark:bg-slate-800';
  const learn = !inMaint(), ico = '<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><path d="M6 2h13a1 1 0 0 1 1 1v14H7a1.5 1.5 0 0 0 0 3h13v2H6.5A3.5 3.5 0 0 1 3 18.5V5a3 3 0 0 1 3-3z"/></svg>';
  const one = b => { const xs = pctXs('v:' + b.id), n = pctAvg(xs); return `<button onclick="volSet('${b.id}')" ${b.id === now ? 'aria-current="true" ' : ''}${pctAt('v:' + b.id, n)} class="${btn} vb">${ico}<span>${esc(b.name)}</span>${xs.length ? `<span class="pct-t">${pctTx(n)}</span>` : ''}</button>`; }; // 學習：黃底＝綜合完成度，選中的本是紫色外框（樣式 .vb 在 style.css）；維護：照舊
  return `<div class="flex flex-wrap gap-2 mb-3 vol-bar relative">${volList().map(b => learn ? one(b) : `<button onclick="volSet('${b.id}')" ${b.id === now ? 'aria-current="true" ' : ''}class="${btn} ${b.id === now ? 'bg-indigo-600 text-white' : off}">📘 ${esc(b.name)}</button>`).join('')}<button onclick="volAdd()" aria-label="新增一本" title="新增一本" class="${btn} border border-dashed border-indigo-400 text-indigo-600 dark:text-indigo-400">＋</button></div>`
    + (VOLADD === null ? '' : `<div class="${card} p-4 mb-4"><label for="vol-name" class="block text-xs text-slate-500 mb-1">新的一本叫什麼名字？</label><div class="flex flex-wrap items-center gap-2"><input id="vol-name" type="text" maxlength="30" autocomplete="off" value="${esc(VOLADD)}" oninput="VOLADD=this.value" onkeydown="volKey(event)" class="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"><button onclick="volSave()" class="${btn} bg-indigo-600 text-white">新增</button><button onclick="volCancel()" class="${btn} border border-slate-300 dark:border-slate-700">取消</button></div></div>`);
}
/* 專案（主題）預設都收合；打開的只記在這個分頁（sessionStorage projOpen＝打開中的週次），看完文章回來還是開的，換一本就全部收合 */
let POPEN = new Set(); try { POPEN = new Set(JSON.parse(sessionStorage.getItem('projOpen') || '[]')); } catch (e) {}
function projKeep() { try { sessionStorage.setItem('projOpen', JSON.stringify([...POPEN])); } catch (e) {} }
function projShut() { POPEN.clear(); projKeep(); }
function projFold(w) { POPEN.has(w) ? POPEN.delete(w) : POPEN.add(w); projKeep(); const y = window.scrollY; renderMatrix(); window.scrollTo({ top: y }); const b = document.getElementById('pf-' + w); if (b) b.focus({ preventScroll: true }); }
function volProjects(id) { // 專案本：一個專案一張卡，每篇一列（編號、標題、三條進度條）
  const G = new Map();
  DATA.filter(x => volOf(x) === id).sort(volCmp).forEach(x => { if (!G.has(x.week)) G.set(x.week, []); G.get(x.week).push(x); });
  if (!G.size) return '';
  const M = inMaint();
  return [...G.values()].map(xs => {
    const w = xs[0].week, open = POPEN.has(w), gs = M || !open ? [] : xs.map(pgOf), okN = M ? xs.filter(itemOk).length : pctOkN(xs), nd = genNextDay(w), pn = M ? null : pctAvg(xs);
    const head = `<section class="${card} p-3 mb-4"><div class="flex items-center gap-2"><button id="pf-${w}" onclick="projFold(${w})" aria-expanded="${open}" ${M ? '' : pctAt('p:' + w, pn)} class="pf-btn ${M ? '' : 'pf-y '}flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer rounded-lg"><svg class="pf-ar shrink-0" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg><span class="font-bold min-w-0 flex-1"><span class="text-indigo-600 dark:text-indigo-400">${projOf(w).code}${projOf(w).no}</span> ${esc(projName(xs[0]))}</span><span class="pf-r shrink-0">${M ? '' : `<span class="pct-t">${pctTx(pn)}</span>`}<span class="pct-n text-xs text-slate-500 shrink-0">${M ? 'mp3・timing ' : ''}完成 ${okN}/${xs.length}</span></span></button><button onclick="openGen(${w},${nd})" aria-label="新增篇章 ${genLab(w, nd)}" title="新增篇章 ${genLab(w, nd)}" class="shrink-0 flex items-center justify-center rounded-lg text-sm cursor-pointer border border-dashed border-indigo-400 text-indigo-600 dark:text-indigo-400" style="width:2.75rem;align-self:stretch">＋</button></div>`; // 標題列整條都是展開／收合的按鈕（樣式 .pf-btn 在 style.css）；新增篇章放在右邊，不另外佔一整列
    if (!open) return head + '</section>';
    return head + `<div class="space-y-1 mt-2">`
      + xs.map((x, i) => `<button onclick="openFromMatrix(${x.week},${x.day})" title="${esc((x.tag || '') + (M ? '' : pgTip(gs[i])))}" class="w-full text-left rounded-lg px-3 py-2 flex items-center gap-2 cursor-pointer ${PG_ST[M ? 'new' : gs[i].st][1]}"><b class="shrink-0 text-sm" style="width:3rem">${wdLab(x)}</b><span class="flex-1 min-w-0 text-sm break-words">${esc(x.tag || '')}</span>${M ? `<span class="flex flex-wrap justify-end gap-1 shrink-0">${stChips(x)}</span>` : `<span class="shrink-0" style="width:5.5rem">${pgLines(gs[i])}</span>`}</button>`).join('') + '</div></section>';
  }).join('') + (M ? '<p class="text-xs text-slate-400 mb-5">♪＝mp3，⏱＝timing。點文章看細節。</p>' : `<p class="text-xs text-slate-400 mb-5">${pgLeg()}</p>`);
}
/* 書本列（手機可以左右滑）：重畫總表後捲動位置會歸零，所以要補回來。剛回到總表 → 選中的本放在中間；同一本重畫 → 留在原位；換了一本 → 選中框滑過去，書本列同時滑到中間 */
let VBAR_ID = null, VBAR_GO = null; // VBAR_GO＝滑動中的資料 { x 目的位置 }
function renderMatrix() {
  const o = main.querySelector('.vol-bar'), x = o ? o.scrollLeft : 0;
  mxDraw(); if ((!o || VBAR_ID === null || !o.querySelector('.vb')) && !inMaint()) pctSweep(); // 剛打開網頁或從別頁回來才重算
  const b = main.querySelector('.vol-bar'), on = b && b.querySelector('[aria-current]'), id = volNow().id; if (!on) return;
  const from = VBAR_ID, go = VBAR_GO, to = Math.max(0, Math.min(b.scrollWidth - b.clientWidth, on.offsetLeft - (b.clientWidth - on.offsetWidth) / 2));
  VBAR_ID = id; VBAR_GO = null;
  if (o && id === from) { b.scrollLeft = go ? go.x : x; return; }
  const old = o && b.querySelector(`[onclick="volSet('${from}')"]`);
  if (!old) { b.scrollLeft = to; return; } // 使用者指定要看到滑動，所以不看 Windows「動畫效果」的設定
  b.scrollLeft = x; volSlide(b, old, on, x, to);
}
function volSlide(b, old, on, x0, x1) { // 上面蓋一層「全部都是選中樣子」的書本列，只露出選中框的範圍，再把範圍從舊的本移到新的本
  const W = b.scrollWidth, H = b.clientHeight, me = VBAR_GO = { x: x1 }, MS = 520, lay = document.createElement('div');
  lay.setAttribute('aria-hidden', 'true'); lay.style.cssText = `position:absolute;left:0;top:0;width:${W}px;height:${H}px;pointer-events:none`;
  b.querySelectorAll('[onclick^="volSet"]').forEach(e => {
    const c = document.createElement('button'); c.tabIndex = -1; c.className = on.className; c.textContent = e.textContent;
    c.style.cssText = `position:absolute;box-sizing:border-box;white-space:nowrap;margin:0;border-radius:0;left:${e.offsetLeft}px;top:${e.offsetTop}px;width:${e.offsetWidth}px;height:${e.offsetHeight}px`; lay.appendChild(c);
  });
  const ring = on.classList.contains('vb'); if (ring) { lay.innerHTML = '<div class="vb-ring"></div>'; } // 學習的書本列：只移動紫色外框
  const bg = document.createElement('div'); bg.className = 'bg-indigo-600'; bg.style.cssText = 'position:absolute;inset:0'; if (!ring) lay.prepend(bg); // 兩本中間的空隙也要有底色
  const box = e => [e.offsetLeft, e.offsetTop, e.offsetWidth, e.offsetHeight], A = box(old), B = box(on), rad = getComputedStyle(on).borderTopLeftRadius, cls = on.className;
  let hold = false; const stop = () => { hold = true; }; // 滑到一半用手指去滑：書本列聽手指的
  ['touchstart', 'pointerdown', 'wheel'].forEach(t => b.addEventListener(t, stop, { passive: true, once: true }));
  const draw = k => {
    const [l, t, w, h] = A.map((v, i) => v + (B[i] - v) * k);
    if (ring) lay.firstChild.style.cssText = `left:${l}px;top:${t}px;width:${w}px;height:${h}px`; else lay.style.clipPath = `inset(${t}px ${W - l - w}px ${H - t - h}px ${l}px round ${rad})`; if (!hold) b.scrollLeft = x0 + (x1 - x0) * k;
  };
  on.style.transition = 'none'; on.className = ring ? cls + ' vb-mv' : old.className; draw(0); b.appendChild(lay);
  let t0 = 0; const step = t => {
    if (!b.isConnected) return;
    t0 = t0 || t; const p = Math.min(1, (t - t0) / MS); draw(p < .5 ? 4 * p * p * p : 1 - Math.pow(2 - 2 * p, 3) / 2);
    if (p < 1) return requestAnimationFrame(step);
    on.className = cls; lay.remove(); if (VBAR_GO === me) VBAR_GO = null;
  };
  requestAnimationFrame(step);
}
function mxDraw() {
  const bar = volBar(), vol = volNow(), M = inMaint();
  if (vol.id !== 'daily') {
    main.innerHTML = bar + (M ? `<header class="mb-3"><h2 class="text-xl md:text-2xl font-bold">${MX.media.head()}</h2></header>${MX.media.top()}` : lastBox(vol.id)) + (volProjects(vol.id) || `<div class="${card} p-6 md:p-12 mb-4 text-center text-slate-500"><h3 class="text-lg font-bold mb-2">${esc(vol.name)}</h3><p class="text-sm">這一本還沒有文章。</p></div>`)
      + `<button onclick="openGenBook('${vol.id}')" class="${btn} border border-dashed border-indigo-400 text-indigo-600 dark:text-indigo-400">＋ 在「${esc(vol.name)}」新增專案</button>` + (M ? `<div class="mt-5">${MX.media.extra()}</div>` : '');
    return;
  }
  const mode = mxMode(), C = MX[mode], NW = C.weeks(), ctx = {}, NC = CORE_DAYS, // 專案文章在其他本，不放進週次表
     modes = inMaint() ? ['media', 'topics'] : ['progress', 'topics'];
  const bd = 'border-b border-slate-100 dark:border-slate-800', edge = 'border-slate-200 dark:border-slate-800';
  let h = bar + (C.head ? `<header class="mb-3"><h2 class="text-xl md:text-2xl font-bold">${C.head()}</h2></header>` : '');
  h += `<div class="flex gap-1 mb-3">${modes.map(m => `<button onclick="mxSet('${m}')" class="${btn} !py-1.5 text-xs ${m === mode ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}">${MX[m].label}</button>`).join('')}</div>` + (C.top ? C.top() : '');
  h += `<div class="${card} overflow-hidden mb-2"><div class="overflow-x-auto"><table class="border-separate border-spacing-0 text-center${mode === 'media' ? '' : ' mx-wk mx-' + mode}"><thead><tr><th class="sticky left-0 z-10 w-14 min-w-[3.5rem] bg-white dark:bg-slate-900 border-b border-r ${edge}"></th>${THEMES.slice(0, NC).map((t, i) => { const n = mode === 'progress' ? pctAvg(pctXs('d:' + (i + 1))) : null; return `<th title="${esc(t)}" ${mode === 'progress' ? pctAt('d:' + (i + 1), n) : ''} class="${mode === 'progress' ? 'dy-y ' : ''}min-w-[5.5rem] px-1 py-2 border-b ${edge}"><span class="block text-sm font-bold">D${i + 1}</span><span class="block text-[0.625rem] font-normal text-slate-500 truncate max-w-[5.5rem]">${t}</span>${mode === 'progress' ? `<span class="pct-t">${pctTx(n)}</span>` : ''}</th>`; }).join('')}</tr></thead><tbody>`;
  for (let w = 1; w <= NW; w++) {
    h += `<tr><th class="sticky left-0 z-10 px-2 py-2 bg-white dark:bg-slate-900 border-r border-b ${edge} text-sm font-bold text-indigo-600 dark:text-indigo-400">W${w}${C.rowSub ? `<span class="block text-[0.6875rem] font-normal text-slate-500">${C.rowSub(w, ctx)}</span>` : ''}</th>`;
    for (let d = 1; d <= NC; d++) {
      const x = find(w, d), e = !x && C.empty && C.empty(w, d);
      if (x) { const c = C.cell(x, w, d, ctx); h += `<td class="p-1 ${bd}"><button onclick="openFromMatrix(${w},${d})" title="${esc(c.title)}" ${C.h ? `style="height:${C.h}" ` : ''}class="w-full h-14 px-1 rounded-lg cursor-pointer overflow-hidden ${c.cls}">${c.html}</button></td>`; }
      else if (e) h += `<td class="p-1 ${bd}"><button onclick="${e.onclick}" title="${esc(e.title || '')}" aria-label="${esc(e.title || '')}" class="w-full h-14 rounded-lg cursor-pointer ${e.cls}">${e.html}</button></td>`;
      else h += `<td class="p-1 ${bd}"><div class="h-14 rounded-lg flex items-center justify-center text-slate-300 dark:text-slate-700">—</div></td>`;
    }
    h += '</tr>';
  }
  main.innerHTML = h + `</tbody></table></div></div><p class="text-xs text-slate-400 mb-5">${C.legend()}</p>` + (C.extra ? C.extra() : '');
}

/* ===== 選單 ===== */
function renderLaunch() {
  const N = DATA.length, done = DATA.filter(x => S.ans[idOf(x)] && S.ans[idOf(x)].done).length;
  const last = S.last && find(S.last.w, S.last.d);
  const mpMiss = AU.idx ? DATA.filter(x => mp3State(x) !== 'ok').length : null, tmMiss = DATA.filter(x => tmInfo(x).state !== 'ok').length;
  const hov = 'hover:ring-2 hover:ring-indigo-400';
  main.innerHTML = `<header class="mb-6"><h2 class="text-xl md:text-2xl font-bold">TOEIC Daily Coach</h2><p class="mt-1 text-sm text-slate-500">請選擇要進入的頁面</p></header>
  <div class="grid sm:grid-cols-2 gap-4">
    <button onclick="enterSec('learn')" class="${card} ${hov} p-5 text-left cursor-pointer">
      <span class="text-3xl">📖</span><h3 class="font-bold text-lg mt-2">學習</h3>
      <p class="mt-1 text-sm text-slate-600 dark:text-slate-400">每日閱讀／聽力、核心單字、隨堂測驗、語音練習</p>
      <p class="mt-3 text-xs text-slate-500">已完成測驗 ${done} / ${N} 天${last ? `<br>上次：${wdLab(last)} ${esc(last.tag || '')}` : ''}</p></button>
    <button onclick="enterSec('maint')" class="${card} ${hov} p-5 text-left cursor-pointer">
      <span class="text-3xl">🛠</span><h3 class="font-bold text-lg mt-2">維護</h3>
      <p class="mt-1 text-sm text-slate-600 dark:text-slate-400">文章總覽、mp3 與 timing、新增文章、入庫／回報彙整、題材總覽</p>
      <p class="mt-3 text-xs text-slate-500">文章 ${N} 篇　${mpMiss == null ? 'mp3 狀態未讀到' : `<span class="${mpMiss ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}">缺 mp3 ${mpMiss}</span>`}　<span class="${tmMiss ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}">timing 未完成 ${tmMiss}</span>${tslBadge()}<br>入庫 ${dnMarks().length}　新單字 ${nwList().length}　<span class="${dnOpenRpN() ? 'text-rose-600 dark:text-rose-400' : ''}">回報待處理 ${dnOpenRpN()}</span>　題材${topicCover()}</p></button>
  </div>`;
}

/* 維護 → TSL 單字總表：點進去時預設篩成「還缺」（還沒生成詳解的字）；vocab.html 會讀這個設定，用完即清除 */
function tslPreset(st) { try { sessionStorage.setItem('tslState', JSON.stringify({ F: { st: st || 'miss' }, open: [], y: 0 })); } catch (e) {} }

/* ===== 維護總覽：週次 × 天數矩陣，格內顯示 mp3／timing 狀態 ===== */
/* ===== 核心單字卡：顯示「多詞性／多義」摘要（資料來自該字的 extra_vocab 詳解：pos_uses／senses；有 2 筆以上才顯示）===== */
function dyMulti(x, v) {
  const e = typeof dnFindExtraAny === 'function' ? dnFindExtraAny(x, v.word) : null; if (!e) return '';
  const pu = (Array.isArray(e.pos_uses) ? e.pos_uses : []).filter(o => o && o.pos && o.zh), sn = (Array.isArray(e.senses) ? e.senses : []).filter(o => o && o.zh);
  const line = (t, arr) => arr.length > 1 ? `<p class="text-xs mt-1 text-amber-700 dark:text-amber-300"><b>${t}</b>：${arr.map(o => `${o.pos ? `<i>${esc(o.pos)}</i> ` : ''}${esc(o.zh)}${o.in_passage ? '（本篇）' : ''}`).join('　／　')}</p>` : '';
  return line('多詞性', pu) + line('多義', sn);
}
/* ===== TSL 詳解缺口：核心單字（vocab）裡屬於 TSL、但還沒有 extra_vocab 詳解的字 =====
   判斷：任何一篇文章的 extra_vocab 有該字（text），或它出現在該篇某個詳解的 forms／derived 裡，就算有詳解（與 scan_audio_更新音檔索引.py 同一套）。 */
function tslGaps() {
  if (typeof TSL_WORDS === 'undefined') return null; // daily.html 沒載入 tsl.js
  const rk = new Map(); TSL_WORDS.forEach((w, i) => { const k = tslNz(w); if (!rk.has(k)) rk.set(k, i + 1); });
  const cov = new Set(); // 同一個字在別篇已有詳解就沿用，所以全部文章一起算
  (LIB ? [LIB] : []).concat(DATA).forEach(x => dnExtraOf(x).forEach(e => { cov.add(tslNz(e.text || e.word)); (e.forms || []).concat(e.derived || []).forEach(f => { if (f && f.w) cov.add(tslNz(f.w)); }); }));
  const groups = []; let total = 0, ok = 0;
  [...DATA].sort((a, b) => a.week - b.week || a.day - b.day).forEach(x => {
    const miss = [];
    (x.vocab || []).forEach((v, i) => {
      const k = tslNz(v.word), r = rk.get(k); if (!r) return;
      total++; if (cov.has(k)) ok++; else miss.push({ word: v.word, i, r });
    });
    if (miss.length) groups.push({ x, miss });
  });
  return { groups, total, ok, miss: total - ok };
}
function tslBadge() {
  const g = tslGaps(); if (!g) return '';
  return `　<span class="${g.miss ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}">TSL 缺詳解 ${g.miss}</span>`;
}
const tslGrp = qid => { const g = tslGaps(); return g && g.groups.find(o => idOf(o.x) === qid); };
function tslEnsure(o) { o.miss.forEach(m => dnMarkVocab(o.x, o.x.vocab[m.i])); save(); return new Set(o.miss.map(m => dnKey(m.word))); }
function tslFlash(b, t) { if (!b) return; const o = b.dataset.o || (b.dataset.o = b.textContent); b.textContent = t; setTimeout(() => { b.textContent = o; }, 1200); }
function tslCopy(qid, b) { // 把這篇缺詳解的 TSL 字加進入庫，並複製只含這些字的 AI 提示詞
  const o = tslGrp(qid); if (!o) return;
  const only = csQuiet(() => tslEnsure(o));
  auCopy(dnPrompt(qid, only)); tslFlash(b, '✓ 已複製');
}
function tslToMarks(qid) { const o = tslGrp(qid); if (!o) return; tslEnsure(o); DN.mf = 'todo'; dnNav('marks'); }
function tslOpen(w, d, i) { cur.w = w; cur.d = d; dnOpenVocab(i); } // 看核心單字卡（沒有詳解時會顯示「尚未補充詳解」）
function tslCopyWords(b) {
  const g = tslGaps(); if (!g) return;
  auCopy(g.groups.flatMap(o => o.miss).sort((a, c) => a.r - c.r).map(m => m.word).join(', ')); tslFlash(b, '✓ 已複製');
}
function tslSection() {
  const sec = `${card} p-4 mb-4`, g = tslGaps();
  if (!g) return `<section id="tsl-sec" class="${sec}"><h3 class="font-bold text-sm">📚 TSL 單字詳解</h3><p class="text-xs text-amber-600 mt-1">未載入 tsl.js（請在 daily.html 加入 &lt;script src="tsl.js"&gt;）。</p></section>`;
  const sb = `${btn} border border-slate-300 dark:border-slate-700 !py-1 !px-2.5 text-xs`;
  let h = `<section id="tsl-sec" class="${sec}"><div class="flex flex-wrap items-center justify-between gap-2"><h3 class="font-bold text-sm">📚 TSL 單字詳解</h3>
    <div class="flex gap-2">${g.miss ? `<button onclick="tslCopyWords(this)" class="${sb}">複製缺詳解單字</button>` : ''}<a href="vocab.html" onclick="tslPreset('gap')" class="${sb}">TSL 總表 →</a></div></div>
    <p class="mt-1 text-xs text-slate-500">文章核心單字中屬於 TSL 的字：共 <b>${g.total}</b> 個，已有詳解 <b class="text-emerald-600 dark:text-emerald-400">${g.ok}</b>，缺詳解 <b class="${g.miss ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}">${g.miss}</b>。</p>
    <div class="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 mt-2 overflow-hidden"><div class="h-full" style="background:var(--bar-done,#2f4bc7);width:${g.total ? Math.round(g.ok / g.total * 100) : 0}%"></div></div>`;
  if (!g.miss) return h + `<p class="mt-3 text-sm text-emerald-600 dark:text-emerald-400">✔ 目前每個 TSL 核心單字都有詳解</p></section>`;
  h += `<div class="mt-3 space-y-3">` + g.groups.map(o => {
    const x = o.x, id = idOf(x);
    return `<div class="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
      <div class="flex flex-wrap items-center justify-between gap-2"><button onclick="openItem(${x.week},${x.day})" class="text-sm font-bold text-indigo-600 dark:text-indigo-400 underline cursor-pointer">${wdLab(x)} ${esc(x.tag || '')}</button>
        <div class="flex gap-1.5"><button onclick="tslCopy('${id}',this)" class="${btn} bg-indigo-600 text-white !py-1 !px-2.5 text-xs">複製 AI 提示詞（${o.miss.length}）</button><button onclick="tslToMarks('${id}')" class="${sb}">加入入庫彙整</button></div></div>
      <div class="flex flex-wrap gap-1.5 mt-2">${o.miss.map(m => `<button onclick="tslOpen(${x.week},${x.day},${m.i})" title="TSL 詞頻排名 #${m.r}" class="text-xs rounded-full px-2.5 py-1 bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 cursor-pointer">${esc(m.word)} <span class="opacity-60">#${m.r}</span></button>`).join('')}</div></div>`;
  }).join('') + `</div><p class="mt-3 text-[0.6875rem] text-slate-400 leading-relaxed">流程：按「複製 AI 提示詞」（會順便把這些字加入入庫）貼給 AI → AI 回傳的 JSON 存成 w{週}d{天}_extra.json → json_merge_合併JSON.py 合併進 daily.json → 執行 scan_audio_更新音檔索引.py 並上傳 → 重新整理，這裡與 TSL 總表就會更新。</p></section>`;
  return h;
}

/* ===== P2／P3a：文稿草稿、文稿補丁、調整提示詞、題目／收藏／入庫標註的連動 ===== */
const DF_KEY = 'toeicDailyDrafts'; // 草稿：[{id,t,text,base,orig,pp?,opp?}]；鍵名以 toeic 開頭 → cloud-sync 會同步，每筆有 id、t，可直接合併
const dfAll = () => { try { const a = JSON.parse(localStorage.getItem(DF_KEY) || '[]'); return Array.isArray(a) ? a.filter(d => d && d.id) : []; } catch (e) { return []; } };
const dfGet = id => dfAll().find(d => d.id === id) || null;
function dfPut(d) { const a = dfAll().filter(o => o.id !== d.id); a.push(d); try { localStorage.setItem(DF_KEY, JSON.stringify(a)); } catch (e) {} }
function dfRemove(id) { try { localStorage.setItem(DF_KEY, JSON.stringify(dfAll().filter(o => o.id !== id))); } catch (e) {} }
const dfHash = s => { let h = 0x811c9dc5; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); };
const dfClone = o => JSON.parse(JSON.stringify(o));
const dfNorm = t => String(t == null ? '' : t).replace(/\r\n?/g, '\n').replace(/^\s+|\s+$/g, '');
const dfPpNorm = a => (Array.isArray(a) ? a : []).map(q => ({ phrase: String(q.phrase || '').trim(), meaning: String(q.meaning || '').trim(), usage: String(q.usage || '').trim() }));
const dfPpOf = x => dfPpNorm(x.presentation_phrases);
const dfPpEq = (a, b) => JSON.stringify(dfPpNorm(a)) === JSON.stringify(dfPpNorm(b));
const dfPpKept = pp => dfPpNorm(pp).filter(q => q.phrase || q.meaning || q.usage);

/* 通用比對（最長共同子序列）：A、B 為陣列，回傳 [{t:'='|'-'|'+', v}] */
function dfOps(A, B) {
  const n = A.length, m = B.length, W = m + 1, T = new Uint16Array((n + 1) * W), out = [];
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) T[i * W + j] = A[i] === B[j] ? T[(i + 1) * W + j + 1] + 1 : Math.max(T[(i + 1) * W + j], T[i * W + j + 1]);
  let i = 0, j = 0;
  while (i < n && j < m) { if (A[i] === B[j]) { out.push({ t: '=', v: A[i] }); i++; j++; } else if (T[(i + 1) * W + j] >= T[i * W + j + 1]) out.push({ t: '-', v: A[i++] }); else out.push({ t: '+', v: B[j++] }); }
  while (i < n) out.push({ t: '-', v: A[i++] }); while (j < m) out.push({ t: '+', v: B[j++] });
  return out;
}
function dfDiff(a, b) { // 逐字（詞）比對，相鄰同類合併
  const tk = s => String(s).match(/\s+|[A-Za-z0-9’'\-]+|[^\sA-Za-z0-9]/g) || [];
  const A = tk(a), B = tk(b);
  if (A.length * B.length > 3e6) return [{ t: '-', s: String(a) }, { t: '+', s: String(b) }];
  const out = [];
  dfOps(A, B).forEach(o => { const l = out[out.length - 1]; if (l && l.t === o.t) l.s += o.v; else out.push({ t: o.t, s: o.v }); });
  return out;
}
function dfDiffHtml(a, b) {
  const ops = dfDiff(a, b);
  return ops.map(o => {
    const t = o.t !== '=' && !/\S/.test(o.s) && /\n/.test(o.s) ? '↵' + o.s : o.s;
    return o.t === '=' ? esc(t) : `<${o.t === '+' ? 'ins' : 'del'} class="${o.t === '+' ? 'df-add' : 'df-del'}">${esc(t)}</${o.t === '+' ? 'ins' : 'del'}>`;
  }).join('');
}
function dfSentDiff(a, b) { // 逐句差異（給提示詞用）
  const sp = t => (typeof splitSentences === 'function' ? splitSentences(t) : []).map(r => t.slice(r[0], r[1]));
  return dfOps(sp(a), sp(b)).filter(o => o.t !== '=').map(o => (o.t === '-' ? '－ 刪除：' : '＋ 新增：') + o.v);
}
function dfPpDiff(a, b) { // 簡報句型逐項：以 phrase 當身分
  const A = dfPpKept(a), B = dfPpKept(b), out = [];
  B.forEach(q => { const o = A.find(p => p.phrase === q.phrase); if (!o) out.push({ k: '＋ 新增', q }); else if (o.meaning !== q.meaning || o.usage !== q.usage) out.push({ k: '～ 修改', q, o }); });
  A.forEach(p => { if (!B.some(q => q.phrase === p.phrase)) out.push({ k: '－ 刪除', q: p }); });
  return out;
}

/* 單字是否出現在文稿（與 json_merge_合併JSON.py／passageHtml 同規則：片語須完整，單字容許字尾變化） */
const dfHas = (p, w) => { w = String(w || '').trim(); if (!w) return false; const s = /\s/.test(w) ? w : w.replace(/e$/i, ''); return new RegExp('\\b' + s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(p); };
const mkSpan = m => m.src !== 'detail' && m.to > m.from;
const mkLostIn = (x, p) => dnMarksOf(idOf(x)).filter(m => mkSpan(m) && ![m.text, m.form].some(t => t && String(p).toLowerCase().includes(String(t).toLowerCase())));

/* 入庫標註重新對位：文稿被補丁改過後，位置（from／to）可能不對。找最近的同字重新對上；找不到的不動（網頁只是不畫底線，不會壞） */
function mkRelink() {
  let n = 0;
  dnMarks().forEach(m => {
    if (!mkSpan(m)) return;
    const x = dnArt(m.qid); if (!x) return;
    const p = String(x.passage || ''), L = p.toLowerCase(), t = [m.form, m.text].map(v => String(v || '').toLowerCase()).find(v => v && L.includes(v)); if (!t) return; // form＝用原形入庫時，文章裡實際的拼法（left → leave）
    if (p.slice(m.from, m.to).toLowerCase() === t) return;
    let best = -1, i = L.indexOf(t);
    while (i >= 0) { if (best < 0 || Math.abs(i - m.from) < Math.abs(best - m.from)) best = i; i = L.indexOf(t, i + 1); }
    if (best < 0) return;
    m.from = best; m.to = best + t.length;
    if (m.type !== 'sentence') m.ctx = dnCtxOf(p, m.from, m.to, m.text);
    m.updated = Date.now(); n++;
  });
  if (n) { save(); try { dnToast('已重新對齊 ' + n + ' 筆入庫標註的位置'); } catch (e) {} }
  return n;
}

/* 題目指紋與收藏對位：S.sig[id] = { v:[核心單字], q:題目指紋 }。
   v：核心單字改了（修正補丁增刪換字），生詞本收藏（v:id:索引）依單字重新對應；q：題目改了而且這台裝置有舊作答／錯題收藏 → 詢問是否清除。 */
const qFp = x => dfHash(JSON.stringify((x.questions || []).map(q => [q.kind, q.q, q.opts, q.ans])));
const qSavedKeys = id => Object.keys(S.saved || {}).filter(k => { const a = k.split(':'); return a[0] === 'q' && a[1] === id; });
const qTouched = id => { const r = (S.ans || {})[id]; return !!(r && (r.done || (r.sel || []).some(v => v !== null))) || qSavedKeys(id).length > 0; };
const qStale = x => { const sg = (S.sig || {})[idOf(x)]; return !!(sg && sg.q && sg.q !== qFp(x) && qTouched(idOf(x))); };
function sigSync() {
  S.sig = S.sig || {}; S.saved = S.saved || {}; let ch = false;
  DATA.forEach(x => {
    const id = idOf(x), W = (x.vocab || []).map(v => String(v.word || '').trim().toLowerCase()), fp = qFp(x), sg = S.sig[id];
    if (!sg) { S.sig[id] = { v: W, q: fp }; ch = true; return; }
    if (JSON.stringify(sg.v) !== JSON.stringify(W)) {
      const keep = [];
      Object.keys(S.saved).forEach(k => {
        const a = k.split(':'); if (a[0] !== 'v' || a[1] !== id) return;
        const ow = (sg.v || [])[+a[2]], ni = ow == null ? -1 : W.indexOf(ow);
        delete S.saved[k]; if (ni >= 0) keep.push(`v:${id}:${ni}`);
      });
      keep.forEach(k => { S.saved[k] = 1; });
      sg.v = W; ch = true;
    }
    if (sg.q !== fp && !qTouched(id)) { sg.q = fp; ch = true; }
  });
  if (ch) save();
}
function qStaleBanner(x) {
  if (!qStale(x)) return '';
  const id = idOf(x);
  return `<div class="mb-4 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950 p-3 text-xs leading-relaxed text-amber-800 dark:text-amber-200">⚠ 這篇的<b>題目已更新</b>，但這台裝置還留著舊題目的作答或錯題本收藏。作答是依題號存的，會被套到新題目上。<div class="flex flex-wrap gap-2 mt-2"><button onclick="qStaleClear('${id}')" class="${btn} !py-1.5 text-xs bg-rose-600 text-white">清除舊作答與錯題本收藏</button><button onclick="qStaleKeep('${id}')" class="${btn} !py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200">保留（接受新題目）</button></div></div>`;
}
function qStaleClear(id) {
  const x = DATA.find(d => idOf(d) === id); if (!x) return;
  if (!confirm(`清除這台裝置上 ${id} 的作答，以及錯題本收藏 ${qSavedKeys(id).length} 筆？\n\n生詞本（單字收藏）不受影響。若有登入雲端同步，其他裝置會在下次同步時一起被覆蓋。`)) return;
  if (S.ans) delete S.ans[id];
  qSavedKeys(id).forEach(k => { delete S.saved[k]; });
  S.sig[id].q = qFp(x); save(); try { dnToast('已清除 ' + id + ' 的舊作答'); } catch (e) {} render();
}
function qStaleKeep(id) { const x = DATA.find(d => idOf(d) === id); if (!x) return; S.sig[id].q = qFp(x); save(); render(); }

/* ---- 草稿工作區（輸入框裡的內容；按「儲存草稿」才寫進 localStorage） ---- */
let DFW = null;
function dfWork(x) {
  const id = idOf(x);
  if (!DFW || DFW.id !== id) { const d = dfGet(id); DFW = { id, text: d ? d.text : String(x.passage || ''), pp: dfClone(d && d.pp ? d.pp : dfPpOf(x)), touched: !!(d && d.pp), keep: !!(d && d.keep) }; } // keep＝mp3 念的就是新文稿，不用重錄
  return DFW;
}
function dfState(x) { // none｜draft｜applied（草稿已被套用進 daily.json）｜stale（存草稿之後，原文又被改過）
  const d = dfGet(idOf(x)); if (!d) return 'none';
  const p = String(x.passage || '');
  if (dfNorm(d.text) === dfNorm(p) && (!d.pp || dfPpEq(d.pp, dfPpOf(x)))) return 'applied';
  return d.base === dfHash(p) ? 'draft' : 'stale';
}
function dfCheck(x, W) {
  const err = [], warn = [], info = [], p = dfNorm(W.text), op = String(x.passage || '');
  if (!p) err.push('文稿不能是空的');
  if (/[\u001c-\u001f\u0085\ufeff]/.test(p)) err.push('文稿含有特殊空白字元（U+001C–001F、U+0085、U+FEFF）：對時腳本與網頁的判斷不同，切句會不一致，請刪掉');
  if (p) {
    const ss = typeof splitSentences === 'function' ? splitSentences(p).length : 0, os = typeof splitSentences === 'function' ? splitSentences(op).length : 0;
    if (dfNorm(op) !== p) info.push(`切成 ${ss} 句（原本 ${os} 句）。` + (dfSameWords(op, p) ? '只改標點或大小寫：合併後 mp3 留著，只要重新對時' : W.keep ? '合併後 mp3 留著，只要重新對時' : '合併後舊 mp3 會移到 Trash，要重新做 mp3 再對時'));
    const miss = (x.vocab || []).filter(v => !dfHas(p, v.word)).map(v => v.word);
    if (miss.length) warn.push(`核心單字沒有出現在新文稿：${miss.join('、')}（網頁無法標示；套用後請用調整提示詞換字）`);
    const xm = (x.extra_vocab || []).filter(e => !dfHas(p, e.text || e.word)).map(e => e.text || e.word);
    if (xm.length) warn.push(`詳解的字沒有出現在新文稿：${xm.join('、')}`);
    const lost = mkLostIn(x, p);
    if (lost.length) warn.push(`入庫標註在新文稿找不到：${lost.map(m => m.text).join('、')}（不會壞，只是不畫底線）`);
  }
  const pp = dfPpOf(x);
  if (pp.length && !W.touched) info.push(`這篇有簡報句型（${pp.length} 句）。文稿改了，要不要一起檢查？可在下面編輯，或用「調整提示詞」請 AI 檢查。`);
  if (W.touched) {
    W.pp.forEach((q, i) => { const f = ['phrase', 'meaning', 'usage'].filter(k => !String(q[k] || '').trim()); if (f.length && f.length < 3) err.push(`簡報句型第 ${i + 1} 句缺：${f.join('／')}`); });
    if (!dfPpKept(W.pp).length && pp.length) warn.push('句型全部刪除：補丁裡「空陣列＝不改」，沒辦法用補丁清空句型（要清空請直接改 daily.json）');
  }
  return { err, warn, info };
}
function dfBuild(x) { // → { o: 補丁物件, c, same, none }
  const W = dfWork(x), c = dfCheck(x, W);
  if (c.err.length) return { c };
  const p = dfNorm(W.text), same = p === dfNorm(x.passage);
  const o = { week: x.week, day: x.day, passage: same ? String(x.passage) : p };
  const pp = dfPpKept(W.pp);
  if (W.touched && pp.length && !dfPpEq(pp, dfPpOf(x))) o.presentation_phrases = pp;
  if (!same && W.keep && !dfSameWords(x.passage, p)) o.keep_audio = true;
  return { o, c, none: same && !o.presentation_phrases };
}
function dfFile(x, k) { return idOf(x) + '_' + k + '.json'; }
function dfDownload(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
function dfRepaint() { const x = find(cur.w, cur.d), el = document.getElementById('df-sec'); if (x && el) el.outerHTML = dfSection(x); afRepaint(); }
function dfKeep(v) { const x = find(cur.w, cur.d); if (!x) return; dfWork(x).keep = v; dfLiveRepaint(); afRepaint(); }
function dfLiveRepaint() { const x = find(cur.w, cur.d), el = document.getElementById('df-live'); if (x && el) el.outerHTML = dfLive(x); }
function dfInput(v) { const x = find(cur.w, cur.d); if (!x) return; dfWork(x).text = v; dfLiveRepaint(); }
function dfPpIn(i, k, v) { const x = find(cur.w, cur.d); if (!x) return; const W = dfWork(x); if (!W.pp[i]) return; W.pp[i][k] = v; W.touched = true; dfLiveRepaint(); }
function dfPpAdd() { const x = find(cur.w, cur.d); if (!x) return; const W = dfWork(x); W.pp.push({ phrase: '', meaning: '', usage: '' }); W.touched = true; dfRepaint(); }
function dfPpDel(i) { const x = find(cur.w, cur.d); if (!x) return; const W = dfWork(x); W.pp.splice(i, 1); W.touched = true; dfRepaint(); }
function dfSave(quiet) {
  const x = find(cur.w, cur.d); if (!x) return false;
  const W = dfWork(x), p = String(x.passage || ''), same = dfNorm(W.text) === dfNorm(p), ppSame = !W.touched || dfPpEq(dfPpKept(W.pp), dfPpOf(x));
  if (same && ppSame) { if (!quiet) dnToast('和原文相同，沒有需要存的草稿'); return false; }
  const d = { id: idOf(x), t: Date.now(), text: W.text, base: dfHash(p), orig: p };
  if (W.keep) d.keep = true;
  if (W.touched && !ppSame) { d.pp = dfClone(W.pp); d.opp = dfClone(dfPpOf(x)); }
  dfPut(d); if (!quiet) { dnToast('已存草稿'); dfRepaint(); }
  return true;
}
function dfReset() { const x = find(cur.w, cur.d); if (!x) return; if (!confirm('把輸入框還原成目前 daily.json 的原文？（已存的草稿不會被刪除）')) return; DFW = null; const id = idOf(x); const d = dfGet(id); if (d) { DFW = { id, text: String(x.passage || ''), pp: dfClone(dfPpOf(x)), touched: false }; } dfRepaint(); }
function dfDrop() { const x = find(cur.w, cur.d); if (!x) return; const st = dfState(x); if (!confirm(st === 'applied' ? '原文與草稿已經一樣，刪除這份草稿？\n（刪除後，就不能再產生含「舊文稿對照」的調整提示詞）' : '這份草稿和原文還有差異（尚未套用），確定要刪除？')) return; dfDropId(idOf(x)); dnToast('已刪除草稿'); dfRepaint(); }
function dfCopyPatch() {
  const x = find(cur.w, cur.d); if (!x) return; const r = dfBuild(x);
  if (!r.o) { dnToast('還有錯誤，請先修正（看下方紅字）'); return; }
  if (r.none) { dnToast('文稿與句型都沒有修改'); return; }
  dfSave(true); auCopy(JSON.stringify(r.o, null, 2)); setTimeout(dfRepaint, 1100);
}
function dfDownloadPatch() {
  const x = find(cur.w, cur.d); if (!x) return; const r = dfBuild(x);
  if (!r.o) { dnToast('還有錯誤，請先修正（看下方紅字）'); return; }
  if (r.none) { dnToast('文稿與句型都沒有修改'); return; }
  dfSave(true); setTimeout(dfRepaint, 1100); dfDownload(dfFile(x, 'passage'), JSON.stringify(r.o, null, 2));
}
function dfCopyEmptyFix() { const x = find(cur.w, cur.d); if (!x) return; auCopy(JSON.stringify({ week: x.week, day: x.day, fix: { zh: '', vocab: { upsert: [], remove: [] }, extra_vocab: { upsert: [], remove: [] }, questions: [], presentation_phrases: [], changes: ['檢查後都沒有問題，只清除待檢查標記'] } }, null, 2)); }

/* ---- 調整提示詞（P3a）：舊文稿、新文稿、差異＋目前的 zh／vocab／extra_vocab／questions／presentation_phrases，要求 AI 只回需要改的欄位（fix 補丁） ---- */
function dfPromptCtx(x) { // → { oldT, newT, oldPp, newPp }
  const st = dfState(x), d = dfGet(idOf(x)), W = dfWork(x);
  if (st === 'applied') return { oldT: d.orig == null ? null : d.orig, newT: String(x.passage || ''), oldPp: d.opp || null, newPp: dfPpOf(x) };
  const changed = dfNorm(W.text) !== dfNorm(x.passage) || (W.touched && !dfPpEq(dfPpKept(W.pp), dfPpOf(x)));
  if (changed) return { oldT: String(x.passage || ''), newT: dfNorm(W.text), oldPp: dfPpOf(x), newPp: W.touched ? dfPpKept(W.pp) : dfPpOf(x) };
  return { oldT: null, newT: String(x.passage || ''), oldPp: null, newPp: dfPpOf(x) };
}
function dfPromptText(x) {
  const c = dfPromptCtx(x), id = idOf(x), L = [], jl = a => '[\n' + a.map(o => '  ' + JSON.stringify(o)).join(',\n') + '\n]';
  const pend = dfState(x) !== 'applied' && c.oldT != null && dfNorm(c.oldT) !== dfNorm(c.newT);
  L.push(`請幫我檢查並調整 ${id}（Week ${x.week}、Day ${dShow(x)}）的周邊內容：英文文稿已${pend ? '（即將）' : ''}修改，中文翻譯、核心單字、題目、詳解、簡報句型可能跟新文稿不一致。`,
    '文稿本身（passage）、timing、level、tag 由我處理，請不要改它們。' + (pend ? '我會先合併新文稿，再合併你回傳的修正，所以請以【新文稿】為準。' : ''), '');
  if (c.oldT != null) L.push('【舊文稿】', c.oldT, '');
  else L.push('【說明】沒有保留舊文稿，請直接拿【新文稿】逐項檢查現有內容是否仍正確。', '');
  L.push('【新文稿】', c.newT, '');
  if (c.oldT != null && dfNorm(c.oldT) !== dfNorm(c.newT)) { const sd = dfSentDiff(c.oldT, c.newT); if (sd.length) L.push('【逐句差異】', ...sd, ''); }
  L.push('【目前的中文翻譯 zh】', String(x.zh || ''), '');
  L.push('【目前的核心單字 vocab】', jl(x.vocab || []), '');
  const ex = x.extra_vocab || [], need = ex.filter(e => !dfHas(c.newT, e.text || e.word)), fine = ex.filter(e => dfHas(c.newT, e.text || e.word));
  if (ex.length) {
    L.push('【目前的詳解 extra_vocab】');
    if (need.length) L.push('以下這些字已經不在新文稿裡，請判斷要 remove，或改成新文稿裡的字（完整內容如下）：', jl(need));
    if (fine.length) L.push('以下這些字仍在新文稿裡（內容不必動，除非例句或說明與新文稿矛盾）：' + fine.map(e => `${e.text || e.word}（${e.type || ''}）`).join('、'));
    L.push('');
  }
  L.push('【目前的題目 questions】', jl(x.questions || []), '');
  const op = c.oldPp != null ? c.oldPp : dfPpOf(x);
  if (op.length || c.newPp.length) { L.push('【目前的簡報句型 presentation_phrases】', jl(c.newPp.length ? c.newPp : op), ''); }
  L.push('【請你做的事】',
    '1. 對照新文稿，逐項判斷哪些欄位需要改；沒有問題的欄位不要動。',
    '・zh：與新文稿逐句對應；有改才回傳「整篇」新翻譯，沒改請留空字串。',
    '・vocab：每個字必須實際出現在新文稿（原形或僅加 -s/-es/-d/-ed/-ing；片語須與文稿寫法完全一致）；每筆含 word、ipa、pos、col、zh；調整後總數維持 3–6 個。要換字：把舊字放 remove、新字放 upsert。',
    '・extra_vocab：upsert 要給「完整的一筆」（欄位與完整度同目前該字的詳解；新字則同先前的 _extra 詳解格式，word 需 ipa／pos／en／至少 2 個例句／collocations／forms／derived／pos_uses／senses 等；詳解內每個單字（含 senses、confusable、similar 裡的單字）都要有美式 ipa，片語不用）；remove 放要移除的 text。',
    '・questions：只要有任何一題需要改，就回傳「整組」題目（含沒改的題）；格式同目前：kind（context／part5）、q、opts（剛好 4 個）、ans（0–3）、why（剛好 4 句，正解那句以「正解：」開頭）；沒有要改請回傳空陣列 []。context 題要符合新文稿，part5 題不看文稿也能作答。',
    '・presentation_phrases：有要改才回傳「整組」（每筆 phrase、meaning、usage）；沒改請回傳 []。',
    '2. 不要為了改而改。全部都沒問題時，所有欄位維持空值，changes 寫「檢查後都沒有問題」。', '',
    '【輸出】' + fixOutRule(dfFile(x, 'fix')) + '檔案內容格式如下（不需要改的欄位維持空字串／空陣列）：',
    '```json', JSON.stringify({ week: x.week, day: x.day, fix: { zh: '', vocab: { upsert: [], remove: [] }, extra_vocab: { upsert: [], remove: [] }, questions: [], presentation_phrases: [], changes: ['給人看的說明：每項修改一行，寫改了什麼、為什麼'] } }, null, 2), '```',
    '・changes 只給我看，不會寫進資料。');
  return L.join('\n');
}
function dfCopyPrompt() { const x = find(cur.w, cur.d); if (x) auCopy(dfPromptText(x)); }
function dfPreview(el) { if (!el.open) return; const x = find(cur.w, cur.d), ta = el.querySelector('textarea'); if (x && ta) ta.value = dfPromptText(x); }

/* ===== 草稿彙整（維護）：列出所有已存草稿；和原文有差異就列出差異與更新步驟；原文與草稿一樣（已套用）後就可以刪除 ===== */
function dfDiffBody(x) { // 已存草稿 vs 目前 daily.json 原文
  const d = dfGet(idOf(x)); if (!d) return '';
  const op = String(x.passage || ''), dt = dfNorm(d.text), pd = d.pp ? dfPpDiff(dfPpOf(x), d.pp) : [];
  let h = '';
  if (dt !== dfNorm(op)) h += `<p class="text-xs font-semibold mb-1">文稿差異（<ins class="df-add">草稿多的</ins>／<del class="df-del">原文有、草稿沒有的</del>）</p><div class="df-box rounded-lg border border-slate-200 dark:border-slate-800 p-2 text-sm leading-relaxed">${dfDiffHtml(op, dt)}</div>`;
  if (pd.length) h += `<div class="mt-2 text-xs"><p class="font-semibold mb-1">簡報句型差異</p>${pd.map(o => `<p class="${o.k[0] === '＋' ? 'text-emerald-700 dark:text-emerald-400' : o.k[0] === '－' ? 'text-rose-600 dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'}">${o.k}　${esc(o.q.phrase)}${o.o ? `<span class="text-slate-500">　（${o.o.meaning !== o.q.meaning ? '意思改了' : ''}${o.o.meaning !== o.q.meaning && o.o.usage !== o.q.usage ? '、' : ''}${o.o.usage !== o.q.usage ? '用法改了' : ''}）</span>` : ''}</p>`).join('')}</div>`;
  return h || '<p class="text-xs text-slate-500">文稿與句型都沒有差異。</p>';
}
function dfSteps(x) { // 怎麼把草稿更新進原文：步驟都在單篇維護頁的「改文章步驟」
  return cur.view === 'mitem' ? '' : '<p class="mt-3 text-xs text-slate-500">接下來：開啟維護頁，照「改文章步驟」做。</p>';
}
function dfSavedBox(x) { // 單篇維護頁：已存草稿與原文的差異
  const st = dfState(x), d = dfGet(idOf(x)); if (!d) return '';
  return `<div class="mb-3 rounded-lg border ${st === 'stale' ? 'border-rose-300 dark:border-rose-800' : 'border-amber-300 dark:border-amber-700'} p-3"><p class="text-xs font-bold mb-2">📝 已存草稿與目前原文的差異${st === 'stale' ? '<span class="font-normal text-rose-600 dark:text-rose-400">（原文在存草稿後又被改過）</span>' : ''}</p>${dfDiffBody(x)}${dfSteps(x)}</div>`;
}
function dfDraftPatch(x) { // 由「已存草稿」產生補丁（不必先開輸入框）
  const d = dfGet(idOf(x)); if (!d) return null;
  const o = { week: x.week, day: x.day, passage: dfNorm(d.text) };
  if (d.pp) { const pp = dfPpKept(d.pp); if (pp.length && !dfPpEq(pp, dfPpOf(x))) o.presentation_phrases = pp; }
  if (d.keep && !dfSameWords(x.passage, o.passage)) o.keep_audio = true;
  return o;
}
function dfDraftPatchOk(x) {
  const o = dfDraftPatch(x); if (!o) return null;
  if (!o.passage) { dnToast('草稿的文稿是空的，無法產生補丁'); return null; }
  if (o.passage === dfNorm(x.passage) && !o.presentation_phrases) { dnToast('草稿與原文相同，不需要補丁'); return null; }
  return o;
}
function dfCopyDraftPatch(id) { const x = DATA.find(a => idOf(a) === id), o = x && dfDraftPatchOk(x); if (o) auCopy(JSON.stringify(o, null, 2)); }
function dfDownloadDraftPatch(id) { const x = DATA.find(a => idOf(a) === id), o = x && dfDraftPatchOk(x); if (o) dfDownload(dfFile(x, 'passage'), JSON.stringify(o, null, 2)); }
function dfDropId(id) { dfRemove(id); if (DFW && DFW.id === id) DFW = null; }
function dfDropOne(id) {
  const x = DATA.find(a => idOf(a) === id), st = x ? dfState(x) : 'orphan';
  if (st === 'applied' ? false : !confirm(st === 'orphan' ? `刪除 ${id} 的草稿？（找不到這篇文章）` : `${id} 的草稿還沒套用到 daily.json（和原文有差異），確定要刪除？`)) return;
  dfDropId(id); dnToast('已刪除 ' + id + ' 的草稿'); render();
}
function dfDropApplied() {
  const ids = dfAll().filter(d => { const x = DATA.find(a => idOf(a) === d.id); return x && dfState(x) === 'applied'; }).map(d => d.id);
  if (!ids.length) return;
  if (!confirm(`刪除 ${ids.length} 份「已套用」的草稿？\n\n${ids.join('、')}\n\n這些草稿的內容都已經和 daily.json 原文一樣。`)) return;
  ids.forEach(dfDropId); dnToast('已刪除 ' + ids.length + ' 份已套用的草稿'); render();
}
function openDrafts() { SEC = 'maint'; cur = Object.assign({}, cur, { view: 'drafts' }); push(); render(); window.scrollTo({ top: 0 }); }
const dfRows = () => dfAll().sort((a, b) => (b.t || 0) - (a.t || 0)).map(d => { const x = DATA.find(a => idOf(a) === d.id) || null; return { d, x, st: x ? dfState(x) : 'orphan' }; });
const dfMobBtn = () => `<button onclick="openDrafts()" class="nv nv-2" aria-label="改文章流程">📝${dfAll().length || ''}</button>`;
function renderDrafts() {
  const R = dfRows(), sb = `${btn} border border-slate-300 dark:border-slate-700 !py-1.5 text-xs`, pb = `${btn} bg-indigo-600 text-white !py-1.5 text-xs`, chipS = 'text-[0.6875rem] font-semibold rounded px-1.5 py-0.5';
  const by = k => R.filter(r => r.st === k), todo = R.filter(r => r.st === 'draft' || r.st === 'stale'), applied = by('applied'), orphan = by('orphan');
  let h = `<header class="mb-4"><h2 class="text-xl md:text-2xl font-bold">✏️ 改文章流程</h2>
    <div class="af my-3"><div class="af-in pt-3">${afGuide()}</div></div>${afList().length ? `<h3 class="font-bold text-sm mb-2">進行中（${afList().length}）</h3><div class="flex flex-wrap gap-2 mb-4">${afList().map(x => `<button onclick="openItem(${x.week},${x.day})" class="${btn} af-b">${wdLab(x)} ${esc(x.tag || '')}</button>`).join('')}</div>` : ''}
    <h3 class="font-bold text-sm">📝 草稿</h3>
    <p class="mt-1 text-sm text-slate-500">共 ${R.length} 份草稿：<span class="${todo.length ? 'text-amber-600 dark:text-amber-400' : ''}">待更新 ${todo.length}</span>　<span class="${applied.length ? 'text-emerald-600 dark:text-emerald-400' : ''}">已套用 ${applied.length}</span>${orphan.length ? `　<span class="text-rose-600 dark:text-rose-400">找不到文章 ${orphan.length}</span>` : ''}</p>
    <p class="mt-2 text-xs text-slate-500 leading-relaxed">草稿和 daily.json 的原文有差異就列出差異；合併後原文與草稿一樣，就會標示「已套用」，這時可以刪除草稿。</p>
    ${applied.length ? `<div class="mt-3"><button onclick="dfDropApplied()" class="${btn} bg-emerald-600 text-white !py-1.5 text-xs">刪除全部已套用的草稿（${applied.length}）</button></div>` : ''}</header>`;
  if (!R.length) { main.innerHTML = h + `<div class="${card} p-8 text-center text-sm text-slate-500">目前沒有儲存的草稿。到單篇維護頁的「✏️ 文稿」編輯並按「儲存草稿」就會出現在這裡。</div>`; return; }
  const head = r => `<div class="flex flex-wrap items-center gap-2"><b class="text-sm">${esc(r.d.id.toUpperCase())}</b><span class="text-sm truncate min-w-0 flex-1">${esc(r.x ? r.x.tag || '' : '')}</span><span class="text-xs text-slate-400">存於 ${trTime(r.d.t)}</span></div>`;
  const cardOf = r => {
    const { d, x, st } = r, id = d.id;
    if (st === 'orphan') return `<section class="${card} p-4 mb-3">${head(r)}<p class="mt-2 text-xs text-rose-600 dark:text-rose-400">daily.json 裡找不到這篇文章（已刪除或位置改變），草稿已經沒有用途。</p><div class="mt-2"><button onclick="dfDropOne('${id}')" class="${sb} text-rose-500">刪除草稿</button></div></section>`;
    if (st === 'applied') return `<section class="${card} p-4 mb-3 border-emerald-300 dark:border-emerald-800"><div class="flex flex-wrap items-center gap-2">${head(r).replace(/^<div[^>]*>|<\/div>$/g, '')}<span class="${chipS} ${TM_COLOR.ok}">草稿已套用</span></div><p class="mt-2 text-xs text-emerald-700 dark:text-emerald-300">✔ 原文與草稿一樣，這份草稿可以刪除了。</p><div class="mt-2 flex flex-wrap gap-2"><button onclick="dfDropOne('${id}')" class="${btn} bg-emerald-600 text-white !py-1.5 text-xs">刪除草稿</button><button onclick="openItem(${x.week},${x.day})" class="${sb}">開啟維護頁</button></div></section>`;
    return `<section class="${card} p-4 mb-3 ${st === 'stale' ? 'border-rose-300 dark:border-rose-800' : 'border-amber-300 dark:border-amber-700'}"><div class="flex flex-wrap items-center gap-2">${head(r).replace(/^<div[^>]*>|<\/div>$/g, '')}<span class="${chipS} ${st === 'stale' ? TM_COLOR.bad : TM_COLOR.partial}">${st === 'stale' ? '原文已過期' : '尚未套用'}</span></div>
      ${st === 'stale' ? '<p class="mt-2 text-xs text-rose-600 dark:text-rose-400">⚠ 存草稿之後，原文又被改過（可能已合併過別的補丁）。下面的差異是拿草稿和<b>目前</b>的原文比。</p>' : ''}
      <div class="mt-3">${dfDiffBody(x)}</div>${dfSteps(x)}
      <div class="mt-3 flex flex-wrap gap-2"><button onclick="dfCopyDraftPatch('${id}')" class="${pb}">複製文稿修改</button><button onclick="dfDownloadDraftPatch('${id}')" class="${sb}">下載 ${dfFile(x, 'passage')}</button><button onclick="openItem(${x.week},${x.day})" class="${sb}">開啟維護頁（調整提示詞）</button><button onclick="dfDropOne('${id}')" class="${sb} text-rose-500">刪除草稿</button></div></section>`;
  };
  if (todo.length) h += `<h3 class="font-bold text-sm mb-2">⏳ 待更新（${todo.length}）</h3>` + todo.map(cardOf).join('');
  if (orphan.length) h += `<h3 class="font-bold text-sm mb-2 mt-5">❓ 找不到文章（${orphan.length}）</h3>` + orphan.map(cardOf).join('');
  if (applied.length) h += `<h3 class="font-bold text-sm mb-2 mt-5">✔ 已套用（${applied.length}）</h3>` + applied.map(cardOf).join('');
  main.innerHTML = h;
}

/* ===== 改文章步驟（單篇維護頁 #af-sec、「✏️ 改文章流程」頁）=====
   能查到的才自動打勾：草稿、daily.json 的文稿、待檢查標記、mp3 檔（直接問伺服器檔案在不在、多大）、對時。
   查不到的（音檔清單、聽過沒、commit）讓使用者自己勾，記在 toeicArtFlow：{文章id: {h: 文稿指紋, c: {步驟: 時間}}}；文稿再改過就重新勾。 */
const AF_KEY = 'toeicArtFlow';
const AFH = {}; // 文章id → { ok: true／false／null（查不到）, n: 檔案大小 }
const afAll = () => { try { const o = JSON.parse(localStorage.getItem(AF_KEY) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } };
const afTicks = x => { const r = afAll()[idOf(x)]; return r && r.h === dfHash(String(x.passage || '')) ? r.c || {} : {}; };
function afTick(k, on) {
  const x = find(cur.w, cur.d); if (!x) return;
  const o = afAll(), c = Object.assign({}, afTicks(x)); if (on) c[k] = Date.now(); else delete c[k];
  o[idOf(x)] = { h: dfHash(String(x.passage || '')), c };
  try { localStorage.setItem(AF_KEY, JSON.stringify(o)); } catch (e) {}
  afRepaint();
}
const dfSameWords = (a, b) => dnAuKey(a) === dnAuKey(b); // 念起來一樣（只差標點、大小寫、空白）；和 json_merge 的 keeps_audio 同規則
async function afProbe(x) { // mp3 現在在不在（audio/index.json 可能是舊的，所以直接問檔案）
  const id = idOf(x); let r = { ok: null, n: 0 };
  try { const q = await fetch(audioPath(x), { method: 'HEAD', cache: 'no-store' }); r = { ok: q.ok ? true : q.status === 404 ? false : null, n: q.ok ? Number(q.headers.get('content-length')) || 0 : 0 }; } catch (e) {}
  AFH[id] = r;
  if (cur.view === 'mitem' && cur.w == x.week && cur.d == x.day) afRepaint();
}
function afRepaint() { const x = find(cur.w, cur.d), el = document.getElementById('af-sec'); if (x && el) el.outerHTML = afSection(x); }
/* 進行中：有草稿、待檢查，或改過文稿但還缺 mp3／對時 */
const afOpen = x => !!dfGet(idOf(x)) || !!x.review_pending || (!!x.edited && (mp3State(x) === 'none' || ['none', 'bad'].includes(tmInfo(x).state)));
const afList = () => DATA.filter(afOpen);
function afInfo(x) { // → { active, merged, kind, steps:[{k,t,st,msg,html}], cur }；st：done／todo／skip（不用做）／warn／unk／man（自己勾）／wait（前面還沒做完）
  const id = idOf(x), st = dfState(x), d = dfGet(id), W = dfWork(x), op = String(x.passage || ''), tm = tmInfo(x), hd = AFH[id];
  const typed = dfNorm(W.text) !== dfNorm(op) || (W.touched && !dfPpEq(dfPpKept(W.pp), dfPpOf(x)));
  const merged = st === 'applied' || (st === 'none' && !typed && !!(x.review_pending || x.edited));
  const [a, b, keep] = st === 'applied' ? [d.orig, op, d.keep] : typed ? [op, W.text, W.keep] : d ? [op, d.text, d.keep] : [null, null, false];
  const kind = a == null ? '' : dfNorm(a) === dfNorm(b) ? 'pp' : dfSameWords(a, b) ? 'punct' : keep ? 'keep' : 'rec';
  const T = afTicks(x), C = s => `<code>${s}</code>`, bs = `${btn} af-b`, S0 = [], add = (k, t, s, msg, html) => S0.push({ k, t, st: s, msg, html });
  const maint = `雙擊 ${C('maint_單字維護區.py')}`, man = (k, t, html) => add(k, t, !merged ? 'wait' : T[k] ? 'done' : 'man', !merged ? '' : T[k] ? '你已勾選' : '', html);
  add('edit', '改英文，存草稿', merged ? 'done' : st === 'draft' || st === 'stale' ? (typed && dfNorm(W.text) !== dfNorm(d.text) ? 'warn' : 'done') : 'todo',
    merged ? '' : st === 'none' ? (typed ? '改了還沒存' : '') : typed && dfNorm(W.text) !== dfNorm(d.text) ? '草稿之後又改過' : '草稿已存',
    `<p>工具：本頁下面的「✏️ 文稿」。改完按「儲存草稿」，學習頁還不會變。</p><button onclick="afGo('df-sec')" class="${bs}">到「✏️ 文稿」</button>`);
  add('merge', '合併進 daily.json', merged ? 'done' : st === 'stale' ? 'warn' : 'todo', merged ? (x.edited ? esc(x.edited) + ' 改的' : '') : st === 'stale' ? '存草稿後原文又被改過，先看差異' : '',
    `<p>網頁不能直接寫檔，所以要合併一次。用複製的就好，不用自己匯出、存檔。</p><ol><li>按「複製文稿修改」。</li><li>${maint} →「② 貼上 AI 回覆並存檔」→「③ 開啟合併工具」→ 合併。</li><li>回到這頁按 Ctrl+F5。</li></ol><button onclick="dfCopyPatch()" class="${bs}">複製文稿修改</button>`);
  let gap = 0; try { const has = (x.vocab || []).filter(v => !dnExtraSrc(x, v.word)); gap = has.length; } catch (e) {}
  add('fix', '檢查翻譯、單字說明、題目、句型', !merged ? 'wait' : x.review_pending ? 'todo' : 'done', merged && x.review_pending ? '有「待檢查」標記' : '',
    `<p>先做這步再錄音，換了單字才不用錄兩次。</p><ol><li>按「複製調整提示詞」貼給 AI，複製 AI 的回覆。</li><li>${maint} →「② 貼上」→「③ 開啟合併工具」→ 合併 → Ctrl+F5。</li></ol><p>自己看過都沒問題，就改按「都沒問題」，一樣貼上、合併。合併後「待檢查」會消失。</p><button onclick="dfCopyPrompt()" class="${bs}">複製調整提示詞</button> <button onclick="dfCopyEmptyFix()" class="${bs} af-b2">都沒問題（複製空白 fix）</button>${merged && gap ? `<p>有 ${gap} 個核心單字還沒有詳解：到「📌 入庫彙整」補。</p>` : ''}`);
  const old = kind === 'rec' && hd && hd.ok && hd.n && x.prosody && x.prosody.src === hd.n && tm.state !== 'ok'; // 文字改了，檔案卻和上次對時的同一個
  const reuse = kind === 'punct' || kind === 'keep' || kind === 'pp', fn = C(audioPath(x).split('/').pop()), dir = C(audioPath(x).split('/').slice(0, -1).join('/'));
  add('mp3', '更新文章 mp3', !merged ? (reuse ? 'skip' : 'wait') : !hd ? 'unk' : hd.ok === null ? 'unk' : !hd.ok ? 'todo' : old ? 'warn' : reuse ? 'skip' : 'done',
    !merged ? (kind === 'punct' ? '只改標點，不用重錄' : kind === 'keep' ? '你勾了「不用重錄」' : kind === 'pp' ? '英文沒改，不用重錄' : '') : !hd ? '檢查中…' : hd.ok === null ? '查不到檔案' : !hd.ok ? '沒有 mp3' : old ? '還是改之前的 mp3' : reuse ? '沿用原本的 mp3' : 'mp3 檔在',
    `${old ? `<p><b>檔案和改文稿之前同一個，語音工具可能不會列出來。</b>先把 ${dir} 裡的 ${fn} 移走，再用下面一種方式做新的。</p>` : ''}<p>兩種方式選一種：</p><ul><li><b>語音工具</b>：雙擊 ${C('auto_speech_產生語音mp3.py')} → Daily → 勾選 ${C(id)} → 開始產生。換過的單字也會列在這裡，一起勾。</li><li><b>自己的 mp3</b>（自錄或別的軟體做的）：檔名改成 ${fn}，放進 ${dir}。單字 mp3 還是用語音工具做。</li></ul><button onclick="afCheck(this)" class="${bs} af-b2">重新檢查 mp3</button>`);
  const chg = hd && hd.ok && hd.n && x.prosody && x.prosody.src && x.prosody.src !== hd.n;
  add('time', '對時', !merged ? (kind === 'pp' ? 'skip' : 'wait') : hd && hd.ok === false ? 'wait' : tm.state === 'ok' ? (chg ? 'todo' : 'done') : tm.state === 'partial' && !chg && !old ? 'warn' : 'todo',
    !merged ? '' : hd && hd.ok === false ? '要先有 mp3' : tm.state === 'ok' ? (chg ? 'mp3 換過，要重新對時' : '') : tm.state === 'partial' ? `${tm.gaps.length} 句沒對到` : '',
    `<p>雙擊 ${C('daily_timestamps_文章對時.py')} → 選 ${fn} → 選 ${C('daily.json')} → 看到「完成」→ 回到這頁按 Ctrl+F5。</p><p>只改標點也要做，句子的位置變了。</p>`);
  man('list', '補句子 mp3，更新音檔清單', `<p>對時後才知道哪些句子可以直接播文章 mp3，所以要再看一次。</p><ol><li>回到 ${C('auto_speech_產生語音mp3.py')} 按「重新掃描」，還有列出來的就再產生一次。</li><li>按「更新音檔清單」。</li></ol>`);
  man('hear', '按 Ctrl+F5，聽一次', `<p>到學習頁聽整篇，看句子有沒有跟著亮；再點幾個單字，聽「文章那一句」。沒問題就刪除草稿。</p><button onclick="go(${x.week},${x.day})" class="${bs}">📖 學習這篇</button>${st === 'applied' ? ` <button onclick="dfDrop()" class="${bs} af-b2">刪除草稿</button>` : ''}`);
  man('push', 'commit、push', '<p>用 GitHub Desktop commit、push。換另一台電腦前一定要做。</p>');
  if (kind === 'pp') S0.forEach(s => { if (s.k === 'list') { s.st = 'skip'; s.msg = '英文沒改'; } });
  const c = S0.find(s => !['done', 'skip'].includes(s.st));
  return { active: afOpen(x) || typed, merged, kind, steps: S0, cur: c ? c.k : '' };
}
function afGo(id) { const e = document.getElementById(id); if (e) e.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
function afCheck(b) { const x = find(cur.w, cur.d); if (!x) return; b.textContent = '檢查中…'; afProbe(x); }
const AF_MARK = { done: '✓', skip: '–', todo: '', warn: '!', unk: '?', man: '', wait: '' };
const AF_WORD = { done: '已完成', skip: '不用做', todo: '待做', warn: '要注意', unk: '看不出來', man: '自己勾', wait: '還沒輪到' };
function afSection(x) {
  const I = afInfo(x), ln = I.steps.length, nd = I.steps.filter(s => ['done', 'skip'].includes(s.st)).length, kd = { punct: '只改標點或大小寫：不用重錄，但要重新對時', keep: 'mp3 念的就是新文稿：不用重錄，但要重新對時', rec: '英文字有改：要重新做 mp3，再對時', pp: '只改簡報句型：不用重錄，也不用對時' }[I.kind] || '';
  if (!I.active) return `<details id="af-sec" class="af"><summary><b>改文章步驟</b><span>目前沒有進行中的修改</span></summary><div class="af-in">${afGuide()}</div></details>`;
  return `<details id="af-sec" class="af" open><summary><b>改文章步驟</b><span>${nd === ln ? '全部完成' : `${nd}／${ln}`}</span></summary><div class="af-in">${kd ? `<p class="af-k">${kd}</p>` : ''}<ol class="af-l">${I.steps.map((s, i) => {
    const tick = I.merged && (s.k === 'list' || s.k === 'hear' || s.k === 'push') && s.st !== 'skip';
    return `<li class="af-s is-${s.st}${s.k === I.cur ? ' is-cur' : ''}"><details ${s.k === I.cur ? 'open' : ''}><summary><i aria-hidden="true">${AF_MARK[s.st] || i + 1}</i><b>${s.t}</b><span>${AF_WORD[s.st]}${s.msg ? '：' + s.msg : ''}</span></summary><div class="af-d">${s.html}${tick ? `<label class="af-c"><input type="checkbox" ${s.st === 'done' ? 'checked' : ''} onchange="afTick('${s.k}', this.checked)"> 這一步做完了</label>` : ''}</div></details></li>`;
  }).join('')}</ol></div></details>`;
}
function afGuide() { // 沒有進行中的修改時、以及「改文章流程」頁：先看自己是哪一種
  return `<div class="af-t"><table><thead><tr><th>你改了什麼</th><th>合併</th><th>mp3</th><th>對時</th></tr></thead><tbody>
    <tr><td>英文字、加句子、刪句子</td><td>要</td><td>要重做</td><td>要</td></tr>
    <tr><td>只改標點、大小寫</td><td>要</td><td>不用</td><td>要</td></tr>
    <tr><td>修正聽寫錯字（mp3 本來就念對）</td><td>要</td><td>不用，改稿時勾「不用重錄」</td><td>要</td></tr>
    <tr><td>只改中文翻譯</td><td>要</td><td>不用</td><td>不用</td></tr></tbody></table></div>
    <p>到單篇維護頁的「✏️ 文稿」或「中文翻譯」開始改，這裡就會列出步驟和進度。</p>`;
}

/* ---- 只改中文翻譯（單篇維護頁 #zh-sec）：產生只含 zh 的 fix 補丁。不存草稿，離開這頁前要複製 ---- */
let ZHW = null;
const zhWork = x => { if (!ZHW || ZHW.id !== idOf(x)) ZHW = { id: idOf(x), text: String(x.zh || '') }; return ZHW; };
const zhParas = t => dfNorm(t).split(/\n\s*\n/).filter(s => s.trim()).length;
function zhNote(x) {
  const t = zhWork(x).text, a = zhParas(t), b = zhParas(x.passage);
  return `<div id="zh-note" class="text-xs mt-2 space-y-1">${dfNorm(t) === dfNorm(x.zh) ? '<p class="text-slate-500">和目前的翻譯相同</p>' : '<p class="font-semibold text-amber-600 dark:text-amber-400">已修改，還沒合併</p>'}${a !== b ? `<p class="text-amber-600 dark:text-amber-400">中文 ${a} 段、英文 ${b} 段，中英對照可能會對不齊。</p>` : ''}${x.review_pending ? '<p class="text-amber-600 dark:text-amber-400">這篇還有「待檢查」標記，合併中文也會把它清掉，請先確認單字和題目。</p>' : ''}</div>`;
}
function zhInput(v) { const x = find(cur.w, cur.d), el = document.getElementById('zh-note'); if (!x) return; zhWork(x).text = v; if (el) el.outerHTML = zhNote(x); }
function zhCopy() {
  const x = find(cur.w, cur.d); if (!x) return; const t = dfNorm(zhWork(x).text);
  if (!t) { dnToast('中文是空的'); return; }
  if (t === dfNorm(x.zh)) { dnToast('中文沒有修改'); return; }
  auCopy(JSON.stringify({ week: x.week, day: x.day, fix: { zh: t, changes: ['只改中文翻譯'] } }, null, 2));
}
function zhSection(x) {
  const t = zhWork(x).text;
  return `<details id="zh-sec" class="${card} p-4 md:p-6 mb-4" ${dfNorm(t) !== dfNorm(x.zh) ? 'open' : ''}><summary class="font-bold text-sm cursor-pointer">中文翻譯 · ${idOf(x)}</summary>
    <p class="text-xs text-slate-500 leading-relaxed my-3">只改中文時用這裡，不用重錄、不用對時。改完按「複製中文修改」→ 雙擊 <code>maint_單字維護區.py</code> →「② 貼上 AI 回覆並存檔」→「③ 開啟合併工具」→ 合併 → Ctrl+F5 → GitHub Desktop commit、push。這裡不會存草稿，離開前先複製。</p>
    <textarea rows="10" oninput="zhInput(this.value)" class="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-sm leading-relaxed">${esc(t)}</textarea>${zhNote(x)}
    <button onclick="zhCopy()" class="${btn} bg-indigo-600 text-white !py-1.5 text-xs mt-3">複製中文修改</button></details>`;
}

/* ---- 維護頁「✏️ 文稿」區 ---- */
function dfLive(x) {
  const W = dfWork(x), c = dfCheck(x, W), op = String(x.passage || ''), p = dfNorm(W.text), chg = p !== dfNorm(op);
  const pd = W.touched ? dfPpDiff(dfPpOf(x), W.pp) : [], list = (a, cls) => a.length ? `<ul class="text-xs list-disc pl-4 space-y-0.5 mt-2 ${cls}">${a.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : '';
  const wc = t => (String(t).match(/[A-Za-z0-9']+/g) || []).length;
  return `<div id="df-live"><p class="mt-2 text-xs text-slate-500">英文 ${wc(p)} 字（原文 ${wc(op)} 字）${chg ? '　<b class="text-amber-600 dark:text-amber-400">已修改</b>' : '　和原文相同'}</p>
    ${list(c.err, 'text-rose-600 dark:text-rose-400')}${list(c.warn, 'text-amber-600 dark:text-amber-400')}${list(c.info, 'text-slate-500')}
    ${chg ? `<details class="mt-2" open><summary class="text-xs cursor-pointer text-slate-500">差異（<ins class="df-add">新增</ins>／<del class="df-del">刪除</del>）</summary><div class="df-box mt-1 rounded-lg border border-slate-200 dark:border-slate-800 p-2 text-sm leading-relaxed">${dfDiffHtml(op, p)}</div></details>` : ''}
    ${chg && !dfSameWords(op, p) ? `<label class="af-c text-xs"><input type="checkbox" ${W.keep ? 'checked' : ''} onchange="dfKeep(this.checked)"> 不用重錄：mp3 念的本來就是新文稿（例如修正聽寫錯字）</label>` : ''}
    ${pd.length ? `<div class="mt-2 text-xs"><p class="font-semibold mb-1">簡報句型變更</p>${pd.map(o => `<p class="${o.k[0] === '＋' ? 'text-emerald-700 dark:text-emerald-400' : o.k[0] === '－' ? 'text-rose-600 dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'}">${o.k}　${esc(o.q.phrase)}${o.o ? `<span class="text-slate-500">　（${o.o.meaning !== o.q.meaning ? '意思改了' : ''}${o.o.meaning !== o.q.meaning && o.o.usage !== o.q.usage ? '、' : ''}${o.o.usage !== o.q.usage ? '用法改了' : ''}）</span>` : ''}</p>`).join('')}</div>` : ''}</div>`;
}
function dfSection(x) {
  const id = idOf(x), W = dfWork(x), st = dfState(x), d = dfGet(id), sb = `${btn} border border-slate-300 dark:border-slate-700 !py-1.5 text-xs`, pb = `${btn} bg-indigo-600 text-white !py-1.5 text-xs`;
  const stTxt = { none: '', draft: '草稿（尚未套用）', applied: '草稿已套用', stale: '草稿的原文已過期' }[st];
  const inp = 'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-sm';
  let h = `<section id="df-sec" class="${card} p-4 md:p-6 mb-4"><div class="flex flex-wrap items-center gap-2 mb-1"><h3 class="font-bold text-sm">✏️ 文稿 · ${id}</h3>${stTxt ? `<span class="text-[0.6875rem] font-semibold rounded px-1.5 py-0.5 ${st === 'applied' ? TM_COLOR.ok : st === 'stale' ? TM_COLOR.bad : TM_COLOR.partial}">${stTxt}</span>` : ''}${x.review_pending ? `<span class="text-[0.6875rem] font-semibold rounded px-1.5 py-0.5 ${TM_COLOR.partial}">✎ 待檢查${x.edited ? '（' + esc(x.edited) + ' 改文稿）' : ''}</span>` : ''}</div>
    <p class="text-xs text-slate-500 leading-relaxed mb-3">改完先存草稿，<b>不會影響學習頁</b>；接著照上面的「改文章步驟」合併才生效。改之前的內容會備份到 Trash 的「版本備份」。</p>`;
  if (st === 'applied') h += `<div class="mb-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950 p-3 text-xs text-emerald-800 dark:text-emerald-200 leading-relaxed">✔ 這份草稿已套用（daily.json 的文稿與草稿相同）。接下來照上面的「改文章步驟」做；mp3 和對時完成之前，學習頁不會逐句亮起。<div class="mt-2"><button onclick="dfDrop()" class="${btn} !py-1.5 text-xs bg-emerald-600 text-white">原文與草稿相同，刪除這份草稿</button></div></div>`;
  if (st === 'stale') h += `<div class="mb-3 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950 p-3 text-xs text-rose-800 dark:text-rose-200 leading-relaxed">⚠ 你存草稿之後，這篇的原文又被改過（可能已經合併過別的補丁）。草稿還在，但差異是拿它和<b>目前</b>的原文比。要繼續就編輯後再存（會以目前原文為基準），或按「以目前原文重新開始」。<div class="mt-2"><button onclick="dfDrop()" class="${sb}">以目前原文重新開始</button></div></div>`;
  if (st === 'draft' || st === 'stale') h += dfSavedBox(x);
  h += `<textarea id="df-ta" rows="12" oninput="dfInput(this.value)" spellcheck="false" class="${inp} leading-relaxed font-mono">${esc(W.text)}</textarea>${dfLive(x)}`;
  if (W.pp.length || x.day >= 7) {
    h += `<div class="mt-4"><div class="flex items-center justify-between gap-2 mb-2"><p class="text-xs font-bold">🎤 簡報句型（${dfPpKept(W.pp).length} 句）${W.touched ? '' : '<span class="font-normal text-slate-400">　沒動就不會寫進補丁</span>'}</p><button onclick="dfPpAdd()" class="${sb} !py-1">＋ 新增一句</button></div><div class="space-y-2">`
      + W.pp.map((q, i) => `<div class="rounded-lg border border-slate-200 dark:border-slate-800 p-2 space-y-1.5"><div class="flex gap-1.5"><input value="${esc(q.phrase)}" oninput="dfPpIn(${i},'phrase',this.value)" placeholder="phrase（英文句型，可含 ...）" class="${inp}"><button onclick="dfPpDel(${i})" class="${sb} !py-1 text-rose-500" aria-label="刪除這句">✕</button></div><input value="${esc(q.meaning)}" oninput="dfPpIn(${i},'meaning',this.value)" placeholder="meaning（中文意思）" class="${inp}"><input value="${esc(q.usage)}" oninput="dfPpIn(${i},'usage',this.value)" placeholder="usage（用法說明）" class="${inp}"></div>`).join('') + `</div></div>`;
  }
  h += `<div class="flex flex-wrap gap-2 mt-4"><button onclick="dfSave()" class="${sb}">儲存草稿</button><button onclick="dfCopyPatch()" class="${pb}">複製文稿修改</button><button onclick="dfDownloadPatch()" class="${sb}">下載 ${dfFile(x, 'passage')}</button><button onclick="dfReset()" class="${sb}">還原成原文</button>${d ? `<button onclick="dfDrop()" class="${sb} text-rose-500">刪除草稿</button>` : ''}</div>
    <p class="mt-2 text-[0.6875rem] text-slate-400 leading-relaxed">合併順序：先合併 <code>${dfFile(x, 'passage')}</code>，再合併 AI 回傳的 <code>${dfFile(x, 'fix')}</code>。補丁不附句型（或空陣列）＝不改句型。</p>`;
  if (st !== 'none' || x.review_pending || dfNorm(W.text) !== dfNorm(x.passage) || W.touched) {
    h += `<div class="mt-4 rounded-lg border border-slate-200 dark:border-slate-800 p-3"><p class="text-xs font-bold mb-1">🤖 調整提示詞</p><p class="text-xs text-slate-500 leading-relaxed mb-2">請 AI 對照新文稿，檢查中文翻譯、核心單字、詳解、題目${dfPpOf(x).length ? '、簡報句型' : ''}要不要跟著改，只回傳需要改的欄位。回傳的 JSON 存成 <code>${dfFile(x, 'fix')}</code>，用 json_merge_合併JSON.py 合併（確認視窗會逐題顯示題目新舊對照；成功後清除「待檢查」）。</p>
      <div class="flex flex-wrap gap-2"><button onclick="dfCopyPrompt()" class="${pb}">複製調整提示詞</button>${x.review_pending ? `<button onclick="dfCopyEmptyFix()" class="${sb}">檢查過都沒問題 → 複製「空白 fix」</button>` : ''}</div>
      <details class="mt-2" ontoggle="dfPreview(this)"><summary class="text-xs cursor-pointer text-slate-500">預覽提示詞</summary><textarea readonly rows="10" class="${inp} mt-1 font-mono text-xs"></textarea></details></div>`;
  }
  return h + '</section>';
}

/* ===== 補內容：先只搬原文與 mp3 進來的文章（沒有中文、難度、核心單字、題目、句型）=====
   單篇維護頁「🧩 補內容」或維護工具「🧩 文章待補」複製提示詞給 AI，AI 回 fix 補丁（一篇一個物件，多篇放在同一個陣列），用 json_merge 合併；詳解照舊走入庫彙整 */
const lackOf = x => [[!String(x.zh || '').trim(), '中文翻譯'], [!x.level, '難度'], [!(x.vocab || []).length, '核心單字／片語'], [!(x.questions || []).length, '隨堂測驗'], [x.day > CORE_DAYS && !dfPpOf(x).length, '句型']].filter(a => a[0]).map(a => a[1]);
const lackWords = x => (String(x.passage || '').match(/[A-Za-z0-9']+/g) || []).length;
/* 補內容回覆的檔名：一篇 w9d8-1_fix.json；多篇列出每一篇的編號 w9d8-1_2_3_fix.json（每批不同；json_merge 靠開頭 w?d? 與檔案內容認出種類） */
const lackFile = xs => xs.length > 1 ? idOf(xs[0]) + xs.slice(1).map(x => '_' + d8n(x)).join('') + '_fix.json' : dfFile(xs[0], 'fix');
/* 給 AI 的輸出要求（_fix 補丁共用）：直接產生可下載的檔案，不能產生檔案時才用程式碼區塊 */
const fixOutRule = fn => `請直接產生一個「可下載的 JSON 檔案」，檔名必須剛好是 ${fn}（不要改名；UTF-8、純 JSON，不要包 markdown 程式碼框）。聊天裡只需一句話說明檔案已產生，不要貼出全文。若你無法產生檔案，才改成只輸出一個 json 程式碼區塊，放完整的 JSON，區塊外不加任何文字。`;
function lackPrompt(xs) { // xs：一篇或多篇文章
  xs = [].concat(xs); const many = xs.length > 1, L = [], any = k => xs.some(x => lackOf(x).includes(k)), file = lackFile(xs);
  const fixOf = x => { // 這一篇要回傳的欄位（格式示範）
    const has = k => lackOf(x).includes(k), fix = {};
    if (has('難度')) fix.level = { score: 700, range: '650-750', cefr: 'B2', why: '繁體中文 1–2 句，說明難度依據' };
    if (has('中文翻譯')) fix.zh = '整篇繁體中文翻譯，段落用 \n\n 分隔';
    if (has('核心單字／片語')) fix.vocab = { upsert: [{ word: '單字或片語', ipa: '/美式音標/', pos: 'v. / n. / adj. / adv. / phr.', col: '搭配詞一 / 搭配詞二', zh: '繁體中文意思' }], remove: [] };
    if (has('隨堂測驗')) fix.questions = [{ kind: 'context', q: '英文題目', opts: ['A', 'B', 'C', 'D'], ans: 0, why: ['正解：……', '……', '……', '……'] }];
    if (has('句型')) fix.presentation_phrases = [{ phrase: '英文句型，可替換處用 ...', meaning: '中文意思', usage: '什麼時候用' }];
    fix.changes = ['給人看的說明：例如文稿裡疑似聽寫錯誤的地方'];
    return { week: x.week, day: x.day, fix };
  };
  L.push(many ? `請幫我補齊 ${xs.length} 篇 TOEIC 學習文章的內容。每篇的英文文稿和要補的項目附在最下面，不需要其他檔案。` : `請幫我補齊 TOEIC 學習文章 ${idOf(xs[0])}「${xs[0].tag || ''}」的內容：${lackOf(xs[0]).join('、')}。英文文稿附在最下面，不需要其他檔案。`,
    '文稿多半是影片或錄音的聽寫稿，請不要改寫，也不要輸出文稿。如果發現疑似聽寫錯誤（例如人名、同音字），寫在 changes 讓我自己決定；翻譯與出題請依正確的意思。', '', '【要產生的內容】');
  if (any('難度')) L.push('・level：依文稿實際難度評估。score 是多益分數（50 的倍數），range 為 score ±50，cefr：≤550 A2+、600 B1、650 B1+、700–750 B2、800 B2+、≥850 C1。');
  if (any('中文翻譯')) L.push('・zh：全文繁體中文（台灣用語）翻譯，段落數和順序與文稿相同，逐句對應，不要合併或省略句子。');
  if (any('核心單字／片語')) L.push('・vocab（核心單字與片語）：每篇 3–6 個，單字為主，文稿裡有實用片語時至少放 1 個。優先選多益常見、在一般新聞與職場也用得到的。必須出現在該篇文稿中：單字用原形，且文稿裡是原形或只加 -s／-es／-d／-ed／-ing；片語要與文稿寫法完全一致。' + (many ? '各篇不要選重複的字。' : ''));
  if (any('隨堂測驗')) L.push('・questions（隨堂測驗）：先排 context（依文稿的理解題）、再排 part5（句子填空，空格用 ______，不看文稿也能作答，不要直接挖文稿的句子），約各一半。題目與選項用英文；opts 剛好 4 個；ans 是正解位置 0–3，要分散；why 剛好 4 句繁體中文、順序和選項一致，正解那句以「正解：」開頭。選項不可以只差大小寫。');
  if (any('句型')) L.push('・presentation_phrases：每篇 6–8 句從該篇學得到、口語或簡報用得上的句型。');
  L.push('', '【輸出】' + fixOutRule(file) + (many ? `檔案內容是一個陣列，${xs.length} 篇各一個物件，全部放在同一個檔案，順序照下面的文章，每篇都要完整，不要省略。` : '') + '檔案內容格式如下（這是格式示範，內容請換成真的）：', '```json', JSON.stringify(many ? [fixOf(xs[0])] : fixOf(xs[0]), null, 2), '```');
  xs.forEach((x, i) => {
    const p = String(x.passage || ''), n = lackWords(x), need = lackOf(x);
    const used = [...new Set(DATA.filter(y => y !== x).flatMap(y => (y.vocab || []).map(v => String(v.word || '').trim())))].filter(w => w && dfHas(p, w)); // 已是別篇核心單字、又出現在這篇的
    L.push('', many ? `【第 ${i + 1} 篇：${idOf(x)}「${x.tag || ''}」】week: ${x.week}、day: ${x.day}` : '【這篇的要求】');
    if (many) L.push(`・要補：${need.join('、')}`);
    if (need.includes('隨堂測驗')) L.push(`・題數：${n < 120 ? '4 題' : n <= 250 ? '5–6 題' : '6–10 題'}`);
    if (need.includes('核心單字／片語') && used.length) L.push(`・這些字已經是別篇的核心單字，vocab 請不要選：${used.join('、')}`);
    L.push(many ? '・英文文稿：' : '【英文文稿】', p);
  });
  return L.join('\n');
}
/* 已複製提示詞、還沒合併的文章：只記在這台裝置（dailyLackCp：{ 文章: 時間 }） */
let LKCP = {}; try { LKCP = JSON.parse(localStorage.getItem('dailyLackCp') || '{}') || {}; } catch (e) {}
function lackMark(xs) { xs.forEach(x => { LKCP[idOf(x)] = Date.now(); }); lackSave(); }
function lackSave() { try { localStorage.setItem('dailyLackCp', JSON.stringify(LKCP)); } catch (e) {} }
const lackTime = id => new Date(LKCP[id]).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
function lackCopy(w, d) { const x = find(w, d); if (!x) return; auCopy(lackPrompt(x)); lackMark([x]); dnToast(`已複製 ${wdLab(x)} 的提示詞，貼給 AI`); setTimeout(render, 1100); }
function lackSec(x) {
  const n = lackOf(x), id = idOf(x); if (!n.length) return '';
  return `<section class="${card} p-4 md:p-6 mb-4 border-indigo-300 dark:border-indigo-700"><h3 class="font-bold text-sm mb-2">🧩 補內容 · ${id}</h3><p class="text-sm">這篇還缺：<b>${n.join('、')}</b></p>${lackHow(dfFile(x, 'fix'))}
    <button onclick="lackCopy(${x.week},${x.day})" class="${btn} mt-3 bg-indigo-600 text-white !py-1.5 text-xs">複製補內容提示詞</button>${LKCP[id] ? `<span class="ml-2 text-xs text-amber-700 dark:text-amber-400">已在 ${lackTime(id)} 複製，等合併</span>` : ''}</section>`;
}
const lackHow = fn => `<ol class="list-decimal pl-5 mt-2 text-xs text-slate-500 leading-relaxed space-y-1"><li>按按鈕，把提示詞貼給 AI（文稿已經附在裡面，不用另外給檔案）。</li><li>下載 AI 產生的 JSON 檔${fn ? ` <code>${fn}</code>` : ''}，不用改檔名。</li><li>開 <code>maint_單字維護區.py</code>，按「或：收進下載的 JSON 檔」（自己把檔案放進專案資料夾也可以）。AI 只給文字時，複製回覆，改按「② 貼上並存檔」。</li><li>按「③ 開啟合併工具」合併，再重新整理網頁。</li></ol>`;

/* ===== 🧩 文章待補（維護工具，view＝pmaint）：每一本、每個專案哪一篇還沒做、缺什麼（內容、mp3、對時），並分批複製補內容提示詞 ===== */
const PM_MAX = 900; // 一批的英文總字數上限（超過就少放一篇），避免 AI 回覆太長被截斷
let PMN = 3; try { PMN = Math.min(3, Math.max(1, Number(localStorage.getItem('dailyLackN')) || 3)); } catch (e) {}
const LK = { vol: '', all: false, open: {} }; // vol 只看哪一本（''＝全部）、all 連做完的也列出、open 手動展開／收合過的分組
const lkTodo = x => lackOf(x).length > 0 || mp3State(x) === 'none' || tmInfo(x).state !== 'ok';
const pmKey = x => d8n(x) ? String(x.week) : 'daily'; // 分組：一個專案一組，Toeic Daily 一組
const pmArts = k => DATA.filter(x => pmKey(x) === k).sort(volCmp);
function openLack() { SEC = 'maint'; cur = Object.assign({}, cur, { view: 'pmaint' }); push(); render(); window.scrollTo({ top: 0 }); }
function pmOpen(w, d) { TKEEP = { w, d, y: window.scrollY, v: 'pmaint' }; openItem(w, d); }
function lkDraw() { const y = window.scrollY; render(); window.scrollTo({ top: y }); }
function lkVol(id) { LK.vol = id; lkDraw(); }
function lkAll(on) { LK.all = on; lkDraw(); }
function lkFold(k, on) { LK.open[k] = on; lkDraw(); const b = document.getElementById('lk-' + k); if (b) b.focus({ preventScroll: true }); }
function pmSetN(n) { PMN = n; try { localStorage.setItem('dailyLackN', n); } catch (e) {} lkDraw(); }
function pmBatch(k) { // 下一批：還缺內容、還沒複製過的，最多 PMN 篇且總字數不超過 PM_MAX（至少一篇）；Toeic Daily 一次一篇（檔名是 w1d3_fix.json 這種，不能多篇合一）
  const out = [], max = k === 'daily' ? 1 : PMN; let n = 0;
  for (const x of pmArts(k)) { if (!lackOf(x).length || LKCP[idOf(x)]) continue; const c = lackWords(x); if (out.length && (out.length >= max || n + c > PM_MAX)) break; out.push(x); n += c; }
  return out;
}
function pmCopy(k) { const xs = pmBatch(k); if (!xs.length) return; auCopy(lackPrompt(xs)); lackMark(xs); dnToast(`已複製 ${xs.map(x => wdLab(x)).join('、')} 的提示詞，貼給 AI`); setTimeout(() => { if (cur.view === 'pmaint') lkDraw(); }, 1100); }
function pmReset(k) { pmArts(k).forEach(x => { delete LKCP[idOf(x)]; }); lackSave(); lkDraw(); }
function lkRow(x) { // 一篇一列：缺的標紅色，已經有的標綠色
  const n = lackOf(x), id = idOf(x), cp = n.length && LKCP[id], m = mp3State(x), t = tmInfo(x).state;
  const st = (c, lb) => `<span class="text-[0.6875rem] font-semibold rounded px-1.5 py-0.5 whitespace-nowrap ${c === 'ok' ? TM_COLOR.ok : c === 'unk' ? TM_COLOR.none : c === 'partial' ? TM_COLOR.partial : TM_COLOR.bad}">${c === 'ok' ? '✔' : c === 'unk' ? '?' : c === 'partial' ? '△' : '✖'} ${lb}</span>`;
  const ks = ['中文翻譯', '難度', '核心單字／片語', '隨堂測驗'].concat(d8n(x) ? ['句型'] : []);
  return `<div class="border-t border-slate-200 dark:border-slate-800 py-2"><div class="flex flex-wrap items-center gap-2"><button onclick="pmOpen(${x.week},${x.day})" class="flex-1 text-left text-sm cursor-pointer hover:underline" style="min-width:12rem"><b class="text-indigo-600 dark:text-indigo-400">${wdLab(x)}</b> ${esc(x.tag || '')}</button>${n.length ? (cp ? `<span class="text-xs text-amber-700 dark:text-amber-400">已複製 ${lackTime(id)}</span>` : '') + `<button onclick="lackCopy(${x.week},${x.day})" class="${btn} border border-slate-300 dark:border-slate-700 !py-1 !px-3 text-xs shrink-0">${cp ? '再複製' : '複製這篇'}</button>` : ''}</div>
      <div class="flex flex-wrap gap-1 mt-1.5">${ks.map(k => st(n.includes(k) ? 'bad' : 'ok', k)).join('')}${st(m === 'none' ? 'bad' : m, 'mp3')}${st(t === 'none' ? 'bad' : t, '對時')}</div></div>`;
}
function lkGroup(k, xs) {
  const todo = xs.filter(lkTodo), lack = xs.filter(x => lackOf(x).length), wait = lack.filter(x => LKCP[idOf(x)]), list = LK.all ? xs : todo;
  const open = LK.open[k] !== undefined ? LK.open[k] : todo.length > 0 && todo.length <= 12, nb = pmBatch(k), p = k === 'daily' ? null : projOf(k); // 很長的分組先收合
  let h = `<section class="${card} p-4 mb-3"><button id="lk-${k}" onclick="lkFold('${k}',${!open})" aria-expanded="${open}" class="w-full flex items-center justify-between gap-2 text-left cursor-pointer"><span class="font-bold min-w-0"><span class="text-slate-500">${open ? '▾' : '▸'}</span> ${p ? `<span class="text-indigo-600 dark:text-indigo-400">${p.code}${p.no}</span> ${esc(projName(xs[0]))}` : 'Toeic Daily'}</span><span class="text-xs shrink-0 ${todo.length ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}">${todo.length ? `未完成 ${todo.length}/${xs.length}` : `✔ 完成 ${xs.length}`}</span></button>`;
  if (!open) return h + '</section>';
  if (lack.length) h += `<div class="my-3">${nb.length ? `<button onclick="pmCopy('${k}')" class="${btn} bg-indigo-600 text-white">複製下一批：${nb.map(x => wdLab(x)).join('、')}</button><p class="mt-1 text-xs text-slate-500">這一批的檔名：<code>${lackFile(nb)}</code></p>` : `<p class="text-sm text-amber-700 dark:text-amber-400">待補的 ${lack.length} 篇都複製過了，等 AI 回覆後合併。</p>`}${wait.length ? `<button onclick="pmReset('${k}')" class="block mt-2 text-xs text-slate-500 underline cursor-pointer">已複製 ${wait.length} 篇，清除記號從頭再複製</button>` : ''}</div>`;
  return h + `<div class="mt-2">${list.map(lkRow).join('') || '<p class="text-sm text-slate-500">這裡的文章都做完了。</p>'}</div></section>`;
}
function renderLack() {
  let dirty = false; DATA.forEach(x => { if (LKCP[idOf(x)] && !lackOf(x).length) { delete LKCP[idOf(x)]; dirty = true; } }); if (dirty) lackSave(); // 已合併：清掉「已複製」
  const G = new Map(); [...DATA].sort(artCmp).forEach(x => { const k = pmKey(x); if (!G.has(k)) G.set(k, []); G.get(k).push(x); });
  const nOf = id => DATA.filter(x => (!id || volOf(x) === id) && lkTodo(x)).length, vols = volList().filter(v => DATA.some(x => volOf(x) === v.id));
  if (LK.vol && !vols.some(v => v.id === LK.vol)) LK.vol = '';
  const inV = DATA.filter(x => !LK.vol || volOf(x) === LK.vol), lackN = inV.filter(x => lackOf(x).length).length, mpN = inV.filter(x => mp3State(x) === 'none').length, tmN = inV.filter(x => tmInfo(x).state !== 'ok').length;
  if (mtTodo()) LK.all = false;
  const chipB = (on, fn, t) => `<button onclick="${fn}" aria-pressed="${on}" class="${btn} !py-1.5 text-xs ${on ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}">${t}</button>`, num = n => `<b class="${n ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}">${n}</b>`;
  let h = `<header class="mb-4 flex items-center gap-3">${dnBackBtn()}<h2 class="text-xl md:text-2xl font-bold">🧩 文章待補</h2></header>
    <p class="mb-3 text-sm text-slate-500">共 ${inV.length} 篇　內容待補 ${num(lackN)}　缺 mp3 ${AU.idx ? num(mpN) : '（還沒讀到音檔清單）'}　未對時 ${num(tmN)}</p>
    <div class="flex flex-wrap gap-2 mb-3">${chipB(!LK.vol, "lkVol('')", `全部的本（${nOf('')}）`)}${vols.map(v => chipB(LK.vol === v.id, `lkVol('${v.id}')`, `📘 ${esc(v.name)}（${nOf(v.id)}）`)).join('')}</div>
    ${mtTodo() ? '' : `<div class="flex flex-wrap gap-2 mb-4">${chipB(!LK.all, 'lkAll(false)', '只看沒做完的')}${chipB(LK.all, 'lkAll(true)', '全部文章')}</div>`}`;
  if (lackN) h += `<details class="${card} p-4 mb-3"><summary class="font-bold text-sm cursor-pointer">怎麼補？（一次補齊中文翻譯、難度、核心單字／片語、隨堂測驗、句型）</summary>${lackHow('')}
    <div class="flex flex-wrap items-center gap-2 mt-3 text-xs"><span class="text-slate-500">每批最多</span>${[1, 2, 3].map(n => chipB(n === PMN, `pmSetN(${n})`, `${n} 篇`)).join('')}<span class="text-slate-400">文章較長時會自動少放</span></div></details>`;
  if (tmN) h += `<p class="${card} p-4 mb-3 text-xs text-slate-500 leading-relaxed">⏱ 對時：雙擊 <code>daily_timestamps_文章對時.py</code>，可一次選多個 mp3，再執行 <code>scan_audio_更新音檔索引.py</code>。對時和補內容先後都可以。</p>`;
  const gs = [...G].filter(([k, xs]) => (!LK.vol || volOf(xs[0]) === LK.vol) && (LK.all || xs.some(lkTodo)));
  main.innerHTML = h + (gs.map(([k, xs]) => lkGroup(k, xs)).join('') || `<p class="${card} p-6 text-center text-sm text-emerald-700 dark:text-emerald-400">✔ 每一篇${AU.idx ? '' : '的內容和對時'}都做完了${AU.idx ? '' : '（mp3 還沒讀到音檔清單，不確定）'}</p>`);
}

/* ===== 單篇維護：資料／mp3／timing ===== */
function timingPanel(x) {
  const id = idOf(x), t = tmInfo(x), p = String(x.passage || ''), tm = x.timing || [];
  const sb = `${btn} border border-slate-300 dark:border-slate-700 !py-0.5 !px-2 text-xs shrink-0`;
  let msg;
  if (t.state === 'none') msg = `<p class="text-xs text-rose-600 dark:text-rose-400">尚未對時。放好 audio/daily/${id}.mp3 後，用 daily_timestamps_文章對時.py 對時，會把 timing 寫進 daily.json。</p>`;
  else if (t.state === 'bad') msg = `<p class="text-xs text-rose-600 dark:text-rose-400 mb-1">timing 資料有誤，建議重新對時：</p><ul class="text-xs text-slate-600 dark:text-slate-400 list-disc pl-4">${t.issues.slice(0, 8).map(s => `<li>${esc(s)}</li>`).join('')}${t.issues.length > 8 ? `<li>…另有 ${t.issues.length - 8} 項</li>` : ''}</ul>`;
  else if (t.state === 'partial') msg = `<p class="text-xs text-amber-600 dark:text-amber-400 mb-1">下面的文字沒有被任何一段 timing 涵蓋（句子漏掉或對時失敗）：</p><ul class="text-xs text-slate-600 dark:text-slate-400 list-disc pl-4">${t.gaps.slice(0, 6).map(s => `<li>${esc(s.length > 90 ? s.slice(0, 90) + '…' : s)}</li>`).join('')}</ul>`;
  else msg = '<p class="text-xs text-emerald-600 dark:text-emerald-400">每一段文字都有對應的時間 ✔</p>';
  const rows = (t.state === 'ok' || t.state === 'partial') ? `<details class="mt-2"><summary class="text-xs cursor-pointer text-slate-500">逐句檢視並試聽（${tm.length} 段）</summary>${tm.map((s, i) => `<div class="flex items-center gap-2 text-xs py-0.5 min-w-0"><span class="shrink-0 w-5 text-slate-400">${i + 1}</span><code class="shrink-0 whitespace-nowrap">${(+s.start).toFixed(2)}–${(+s.end).toFixed(2)}s</code><span class="truncate flex-1 min-w-0 text-slate-500">${esc(p.slice(s.from, s.to))}</span><button onclick="skPlayTiming('${id}',${i})" class="${sb}">▶</button></div>`).join('')}</details>` : '';
  return `<div class="rounded-xl border border-slate-200 dark:border-slate-800 p-3"><div class="flex flex-wrap items-center gap-2 mb-2"><p class="text-xs font-bold">⏱ Timing</p>${tmBadge(x)}${t.n ? `<span class="text-xs text-slate-500">${t.n} 段${t.dur ? ` · 最後一段結束於 ${t.dur.toFixed(1)} 秒` : ''}</span>` : ''}</div>${msg}${rows}</div>`;
}
function openItemNext(w, d) { const tb = TBACK; TKEEP = tb && tFrom() ? Object.assign({}, tb, { w, d }) : null; openItem(w, d); }
/* ===== 「現在要做什麼」：依這篇缺的東西，列出明確步驟＋可複製的診斷指令 ===== */
function fixHint(x) {
  const id = idOf(x), t = tmInfo(x), st = [];
  if (mp3State(x) === 'none') st.push(`缺 mp3：把音檔命名為 <code class="break-all">${id}.mp3</code>，放進 <code>audio/daily/</code>，執行 <code>scan_audio_更新音檔索引.py</code>，再重新整理本頁。`);
  if (t.state !== 'ok') st.push(`timing ${esc(TM_LABEL[t.state] || '未完成')}：確認 mp3 完整後，雙擊 <code>daily_timestamps_文章對時.py</code>，選這篇的 mp3 重新對時，再執行 <code>scan_audio_更新音檔索引.py</code>。`);
  if (!st.length) return '';
  return `<section class="${card} p-4 mb-4 border-amber-300 dark:border-amber-700"><h3 class="font-bold text-sm mb-2">👉 現在要做什麼</h3><ol class="list-decimal pl-5 text-sm space-y-1.5">${st.map(s => `<li>${s}</li>`).join('')}</ol></section>`;
}
function renderMaintItem() {
  const x = find(cur.w, cur.d);
  if (!x) { main.innerHTML = emptySlot(cur.w, cur.d, false); return; }
  const id = idOf(x), words = (String(x.passage || '').match(/[A-Za-z0-9']+/g) || []).length, pp = Array.isArray(x.presentation_phrases) ? x.presentation_phrases.length : 0;
  const todo = todoOf(x), sec = `${card} p-4 md:p-6 mb-4`, bb = `${btn} border border-slate-300 dark:border-slate-700 !py-1.5 text-xs`;
  main.innerHTML = `<header class="mb-5">${nextBtnHtml(x, true)}<h2 class="text-xl md:text-2xl font-bold">🛠 ${wdLab(x)} ${esc(x.tag || '')}</h2>
    <div class="flex flex-wrap items-center gap-2 mt-2"><span class="text-xs font-bold uppercase tracking-wider px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">${x.type}</span>${lvBadge(x)}${stChips(x)}</div>
    <p class="mt-2 text-sm ${todo.length ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}">${todo.length ? '待處理：' + todo.join('、') : '✔ mp3 與 timing 都完成'}</p>${projChipsHtml(x, true)}<div class="flex flex-wrap gap-2 mt-3"><button onclick="go(${x.week},${x.day})" class="${btn} bg-indigo-600 text-white !py-1.5 text-xs">📖 學習這篇</button></div></header>
  ${qStaleBanner(x)}${afOpen(x) ? afSection(x) : ''}${lackSec(x)}${afOpen(x) ? '' : fixHint(x)}<section class="${sec}"><h3 class="font-bold text-sm mb-2">📄 資料 · ${id}</h3><p class="text-sm text-slate-600 dark:text-slate-400">daily.json ✔　英文 ${words} 字　單字 ${x.vocab.length} 個　題目 ${x.questions.length} 題${pp ? `　簡報句型 ${pp} 句` : ''}${x.edited ? `　文稿修改於 ${esc(x.edited)}${x.review_pending ? '（待檢查）' : ''}` : ''}</p></section>
  <section class="${sec}"><h3 class="font-bold text-sm mb-3">🔊 音檔 · ${id}</h3>${dyPanel(x)}</section>
  <section class="${sec}"><h3 class="font-bold text-sm mb-3">⏱ Timing · ${id}</h3>${timingPanel(x)}</section>
  ${afOpen(x) ? '' : afSection(x)}${dfSection(x)}${zhSection(x)}
  ${trDelSec(x)}
  ${nextBtnHtml(x, true, true)}<div class="flex flex-wrap gap-2"><button onclick="go(${x.week},${x.day})" class="${bb}">📖 學習這篇</button><button onclick="goSpeak(${x.week},${x.day})" class="${bb}">試試語音練習</button><button onclick="openAudio()" class="${bb}">🎧 音檔／Timing 清單</button></div>`;
  afProbe(x);
}

/* ===== 側欄：一週七天清單（學習顯示完成度；維護顯示 mp3／timing 狀態） ===== */
let NAVOPEN = false; // 左欄「Week N · 7 大主題輪動」清單：預設收合，手動打開（打開後換頁、換週都維持打開，重新整理才會收回去）
function toggleNav() { NAVOPEN = !NAVOPEN; renderSide(); }
/* 側欄的線條圖示與按鈕（樣式在 style.css 的「側欄」區）。要加一個功能：在 renderSide 的 sd-list 加一行 sdItem */
const SD_ICON = {
  grid: '<rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="M3.5 9.5h17M9.5 3.5v17"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.5-4.5"/>',
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  moon: '<path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  book: '<path d="M12 6.5C10 5 7 4.5 3 4.5v14c4 0 7 .5 9 2 2-1.5 5-2 9-2v-14c-4 0-7 .5-9 2zM12 6.5v14"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z"/>',
  mic: '<rect x="9" y="2.5" width="6" height="11.5" rx="3"/><path d="M5 11.5a7 7 0 0 0 14 0M12 18.5v3"/>',
  cards: '<rect x="3" y="7" width="13" height="14" rx="2"/><path d="M8 3.5h11a2 2 0 0 1 2 2V17M7 14l2 2 3.5-4"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>'
};
const sdSvg = k => `<svg class="sd-ic" viewBox="0 0 24 24" aria-hidden="true">${SD_ICON[k]}</svg>`;
const sdItem = (on, icon, label, n, act, id) => `<button type="button" ${id ? `id="${id}"` : ''} onclick="${on}" class="sd-item${act ? ' on' : ''}">${sdSvg(icon)}<span class="sd-lb">${label}</span>${n == null ? '' : `<span class="sd-n">${n}</span>`}</button>`;
const sdGear = cls => { const M = SEC === 'maint', t = M ? '回到學習' : '維護'; return `<button type="button" onclick="enterSec('${M ? 'learn' : 'maint'}')" class="sd-ib${M ? ' on' : ''}${cls || ''}" aria-pressed="${M}" aria-label="${t}" title="${t}">${sdSvg('gear')}</button>`; };

/* 維護側欄的文章清單：先選本，再選週次（Toeic Daily）或專案。cur.nv＝手動點選的本；沒點過就跟著目前這篇或總覽選的本 */
function navVol() {
  if (cur.nv && volList().some(v => v.id === cur.nv)) return cur.nv;
  if (cur.view === 'mitem') return volOf({ week: cur.w, day: cur.d });
  if (cur.view === 'gen') { const b = genBook(cur.w, cur.d); return b ? b.id : 'daily'; }
  return volList().some(v => v.id === VOLID) ? VOLID : 'daily';
}
function setNavVol(id) { cur.nv = id; NAVOPEN = true; renderSide(); }
function dayNav(nw, M) {
  const vol = navVol(), P = vol !== 'daily', ws = P ? [...new Set(DATA.filter(x => volOf(x) === vol).sort(volCmp).map(x => x.week))] : Array.from({ length: M ? mtWeeks() : mxWeeks() }, (_, i) => i + 1);
  if (P && ws.length && !ws.includes(Number(nw))) nw = ws[0];
  const vb = `<div class="flex flex-wrap gap-1 mb-2">${volList().map(v => `<button onclick="setNavVol('${v.id}')" class="text-xs rounded-lg px-2 py-1 cursor-pointer ${v.id === vol ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}">${esc(v.name)}</button>`).join('')}</div>`;
  const newP = P ? `<button onclick="openGenBook('${vol}')" class="w-full text-left rounded-lg px-3 py-2 text-sm cursor-pointer border border-dashed border-indigo-400 text-indigo-600 dark:text-indigo-400 mt-2">＋ 新專案</button>` : '';
  if (P && !ws.length) return vb + '<p class="text-xs text-slate-500">這一本還沒有文章。</p>' + newP;
  let h = vb + `<div class="sd-wk">${ws.map(w => `<button onclick="setNavWeek(${w})" class="${nw == w ? 'on' : ''}"${P ? ` title="${esc(projName(DATA.find(x => x.week == w && d8n(x))))}"` : ''}>${P ? projOf(w).code + projOf(w).no : 'W' + w}</button>`).join('')}</div>
  <button onclick="toggleNav()" aria-expanded="${NAVOPEN}" class="w-full flex items-center justify-between gap-2 text-left text-xs text-slate-500 mb-2 font-medium cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400"><span>${NAVOPEN ? '▾' : '▸'} ${P ? projOf(nw).code + projOf(nw).no + ' ' + esc(projName(DATA.find(x => x.week == nw && d8n(x)))) : `Week ${nw} · 7 大主題輪動`}</span>${M ? '' : `<span class="shrink-0">測驗 ${weekDone(nw)}/7</span>`}</button><nav class="space-y-1${NAVOPEN ? '' : ' hidden'}">`;
  const rows = P ? DATA.filter(x => x.week == nw && d8n(x)).map(x => x.day).sort((a, b) => a - b) : THEMES.slice(0, CORE_DAYS).map((t, i) => i + 1);
  if (P && M) rows.push(genNextDay(nw)); // 多一列「＋ 新增」下一篇
  rows.forEach(d => {
    const x = find(nw, d), G = M && (P || isNextGen(nw, d)), t = esc(thName(x || { day: d })), a = x && S.ans[idOf(x)];
    const st = !x ? (G ? '<span class="text-xs font-semibold text-indigo-600 dark:text-indigo-400 shrink-0">＋ 新增</span>' : '<span class="text-xs text-slate-400 shrink-0">即將推出</span>')
      : M ? `<span class="flex gap-1 shrink-0">${stChips(x)}</span>`
        : a && a.done ? `<span class="text-xs font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">✓ ${Math.round(a.score / x.questions.length * 100)}%</span>` : '<span class="text-xs text-slate-400 shrink-0">未完成</span>';
    const on = M ? (cur.view === 'mitem' || cur.view === 'gen') && cur.w == nw && cur.d == d : (cur.view === 'day' || cur.view === 'speak' || cur.view === 'detail') && cur.w == nw && cur.d == d;
    const click = x ? `onclick="${M ? 'openItem' : 'go'}(${nw},${d})"` : G ? `onclick="openGen(${nw},${d})"` : 'disabled';
    h += `<button ${click} class="w-full text-left rounded-lg px-3 py-2 flex items-center justify-between gap-2 ${on ? 'bg-indigo-50 dark:bg-indigo-950 ring-1 ring-indigo-400' : 'hover:bg-slate-100 dark:hover:bg-slate-800'} ${x ? '' : G ? 'border border-dashed border-indigo-400' : 'opacity-40 cursor-not-allowed'}">
      <span class="text-sm min-w-0">${d <= CORE_DAYS ? 'D' + d : x ? `${wdLab(x)} ${esc(x.tag || '')}` : genLab(nw, d) + ' 下一篇'}${d <= CORE_DAYS ? ' ' + t : ''}${x && d <= CORE_DAYS && ((x.project && d <= CORE_DAYS) || x.subtopic) ? `<span class="block text-[0.6875rem] text-slate-500 dark:text-slate-400 truncate">${x.project ? '📁 ' : ''}${esc(x.project || x.subtopic)}</span>` : ''}</span>
      <span class="flex items-center gap-2 shrink-0">${!M && x && x.level ? `<span class="text-[0.6875rem] font-semibold rounded px-1.5 py-0.5 ${lvColor(x.level.score)}">${x.level.score}</span>` : ''}${!M && x && skDone(x) ? '<span class="text-xs" title="完成語音練習">🎤</span>' : ''}${st}</span></button>`;
  });
  return h + '</nav>' + newP;
}

function renderSide() {
  const n = Object.keys(S.saved).length + Object.keys(S.sents || {}).length, nw = cur.nw ?? cur.w, v = cur.view, M = inMaint();
  const line = 'border border-slate-300 dark:border-slate-700';
  const label = v === 'book' ? '★ 生詞本／例句本／錯題本' : v === 'gen' ? `＋ 新增 ${genLab(cur.w, cur.d)}` : v === 'audio' ? '🎧 音檔／Timing 清單' : v === 'mitem' ? `🛠 ${wdLab({ week: cur.w, day: cur.d })}` : v === 'pmaint' ? '🧩 文章待補' : v === 'topics' ? '🗂 題材總覽' : v === 'drafts' ? '✏️ 改文章流程' : v === 'trash' ? '🗑 Trash' : v === 'recs' ? '🎙 語音錄音管理' : v === 'marks' ? '📌 入庫彙整' : v === 'bank' ? '📚 單字總覽' : v === 'nw' ? '🆕 新單字' : v === 'vtags' ? '🏷 單字分類' : v === 'levels' ? '🎚 等級檢查' : v === 'reports' ? '⚑ 詳解回報' : v === 'qbank' ? '🎯 AI 考題維護' : v === 'qrep' ? '🧪 測驗回報' : v === 'detail' ? '📖 詳解' : v === 'speak' ? `🎙 語音練習 ${wdLab({ week: cur.w, day: cur.d })}` : `${wdLab({ week: cur.w, day: cur.d })} ${esc(thName(find(cur.w, cur.d) || { week: cur.w, day: cur.d }))}`;
  const dk = `<button onclick="toggleDark()" class="nv nv-2 shrink-0" aria-label="切換深淺色">${S.dark ? '☀' : '☾'}</button>`;
  const root = v === 'launch' || v === 'home' || v === 'maint';
  // ===== 手機：選單／學習首頁／維護總覽顯示標題列；其他頁顯示「← 返回」列 =====
  let h = `<div class="md:hidden">` + (root
    ? `<div class="flex items-center justify-between gap-2"><h1 class="text-base font-bold whitespace-nowrap">${v === 'launch' ? 'TOEIC Daily' : v === 'maint' ? (WM ? '🔧 單字維護區' : '🛠 維護') : '📖 學習'}</h1>
        <div class="flex flex-wrap justify-end gap-2${v === 'home' ? ' sd-mob' : ''}">
          ${v === 'launch' || v === 'home' || (v === 'maint' && WM) ? `<a href="index.html" class="nv nv-2" aria-label="回到首頁">⌂${v === 'home' ? '' : ' 首頁'}</a>` : `<button onclick="showLaunch()" class="nv nv-2">☰ 選單</button>`}
          ${v === 'maint' && !WM ? `<button onclick="openTopics()" class="nv nv-2" aria-label="題材總覽">🗂</button>` : ''}
          ${v === 'home' ? `<button onclick="openBook()" class="nv nv-2" aria-label="生詞本／例句本／錯題本">★ ${n}</button>` : ''}
          ${v === 'home' ? `<button onclick="dnNav('bank')" class="nv nv-2" aria-label="單字總覽">📚</button>` : ''}
          ${v === 'maint' && !WM ? `<button onclick="openAudio()" class="nv nv-2" aria-label="音檔／Timing 清單">🎧${AU.idx ? DATA.filter(x => !itemOk(x)).length : ''}</button>` : ''}
          ${v === 'maint' && !WM ? trMobBtn() + dfMobBtn() + skRecsMobBtn() : ''}
          ${v === 'maint' && !WM ? nwMobBtn() : ''}
          ${v === 'home' ? `<button onclick="enterSec('maint')" class="nv nv-2" aria-label="維護" title="維護">${sdSvg('gear')}</button>` : ''}
          ${dk}</div></div>`
    : `<div class="flex items-center gap-2"><button onclick="backHome()" class="nv nv-2 shrink-0">← 返回</button><span class="flex-1 min-w-0 truncate text-sm font-semibold">${label}</span>${inMaint() ? '' : `<button onclick="wsPop()" class="nv nv-2 shrink-0" aria-label="搜尋單字">${sdSvg('search')}</button>`}${dk}</div>`)
    + `<div class="flex items-center gap-2 mt-1.5">${v === 'home' ? `<button onclick="wsPop()" class="ws-open">${sdSvg('search')}搜尋單字（英文或中文）</button>` : ''}<div class="cs-slot flex justify-end ml-auto shrink-0 empty:hidden" data-bp="sm"></div></div></div>`; // cs-slot：雲端同步按鈕放在「Aa」下方靠右（cloud-sync.js 的 csPlace 會放進來）
  h += typeof dnTrailMob === 'function' ? dnTrailMob() : ''; // 學習軌跡（手機）
  // ===== 桌機：完整側欄 =====
  h += `<div class="hidden md:block">
  <div class="sd-top"><a href="index.html" class="sd-ib" aria-label="回到首頁" title="回到首頁">${sdSvg('home')}</a>
    <h1>TOEIC Daily</h1>
    ${WM ? '' : sdGear()}<button type="button" onclick="toggleDark()" class="sd-ib" aria-label="切換深淺色" title="${S.dark ? '切換為淺色' : '切換為深色'}">${sdSvg(S.dark ? 'sun' : 'moon')}</button></div>
  <div class="cs-slot sd-sync empty:hidden" data-bp="md"></div>` + (SEC === 'learn' && !isMobile() ? wsBox() : '') + (typeof dnTrailSide === 'function' ? dnTrailSide() : ''); // 學習軌跡（桌機）
  if (SEC === 'learn') {
    h += `<div class="sd-list">`
      + sdItem("enterSec('learn')", 'grid', '文章總表', `測驗 ${DATA.filter(x => (S.ans[idOf(x)] || {}).done).length}/${DATA.length}`, v === 'home')
      + sdItem("dnNav('bank')", 'book', '單字總覽', dnBankItems(true).length, v === 'bank')
      + sdItem('openBook()', 'star', '生詞本／例句本／錯題本', n, v === 'book')
      + sdItem('pwOpen()', 'mic', '我的錄音', null, false, 'pw-side')
      + sdItem('openPractice()', 'cards', '單字練習', null, false) + `</div>`;
  } else if (SEC === 'maint' && WM) {
    h += `<button onclick="up2Maint()" class="${btn} w-full mb-3 ${line} ${v === 'maint' ? 'bg-indigo-50 dark:bg-indigo-950 ring-1 ring-indigo-400' : ''}">🔧 單字維護區</button>` + mtSide(v);
  } else if (SEC === 'maint') {
    h += `<div class="sd-list sd-back">${sdItem("enterSec('learn')", 'back', '回到學習', null, false)}</div>`;
    const act = (c) => c ? 'bg-indigo-50 dark:bg-indigo-950 ring-1 ring-indigo-400' : '';
    h += `<button onclick="up2Maint()" class="${btn} w-full mb-3 ${line} ${act(v === 'maint')}">📋 維護總覽</button>`
      + dayNav(nw, true) + `<p class="text-xs text-slate-500 mt-3 leading-relaxed">${navVol() !== 'daily' ? '' : THEMES.slice(0, CORE_DAYS).some((t, i) => !find(nw, i + 1)) ? '點標示「＋ 新增」的那一天，產生給 AI 的提示詞' : `W${nw} 已全部建置，請切換其他週次`}</p>`
      + mtSide(v);
  } else h += `<p class="text-xs text-slate-500 leading-relaxed">請在右側選擇「學習」或「維護」；之後按上方的齒輪也能進入維護。</p>`;
  side.innerHTML = h + '</div>';
  if (window.csPlace) csPlace();
}
/* ===== 維護工具小方塊（側欄與維護總覽共用）：順序＝文章待補／入庫彙整／新單字／音檔／回報／Trash／草稿／語音錄音管理／題材總覽；整組可收合，狀態記在這台裝置 ===== */
let MTOPEN = (() => { try { return localStorage.getItem('maintTools') !== '0'; } catch (e) { return true; } })();
function toggleMTools() { MTOPEN = !MTOPEN; try { localStorage.setItem('maintTools', MTOPEN ? '1' : '0'); } catch (e) {} renderSide(); if (cur.view === 'maint') render(); }
function mtItems() { // 文章待補／入庫彙整／新單字／單字分類／深入詳解／AI 考題維護／詳解回報（其餘維護方塊已移除）
  const v = cur.view, amber = 'text-amber-600 dark:text-amber-400';
  const nwN = typeof nwCounts === 'function' ? nwCounts().todo : null; // 待補充詳解
  let mkN = null; // 入庫彙整「待補詳解」：和該頁籤同一算法（未寫回的字＋核心單字缺詳解）
  try { mkN = dnMarks().filter(dnIsPrimary).filter(m => !dnMerged(m)).length + dnCoreN(dnCoreGaps('none')); } catch (e) {}
  let gapN = null; // 詳解待補齊：已有詳解、但欄位不完整（和入庫彙整「未完整詳解」頁籤同一算法）
  try { gapN = dnMarks().filter(m => dnMerged(m) && dnGapsOf(m).length).length + dnCoreN(dnCoreGaps('gap')); } catch (e) {}
  let qbN = null; // AI 考題維護：考點還沒全部有 AI 題涵蓋的字數
  try { if (typeof dnQbList === 'function' && typeof dnQbOk === 'function' && dnQbOk()) qbN = dnQbList().length; } catch (e) {}
  const lkN = DATA.filter(lkTodo).length;
  let mdN = 0; try { mdN = JSON.parse(localStorage.getItem('toeicLinksV1') || '[]').filter(x => x.ai && !(x.ai.st >= 9)).length; } catch (e) {} // 影音維護：入庫的影片還沒做完的
  const ne = nextEmpty(), afN = afList().length;
  return [
    { on: `openGen(${ne.w},${ne.d})`, on_: v === 'gen', t: '＋ 新增文章', sub: `下一篇 W${ne.w} · D${ne.d}`, cls: 'text-indigo-600 dark:text-indigo-400' },
    { on: 'openDrafts()', on_: v === 'drafts', t: '✏️ 改文章流程', sub: afN ? '進行中 ' + afN + ' 篇' : '照步驟做', cls: afN ? amber : '' },
    { on: 'openLack()', on_: v === 'pmaint', t: '🧩 文章待補', sub: lkN ? '未完成 ' + lkN + ' 篇' : '都完成 ✔', cls: lkN ? amber : '' },
    { on: "dnNav('marks')", on_: v === 'marks', t: '📌 入庫彙整', sub: mkN == null ? '' : '未補充 ' + mkN, cls: mkN ? amber : '' },
    { on: "dnNav('nw')", on_: v === 'nw', t: '🆕 新單字', sub: nwN == null ? '' : '未補充 ' + nwN, cls: nwN ? amber : '' },
    { on: "dnNav('vtags')", on_: v === 'vtags', t: '🏷 單字分類', sub: typeof vtCounts !== 'function' ? '' : VT.loaded ? '未分類 ' + vtCounts().todo : '未讀到分類檔', cls: typeof vtCounts === 'function' && VT.loaded && vtCounts().todo ? amber : '' },
    { on: "dnNav('levels')", on_: v === 'levels', t: '🎚 等級檢查', sub: typeof lcCounts === 'function' ? '不一致 ' + lcCounts().todo : '', cls: typeof lcCounts === 'function' && lcCounts().todo ? amber : '' },
    { on: "dnNav('groups')", on_: v === 'groups', t: '🔗 深入詳解', sub: typeof gpCounts === 'function' ? '待生成 ' + gpCounts().todo : '', cls: typeof gpCounts === 'function' && gpCounts().todo ? amber : '' },
    { on: "dnNav('qbank')", on_: v === 'qbank', t: '🎯 AI 考題維護', sub: qbN == null ? '' : '待出題／更新 ' + qbN + ' 字', cls: qbN ? amber : '' },
    { on: "dnNav('reports')", on_: v === 'reports', t: '⚑ 詳解回報', sub: '待處理 ' + dnOpenRpN(0, 'nq') + (gapN == null ? '' : '・待補齊 ' + gapN), cls: dnOpenRpN(0, 'nq') ? 'text-rose-600 dark:text-rose-400' : (gapN ? amber : '') },
    { on: "dnNav('qrep')", on_: v === 'qrep', t: '🧪 測驗回報', sub: '待處理 ' + dnOpenRpN(0, 'quiz'), cls: dnOpenRpN(0, 'quiz') ? 'text-rose-600 dark:text-rose-400' : '' },
    { on: "location.href='media.html'", on_: false, t: '🎬 影音維護', sub: mdN ? '未完成 ' + mdN + ' 支' : '影片做成文章', cls: mdN ? amber : '' }
  ];
}
const mtTile = o => `<button onclick="mtRun(() => { ${o.on} })" class="${btn} ${card} !px-3 !py-2.5 text-left leading-snug ${o.on_ ? 'ring-2 ring-indigo-400 bg-indigo-50 dark:bg-indigo-950' : 'hover:ring-1 hover:ring-indigo-300'}"><span class="block text-sm font-semibold">${o.t}</span><span class="block text-xs mt-0.5 ${o.cls || 'text-slate-500'}">${o.sub}</span></button>`;
function mtSide(v) { // 桌機側欄：放在最下面，可收合；單字維護區的工具只列在這裡，所以固定展開
  if (WM) return `<div class="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800"><p class="text-xs text-slate-500 mb-2 font-medium">維護工具</p><div class="grid grid-cols-2 gap-2">${mtItems().map(mtTile).join('')}</div></div>`;
  return `<div class="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800"><button onclick="toggleMTools()" aria-expanded="${MTOPEN}" class="w-full flex items-center justify-between gap-2 text-left text-xs text-slate-500 mb-2 font-medium cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400"><span>${MTOPEN ? '▾' : '▸'} 維護工具</span><span class="shrink-0">${mtItems().length}</span></button>${MTOPEN ? `<div class="grid grid-cols-2 gap-2">${mtItems().map(mtTile).join('')}</div>` : ''}</div>`;
}
function renderWMaint() { // 單字維護區首頁（daily.html#wmaint）：桌機的工具在左欄，這裡只放一句說明；手機沒有左欄，所以列在這裡
  main.innerHTML = `<header class="mb-4"><h2 class="text-xl md:text-2xl font-bold">🔧 單字維護區</h2><p class="hidden md:block text-sm text-slate-500 dark:text-slate-400 mt-2">從左邊選一個工具，這裡會顯示它的操作畫面。</p></header><div class="grid grid-cols-2 gap-3 md:hidden">${mtItems().map(mtTile).join('')}</div>`;
}
function up2Maint() { cur.view = 'maint'; cur.nw = cur.w; render(); window.scrollTo({ top: 0 }); }

/* ===== 音檔／Timing 清單（維護） ===== */
function setAudF(f) { cur.audF = f; render(); }
function setAudV(v) { cur.audV = v; render(); }
function renderAudioAdmin() {
  const av = cur.audV || '', xs = DATA.filter(x => !av || volOf(x) === av).sort(artCmp);
  const mpMiss = xs.filter(x => mp3State(x) !== 'ok'), tmMiss = xs.filter(x => tmInfo(x).state !== 'ok'), f = cur.audF || 'all';
  const list = f === 'mp3' ? mpMiss : f === 'tm' ? tmMiss : xs;
  const orph = (AU.idx && AU.idx.daily && AU.idx.daily.orphans) || [];
  const sb = `${btn} border border-slate-300 dark:border-slate-700 !py-1.5 text-xs`;
  const fb = (k, t) => `<button onclick="setAudF('${k}')" class="${btn} !py-1.5 text-xs ${f === k ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}">${t}</button>`;
  const tmTodo = tmMiss.map(x => `${idOf(x)}.mp3 | timing ${TM_LABEL[tmInfo(x).state]}`).join('\n');
  let h = `<header class="mb-5"><h2 class="text-xl md:text-2xl font-bold">🎧 音檔／Timing 清單</h2>
    <p class="mt-2 text-sm">文章 <b>${xs.length}</b> 篇　${AU.idx ? `<span class="text-emerald-600 dark:text-emerald-400">有 mp3 <b>${xs.length - mpMiss.length}</b></span>　<span class="${mpMiss.length ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500'}">缺 mp3 <b>${mpMiss.length}</b></span>` : '<span class="text-amber-600 dark:text-amber-400 text-xs">尚未讀到 audio/index.json（先執行 scan_audio_更新音檔索引.py；雙擊 file:// 開啟也讀不到）</span>'}　<span class="text-emerald-600 dark:text-emerald-400">timing 完成 <b>${xs.length - tmMiss.length}</b></span>　<span class="${tmMiss.length ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500'}">未完成 <b>${tmMiss.length}</b></span></p>
    <div class="flex flex-wrap gap-2 mt-3">${[{ id: '', name: '' }].concat(volList()).map(v => `<button onclick="setAudV('${v.id}')" class="${btn} !py-1.5 text-xs ${av === v.id ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}">${v.id ? '📘 ' : ''}${esc(v.id ? v.name : '全部的本')}</button>`).join('')}</div>
    <div class="flex flex-wrap gap-2 mt-3">${fb('all', '全部')}${fb('mp3', `缺 mp3（${mpMiss.length}）`)}${fb('tm', `timing 未完成（${tmMiss.length}）`)}
      <button onclick="recheckAudio()" class="${sb}">重新檢查</button>
      ${mpMiss.length && AU.idx ? `<button onclick="auCopy(this.dataset.t)" data-t="${esc(mpMiss.map(x => '【' + audioPath(x).split('/').pop() + '】\n' + spkParen(x.passage)).join('\n\n'))}" class="${sb}">複製缺的 mp3（檔名＋全文）</button>` : ''}
      ${tmMiss.length ? `<button onclick="auCopy(this.dataset.t)" data-t="${esc(tmTodo)}" class="${sb}">複製 timing 待辦</button>` : ''}</div>
    <p class="text-xs text-slate-500 mt-2">mp3 放 audio/daily/，檔名照每一列寫的（Toeic Daily 是 w1d1.mp3，專案是 w1d8-1.mp3 這種）；放好後執行 scan_audio_更新音檔索引.py 與 daily_timestamps_文章對時.py，再重新整理。</p></header>`;
  if (orph.length) h += `<div class="${card} p-3 mb-4 text-xs text-amber-600 dark:text-amber-400">⚠ audio/daily 內有不屬於任何文章的檔案（檔名打錯？）：${orph.map(esc).join('、')}</div>`;
  if (!list.length) return main.innerHTML = h + `<div class="${card} p-8 text-center text-sm text-slate-500">${xs.length ? '這個條件下沒有項目 ✔' : '目前沒有文章'}</div>`;
  main.innerHTML = h + list.map(x => `<details class="${card} p-3 mb-2"><summary class="cursor-pointer flex flex-wrap items-center gap-2"><b class="text-sm">${wdLab(x)}</b>${stChips(x)}<code class="text-xs text-slate-500">${esc(audioPath(x).split('/').pop())}</code><span class="text-xs text-slate-500 truncate flex-1 min-w-0">${esc(x.tag || '')}</span>${x.level ? `<span class="text-[0.6875rem] font-semibold rounded px-1.5 py-0.5 ${lvColor(x.level.score)}">${x.level.score}</span>` : ''}</summary>
      <div class="mt-3 space-y-3">${dyPanel(x)}${timingPanel(x)}<button onclick="openItem(${x.week},${x.day})" class="${sb}">開啟這篇的維護頁</button></div></details>`).join('');
}

/* ===== 單字・片語・句子（整合：核心單字＋我的入庫＋簡報句型）；文章區／延伸區 ===== */
function dyVocabCard(x, v, i, prLine = '') {
  const id = idOf(x), k = `v:${id}:${i}`;
  return `<div class="${card} p-4 flex flex-col justify-between">
    <div>
      <div class="flex items-start justify-between">
        <div>
          <button onclick="dnOpenVocab(${i})" class="text-base font-bold text-left underline decoration-dotted decoration-slate-400 underline-offset-4 hover:text-indigo-600 cursor-pointer">${esc(v.word)}</button>
          <span class="text-xs text-slate-500 italic ml-1">${esc(v.pos)}</span>
          <p class="text-xs text-slate-400">${esc(v.ipa)}</p>
        </div>
        <button onclick="vplay('${id}', this.dataset.w, '', this.dataset.w)" data-w="${esc(v.word)}" data-vq="${id}" data-vi="${i}" class="text-slate-400 hover:text-indigo-600 text-lg">🔊</button>${typeof dnLvSlot === 'function' && typeof dnFindExtraAny === 'function' ? dnLvSlot(dnFindExtraAny(x, v.word)) : ''}
      </div>${prLine}
      <p class="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-300">${esc(v.zh)}</p>
      <p class="text-xs mt-1 text-slate-500 dark:text-slate-400">搭配詞：${esc(v.col)}</p>${dyMulti(x, v)}
    </div>
    <div>
    ${typeof wqBtn === 'function' ? wqBtn(x, v.word, '', `${btn} mt-3 text-xs w-full border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800`, `<button onclick="dnOpenVocab(${i})" class="${btn} mt-3 text-xs w-full border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800">詳解 ›</button>`) : `<button onclick="dnOpenVocab(${i})" class="${btn} mt-3 text-xs w-full border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800">詳解 ›</button>`}
    <button onclick="toggleSave('${k}')" class="${btn} mt-2 text-xs w-full border border-slate-200 dark:border-slate-800 ${S.saved[k] ? 'bg-amber-50 border-amber-300 text-amber-700 dark:bg-amber-950 dark:text-amber-300' : 'hover:bg-slate-50 dark:hover:bg-slate-800'}">${S.saved[k] ? '★ 已加入生詞本' : '☆ 收藏單字'}</button>
    </div>
  </div>`;
}
function dyPPCard(x, p, i, prLine = '') {
  return `<div class="${card} p-4">
    <div class="flex items-start justify-between gap-2">
      <button onclick="dnOpenPP(${i})" class="font-bold text-sm text-left underline decoration-dotted decoration-slate-400 underline-offset-4 hover:text-indigo-600 cursor-pointer">${esc(p.phrase)}</button>
      <button onclick="speakPhrase(${i})" class="text-slate-400 hover:text-indigo-600 text-lg shrink-0" aria-label="播放發音">🔊</button>
    </div>${prLine}
    <p class="mt-1 text-sm font-semibold text-slate-700 dark:text-slate-300">${esc(p.meaning)}</p>
    <p class="text-xs mt-1 text-slate-500 dark:text-slate-400">${esc(p.usage)}</p>
    ${typeof wqBtn === 'function' ? wqBtn(x, p.phrase, 'sentence', `${btn} mt-3 text-xs w-full border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800`, `<button onclick="dnOpenPP(${i})" class="${btn} mt-3 text-xs w-full border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800">詳解 ›${typeof dnFindExtraAny === 'function' && !dnFindExtraAny(x, p.phrase) ? ' <span class="text-slate-400">（待補）</span>' : ''}</button>`) : `<button onclick="dnOpenPP(${i})" class="${btn} mt-3 text-xs w-full border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800">詳解 ›${typeof dnFindExtraAny === 'function' && !dnFindExtraAny(x, p.phrase) ? ' <span class="text-slate-400">（待補）</span>' : ''}</button>`}
  </div>`;
}
function dyLibItems(x) {
  const id = idOf(x), pp = Array.isArray(x.presentation_phrases) ? x.presentation_phrases : [];
  const coreK = new Set((x.vocab || []).map(v => dnKey(v.word))), ppK = new Set(pp.map(p => dnKey(p.phrase)));
  const mk = () => ({ word: [], phrase: [], sentence: [] }), art = mk(), ext = mk();
  (x.vocab || []).forEach((v, i) => (/\s/.test(String(v.word || '').trim()) ? art.phrase : art.word).push({ k: 'core', v, i }));
  const ms = dnMarksOf(id);
  ms.forEach(m => {
    const k = dnKey(m.text); if (coreK.has(k) || ppK.has(k)) return; // 已經以核心單字／句型卡片顯示
    if (m.form && ms.some(q => q !== m && dnKey(q.text) === k && (!q.form || q.id < m.id))) return; // 變化形改成原形後，和本篇原本的原形是同一個字：只顯示一張卡
    // 詳解頁入庫（src:'detail'）的字，如果其實就在這篇文章原文裡（如 approximately），就算「本篇文章」的字，不放詳解延伸；句子類型仍照來源分
    const inPas = m.src === 'detail' && m.type !== 'sentence' && typeof dnInPassage === 'function' && dnInPassage(x, m.text) >= 0;
    (m.src === 'detail' && !inPas ? ext : art)[DNT[m.type] ? m.type : 'word'].push({ k: 'mark', m });
  });
  pp.forEach((p, i) => art.sentence.push({ k: 'pp', p, i }));
  return { art, ext };
}
/* 卡片上的「練習度」：和「練習度」排序用同一個數字（dyPrOf）＝整份詳解的（🔊 聽力＋🎙 口說）÷ 2。練完發音後由 dyPrPaint 更新數字，排序等下次重畫才變 */
const dyPrOf = r => (r.pct + r.pl) / 2;
const dyPrGet = (qid, i, w) => typeof prDetailPct === 'function' ? prDetailPct(qid, i, w) : null;
const dyPrTxt = r => `練習度 <b>${Math.round(dyPrOf(r) * 10) / 10}%</b>（聽力 ${r.pl}・口說 ${r.pct}）`;
function dyPrLine(x, o) {
  const id = idOf(x), w = o.k === 'core' ? '' : dyText(x, o), r = dyPrGet(id, o.i, w); if (!r) return '';
  return `<p class="dy-pr mt-1 text-xs text-slate-500 dark:text-slate-400" data-q="${esc(id)}" data-i="${o.k === 'core' ? o.i : ''}" data-w="${esc(w)}" title="整份詳解的聽力和口說平均，沒練的算 0">${dyPrTxt(r)}</p>`;
}
function dyPrPaint() { document.querySelectorAll('.dy-pr').forEach(p => { const r = dyPrGet(p.dataset.q, +p.dataset.i, p.dataset.w); if (r) p.innerHTML = dyPrTxt(r); }); }
const dyItemHtml = (x, o, mix) => { const l = dyPrLine(x, o); return o.k === 'core' ? dyVocabCard(x, o.v, o.i, l) : o.k === 'pp' ? dyPPCard(x, o.p, o.i, l) : dnMyCard(o.m, l, mix); };
const dyCnt = g => g.word.length + g.phrase.length + g.sentence.length;
/* 排序（本篇文章／詳解延伸各自記錄在 S.dySort）：按一下選排序方式，再按一次切換升冪／降冪；沒有等級、沒有入庫時間的永遠排最後 */
const DY_SORT = [['', '原順序'], ['lv', '等級', 1], ['az', '字母', 1], ['pr', '練習度', 1], ['tm', '入庫時間', -1]]; // 第三欄＝第一次按的方向（1 升冪、-1 降冪）
const dyText = (x, o) => String(o.k === 'core' ? o.v.word : o.k === 'pp' ? o.p.phrase : o.m.text || '');
function dySortVal(x, o, by) { // 回傳 null＝沒有資料
  const t = dyText(x, o);
  if (by === 'az') return t.trim().toLowerCase();
  if (by === 'lv') {
    const e = typeof dnFindExtraAny === 'function' ? dnFindExtraAny(x, t) : null, c = String((e && e.cefr) || (o.k === 'core' && o.v.cefr) || '').trim().toUpperCase();
    const i = ['A1', 'A2', 'A2+', 'B1', 'B1+', 'B2', 'B2+', 'C1', 'C2'].indexOf(c); return i < 0 ? null : i;
  }
  if (by === 'pr') { // 聽力＋口說綜合＝（🎙 詳解總分＋🔊 聽力總進度）÷ 2
    const r = dyPrGet(idOf(x), o.i, o.k === 'core' ? '' : t); return r ? dyPrOf(r) : null;
  }
  if (by === 'tm') {
    if (o.k === 'mark') return o.m.created || null;
    const m = dnMarksOf(idOf(x)).find(q => dnKey(q.text) === dnKey(t)); return (m && m.created) || null;
  }
  return null;
}
function dyPos(x, o) { // 在文章裡第一次出現的位置；找不到＝null。句型的「...」只拿省略號前後最先找得到的那一段
  if (typeof dnInPassage !== 'function') return null;
  for (const part of dyText(x, o).split(/\.{2,}|…/).map(s => s.trim().replace(/[\s,.;:!?]+$/, '')).filter(Boolean)) { const i = dnInPassage(x, part); if (i >= 0) return i; }
  return null;
}
function dyBase(x, key, arr) { // 原順序：本篇文章＝照文章出現先後（找不到的排最後、維持原本先後）；詳解延伸＝入庫先後
  if (key !== 'art') return arr;
  return arr.map((o, n) => ({ o, n, v: dyPos(x, o) })).sort((a, b) => (a.v === null) - (b.v === null) || a.v - b.v || a.n - b.n).map(r => r.o);
}
function dySorted(x, key, list) {
  const arr = dyBase(x, key, list), st = (S.dySort || {})[key]; if (!st || !st.by) return arr;
  return arr.map((o, n) => ({ o, n, v: dySortVal(x, o, st.by) })).sort((a, b) => {
    if (a.v === null || b.v === null) return (a.v === null) - (b.v === null) || a.n - b.n;
    const d = typeof a.v === 'string' ? a.v.localeCompare(b.v) : a.v - b.v;
    return d * st.dir || a.n - b.n;
  }).map(r => r.o);
}
function dySetSort(key, by) {
  S.dySort = S.dySort || {}; const st = S.dySort[key], d = DY_SORT.find(r => r[0] === by);
  S.dySort[key] = { by, dir: st && st.by === by ? -st.dir : (d && d[2]) || 1 }; save(); render();
}
function dySortBar(key) {
  const st = (S.dySort || {})[key] || { by: '' };
  return `<div class="flex flex-wrap items-center gap-2 mb-3"><span class="text-xs text-slate-500">排序</span>${DY_SORT.map(([k, lb]) => `<button onclick="dySetSort('${key}','${k}')" aria-pressed="${st.by === k}" class="${btn} !py-1 !px-3 text-xs ${st.by === k ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}">${lb}${k && st.by === k ? (st.dir > 0 ? ' ↑' : ' ↓') : ''}</button>`).join('')}</div>`;
}
const dyMix = key => ((S.dySort || {})[key] || {}).by === 'pr'; // 練習度排序＋「全部」：單字、片語、句子混在一起排，練最少的才會真的在最上面
function dyGroup(x, label, arr, extra, mix) {
  if (!arr.length) return '';
  return `<div class="flex items-center gap-2 flex-wrap mb-2"><p class="text-xs font-semibold text-slate-500 dark:text-slate-400">${label}（${arr.length}）</p>${extra || ''}</div>
    <div class="grid sm:grid-cols-2 md:grid-cols-3 gap-3 mb-6">${arr.map(o => dyItemHtml(x, o, mix)).join('')}</div>`;
}
function dyZone(x, key, hint, g, tools) { // 視窗裡的內容（標題在 renderDayPop）
  const n = dyCnt(g), h = tools ? `<div class="mb-3">${tools}</div>` : '';
  if (!n) return h + `<p class="text-sm text-slate-500">${hint}</p>`;
  const miss = key === 'art' && typeof dnPPMissing === 'function' ? dnPPMissing(x).length : 0;
  const ppBtn = miss ? `<button onclick="dnPPCopy('${idOf(x)}')" class="${btn} !py-1 !px-2.5 text-xs border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800">複製 AI 提示詞（${miss} 句還沒有詳解）</button>` : '';
  const f = cur['zf' + key] || 'all', T = [['all', '全部', n], ['word', '單字', g.word.length], ['phrase', '片語', g.phrase.length], ['sentence', '句子', g.sentence.length]];
  const chips = `<div class="flex flex-wrap gap-2 mb-3">${T.map(([k, lb, c]) => `<button onclick="dyZoneFilter('${key}','${k}')" ${c ? '' : 'disabled'} class="${btn} !py-1 !px-3 text-xs ${f === k ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}${c ? '' : ' opacity-40 cursor-not-allowed'}">${lb} <span class="opacity-70">${c}</span></button>`).join('')}</div>`;
  const show = k => f === 'all' || f === k, so = k => dySorted(x, key, g[k]);
  if (f === 'all' && dyMix(key)) return h + chips + dySortBar(key) + dyGroup(x, '單字・片語・句子一起排', dySorted(x, key, [...g.word, ...g.phrase, ...g.sentence]), ppBtn, true) + '<div class="mb-2"></div>';
  return h + chips + dySortBar(key) + (show('word') ? dyGroup(x, '單字', so('word')) : '') + (show('phrase') ? dyGroup(x, '片語', so('phrase')) : '') + (show('sentence') ? dyGroup(x, '句子', so('sentence'), ppBtn) : '') + '<div class="mb-2"></div>';
}
function dyZoneFilter(key, k) { cur['zf' + key] = k; render(); }
/* ===== 移除延伸詳解：勾選本篇「🔗 詳解延伸」的單字／片語 → 從本篇拿掉、移到「🆕 新單字」 =====
   只動兩份現有紀錄：S.marks（拿掉那幾筆入庫）與 toeicNewWordsV1（加入，帶 mv＝來源文章）。daily.json 的詳解、S.pron 的練習紀錄都不動。
   句子不能放進新單字，所以不列出。EXR＝{ id 文章, sel 勾選的入庫 id, undo 上一次移除的內容（只在重新整理前有效） } */
let EXR = null, EXR_UNDO = null;
const exrList = x => { const { ext } = dyLibItems(x); return (dyMix('ext') ? dySorted(x, 'ext', [...ext.word, ...ext.phrase]) : ['word', 'phrase'].flatMap(k => dySorted(x, 'ext', ext[k]))).map(o => o.m); }; // 順序和畫面相同
const exrTop = dpTop;
function exrOpen() { EXR = { id: idOf(find(cur.w, cur.d)), sel: new Set() }; render(); exrTop(); }
function exrClose() { EXR = null; render(); exrTop(); }
function exrTog(id, on) { if (!EXR) return; EXR.sel[on ? 'add' : 'delete'](id); exrCount(); }
function exrCount() { document.querySelectorAll('[data-exr-go]').forEach(b => { b.disabled = !EXR.sel.size; b.style.opacity = EXR.sel.size ? 1 : .4; b.textContent = `移除勾選的 ${EXR.sel.size} 個`; }); }
function exrPick(mode) { // all 全選｜new 只選沒練過的｜none 全不選
  const x = dnArt(EXR.id), L = exrList(x);
  EXR.sel = new Set(mode === 'none' ? [] : L.filter(m => mode === 'all' || !prBest(prNorm(m.text))).map(m => m.id));
  document.querySelectorAll('[data-exr]').forEach(c => { c.checked = EXR.sel.has(c.dataset.exr); }); exrCount();
}
function exrMove() {
  const x = EXR && dnArt(EXR.id); if (!x || !EXR.sel.size) return;
  const ms = exrList(x).filter(m => EXR.sel.has(m.id)); if (!ms.length) return;
  const stars = ms.filter(m => S.saved && S.saved[dnSaveKey(m)]);
  if (!confirm(`把 ${ms.length} 個字從本篇的詳解延伸移到「新單字」？\n詳解內容和練習紀錄都會保留。${stars.length ? `\n其中 ${stars.length} 個有收藏到生詞本，收藏會一起取消。` : ''}`)) return;
  const now = Date.now(), base = DATA.map(idOf), undo = { id: EXR.id, marks: ms, stars: stars.map(dnSaveKey), add: [], old: [] };
  ms.forEach((m, i) => {
    const has = nwList().find(n => dnKey(n.text) === dnKey(m.text) && !n.cf && !n.sup); // 新單字裡已經有 → 沿用那一筆，不重複
    if (has) { undo.old.push(JSON.parse(JSON.stringify(has))); has.mv = EXR.id; has.base = base; delete has.bx; delete has.noauto; nwTouch(has); return; }
    const n = { id: dnId('n') + i.toString(36), text: m.text, type: /\s/.test(m.text.trim()) ? 'phrase' : 'word', note: dnFindExtraAny(x, m.text) ? '' : String(m.note || '').trim(), ...(m.proper ? { proper: 1 } : {}), mv: EXR.id, created: now, updated: now, t: now, base };
    nwList().push(n); undo.add.push(n.id);
  });
  nwSave();
  let ok = false; try { const t = new Set(JSON.parse(localStorage.getItem(NW_KEY) || '[]').map(n => dnKey(n.text))); ok = ms.every(m => t.has(dnKey(m.text))); } catch (e) {}
  if (!ok) { exrNwBack(undo); dnToast('存檔失敗，沒有移除任何字'); render(); return; } // 新單字沒存成功就不動本篇
  const ids = new Set(ms.map(m => m.id)); undo.stars.forEach(k => { delete S.saved[k]; });
  S.marks = dnMarks().filter(m => !(m.qid === undo.id && ids.has(m.id)));
  const off = (S.extOff = S.extOff || {})[undo.id] = (S.extOff || {})[undo.id] || {}; ms.forEach(m => { off[dnKey(m.text)] = 1; }); save(); // 這篇的綜合測驗不再考這些字
  EXR_UNDO = undo; EXR = null; render(); exrTop(); dnToast(`已移到新單字 ${ms.length} 個`);
}
function exrNwBack(u) { const add = new Set(u.add), old = new Map(u.old.map(n => [n.id, n])); NW = nwList().filter(n => !add.has(n.id)).map(n => old.get(n.id) || n); nwSave(); }
function exrUndo() {
  const u = EXR_UNDO; if (!u) return; EXR_UNDO = null;
  const have = new Set(dnMarks().map(m => m.id)); S.marks = dnMarks().concat(u.marks.filter(m => !have.has(m.id)));
  const off = (S.extOff || {})[u.id]; if (off) u.marks.forEach(m => { delete off[dnKey(m.text)]; });
  u.stars.forEach(k => { S.saved[k] = 1; }); save(); exrNwBack(u); render(); exrTop(); dnToast('已復原');
}
function exrPanel(x) {
  const L = exrList(x), sb = `${btn} !py-1.5 text-xs bg-slate-100 dark:bg-slate-800`, go = `<button data-exr-go onclick="exrMove()" ${EXR.sel.size ? '' : 'disabled'} style="opacity:${EXR.sel.size ? 1 : .4}" class="${btn} !py-1.5 text-xs bg-rose-600 text-white">移除勾選的 ${EXR.sel.size} 個</button>`;
  const row = m => {
    const e = dnFindExtraAny(x, m.text), star = S.saved && S.saved[dnSaveKey(m)];
    return `<label class="flex items-center gap-3 py-2 cursor-pointer"><input type="checkbox" data-exr="${esc(m.id)}" ${EXR.sel.has(m.id) ? 'checked' : ''} onchange="exrTog(this.dataset.exr,this.checked)" class="h-4 w-4 shrink-0"><span class="flex-1 min-w-0"><b class="text-sm break-words">${esc(m.text)}</b>${star ? ' <span title="已收藏到生詞本">★</span>' : ''}<span class="block text-xs text-slate-500 truncate">${esc((e && e.zh) || '尚無詳解')}</span></span>${prBest(prNorm(m.text)) ? '<span class="shrink-0 text-xs text-emerald-600 dark:text-emerald-400">練過</span>' : ''}</label>`;
  };
  return `<div id="exr" class="${card} p-4 mb-6"><h3 class="font-bold mb-1">移除延伸詳解</h3><p class="text-xs text-slate-500 mb-3">勾選不想留在這一篇的字，按「移除」後會移到「🆕 新單字」。詳解內容和練習紀錄都會保留，這篇的綜合測驗和進度不再算這些字。</p>
    <div class="flex flex-wrap items-center gap-2 mb-2"><button onclick="exrPick('all')" class="${sb}">全選</button><button onclick="exrPick('new')" class="${sb}">只選沒練過的</button><button onclick="exrPick('none')" class="${sb}">全不選</button></div>
    <div class="divide-y divide-slate-100 dark:divide-slate-800">${L.map(row).join('')}</div>
    <div class="flex items-center justify-between gap-2 py-3" style="position:sticky;bottom:0;background:inherit"><button onclick="exrClose()" class="${sb}">取消</button>${go}</div></div>`;
}
/* ===== AI 選的延伸單字（daily.json 每篇的 ext_words）→ 這篇的「🔗 詳解延伸」 =====
   來源：工具列「🔗 請 AI 選延伸單字」（dailyai.js）→ json_merge_合併JSON.py 合併 w1d1_ext.json → ext_words:[{ text, type, from, why, at }]。
   載入題庫時把還沒收過的放進 S.marks（和詳解頁按「＋ 入庫」的一樣，所以待補詳解、入庫彙整、進度、移除都照原本的流程）。
   id 由文章＋字＋合併時間組成，每台裝置算出來都相同，不會重複；S.extGot 記「收過了」，之後移走或刪掉就不會又跑回來。
   這裡不主動 save()：下次有存檔時才一起寫入，避免只是打開網頁就讓兩台裝置的紀錄不一致。 */
function extPull() {
  DATA.forEach(x => (Array.isArray(x.ext_words) ? x.ext_words : []).forEach(o => {
    const t = String((o && o.text) || '').trim(); if (!t) return;
    const id = idOf(x), at = Number(o.at) || 0, k = dnKey(t), mid = `xw-${id}-${t.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${at.toString(36)}`;
    const got = S.extGot || (S.extGot = {}); if (got[mid]) return; got[mid] = 1;
    if (dnMarksOf(id).some(m => dnKey(m.text) === k) || extOff(x).has(k)) return; // 本篇已經有，或使用者從這篇移走過
    dnMarks().push({ id: mid, qid: id, text: t, type: o.type === 'phrase' || o.type === 'word' ? o.type : /\s/.test(t) ? 'phrase' : 'word', ctx: extCtx(x, o.from, t), from: 0, to: 0, src: 'detail', head: String(o.from || ''), note: '', why: String(o.why || ''), created: at, updated: at });
  }));
}
function extCtx(x, from, t) { // 所在句：來源單字的詳解裡，第一個用到這個字的例句；找不到就用字本身
  const e = from && dnFindExtraAny(x, from), q = t.toLowerCase(); let hit = '';
  const walk = v => { if (hit || !v || typeof v !== 'object') return; if (typeof v.en === 'string' && /\s/.test(v.en) && v.en.toLowerCase().includes(q) && !/[\u4e00-\u9fff]/.test(v.en)) { hit = v.en.trim(); return; } Object.values(v).forEach(walk); };
  if (e) walk([e.collocations, e.derived, e.family, e.similar, e.confusable, e.examples]); return hit || t;
}
/* 從這篇「移除延伸詳解」移走的字（dnKey）：詳解還留在 daily.json，但不再出現在這篇的綜合測驗（quiz.js qzBuild、wqWords）。
   來源：S.extOff[文章]（移走時記下）＋新單字的 mv（以前移走的）。又回到這篇（復原、重新加到詳解延伸）就自動恢復 */
function extOff(x) {
  const id = idOf(x), s = new Set(Object.keys((S.extOff || {})[id] || {}));
  if (typeof nwList === 'function') nwList().forEach(n => { if (n && n.mv === id) s.add(dnKey(n.text)); });
  if (s.size) { (x.vocab || []).forEach(v => s.delete(dnKey(v.word))); dnMarksOf(id).forEach(m => s.delete(dnKey(m.text))); }
  return s;
}
function dyLibSec(x, key) { // key：art 本篇文章（文章裡的字句）／ext 詳解延伸（在詳解頁看到後才入庫的）
  const { art, ext } = dyLibItems(x);
  const tools = `<div class="flex gap-2 flex-wrap"><button onclick="toggleHl()" class="${btn} ${cur.hl !== false ? 'bg-amber-100 text-slate-900 dark:bg-amber-400/30 dark:text-slate-100' : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700'}">${cur.hl !== false ? '取消標示單字' : '🔍 標示單字'}</button></div>`;
  const id = idOf(x), rmN = ext.word.length + ext.phrase.length, u = EXR_UNDO && EXR_UNDO.id === id ? EXR_UNDO : null;
  if (EXR && (EXR.id !== id || !rmN)) EXR = null;
  const exTools = `<div class="flex gap-2 flex-wrap">${u ? `<button onclick="exrUndo()" class="${btn} !py-1.5 text-xs bg-slate-100 dark:bg-slate-800">↩ 復原剛才移除的 ${u.marks.length} 個</button>` : ''}${rmN ? `<button onclick="exrOpen()" class="${btn} !py-1.5 text-xs bg-slate-100 dark:bg-slate-800">移除延伸詳解</button>` : ''}</div>`;
  if (key === 'art') return dyZone(x, 'art', '這篇文章還沒有核心單字、句型或選字入庫的項目。', art, tools);
  return EXR ? exrPanel(x) : dyZone(x, 'ext', '在詳解頁選取英文字、片語或句子按「＋ 入庫」，會出現在這裡。', ext, u || rmN ? exTools : '');
}

/* ===== 文章頁的五個便利貼視窗：本篇文章（art）／詳解延伸（ext）／隨堂測驗（quiz）／語音練習（speak）／綜合測驗（qz） =====
   外觀和生詞本相同（style.css 的 .note-pop／.bk-note）。前三個記在 cur.dp，頁面仍是 day；語音練習的頁面是 speak（麥克風、選字都靠它判斷），
   只是把畫面放進視窗（speak.js skRender 寫進 #sk-box），文章留在後面；綜合測驗也一樣（頁面是 quiz，quiz.js／quizart.js 用 qzMain() 寫進 #qz-box），從詳解頁開的單字小測驗則維持整頁。視窗放在 #main 裡，每次 render() 一起重畫；DPTOP 記捲動位置，開詳解再返回會回到原處 */
const DP_T = { art: '📄 本篇文章', ext: '🔗 詳解延伸', quiz: '📝 隨堂測驗', speak: '🎙 語音練習', qz: '🧪 綜合測驗' };
let DPTOP = { k: '', y: 0 }, SPY = 0; // SPY＝開語音練習前，文章的捲動位置
const qzInPop = () => cur.view === 'quiz' && (((cur.stk || []).slice(-1)[0] || {}).v === 'day') && !!find(cur.w, cur.d); // 從文章頁開的綜合測驗
const qzMain = () => document.getElementById('qz-box') || main;
function qzTop() { if (document.getElementById('qz-box')) dpTop(); else window.scrollTo({ top: 0 }); }
const qzBusy = () => QZ.st === 'run' || (typeof QA !== 'undefined' && QA.st === 'run');
const dpKind = () => qzInPop() ? 'qz' : cur.view === 'speak' ? 'speak' : cur.view === 'day' && DP_T[cur.dp] ? cur.dp : '';
const dpKey = k => k + cur.w + '-' + cur.d;
function dpOpen(k) { if (k === 'speak') { openSpeak(); return; } cur.dp = k; DPTOP = { k: '', y: 0 }; push(); render(); }
function dpClose() {
  if (cur.view === 'speak') { skBack(); return; }
  if (cur.view === 'quiz') {
    if (qzBusy() && !confirm('關閉測驗？已作答的題目會保留紀錄，但這一回不會計入成績。')) return;
    try { qmCancel(); skKeepFree(); qzStopAudio(); } catch (e) {}
  }
  goBack();
} // 走 goBack：手機的返回鍵也是關視窗
function dpDrop() { delete cur.dp; EXR = null; DPTOP = { k: '', y: 0 }; render(); }
function dpKeep() { const b = document.getElementById('dp-body'); if (b) DPTOP = { k: b.dataset.k, y: b.scrollTop }; } // 重畫前記住捲動位置
function dpTop() { const b = document.getElementById('dp-body'); if (b) b.scrollTop = 0; }
/* 五張卡片最上面的進度條（0–100，style.css 的 .dp-btns>button::before 讀 --p）；只讀現有紀錄：
   本篇文章／詳解延伸＝分左右兩半：左半＝🔊 聽力、右半＝🎙 口說，各是裡面每個單字、片語「練習度」（dyPrLine 的聽力、口說，整份詳解）的平均，沒練的算 0、句子不算，只聽不念最多半條；隨堂測驗＝做完後的得分；語音練習／綜合測驗＝和文章總表同一條（pgOf） */
function dpBarsOf(x) {
  const { art, ext } = dyLibItems(x), r = rec(x), n = x.questions.length;
  const said = g => {
    const v = g.word.concat(g.phrase).map(o => dyPrGet(idOf(x), o.i, o.k === 'core' ? '' : dyText(x, o)) || { pl: 0, pct: 0 }), avg = k => v.length ? v.reduce((t, r) => t + Math.min(100, r[k]), 0) / v.length : 0;
    const l = avg('pl'), s = avg('pct'), f = n => Math.round(n * 10) / 10; return { l, s, t: `左半＝聽力 ${f(l)}%（每項聽 ${PR_PL_FULL} 次滿格）、右半＝口說 ${f(s)}%（照分數）；整份詳解的平均，沒練的算 0` };
  };
  let g = null; try { g = pgOf(x); } catch (e) { console.error(e); }
  return {
    art: said(art), ext: said(ext), quiz: { p: r.done && n ? r.score / n * 100 : 0, t: r.done ? `得分 ${r.score}/${n}` : '還沒做完' },
    speak: g ? { p: g.voice.bar, t: `文章口說 ${g.voice.bar}%（句子平均、整篇最佳，取高的）` } : { p: 0, t: '' },
    qz: g ? { p: g.quiz.bar, t: `單字掌握度 ${g.quiz.pct}%（${PG_QUIZ}% 滿格，和最近一次的成績不同）` } : { p: 0, t: '' }
  };
}
let DPB_TM = 0;
function dpBarsPaint() { // 只改進度長度，不重畫文章
  const w = main.querySelector('.dp-btns'), x = w && find(cur.w, cur.d); if (!x) return;
  const B = dpBarsOf(x);
  w.querySelectorAll('button').forEach(b => {
    const o = B[(/^dpOpen\('(\w+)'\)/.exec(b.getAttribute('onclick')) || [])[1] || 'qz']; if (!o) return;
    const w = n => (n > 0 ? Math.max(4, n) : 0); b.title = o.t;
    if (o.l == null) { b.style.setProperty('--p', w(o.p) + '%'); return; }
    b.classList.add('dp-2'); b.style.setProperty('--l', w(o.l) / 2 + '%'); b.style.setProperty('--s', 50 + w(o.s) / 2 + '%'); // 左半聽力、右半口說
  });
}
function dpBarsSoon() { clearTimeout(DPB_TM); DPB_TM = setTimeout(() => { dpBarsPaint(); dyPrPaint(); }, 250); } // 練完發音、題數算好後更新
function dayBtnsHtml(x, r) {
  const { art, ext } = dyLibItems(x), n = x.questions.length;
  const sum = g => dyCnt(g) ? `單字 ${g.word.length}・片語 ${g.phrase.length}・句子 ${g.sentence.length}` : '目前沒有';
  const b = (k, c, sub) => `<button onclick="dpOpen('${k}')" aria-haspopup="dialog"><b>${DP_T[k]}${c}</b><span>${sub}</span></button>`;
  return `<div class="dp-btns">${b('art', `（${dyCnt(art)}）`, sum(art))}${b('ext', `（${dyCnt(ext)}）`, sum(ext))}${b('quiz', `（${n}）`, !n ? '還沒有題目' : r.done ? `得分 ${r.score} / ${n}` : `已作答 ${r.sel.filter(v => v !== null).length}/${n}`)}${b('speak', '', skSummary(x))}${typeof qzEntry === 'function' ? qzEntry(x) : ''}</div>`;
}
/* 文章頁最下方的「🧰 工具列」：平常收合；內容由 quiz.js wqPatchArt（本篇單字測驗現況）和 dailyai.js daiMount（給 AI 的檔案）放進 #dt-body */
let DTOPEN = false;
const dayToolsHtml = () => `<details id="day-tools" ${DTOPEN ? 'open' : ''} ontoggle="DTOPEN=this.open"><summary><b>🧰 工具列</b><span>單字測驗現況・給 AI 的檔案・請 AI 選延伸單字</span><i aria-hidden="true">▾</i></summary><div id="dt-body"></div></details>`;
function renderDayPop() {
  const k = dpKind(), x = k && find(cur.w, cur.d); if (!x) { if (cur.view === 'day') DPTOP = { k: '', y: 0 }; return; }
  const pop = document.createElement('div'); pop.id = 'day-pop'; pop.className = 'note-pop';
  pop.onclick = ev => { if (ev.target === pop && (k === 'speak' ? SK.st === 'idle' : k !== 'qz' || !qzBusy())) dpClose(); }; // 點視窗外面也可關閉（錄音中、綜合測驗作答中不關）
  pop.innerHTML = `<div class="bk-note dp-note" role="dialog" aria-label="${DP_T[k]}"><div class="flex items-center justify-between gap-3 mb-3"><h2 class="text-xl md:text-2xl font-bold">${DP_T[k]}</h2><button class="bk-close" onclick="dpClose()" aria-label="關閉" title="關閉">✕</button></div><div id="dp-body" data-k="${dpKey(k)}">${k === 'speak' ? '<div id="sk-box"></div>' : k === 'qz' ? '<div id="qz-box"></div>' : k === 'quiz' ? dayQuizHtml(x) : dyLibSec(x, k)}</div></div>`;
  main.appendChild(pop);
  if (k === 'speak') skRender(); else if (k === 'qz') qzRender();
  if (DPTOP.k === dpKey(k)) document.getElementById('dp-body').scrollTop = DPTOP.y;
}
function dayQuizHtml(x) { // 隨堂測驗的內容（視窗裡）
  if (!x.questions.length) return '<p class="text-sm text-slate-500">這篇還沒有隨堂測驗。到維護頁按「複製補內容提示詞」請 AI 補上。</p>';
  const r = rec(x), id = idOf(x), done = r.done;
  let h = qStaleBanner(x);
  h += `<div class="space-y-4">`;
  x.questions.forEach((q, qi) => {
    const k = `q:${id}:${qi}`, s = r.sel[qi], ok = s === q.ans;
    h += `<div class="${card} p-4 md:p-5">
      <div class="flex justify-between items-center mb-2">
        <span class="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">Q${qi+1} · ${q.kind=='context'?'情境理解':'Part 5 單選'}</span>
        ${dnRpBtn(id, 'Q' + (qi + 1), 'quiz')}
      </div>
      <p class="font-medium text-slate-800 dark:text-slate-200 mb-4">${esc(q.q)}</p>
      <div class="space-y-2">`;
      
    q.opts.forEach((o, oi) => {
      let c = 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800';
      if (!done && s === oi) c = 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 ring-1 ring-indigo-500 text-indigo-700 dark:text-indigo-300';
      if (done) {
        if (oi === q.ans) c = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 font-medium';
        else if (oi === s) c = 'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200';
        else c = 'border-slate-200 dark:border-slate-800 opacity-50';
      }
      h += `<button ${done ? 'disabled' : `onclick="pick(${qi},${oi})"`} class="w-full text-left rounded-lg border px-4 py-3 md:py-2.5 text-sm flex items-center justify-between ${c}">
        <span>${L[oi]}. ${esc(o)}</span>
        ${done && oi === q.ans ? '<span class="text-emerald-600 font-bold">✓ 正解</span>' : ''}
        ${done && oi === s && !ok ? '<span class="text-rose-600 font-bold">✗ 你的答案</span>' : ''}
      </button>`;
    });
    h += `</div>`;

    if (done) {
      h += `<div class="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 text-sm">
        <p class="font-semibold mb-2 ${ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">
          ${ok ? '🎉 答對了！' : '❌ 答錯了，正確答案是 (' + L[q.ans] + ')'}
        </p>
        <div>${dnWhyH(x, q, qi, ok)}</div>
        <button onclick="toggleSave('${k}')" class="${btn} mt-3 text-xs border border-slate-200 dark:border-slate-800 ${S.saved[k] ? 'bg-amber-50 border-amber-300 text-amber-700 dark:bg-amber-950 dark:text-amber-300' : ''}">
          ${S.saved[k] ? '★ 已收錄至錯題本' : '☆ 收藏至錯題本'}
        </button>
      </div>`;
    }
    h += `</div>`;
  });
  h += `</div>`;

  // 底部控制按鈕
  h += `<div class="mt-8 flex items-center gap-4">`;
  if (!done) {
    const answeredCount = r.sel.filter(v => v !== null).length;
    h += `<button onclick="submit()" ${answeredCount < x.questions.length ? 'disabled' : ''} class="${btn} bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed">
      提交答案 (${answeredCount}/${x.questions.length})
    </button>`;
  } else {
    h += `<div class="${card} px-5 py-2.5 font-bold text-sm">
      本日得分：<span class="${r.score / x.questions.length >= 0.75 ? 'text-emerald-600' : 'text-amber-600'}">${r.score} / ${x.questions.length}</span>（${Math.round(r.score / x.questions.length * 100)}%）
    </div>
    <button onclick="retry()" class="${btn} border border-slate-300 dark:border-slate-700">重做本日</button>
    <button onclick="dnAllWhy(true)" class="${btn} border border-slate-300 dark:border-slate-700 !px-3 text-xs">展開全部解析</button><button onclick="dnAllWhy(false)" class="${btn} border border-slate-300 dark:border-slate-700 !px-3 text-xs">收合</button>`;
  }
  return h + `</div>`;
}

function renderDay() {
  const x = find(cur.w, cur.d);
  if (!x) {
    main.innerHTML = emptySlot(cur.w, cur.d, true);
    return;
  }

  const r = rec(x), id = idOf(x), done = r.done;
  const isListening = x.type === 'Listening';
  const dflt = defOpen(x, r);
  const enOpen = cur.enOpen !== undefined ? cur.enOpen : dflt.en;
  const zhOpen = cur.zhOpen !== undefined ? cur.zhOpen : dflt.zh;
  const txMode = textModeOf(x).eff; // 'en' | 'zh' | 'pair' | ''（收合）

  const ttl = `${d8n(x) ? wdLab(x) : 'Day ' + x.day} ${esc(thName(x))}`;
  let h = `<div id="day-hd" class="day-hd"><div class="day-nav">${nextBtnHtml(x)}<h2 title="${ttl}">${ttl}</h2></div>${projChipsHtml(x)}</div>
  <header class="mb-6">
    <h2 class="md:hidden text-xl font-bold">${ttl}</h2>
    <span class="inline-block mt-2 text-xs rounded-full px-3 py-1 bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 font-medium">${d8n(x) ? '' : `Week ${x.week} · `}${x.tag}</span>
    ${x.project ? `<span class="inline-block mt-2 text-xs rounded-full px-3 py-1 bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300 font-medium" title="專案">📁 ${esc(x.project)}</span>` : ''}
    ${x.subtopic ? `<span class="inline-block mt-2 text-xs rounded-full px-3 py-1 bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 font-medium" title="子題材">🏷 ${esc(x.subtopic)}</span>` : ''}
    ${lvBadge(x) ? ` ${lvBadge(x).replace('inline-block', 'inline-block mt-2')}` : ''}
  </header>


  <!-- 短文/聽力卡片 -->
  <section class="${card} day-read p-4 md:p-6 mb-5 md:mb-6" style="--p:${lisPct(id)}%">
    <p id="lis-n" class="lis-n" title="整篇播過 9 成、而且播到最後，才算聽過一次；${LIS_FULL} 次滿格">${lisTx(id)}</p>
    ${isListening ? '<p class="mb-2 text-xs text-indigo-600 dark:text-indigo-400">建議先聽聲音作答</p>' : ''}
    <div id="sp-bar" class="sticky top-0 z-20 rounded-xl bg-slate-50/95 dark:bg-slate-800/90 backdrop-blur border border-slate-200 dark:border-slate-700 shadow-sm p-2 mb-4 flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <button onclick="backHome()" class="nv nv-2 sp-bk" aria-label="返回">←</button>
      <button onclick="dnToggleMk()" aria-pressed="${!!cur.mk}" aria-label="${cur.mk ? '標註模式中' : '標註模式'}" title="${x.type}｜${cur.mk ? '標註中：點一下回到播放模式' : '點一下進入標註模式（選字不再播放音檔，並標示核心單字）'}" class="shrink-0 inline-flex items-center justify-center w-9 h-9 rounded-lg text-base cursor-pointer transition ${cur.mk ? 'bg-indigo-600 text-white' : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700'}">✏️</button>
      <div class="tx-tg" role="group" aria-label="文稿顯示：兩個都開是中英對照，兩個都關是收合">${[['en', '英文'], ['zh', '中文']].map(([m, lb]) => `<button onclick="toggleText('${m}')" aria-pressed="${txMode === m || txMode === 'pair'}">${lb}</button>`).join('')}</div>
      <div id="sp-ctl" data-id="${id}" class="w-full md:w-auto md:flex-1 min-w-0 md:min-w-[18rem]">${spHtml(id)}</div>
    </div>`;

  const hintTxt = cur.mk ? '✏️ 標註模式：選取不懂的字、片語或句子，按「＋ 入庫」；點底線可加備註或看詳解。入庫的標示：黃底＝單字（與核心單字同色）、紫色實線＝片語、綠色點線＝句子。再按左上角按鈕回到播放模式。' : '💡 點句子會播放該句音檔（預設播完該句就暫停；按「繼續」或 空白鍵 往下聽，← → 倒轉／快轉 4 秒，↑ ↓ 重播本句／上一句／下一句；播放列的「單句／連播」可切換）。要標註入庫，請先按上方的 ✏️ 按鈕切換到標註模式。';
  const enBlock = `<p id="passage-text" class="${cur.mk ? 'annot ' : ''}${tmOk(x) ? '' : 'whitespace-pre-line '}leading-relaxed text-slate-700 dark:text-slate-300 font-sans">${passageHtml(x)}</p>
      <p class="mt-3 text-[0.6875rem] text-slate-400">${hintTxt}</p>`;
  const zhBlock = top => `<div class="${top ? 'mt-4 pt-4 border-t border-slate-200 dark:border-slate-800' : ''}">
      <p class="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">全文繁體中文翻譯</p>
      <p id="zh-text" class="whitespace-pre-line leading-relaxed text-sm text-slate-600 dark:text-slate-400">${zhHtml(x)}</p>
    </div>`;
  if (txMode === 'en') h += enBlock;
  else if (txMode === 'zh') h += zhBlock(false);
  else if (txMode === 'pair') {
    const pr = pairHtml(x);
    h += pr
      ? `<div id="pair-text"${cur.mk ? ' class="annot"' : ''}>${pr}</div><p class="mt-4 text-[0.6875rem] text-slate-400">${cur.mk ? '✏️ 標註模式（中英對照）：在英文句子上選取不懂的字、片語或句子，按「＋ 入庫」；中文句子不能標註。點底線可加備註或看詳解。入庫的標示：黃底＝單字（與核心單字同色）、紫色實線＝片語、綠色點線＝句子。再按左上角按鈕回到播放模式。' : '💡 中英對照：點英文或中文句子都會播放該句（預設播完就暫停，空白鍵繼續），播放時兩句一起亮並自動捲動追蹤。要標註入庫，請按上方的 ✏️ 按鈕。'}</p>`
      : enBlock + (x.zh ? zhBlock(true) : '') + `<p class="mt-3 text-[0.6875rem] text-amber-600 dark:text-amber-400">這篇還沒有對時（timing）資料，所以中英對照暫以上下並列顯示，無法逐句追蹤。</p>`;
  } // 兩個都關＝收合：只留播放列，不另外放提示區塊
  h += `<div id="sp-fin"></div></section>`; // 整篇播完後出現「播下一篇」（ux.js 的 uxFinDraw）

  // 本篇文章／詳解延伸／隨堂測驗／語音練習：點了開便利貼視窗
  h += dayBtnsHtml(x, r);
  h += `<button onclick="backHome()" class="nv nv-2 nv-end">← 返回 W${x.week} 選擇其他天</button>`; // 只有手機顯示，接在綜合測驗後面

  // 我的常用句
  h += mySection(x);
  main.innerHTML = h + dayToolsHtml();
  dpBarsPaint();
  dnAfterDay();
}

function renderBook() {
  const ks = Object.keys(S.saved);
  const V = []; let q = '', vn = 0; // vn：實際顯示出來的生詞收藏數（入庫已被刪掉的收藏不算）
  
  ks.forEach(k => {
    const [type, id, ...rest] = k.split(':'), idx = rest.join(':');
    const x = type === 'm' && typeof dnArt === 'function' ? dnArt(id) : DATA.find(d => idOf(d) === id);
    if (!x) return;
    const rm = `<button onclick="toggleSave('${k}')" class="text-xs text-rose-500 hover:underline">移除</button>`;
    
    if (type === 'm') { // 入庫卡片的收藏（m:文章id:入庫id）：資料取自入庫項目與已寫回的詳解
      const m = typeof dnMarks === 'function' ? dnMarks().find(o => o.id === idx && o.qid === id) : null; if (!m) return;
      const e = typeof dnFindExtraAny === 'function' ? dnFindExtraAny(x, m.text) : null; vn++;
      V.push([m.text, `<div class="${card} p-4 flex justify-between items-start">
        <div>
          <div class="flex items-center gap-2">
            <button class="bk-word" onclick="bkGo('m','${k}')">${esc(m.text)}</button>
            <span class="text-xs text-slate-400">${e ? esc(e.pos || '') + ' ' + esc(e.ipa || '') : ''}</span>
            <button onclick="vplay('${m.qid}', this.dataset.w, '', this.dataset.w)" data-w="${esc(m.text)}" data-vq="${m.qid}" data-vw="${esc(m.text)}" class="text-sm">🔊</button>
          </div>
          <p class="text-sm font-medium mt-1">${e && e.zh ? esc(e.zh) : '<span class="text-slate-400">尚無詳解</span>'}</p>
          ${e && e.en ? `<p class="text-xs text-slate-500 mt-1">${esc(e.en)}</p>` : ''}
        </div>
        ${rm}
      </div>`]);
    } else if (type === 'v') {
      const w = x.vocab[idx]; if (!w) return; vn++;
      V.push([w.word, `<div class="${card} p-4 flex justify-between items-start">
        <div>
          <div class="flex items-center gap-2">
            <button class="bk-word" onclick="bkGo('v','${k}')">${esc(w.word)}</button>
            <span class="text-xs text-slate-400">${esc(w.pos)} ${esc(w.ipa)}</span>
            <button onclick="vplay('${idOf(x)}', this.dataset.w, '', this.dataset.w)" data-w="${esc(w.word)}" data-vq="${idOf(x)}" data-vi="${idx}" class="text-sm">🔊</button>
          </div>
          <p class="text-sm font-medium mt-1">${esc(w.zh)}</p>
          <p class="text-xs text-slate-500 mt-1">搭配詞：${esc(w.col)}</p>
        </div>
        ${rm}
      </div>`]);
    } else {
      const z = x.questions[idx]; if (!z) return;
      q += `<div class="${card} p-4">
        <div class="flex justify-between items-center mb-2">
          <span class="text-xs text-indigo-500 font-medium">${d8n(x) ? wdLab(x) : `Week ${x.week} Day ${x.day}`} · ${esc(thName(x))}</span>
          ${rm}
        </div>
        <p class="font-medium text-sm my-1">${esc(z.q)}</p>
        <p class="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">正解 (${L[z.ans]}): ${esc(z.opts[z.ans])}</p>
        <p class="text-xs text-slate-500 mt-1">${esc((z.why || [])[z.ans] || '')}</p>
      </div>`;
    }
  });

  // 生詞本裡「打字加入」的新單字（newwords 的項目帶 bk:1）
  (typeof nwList === 'function' ? nwList().filter(n => n.bk) : []).forEach(n => {
    const h = typeof nwEntry === 'function' ? nwEntry(n) : null, e = h && h.e; vn++;
    V.push([n.text, `<div class="${card} p-4 flex justify-between items-start">
      <div><div class="flex items-center gap-2"><button class="bk-word" onclick="bkGo('n','${n.id}')">${esc(n.text)}</button>
        <button onclick="vplay('', this.dataset.w, '', this.dataset.w)" data-w="${esc(n.text)}" class="text-sm">🔊</button></div>
        <p class="text-sm font-medium mt-1">${e && e.zh ? esc(e.zh) : '<span class="text-slate-400">待 AI 補充</span>'}</p></div>
      <button onclick="nwDel('${n.id}')" class="text-xs text-rose-500 hover:underline">移除</button></div>`]);
  });
  V.sort((a, b) => a[0].localeCompare(b[0], 'en', { sensitivity: 'base' }));
  const letters = [...new Set(V.map(o => bkLetter(o[0])))].sort();
  if (BKF.l && !letters.includes(BKF.l)) BKF.l = '';
  const chip = (l, t) => `<button class="bk-chip" data-l="${l}" onclick="bkPick('${l}')">${t}</button>`;

  const sn = bkSents();
  let pop = document.getElementById('bk-pop');
  if (!pop) {
    pop = document.createElement('div'); pop.id = 'bk-pop';
    pop.onclick = ev => { if (ev.target === pop) closeBook(); }; // 點視窗外面也可關閉
    document.body.appendChild(pop);
  }
  const top = pop.firstElementChild ? pop.firstElementChild.scrollTop : BKTOP;
  pop.innerHTML = `<div class="bk-note" role="dialog" aria-label="生詞本、例句本與錯題本"><div class="bk-wrap">
    <div class="flex items-center justify-between gap-3 mb-3">
      <h2 class="text-xl md:text-2xl font-bold">${{ w: '生詞本', s: '例句本', q: '錯題本' }[BKF.tab]}</h2>
      <button class="bk-close" onclick="closeBook()" aria-label="關閉" title="關閉">✕</button>
    </div>
    <div class="bk-tabs" role="tablist">
      <button role="tab" aria-selected="${BKF.tab === 'w'}" onclick="bkTab('w')"><span class="bk-ic">📖 </span>生詞本 ${vn}</button>
      <button role="tab" aria-selected="${BKF.tab === 's'}" onclick="bkTab('s')"><span class="bk-ic">💬 </span>例句本 ${sn.length}</button>
      <button role="tab" aria-selected="${BKF.tab === 'q'}" onclick="bkTab('q')"><span class="bk-ic">🎯 </span>錯題本 ${ks.filter(k=>k.startsWith('q:')).length}</button>
    </div>
    <div ${BKF.tab === 'w' ? '' : 'hidden'}>
    <input id="bk-q" class="bk-input" value="${esc(BKF.q)}" oninput="BKF.q=this.value;bkFilter()" placeholder="搜尋生詞，或打字加入新單字" autocomplete="off" autocapitalize="off">
    <div class="bk-chips">${chip('', '全部')}${letters.map(l => chip(l, l)).join('')}</div>
    <div id="bk-add" hidden><button class="bk-addbtn" onclick="bkAdd()"></button></div>
        <div class="space-y-3">${V.map(o => o[1].replace('<div ', `<div data-bk="${esc(o[0].toLowerCase())}" data-l="${bkLetter(o[0])}" `)).join('') || '<p class="text-xs text-slate-400">目前沒有收藏任何生詞。</p>'}</div>
    </div>
    <div ${BKF.tab === 's' ? '' : 'hidden'}>
    ${sn.length ? `<input id="bk-sq" class="bk-input mb-3" value="${esc(BKF.sq)}" oninput="BKF.sq=this.value;bkSentFilter()" placeholder="搜尋例句（英文、中文或單字）" autocomplete="off" autocapitalize="off">` : ''}
    <div class="space-y-3">${sn.map(bkSentCard).join('') || '<p class="text-sm text-slate-500">還沒有收藏例句。在單字詳解頁圈選例句，按「☆ 收藏例句」就會放進來。</p>'}</div>
    <p id="bk-snone" class="text-sm text-slate-500" hidden>找不到符合的例句。</p>
    </div>
    <div ${BKF.tab === 'q' ? '' : 'hidden'} class="space-y-3">${q || '<p class="text-xs text-slate-400">目前沒有收藏任何錯題。</p>'}</div>
    </div></div>`;
  pop.firstElementChild.scrollTop = top;
  bkFilter(); bkSentFilter();
}
/* ----- 例句本：S.sents（在詳解頁圈選收藏，見 notes.js 的 snPick／snToggle），新收的在最上面 ----- */
const bkSents = () => Object.entries(S.sents || {}).sort((a, b) => (b[1].t || 0) - (a[1].t || 0));
function bkSentHi(o) { // 圈選的那幾個字標黃底；圈整句就標這個單字本身
  if (!o.hi) return dnHiCtx(o.en, o.w);
  const i = o.en.toLowerCase().indexOf(o.hi.toLowerCase()); if (i < 0) return esc(o.en);
  return esc(o.en.slice(0, i)) + `<b class="bg-amber-100 dark:bg-amber-400/20 rounded">${esc(o.en.slice(i, i + o.hi.length))}</b>` + esc(o.en.slice(i + o.hi.length));
}
const bkSentCard = ([k, o]) => `<div class="${card} p-4" data-sk="${esc((o.en + ' ' + o.zh + ' ' + o.w).toLowerCase())}">
      <div class="flex items-start gap-2"><button onclick="vplay('', this.dataset.t, '${/^\w*$/.test(o.suf || '') ? o.suf || '' : ''}', this.dataset.w)" data-t="${esc(o.a || o.en)}" data-w="${esc(o.en)}" class="text-sm shrink-0" aria-label="發音">🔊</button>
        <div class="flex-1 min-w-0"><p class="bk-sent">${bkSentHi(o)}</p>${o.zh ? `<p class="text-sm text-slate-500 mt-1">${esc(o.zh)}</p>` : ''}</div></div>
      <div class="flex items-center justify-between gap-3 mt-2"><button onclick="bkGo('s','${k}')" class="text-xs text-left underline cursor-pointer text-slate-500">${esc(o.w.length > 40 ? o.w.slice(0, 40) + '…' : o.w)} 的詳解 ›</button><button onclick="bkSentDel('${k}')" class="text-xs text-rose-500 hover:underline shrink-0">移除</button></div>
    </div>`;
function bkSentDel(k) { if (S.sents) delete S.sents[k]; save(); render(); if (cur.view === 'detail') snMark(); }
function bkSentFilter() {
  const q = BKF.sq.trim().toLowerCase(), L = [...document.querySelectorAll('#bk-pop [data-sk]')]; let n = 0;
  L.forEach(el => { const ok = !q || el.dataset.sk.includes(q); el.style.display = ok ? '' : 'none'; if (ok) n++; });
  const e = document.getElementById('bk-snone'); if (e) e.hidden = !L.length || n > 0;
}

/* ----- 生詞本：搜尋、A–Z 分類、打字加入 ----- */
const BKF = { q: '', sq: '', l: '', tab: 'w' }; // tab：w 生詞本｜s 例句本｜q 錯題本
var BKTOP = 0; // 點單字離開視窗前的捲動位置
function bkTab(t) { BKF.tab = t; renderBook(); document.querySelector('#bk-pop .bk-note').scrollTop = 0; }
/* 點單字 → 該單字詳解；詳解頁按「返回」回到生詞本（返回堆疊那一筆記 bk:1，up() 看到就重開視窗） */
function bkGo(type, key) {
  let open = null;
  if (type === 's') {
    const o = (S.sents || {})[key]; if (o && dnArt(o.q)) open = () => dnOpenExtra(o.q, o.w);
  } else if (type === 'n') {
    const n = nwList().find(o => o.id === key), h = n && nwEntry(n);
    if (h) open = () => dnOpenExtra(idOf(h.a), h.e.text || h.e.word);
  } else {
    const [, id, ...rest] = key.split(':'), idx = rest.join(':');
    if (type === 'm') { const m = dnMarks().find(o => o.id === idx && o.qid === id); if (m) open = () => dnOpenExtra(m.qid, m.text); }
    else { const x = DATA.find(d => idOf(d) === id); if (x) open = () => { cur.w = x.week; cur.d = x.day; dnOpenVocab(+idx); }; }
  }
  if (!open) { dnToast('這個字還沒有詳解（待 AI 補充）'); return; }
  const pop = document.getElementById('bk-pop'), depth = (cur.stk || []).length;
  BKTOP = pop.firstElementChild.scrollTop; BKOPEN = false; pop.remove();
  if (!SEC) SEC = 'learn';
  open();
  if ((cur.stk || []).length > depth) cur.stk[cur.stk.length - 1].bk = 1;
  else { BKOPEN = true; renderBook(); }
}
var BKOPEN = false;
const bkLetter = w => /^[a-z]/i.test(w) ? w[0].toUpperCase() : '#';
function bkPick(l) { BKF.l = l; bkFilter(); }
function bkFilter() {
  const q = BKF.q.trim().toLowerCase(); let exact = false;
  document.querySelectorAll('#bk-pop [data-bk]').forEach(el => {
    if (el.dataset.bk === q) exact = true;
    el.style.display = (!q || el.dataset.bk.includes(q)) && (!BKF.l || el.dataset.l === BKF.l) ? '' : 'none';
  });
  document.querySelectorAll('#bk-pop .bk-chip').forEach(c => c.setAttribute('aria-pressed', c.dataset.l === BKF.l));
  const add = document.getElementById('bk-add'); if (!add) return;
  add.hidden = !(q && !exact && /[a-z]/.test(q) && !/[\u4e00-\u9fff]/.test(q));
  add.firstElementChild.textContent = `＋ 加入新單字「${BKF.q.trim()}」`;
}
function bkAdd() {
  const t = BKF.q.trim(); if (!t || typeof nwAdd !== 'function') return;
  const find = () => nwList().find(n => dnKey(n.text) === dnKey(t));
  const at = cur.view + cur.w + cur.d;
  if (!find()) { DN.nwDraft = { w: t, n: '', p: 0 }; nwAdd(); }
  if (cur.view + cur.w + cur.d !== at) { closeBook(); return; } // 選了「進去學習」：關掉視窗
  const n = find(); if (n) { n.bk = 1; n.updated = n.t = Date.now(); nwSave(); BKF.l = ''; render(); }
}
function closeBook() {
  BKOPEN = false; BKTOP = 0; BKF.q = ''; BKF.sq = ''; BKF.l = '';
  const pop = document.getElementById('bk-pop'); if (pop) pop.remove();
}

function defOpen(x, r) { // 預設：英文文稿展開；中文文稿、核心單字、隨堂測驗收合
  const done = !!(r && r.done);
  return { en: true, zh: false };
}
function speakPhrase(i) { // 句型發音：優先播 mp3（audio/daily/vocab/{句型slug}.mp3，與詳解同一套 vplay），沒有 mp3 就語音合成（省略號不念）
  const x = find(cur.w, cur.d), p = x && x.presentation_phrases && x.presentation_phrases[i];
  if (!p) return;
  const t = String(p.phrase).replace(/\.{2,}|…/g, ' ').replace(/\s+/g, ' ').trim();
  if (typeof vplay === 'function') vplay(idOf(x), t, '', t); else speak(t);
}
function toggleSec(k) { cur[k + 'Open'] = !cur[k + 'Open']; render(); } // k = 'vocab' | 'phrases' | 'quiz' | 'my'
function toggleHl() { cur.hl = cur.hl === false; cur.hlAuto = false; if (cur.hl) { const m = textModeOf(find(cur.w, cur.d)).raw; if (m === '' || m === 'zh') { cur.enOpen = true; cur.zhOpen = false; cur.pair = false; } } render(); } // 標示單字要看得到英文：對照／英文本來就有英文，收合或純中文則切到英文
const tmOk = x => { const s = tmInfo(x).state; return s === 'ok' || s === 'partial'; }; // timing 異常（含與目前文稿的切句不符）時一律當作沒有 timing：不高亮、不報錯
(function () { const st = document.createElement('style'); st.textContent = '.zhead{font-weight:600}#zh-text .zsent,#pair-text .zsent{cursor:pointer;border-radius:3px}#zh-text .zsent.active,#pair-text .zsent.active{background:rgba(250,204,21,.35)}#pair-text.annot .zsent{cursor:default;-webkit-user-select:none;user-select:none}'; document.head.appendChild(st); })();
function zhAlign(A, B) { /* 句子對齊（Gale–Church 作法 ＋ 錨點）：A＝英文每句 {len 字數, tok 英文詞集合, lab 是否以「Name:」講者標籤開頭, q 是否以問號結尾}、B＝中文每句 {len, tok 中文裡出現的英數詞, lab, q}
   → 每句中文對應的英文句範圍 {first[], last[]}。動態規劃找「總成本最低」的單調對應：
   ① 每組中文字數應約等於英文字數 × 全文比例；1對1 最常見，合併／拆句要付額外成本
   ② 錨點：中英都出現的數字／品牌名（如 Magic Connect、6418）扣成本，中文有而英文組沒有的加成本；講者標籤（顧客：／Customer:）有無要一致 */
  const m = A.length, n = B.length, S2 = 4, INF = 1e18;
  const sumA = A.reduce((s, v) => s + v.len, 0) || 1, sumB = B.reduce((s, v) => s + v.len, 0), c = sumB / sumA || 0.3;
  const pa = [0], pb = [0]; A.forEach(v => pa.push(pa[pa.length - 1] + v.len)); B.forEach(v => pb.push(pb[pb.length - 1] + v.len));
  const OPS = [[1, 1, .86], [1, 2, .05], [2, 1, .05], [1, 3, .01], [3, 1, .01], [1, 0, .01], [0, 1, .01]]; // [英文句數, 中文句數, 先驗機率]
  const anchor = (i, ni, j, nj) => {
    let s = 0;
    if (ni > i && nj > j) {
      if (A[i].lab === B[j].lab) { if (A[i].lab) s -= 1.5; } else s += 1.5; // 組頭的講者標籤要一致
      if (A[ni - 1].q !== B[nj - 1].q) s += 1.8; // 組尾：疑問句要對疑問句（? ↔ ？）
      const en = new Set(); for (let k = i; k < ni; k++) A[k].tok.forEach(w => en.add(w));
      const zh = new Set(); for (let k = j; k < nj; k++) B[k].tok.forEach(w => zh.add(w));
      zh.forEach(w => { s += en.has(w) ? -1.2 : 0.6; });
    }
    return s;
  };
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(INF)), bk = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(null));
  dp[0][0] = 0;
  for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) {
    if (dp[i][j] >= INF) continue;
    for (const [di, dj, pr] of OPS) {
      const ni = i + di, nj = j + dj; if (ni > m || nj > n) continue;
      const a = pa[ni] - pa[i], b = pb[nj] - pb[j], mu = a * c, v = Math.max(1, mu) * S2;
      const cost = dp[i][j] + 0.5 * (b - mu) * (b - mu) / v + 0.5 * Math.log(v) - Math.log(pr) + anchor(i, ni, j, nj);
      if (cost < dp[ni][nj]) { dp[ni][nj] = cost; bk[ni][nj] = [di, dj]; }
    }
  }
  const first = new Array(n).fill(0), last = new Array(n).fill(0);
  let i = m, j = n;
  while ((i > 0 || j > 0) && bk[i][j]) {
    const [di, dj] = bk[i][j], i0 = i - di, j0 = j - dj;
    for (let k = j0; k < j; k++) { if (di === 0) first[k] = last[k] = Math.max(0, i0 - 1); else { first[k] = i0; last[k] = i - 1; } } // 沒有對應英文的中文句：掛在前一句英文
    i = i0; j = j0;
  }
  return { first, last };
}
function zhPlan(x) { // 中文翻譯：切成句子，並對應到英文 timing 的句子；沒有 timing 或沒有中文句子時回傳 null
  const zh = String(x.zh || '');
  if (!tmOk(x)) return null;
  const toks = zh.match(/[^。！？!?\n]*[。！？!?]+[」』”’）)"']*|[^。！？!?\n]+|\n+/g) || [];
  const si = []; toks.forEach((t, k) => { if (/\S/.test(t)) si.push(k); });
  const n = si.length, tm = x.timing;
  if (!n) return null;
  const p = String(x.passage || ''), cnt = s => s.replace(/\s/g, '').length, enT = tm.map(t => p.slice(t.from, t.to)), zhT = si.map(k => toks[k]);
  /* 標題行（沒有句尾標點的短行，如「3. 摺疊」「結語」「Closing」）不是句子：先排除，只用「正文句子」對齊，標題再依位置掛上去 */
  let hz = zhT.map(s => cnt(s) <= 30 && !/[。！？!?…][」』”’）)"'\]]*\s*$/.test(s));
  let he = enT.map(s => cnt(s) <= 60 && !/[.!?…][)"'”’\]]*\s*$/.test(s.trim()));
  let bc = [], be = []; hz.forEach((h, j) => { if (!h) bc.push(j); }); he.forEach((h, i) => { if (!h) be.push(i); });
  if (!bc.length || !be.length) { hz = hz.map(() => false); he = he.map(() => false); bc = zhT.map((_, j) => j); be = enT.map((_, i) => i); }
  const map = new Array(n).fill(0), map2 = new Array(n).fill(0), hm = new Array(n).fill(false); // map＝對應的第一個英文句、map2＝最後一個；hm＝標題已和英文標題配成一對
  if (bc.length === be.length) bc.forEach((j, k) => { map[j] = map2[j] = be[k]; }); // 正文句數相同：一句對一句
  else { // 句數不同（翻譯合併或拆句）：依每句字數做動態規劃對齊，允許 1對2、2對1、1對3、3對1
    const wd = s => (s.toLowerCase().match(/[a-z][a-z0-9'’-]*|\d+(?:[.,:]\d+)*/g) || []).filter(w => w.length >= 2 || /\d/.test(w));
    const al = zhAlign(
      be.map(i => ({ len: cnt(enT[i]), tok: new Set(wd(enT[i])), lab: /^\s*[A-Z][A-Za-z.'’ -]{0,24}:\s/.test(enT[i]), q: /[?？][)"'”’」』）]*\s*$/.test(enT[i]) })),
      bc.map(j => ({ len: cnt(zhT[j]), tok: new Set(wd(zhT[j])), lab: /^\s*[^\s。！？!?：:]{1,12}[：:]/.test(zhT[j]), q: /[?？][)"'”’」』）]*\s*$/.test(zhT[j]) })));
    bc.forEach((j, k) => { map[j] = be[al.first[k]]; map2[j] = be[al.last[k]]; });
  }
  let ts = n; while (ts > 0 && hz[ts - 1]) ts--; // 結尾那一串標題（如 Sincerely, ／署名／部門）的起點
  for (let j = 0; j < n; j++) { // 標題：掛到「下一個正文中文句」所在的英文句；英文緊接在前面若也有標題（如 Closing、Dear …,）就由近到遠一對一配起來
    if (!hz[j]) continue;
    if (j >= ts) { // 結尾的標題：和「最後一句正文英文」之後的英文標題依序配對，配不到的掛在最後一句
      const lb = bc.length ? bc[bc.length - 1] : 0, lastE = map2[lb], ea = [];
      for (let i = lastE + 1; i < tm.length && he[i]; i++) ea.push(i);
      const r = j - ts; if (r < ea.length) { map[j] = map2[j] = ea[r]; hm[j] = true; } else map[j] = map2[j] = lastE;
      continue;
    }
    let k = j + 1; while (k < n && hz[k]) k++;
    const tE = map[k], eh = []; for (let i = tE - 1; i >= 0 && he[i]; i--) eh.push(i);
    const r = k - 1 - j; // 0＝離正文最近的標題
    if (r < eh.length) { map[j] = map2[j] = eh[r]; hm[j] = true; } else map[j] = map2[j] = tE;
  }
  for (let j = 1; j < n; j++) { map[j] = Math.max(map[j], map[j - 1]); map2[j] = Math.max(map2[j], map[j]); } // 保險：對應順序絕不倒退
  return { toks, map, map2, head: hz, hm };
}
function zhHtml(x) { // 中文翻譯：播放時中英文同一句一起亮，點中文句也能跳到該句
  const P = zhPlan(x); if (!P) return esc(String(x.zh || ''));
  const id = idOf(x); let out = '', j = 0;
  P.toks.forEach(t => { if (/\S/.test(t)) { out += `<span class="zsent${P.head[j] ? ' zhead' : ''}" data-z="${tmFirst(x, P.map[j])}" data-z2="${tmLast(x, P.map2[j])}" onclick="spSeek('${id}',${tmFirst(x, P.map[j])})">${esc(t)}</span>`; j++; } else out += esc(t); });
  return out;
}
function passageChunker(x) { // 英文文字 → HTML（逃逸＋依「標示單字」開關標出本篇的核心單字、新增詳解的單字／片語、入庫的單字／片語）
  let re = null; const idx = new Map(), ex = new Map(), fm = new Map(); // fm：變化形 → 原形
   // idx：標示字（小寫字幹）→ 核心單字序號；ex：標示字 → 本篇新增字詞原文（點了開它的詳解）
  if (cur.hl !== false) {
    const esc_ = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), stemOf = w => /\s/.test(w) ? w.replace(/\s+/g, ' ') : w.replace(/e$/i, '');
    const ents = x.vocab.map((v, i) => ({ w: String(v.word || '').trim(), i })).filter(o => o.w)
      .map(o => { const st = stemOf(o.w); return { e: esc_(st).replace(/ /g, '\\s+'), k: st.toLowerCase(), i: o.i }; });
    ents.forEach(o => { if (!idx.has(o.k)) idx.set(o.k, o.i); });
    /* 本篇新增的單字／片語：詳解延伸（extra_vocab）＋ 在這篇入庫的單字／片語（句子不標，句子有「標示入庫」）；核心單字已經有的就不重複 */
    const adds = [];
    if (typeof dnExtraOf === 'function') dnExtraOf(x).forEach(e => { if (e && e.type !== 'sentence') adds.push(e.text || e.word, e.lemma); });
    if (typeof dnMarksOf === 'function') dnMarksOf(idOf(x)).forEach(m => { if (m && m.type !== 'sentence') adds.push(m.text); });
    if (Array.isArray(x.presentation_phrases)) x.presentation_phrases.forEach(p => { const t = String((p && p.phrase) || '').trim(); if (/^[A-Za-z' -]+$/.test(t)) adds.push(t); }); // 常用句型：只收純英文的（含 + … ／ 的句型樣板比對不到，略過）
    if (typeof nwList === 'function') nwList().forEach(n => { if (n && n.type !== 'sentence') adds.push(n.text); }); // 🆕 新單字清單：文章裡有出現就標
    adds.map(w => String(w || '').trim()).filter(w => w && w.length <= 60 && w.split(/\s+/).length <= 6 && /[a-z]/i.test(w)).forEach(w => {
      const st = stemOf(w), k = st.toLowerCase(); if (idx.has(k) || ex.has(k)) return;
      ex.set(k, w); ents.push({ e: esc_(st).replace(/ /g, '\\s+'), k, i: null });
    });
    /* 變化形：原形在庫，文章裡是 left／applied／children 這種「開頭和原形不一樣」的也標，點了開原形；變化形自己也入庫的（ex／idx 已有）不蓋掉，點了開它自己的 */
    if (typeof wfForms === 'function') {
      const own = new Set(ents.map(o => dnKey(o.k)).concat([...ex.values()].map(dnKey), x.vocab.map(v => dnKey(v.word))));
      const put = (f, base, i, sure) => { const k = f.toLowerCase(); if (idx.has(stemOf(k)) || ex.has(stemOf(k)) || own.has(dnKey(k)) || fm.has(k)) return; fm.set(k, { w: base, i, sure }); ents.push({ e: esc_(k) + '(?![a-z])', k, i: null }); };
      if (typeof dnMarksOf === 'function') dnMarksOf(idOf(x)).forEach(m => { if (m && m.form && m.type !== 'sentence' && /^[a-z]+$/i.test(m.form)) put(m.form, m.text, idx.get(stemOf(m.text).toLowerCase()), true); });
      const each = (w, i) => { w = String(w || '').trim(); if (!/^[a-z]{2,}$/i.test(w) || (/^[A-Z]/.test(w) && PN.isName(w))) return; const st = stemOf(w).toLowerCase(), adj = /[^aeiou]y$/i.test(w) && /\badj/i.test(String((i != null ? x.vocab[i] : dnFindExtraAny(x, w) || {}).pos || '')); wfForms(w, adj).forEach(f => { if (!f.startsWith(st)) put(f, w, i, false); }); };
      x.vocab.forEach((v, i) => each(v.word, i)); [...ex.values()].forEach(w => each(w));
    }
    ents.sort((a, b) => b.k.length - a.k.length);
    if (ents.length) re = new RegExp('\\b(' + ents.map(o => o.e).join('|') + ')[a-z]*', 'gi');
  }
  return str => { const t = esc(str); return re ? t.replace(re, (m, g, off) => {
    let k = String(g).toLowerCase().replace(/\s+/g, ' '); const f = fm.get(k);
    if (f) { if (!f.sure && wfSkip(t, off, m)) return m; if (f.i == null) return `<mark class="hl" data-vx="${esc(f.w)}" style="cursor:pointer" title="${esc(f.w)} 的變化形：點一下看 ${esc(f.w)} 的詳解" onclick="hlOpenX(event,this.dataset.vx)">${m}</mark>`; }
    const i = f ? f.i : idx.get(k);
    if (i != null) return `<mark class="hl" data-vi="${i}" style="cursor:pointer" title="點一下看詳解" onclick="hlOpen(event,${i})">${m}</mark>`;
    const w = ex.get(k); if (w == null) return `<mark class="hl">${m}</mark>`;
    return `<mark class="hl" data-vx="${esc(w)}" style="cursor:pointer" title="點一下看詳解" onclick="hlOpenX(event,this.dataset.vx)">${m}</mark>`; }) : t; };
}
function hlOpenX(ev, w) { // 本篇新增（詳解延伸／入庫）的字詞：點一下開它的詳解
  const sel = window.getSelection(); if (sel && !sel.isCollapsed) return;
  if (ev) ev.stopPropagation();
  const x = find(cur.w, cur.d); if (x && typeof dnOpenExtra === 'function') wcOpen(ev, { w });
}
function hlOpen(ev, i) { // 文章裡標示的核心單字：點一下開詳解（播放／標註模式都可以；有選取文字時不開，才不會干擾選字入庫）
  const sel = window.getSelection(); if (sel && !sel.isCollapsed) return;
  if (ev) ev.stopPropagation(); // 不要同時觸發「點句子播放」（標註模式由 notes.js 的委派處理，點標示字同樣開詳解）
  if (typeof dnOpenVocab === 'function') wcOpen(ev, { i }); // 先看小卡片（ux.js），卡片裡再開完整詳解
}
function passageHtml(x) { // 英文文稿：核心單字標示 + 依 timing 切成可點擊、可高亮的句子
  const chunk = passageChunker(x), tm = tmOf(x), p = x.passage;
  if (!tmOk(x)) return chunk(p);
  let out = '', pos = 0;
  tm.forEach((t, i) => {
    out += chunk(p.slice(pos, t.from)) + `<span class="tsent${i && /\n\s*\n/.test(p.slice(pos, t.from)) ? ' tp' : ''}${t.k ? ' tc' : ''}" data-i="${i}" onclick="spSeek('${idOf(x)}',${i})">${chunk(p.slice(t.from, t.to))}</span>`;
    pos = t.to;
  });
  return out + chunk(p.slice(pos));
}

function pairHtml(x) { // 中英對照：一句英文、下面接對應的中文；每句都能點（跳播）、播放時一起亮並被追蹤。沒有 timing／中文時回傳 null
  const P = zhPlan(x); if (!P) return null;
  const id = idOf(x), chunk = passageChunker(x), tm = x.timing, p = String(x.passage || '');
  const above = tm.map(() => []), under = tm.map(() => []); let j = 0;
  P.toks.forEach(t => { if (/\S/.test(t)) { const g = { s: t.trim(), z: P.map[j], z2: P.map2[j], h: P.head[j] }; (g.h && !P.hm[j] ? above[g.z] : under[g.z2]).push(g); j++; } });
  const sp = g => `<span class="zsent${g.h ? ' zhead' : ''}" data-z="${tmFirst(x, g.z)}" data-z2="${tmLast(x, g.z2)}" onclick="spSeek('${id}',${tmFirst(x, g.z)})">${esc(g.s)}</span>`;
  const ct = tmOf(x), seg = (i, en) => { // 英文：長句分段時，一小段一行；中文照舊放在整句下面
    const one = (n, h, c) => `<span class="tsent${c ? ' tc' : ''}" data-i="${n}" onclick="spSeek('${id}',${n})">${h}</span>`, a = tmFirst(x, i), b = tmLast(x, i); if (a === b) return one(a, chunk(en), 0);
    let o = ''; for (let n = a; n <= b; n++) o += one(n, chunk(p.slice(ct[n].from, ct[n].to)), 1); return o;
  };
  let out = '', pos = 0;
  tm.forEach((t, i) => {
    const gap = p.slice(pos, t.from); pos = t.to;
    const en = p.slice(t.from, t.to).trim();
    const hd = above[i].map(g => `<p class="text-sm leading-relaxed text-slate-700 dark:text-slate-300">${sp(g)}</p>`).join('');
    const zh = under[i].map(sp).join(' ');
    out += `<div class="pair-row ${i ? (hd || /\n\s*\n/.test(gap) ? 'mt-5' : 'mt-3') : ''}" data-i="${i}">${hd}<p class="whitespace-pre-line leading-relaxed text-slate-700 dark:text-slate-300 font-sans${hd ? ' mt-1' : ''}">${seg(i, en)}</p>${zh ? `<p class="mt-0.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">${zh}</p>` : ''}</div>`;
  });
  return out;
}
/* 文稿顯示模式：'en' 英文 / 'zh' 中文 / 'pair' 中英對照 / '' 收合。沿用 cur.enOpen、cur.zhOpen（兩個都開＝對照），另加 cur.pair。
   標註模式（✏️）在「英文」與「中英對照」都能標（對照時只標英文句，中文句不能選）；raw 是你選的、eff 是實際顯示的，現在兩者相同 */
function textModeOf(x) {
  const d = defOpen(x, x && S.ans[idOf(x)]);
  const en = cur.enOpen !== undefined ? cur.enOpen : d.en, zh = cur.zhOpen !== undefined ? cur.zhOpen : d.zh;
  const raw = cur.pair || (en && zh) ? 'pair' : en ? 'en' : zh ? 'zh' : '';
  return { raw, eff: raw };
}
let TXPREF = (() => { try { const o = JSON.parse(localStorage.getItem('dailytxmode') || 'null'); if (o && typeof o === 'object') return { enOpen: !!o.enOpen, zhOpen: !!o.zhOpen, pair: !!o.pair }; } catch (e) {} return null; })(); // 文稿顯示偏好（英文／中文／對照／收合）：換篇、換週、重新整理後都沿用（存在這台裝置的 localStorage，鍵名 dailytxmode）
function txPrefSave() { const m = textModeOf(find(cur.w, cur.d)).raw; TXPREF = { enOpen: m === 'en' || m === 'pair', zhOpen: m === 'zh' || m === 'pair', pair: m === 'pair' }; try { localStorage.setItem('dailytxmode', JSON.stringify(TXPREF)); } catch (e) {} }
function toggleText(k) { // 「英文」「中文」各自開關：兩個都開＝對照、兩個都關＝收合
  const m = textModeOf(find(cur.w, cur.d)).raw;
  const en = (m === 'en' || m === 'pair') !== (k === 'en'), zh = (m === 'zh' || m === 'pair') !== (k === 'zh');
  cur.enOpen = en; cur.zhOpen = zh; cur.pair = en && zh;
  txPrefSave();
  render();
}
/* ===== 新增文章：產生檔名與給 AI 的提示詞 ===== */
const cefrOf = s => s < 575 ? 'A2+' : s < 625 ? 'B1' : s < 675 ? 'B1+' : s < 775 ? 'B2' : s < 825 ? 'B2+' : 'C1';
const clampSc = v => Math.max(400, Math.min(990, Math.round(v / 5) * 5));
/* 專案文章放在哪一本：每個專案佔一個「週次」（檔案編號 w{週次}d8-{第幾篇}），新專案一律用還沒用過的週次，不會和現有文章撞號（_trash 裡刪掉的也避開） */
let GCP = ''; // 這次開啟頁面後剛複製過提示詞的那一篇（不用提醒「已複製過」）
const genOpen = (w, d) => !DATA.some(x => x.week == w && x.day == d); // 還沒合併進 daily.json
function genNewWeek() { return Math.max(...PROJ_VOLS.flatMap(v => v.list.map(a => a[0])), ...DATA.concat(trItems()).filter(x => x.day >= 8).map(x => Number(x.week))) + 1; }
function genNextDay(w) { return Math.max(7, ...DATA.concat(trItems()).filter(x => x.week == w && x.day >= 8).map(x => Number(x.day))) + 1; }
function genBook(w, d) { // → null（Toeic Daily）或 { id, name, code, no, isNew 新專案, listed 內建專案 }
  if (d <= CORE_DAYS) return null;
  const has = projListed(w) || !!PROJ_MAP[w], g = (S.gen || {})[idOf({ week: w, day: 8 })] || {}, V = projVols();
  if (has) { const p = projOf(w), v = V.find(a => a.id === p.vol) || {}; return { id: p.vol, name: v.name || '', code: p.code, no: p.no, isNew: false, listed: projListed(w) }; }
  const v = V.find(a => a.id === g.book) || V[0];
  const wait = Object.keys(S.gen || {}).map(k => [/^w(\d+)d8-1$/.exec(k), S.gen[k]]).filter(([m, q]) => m && +m[1] < w && q.cp && q.book === v.id && !projListed(m[1]) && !PROJ_MAP[m[1]]).length; // 前面還有幾個已複製提示詞、還沒合併的新專案
  return { id: v.id, name: v.name, code: v.code, no: projNext(v.id) + wait, isNew: true, listed: false };
}
const genLab = (w, d) => { const b = genBook(w, d); return b ? `${b.code}${b.no}-${d - 7}` : `W${w} · D${d}`; };
function openGenBook(id) { // 選本：Toeic Daily＝下一個空的日期；其他本＝新專案第 1 篇（要加進現有專案就在頁面上點專案）
  if (id === 'daily') { const n = nextEmpty(); openGen(n.w, n.d); return; }
  S.gen = S.gen || {}; let w = genNewWeek(); while ((S.gen[`w${w}d8-1`] || {}).cp && S.gen[`w${w}d8-1`].book !== id) w++; // 別本已複製提示詞、還沒合併的編號不要搶
  const k = idOf({ week: w, day: 8 }); (S.gen[k] = S.gen[k] || {}).book = id; save(); openGen(w, 8);
}
function genSkip() { // 目前編號已給另一篇用掉（還沒合併）→ 換下一個
  const b = genBook(cur.w, cur.d); if (!b) return;
  if (!b.isNew) { openGen(cur.w, cur.d + 1); return; }
  let w = cur.w + 1; while ((S.gen[`w${w}d8-1`] || {}).cp) w++;
  const k = idOf({ week: w, day: 8 }); (S.gen[k] = S.gen[k] || {}).book = b.id; save(); openGen(w, 8);
}
function genCopy(b) { GCP = genG().id; genSet('cp', Date.now()); const k = genBook(cur.w, cur.d); if (k && k.isNew && cur.d === 8) genSet('book', k.id); copyEl('gen-prompt', b); }
const genBookJson = b => JSON.stringify({ id: b.id, name: b.name, code: b.code, no: b.no });
const genBaseLine = (w, d) => d > CORE_DAYS ? `；這是專案文章，請照填 week: ${w}、day: ${d}` : '';
const genBookLine = (w, d) => { const b = genBook(w, d); return b && !b.listed ? [`・book：${genBookJson(b)}（請在輸出 JSON 的 "project" 後面加 "book" 欄位，整個物件逐字照抄；網頁靠它分類，不可省略或改寫）`] : []; };
function genBookSec(w, d) {
  const b = genBook(w, d), id = idOf({ week: w, day: d }), on = 'bg-indigo-600 text-white', off = 'bg-slate-100 dark:bg-slate-800', q = (S.gen || {})[id] || {};
  const ws = b ? [...new Set(DATA.filter(x => volOf(x) === b.id).sort(volCmp).map(x => x.week))] : [];
  return `<section class="${card} p-4 md:p-6 mb-5">
    <h3 class="font-bold mb-3">⓪ 放在哪一本</h3>
    <div class="flex flex-wrap gap-2 mb-3">${volList().map(v => `<button onclick="openGenBook('${v.id}')" class="${btn} ${v.id === (b ? b.id : 'daily') ? on : off}">📘 ${esc(v.name)}</button>`).join('')}</div>
    ${b ? `<p class="text-xs text-slate-500 mb-2">要開新專案，還是加進現有的專案？</p><div class="flex flex-wrap gap-2 mb-3"><button onclick="openGenBook('${b.id}')" class="${btn} !py-1.5 text-xs ${b.isNew ? on : off}">＋ 新專案</button>${ws.map(k => `<button onclick="openGen(${k},${genNextDay(k)})" class="${btn} !py-1.5 text-xs ${!b.isNew && k == w ? on : off}">${projOf(k).code}${projOf(k).no} ${esc(projName(DATA.find(x => x.week == k && x.day >= 8)))}</button>`).join('')}</div>` : ''}
    <p class="text-sm">網頁上顯示 <b>${genLab(w, d)}</b>，檔案編號是 <b>${id}</b>（自動產生，不用自己取名）。</p>
    ${q.cp && GCP !== id && genOpen(w, d) ? `<div class="mt-3 rounded-lg p-3 text-xs bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">${id} 在 ${new Date(q.cp).toLocaleString('zh-TW', { hour12: false })} 複製過提示詞，但還沒合併。如果現在要做的是<b>另一篇</b>，請換編號，才不會互相覆蓋。${b ? `<button onclick="genSkip()" class="underline ml-1 cursor-pointer">換下一個編號</button>` : ''}</div>` : ''}
  </section>`;
}
function openGen(w, d) { GCP = ''; SEC = 'maint'; cur = { w, d, nw: w, view: 'gen' }; push(); render(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
function genRefs(w, d) { // 同週最近一篇較早／較晚、已存在的文章
  let prev = null, next = null;
  for (let k = d - 1; k >= 1 && !prev; k--) { const x = find(w, k); if (x && x.level) prev = x; }
  for (let k = d + 1; k <= CORE_DAYS && !next; k++) { const x = find(w, k); if (x && x.level) next = x; }
  return { prev, next };
}
function genEff(w, d) { // 該篇的有效分數：已建置者用實際分數 → 已手動設定者 → 否則用建議值
  const x = find(w, d); if (x && x.level) return x.level.score;
  const g = S.gen && S.gen[idOf({ week: w, day: d })]; if (g && g.score != null) return g.score;
  return genSuggest(w, d).score;
}
function genSuggest(w, d) {
  if (d > CORE_DAYS) { const y = DATA.filter(x => x.week == w && x.day > CORE_DAYS && x.level).sort((a, b) => b.day - a.day)[0]; return { score: y ? y.level.score : 650, kind: 'proj' }; } // 專案彼此無關：沿用同專案最後一篇的分數 // W2 以後：上一週同一天 + 25；W1 沒有上週：從 600 起、同週逐日上升（D7 約 +100，且至少比前一篇高 10）
  if (w > 1) return { score: clampSc(genEff(w - 1, d) + 25), kind: 'week' };
  const f = 600 + Math.round((Math.min(d, CORE_DAYS) - 1) * 100 / 6 / 10) * 10, { prev } = genRefs(w, d);
  const min = prev ? prev.level.score + 10 * (d - prev.day) : 0;
  return { score: clampSc(Math.max(f, min)), kind: 'day', raised: min > f };
}
function genLater(w, d) { // 較晚的週、同一天已建置的最近一篇
  const mx = Math.max(4, ...DATA.map(x => x.week));
  for (let k = w + 1; k <= mx; k++) { const x = find(k, d); if (x && x.level) return x; }
  return null;
}
function genG() {
  const id = idOf({ week: cur.w, day: cur.d }), g = (S.gen && S.gen[id]) || {}, sug = genSuggest(cur.w, cur.d);
  return { id, sug, score: g.score != null ? g.score : sug.score, manual: g.score != null && g.score !== sug.score, type: g.type || (cur.d > CORE_DAYS ? 'text' : 'auto'), note: g.note || '', tag: g.tag || '', project: g.project != null ? g.project : weekProject(cur.w, cur.d) };
}
function weekProject(w, d) { // 同一週的 D8 是同一個專案：新增第 2、3 篇時，預設帶入這週已經在用的專案名
  if (d <= CORE_DAYS) return '';
  const y = DATA.filter(a => a.week == w && a.day > CORE_DAYS && String(a.project || '').trim()).sort((a, b) => a.day - b.day)[0];
  return y ? String(y.project).trim() : '';
}
function genSet(k, v) {
  S.gen = S.gen || {}; const g = S.gen[idOf({ week: cur.w, day: cur.d })] = S.gen[idOf({ week: cur.w, day: cur.d })] || {};
  if (v == null || v === '') delete g[k]; else g[k] = v;
  save();
}
function genStep(n) { genSet('score', clampSc(genG().score + n)); render(); }
function genInput(v) { const n = parseFloat(v); if (isFinite(n)) genSet('score', clampSc(n)); render(); }
function genReset() { genSet('score', null); render(); }
function genType(t) { genSet('type', t === 'auto' && cur.d <= CORE_DAYS ? null : t); render(); } // D8 預設＝按照文本，所以 auto 要明確存起來
function genProj(v) { genSet('project', v.trim() ? v.trim() : null); const el = document.getElementById('gen-prompt'); if (el) el.value = genPrompt(); }
function genTag(v) { genSet('tag', v.trim() ? v.trim() : null); const el = document.getElementById('gen-prompt'); if (el) el.value = genPrompt(); }
function genNote(v) { genSet('note', v.trim() ? v : null); const el = document.getElementById('gen-prompt'); if (el) el.value = genPrompt(); }
function genLen(s) { const t = Math.max(0, Math.min(1, (s - 600) / 250)); return t < 0.34 ? '偏短' : t < 0.67 ? '中等' : '偏長'; }
/* ===== TSL 候選單字：從 tsl.js（依詞頻排名）挑出「還沒收錄」的字，並依本篇難度取不同區段，放進新增文章的提示詞 ===== */
const TSL_POOL = 24;        // 每篇提供幾個候選字（範圍放寬讓 AI 依主題挑；AI 原則上用 2–5 個，與「我的新單字」大約各占一半，其餘留給之後的文章）
const tslNz = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim(); // 自備，不依賴其他函式內的 nz
const TSL_BY_LEVEL = true;  // true＝依難度取區段（分數低取前段＝較常見、分數高取後段＝較少見）；false＝一律取最前面
function tslUsed() { // 已收錄 = 既有文章的 vocab.word 與 extra_vocab.text（含 -s/-es/-d/-ed/-ing 變化形）
  const u = new Set();
  DATA.forEach(x => { (x.vocab || []).forEach(v => u.add(tslNz(v.word))); (x.extra_vocab || []).forEach(v => u.add(tslNz(v.text))); });
  return u;
}
function tslUnused() {
  if (typeof TSL_WORDS === 'undefined') return null; // daily.html 沒載入 tsl.js
  const u = tslUsed();
  const hit = w => [w, w + 's', w + 'es', w + 'd', w + 'ed', w + 'ing', w.replace(/e$/, '') + 'ing', w.replace(/y$/, 'ies'), w.replace(/y$/, 'ied')].some(k => u.has(k));
  const nwx = typeof nwPoolKeys === 'function' ? nwPoolKeys() : new Set(); // 已列為「我的新單字」的字不要再當 TSL 候選字
  return TSL_WORDS.filter(w => !hit(tslNz(w)) && !nwx.has(tslNz(w)));
}
function tslPick(score, d) { // 未收錄的字先挑當天主題的（tsl.js 的 TSL_CAT），約佔 2/3，其餘用通用字（G）；不夠再用別的主題補。各組都依難度取區段：600 分從最常見的取、850 分以上從最少見的取
  const all = tslUnused(); if (!all) return null;
  const t = TSL_BY_LEVEL ? Math.max(0, Math.min(1, (score - 600) / 250)) : 0;
  const cut = (a, n) => { const st = Math.round(t * Math.max(0, a.length - n)); return a.slice(st, st + n); };
  const ix = new Map(TSL_WORDS.map((w, i) => [w, i])), cat = w => typeof TSL_CAT === 'undefined' ? '' : String(TSL_CAT[ix.get(w)] || '');
  const theme = d <= CORE_DAYS ? cut(all.filter(w => cat(w).includes(String(d))), Math.round(TSL_POOL * 2 / 3)) : [];
  const words = theme.slice(), add = a => { cut(a.filter(w => !words.includes(w)), TSL_POOL - words.length).forEach(w => words.push(w)); };
  if (d <= CORE_DAYS) add(all.filter(w => cat(w) === 'G'));
  if (words.length < TSL_POOL) add(all);
  return { words, theme: theme.length, left: all.length };
}
function tslMap() { // 變化形 → TSL 原字（例如 renewed → renew）
  if (typeof TSL_WORDS === 'undefined') return null;
  const m = new Map();
  TSL_WORDS.forEach((w, i) => { const b = tslNz(w); [b, b + 's', b + 'es', b + 'd', b + 'ed', b + 'ing', b.replace(/e$/, '') + 'ing', b.replace(/y$/, 'ies'), b.replace(/y$/, 'ied')].forEach(k => { if (!m.has(k)) m.set(k, { w, r: i + 1 }); }); });
  return m;
}
function tslHits() { // 每篇文章實際收錄了哪些 TSL 單字：[{x, list:[{word, w, r}]}]
  const m = tslMap(); if (!m) return null;
  const out = [];
  [...DATA].sort((a, b) => a.week - b.week || a.day - b.day).forEach(x => {
    const seen = new Set(), list = [];
    [...(x.vocab || []).map(v => v.word), ...(x.extra_vocab || []).map(v => v.text)].forEach(t => {
      const h = m.get(tslNz(t)); if (h && !seen.has(h.w)) { seen.add(h.w); list.push({ word: t, w: h.w, r: h.r }); }
    });
    if (list.length) out.push({ x, list });
  });
  return out;
}
function tslPanel(s) {
  const tp = tslPick(s, cur.d), hs = tslHits();
  if (!tp || !hs) return '<p class="text-[0.6875rem] text-amber-600 mb-2">未載入 tsl.js，提示詞沒有帶入 TSL 候選字（請在 daily.html 加入 &lt;script src="tsl.js"&gt;）。</p>';
  const chip = (t, c) => `<span class="inline-block rounded-full px-2 py-0.5 text-xs ${c}">${t}</span>`;
  const total = hs.reduce((n, h) => n + h.list.length, 0);
  return `<div class="rounded-lg border border-slate-200 dark:border-slate-800 p-3 mb-3 text-xs">
    <p class="font-bold mb-1">本篇候選 TSL 單字（${s} 分${tp.theme ? `；前 ${tp.theme} 個符合當天主題` : ''}）</p>
    <div class="flex flex-wrap gap-1 mb-1">${tp.words.map(w => chip(esc(w), 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300')).join('')}</div>
    <p class="text-slate-500 mb-2">AI 原則上會從這些字用 2–5 個（可視情況增減，與新單字大約各占一半）；合併進 daily.json 後，被挑中的就會出現在下方「已收錄」。TSL 尚未收錄 <b>${tp.left}</b> / ${TSL_WORDS.length} 字。</p>
    <details><summary class="cursor-pointer font-bold">已收錄的 TSL 單字：${total} 個（${hs.length} 篇）</summary>
      <div class="mt-2 space-y-1.5">${hs.map(h => `<div><span class="text-slate-500">w${h.x.week}d${dShow(h.x)}</span> ${h.list.map(i => chip(`${esc(i.word)} <span class="opacity-60">#${i.r}</span>`, 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300')).join(' ')}</div>`).join('')}</div>
    </details></div>`;
}
/* 提示詞自帶的精簡規則（不用再附 daily.json；daily.json 已經太大，AI 聊天放不下）。要改文章規則就改這裡，欄位要符合 json_merge_合併JSON.py 的 Daily.validate */
function genFormat(g, text) {
  const w = cur.w, d = cur.d, b = genBook(w, d), proj = d > CORE_DAYS, sub = !proj && (SUBTOPICS['D' + d] || []).length;
  const pp = text || d === 7;
  const q = v => JSON.stringify(v);
  return ['【JSON 格式】欄位名稱和順序照下面，不要多加其他欄位：', '```json', '{',
    `  "week": ${w}, "day": ${d}, "tag": ${q(g.tag || (d === 7 ? '簡報／提案：主題' : '繁體中文標題，簡短描述情境'))},`,
    ...(g.project ? [`  "project": ${q(g.project)},`] : []), ...(b && !b.listed ? [`  "book": ${genBookJson(b)},`] : []),
    ...(sub ? ['  "subtopic": "子題材",'] : []),
    '  "type": "Reading 或 Listening",',
    `  "level": { "score": ${text ? '分數' : g.score}, "range": "${text ? '低-高' : `${g.score - 50}-${g.score + 50}`}", "cefr": "${text ? '等級' : cefrOf(g.score)}", "why": "繁體中文 1–2 句，說明難度依據" },`,
    '  "passage": "英文正文，段落用 \\n\\n 分隔", "zh": "台灣用語的繁體中文翻譯，段落與 passage 一致",',
    '  "vocab": [ { "word": "invoice", "ipa": "/ˈɪnvɔɪs/", "pos": "n.", "col": "issue an invoice / pay an invoice", "zh": "發票；請款單" } ],',
    `  "questions": [ { "kind": "context", "q": "題目", "opts": ["", "", "", ""], "ans": 0, "why": ["正解：…", "錯誤：…", "錯誤：…", "錯誤：…"] } ]${pp ? ',' : ''}`,
    ...(pp ? ['  "presentation_phrases": [ { "phrase": "英文句型", "meaning": "中文意思", "usage": "使用時機（中文）" } ]'] : []),
    '}', '```', ''];
}
const GEN_QRULES = ['・題數：passage 少於 120 字 4 題；120–250 字 5–6 題；超過 250 字 6–10 題。context（理解題）與 part5（句子填空）約各半，先排完 context 再排 part5。',
  '・題目和選項用英文，固定 4 個選項、只有 1 個正解；ans 是正解位置（0–3），各題要分散。why 剛好 4 句繁體中文，順序同 opts，正解那句以「正解：」開頭，其餘說明為何不對。',
  '・context 考主旨、細節、推論等，干擾項優先用文中出現過但不是答案的資訊。part5 用 ______ 表示一個空格，貼近主題、不看文章也能作答，不可直接把文章句子挖空。'];
function genUsedVocab() { // Toeic Daily 已選過的核心單字（不含其他本；其他本由合併工具比對提醒）
  return [...new Set(DATA.filter(x => x.day <= CORE_DAYS).flatMap(x => (x.vocab || []).map(v => String(v.word || '').trim().toLowerCase())).filter(Boolean))].sort();
}
function genUsedLines(text) {
  const u = genUsedVocab(); if (!u.length) return [];
  return ['【已用過的核心單字】', `・下面 ${u.length} 個字（含它們的變化形）已經當過核心單字，不要再放進 vocab：${u.join(', ')}`,
    ...(text ? [] : ['・但可以在 passage 裡自然用到其中 2–3 個當複習；放不進去就算了，不要硬塞。']), ''];
}
const GEN_OUT = '・只輸出一個合法的 JSON 物件，放在單一 json 程式碼區塊內，區塊外不加文字；不要輸出 timing。字串裡的換行寫 \\n，字串裡的雙引號要寫成 \\"。';
function genPromptText(g) { // 按照文本：passage 由使用者提供，AI 只設計單字詳解、考題、常用句等周邊內容
  const w = cur.w, d = cur.d, pool = SUBTOPICS['D' + d] || [], L = [];
  L.push(`你是 TOEIC 英語教材編輯。請依下面的規則生成一篇教材 ${g.id}，結果會存成 JSON。`, '');
  L.push('【模式：按照文本】',
    '・本篇的英文文本由我提供，附在本提示詞最下方「【我的文本】」之後。',
    '・passage 欄位請「逐字照抄」我的文本（不改寫、不增刪、不潤飾、不更正；段落以 \\n\\n 分隔）。你不需要自己設計文章。',
    '・你只需要針對這份文本產生：tag、level、zh（全文繁體中文翻譯）、vocab（單字詳解）、questions（考題）、presentation_phrases（常用句）。', '');
  L.push('【基本資訊】', `・Week ${w}、Day ${dShow({ week: w, day: d })}（主題：${THEMES[dTh(d)]}）` + genBaseLine(w, d),
    '・type：依文本性質判斷（書面文件、郵件、報告 → Reading；口說稿、對話、廣播 → Listening）');
  if (g.project) L.push(`・project：${g.project}（請在輸出 JSON 的 tag 後面加 "project" 欄位，值固定為此字串）`);
  L.push(...genBookLine(w, d));
  if (g.tag) L.push(`・tag：${g.tag}（輸出 JSON 的 tag 欄位請「逐字照填」此字串，不要自己另取、不要改寫）`);
  L.push('');
  L.push('【難度】已不需要詢問難度；請依文本本身的實際難度評估。', '・level.score 填你評估的多益分數（50 的倍數）、range 為 score ±50；cefr：550 以下 A2+、600 B1、650 B1+、700–750 B2、800 B2+、850 以上 C1。', '');
  L.push('【長度】文本多長就多長，題數依文本字數決定（見考題規則）。', '');
  L.push('【單字詳解 vocab】',
    '・3–6 個（文本較長可取上限），必須實際出現在文本中（原形或僅加 -s/-es/-d/-ed/-ing；片語須與文本寫法完全一致）。',
    '・優先選多益高頻商務字彙，或文本中對學習最有用的字；ipa 用美式音標，col 寫兩個搭配詞、用 / 分隔。',
    '・這是自備文本，不需要套用 TSL 候選字或「我的新單字」，也不要為了塞字而改動文本。', '');
  L.push(...genUsedLines(true));
  L.push('【考題 questions】', ...GEN_QRULES, '');
  L.push('【常用句 presentation_phrases】', '・從這份文本的主題與情境整理 6–8 句實用常用句型（可取自文本，或與文本情境相關的延伸句），每筆含 phrase、meaning、usage。', '');
  if (pool.length) L.push('【子題材】', `・本日（D${d}）可選子題材：${pool.join('、')}`, '・請依文本內容選最接近的一個，填入 "subtopic"（須與清單文字完全一致）。', '');
  if (g.note.trim()) L.push('【補充要求】', g.note.trim(), '');
  L.push(...genFormat(g, true));
  L.push('【輸出】', GEN_OUT, '・輸出前檢查：passage 與我的文本逐字相同；vocab 每個字都在文本裡；每題 opts 和 why 都剛好 4 個；正解位置分散。', '');
  L.push('【我的文本】', '（請把文本貼在這一行下方）');
  return L.join('\n');
}
function genPrompt() {
  if (genG().type === 'text') return genPromptText(genG());
  const g = genG(), w = cur.w, d = cur.d, s = g.score, { prev, next } = genRefs(w, d), c = cefrOf(s);
  const typ = g.type === 'auto' ? '由你依主題自行決定（Reading 或 Listening）' : g.type;
  const L = [];
  L.push(`你是 TOEIC 英語教材編輯。請依下面的規則生成一篇教材 ${g.id}，結果會存成 JSON。`, '');
  L.push('【基本資訊】', `・Week ${w}、Day ${dShow({ week: w, day: d })}（主題：${THEMES[dTh(d)]}）` + genBaseLine(w, d), `・type：${typ}`);
  if (g.project) L.push(`・project：${g.project}（請在輸出 JSON 的 tag 後面加 "project" 欄位，值固定為此字串）`);
  L.push(...genBookLine(w, d));
  if (g.tag) L.push(`・tag：${g.tag}（輸出 JSON 的 tag 欄位請「逐字照填」此字串，不要自己另取、不要改寫）`);
  L.push('');
  L.push('【難度】已指定難度，請直接生成，不需要再詢問難度。', `・目標：多益約 ${s} 分（CEFR ${c}）。`);
  L.push(`・level.score 填 ${s}、range 填 "${s - 50}-${s + 50}"、cefr 填 "${c}"` + (s % 50 ? '。' : '。'));
  if (d > CORE_DAYS) { /* 專案不和別週比難度 */ }
  else if (w > 1) {
    const pe = genEff(w - 1, d), ex = !!(find(w - 1, d) && find(w - 1, d).level), df = s - pe;
    L.push(`・上一週同一天的 w${w - 1}d${d} ${ex ? '為' : '預估約'} ${pe} 分；` + (df > 0 ? `本篇請比它難約 ${df} 分（句子更長或更複雜、資訊點更多、干擾項更接近正解）。` : df === 0 ? '本篇難度與它相當。' : `本篇可比它簡單約 ${-df} 分。`));
  } else {
    if (prev) L.push(`・同週較早的 w${w}d${prev.day} 約 ${prev.level.score} 分；本篇請比它稍難一些（句子更長或更複雜、資訊點更多、干擾項更接近正解），但差距不要過大。`);
    if (next) L.push(`・同週較晚的 w${w}d${next.day} 已有 ${next.level.score} 分；本篇不要比它更難。`);
  }
  const lt = d > CORE_DAYS ? null : genLater(w, d); if (lt) L.push(`・較晚的 w${lt.week}d${lt.day} 已有 ${lt.level.score} 分；本篇不要比它更難。`);
  L.push('・調整難度請主要靠句型（複合句、被動、分詞構句）、字彙的抽象程度、需整合的資訊量與干擾項；字數只是次要因素。', '');
  L.push('【文章】', `・長度取「${genLen(s)}」：${d === 7 ? '簡報約 250–300 字' : 'Reading 約 80–200 字；Listening 約 60–150 字'}。`,
    '・Reading 是書面文體（電子郵件、公告、廣告、備忘錄、文章、表單等），可含 To／Subject。Listening 是口說文體（廣播、留言、對話、導覽等），用口語，對話要標明說話者，不放書面標頭。',
    '・文章會錄音對時：Listening' + (d === 7 ? '（含本篇簡報）' : '') + ' 的金額、百分比、縮寫寫成可直接朗讀的形式（120,000 dollars、30 percent），不用括號、斜線、表格，每句以 . ? ! 結尾。', '');
  if (typeof nwGenLines === 'function') L.push(...nwGenLines()); // 我的新單字（優先於 TSL 候選字）
  const tp = tslPick(s, d);
  if (tp && tp.words.length) {
    L.push('【TSL 候選單字】', `・以下是 TSL（New TOEIC Service List）中「尚未收錄」、且程度符合本篇難度（約 ${s} 分）的單字${tp.theme ? `，前 ${tp.theme} 個符合本篇主題，請優先挑` : ''}：${tp.words.join(', ')}`,
      '・請從中挑「原則上 2–5 個」最符合本篇主題與情境的單字，自然地寫進 passage 並放進 vocab；這只是原則、不是硬性規定，可依文章情境與長度增加或減少；不適合的不要硬塞，沒用到的會留給之後的文章。',
      '・本篇的新單字與 TSL 候選字大約各占一半（各約 2–5 個）；若「我的新單字」不足，TSL 候選字可多用幾個，反之亦然。',
      '・若清單以外還有更適合的商務字彙，可以補足，但不可以是下面「已用過的核心單字」。', '');
  }
  L.push('【單字 vocab】', '・3–6 個，必須實際出現在 passage；用原形，或只加 -s／-es／-d／-ed／-ing，避免 y 變 ies／ied；片語要和文中寫法完全一致。', '・ipa 用美式音標；col 寫兩個搭配詞，用 / 分隔；zh 用繁體中文。', '');
  L.push(...genUsedLines());
  L.push('【考題 questions】', ...GEN_QRULES, '');
  if (d === 7) L.push('【常用句 presentation_phrases】', '・6–8 句簡報常用句型（開場、說明重點、轉換、下一步、結尾），每筆含 phrase、meaning、usage。', '');
  { const pool = SUBTOPICS['D' + d] || [], used = DATA.filter(x => x.day == d && x.subtopic).map(x => x.subtopic), fresh = pool.filter(t => !used.includes(t)), lastW = DATA.filter(x => x.day == d && x.week < w && x.subtopic).sort((a, b) => b.week - a.week)[0];
    const done = DATA.filter(x => x.day == d && x.tag).sort((a, b) => b.week - a.week).slice(0, 12).map(x => x.tag);
    if (pool.length) L.push('【子題材】', `・本日（D${d}）可選子題材：${pool.join('、')}`, ...(done.length ? [`・這一天寫過的情境，請換一個不同的：${done.join('、')}`] : []), fresh.length ? `・尚未用過：${fresh.join('、')}；請優先從中挑一個。` : '・清單都用過了，請循環使用，並避免與前一週相同。', lastW ? `・上一週同日（w${lastW.week}d${d}）的子題材是「${lastW.subtopic}」，請不要重複。` : '', '・請在輸出 JSON 的 tag 後面加 "subtopic" 欄位，填所選子題材（須與清單文字完全一致）。', ''); }
  if (g.note.trim()) L.push('【補充要求】', g.note.trim(), '');
  L.push(...genFormat(g));
  L.push('【輸出】', GEN_OUT, '・輸出前檢查：vocab 每個字都在 passage 裡、而且不在「已用過的核心單字」；每題 opts 和 why 都剛好 4 個；正解位置分散；難度符合目標分數。');
  return L.join('\n');
}
/* ===== 音檔維護（沿用 audio.js 的 AU／auCopy；daily 是整篇一個 mp3，所以每篇只有一個檔） ===== */
function dyPanel(x) {
  const id = idOf(x), path = audioPath(x), fn = path.split('/').pop(), has = dyHas(x), pass = String(x.passage || '');
  const sb = `${btn} border border-slate-300 dark:border-slate-700 !py-0.5 !px-2 text-xs shrink-0`;
  const cp = (t, label) => `<button onclick="auCopy(this.dataset.t)" data-t="${esc(t)}" class="${sb}">${label}</button>`;
  const first = (pass.split(/\n+/).map(t => t.trim()).find(Boolean)) || '';
  return `<div class="rounded-xl border border-slate-200 dark:border-slate-800 p-3"><div class="flex flex-wrap items-center justify-between gap-2 mb-2"><p class="text-xs font-bold">🔊 音檔 ${has ? '1/1（完整，播放用 mp3）' : '0/1（缺，播放改用機器發音）'}${AU.idx ? '' : ' · 尚未讀到 audio/index.json'}</p>${has ? '' : cp(fn + ' | ' + spkParen(pass), '複製缺的（檔名 | 全文）')}</div>
    <div class="text-xs py-0.5 min-w-0"><div class="flex items-center gap-2 min-w-0"><span class="${has ? 'text-emerald-600' : 'text-rose-500'}">${has ? '✔' : '✖'}</span><code class="min-w-0 break-all">${esc(fn)}</code></div><p class="truncate text-slate-500 my-1">${esc(first)}</p><div class="flex flex-wrap gap-1.5">${cp(fn, '檔名')}${cp(path, '路徑')}${cp(spkParen(pass), '全文')}</div></div>
    <p class="text-[0.6875rem] text-slate-400 mt-1">放到 ${esc(path.slice(0, path.lastIndexOf('/') + 1))}，再執行 scan_audio_更新音檔索引.py 並重新整理本頁。</p></div>`;
}

async function copyEl(id, b) {
  const e = document.getElementById(id), t = e.value !== undefined ? e.value : e.textContent;
  let ok = false;
  try { await navigator.clipboard.writeText(t); ok = true; } catch (_) {}
  if (!ok) {
    const ta = document.createElement('textarea'); ta.value = t; ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (_) {} ta.remove();
  }
  if (b) { const o = b.dataset.o || (b.dataset.o = b.textContent); b.textContent = '✓ 已複製'; setTimeout(() => { b.textContent = o; }, 1200); }
}
function renderGen() {
  const g = genG(), w = cur.w, d = cur.d, s = g.score, { prev, next } = genRefs(w, d);
  const sb = `${btn} border border-slate-300 dark:border-slate-700 !px-3`;
  const fld = 'rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900';
  const seg = (v, label) => `<button onclick="genType('${v}')" class="${btn} ${g.type === v ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}">${label}</button>`;
  const strip = THEMES.map((t, i) => {
    const k = i + 1, x = find(w, k);
    const v = k === d ? s : genEff(w, k);
    const cls = k === d ? 'ring-2 ring-indigo-500 bg-indigo-50 dark:bg-indigo-950' : x ? 'bg-slate-100 dark:bg-slate-800' : 'border border-dashed border-slate-300 dark:border-slate-700 text-slate-400';
    return `<div class="rounded-lg px-2 py-1.5 text-center min-w-[3.5rem] ${cls}"><div class="text-[0.6875rem] text-slate-500">${k > CORE_DAYS ? '專案' : 'D' + k}</div><div class="text-sm font-semibold">${v}</div><div class="text-[0.625rem] text-slate-400">${k === d ? '本篇' : x ? '已有' : '建議'}</div></div>`;
  }).join('');
  main.innerHTML = `<header class="mb-6">
    <h2 class="text-xl md:text-2xl font-bold">＋ 新增文章 · ${genLab(w, d)} ${d > CORE_DAYS ? esc(genBook(w, d).name) : THEMES[dTh(d)]}</h2>
    <span class="inline-block mt-2 text-xs rounded-full px-3 py-1 bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 font-medium">${d > CORE_DAYS ? '' : `Week ${w} · `}檔案編號 ${g.id}</span>
  </header>

  ${genBookSec(w, d)}

  <section class="${card} p-4 md:p-6 mb-5">
    <h3 class="font-bold mb-1">① 檔名</h3>
    <p class="text-xs text-slate-500 mb-3 leading-relaxed">把 AI 回覆的 JSON 存成這個檔名，再用 json_merge_合併JSON.py 合併進 daily.json。</p>
    <div class="flex flex-wrap items-center gap-2 mb-2">
      <code id="gen-fn" class="rounded-lg bg-slate-100 dark:bg-slate-800 px-3 py-2 text-sm font-mono">${g.id}.json</code>
      <button onclick="copyEl('gen-fn',this)" class="${sb}">複製</button>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <code id="gen-mp3" class="rounded-lg bg-slate-100 dark:bg-slate-800 px-3 py-2 text-sm font-mono">${g.id}.mp3</code>
      <button onclick="copyEl('gen-mp3',this)" class="${sb}">複製</button>
      <span class="text-xs text-slate-500">錄音檔，放在 audio/daily 資料夾</span>
    </div>
  </section>

  <section class="${card} p-4 md:p-6 mb-5">
    <h3 class="font-bold mb-1">② 建議 AI 難度</h3>
    <p class="text-xs text-slate-500 mb-3 leading-relaxed">${d > CORE_DAYS ? '預設沿用同一個專案最後一篇的分數（新專案 650），可手動調整。選「按照文本」時由 AI 依文本評估，不看這個分數。' : w > 1 ? `預設 = 上一週同一天（w${w - 1}d${d}）的分數 + 25，一週比一週難；可手動調整，下一週會以你調整後的分數為基準再 +25。` : '第 1 週沒有上週可比，從 600 起、同週逐日上升（D7 最高）；可手動調整，之後每週同一天再 +25。'}</p>
    <div class="flex flex-wrap items-center gap-2 mb-3">
      <button onclick="genStep(-25)" class="${sb}" aria-label="減 25 分">−25</button>
      <input type="number" step="5" min="400" max="990" value="${s}" onchange="genInput(this.value)" class="${fld} w-24 text-center px-2 py-2 text-sm font-semibold">
      <button onclick="genStep(25)" class="${sb}" aria-label="加 25 分">＋25</button>
      <span class="inline-block text-xs rounded-full px-3 py-1 font-medium ${lvColor(s)}">多益約 ${s} 分 · ${cefrOf(s)}</span>
      ${g.manual ? `<button onclick="genReset()" class="${sb}">↺ 還原建議值 ${g.sug.score}</button>` : '<span class="text-xs text-slate-400">（建議值）</span>'}
    </div>
    ${d > CORE_DAYS ? '' : `<div class="flex flex-wrap gap-2 mb-3">${strip}</div>`}
    <ul class="text-xs text-slate-500 leading-relaxed space-y-1 list-disc pl-4">
      ${d > CORE_DAYS ? '' : w > 1 ? `<li>上一週 w${w - 1}d${d}：${find(w - 1, d) && find(w - 1, d).level ? `實際 ${find(w - 1, d).level.score} 分` : `尚未建置，以預估值 ${genEff(w - 1, d)} 分推算`}；本篇比它${s > genEff(w - 1, d) ? '高' : s < genEff(w - 1, d) ? '低' : '相同'} ${Math.abs(s - genEff(w - 1, d))} 分。</li>`
        : `${prev ? `<li>同週較早的 w${w}d${prev.day} 為 ${prev.level.score} 分${g.sug.raised ? '，建議值已調整為至少高 10 分' : ''}。</li>` : ''}${next ? `<li>同週較晚的 w${w}d${next.day} 已有 ${next.level.score} 分，本篇不宜比它更難。</li>` : ''}`}
      ${d <= CORE_DAYS && genLater(w, d) ? `<li>較晚的 w${genLater(w, d).week}d${d} 已有 ${genLater(w, d).level.score} 分，本篇不宜比它更難。</li>` : ''}
      <li>難度主要由句型、字彙抽象度、資訊量與干擾項決定；字數只是次要因素，本篇長度建議「${genLen(s)}」。</li>
    </ul>
  </section>

  <section class="${card} p-4 md:p-6 mb-5">
    <h3 class="font-bold mb-3">③ 類型與補充要求（選填）</h3>
    <div class="flex flex-wrap gap-2 mb-3">${seg('auto', '由 AI 決定')}${seg('text', '按照文本')}${seg('Reading', 'Reading 閱讀')}${seg('Listening', 'Listening 聽力')}</div>
    ${g.type === 'text' ? '<p class="text-xs text-slate-500 mb-3 leading-relaxed">AI 不會自己寫文章，也不會改動你的文本；只針對文本設計單字詳解、考題與常用句。複製提示詞後，把文本貼在提示詞最下方一起送出。</p>' : ''}
    ${d > CORE_DAYS ? `<label class="block text-xs text-slate-500 mb-1">專案名稱（同一個專案共用；會顯示在文章和總表上）</label><input type="text" value="${esc(g.project)}" oninput="genProj(this.value)" list="proj-list" placeholder="例如：Pocket Clic" class="${fld} w-full px-3 py-2 text-sm mb-3"><label class="block text-xs text-slate-500 mb-1">這一篇的小標題（選填；AI 會逐字填進 JSON 的 tag）</label><input type="text" value="${esc(g.tag)}" oninput="genTag(this.value)" placeholder="例如：1. Introduction / How Infant Car Seat Installation Has Evolved" class="${fld} w-full px-3 py-2 text-sm mb-3"><datalist id="proj-list">${[...new Set(DATA.map(x => x.project).filter(Boolean))].map(p => `<option value="${esc(p)}">`).join('')}</datalist>` : ''}
    <textarea rows="2" oninput="genNote(this.value)" placeholder="例如：題材請與航空公司客服有關、請多出現被動語態…" class="${fld} w-full p-3 text-sm">${esc(g.note)}</textarea>
  </section>

  <section class="${card} p-4 md:p-6">
    <h3 class="font-bold mb-1">④ 給 AI 的提示詞</h3>
    <p class="text-xs text-slate-500 mb-3 leading-relaxed">直接貼給 AI 就好，不用再附 daily.json；規則和用過的核心單字都已經寫在裡面。</p>
    ${nwGenPanel()}${tslPanel(s)}
    <textarea id="gen-prompt" readonly rows="16" class="${fld} w-full p-3 text-xs leading-relaxed font-mono">${esc(genPrompt())}</textarea>
    <button onclick="genCopy(this)" class="${btn} mt-3 bg-indigo-600 text-white">複製提示詞</button>
  </section>

  <section class="${card} p-4 md:p-6 mt-5">
    <h3 class="font-bold mb-2">⑤ 複製之後的步驟</h3>
    <ol class="text-sm leading-relaxed space-y-1.5 list-decimal pl-5">
      <li>把提示詞貼給 AI，再複製 AI 的整段回覆。</li>
      <li>雙擊 <code>maint_單字維護區.py</code> →「② 貼上 AI 回覆並存檔」→「③ 開啟合併工具」。看到「已用過的單字」提醒時，可以照樣合併，或請 AI 換一個字。</li>
      <li><code>auto_speech_產生語音mp3.py</code>：產生文章 mp3（${g.id}.mp3）和單字 mp3；文章也可以自己錄。</li>
      <li><code>daily_timestamps_文章對時.py</code>：對時。</li>
      <li>回到語音工具按「重新掃描」，還有句子列出來就再產生一次，最後按「更新音檔清單」。</li>
      <li>重新整理網頁，到「📌 入庫彙整」複製詳解提示詞，補這篇單字的詳解、分類和考題。</li>
    </ol>
  </section>`;
}

function render() {
  render.m = isMobile();
  if (cur.view === 'book') { cur.view = 'day'; BKOPEN = true; }
  if (!SEC && cur.view !== 'launch') cur.view = 'launch';
  const key = cur.view + cur.w + cur.d;
  if (render.k !== undefined && render.k !== key) { spStop(); skStopAll(); if (typeof qzStopAudio === 'function') qzStopAudio(); } // 切換頁面即停止語音／錄音
  render.k = key;
  render.wd = { w: cur.w, d: cur.d }; // 這次畫面顯示的是哪一篇（供 dnNav 記錄返回位置）
  if (['launch', 'home', 'maint', 'pmaint'].includes(cur.view)) TBACK = null; // 只有回到總表那一層才清掉；測驗、詳解、單字總覽…離開後文章頁仍記得從哪裡來
  Sp.hlIdx = -2;
  document.documentElement.classList.toggle('dark', S.dark);
  document.body.dataset.view = cur.view; // 供 CSS 依頁面調整（例如詳解頁的 🔊／🎙 加大）
  renderSide(); dpKeep();
  const V = { launch: renderLaunch, home: renderMatrix, day: renderDay, speak: renderDay, book: renderBook, gen: renderGen, audio: renderAudioAdmin, maint: () => (WM ? renderWMaint : renderMatrix)(), topics: renderMatrix, mitem: renderMaintItem, pmaint: renderLack, trash: renderTrash, recs: skRecsRender, drafts: renderDrafts, marks: dnRenderMarks, bank: dnRenderBank, reports: dnRenderReports, qrep: typeof dnRenderQrep === 'function' ? dnRenderQrep : renderDay, qbank: typeof dnRenderQbank === 'function' ? dnRenderQbank : renderDay, detail: dnRenderDetail, nw: nwRender, groups: gpRender, vtags: typeof vtRender === 'function' ? vtRender : renderDay, levels: typeof lcRender === 'function' ? lcRender : renderDay, quiz: typeof qzRender === 'function' && !qzInPop() ? qzRender : renderDay };
  (V[cur.view] || renderDay)();
  renderDayPop(); dayHdFit();
  if (Sp.mode === 'audio' && Sp.au && Sp.id) spHl(Sp.id, Sp.au.currentTime);
  dnSyncBar();
  ldSave();
  if (BKOPEN) renderBook();
  uxAfterRender();
}

/* 上一篇／下一篇：依 週→天 排序（跨週、含 D8 專案文章）；從總表進來時，保留「← 回…」連結 */
/* D8 專案文章：標題下列出「同專案」所有篇（8-1、8-2、8-3…）的方塊，點了直接切換；目前這篇反白，已完成的加 ✓ */
function projChipsHtml(x, maint) { // maint＝維護頁：點了開該篇的維護頁（openItem），不是學習頁
  if (!x || x.day <= CORE_DAYS) return '';
  /* 同一週的 D8（8-1、8-2、8-3…）就是同一個專案：不看專案名稱有沒有填、填得一不一樣，只要同週就列出來 */
  const sib = DATA.filter(y => y.week == x.week && y.day > CORE_DAYS).sort((a, b) => a.week - b.week || a.day - b.day);
  const pj = String(x.project || '').trim() || String((sib.find(y => String(y.project || '').trim()) || {}).project || '').trim();
  if (sib.length < 2) return '';
  /* 篇數很多的專案（例如一本書）：只先列出這一篇前後各 4 篇，其餘按「全部」展開。文章頁固定在上方，位置有限，所以超過 12 篇就這樣做 */
  const at = sib.findIndex(y => y.day == x.day), near = y => { const i = sib.indexOf(y); return i >= at - 4 && i <= at + 4; }, big = sib.length > (maint ? 24 : 12);
  const chip = y => {
    const cur_ = y.week == x.week && y.day == x.day, a = S.ans[idOf(y)], done = a && a.done;
    const cls = cur_ ? 'bg-sky-600 text-white border-sky-600' : 'border-sky-400 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950 cursor-pointer';
    return `<button ${cur_ ? 'disabled aria-current="true"' : `onclick="${maint ? 'openItemNext' : 'goNext'}(${y.week},${y.day})"`} title="${esc(y.tag || '')}" class="text-xs font-semibold rounded-lg px-3 py-1.5 border ${cls}">${wdLab(y)}${done ? ' ✓' : ''}</button>`;
  };
  if (!maint) return `<div class="day-ch${cur.allCh ? ' all' : ''}"><span class="day-pj">📁 ${esc(projName(x) || pj)} 共 ${sib.length} 篇</span><div class="day-cl">${sib.filter(y => !big || cur.allCh || near(y)).map(chip).join('')}</div>${big ? `<button onclick="cur.allCh=!cur.allCh;render()" aria-expanded="${!!cur.allCh}" class="day-all">${cur.allCh ? '收合 ▴' : `全部 ${sib.length} ▾`}</button>` : ''}</div>`;
  const chips = sib.filter(y => !big || near(y)).map(chip).join('') + (big ? `<details class="w-full"><summary class="text-xs text-indigo-600 dark:text-indigo-400 cursor-pointer">全部 ${sib.length} 篇</summary><div class="flex flex-wrap gap-2 mt-2">${sib.map(chip).join('')}</div></details>` : '');
  return `<div class="mt-3 flex flex-wrap items-center gap-2"><span class="text-xs text-slate-500 dark:text-slate-400 shrink-0">📁 ${esc(projName(x) || pj)} 共 ${sib.length} 篇</span>${chips}</div>`;
}
/* 文章頁固定在上方的那一塊（#day-hd：切換按鈕＋標題＋篇號）：高度寫進 --day-h，播放列就貼在它下面；篇號列捲到目前這一篇 */
function dayHdFit() {
  const e = document.getElementById('day-hd'), rs = document.documentElement.style;
  rs.setProperty('--side-h', (isMobile() ? side.offsetHeight : 0) + 'px'); rs.setProperty('--day-h', (e ? e.offsetHeight : 0) + 'px');
  const l = e && e.querySelector('.day-cl'), on = l && l.querySelector('[aria-current]');
  if (on && !cur.allCh) l.scrollLeft = on.offsetLeft - (l.clientWidth - on.offsetWidth) / 2; else if (on) l.scrollTop = on.offsetTop - (l.clientHeight - on.offsetHeight) / 2;
}
window.addEventListener('resize', dayHdFit);
const volArts = x => DATA.filter(a => volOf(a) === volOf(x)); // 上一篇／下一篇只在同一本裡切換
function neighborOf(x, step) {
  const xs = volArts(x).sort(volCmp);
  const i = xs.findIndex(a => a.week == x.week && a.day == x.day);
  return i >= 0 ? xs[i + step] || null : null;
}
/* 上一週／下一週：跳到相鄰那一週「同一天」的文章；那天沒有就跳該週第一篇（跨過沒有資料的週） */
function weekNeighbor(x, step) {
  const ws = [...new Set(volArts(x).map(a => a.week))].sort((a, b) => d8n(x) ? projOf(a).no - projOf(b).no : a - b);
  const i = ws.indexOf(x.week), w = i >= 0 ? ws[i + step] : undefined;
  if (w == null) return null;
  return find(w, d8n(x) ? 8 : x.day) || volArts(x).filter(a => a.week == w).sort((a, b) => a.day - b.day)[0] || null;
}
/* 文章頁最上方的導覽按鈕（樣式在 style.css 的 .dnv）：dnv-1＝上一篇／下一篇、dnv-2＝上一週／下一週，都是淺藍；dnv-b＝回文章總表（深一點、較高）。
   沒有上一篇／下一週時是透明底、不能按，其他按鈕不會跑位 */
const dnvBtn = (cls, lb, n, fn) => n ? `<button onclick="${fn}(${n.week},${n.day})" title="${wdLab(n)} ${esc(n.tag || '')}" class="${cls}">${lb}</button>` : `<button disabled class="${cls}">${lb}</button>`;
const weekBtnHtml = (x, step, fn) => dnvBtn('dnv-2 dnv-w', (step < 0 ? '↑&nbsp;<span class="dx">上一</span>' : '↓&nbsp;<span class="dx">下一</span>') + (d8n(x) ? '專案' : '週'), weekNeighbor(x, step), fn);
const navBtnHtml = (x, step, fn) => dnvBtn('dnv-1', step < 0 ? '← 上一篇' : '下一篇 →', neighborOf(x, step), fn);
/* 「← 回文章總表」一定會出現：有來源紀錄就回原處；沒有（例如從「繼續上次」、別頁連結進來）就回文章總表，單篇維護頁回維護總覽 */
const backBtnHtml = () => { const lb = TBACK && TBACK.w == cur.w && TBACK.d == cur.d ? tLabel() : inMaint() ? '回維護總覽' : '回文章總表'; return `<button onclick="backToList()" class="dnv-2 dnv-b">←&nbsp;<span class="dx">${lb.slice(0, -2)}</span>${lb.slice(-2)}</button>`; };
function backToList() { if (!tFrom() && (cur.view === 'day' || cur.view === 'mitem')) { VBACK = null; TBACK = { w: cur.w, d: cur.d, y: 0, v: inMaint() ? 'maint' : 'home' }; } goBack(); }
function nextBtnHtml(x, maint, noBack) { // 回總表 上一週 上一篇 下一篇 下一週；maint＝單篇維護頁（切換後仍留在維護頁）；noBack＝頁尾那一組，不放「回…」
  const fn = maint ? 'openItemNext' : 'goNext', bk = noBack ? '' : backBtnHtml();
  return `<nav class="dnv${bk ? ' dnv-5' : ''}" aria-label="文章切換">${bk}${weekBtnHtml(x, -1, fn)}${navBtnHtml(x, -1, fn)}${navBtnHtml(x, 1, fn)}${weekBtnHtml(x, 1, fn)}</nav>`;
}
function goNext(w, d) {
  const t = TBACK;
  TKEEP = t && tFrom() ? Object.assign({}, t, { w, d }) : null; // 讓換篇後仍然顯示「← 回週次表」
  go(w, d);
}
function go(w, d) {
  TBACK = TKEEP; TKEEP = null; SEC = 'learn'; cur = Object.assign({ w, d, nw: w, view: 'day', showTranscript: false }, TXPREF || {});
  lastSet(w, d); save(); if (find(w, d)) uxLastInfo(find(w, d));
  push(); render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function pick(qi, oi) {
  rec(find(cur.w, cur.d)).sel[qi] = oi;
  save();
  render();
}

function submit() {
  const x = find(cur.w, cur.d), r = rec(x);
  r.score = x.questions.filter((q, i) => r.sel[i] === q.ans).length;
  r.done = true;
  
  // 自動將做錯的題目加入錯題本（修復原本清空字典的錯誤）
  x.questions.forEach((q, i) => {
    if (r.sel[i] !== q.ans) {
      S.saved[`q:${idOf(x)}:${i}`] = 1;
    }
  });
  
  save();
  render(); dpTop();
}

function retry() {
  const x = find(cur.w, cur.d), r = rec(x);
  r.sel = Array(x.questions.length).fill(null);
  r.done = false;
  cur.showTranscript = false;
  save();
  render();
}

function toggleSave(k) {
  if (S.saved[k]) delete S.saved[k];
  else S.saved[k] = 1;
  save();
  render();
}

function toggleDark() {
  S.dark = !S.dark;
  save();
  render();
}

const side = document.getElementById('side'), main = document.getElementById('main');

/* ===== Trash（刪除的文章）=====
   網頁只負責「顯示」與「清理這台瀏覽器的學習紀錄」；移到 Trash、還原、永久刪除都由 daily_trash_刪除文章.py 處理（瀏覽器不能刪檔）。
   資料來源：trash-index.json（daily_trash_刪除文章.py 每次變動後重建，只放描述資料）。 */
const TR = { idx: null };
async function trLoad() {
  try { const r = await fetch('trash-index.json', { cache: 'no-store' }); const j = r.ok ? await r.json() : null; TR.idx = j && Array.isArray(j.items) ? j : null; }
  catch (e) { TR.idx = null; }
}
async function trRecheck() { await trLoad(); render(); }
const trItems = () => (TR.idx && TR.idx.items) || [];
const trAt = (w, d) => trItems().filter(t => t.week == w && t.day == d && t.kind !== 'version'); // 新的在前；文稿版本備份（kind＝version）不算「刪除」，不參與空位頁的還原提示
const trTime = s => { const t = Date.parse(s); return t ? new Date(t).toLocaleString('zh-TW', { hour12: false }) : '未知'; };
function openTrash() { SEC = 'maint'; cur = Object.assign({}, cur, { view: 'trash' }); push(); render(); window.scrollTo({ top: 0 }); }
const trMobBtn = () => `<button onclick="openTrash()" class="nv nv-2" aria-label="Trash">🗑${trItems().length || ''}</button>`;

/* 這台瀏覽器裡某一篇的學習紀錄：作答（S.ans）、語音練習（S.spk）、入庫（S.marks，qid＝文章 id） */
function trRecs(id) {
  const a = (S.ans || {})[id], sp = (S.spk || {})[id];
  return { saved: Object.keys(S.saved || {}).filter(k => k.split(':')[1] === id).length, ans: !!(a && (a.done || (a.sel || []).some(v => v !== null))), spk: sp ? (Object.keys(sp.s || {}).length + Object.keys((sp.c || {}).s || {}).length || (sp.w ? 1 : 0)) : 0, spkObj: !!sp, lis: lisN(id), marks: dnMarks().filter(m => m.qid === id).length };
}
const trKeepKey = (w, d) => (trAt(w, d)[0] || {}).folder || ''; // 「保留」只對目前這一次刪除有效；之後再刪一次會重新詢問
function trKeep(id, key) { S.trKeep = S.trKeep || {}; S.trKeep[id] = key; save(); render(); }
function trClear(id) {
  const r = trRecs(id);
  if (!confirm(`清除這台裝置上 ${id} 的紀錄？\n\n作答${r.ans ? '（有）' : '（無）'}、語音練習 ${r.spk} 句、整篇聽過 ${r.lis} 次、入庫 ${r.marks} 筆、生詞本／錯題本收藏 ${r.saved} 筆\n\n清除後無法復原（若有登入雲端同步，其他裝置的同一份紀錄也會在下次同步時被覆蓋）。`)) return;
  if (S.ans) delete S.ans[id];
  if (S.spk) delete S.spk[id];
  lisClear(id);
  dnMarks().filter(m => m.qid === id).forEach(m => { if (typeof nwOnMarkDel === 'function') nwOnMarkDel(m.id); });
  S.marks = dnMarks().filter(m => m.qid !== id);
  Object.keys(S.saved || {}).forEach(k => { if (k.split(':')[1] === id) delete S.saved[k]; });
  if (S.sig) delete S.sig[id];
  Object.keys(S.extGot || {}).forEach(k => { if (k.startsWith('xw-' + id + '-')) delete S.extGot[k]; }); ['extOff', 'extAsk'].forEach(k => { if (S[k]) delete S[k][id]; });
  save(); dnToast('已清除 ' + id + ' 的紀錄'); render();
}

/* 空位頁：此日沒有文章。位置固定，不重新編號；Trash 有同位置舊版就提示可還原；還有學習紀錄就問保留或清除 */
function emptySlot(w, d, note) {
  const id = idOf({ week: w, day: d }), T = trAt(w, d), r = trRecs(id), key = trKeepKey(w, d);
  const has = r.ans || r.spk || r.marks || r.spkObj || r.lis || r.saved, kept = !!(S.trKeep && S.trKeep[id] === key && key !== '');
  const box = 'mt-4 text-left rounded-lg border p-3 text-xs leading-relaxed';
  const tb = T.length ? `<div class="${box} border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950 text-amber-800 dark:text-amber-200">🗑 Trash 裡有這天的舊版：<b>${esc(T[0].tag || '')}</b>（${trTime(T[0].deleted)} 刪除${T.length > 1 ? `，共 ${T.length} 版` : ''}）。<br>要還原：雙擊 <code>daily_trash.bat</code> →「2 Trash 管理」→ 輸入 <code>r</code> 加編號。<button onclick="openTrash()" class="underline ml-1 cursor-pointer">看 Trash 清單</button></div>` : '';
  const rb = has && !kept ? `<div class="${box} border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950 text-rose-800 dark:text-rose-200">這台裝置上還留著 ${id} 的學習紀錄：作答${r.ans ? '有' : '無'}、語音練習 ${r.spk} 句、整篇聽過 ${r.lis} 次、入庫 ${r.marks} 筆、收藏 ${r.saved} 筆。<br>作答與收藏是依題號存的，如果之後在這一天做一篇<b>新文章</b>，舊作答會被套到新題目上；舊入庫也會留著指向不存在的文章。<div class="flex gap-2 mt-2"><button onclick="trKeep('${id}','${esc(key)}')" class="${btn} !py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200">保留</button><button onclick="trClear('${id}')" class="${btn} !py-1.5 text-xs bg-rose-600 text-white">清除這些紀錄</button></div></div>` : '';
  return `<div class="${card} p-6 md:p-12 text-center text-slate-500"><h3 class="text-lg font-bold mb-2">此日內容尚未建置</h3>${note ? `<p class="text-sm">請在 daily.json 新增 week:${w}, day:${d} 的資料。</p>` : ''}<button onclick="openGen(${w},${d})" class="${btn} mt-4 bg-indigo-600 text-white">＋ 產生 AI 提示詞</button>${tb}${rb}</div>`;
}

/* 單篇維護頁的「刪除這篇」說明區（網頁不能刪檔，只提供做法與 id 複製） */
const trDelSec = x => { const id = idOf(x); return `<section class="${card} p-4 md:p-6 mb-4"><h3 class="font-bold text-sm mb-2">🗑 刪除這篇 · ${id}</h3><p class="text-xs text-slate-500 leading-relaxed mb-3">網頁不能刪檔。要刪除請雙擊 <code>daily_trash.bat</code>，選「1 刪除文章」並輸入 <b>${id}</b>。文章與 mp3 會先移到 _trash，可以還原；該日會變成「此日內容尚未建置」，位置不變。</p><button onclick="auCopy('${id}')" class="${btn} border border-slate-300 dark:border-slate-700 !py-1.5 text-xs">複製 ${id}</button></section>`; };

/* Trash 清單頁（唯讀）：分「已刪除的文章」與「文稿版本備份」（kind＝version，文稿補丁合併前自動留下的舊版） */
function renderTrash() {
  const T = trItems(), sec = `${card} p-4 mb-3`, bb = `${btn} border border-slate-300 dark:border-slate-700 !py-1 text-xs`, chipS = 'text-[0.6875rem] font-semibold rounded px-1.5 py-0.5';
  const V = T.filter(t => t.kind === 'version'), D = T.filter(t => t.kind !== 'version');
  let h = `<header class="mb-4"><h2 class="text-xl md:text-2xl font-bold">🗑 Trash</h2><p class="mt-1 text-sm text-slate-500">${T.length ? `共 ${T.length} 筆（刪除 ${D.length}、版本備份 ${V.length}）` : '目前是空的'}　${TR.idx ? `· 索引更新於 ${trTime(TR.idx.updated)}` : '· 讀不到 trash-index.json（還沒刪過文章，或尚未部署）'}</p>
    <p class="mt-2 text-xs text-slate-500 leading-relaxed">這裡只能看。還原、永久刪除、清空，請雙擊 <code>daily_trash.bat</code> →「2 Trash 管理」。<button onclick="trRecheck()" class="${bb} ml-1">重新讀取 trash-index.json</button></p></header>`;
  if (!T.length) { main.innerHTML = h; return; }
  const one = t => {
    const id = t.id || `w${t.week}d${dShow(t)}`, occ = find(t.week, t.day), r = trRecs(id), rec = r.ans || r.spk || r.marks, ver = t.kind === 'version';
    const badge = ver ? (occ ? `<span class="${chipS} ${TM_COLOR.partial}">版本備份</span><span class="${chipS} ${TM_COLOR.ok}">可還原舊文稿</span>` : `<span class="${chipS} ${TM_COLOR.partial}">版本備份</span><span class="${chipS} ${TM_COLOR.none}">這一篇已不在 daily.json，無法還原</span>`)
      : occ ? `<span class="${chipS} bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">此位置已有新文章，還原前須先處理</span>` : `<span class="${chipS} ${TM_COLOR.ok}">可還原</span>`;
    const mv = t.extra_moved || [], kp = t.extra_kept || [];
    return `<section class="${sec}"><div class="flex flex-wrap items-center gap-2"><b class="text-sm">${wdLab(t)}</b><span class="text-sm">${esc(t.tag || '')}</span>${badge}${t.score ? `<span class="${chipS} ${lvColor(t.score)}">${t.score}</span>` : ''}</div>
      <p class="mt-1 text-xs text-slate-500">${trTime(t.deleted)} ${ver ? '備份（改文稿之前）' : '刪除'}　英文 ${t.words || 0} 字　單字 ${t.n_vocab || 0}　題目 ${t.n_questions || 0}　mp3 ${t.has_mp3 ? '有' + (t.n_files > 1 ? ' ' + t.n_files + ' 個' : '') : '無'}</p>
      ${ver && (t.fields || []).length ? `<p class="mt-1 text-xs text-slate-500">還原時會換回：${t.fields.map(esc).join('、')}${t.has_mp3 ? '，以及舊 mp3' : ''}。還原前會先備份目前的版本。</p>` : ''}
      ${t.note ? `<p class="mt-1 text-xs">備註：${esc(t.note)}</p>` : ''}
      ${mv.length || kp.length ? `<p class="mt-1 text-xs text-slate-500">詳解：${mv.length ? `已轉移 ${mv.length} 個（${mv.map(m => esc(m.text) + '→' + esc(String(m.to).toUpperCase())).join('、')}）` : ''}${mv.length && kp.length ? '；' : ''}${kp.length ? `隨文章 ${kp.length} 個（${kp.map(esc).join('、')}）` : ''}</p>` : ''}
      ${t.preview ? `<p class="mt-2 text-xs text-slate-400 italic leading-relaxed">${esc(t.preview)}${t.words > 25 ? '…' : ''}</p>` : ''}
      ${!ver && rec && !occ ? `<p class="mt-2 text-xs text-rose-600 dark:text-rose-400">這台裝置還有 ${id} 的紀錄（作答${r.ans ? '有' : '無'}、語音 ${r.spk} 句、入庫 ${r.marks} 筆）。<button onclick="go(${t.week},${t.day})" class="underline cursor-pointer">到該日處理</button></p>` : ''}
      <div class="mt-2 flex flex-wrap items-center gap-2"><code class="text-[0.6875rem] text-slate-500">_trash/${esc(t.folder || '')}</code><button onclick="auCopy('${esc(t.folder || '')}')" class="${bb}">複製資料夾名</button></div></section>`;
  };
  if (D.length) h += `<h3 class="font-bold text-sm mb-2">🗑 已刪除的文章（${D.length}）</h3>` + D.map(one).join('');
  if (V.length) h += `<h3 class="font-bold text-sm mb-2 mt-5">🕘 文稿版本備份（${V.length}）</h3>` + V.map(one).join('');
  main.innerHTML = h;
}

/* 啟動：讀取 daily.json 後渲染；雙擊開啟（file://）時改用手動選取檔案 */
function loadFromText(t) {
  try { setItems(itemsOf(JSON.parse(t))); try { sigSync(); mkRelink(); } catch (e2) { console.error(e2); } showLaunch(); }
  catch (e) { alert('daily.json 格式有誤：' + e.message); }
}
function pickJson(input) {
  const f = input.files[0]; if (!f) return;
  const r = new FileReader(); r.onload = () => loadFromText(r.result); r.readAsText(f, 'utf-8');
}
/* 從 vocab.html 連過來：#vocab=單字 → 開到該單字所在那天，並打開核心單字詳解 */
function vbPage() {
  if (PR_SNAP) return '#pr'; // 便利貼視窗的單字練習
  // 來源頁：practice.html 點連結前會在 sessionStorage 留下 vocabFromV1，這裡讀一次就清掉（沒有就是 vocab.html）
  let f = ''; try { f = sessionStorage.getItem('vocabFromV1') || ''; sessionStorage.removeItem('vocabFromV1'); } catch (e) {}
  if (!f && /\/practice\.html(\?|#|$)/.test(document.referrer || '')) f = 'practice.html';
  return f === 'practice.html' ? 'practice.html' : f === 'index.html' ? 'index.html' : 'vocab.html'; // index.html＝從首頁「單字紀錄」搜尋框進來
}
function openVocabByHash(k) { // k：直接指定單字（單字練習便利貼用）；省略＝讀網址
  const m = k ? [0, encodeURIComponent(k)] : location.hash.match(/^#vocab=(.+)$/); if (!m) return false;
  const nz = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const q = nz(decodeURIComponent(m[1]));
  // 寬鬆比對：入庫的是 annual、TSL 總表是 annually 這類「同字根、只差字尾」的情況（較長者以較短者開頭、最多差 3 字、較短者至少 5 字）
  const near = (a, b) => { if (!a || !b || a === b) return false; const s = a.length <= b.length ? a : b, l = s === a ? b : a; return s.length >= 5 && l.startsWith(s) && l.length - s.length <= 3; };
  const open = (x, i, e) => {
    SEC = 'learn'; cur = { w: x.week, d: x.day, nw: isLib(x) ? 1 : x.week, view: isLib(x) ? 'launch' : 'day', showTranscript: false }; // 字庫沒有內文頁：停在選單，直接疊上詳解頁
    VBACK = { w: x.week, d: x.day, page: vbPage() };
    render();
    if (i >= 0) dnOpenVocab(i);                       // 核心單字 → 開詳解
    else if (e) dnOpenExtra(idOf(x), e.text || e.word); // 入庫單字（extra_vocab）→ 也開詳解
    return true;
  };
  const mk = dnMarks().find(m => nz(m.text) === q && dnArt(m.qid)); // 只入庫、還沒寫回的字：開到入庫所在篇的詳解（顯示「待補詳解」）
  if (mk && !DATA.some(x => (x.vocab || []).some(v => nz(v.word) === q) || (x.extra_vocab || []).some(e => nz(e.text || e.word) === q))) { const x = dnArt(mk.qid); return open(x, -1, { text: mk.text }); }
  for (const ok of [(w) => w === q, (w) => near(w, q)]) { // 先精確比對，找不到再用寬鬆比對
    for (const x of DATA.concat(LIB ? [LIB] : [])) { // 文章優先，字庫最後
      const i = (x.vocab || []).findIndex(v => ok(nz(v.word)));
      const e = (x.extra_vocab || []).find(e => ok(nz(e.text || e.word)));
      if (i >= 0 || e) return open(x, i, i >= 0 ? null : e);
    }
  }
  // 字庫：TSL 總表裡的字，還沒有文章也沒有詳解 → 開到字庫的詳解頁（頁面上可複製 AI 提示詞、入庫）
  if (LIB && typeof TSL_WORDS !== 'undefined') { const w = TSL_WORDS.find(t => nz(t) === q); if (w) return open(LIB, -1, { text: w }); }
  return false;
}
/* ---- 🧠 單字練習：便利貼視窗（和生詞本同款），裡面用 iframe 開 practice.html?pop=1，按 ✕ 或點視窗外面關閉 ----
   · 練習頁自己會把畫面狀態記在 sessionStorage（分頁、篩選、做到第幾題），關掉再打開會接著做。
   · 點單字看詳解：練習頁呼叫 prVocab(字) → 關掉便利貼、開詳解；詳解頁按「返回」→ backToVocab 還原原本畫面並重開便利貼。
   · 練習頁的存檔經由這一頁寫入（cloud-sync.js），雲端同步只有這一頁在跑。 */
/* cloud-sync.js 要重新載入畫面前會先問：測驗作答中、錄音中、單字練習開著 → 不自動重新載入，改成跳出提示 */
window.csBusy = () => flOn() || !!(EXR && EXR.sel.size) || QZ.st === 'run' || SK.st !== 'idle' || PR.st !== 'idle' || !!document.getElementById('pr-pop');
let PR_SNAP = null; // 從練習點進詳解之前的畫面
function openPractice() {
  if (document.getElementById('pr-pop')) return;
  try { spStop(); skStopAll(); } catch (e) {}
  const pop = document.createElement('div'); pop.id = 'pr-pop'; pop.className = 'note-pop';
  pop.onclick = ev => { if (ev.target === pop) closePractice(); }; // 點視窗外面也可關閉
  pop.innerHTML = `<div class="bk-note pr-note" role="dialog" aria-label="單字練習"><div class="flex items-center justify-between gap-3 mb-3"><h2 class="text-xl md:text-2xl font-bold">🧠 單字練習</h2><button class="bk-close" onclick="closePractice()" aria-label="關閉" title="關閉">✕</button></div><iframe src="practice.html?pop=1" title="單字練習" allow="microphone; autoplay"></iframe></div>`;
  document.body.appendChild(pop);
  try { sessionStorage.setItem('prPop', '1'); } catch (e) {} // 雲端同步或 F5 重新載入後，自動再打開
}
function closePractice() {
  const pop = document.getElementById('pr-pop'); if (!pop) return;
  try { const w = pop.querySelector('iframe').contentWindow; if (w.uiSave) w.uiSave(); w.speechSynthesis.cancel(); } catch (e) {}
  pop.remove();
  try { sessionStorage.removeItem('prPop'); } catch (e) {}
  if (typeof NW !== 'undefined') NW = null; // 練習頁可能加了新單字：下次使用時重讀
  renderSide();
}
function prVocab(k) { // practice.html 點單字時呼叫
  const snap = { SEC, cur, y: Math.round(window.scrollY) };
  closePractice(); PR_SNAP = snap;
  if (!openVocabByHash(k)) { PR_SNAP = null; dnToast('這個字還沒有詳解'); openPractice(); }
}
function prRestore(o) { // 還原成點進詳解之前的畫面；那一篇已經不在（被刪除…）就回 false，維持預設畫面
  const c = o.cur || {}, v = c.view === 'quiz' ? 'day' : c.view; // 綜合測驗進行中的狀態無法還原 → 回到那一篇的內文
  if (['day', 'mitem', 'speak', 'detail'].includes(v) && !find(c.w, c.d)) return false;
  SEC = o.SEC === undefined ? 'learn' : o.SEC;
  cur = Object.assign({}, c, { view: v });
  render();
  const y = o.y || 0; window.scrollTo({ top: y }); setTimeout(() => window.scrollTo({ top: y }), 200); // 內容晚一點才撐開高度時再補一次
  return true;
}
/* ---- 記住「正在看的詳解」：下次開啟直接回到那一筆詳解 ----
   只存在這台裝置的 localStorage（鍵名 dailyLastDet 不是 toeic 開頭，不會被 cloud-sync 同步，也不會每點一個詳解就觸發一次雲端寫入）。
   離開詳解頁（回到文章、總表或其他頁）就清掉；所以只有「關掉時人還在詳解頁」才會被還原。 */
const LD_KEY = 'dailyLastDet';
function ldSave() {
  try {
    if (cur.view === 'detail' && cur.det && find(cur.w, cur.d)) {
      const v = JSON.stringify({ w: cur.w, d: cur.d, det: { kind: cur.det.kind, i: cur.det.i, text: cur.det.text } });
      if (localStorage.getItem(LD_KEY) !== v) localStorage.setItem(LD_KEY, v);
    } else if (localStorage.getItem(LD_KEY) !== null) localStorage.removeItem(LD_KEY);
  } catch (e) {}
}
function ldLoad() {
  try { const o = JSON.parse(localStorage.getItem(LD_KEY) || 'null'); return o && o.det && find(o.w, o.d) ? o : null; } catch (e) { return null; }
}
function ldRestore(o) { // 先把那一篇開成內文頁（返回鍵才會回到那篇），再疊上詳解頁
  const x = find(o.w, o.d), t = o.det || {};
  const ok = t.kind === 'vocab' ? !!(x.vocab && x.vocab[t.i]) : t.kind === 'pp' ? !!(x.presentation_phrases && x.presentation_phrases[t.i]) : t.kind === 'extra' ? !!t.text : false;
  if (!ok) return false;
  SEC = 'learn'; cur = Object.assign({ w: o.w, d: o.d, nw: o.w, view: 'day', showTranscript: false }, TXPREF || {});
  render();
  if (t.kind === 'vocab') dnOpenVocab(t.i); else if (t.kind === 'pp') dnOpenPP(t.i); else dnOpenExtra(idOf(x), t.text);
  return true;
}
async function boot() {
  if (VPEMB) { if (document.readyState === 'loading') await new Promise(r => document.addEventListener('DOMContentLoaded', r)); vpEmbed(); return; } // 疊在單字練習頁上的發音練習視窗（pron.js）
  try {
    const pos0 = uxPosLoad();
    uxLoadStart(!location.hash && VOLID === 'daily' && !localStorage.getItem(LD_KEY) && !(pos0 && pos0.v !== 'home')); // 載入進度＋上次的總表
    const side3 = [auLoad(), Promise.resolve(typeof vtLoad === 'function' ? vtLoad() : 0).catch(() => {}), trLoad()], bm = bmLoad(); // 音檔索引、vocab_tags.json（側欄「未分類」數）、trash-index.json：和題庫同時下載
    const dj = await djGet(uxLoadPct); await bm; bmInject(S); setItems(itemsOf(dj)); NW = null; // 題庫裡的入庫要先併進來，延伸單字（extPull）才不會重複加
    await Promise.all(side3); // quiz_items.json（考題）不在這裡讀：進到文章或維護才下載（ux.js 的 qzEnsure）
  } catch (e) { return bootFail(e); }
  try {
    try { csQuiet(() => { sigSync(); mkRelink(); }); csBase(KEY, JSON.stringify(bmOut(S))); nwPackDirty(); } catch (e) { console.error(e); } // 自動整理的不算「你改的」（cloud-sync.js 的回傳提示）
    if (location.hash === '#last') { const l = S.last && find(S.last.w, S.last.d); history.replaceState(history.state, '', location.pathname + location.search); if (l) UX.pend = [l.week, l.day]; } // 首頁「繼續上次的文章」
    const ld = /^#(tsl|wmaint|maint|lack|learn|nw|vocab=)/.test(location.hash) ? null : ldLoad(); // 要在第一次 render 之前讀（render 會清掉記錄）
    if (/^#(tsl|wmaint|maint|lack|learn|nw|vocab=)/.test(location.hash)) cur.view = 'launch'; // 帶有指定去處的連結：維持原本流程
    else { const l = S.last && find(S.last.w, S.last.d) ? S.last : { w: cur.w, d: cur.d }; SEC = 'learn'; cur = { w: l.w, d: l.d, nw: l.w, view: 'home', showTranscript: false }; } // 預設：直接進「▦ 總表（進度）」
    const pos = !ld && !UX.pend && !location.hash ? uxPosLoad() : null, posY = pos ? uxPosApply(pos) : 0; // 重新整理：回到原本的文章與位置
    render(); uxReady(); uxAfterRender(); uxScrollBack(posY);
    if (location.hash === '#tsl') { enterSec('maint'); setTimeout(() => { const e = document.getElementById('tsl-sec'); if (e) e.scrollIntoView({ block: 'start' }); }, 50); } else if (location.hash === '#wmaint') { WM = true; enterSec('maint'); } else if (location.hash === '#maint') enterSec('maint'); else if (location.hash === '#lack') { enterSec('maint'); openLack(); } else if (location.hash === '#learn') enterSec('learn'); else if (location.hash === '#nw') dnFromLaunch('nw');
    else if (/^#vocab=/.test(location.hash)) openVocabByHash();
    else if (ld) { try { ldRestore(ld); } catch (e) { console.error(e); } }
    try { // 單字練習開著時重新載入 → 再打開
      const re = sessionStorage.getItem('prPop') && (performance.getEntriesByType('navigation')[0] || {}).type === 'reload';
      if (re) openPractice(); else sessionStorage.removeItem('prPop');
    } catch (e) {}
    csOk(); // 同步可能比題庫先完成：再檢查一次要不要送出／清理
    try { vpBoot(); } catch (e) { console.error(e); } // 🎲 語音練習：從單字練習頁過來（pron.js）
  } catch (e) { console.error(e); main.innerHTML = `<div class="${card} p-8 text-center text-sm text-rose-600">畫面渲染失敗：${esc(e.message)}（請按 F12 看 Console）</div>`; }
}
function bootFail(e) {
  if (location.protocol !== 'file:') {
    main.innerHTML = `<div class="${card} p-8 text-center text-sm leading-relaxed">題庫沒有下載完成（${esc(String(e && e.message || e))}）。<br>請確認網路，載入時不要切到別的 App。<br><button type="button" onclick="location.reload()" class="${btn} mt-4 bg-indigo-600 text-white">再試一次</button></div>`;
    renderSide();
  } else {
    main.innerHTML = `<div class="${card} p-8 text-center">
      <h3 class="text-lg font-bold mb-2">請選取 daily.json</h3>
      <p class="text-sm text-slate-500 leading-relaxed mb-4">目前是直接雙擊開啟網頁（file://），瀏覽器不允許自動讀取 daily.json。<br>
      請點下方按鈕，選擇同資料夾的 daily.json 即可開始使用。<br>
      上傳到 GitHub Pages 或用本機伺服器開啟時，會自動載入，不需要手動選取。</p>
      <label class="${btn} inline-block bg-indigo-600 text-white">選取 daily.json
        <input type="file" accept=".json,application/json" class="hidden" onchange="pickJson(this)"></label></div>`;
    renderSide();
  }
}
boot();
