/* pron.js — 發音練習（重寫版）：詳解／核心單字／生詞本／句型 裡每一個 🔊 旁邊都多一個 🎙，隨時可以練習、評分、記錄最高分
   依賴（執行時才用到）：daily.js 的 S／save／esc／find／cur／speak／spStop；notes.js 的 dnToast／dnAu；
                        speak.js 的 skLog／skSR／skKeepGet／skKeepFree／SkPcmRec／skPcmOk／skPlayBlob／skStopPlay／skReleaseAudio／skAudioSession／
                                    skStopAll／skWordsH／skDiffH／skPctCls／skMsg／skCtl／skSeg／skPermHelp／skLogText／skLogCopy／skLogClear
                         speechmatch.js 的 skScoreCands（評分；同音字清單也在 speechmatch.js）
   載入順序：放在 daily.js 之後（daily.html 已加）。
   紀錄：S.pron[文字] = { b：最高分, n：練習次數, l：最近一次, t：時間 }（文字轉小寫、空白合併；同一個字不論在哪一篇都共用同一筆）
         另有 pl：聽的次數、az：Azure 評分的歷來最高分（另外單獨記；Azure 分數同時也照常算進 b／n）

   ───────── 這一版的設計（為什麼這樣寫） ─────────
   實測記錄（iPhone、加到主畫面）：沒有聽範例時，連續錄音、回放自己的錄音都正常；
   「聽範例」之後的第一次錄音：建立錄音用 AudioContext 卡 1.1～1.2 秒、麥克風串流 live 卻全是 0（peak=0）、語音辨識也同時聽不到，
   而且同一頁之內放掉再重取、切 audioSession 都救不回來（5 次恢復 0 次成功）。
   已排除：AudioContext 沒等 close() 完成（等完再多等 900ms 一樣壞）、track.enabled=false（錄音前已改回 true）。
   目前最可疑：詳解的 vplay 會建一個帶 mp3 src 的 <audio> 元素。舊版只攔下 play()，元素本身仍然載入了 src，之後在「開始錄音那一刻」才被拆掉。
   所以這一版：
   ① 聽範例時，在 vplay 執行的那一瞬間暫時換掉 Audio 建構子與 HTMLMediaElement.src 的 setter：只記下網址，元素不載入任何東西；
      再攔下 play()，用我們自己的 Web Audio 播放。（S.prDefuse = 0 可關掉這層，S.prGate = 0 整套關掉，對照測試用）
   ② 範例播放、回放自己的錄音、錄音三者用明確的狀態分開（PR.ex／SK.playing／PR.st），任何一個沒結束完，其他兩個的按鈕都鎖住。
      不再用 setTimeout 在「點麥克風」時偷等（iOS 的語音辨識 start() 必須在使用者手勢內同步呼叫）。
   ③ 不再用 track.enabled=false 當播放時靜音（錄音器停止後本來就沒人在收音）。
   ④ 麥克風偵測到全靜音（peak=0）就立刻停下並明講「被 iOS 卡住」＋重新載入按鈕，不再自動重試（實測重試沒有一次成功，只會讓人乾等）。
   ⑤ 靜音辨識結果不再放掉常駐麥克風串流（speak.js 實測：放掉再重取＝全靜音，這是造成壞掉的路徑，不是修復的路徑）。
   ⑥ 除錯記錄新增：攔到的 <audio> 網址、建錄音器耗時、串流狀態、檢查失敗時的 track 狀態。 */

/* ===== 同字不同音（原 hetero.js，2026-12 併入 pron.js）===== 同字不同音（heteronym）：同一個拼法，因詞性或意思不同而念法不同（record 名詞 /ˈrekərd/、動詞 /rɪˈkɔːrd/；contract、address、progress、object、subject、estimate、update…）
   不改 notes.js：詳解頁畫好後，由這支檔案在畫面上「補丁」：
     ① 偵測：詳解的 pos_uses／senses 裡，同一個字（w，沒有就用原形／本字）有 2 種以上不同音標 → 這些項目算「同字不同音」。
        比對時忽略 ／ ː ˌ 與弱母音差異（ɪ ə ɚ ʌ 視為同一個），重音位置與其他母音不同才算（estimate 的 /ˈestəmət/ 與 /ˈestɪmət/ 算同一種念法）。
        另外：兩個音標若只是「一個等於另一個再多幾個字尾音」（revise /rɪˈvaɪz/ 與 revised /rɪˈvaɪzd/），是不同拼法的字，不算同字不同音（htSfx）。
     ② 音檔：這些項目的 🔊 後綴改用 _hp{k}（詞性第 k 筆）／_hs{k}（多義第 k 筆），去 audio/daily/vocab/{字}_hp1.mp3 找專屬音檔；
        不再播共用單字庫 words/{字}.mp3（那個檔只錄了一種念法）。這個後綴不在 notes.js 的 DN_WORD_SUF 裡，所以 vplay 不用改。
     ③ 念什麼：不是只念單字，而是「帶詞性的小片語」——名詞 the record、動詞 to record、形容詞 very alternate；
        這樣 TTS（Azure／Kokoro／瀏覽器）才會依上下文念出正確的那一種。auto_speech_產生語音mp3.py 的 MAKE_HET 用同一套規則（HET_CARRIER）。
        這個片語同時是 🔊 的備用機器發音，也是 🎙 練習要念的文字，所以每個念法的練習分數各記各的。
     ④ 沒有專屬音檔時，🔊 角落顯示 ⚠（備用機器發音仍是帶詞性的片語，通常念得對），執行 auto_speech_產生語音mp3.py daily 補錄就會消失。
     ⑤ 標題下方顯示「📢 同字不同音：n. /…/　v. /…/」。
   與 auto_speech_產生語音mp3.py 的 het_items() 規則必須一致（改一邊要改另一邊）。 */
const HT_CARRIER = { n: 'the ', v: 'to ', adj: 'very ' };
const HT_CARRIER_W = { overall: { adj: 'the ' } }; // 單字專屬前綴（優先於 HT_CARRIER）：不分程度的形容詞（overall）不能用 very，改念 the overall；pron.js 的 prHetInfo 會在 the 找不到名詞時改當形容詞；auto_speech_產生語音mp3.py 的 HET_CARRIER 也要加同一份
const htArr = a => Array.isArray(a) ? a : (a ? [a] : []);
const htIpaN = s => String(s || '').toLowerCase().replace(/[\/\s]/g, '').replace(/[ːˌ]/g, '').replace(/[ɪəɚʌᵻ]/g, 'ə');
const htSfx = (a, b) => a !== b && ((b.startsWith(a) && b.length - a.length <= 3) || (a.startsWith(b) && a.length - b.length <= 3)); // 只差字尾（revise／revised）不算不同念法；與 auto_speech_產生語音mp3.py 的 ipa_sfx 一致
function htSay(w, pos, label) { const m = String(pos || '').toLowerCase().match(/[a-z]+/), k = m ? m[0] : ''; if (k === 'v' && label) return (/第三人稱/.test(label) ? 'she ' : '') + w; /* forms：動詞第三人稱用 she presents；過去式等不會撞音，不加前綴 */ const ov = HT_CARRIER_W[String(w).toLowerCase()]; return ((ov && ov[k]) || HT_CARRIER[k] || '') + w; }
const HT_C = new WeakMap();
function htHet(e) { // → Map('pos_uses:0' → { w, ipa, pos, say })；沒有同字不同音 → 空 Map
  if (!e || typeof e !== 'object') return new Map();
  if (HT_C.has(e)) return HT_C.get(e);
  const out = new Map(), base = String(e.lemma || e.text || e.word || '').trim(), grp = new Map();
  if (!e.type || e.type === 'word') ['pos_uses', 'senses', 'forms'].forEach(blk => htArr(e[blk]).forEach((o, i) => {
    if (!o || typeof o !== 'object' || !o.ipa) return;
    const w = String(o.w || base).trim(); if (!w) return;
    const k = w.toLowerCase(); if (!grp.has(k)) grp.set(k, []); grp.get(k).push({ blk, i, w, o });
  }));
  grp.forEach(list => {
    const vs = [...new Set(list.map(r => htIpaN(r.o.ipa)))];
    if (!vs.some((a, i) => vs.some((b, j) => j > i && !htSfx(a, b)))) return; // 沒有真正不同的念法（含只差字尾）→ 不算同字不同音
    list.forEach(r => out.set(r.blk + ':' + r.i, { w: r.w, ipa: r.o.ipa, pos: r.o.pos || '', zh: r.o.zh || '', say: htSay(r.w, r.o.pos, r.o.label) }));
  });
  HT_C.set(e, out); return out;
}
if (typeof DN_AUSUF === 'object') { DN_AUSUF._hp = '詞性念法（同字不同音）'; DN_AUSUF._hs = '多義念法（同字不同音）'; DN_AUSUF._hf = '屈折形念法（同字不同音）'; } // 🔧 音檔修復面板的名稱

/* ⑥ 易混淆字的單字 🔊：共用庫 words/{字}.mp3 只看拼法（resume 可能錄的是名詞「履歷」）。
   若這個字在別的詳解裡是同字不同音，就依易混淆那一筆的 ipa，改播相符念法的專屬音檔（例：vocab/resume_hp2.mp3）。 */
function htPatchCf(root, D) {
  htArr(D.e.confusable).forEach(c => {
    if (!c || !c.word || !c.ipa) return;
    const src = dnFindExtraAny(D.x, c.word); if (!src) return;
    const hit = [...htHet(src)].find(([, h]) => dnNorm(h.w) === dnNorm(c.word) && htIpaN(h.ipa) === htIpaN(c.ipa)); if (!hit) return;
    const [blk, i] = hit[0].split(':'), h = hit[1], suf = { pos_uses: '_hp', senses: '_hs', forms: '_hf' }[blk] + (+i + 1);
    root.querySelectorAll('button[onclick^="vplay("]').forEach(b => {
      const oc = b.getAttribute('onclick') || '', m = /^vplay\('([^']*)',[^,]*,\s*'([^']*)'/.exec(oc);
      if (!m || !DN_WORD_SUF.test(m[2]) || dnNorm(b.dataset.w) !== dnNorm(c.word)) return; // 只改「念單字本身」的按鈕，例句不動
      b.setAttribute('onclick', `vplay('${m[1]}', this.dataset.t, '${suf}', this.dataset.w)`);
      b.dataset.t = src.text || c.word; b.dataset.w = h.say; b.dataset.ipa = h.ipa; b.dataset.het = '1';
      b.dataset.pos = h.pos; b.dataset.zh = c.zh || h.zh;
      const mic = b.nextElementSibling;
      if (mic && mic.classList.contains('pr-mic')) { mic.dataset.pt = h.say; try { prRefreshBadges(); } catch (e) {} }
    });
  });
}

function htPatch() {
  const root = document.getElementById('detail-text');
  if (typeof cur === 'undefined' || cur.view !== 'detail' || !root) return;
  let D = null; try { D = dnDetailData(); } catch (e) {}
  if (!D || !D.e) return;
  htPatchCf(root, D);
  const het = htHet(D.e);
  root.querySelectorAll('button[onclick^="vplay("]').forEach(b => {
    const oc = b.getAttribute('onclick') || '', m = /'(_pw|_sw|_f)(\d+)'/.exec(oc); // _f＝屈折變化的字（_fx 是例句，不會被比對到）
    if (m) { // 詞性／多義／屈折形的單字 🔊 → 專屬念法
      const T = { _pw: ['pos_uses:', '_hp'], _sw: ['senses:', '_hs'], _f: ['forms:', '_hf'] }[m[1]];
      const h = het.get(T[0] + (+m[2] - 1)); if (!h) return;
      b.setAttribute('onclick', oc.replace(m[0], `'${T[1]}${m[2]}'`));
      b.dataset.w = h.say; b.dataset.ipa = h.ipa; b.dataset.het = '1';
      b.dataset.pos = h.pos; b.dataset.zh = h.zh; // 🎙 練習視窗顯示這一筆自己的詞性與中文（pron.js 讀 data-pos／data-zh）
      const mic = b.nextElementSibling; // pron.js 若已經補了 🎙，改成練習這個片語
      if (mic && mic.classList.contains('pr-mic')) { mic.dataset.pt = h.say; try { prRefreshBadges(); } catch (e) {} }
    }
  });
  root.querySelectorAll('button[data-het]').forEach(b => { // 有沒有專屬音檔（audio/daily/vocab/index.json 還沒讀到就先不標）
    const m = /'(_h[psf]\d+)'/.exec(b.getAttribute('onclick') || ''); if (!m) return;
    const miss = !!(typeof VA !== 'undefined' && VA.files && !VA.files.has(dnSlug(b.dataset.t) + m[1] + '.mp3'));
    if (miss) b.dataset.nomp3 = '1'; else delete b.dataset.nomp3;
  });
  if (het.size && !root.querySelector('#ht-het')) { // 標題下方：各念法一覽
    const h2 = root.querySelector('header h2'); if (!h2) return;
    const seen = new Set(), pairs = [];
    het.forEach(h => { const k = h.pos + '|' + htIpaN(h.ipa); if (!seen.has(k)) { seen.add(k); pairs.push(h); } });
    const p = document.createElement('p'); p.id = 'ht-het'; p.className = 'mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed';
    p.innerHTML = `<span class="text-[0.6875rem] font-semibold rounded px-1.5 py-0.5 bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 align-middle">📢 同字不同音</span> ${pairs.map(h => `${h.pos ? `<i>${esc(h.pos)}</i> ` : ''}<span class="text-slate-500">${esc(h.ipa)}</span>`).join('　')}<span class="block text-xs text-slate-400">下面各詞性／意思的 🔊 念的是帶詞性的小片語（例如 to record），角落出現 ⚠＝還沒有專屬音檔，先用機器念。</span>`;
    h2.after(p);
  }
}
(function () {
  let q = 0;
  const run = () => { q = 0; try { htPatch(); } catch (e) { console.error(e); } };
  const start = () => {
    const m = document.getElementById('main'); if (!m) return;
    new MutationObserver(() => { if (!q) q = requestAnimationFrame(run); }).observe(m, { childList: true, subtree: true });
    run(); setTimeout(run, 1500); // 音檔清單（index.json）通常比第一次畫面晚到：再補標一次 ⚠
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

/* ===== 發音練習 ===== */

const PR = {
  text: '', key: '', src: null,
  st: 'idle',   // 錄音：idle／prep（準備中）／rec（錄音中）／proc（辨識中）
  ex: '',       // 範例播放：''／play（播放中）／settle（已停，等音訊系統放掉）
  final: '', interim: '', alts: [], confs: [], candCf: [], cands: null, err: '', res: null, nb: false, dbg: false, dead: false, fail: 0,
  sr: null, tk: 0, restart: 0, stopping: false, srEnd: null, timer: null, wd: null, wdN: 0, everUp: false, rsT: [], srN: 0, t0: 0, keep: null,
  mr: null, stream: null, chunks: [], mime: '', mrDone: null, blob: null, mt: null, pk: 0, blk: 0, relT: null,
  exTk: 0, exEl: null, exCtx: null, exNode: null, exTts: false, exOwn: false, exT: null, gate: null, gateSkip: false, abuf: new Map(), holdUntil: 0 };
const prNorm = t => String(t == null ? '' : t).trim().toLowerCase().replace(/\s+/g, ' ');
const prWc = t => (String(t).match(/\S*[A-Za-z0-9]\S*/g) || []).length;
/* ---------- 音標：從資料裡找這個字的 ipa（核心單字、詳解、屈折變化、相關字、衍生字、多詞性、多義、重點字詞、易混淆、近義、常用搭配） ---------- */
let PR_IPA = null, PR_IPA_N = -1;
const prArts = () => ((typeof DATA !== 'undefined' && Array.isArray(DATA)) ? DATA : []).concat((typeof LIB !== 'undefined' && LIB) ? [LIB] : []); // 全部文章＋TSL 字庫（字庫不在 DATA 裡）
function prIpaMap() { // 全部文章的 {單字(小寫): [音標…]}；資料筆數變了才重建
  const D = prArts();
  if (PR_IPA && PR_IPA_N === D.length) return PR_IPA;
  const m = new Map(), add = (w, ipa) => {
    w = prNorm(w); ipa = String(ipa || '').trim(); if (!w || !ipa) return;
    const a = m.get(w) || []; if (!a.includes(ipa)) a.push(ipa); m.set(w, a);
  };
  D.forEach(x => {
    (x.vocab || []).forEach(v => v && add(v.word, v.ipa));
    (x.extra_vocab || []).forEach(e => {
      if (!e || typeof e !== 'object') return;
      add(e.text || e.word, e.ipa);
      ['forms', 'family', 'derived', 'key_words'].forEach(k => (Array.isArray(e[k]) ? e[k] : []).forEach(o => o && typeof o === 'object' && add(o.w, o.ipa)));
      ['pos_uses', 'senses'].forEach(k => (Array.isArray(e[k]) ? e[k] : []).forEach(o => o && typeof o === 'object' && add(o.w || e.lemma || e.text || e.word, o.ipa)));
      ['confusable', 'similar', 'collocations'].forEach(k => (Array.isArray(e[k]) ? e[k] : []).forEach(o => o && typeof o === 'object' && add(o.word || o.phrase || o.p, o.ipa)));
    });
  });
  PR_IPA = m; PR_IPA_N = D.length; return m;
}
function prIpaOf(text) { // 單字／片語本身有音標就用它；片語（2～4 字）沒有時逐字列出查得到的音標；句子、全都查不到 → 空字串
  try {
    const m = prIpaMap(), own = m.get(prNorm(text)), n = prWc(text);
    if (own) return own.slice(0, 3).join('　／　');
    if (n < 2 || n > 4 || /[.?!]$/.test(String(text).trim())) return '';
    const ws = String(text).trim().split(/\s+/), got = ws.map(w => (m.get(prNorm(w)) || [])[0]);
    if (!got.some(Boolean)) return '';
    return ws.map((w, i) => got[i] || `${w}（無音標）`).join('　');
  } catch (e) { return ''; }
}
/* ---------- 中文翻譯：練習視窗在英文下面顯示。資料裡有「英文＋中文」成對的地方都會收進來（核心單字、詳解的例句／搭配／屈折／近義／易混淆／多詞性／多義、句子詳解、別篇的用法 usages.ctx＋ctx_zh），用英文原文（小寫、空白合併）對照；找不到就不顯示。 */
let PR_ZH = null, PR_ZH_N = -1;
function prZhMap() {
  const D = prArts();
  const sig = D.length * 100000 + D.reduce((n, x) => n + ((x && x.extra_vocab) ? x.extra_vocab.length : 0) + ((x && x.vocab) ? x.vocab.length : 0), 0);
  if (PR_ZH && PR_ZH_N === sig) return PR_ZH;
  const m = new Map(), add = (en, zh) => {
    en = prNorm(en); zh = String(zh == null ? '' : zh).trim();
    if (!en || !zh || !/[\u4e00-\u9fff]/.test(zh) || m.has(en)) return;   // 先寫入的優先；中文一定要有漢字
    m.set(en, zh);
  };
  const walk = (o, d) => {
    if (!o || typeof o !== 'object' || d > 6) return;
    if (Array.isArray(o)) { o.forEach(v => walk(v, d + 1)); return; }
    if (typeof o.en === 'string' && o.en_zh) add(o.en, (o.zh ? o.zh + '\n' : '') + '（' + o.en_zh + '）');   // 英文解說：第一行是這個字（或這個詞性／意思）的中文 zh，第二行是英文解說的翻譯 en_zh（加括號）；先寫入的優先，所以放在下面 o.zh 那行前面
    if (typeof o.en === 'string' && o.zh) add(o.en, o.zh);
    const w = o.w || o.word || o.phrase; if (typeof w === 'string' && o.zh) add(w, o.zh);
    if (typeof o.ctx === 'string' && o.ctx_zh) add(o.ctx, o.ctx_zh);
    for (const k in o) { const v = o[k]; if (v && typeof v === 'object') walk(v, d + 1); }
  };
  D.forEach(x => { // 第一輪：核心單字與詳解本身（單字／片語／句子的 text＋zh）優先
    (x.vocab || []).forEach(v => v && add(v.word, v.zh));
    (x.extra_vocab || []).forEach(e => e && typeof e === 'object' && add(e.text || e.word, e.zh));
  });
  D.forEach(x => (x.extra_vocab || []).forEach(e => { // 單字／片語詳解的 ctx_zh＝「所在句」的中文：英文句子由文章原文找出（與詳解頁、練習視窗同一份 dnFullCtx）
    if (!e || typeof e !== 'object' || !e.ctx_zh || e.type === 'sentence' || typeof dnFullCtx !== 'function') return;
    try { const c = dnFullCtx(x, e.text, null, e.type); if (c) add(c, e.ctx_zh); } catch (err) {}
  }));
  D.forEach(x => (x.extra_vocab || []).forEach(e => walk(e, 0)));   // 第二輪：詳解裡面成對的例句、搭配、別篇的用法…
  D.forEach(x => { // 第三輪：文章原文逐句對照整篇中文——英文句數＝中文句數才用（對不上整篇就不用，寧可不顯示也不顯示錯的）
    if (!x || x.library || typeof x.passage !== 'string' || typeof x.zh !== 'string') return;
    const AB = /\b(Mr|Mrs|Ms|Dr|Inc|Ltd|Co|St|No|U\.S|[AP]\.M)\./gi;
    const es = x.passage.replace(AB, s => s.replace(/\./g, '\u0001')).split(/(?<=[.!?])\s+|\n+/).map(s => s.replace(/\u0001/g, '.').trim()).filter(Boolean);
    const zs = x.zh.split(/(?<=[。！？][」”]?)\s*|\n+/).map(s => s.trim()).filter(Boolean);
    if (es.length !== zs.length) return;
    es.forEach((en, i) => {
      add(en, zs[i]);
      const en2 = en.replace(/^[A-Z][A-Za-z ]{0,20}:\s*/, ''), zh2 = zs[i].replace(/^[^：。]{1,6}：\s*/, '');   // 去掉 Man:／Woman:（男：／女：）的版本，所在句有沒有帶說話者都對得到
      if (en2 !== en && zh2 !== zs[i]) add(en2, zh2);
    });
  });
  PR_ZH = m; PR_ZH_N = sig; return m;
}
function prZhOf(text) { try { return prZhMap().get(prNorm(text)) || (window.dpZhOf ? window.dpZhOf(text) : ''); } catch (e) { return ''; } }
/* ---------- 詞性：中文翻譯旁邊顯示（n.／v.／adj. …）。從核心單字、詳解（主字、多詞性、多義、屈折、同字族、相關字、重點字詞）收集 {字: [{pos, zh}]}；
   同一個字有多個詞性時，優先挑「中文翻譯相同」的那一筆；對不到就把出現過的詞性都列出（n. / v.）。句子、超過 3 個字的片語不顯示。 */
let PR_POS = null, PR_POS_N = -1;
function prPosMap() {
  const D = prArts();
  const sig = D.length * 100000 + D.reduce((n, x) => n + ((x && x.extra_vocab) ? x.extra_vocab.length : 0) + ((x && x.vocab) ? x.vocab.length : 0), 0);
  if (PR_POS && PR_POS_N === sig) return PR_POS;
  const m = new Map(), arr = a => Array.isArray(a) ? a : [];
  const add = (w, pos, zh) => {
    w = prNorm(w); pos = String(pos == null ? '' : pos).trim(); zh = String(zh == null ? '' : zh).trim();
    if (!w || !pos) return;
    const a = m.get(w) || []; if (!a.some(o => o.pos === pos && o.zh === zh)) a.push({ pos, zh }); m.set(w, a);
  };
  D.forEach(x => {
    arr(x.vocab).forEach(v => v && add(v.word, v.pos, v.zh));
    arr(x.extra_vocab).forEach(e => {
      if (!e || typeof e !== 'object') return;
      const base = e.lemma || e.text || e.word;
      add(e.text || e.word, e.pos, e.zh);
      ['forms', 'family', 'derived', 'key_words'].forEach(k => arr(e[k]).forEach(o => o && typeof o === 'object' && add(o.w, o.pos, o.zh)));
      arr(e.pos_uses).forEach(o => o && typeof o === 'object' && add(o.w || base, o.pos, o.zh));
      arr(e.senses).forEach(o => o && typeof o === 'object' && add(base, o.pos, o.zh));
    });
  });
  PR_POS = m; PR_POS_N = sig; return m;
}
function prPosOf(text, zh, het) { // 找不到回傳空字串；het＝同字不同音（念的是 the record／to record，要先去掉前面的小字）
  try {
    let t = prNorm(text); if (het) t = t.replace(/^a\s+(record)\s+high$/, '$1').replace(/^(the|to|very)\s+/, '');
    if (prWc(t) > 3) return '';
    const a = prPosMap().get(t); if (!a || !a.length) return '';
    const hit = zh ? a.filter(o => o.zh && o.zh === zh) : [];
    return [...new Set((hit.length ? hit : a).map(o => o.pos))].join(' / ');
  } catch (e) { return ''; }
}
/* ---------- 英文解釋的詞性：練習「英文解釋」那一項（主字 en／en2、多詞性 en、多義 en）時，在英文上方顯示它的詞性（n.／v.／adj. …）。
   用英文原文（小寫、空白合併）對照；同一句英文對到多個詞性就都列出。找不到就不顯示。 */
let PR_ENP = null, PR_ENP_N = -1;
function prEnPosMap() {
  const D = prArts();
  const sig = D.length * 100000 + D.reduce((n, x) => n + ((x && x.extra_vocab) ? x.extra_vocab.length : 0) + ((x && x.vocab) ? x.vocab.length : 0), 0);
  if (PR_ENP && PR_ENP_N === sig) return PR_ENP;
  const m = new Map(), arr = a => Array.isArray(a) ? a : [];
  const add = (en, pos) => {
    en = prNorm(en); pos = String(pos == null ? '' : pos).trim();
    if (!en || !pos) return;
    const a = m.get(en) || []; if (!a.includes(pos)) a.push(pos); m.set(en, a);
  };
  D.forEach(x => {
    arr(x.vocab).forEach(v => v && typeof v === 'object' && add(v.en, v.pos));
    arr(x.extra_vocab).forEach(e => {
      if (!e || typeof e !== 'object' || e.type === 'sentence') return;
      add(e.en, e.pos); add(e.en2, e.pos);
      arr(e.pos_uses).forEach(o => o && typeof o === 'object' && add(o.en, o.pos));
      arr(e.senses).forEach(o => o && typeof o === 'object' && add(o.en, o.pos));
    });
  });
  PR_ENP = m; PR_ENP_N = sig; return m;
}
function prEnPosH(text) { // 練習視窗：英文解釋上方的詞性小標籤（不是英文解釋、或查不到詞性＝空字串）
  try {
    const a = prEnPosMap().get(prNorm(text)); if (!a || !a.length) return '';
    return `<p class="mb-1"><span class="inline-block align-middle text-xs font-semibold rounded px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">${esc(a.join(' / '))}</span></p>`;
  } catch (e) { return ''; }
}
/* ---------- 👁 這是哪個字？：練習「英文解釋」時先不說是哪個單字，讓人猜；按按鈕、或念完有分數，才顯示單字、詞性、中文、🔊。
   語音練習和詳解頁的 🎙 都一樣。PR.hk＝已經按開的那一題（換題就清掉，自動藏回去）。 */
let PR_DEF = null, PR_DEF_N = -1;
function prDefMap() { // {英文解釋(小寫): [{ w 單字, h 所屬詳解, pos, zh }]}
  const D = prArts();
  const sig = D.length * 100000 + D.reduce((n, x) => n + ((x && x.extra_vocab) ? x.extra_vocab.length : 0) + ((x && x.vocab) ? x.vocab.length : 0), 0);
  if (PR_DEF && PR_DEF_N === sig) return PR_DEF;
  const m = new Map(), arr = a => Array.isArray(a) ? a : [], s = v => String(v == null ? '' : v).trim();
  const add = (en, w, h, pos, zh) => {
    en = prNorm(en); w = s(w); if (!en || !w) return;
    const a = m.get(en) || []; if (!a.some(o => prNorm(o.w) === prNorm(w) && prNorm(o.h) === prNorm(h))) a.push({ w, h: s(h), pos: s(pos), zh: s(zh) }); m.set(en, a);
  };
  D.forEach(x => {
    if (!x) return;
    arr(x.extra_vocab).forEach(e => {
      if (!e || typeof e !== 'object' || e.type === 'sentence') return;
      const h = e.text || e.word, base = e.lemma || h;
      add(e.en, h, h, e.pos, e.zh); add(e.en2, h, h, e.pos, e.zh);
      arr(e.pos_uses).forEach(o => o && typeof o === 'object' && add(o.en, o.w || base, h, o.pos, o.zh));
      arr(e.senses).forEach(o => o && typeof o === 'object' && add(o.en, base, h, o.pos, o.zh));
    });
    arr(x.vocab).forEach(v => v && typeof v === 'object' && add(v.en, v.word, v.word, v.pos, v.zh));
  });
  PR_DEF = m; PR_DEF_N = sig; return m;
}
function prDefOf() { // 目前這一題是英文解釋 → 它是哪個字（可能不只一個）；不是英文解釋回 null
  try {
    if (!PR.src || PR.back) return null;
    const x = VP.L ? VP.L[VP.i] : null, head = x ? x.w : PR.src.dataset.t || '';
    if (x ? x.y !== 'd' && x.y !== 's' : !/'_(en2?|pe\d+|se\d+)'/.test(PR.src.getAttribute('onclick') || '')) return null;
    let a = prDefMap().get(PR.key) || []; const own = head ? a.filter(o => prNorm(o.h) === prNorm(head)) : []; if (own.length) a = own;
    if (!a.length && head && (!x || x.y === 'd')) a = [{ w: head, h: head, pos: '', zh: '' }];
    const seen = new Set(); a = a.filter(o => !seen.has(prNorm(o.w)) && seen.add(prNorm(o.w))).slice(0, 3);
    return a.length ? a : null;
  } catch (e) { console.error(e); return null; }
}
const prDefShown = () => PR.hk === PR.key || !!(PR.res && !PR.res.none);
function prDefH(a) {
  if (!a) return '';
  if (!prDefShown()) return `<p class="mb-3"><button onclick="prDefShow()" class="${skCtl}">👁 這是哪個字？</button></p>`;
  return `<div class="mb-3 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 space-y-1.5">${a.map((o, i) => { const ip = prIpaOf(o.w); return `<div class="flex flex-wrap items-center gap-2"><button onclick="prDefGo(${i})" title="看詳解" class="text-xl font-bold underline underline-offset-2 cursor-pointer">${esc(o.w)}</button><button onclick="prDefSay(${i})" class="${skCtl}" aria-label="聽單字發音">🔊</button>${ip ? `<span class="text-sm text-slate-500">${esc(ip)}</span>` : ''}<span class="text-sm">${esc([o.pos, o.zh || prZhOf(o.w)].filter(Boolean).join('　'))}</span></div>`; }).join('')}<p class="text-xs text-slate-400">點單字${VP.L ? '看詳解，按「返回」會回到這一題' : '關掉視窗，回到詳解'}</p></div>`;
}
const prDefZh = z => { const i = String(z || '').indexOf('\n（'); return i >= 0 ? z.slice(i + 1) : z ? '（這個字的中文先藏著，按「這是哪個字？」再看）' : ''; }; // 還在猜：中文只留英文解釋的翻譯，不顯示單字本身的中文
function prDefShow() { PR.hk = PR.key; prRender(); }
function prDefSay(i) { const o = (prDefOf() || [])[i]; if (o) prSayText(o.w); }
function prDefGo(i) { // 看詳解：語音練習先記住做到哪一題（vpB），從詳解按「返回」時由 voicepick.js 的 vpAgain 接著做
  const o = (prDefOf() || [])[i]; if (!o) return;
  if (PR.st !== 'idle') { try { dnToast('錄音／辨識中，結束後再看詳解'); } catch (e) {} return; }
  if (!VP.L) { prClose(); return; } // 詳解頁開的視窗：後面就是這個字的詳解
  vpEnd('keep'); prClose();
  if (VPEMB) window.parent.vpGoWord(o.h || o.w); else prVocab(o.h || o.w);
}
const prBest = k => ((S.pron || {})[k] || {}).b || 0;

/* ---------- 紀錄 ---------- */
function prRecord(key, pct) { // 回傳：這次是不是新的最高分（第一次練習不算「破紀錄」）
  S.pron = S.pron || {};
  const o = S.pron[key] || { b: 0, n: 0 }, first = !o.n, nb = pct > o.b && !first;
  o.n++; o.l = pct; o.t = Date.now(); if (pct > o.b) o.b = pct;
  S.pron[key] = o; save();
  return nb;
}
const prAzBest = k => ((S.pron || {})[k] || {}).az || 0;
function prRecordAz(key, pct) { // 單獨記 Azure 評分的歷來最高分（az）；算進評分與進度的部分由 prRecord 另外記。回傳：是不是打破之前的 Azure 最高分
  const old = prAzBest(key); if (!(pct > old)) return false;
  S.pron = S.pron || {};
  const o = S.pron[key] || { b: 0, n: 0 };
  o.az = pct; S.pron[key] = o; save();
  return old > 0;
}
const prBadge = (key, extra) => { // 小徽章：最高分；沒練習過就不顯示
  const b = prBest(key);
  return `<span class="pr-badge ml-0.5 align-middle text-[10px] font-bold rounded px-1 py-0.5 ${b ? skPctCls(b) : 'hidden'}" data-k="${esc(key)}" title="最高分${extra || ''}">${b ? b : ''}</span>`;
};
function prMicMark(m, k) { // 詳解頁：🎙 圖示保留，底色依最高分填「綠／紅」比例（CSS 讀 --p；沒練習過＝原本的底色）
  const b = prBest(k);
  if (b) { m.dataset.sc = b; m.style.setProperty('--p', Math.min(100, b) + '%'); m.title = '最高分 ' + b + '%（綠色＝分數比例）'; }
  else { delete m.dataset.sc; m.style.removeProperty('--p'); m.title = '練習發音（評分並記錄最高分）'; }
  const z = prAzBest(k); if (z) m.title += ' · Azure 最高 ' + z + '%';
}
/* 聽力次數：S.pron[文字].pl＝在詳解頁按 🔊 播放的次數（存在同一筆紀錄裡，跟著最高分一起同步）；5 次＝滿格 */
const PR_PL_FULL = 3;
const prPlays = k => ((S.pron || {})[k] || {}).pl || 0;
function prPlayCount(k) { // 記一次播放
  if (!k) return;
  S.pron = S.pron || {};
  const o = S.pron[k] || { b: 0, n: 0 };
  o.pl = (o.pl || 0) + 1; S.pron[k] = o; save();
  try { prRefreshBadges(); } catch (e) {}
}
function prSpkMark(b, k) { // 🔊：圖示保留，底色依播放次數填綠／紅（PR_PL_FULL 次滿格）
  const n = prPlays(k);
  if (n) { b.dataset.pl = n; b.style.setProperty('--p', Math.min(100, n / PR_PL_FULL * 100) + '%'); b.title = '已播放 ' + n + ' 次（' + PR_PL_FULL + ' 次滿格）'; }
  else { delete b.dataset.pl; b.style.removeProperty('--p'); b.removeAttribute('title'); }
}
/* ---------- 單字卡百分比：這個字「詳解頁」所有語音練習項目的總分 ----------
   項目＝詳解頁每個 🎙（單字、原形、詞性、多義、屈折、同字族、搭配、同義改寫、例句、重點字詞、易混淆、近義、相關字…，
   寫法與 notes.js 的 dnRenderDetail 一致；相同文字只算一項）。
   🎙 總分＝各項最高分加總 ÷ 全部項目數，沒練習的算 0；🔊 總進度＝各項 min(聽的次數, PR_PL_FULL)/PR_PL_FULL 加總 ÷ 全部項目數。
   核心單字卡、我的入庫卡、入庫總覽列、詳解頁標題的 🔊🎙 旁邊都是這個總分（卡片的 🔊 帶 data-vq＝文章 id，再加 data-vi＝核心單字序號 或 data-vw＝單字文字）。 */
function prDetailKeys(x, v) {
  const ex = dnFindExtraAny(x, v.word), e = Object.assign({}, v, ex || {});
  e.text = v.word;
  const m = dnMarksOf(idOf(x)).find(q => dnKey(q.text) === dnKey(v.word));
  const T = (ex && ex.type) || (m && m.type) || (/\s/.test(v.word) ? 'phrase' : 'word'), out = new Map();
  const add = t => { t = String(t == null ? '' : t).replace(/\s+/g, ' ').trim(); if (/[A-Za-z0-9]/.test(t)) out.set(prNorm(t), t); };
  const arr = a => Array.isArray(a) ? a : (a ? [a] : []);
  const obj = a => arr(a).filter(o => o && typeof o === 'object');
  const exEn = o => { if (o && o.example && o.example.en) add(o.example.en); };
  add(e.text);
  if (e.en) add(e.en); if (e.en2) add(e.en2);
  let ctx = typeof dnFullCtx === 'function' ? dnFullCtx(x, e.text, m, T) : (m && m.ctx); // 與 notes.js 詳解頁同一份判斷（完整一句）
  if (!ctx && T !== 'sentence') { const p = String(x.passage || ''), i = p.toLowerCase().indexOf(String(e.text).toLowerCase()); if (i >= 0) ctx = dnCtxOf(p, i, i + e.text.length, e.text); }
  if (ctx && T !== 'sentence') add(ctx);
  if (e.lemma && String(e.lemma).trim().toLowerCase() !== String(e.text).trim().toLowerCase()) add(e.lemma);
  const het = typeof htHet === 'function' ? htHet(e) : new Map(); // 同字不同音：念的是 the record／to record 這種片語（本檔的 htHet），各自記分
  arr(e.pos_uses).forEach((o, i) => { if (!o || typeof o !== 'object') return; const h = het.get('pos_uses:' + i); add(h ? h.say : (o.w || e.lemma || e.text)); exEn(o); });
  arr(e.senses).forEach((o, i) => { if (!o || typeof o !== 'object') return; const h = het.get('senses:' + i); add(h ? h.say : (e.lemma || e.text)); if (o.en) add(o.en); exEn(o); });
  arr(e.forms).forEach((o, i) => { if (!o || typeof o !== 'object') return; const h = het.get('forms:' + i); if (o.w) add(h ? h.say : o.w); exEn(o); });
  obj(e.derived).forEach(o => { if (o.w) add(o.w); });
  const cols = arr(e.collocations);
  cols.forEach(c => { add(typeof c === 'string' ? c : (c && (c.phrase || c.p)) || ''); });
  obj(e.says).forEach(o => { if (o.say) add(o.say); }); // ＋ 自訂發音
  arr(e.paraphrase).forEach(o => { if (o && typeof o === 'object' && o.en) add(o.en); });
  arr(e.examples).forEach(o => add(typeof o === 'string' ? o : o && o.en));
  cols.forEach(c => { if (c && typeof c === 'object' && c.example && c.example.en) add(c.example.en); });
  arr(e.key_words).forEach(o => { if (o && typeof o === 'object' && o.w) add(o.w); });
  obj(e.confusable).forEach(o => { add(o.word || o.phrase || ''); exEn(o); });
  obj(e.similar).forEach(o => { add(o.phrase || o.word || ''); exEn(o); });
  obj(e.family).forEach(o => { if (o.w) add(o.w); exEn(o); });
  return [...out.keys()];
}
function prDetailPct(qid, i, w) { // → { pct（🎙 總分）, pl（🔊 總進度 0–100）, done, heard, total }；沒練習過＝0。只有找不到這個項目時回傳 null。w＝單字文字（入庫卡／總覽用）；否則用核心單字序號 i
  try {
    const x = dnArt(qid); if (!x) return null;
    const v = (w != null && w !== '') ? { word: w } : (x.vocab && x.vocab[i]); if (!v) return null;
    const ks = prDetailKeys(x, v), total = ks.length; if (!total) return null;
    let sum = 0, done = 0, pl = 0, heard = 0;
    ks.forEach(k => {
      const b = prBest(k); if (b) { sum += b; done++; }
      const n = prPlays(k); if (n) { heard++; pl += Math.min(n, PR_PL_FULL) / PR_PL_FULL; }
    });
    return { pct: Math.round(sum / total), pl: Math.round(pl / total * 100), done, heard, total };
  } catch (e) { return null; }
}
const prTotCls = r => r ? (r.pct > 0 ? skPctCls(r.pct) : 'bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400') : 'hidden'; // 0 分用灰色
const prTotTitle = r => r ? `詳解語音練習總分（已練習 ${r.done}／${r.total} 項，沒練習的算 0 分）` : '';
const prCardBadge = (qid, i, w) => { // 單字卡／入庫卡：詳解語音練習總分（沒練習＝0）
  const r = prDetailPct(qid, i, w);
  return `<span class="pr-badge pr-total ml-0.5 align-middle text-[10px] font-bold rounded px-1 py-0.5 ${prTotCls(r)}" data-vq="${esc(qid)}"${w != null && w !== '' ? ` data-vw="${esc(w)}"` : ` data-vi="${i}"`} title="${prTotTitle(r)}">${r ? r.pct : ''}</span>`;
};
/* 卡片／詳解標題上的 🔊🎙：底色比例＝整份詳解的總和（🎙＝語音練習總分、🔊＝聽力總進度） */
function prMicMarkTot(m, r) {
  if (r && r.pct > 0) { m.dataset.sc = r.pct; m.style.setProperty('--p', Math.min(100, r.pct) + '%'); m.title = `詳解語音練習總分 ${r.pct}%（已練習 ${r.done}／${r.total} 項）`; }
  else { delete m.dataset.sc; m.style.removeProperty('--p'); m.title = '練習發音（詳解總分 0%）'; }
}
function prSpkMarkTot(b, r) {
  if (r && r.pl > 0) { b.dataset.pl = r.pl; b.style.setProperty('--p', Math.min(100, r.pl) + '%'); b.title = `詳解聽力總進度 ${r.pl}%（已聽 ${r.heard}／${r.total} 項，每項 ${PR_PL_FULL} 次滿格）`; }
  else { delete b.dataset.pl; b.style.removeProperty('--p'); b.title = `詳解聽力總進度 0%（每項 ${PR_PL_FULL} 次滿格）`; }
}
function prMarkPair(m, b) { // b＝🔊、m＝它後面的 🎙
  if (b.dataset.vq != null) { // 核心單字卡／入庫卡／詳解標題：顯示整個詳解的總分
    const r = prDetailPct(b.dataset.vq, +b.dataset.vi, b.dataset.vw);
    prMicMarkTot(m, r); prSpkMarkTot(b, r);
  } else { const k = prNorm(m.dataset.pt); prMicMark(m, k); prSpkMark(b, k); } // 其他：各自單獨
}
function prRefreshBadges() {
  try { dpBarsSoon(); } catch (e) {} // 文章頁五張卡片的進度條（daily.js）
  document.querySelectorAll('button.pr-mic').forEach(m => {
    const sp = m.previousElementSibling;
    if (sp && sp.matches && sp.matches('button[onclick^="vplay("],button[onclick^="speakPhrase("]')) prMarkPair(m, sp);
  });
  document.querySelectorAll('.pr-badge').forEach(el => {
    if (el.dataset.vq != null) { // 單字卡：詳解總分
      const r = prDetailPct(el.dataset.vq, +el.dataset.vi, el.dataset.vw);
      el.className = 'pr-badge pr-total ml-0.5 align-middle text-[10px] font-bold rounded px-1 py-0.5 ' + prTotCls(r);
      el.textContent = r ? r.pct : ''; el.title = prTotTitle(r);
      return;
    }
    const b = prBest(el.dataset.k);
    el.className = 'pr-badge ml-0.5 align-middle text-[10px] font-bold rounded px-1 py-0.5 ' + (b ? skPctCls(b) : 'hidden');
    el.textContent = b || '';
  });
}

/* ---------- 在每個 🔊 旁邊補上 🎙 ---------- */
function prTextOf(btn) {
  const oc = btn.getAttribute('onclick') || '';
  if (/^\s*vplay\(/.test(oc)) return btn.dataset.w || btn.dataset.t || '';
  const m = /^\s*speakPhrase\((\d+)\)/.exec(oc);
  if (m) { // 簡報句型：省略號不念（與 speakPhrase 相同）
    try { const x = find(cur.w, cur.d), p = x && x.presentation_phrases && x.presentation_phrases[+m[1]]; return p ? String(p.phrase).replace(/\.{2,}|…/g, ' ') : ''; } catch (e) { return ''; }
  }
  return '';
}
function prInject(root) {
  (root || document).querySelectorAll('button[onclick^="vplay("],button[onclick^="speakPhrase("]').forEach(b => {
    if (b.dataset.pr) return;
    b.dataset.pr = '1';
    const text = prTextOf(b).replace(/\s+/g, ' ').trim();
    if (!/[A-Za-z0-9]/.test(text)) return;
    const k = prNorm(text), m = document.createElement('button');
    m.type = 'button'; m.className = b.className.replace(/hover:text-indigo-\d+/g, 'hover:text-rose-600') + ' pr-mic';
    m.textContent = '🎙'; m.title = '練習發音（評分並記錄最高分）'; m.setAttribute('aria-label', '練習發音');
    m.dataset.pt = text;
    m.addEventListener('click', ev => { ev.stopPropagation(); prOpen(text, b); });
    b.after(m);
    prMarkPair(m, b); // 卡片／詳解標題（🔊 帶 data-vq）＝整份詳解的總和；其他＝各自單獨
    m.insertAdjacentHTML('afterend', b.dataset.vq != null ? prCardBadge(b.dataset.vq, +b.dataset.vi, b.dataset.vw) : prBadge(k)); // 🔊 帶 data-vq（＋data-vi 或 data-vw）：徽章顯示詳解總分
  });
}
/* ---------- 詳解頁底部的「📦 資料」：列出「要修改這個詳解時，該給 AI 哪些檔案」，每一項有「下載」鍵 ----------
   程式檔：從網站讀同資料夾的檔案（fetch），原檔名下載，直接當附件給 AI。
   daily.json 太大，不整份給：改下載「這個字的資料」（所在文章＋這個字的詳解）或「同字的所有資料」（處理同字不同發音／詞性用）。
   雙擊開啟（file://）時瀏覽器讀不到檔案，程式檔那幾項會提示改用 GitHub Pages／本機伺服器。 */
const prFKey = s => (typeof dnKey === 'function' ? dnKey(s) : prNorm(s));
const prFItem = a => ({ week: a.week, day: a.day, tag: a.tag });
const prFSlug = D => (typeof dnSlug === 'function' ? dnSlug(D.e.text) : 'item');
const prFOut = (name, text) => ({ name, text });
const prFJson = (name, o) => prFOut(name, JSON.stringify(o, null, 1));
function prFWord() { // 這個詳解：所在文章（文稿、核心單字）＋詳解資料（extra_vocab 的那一筆）
  const D = dnDetailData(); if (!D) throw new Error('找不到這個項目');
  const x = D.x, s = D.src || D.x, a = Object.assign(prFItem(x), { passage: x.passage });
  if (D.kind === 'vocab' && D.base) a.vocab = [D.base];
  if (D.kind === 'pp' && x.presentation_phrases) a.presentation_phrases = [x.presentation_phrases[D.i]];
  const items = [a];
  if (D.ex) { if (s === x) a.extra_vocab = [D.ex]; else items.push(Object.assign(prFItem(s), { extra_vocab: [D.ex] })); }
  return prFJson('ref_' + prFSlug(D) + '_word.json', { _說明: '從 daily.json 摘出的片段（格式同 items）：所在文章的文稿／核心單字，加上這個字的詳解（extra_vocab）。' + (D.ex ? '' : '這個字目前還沒有詳解資料。'), items });
}
function prFSame() { // 同一個字在所有文章裡的條目（核心單字、詳解，含詞形變化裡出現的）
  const D = dnDetailData(); if (!D) throw new Error('找不到這個項目');
  const k = prFKey(D.e.text), out = [];
  DATA.concat(typeof LIB !== 'undefined' && LIB ? [LIB] : []).forEach(a => {
    const v = (a.vocab || []).filter(q => prFKey(q.word) === k);
    const ev = (a.extra_vocab || []).filter(q => prFKey(q.text || q.word) === k || (q.forms || []).some(f => prFKey(f.w) === k));
    if (v.length || ev.length) { const o = prFItem(a); if (v.length) o.vocab = v; if (ev.length) o.extra_vocab = ev; out.push(o); }
  });
  return prFJson('ref_' + prFSlug(D) + '_all.json', { _說明: '所有文章裡出現「' + D.e.text + '」的條目（核心單字 vocab、詳解 extra_vocab；含詞形變化裡有它的）。共 ' + out.length + ' 篇。', items: out });
}
async function prFFetch(name) { const r = await fetch(name, { cache: 'no-store' }); if (!r.ok) throw new Error(name + ' 讀不到（HTTP ' + r.status + '）'); return prFOut(name, await r.text()); }
async function prFSpec() { const r = await fetch('daily.json', { cache: 'no-cache' }); if (!r.ok) throw new Error('daily.json 讀不到（HTTP ' + r.status + '）'); const j = await r.json(); if (!j || !j._spec) throw new Error('daily.json 裡沒有 _spec'); return prFJson('ref_daily_spec.json', j._spec); }
function prFRules() { // 修改詳解的完整提示詞（extra_vocab 的欄位規則＋現有詳解＋順序鎖定）
  const D = dnDetailData(); if (!D) throw new Error('找不到這個項目');
  const t = typeof dnRevisePrompt === 'function' ? dnRevisePrompt('') : '';
  if (!t) throw new Error('這個字還沒有詳解，沒有重整提示詞');
  return prFOut('ref_' + prFSlug(D) + '_revise_prompt.txt', t);
}
async function prFAudio() { // 這個詳解每一個 🔊：念的文字、檔案、狀態（和「🔧 音檔修復」同一套判斷）
  const D = dnDetailData(); if (!D) throw new Error('找不到這個項目');
  const slots = dnAuSlots(), orph = dnAuOrphans(slots), log = await dnAuLoadLog();
  await Promise.all(slots.map(r => dnAuState(r, log)));
  const zh = { ok: '正常', changed: '文字已更新，mp3 是舊的', replaced: '已手動覆蓋', norec: '沒有文字紀錄', miss: '沒有 mp3', clip: '播文章 mp3，不用錄' };
  return prFJson('ref_' + prFSlug(D) + '_audio.json', { _說明: '「' + D.e.text + '」詳解頁的音檔清單。', slots: slots.map(r => ({ 位置: r.label, 現在文字: r.text, 錄音時文字: r.old, 檔案: r.dir + r.name, 狀態: zh[r.state] })), 孤兒檔: orph.map(o => ({ 檔案: 'audio/daily/vocab/' + o.name, 理由: o.why })) });
}
const prFQCtx = () => { const C = typeof dnReviseCtx === 'function' ? dnReviseCtx() : null; if (!C || typeof qzWordQuizData !== 'function') throw new Error('找不到這個項目（需要新版 quiz.js 與 notes.js）'); return C; };
function prFQuiz() { const C = prFQCtx(); return prFJson('ref_' + dnSlug(C.text) + '_quiz.json', qzWordQuizData(C)); }
function prFCov() { const C = prFQCtx(); return prFJson('ref_' + dnSlug(C.text) + '_cov.json', qzWordCovData(C)); }
function prFDeep() { // 這個字的深入詳解（文法、用法、比較、短文）全文，含它自己附的練習題
  const D = dnDetailData(); if (!D) throw new Error('找不到這個項目');
  const recs = window.dpWordRecs ? window.dpWordRecs(D.e.text) : [];
  if (!recs.length) throw new Error('這個字還沒有深入詳解');
  return prFJson('ref_' + prFSlug(D) + '_deep.json', { _說明: '「' + D.e.text + '」的深入詳解（來自 word_deep.json；已被取代的舊版不列）。quiz＝這筆深入詳解自己附的練習題。', records: recs });
}
function prFBankPrompt(mode) { const C = prFQCtx(); return prFOut('ref_' + dnSlug(C.text) + (mode === 'update' ? '_bank_update_prompt.txt' : '_bank_new_prompt.txt'), qzWordBankPrompt(C, mode)); }
async function prFQuizSpec() { const r = await fetch('quiz_items.json', { cache: 'no-cache' }); if (!r.ok) throw new Error('quiz_items.json 讀不到（HTTP ' + r.status + '）'); const j = await r.json(); if (!j || !j._spec) throw new Error('quiz_items.json 裡沒有 _spec'); return prFJson('ref_quiz_items_spec.json', j._spec); }
const PR_FILES = [
  { g: '資料（改這個字的內容）', id: 'word', nm: () => '📝 這個字的資料', ds: '所在文章的文稿／核心單字＋這個字的詳解。改單字詳解、音標、例句時必給。', get: async () => prFWord() },
  { id: 'rules', nm: () => '🔧 詳解修改規則（重整提示詞）', ds: 'extra_vocab 的欄位規則、輸出格式、現有詳解與「陣列順序不可變動（音檔依第幾筆命名）」。請 AI 修改詳解內容時必給。', get: async () => prFRules() },
  { id: 'audio', nm: () => '🔊 這個字的音檔清單', ds: '每個 🔊 的現在文字、錄音時文字、檔名與狀態。處理音檔念錯、缺檔、孤兒檔時給。', get: prFAudio },
  { id: 'same', nm: () => '🔁 同字的所有資料', ds: '所有文章裡同一個字的條目（含詞形變化）。處理「同字不同發音／詞性／詞義」時給，AI 才看得到全部用法。', get: async () => prFSame() },
  { id: 'spec', nm: () => '📐 daily.json 的 _spec', ds: '文章與題目（items）的欄位格式與生成規則。改文稿、單字表、題目時給；詳解欄位規則請給上面的「詳解修改規則」。', get: prFSpec },
  { g: '資料（改這個字的 AI 題庫）', id: 'qz', nm: () => '🧪 這個字的 AI 題庫', ds: '這個字現有的 AI 題（含 cov 考點）、已淘汰的舊題、深入詳解自己的練習題、待處理的題目回報。修題、刪題、檢查品質時給；請連同上面的「這個字的資料」一起給。', get: async () => prFQuiz() },
  { id: 'cov', nm: () => '📋 這個字的考點清單', ds: '程式從詳解產生的考點 ID，每項標「已涵蓋／尚未出題」，加上失效的考點碼與沒有 cov 的舊題。補題、補舊題的 cov 時給。', get: async () => prFCov() },
  { id: 'deep', nm: () => '📘 這個字的深入詳解', ds: '文法、用法、比較與短文全文，和它自己附的練習題。出題要對照深入詳解時給。', get: async () => prFDeep() },
  { id: 'bankNew', nm: () => '📝 AI 題庫「出新題」提示詞', ds: '和詳解頁回報視窗「⑤ 請 AI 出這個字的題庫」同一份提示詞（只新增、不動舊題）。想用附件而不是貼上文字時給。', get: async () => prFBankPrompt('new') },
  { id: 'bankUpd', nm: () => '🔄 AI 題庫「增量更新」提示詞', ds: '和回報視窗「⑥ 更新 AI 題庫」同一份提示詞。詳解改過後，舊題保留、答案或考點變了才換新 id 並淘汰。', get: async () => prFBankPrompt('update') },
  { id: 'qspec', nm: () => '📐 quiz_items.json 的 _spec', ds: 'AI 題庫的欄位說明（id、src、kind、cov、retired 的規則）。第一次請 AI 處理題庫時給。', get: prFQuizSpec },
  { g: '程式（改詳解畫面／功能）', id: 'notes', nm: () => 'notes.js', ds: '詳解頁的畫面與資料處理（顯示哪些區塊、🔊 播放 vplay、🔧 音檔修復、重整提示詞、入庫）。', get: () => prFFetch('notes.js') },
  { id: 'speechmatch', nm: () => 'speechmatch.js', ds: '語音評分的唯一入口（逐字比對、同音字／所有格／縮寫／數字／整點時間的放寬、多候選取最高分）。改評分規則時給；文章練習、測驗口說、單字念讀、單字練習頁都共用它。', get: () => prFFetch('speechmatch.js') },
  { id: 'pron', nm: () => 'pron.js', ds: '🎙 發音練習視窗、分數與播放次數的顏色、快捷鍵、本「📦 資料」面板。', get: () => prFFetch('pron.js') },
  { id: 'css', nm: () => 'style.css', ds: '詳解頁樣式（按鈕大小、顏色條、行距）。', get: () => prFFetch('style.css') },
  { id: 'aspeech', nm: () => 'auto_speech_產生語音mp3.py', ds: '產生詳解／例句 mp3 的程式（檔名規則、哪些項目要錄音、voices-log.json 的文字紀錄）。改音檔相關時給。', get: () => prFFetch('auto_speech_產生語音mp3.py') },
  { id: 'daily', nm: () => 'daily.js', ds: '主程式（存檔 S、頁面切換、讀取 daily.json）。改到頁面流程或資料結構時給。', get: () => prFFetch('daily.js') },
  { g: '程式（改測驗／AI 題庫）', id: 'quizjs', nm: () => 'quiz.js', ds: '綜合測驗＋單字小測驗：題目來源（電腦題／AI 題／深入詳解題）、題庫來源選擇、考點 cov 計算、給 AI 的出題提示詞。', get: () => prFFetch('quiz.js') },
  { id: 'quizart', nm: () => 'quizart.js', ds: '綜合測驗的出題與顯示（quiz.js 的輔助）。', get: () => prFFetch('quizart.js') },
  { id: 'deepjs', nm: () => 'deep.js', ds: '深入詳解頁與資料（word_deep.json）；提供深入詳解練習題給題庫使用。', get: () => prFFetch('deep.js') },
  { id: 'jsonmerge', nm: () => 'json_merge_合併JSON.py', ds: '合併 AI 回傳的檔案：「綜合測驗題」會驗證 cov、retired、字庫 w0d1。改驗證規則時給。', get: () => prFFetch('json_merge_合併JSON.py') },
];
async function prFilesDl(id, btn) {
  const F = PR_FILES.find(f => f.id === id); if (!F) return;
  const old = btn.textContent; btn.disabled = true; btn.textContent = '⏳ 讀取中…';
  try {
    const o = await F.get();
    dnDownload(o.name, o.text, /\.json$/.test(o.name) ? 'application/json' : 'text/plain');
    btn.textContent = '✓ 已下載'; try { dnToast('已下載 ' + o.name); } catch (e) {}
  } catch (e) {
    btn.textContent = old;
    try { dnToast(location.protocol === 'file:' ? '直接雙擊開啟（file://）讀不到檔案，請用 GitHub Pages 或本機伺服器開啟' : '下載失敗：' + (e && e.message || e)); } catch (x) {}
  }
  setTimeout(() => { btn.disabled = false; btn.textContent = old; }, 1500);
}
function prFilesPanel() { // 詳解頁底部補上「📦 資料」面板（整頁重畫後會自動補回）
  const main = document.getElementById('main'), old = document.getElementById('pr-files');
  const on = typeof cur !== 'undefined' && cur.view === 'detail' && main && document.getElementById('detail-text');
  if (!on) { if (old) old.remove(); return; }
  if (old && old.parentNode === main) return;
  let D = null; try { D = dnDetailData(); } catch (e) {}
  if (!D) return;
  const el = document.createElement('div'); el.id = 'pr-files'; el.className = 'mt-6';
  const rows = PR_FILES.map(f => `${f.g ? `<p class="text-xs font-bold text-slate-400 mt-3 mb-1">${f.g}</p>` : ''}<div class="flex items-center gap-2 py-1.5 border-t border-slate-100 dark:border-slate-800"><div class="min-w-0 flex-1"><p class="text-sm font-semibold break-words">${esc(f.nm())}</p><p class="text-xs text-slate-500 leading-snug">${esc(f.ds)}</p></div><button type="button" onclick="prFilesDl('${f.id}',this)" class="${skCtl} shrink-0 !py-1.5">⬇ 下載</button></div>`).join('');
  el.innerHTML = `<details class="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><summary class="cursor-pointer select-none list-none px-4 py-3 text-sm font-bold">📦 資料 <span class="font-normal text-slate-500">· 要修改「${esc(D.e.text)}」的詳解，要給 AI 哪些檔案</span></summary><div class="px-4 pb-4">
    <p class="text-xs text-slate-500 leading-relaxed">依要改的東西挑著下載，當附件給 AI（可一次附多個）。<b>完整的 daily.json 太大，不用整份給</b>，用上面的「這個字的資料」；字有多種發音／詞性時加上「同字的所有資料」。</p>
    ${rows}
    <p class="text-xs text-slate-400 leading-relaxed mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">AI 回傳的 JSON 存成 w{週}d{天}_extra.json，用電腦上的 json_merge_合併JSON.py 合併進 daily.json，再執行 scan_audio_更新音檔索引.py 並重新上傳（這兩支在電腦資料夾裡，網頁讀不到，需要時自己從資料夾給）。AI 題庫則是存成 w{週}d{天}_quiz.json，用 json_merge_合併JSON.py 選「綜合測驗題」合併。</p></div></details>`;
  main.appendChild(el);
}
(function () {
  let q = 0;
  const run = () => { q = 0; try { prInject(document.getElementById('main')); } catch (e) {} try { prFilesPanel(); } catch (e) {} };
  const start = () => {
    const m = document.getElementById('main'); if (!m) return;
    new MutationObserver(() => { if (!q) q = requestAnimationFrame(run); }).observe(m, { childList: true, subtree: true });
    run();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

/* ---------- 練習視窗 ---------- */
/* ---------- 同字不同音（to present／the present…）：詞性由前面的小字決定，中文取這個詞性的意思（先找目前這篇，再找其他篇） ---------- */
function prHetInfo(text) { // → { pos, zh }；不是這種片語就回傳空字串
  const none = { pos: '', zh: '' };
  try {
    const t = prNorm(text), rh = /^a\s+(record)\s+high$/.exec(t); // a record high：record 當形容詞的念法（不能說 very record）
    const q = rh ? [t, 'very', rh[1]] : /^(to|the|a|an|very)\s+(\S+)$/.exec(t); if (!q) return none;
    const base = q[1] === 'to' ? 'v.' : q[1] === 'very' ? 'adj.' : 'n.', word = q[2];
    const tries = q[1] === 'the' ? ['n.', 'adj.'] : [base]; // the overall：名詞找不到時改當形容詞（HT_CARRIER_W）
    let now = null; try { now = find(cur.w, cur.d); } catch (e) {}
    for (const pos of tries) for (const x of [now, ...prArts()]) {
      if (!x) continue;
      for (const e of [...(x.extra_vocab || []), ...(x.vocab || [])]) {
        if (!e || prNorm(e.lemma || e.text || e.word) !== word) continue;
        const hit = [e, ...(e.pos_uses || []), ...(e.senses || [])].find(o => o && o.pos === pos && o.zh);
        if (hit) return { pos, zh: hit.zh };
      }
    }
    return { pos: base, zh: '' };
  } catch (e) { return none; }
}

function prOpen(text, src, seg) {
  try { if (typeof dnSelClear === 'function') dnSelClear(); } catch (e) {} // 換一句：清掉上一句的選取與入庫列
  prKeepTouch(); prKeepLog('開視窗');
  prCancel(); prMineDrop();
  if (PR.ex === 'play') prExFinish(true);
  try { spStop(); } catch (e) {} try { skStopAll(); } catch (e) {}
  Object.assign(PR, { text, key: prNorm(text), zh: (src && src.dataset && src.dataset.zh) || '', src: src || null, seg: seg || null, ipa: '', back: null, st: 'idle', final: '', interim: '', alts: [], confs: [], candCf: [], cands: null, err: '', res: null, nb: false, fail: 0, dead: false, refUrl: '', refSeg: null, refKey: '', ref: null, refErr: '', hk: '' });
  const hi = src && src.dataset && src.dataset.het ? prHetInfo(text) : { pos: '', zh: '' };
  PR.pos = hi.pos; if (!PR.zh) PR.zh = hi.zh;
  let ov = document.getElementById('pron-ov');
  if (!ov) { ov = document.createElement('div'); ov.id = 'pron-ov'; document.body.appendChild(ov); }
  PR.playId = 0;
  prRender();
  prSavedLoad();
}
function prClose() {
  try { if (typeof dnSelClear === 'function') dnSelClear(); } catch (e) {} // 關視窗：一併收掉入庫列
  prKeepTouch(); prKeepLog('關視窗'); // 關視窗後仍保留常駐麥克風一段時間，下次開視窗才不用重新取得
  prCancel(); prMineDrop();
  if (PR.ex === 'play') prExFinish(true);
  prRelease();
  const ov = document.getElementById('pron-ov'); if (ov) ov.remove();
  prRefreshBadges();
  if (typeof pwRender === 'function') pwRender(); // 從「我的錄音」進來練習的：回去時清單要更新
  if (VP.L) vpEnd(); // 🎲 語音練習：回單字練習
}
/* 錄音前放掉其他會佔用音訊通道的東西（speak.js 的 skReleaseAudio＋詳解的 <audio>＋語音合成）。
   範例播放用的 <audio> 在「聽範例」那一刻就已經處理掉（見 prGateCaught／prElDone），這裡只是保險。 */
function prRelease() {
  try { skReleaseAudio(); } catch (e) {}
  try {
    if (typeof dnAu !== 'undefined' && dnAu) {
      const a = dnAu; try { dnAu = null; } catch (e) {}
      a.onerror = a.onended = null;
      try { a.pause(); if (a.hasAttribute('src')) { a.removeAttribute('src'); a.load(); } } catch (e) {}
    }
  } catch (e) {}
  try { speechSynthesis.cancel(); } catch (e) {}
}

/* 常駐麥克風的保留期：iPhone 上「放掉麥克風再重新 getUserMedia」拿到的是全靜音的串流（speak.js 的實測記錄）。
   speak.js 每 2 秒檢查一次，詳解視窗一關、又不在語音練習頁，就把常駐麥克風放掉——下次再開視窗練習就會錄到全靜音。
   所以詳解視窗最後一次使用後 10 分鐘內都算「保留中」；下面包住 skKeepFree，只擋掉 speak.js 那個 2 秒檢查的情況（不在語音練習頁、詳解視窗已關、頁面可見），
   其他呼叫（切到背景、離開語音練習、錄音時串流失效重取）完全照 speak.js 原本的流程放掉。不需要改 speak.js。 */
const PR_HOLD_MS = 10 * 60 * 1000;
function prKeepHold() { return (PR.holdUntil || 0) > Date.now(); }
function prKeepTouch() { PR.holdUntil = Date.now() + PR_HOLD_MS; }
(function prKeepGuard() {
  const wrap = () => {
    if (typeof skKeepFree !== 'function' || skKeepFree._pr) return !!(typeof skKeepFree === 'function');
    const orig = skKeepFree;
    skKeepFree = function () {
      if (prKeepHold() && typeof cur !== 'undefined' && cur.view !== 'speak' && !document.hidden && !document.getElementById('pron-ov')) return; // 就是 speak.js 2 秒檢查的條件
      return orig.apply(this, arguments);
    };
    skKeepFree._pr = true;
    return true;
  };
  try { if (!wrap()) window.addEventListener('load', () => { try { wrap(); } catch (e) {} }); } catch (e) {} // pron.js 比 speak.js 早載入時，等頁面載完再包
})();

const prKeepOn = () => skKeepOn() && S.prKeep !== 0; // iPhone 預設用常駐麥克風（整頁只取一次、重用同一條串流）；S.prKeep = 0 可單獨關閉
const prRecOn = () => S.prRec !== 0;                 // 同步錄下自己的聲音（供偵測麥克風是否全靜音、回放用）；S.prRec = 0＝只用語音辨識，完全不碰 getUserMedia（對照測試用）
function prKeepSet(v) { S.prKeep = v; save(); try { skKeepFree(); } catch (e) {} skLog('PR 設定 常駐麥克風=' + (v ? '開' : '關')); prRender(); }
function prRecSet(v) { S.prRec = v; save(); try { skKeepFree(); } catch (e) {} skLog('PR 設定 錄音檔=' + (v ? '開' : '關')); prRender(); }
const prStrictOn = () => S.prStrict !== 0; // 預設嚴格：只有明確切到「寬鬆」（S.prStrict＝0）才用 5 個候選取最高分
function prStrictSet(v) { S.prStrict = v ? 1 : 0; save(); skLog('PR 設定 評分=' + (v ? '嚴格（只看第 1 候選）' : '寬鬆（取最高分）')); if (PR.st === 'idle' && PR.cands && PR.cands.length) { PR.nb = false; prScore(false); } prRender(); } // 切換時，如果畫面上已有這次錄音的結果，就用同一批候選重新計分（不記錄、不增加練習次數、不動最高分） // S.prStrict＝1：只用引擎第 1 候選評分；0／未設定＝5 個候選取最高分（原本的做法）
const prReplayOn = () => S.prReplay !== 0; // 直接重播（Enter 與頁面 🔊）：預設開；S.prReplay = 0＝原本的做法（Enter＝停止，關閉完才能再播）
function prReplaySet(v) { S.prReplay = v; save(); skLog('PR 設定 直接重播=' + (v ? '開' : '關')); prRender(); }
function prKeepBrief() { try { const k = SK.keepSt, t = k && k.getAudioTracks()[0]; return t ? '麥克風 ' + t.readyState + (t.muted ? ' muted' : '') + (t.enabled ? '' : ' 暫時靜音') : '麥克風 無'; } catch (e) { return ''; } }
function prKeepLog(w) { // 除錯：常駐麥克風那條串流現在的狀態
  try { const k = SK.keepSt, t = k && k.getAudioTracks()[0]; skLog('PR ' + w + ' 常駐麥克風=' + (t ? 'readyState=' + t.readyState + ' muted=' + t.muted + ' enabled=' + t.enabled : '無') + ' ex=' + (PR.ex || '-') + ' mineRel=' + !!SK.mineRel); } catch (e) {}
}
const prShort = s => String(s || '').split('?')[0].split('/').pop().slice(-40);

/* ================= 聽範例 =================
   不讓 <audio> 元素真的載入或出聲：在「按下 🔊 的那一瞬間」暫時換掉 Audio 建構子與 src setter（元素只記網址、不載入），
   並攔下 play()，改用自己的 Web Audio 播放；約 1.5 秒內沒攔到（走語音合成）就全部還原。
   page 上任何 🔊（詳解／核心單字／生詞本／句型）都走這條路，所以主播放器（spToggle）與語音練習頁不受影響。 */
const PR_EX_SETTLE = 900; // 範例播放的 AudioContext 關閉完成後，再等這麼久才允許錄音
const PR_D = (() => { try { const P = HTMLMediaElement.prototype; return { src: Object.getOwnPropertyDescriptor(P, 'src'), cur: Object.getOwnPropertyDescriptor(P, 'currentSrc') }; } catch (e) { return {}; } })();
const prCanPlay = () => PR.st === 'idle' && PR.ex === '' && !prPlaying() && !SK.mineRel;
function prPendFlush() { // 上一個音檔關閉完成後，補播「播放中／關閉中」時你點的那顆 🔊（5 秒內有效、只補最後一次點的）
  const b = PR.pendBtn; PR.pendBtn = null;
  if (!b || Date.now() - (PR.pendAt || 0) > 5000 || !b.isConnected || !prCanPlay()) return;
  setTimeout(() => { try { b.click(); } catch (e) {} }, 0);
}
function prAudioForPlay() { // 播放前的音訊準備：常駐麥克風開著就完全不動它（沿用語音練習）；沒有串流時才切 playback（走喇叭、音量正常）
  if (SK.keepSt && prKeepOn()) return;
  try { skKeepFree(); } catch (e) {}
  skAudioSession('playback');
}
function prElSrc(el) { try { return el._prU || (PR_D.cur && PR_D.cur.get && PR_D.cur.get.call(el)) || (PR_D.src && PR_D.src.get && PR_D.src.get.call(el)) || ''; } catch (e) { return ''; } }
function prElDone(el) { // 讓 vplay 的按鈕「播放中」狀態復原，並把這個元素徹底放掉
  if (!el) return;
  try { el.dispatchEvent(new Event('ended')); } catch (e) {}
  try { el.onerror = el.onended = null; } catch (e) {}
  try { if (el.hasAttribute('src')) { el.removeAttribute('src'); el.load(); } } catch (e) {}
  try { if (typeof dnAu !== 'undefined' && dnAu === el) dnAu = null; } catch (e) {}
}
function prGateOff() {
  const g = PR.gate; if (!g) return;
  PR.gate = null; clearTimeout(g.t);
  g.undo.reverse().forEach(f => { try { f(); } catch (e) {} });
}
function prGateArm(tk, mode) { // mode：'play'＝攔下並用 Web Audio 播；'swallow'＝攔下並丟掉（現在不能播放時，避免真的 <audio> 出聲弄壞麥克風）
  prGateOff();
  const g = PR.gate = { tk, mode, caught: false, undo: [], t: null };
  const P = HTMLMediaElement.prototype, origPlay = P.play;
  P.play = function () {
    if (PR.gate !== g || g.caught || this._prPass) return origPlay.apply(this, arguments);
    g.caught = true;
    const el = this, src = prElSrc(el);
    prGateOff();
    prGateCaught(g, el, src);
    return Promise.resolve();
  };
  g.undo.push(() => { P.play = origPlay; });
  if (S.prDefuse !== 0 && PR_D.src && PR_D.src.configurable && PR_D.src.get && PR_D.src.set) {
    try {
      Object.defineProperty(P, 'src', { configurable: true, enumerable: PR_D.src.enumerable, get() { return this._prU !== undefined ? this._prU : PR_D.src.get.call(this); }, set(v) { this._prU = String(v); } });
      g.undo.push(() => { Object.defineProperty(P, 'src', PR_D.src); });
      if (PR_D.cur && PR_D.cur.configurable && PR_D.cur.get) {
        Object.defineProperty(P, 'currentSrc', { configurable: true, enumerable: PR_D.cur.enumerable, get() { return this._prU !== undefined ? this._prU : PR_D.cur.get.call(this); } });
        g.undo.push(() => { Object.defineProperty(P, 'currentSrc', PR_D.cur); });
      }
      const OA = window.Audio;
      window.Audio = function (u) { const a = new OA(); if (u != null) a._prU = String(u); return a; };
      window.Audio.prototype = OA.prototype;
      g.undo.push(() => { window.Audio = OA; });
    } catch (e) { skLog('PR 防載入設定失敗 ' + (e && e.message)); }
  }
  g.t = setTimeout(() => { if (PR.gate === g) { prGateOff(); prGateTimeout(g); } }, 1500);
}
function prGateCaught(g, el, src) {
  skLog('PR 攔下 <audio>.play() ' + prShort(src) + ' mode=' + g.mode + ' el.hasSrcAttr=' + (function () { try { return el.hasAttribute('src'); } catch (e) { return '?'; } })());
  if (g.mode !== 'play' || PR.ex !== 'play' || PR.exTk !== g.tk) { setTimeout(() => prElDone(el), 0); return; }
  PR.exEl = el;
  setTimeout(() => { try { if (el.hasAttribute('src')) { el.removeAttribute('src'); el.load(); } } catch (e) {} }, 0); // 防載入沒生效（例如用 setAttribute 設 src）時的補救：現在就放掉，不要等到錄音那一刻
  if (!src) { prExTts(g.tk); return; }
  prExPlayWeb(src, g.tk, el._clip); // _clip＝只播文章 mp3 的那一段（clip.js）
}
function prGateTimeout(g) { // 1.5 秒內 vplay 既沒呼叫 play()、也沒用語音合成：沒有東西會播放
  if (g.mode !== 'play' || PR.ex !== 'play' || PR.exTk !== g.tk || PR.exNode || PR.exTts) return;
  skLog('PR 1.5 秒內沒有攔到播放（沒有音檔？）');
  prExFinish(true);
}
function prExBegin(fromOverlay) {
  PR.ex = 'play'; PR.exEl = null; PR.exTts = false; clearTimeout(PR.exT);
  const tk = ++PR.exTk;
  prAudioForPlay();
  if (fromOverlay && PR.seg) { prExPlayWeb(PR.seg.url, tk, PR.seg); prRender(); return; } // 常用句：只播原 mp3 的那一段
  if (fromOverlay) {
    if (PR.src && PR.src.isConnected) { prGateArm(tk, 'play'); PR.gateSkip = true; try { PR.src.click(); } finally { PR.gateSkip = false; } }
    else if (prWordMp3(PR.text)) prExPlayWeb(prWordMp3(PR.text), tk, null);
    else { prGateArm(tk, 'play'); try { speak(PR.text); } catch (e) { prExFinish(true); } }
  } else prGateArm(tk, 'play'); // 從頁面的 🔊 進來：接著 vplay／speakPhrase 自己的 onclick 會執行
  prRender();
}
function prExFetch(src) {
  const url = new URL(src, location.href).href;
  let p = PR.abuf.get(url);
  if (!p) {
    if (PR.abuf.size >= 12) PR.abuf.delete(PR.abuf.keys().next().value);
    p = fetch(url).then(r => { if (!r.ok) throw new Error('http ' + r.status); return r.arrayBuffer(); }).catch(e => { PR.abuf.delete(url); throw e; });
    PR.abuf.set(url, p);
  }
  return p;
}
async function prExPlayWeb(src, tk, seg, txt) {
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx; try { ctx = PR.exCtx || new AC(); try { ctx.resume(); } catch (e) {} } catch (e) { skLog('PR 範例 AudioContext 建立失敗，改用語音合成'); prExTts(tk, txt); return; }
  PR.exCtx = ctx;
  if (txt == null && document.getElementById('pron-ov')) Object.assign(PR, { refUrl: src, refSeg: seg || null, refKey: PR.key }); // 給「☁ 評範例」用（單字按鈕念別的字時不記）
  skLog('PR 範例播放 開始（Web Audio）' + prShort(src));
  try {
    let buf = seg && PR.clipBuf && PR.clipBuf.src === src && PR.clipBuf.buf.sampleRate === ctx.sampleRate ? PR.clipBuf.buf : null; // 同一篇再播一次：不用重新解碼（只留最近一篇）
    if (!buf) {
      const ab = await prExFetch(src);
      buf = await new Promise((res, rej) => { const p = ctx.decodeAudioData(ab.slice(0), res, rej); if (p && p.then) p.then(res, rej); });
      if (seg) PR.clipBuf = { src, buf };
    }
    if (tk !== PR.exTk || PR.ex !== 'play' || PR.exCtx !== ctx) return;
    const s = ctx.createBufferSource(); s.buffer = buf; s.connect(ctx.destination);
    s.onended = () => { if (tk === PR.exTk && PR.exNode === s) prExFinish(); };
    PR.exNode = s; s._seg = seg || null;
    const dur = seg ? Math.max(0.2, Math.min(seg.e, buf.duration) - seg.s) : buf.duration;
    if (seg) s.start(0, seg.s, dur); else s.start(0);
    clearTimeout(PR.exT); PR.exT = setTimeout(() => { if (tk === PR.exTk) prExFinish(); }, (dur + 3) * 1000); // 保險：onended 沒來也會結束
    prRender();
  } catch (e) {
    if (seg && seg.fb && tk === PR.exTk && PR.ex === 'play') { skLog('PR 文章片段失敗，改播句子 mp3'); prExPlayWeb(seg.fb, tk, null, txt); return; }
    skLog('PR 範例 Web Audio 失敗 ' + (e && (e.message || e.name)) + '，改用語音合成');
    if (PR.refUrl === src) PR.refUrl = ''; // 這個 mp3 放不出來，不提供評範例
    if (tk === PR.exTk && PR.ex === 'play') prExTts(tk, txt);
  }
}
function prExTts(tk, txt, rate) { // 沒有 mp3（或 Web Audio 失敗）時用語音合成念
  try { if (typeof ttsNote === 'function') ttsNote(PR.text, '發音練習範例沒有 mp3'); } catch (e) {}
  try {
    const u = new SpeechSynthesisUtterance(txt != null ? txt : (PR.text || '')); u.lang = 'en-US'; if (txt != null) { try { setVoice(u); } catch (e) {} } if (rate) u.rate = rate;
    PR.exTts = true;
    const fin = () => { if (PR.exTk === tk) prExFinish(); };
    u.onend = u.onerror = fin;
    clearTimeout(PR.exT); PR.exT = setTimeout(fin, 15000); // 保險：iOS 的 onend 偶爾不會來
    PR.exOwn = true; try { speechSynthesis.speak(u); } finally { PR.exOwn = false; }
  } catch (e) { prExFinish(true); }
  prRender();
}
function prExFinish(silent) { // 播完／按停止／被打斷：停掉聲音 → 關 AudioContext → 等 close() → 再等 PR_EX_SETTLE → 才算結束（settle 期間不能錄音、不能再聽）
  if (PR.ex !== 'play') return;
  const tk = PR.exTk, el = PR.exEl, c = PR.exCtx, n = PR.exNode, tts = PR.exTts;
  PR.exEl = PR.exCtx = PR.exNode = null; PR.exTts = false; clearTimeout(PR.exT);
  prGateOff();
  if (n) { n.onended = null; try { n.stop(); } catch (e) {} try { n.disconnect(); } catch (e) {} }
  if (tts) { try { speechSynthesis.cancel(); } catch (e) {} }
  prElDone(el);
  if (!c && !tts) { PR.ex = ''; skLog('PR 範例沒有播放'); if (!silent && document.getElementById('pron-ov')) prRender(); prPendFlush(); return; }
  PR.ex = 'settle';
  skLog('PR 範例播放結束，等待 AudioContext 關閉');
  let fin = false;
  const done = () => {
    if (fin || tk !== PR.exTk) return; fin = true; clearTimeout(PR.exT); // 已經開始下一次播放：舊的關閉回呼不可清掉新的保險計時器
    PR.exT = setTimeout(() => {
      if (tk !== PR.exTk) return;
      if (!SK.playing) skAudioSession('play-and-record');
      SK.lastEnd = Date.now(); PR.ex = ''; skLog('PR 範例播放已完整關閉');
      if (document.getElementById('pron-ov')) prRender();
      prPendFlush();
    }, PR.pendBtn ? 250 : PR_EX_SETTLE); // 有人等著接著播：只多等一下；沒人等才用完整的 900ms（那是給「接著錄音」用的）
  };
  if (c) { try { const p = c.close(); if (p && p.then) p.then(done, done); else setTimeout(done, 0); } catch (e) { done(); } PR.exT = setTimeout(done, 1500); }
  else done();
  if (!silent && document.getElementById('pron-ov')) prRender();
}
function prExReplay() { // 播放中按 Enter：中斷、從頭播。沿用同一個 AudioContext（不關閉），所以不用等
  const old = PR.exNode, c = PR.exCtx, tk = PR.exTk;
  if (old && c) {
    old.onended = null; try { old.stop(); } catch (e) {} try { old.disconnect(); } catch (e) {}
    const s = c.createBufferSource(), seg = old._seg || PR.seg; s._seg = seg; s.buffer = old.buffer; s.connect(c.destination);
    s.onended = () => { if (tk === PR.exTk && PR.exNode === s) prExFinish(); };
    PR.exNode = s;
    const dur = seg ? Math.max(0.2, Math.min(seg.e, s.buffer.duration) - seg.s) : s.buffer.duration;
    if (seg) s.start(0, seg.s, dur); else s.start(0);
    clearTimeout(PR.exT); PR.exT = setTimeout(() => { if (tk === PR.exTk) prExFinish(); }, (dur + 3) * 1000);
    prPlayCount(PR.key);
  } else if (PR.exTts) { // 語音合成：取消後重念
    PR.exTk++; clearTimeout(PR.exT); PR.exTts = false; PR.ex = '';
    try { speechSynthesis.cancel(); } catch (e) {}
    prPlayCount(PR.key); prExBegin(true);
  } // 其他情況＝音檔還在載入，本來就會從頭播
}
function prExAbort() { // 直接重播開著時：中斷目前的播放（或取消關閉等待），下一次馬上開始；播放中的 AudioContext 留著沿用
  const n = PR.exNode, el = PR.exEl, tts = PR.exTts;
  PR.exTk++; clearTimeout(PR.exT); prGateOff();
  PR.exNode = PR.exEl = null; PR.exTts = false; PR.pendBtn = null;
  if (n) { n.onended = null; try { n.stop(); } catch (e) {} try { n.disconnect(); } catch (e) {} }
  if (tts) { try { speechSynthesis.cancel(); } catch (e) {} }
  prElDone(el);
  PR.ex = '';
}
function prListen(restart) { // 視窗裡的「🔊 聽範例」；restart＝Enter 鍵
  if (PR.ex === 'play') { if (restart) prExReplay(); else prExFinish(); return; } // 按鈕＝停止，Enter＝從頭播
  if (restart && PR.ex === 'settle' && PR.st === 'idle') { PR.exTk++; clearTimeout(PR.exT); PR.ex = ''; } // 剛播完還在關閉：直接播下一次（只有錄音需要等）
  if (!prCanPlay()) { try { dnToast('請先等音檔關閉（或按 ⏹ 停止），再播範例'); } catch (e) {} return; }
  if (S.prGate === 0) { // 整套關掉＝原本的 <audio> 播放（對照測試用）
    if (PR.src && PR.src.isConnected) { PR.gateSkip = true; try { PR.src.click(); } finally { PR.gateSkip = false; } } else { try { speak(PR.text); } catch (e) {} }
    return;
  }
  prPlayCount(PR.key); // 視窗裡的「聽範例」也算一次
  prExBegin(true);
}
document.addEventListener('click', e => { // capture：在 vplay／speakPhrase 的 onclick 之前先處理頁面上的 🔊
  if (PR.gateSkip || S.prGate === 0) return;
  const b = e.target && e.target.closest && e.target.closest('button[onclick^="vplay("],button[onclick^="speakPhrase("]');
  if (!b || (b.closest && b.closest('#pron-ov'))) return;
  if (typeof cur !== 'undefined' && cur.view === 'speak') return; // 語音練習頁有自己的播放流程
  if (prReplayOn() && PR.st === 'idle' && PR.ex !== '') prExAbort(); // 直接重播：同一顆＝從頭播，別顆＝馬上換播
  if (PR.ex === 'play') { // 播放中：按同一顆＝停止；按別顆＝停掉目前的，關閉完成後自動播你新點的那一個
    const same = b === PR.exBtn; prExFinish(); prGateArm(0, 'swallow');
    if (!same) { PR.pendBtn = b; PR.pendAt = Date.now(); }
    return;
  }
  if (!prCanPlay()) {
    prGateArm(0, 'swallow');
    if (PR.ex === 'settle') { PR.pendBtn = b; PR.pendAt = Date.now(); } // 上一個音檔還在關閉：不跳提示，關好就自動播這一個
    else { try { dnToast('音檔還在關閉或錄音中，請稍後再播'); } catch (e) {} } // 錄音／辨識／回放自己的錄音中：維持原本的擋法
    return;
  }
  PR.exBtn = b; PR.pendBtn = null;
  prPlayCount(prNorm(prTextOf(b)));
  prExBegin(false);
}, true);

/* 診斷：頁面上任何 <audio>／<video> 播放、暫停、結束、錯誤，以及語音合成，都寫進 🐞 記錄（附上當下常駐麥克風狀態）。
   同時負責：聽範例時 vplay 若走語音合成，要知道什麼時候念完；現在不能播放時，把 vplay 的語音合成吞掉。 */
(function prAudioProbe() {
  const lg = msg => { try { if (typeof skLog === 'function') skLog(msg); } catch (e) {} };
  try {
    ['play', 'pause', 'ended', 'error'].forEach(ev => document.addEventListener(ev, e => {
      const t = e.target; let src = ''; try { src = prShort(t.currentSrc || t.src); } catch (_) {}
      lg('頁面音訊 ' + ev + ' <' + String(t.tagName || '').toLowerCase() + '> ' + src + ' ｜' + prKeepBrief());
    }, true));
  } catch (e) {}
  try {
    const ss = window.speechSynthesis;
    if (ss && !ss._prProbe) {
      const orig = ss.speak.bind(ss);
      ss.speak = function (u) {
        lg('語音合成 speak ｜' + prKeepBrief());
        const g = PR.gate;
        if (g && !PR.exOwn && !g.caught) {
          prGateOff();
          if (g.mode !== 'play' || PR.ex !== 'play' || PR.exTk !== g.tk) return; // 現在不能播放：吞掉
          PR.exTts = true; const tk = g.tk, fin = () => { if (PR.exTk === tk) prExFinish(); };
          try { u.addEventListener('end', fin); u.addEventListener('error', fin); } catch (e) {}
          clearTimeout(PR.exT); PR.exT = setTimeout(fin, 15000);
        }
        return orig(u);
      };
      ss._prProbe = true;
    }
  } catch (e) {}
})();

/* ================= 我的錄音存檔 =================
   清單：toeicRecIndex（toeic 開頭，cloud-sync.js 會同步到雲端）＝已寫進專案資料夾 my voice/ 的錄音；
         dailyRecLocal（不同步）＝只在這台裝置的錄音。聲音本體另存這台裝置的 IndexedDB。
   流程：電腦（Chrome／Edge）存檔 → 寫入 my voice/ → GitHub Desktop commit、push → 手機用網址播放。
   刪除：雲端清單留「已刪除」標記（del:1），回電腦按「清除已刪除的檔案」才真的刪檔，再 push。
   紀錄欄位：id、c（建立時間）、t（最後修改）、au（讓 cloud-sync 合併時取較新的那筆）。清單顯示在「我的錄音」（pronweak.js）。 */
const PR_IDX = 'toeicRecIndex', PR_LOC = 'dailyRecLocal', PR_REC_DIR = 'my voice/';
const prLsGet = k => { try { const a = JSON.parse(localStorage.getItem(k)); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
const prLsSet = (k, a) => localStorage.setItem(k, JSON.stringify(a));
const PR_DB = { p: null, dir: null };
function prDb() {
  return PR_DB.p || (PR_DB.p = new Promise((res, rej) => {
    const q = indexedDB.open('pron-rec2', 1);
    q.onupgradeneeded = () => { q.result.createObjectStore('audio'); q.result.createObjectStore('kv'); };
    q.onsuccess = () => res(q.result);
    q.onerror = () => { PR_DB.p = null; rej(q.error); };
  }));
}
async function prIdb(store, mode, fn) {
  const db = await prDb();
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode), q = fn(t.objectStore(store));
    t.oncomplete = () => res(q && q.result);
    t.onerror = t.onabort = () => rej(t.error);
  });
}
const prCanDir = () => typeof window.showDirectoryPicker === 'function';
async function prDirLoad() { if (prCanDir() && !PR_DB.dir) { try { PR_DB.dir = await prIdb('kv', 'readonly', s => s.get('root')) || null; } catch (e) {} } }
async function prDirGet() { // 一定要在按鈕點擊後呼叫（選資料夾／要權限都需要使用者手勢）。回傳 my voice 的 handle
  let root = PR_DB.dir;
  if (root && (await root.queryPermission({ mode: 'readwrite' })) !== 'granted' && (await root.requestPermission({ mode: 'readwrite' })) !== 'granted') throw new Error('沒有資料夾寫入權限');
  if (!root) {
    root = await window.showDirectoryPicker({ id: 'toeic-root', mode: 'readwrite' });
    try { await root.getFileHandle('daily.html'); } catch (e) { throw new Error('請選有 daily.html 的專案資料夾'); }
    PR_DB.dir = root; await prIdb('kv', 'readwrite', s => s.put(root, 'root'));
  }
  return root.getDirectoryHandle('my voice', { create: true });
}
async function prToWav(blob) { // 轉 16kHz 單聲道 WAV（檔案小、手機都能播）；轉不了就用原檔
  try {
    const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext, ctx = new OC(1, 1, 16000);
    const ab = await blob.arrayBuffer();
    const buf = await new Promise((res, rej) => { const p = ctx.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); });
    const ch = []; for (let c = 0; c < buf.numberOfChannels; c++) ch.push(buf.getChannelData(c));
    const n = buf.length, v = new DataView(new ArrayBuffer(44 + n * 2)), str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, buf.sampleRate, true); v.setUint32(28, buf.sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) { let s = 0; for (const d of ch) s += d[i]; s = Math.max(-1, Math.min(1, s / ch.length)); v.setInt16(44 + i * 2, s * 32767, true); }
    return new Blob([v.buffer], { type: 'audio/wav' });
  } catch (e) { return blob; }
}
const prExt = type => /wav/.test(type) ? 'wav' : /mp4/.test(type) ? 'm4a' : 'webm';
const prRecName = o => { const d = new Date(o.c), p = n => String(n).padStart(2, '0'); return `${o.key.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'rec'}_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}_${o.id}.${prExt(o.type)}`; };
async function prAudioOf(o) { // 先找本機，沒有再向網站抓（已 push 的檔案）
  const data = await prIdb('audio', 'readonly', s => s.get(o.id));
  if (data) return new Blob([data], { type: o.type });
  if (!o.file) return null;
  const r = await fetch(encodeURI(PR_REC_DIR) + encodeURIComponent(o.file));
  return r.ok ? new Blob([await r.arrayBuffer()], { type: o.type }) : null;
}
const prRecAll = () => prLsGet(PR_IDX).filter(o => !o.del).concat(prLsGet(PR_LOC)).sort((a, b) => b.c - a.c);
async function prSavedLoad() { // 先讀出已選過的資料夾（按「存檔」時才能直接要權限），再重畫
  await prDirLoad();
  if (document.getElementById('pron-ov')) prRender();
}
async function prWriteOne(dir, o) { // 把一筆本機錄音寫進資料夾，並移到雲端清單
  const data = await prIdb('audio', 'readonly', s => s.get(o.id)); if (!data) return false;
  const file = prRecName(o), w = await (await dir.getFileHandle(file, { create: true })).createWritable();
  await w.write(data); await w.close();
  prLsSet(PR_IDX, prLsGet(PR_IDX).concat(Object.assign({}, o, { file, t: Date.now(), au: 1 })));
  prLsSet(PR_LOC, prLsGet(PR_LOC).filter(q => q.id !== o.id));
  return true;
}
async function prWriteAll() { // 按鈕：把還沒寫入的全部寫進資料夾
  try {
    const dir = await prDirGet(); let n = 0;
    for (const o of prLsGet(PR_LOC)) if (await prWriteOne(dir, o)) n++;
    dnToast(`已寫入 ${n} 個檔案，請用 GitHub Desktop commit、push`);
  } catch (e) { if (!e || e.name !== 'AbortError') dnToast('寫入失敗：' + (e && e.message || e)); }
  prSavedLoad();
}
async function prPurge() { // 按鈕：把雲端清單上標記刪除的檔案，從資料夾真的刪掉
  try {
    const dir = await prDirGet(); const done = new Set();
    for (const o of prLsGet(PR_IDX)) {
      if (!o.del || o.p) continue;
      try { await dir.removeEntry(o.file); } catch (e) { if (e.name !== 'NotFoundError') throw e; }
      done.add(o.id);
    }
    prLsSet(PR_IDX, prLsGet(PR_IDX).map(o => done.has(o.id) ? Object.assign(o, { p: 1, t: Date.now() }) : o));
    dnToast(`已清除 ${done.size} 個檔案，請用 GitHub Desktop commit、push`);
  } catch (e) { if (!e || e.name !== 'AbortError') dnToast('清除失敗：' + (e && e.message || e)); }
  prSavedLoad();
}
async function prSaveRec() {
  const b = PR.blob; if (!b || b._saved) return;
  b._saved = 'busy';
  const o = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), c: Date.now(), key: PR.key, text: PR.text, pct: PR.res && !PR.res.none ? PR.res.pct : null };
  o.t = o.c;
  const ip = (PR.src && PR.src.dataset && PR.src.dataset.ipa) || prIpaOf(PR.text) || PR.ipa; // 和練習視窗顯示的音標相同，一起存進紀錄
  if (ip) o.ipa = ip;
  let dir = null, dirErr = '';
  try {
    if (prCanDir()) { try { dir = await prDirGet(); } catch (e) { if (e.name !== 'AbortError') dirErr = e.message; } } // 要在任何耗時動作之前，才算使用者手勢
    const wav = await prToWav(b); o.type = wav.type; o.size = wav.size;
    const data = await wav.arrayBuffer();
    await prIdb('audio', 'readwrite', s => s.put(data, o.id));
    prLsSet(PR_LOC, prLsGet(PR_LOC).concat(o));
    b._saved = 'ok'; b._id = o.id;
    try { navigator.storage.persist(); } catch (e) {}
    let written = false;
    if (dir) { try { written = await prWriteOne(dir, o); } catch (e) { dirErr = e.message; } }
    dnToast(written ? '已存到資料夾，記得 push' : dirErr ? '只存在本機：' + dirErr : '已存在這台裝置');
    prSavedLoad();
  } catch (e) {
    b._saved = '';
    skLog('PR 存檔失敗 ' + (e && e.name));
    try { dnToast('存檔失敗（儲存空間不足或瀏覽器不允許）'); } catch (x) {}
  }
  if (document.getElementById('pron-ov')) prRender();
}
async function prRemove(ids) { // 雲端清單＝標記刪除（其他裝置才知道要刪）；本機清單＝直接拿掉
  const set = new Set(ids);
  if (set.has(PR.playId)) prMineStop();
  prLsSet(PR_IDX, prLsGet(PR_IDX).map(o => set.has(o.id) ? { id: o.id, file: o.file, c: o.c, t: Date.now(), au: 1, del: 1 } : o));
  prLsSet(PR_LOC, prLsGet(PR_LOC).filter(o => !set.has(o.id)));
  for (const id of ids) { try { await prIdb('audio', 'readwrite', s => s.delete(id)); } catch (e) {} }
  if (PR.blob && set.has(PR.blob._id)) PR.blob._saved = '';
  prRender();
}
async function prDelRec(id) { if (confirm('刪除這筆錄音？刪除後無法在網頁復原。')) await prRemove([id]); }
async function prDlRec(id) {
  const o = prRecAll().find(q => q.id === id); if (!o) return;
  try {
    const blob = await prAudioOf(o); if (!blob) throw new Error('no file');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = o.file || prRecName(o);
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  } catch (e) { dnToast('下載失敗'); }
}
/* ================= 回放自己的錄音 =================
   直接用 speak.js 的那一套（skPlayBlob／skStopPlay／skMineFree／SK.mineRel）：播放、關閉 AudioContext、等 350ms、切回 play-and-record 都由 speak.js 負責。
   用 SK.playing==='mine'＋SK.pm==='pr' 表示「詳解視窗正在回放」。實測：這條路徑播完之後再錄音是正常的。 */
const prPlaying = () => SK.playing === 'mine' && SK.pm === 'pr';
function prMineStop() { // 停止回放（沒在回放就什麼都不做）
  if (!prPlaying()) return;
  skStopPlay(); SK.lastEnd = Date.now();
  clearTimeout(PR.relT); PR.relT = setTimeout(() => { prKeepLog('回放關閉後'); prRender(); }, 350 + 60); // 比 speak.js 的 SK_MINE_REL 多一點，確定 mineRel 已清掉再重畫
}
function prMineDrop() { prMineStop(); PR.blob = null; } // 停止回放並刪掉錄音（記憶體即釋放）
function prPlayMine() {
  if (!PR.blob) return;
  if (prPlaying()) { prMineStop(); prRender(); return; }
  prPlayBlob(PR.blob, 0);
}
function prPlayBlob(blob, id) { // id＝0：剛錄的這一次；其他＝存檔的那一筆
  if (SK.mineRel || PR.ex !== '' || PR.st !== 'idle') return;
  PR.playId = id;
  prRelease();
  skStopPlay();
  prAudioForPlay();
  const tk = SK.tk;
  SK.playing = 'mine'; SK.pm = 'pr';
  const end = () => { if (tk === SK.tk) { prMineStop(); prRender(); } };
  const fail = () => { if (tk !== SK.tk) return; skLog('PR 播放我的錄音 無法解碼'); try { dnToast('這支錄音無法播放，請重新錄一次'); } catch (e) {} end(); };
  skLog('PR 播放我的錄音 開始（Web Audio）');
  skPlayBlob(blob, tk, () => { skLog('PR 播放我的錄音 播完'); end(); }, fail);
  prRender();
}

/* ---------- 上一句／下一句：依畫面順序，切換到目前頁面（詳解、核心單字、生詞本、句型…）的上一個／下一個 🎙 項目 ----------
   清單＝#main 裡所有 🎙 按鈕（畫面順序）；目前這一項＝🔊 就在它前面的那顆 🎙（找不到就用文字比對）。
   跳過同一段文字（同一句在頁面上出現多次）和被收合起來看不到的項目。常用句（有 seg、不是從頁面 🔊 開的）沒有清單，不顯示。 */
function prNavList() {
  const root = document.getElementById('main'), L = [];
  if (!root) return { L, ci: -1 };
  root.querySelectorAll('button.pr-mic').forEach(m => { if (m.dataset.pt) L.push(m); });
  let ci = PR.src ? L.findIndex(m => m.previousElementSibling === PR.src) : -1;
  if (ci < 0 && PR.src && !PR.seg) ci = L.findIndex(m => prNorm(m.dataset.pt) === PR.key);
  return { L, ci };
}
const prNavOk = m => m.offsetParent !== null && prNorm(m.dataset.pt) !== PR.key;
function prNavInfo() { // → { pos, total, prev, next }；不在清單裡（常用句）或清單只有這一項 → null
  if (vpOn()) return VP.L.length > 1 ? { pos: VP.i + 1, total: VP.L.length, prev: VP.i > 0, next: true } : null; // 🎲 語音練習：走自己的清單
  const { L, ci } = prNavList(); if (ci < 0) return null;
  const seen = new Set(); let pos = 0;
  L.forEach((m, i) => { if (m.offsetParent === null && i !== ci) return; const k = prNorm(m.dataset.pt); seen.add(k); if (i === ci) pos = [...seen].indexOf(k) + 1; });
  const has = d => { for (let j = ci + d; j >= 0 && j < L.length; j += d) if (prNavOk(L[j])) return true; return false; };
  const o = { pos, total: seen.size, prev: has(-1), next: has(1) };
  return o.total > 1 ? o : null;
}
function prNav(dir) { // dir＝-1 上一句／+1 下一句；已經是頭尾就只提示
  if (vpOn()) { vpNav(dir); return; }
  const { L, ci } = prNavList(); if (ci < 0) return;
  for (let j = ci + dir; j >= 0 && j < L.length; j += dir) {
    const m = L[j]; if (!prNavOk(m)) continue;
    try { m.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {} // 讓頁面也跟著捲到這一項（視窗關掉後就在這裡）
    prOpen(m.dataset.pt, m.previousElementSibling);
    return;
  }
  try { dnToast(dir < 0 ? '已經是第一句' : '已經是最後一句'); } catch (e) {}
}

/* ---------- 單字本身的詞性：單字卡／詳解標題的 🎙（🔊 帶 data-vq）用這一筆詳解自己的 pos，不去合併其他文章的詞性 ---------- */
function prOwnPos(src, text) {
  try {
    let ds = src && src.dataset; if (!ds || ds.het) return ''; // 同字不同音（the present…）照原本的判斷
    if (ds.vq == null) { // 同一頁其他位置的同一個字：原本會列出多個詞性時，改用這頁標題／單字卡那一筆
      if (!prPosOf(text, PR.zh || prZhOf(text), false).includes(' / ')) return '';
      const h = [...document.querySelectorAll('#main button[data-vq]')].find(b => prNorm(b.dataset.w || b.dataset.t) === prNorm(text));
      if (!h) return '';
      ds = h.dataset;
    }
    const x = dnArt(ds.vq); if (!x) return '';
    const v = ds.vw ? { word: ds.vw } : (x.vocab && x.vocab[+ds.vi]); if (!v) return '';
    if (prNorm(v.word) !== prNorm(text)) return '';
    const ex = dnFindExtraAny(x, v.word);
    return (ex && ex.pos) || v.pos || '';
  } catch (e) { return ''; }
}

function prRender() {
  const ov = document.getElementById('pron-ov'); if (!ov) { if (typeof pwRender === 'function') pwRender(); return; } // 沒開練習視窗時，回放狀態改變要更新「我的錄音」視窗
  const df = prDefOf(), veil = df && !VP.L && !prDefShown(); // veil＝還在猜：後面詳解頁的標題就是答案，先把背景蓋黑
  const nv = prNavInfo(), mob = prMob(), old = ov.querySelector('.pr-sheet'), top0 = old && ov.dataset.k === PR.key && PR.st !== 'prep' ? old.scrollTop : 0; // 重畫後保留捲動位置，文字才不會跳；開始錄音時回到最上面（看得到要念的句子）
  const rec = PR.st === 'rec', prep = PR.st === 'prep', proc = PR.st === 'proc', r = PR.res, rc = (S.pron || {})[PR.key] || {}, long = prWc(PR.text) > 3;
  const warn = [];
  if (!window.isSecureContext) warn.push('麥克風需要 https 或 localhost；直接雙擊（file://）開啟時無法錄音。');
  if (!skSR()) warn.push('此瀏覽器不支援語音辨識（建議用 Chrome／Edge／Safari）。');
  const busy = prep || proc || SK.mineRel || prPlaying() || PR.ex !== ''; // 回放中（含關閉中）不能錄音：和 speak.js 的 skMineBusy 一樣，要先按「停止回放」
  const micCls = rec ? 'bg-rose-600 text-white animate-pulse' : busy ? 'bg-slate-300 dark:bg-slate-700 text-slate-500' : 'bg-indigo-600 hover:bg-indigo-700 text-white';
  const lbl = rec ? (long ? '🔴 錄音中…念完再點一次停止' : '🔴 請念出來…') : prep ? '⏳ 準備麥克風…' : (SK.mineRel || PR.ex === 'settle') ? '⏳ 正在關閉播放音檔…完成後即可錄音' : PR.ex === 'play' ? '🔊 範例播放中…請先按「⏹ 停止」，音檔關閉後才能錄音' : prPlaying() ? '🔊 播放錄音中…請先按「⏹ 停止回放」，音檔關閉後才能錄音' : proc ? '⏳ 辨識中…' : PR.dead ? '⚠ 麥克風被系統卡住了，請看下方說明' : '點麥克風開始（或按 P 鍵）';
  const lblM = rec ? (long ? '🔴 錄音中…念完再點一次' : '🔴 請念出來…') : prep ? '⏳ 準備麥克風…' : (SK.mineRel || PR.ex === 'settle') ? '⏳ 正在關閉音檔…' : PR.ex === 'play' ? '🔊 範例播放中' : prPlaying() ? '🔊 播放我的錄音' : proc ? '⏳ 辨識中…' : PR.dead ? '⚠ 麥克風卡住，看下方說明' : '點麥克風開始'; // 手機：短句，固定高度
  let res = '';
  if (r) {
    if (r.none) res = '<p class="text-sm text-rose-600 dark:text-rose-400">沒有辨識到聲音，靠近麥克風再試一次。</p>';
    else if (r.az) res = prAzResH(r);
    else res = prBrResH(r);
  }
  if (PR.blob) { // 剛錄好的這一次：聽我／Azure 評我／存檔（三顆位置固定，不能按時變灰，不會忽然消失）
    const pl = prPlaying() && !PR.playId, azd = !!(r && r.az), azOk = !azd && PR.st === 'idle' && PR.ex === '' && !prPlaying() && !SK.mineRel && navigator.onLine && window.isSecureContext && prAzLeft() > 0, sv = PR.blob._saved;
    const b3 = (fn, on, t, tt) => `<button onclick="${fn}" ${on ? '' : 'disabled'} title="${tt}" class="${skCtl} ${on ? '' : 'opacity-50'}">${t}</button>`;
    res += `<div class="pr-b3 mt-3">${b3('prPlayMine()', !SK.mineRel && PR.ex === '', SK.mineRel ? '⏳ 關閉中' : pl ? '⏹ 停止' : '▶ 聽我', '聽我的錄音（鍵盤 O）')}${b3('prAzStart(PR.blob)', azOk, azd ? '☁ Azure 已評' : '☁ Azure 評我', '把這段錄音送 Azure 評分')}${b3('prSaveRec()', !sv, sv === 'ok' ? '✓ 已存檔' : sv ? '⏳ 存檔中' : '💾 存檔', '存到「我的錄音」')}</div><p class="mt-1.5 text-[0.6875rem] text-slate-400">沒存檔的錄音，關閉視窗就刪除</p>`;
  }
  const hot = PR.dead || PR.fail >= 2 || !!PR.err; // 平常是不顯眼的小字；麥克風全靜音、連續沒收到聲音或出錯時變成明顯的橘色提示
  const reset = hot
    ? `<div class="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-800 dark:text-amber-300 text-center"><p class="mb-1.5">${PR.dead ? 'iPhone 的麥克風被系統卡住了（錄到的是全靜音），這個狀態在這個頁面裡救不回來。' : PR.fail >= 2 ? '連續 ' + PR.fail + ' 次沒收到聲音，麥克風可能卡住了。' : '麥克風可能卡住了。'}</p>${/權限/.test(PR.err) ? skPermHelp() + '<div class="h-2"></div>' : ''}<p>請按「重新載入頁面」；還是不行，請把 App 從多工畫面上滑關掉再開。</p><button onclick="(VPEMB ? window.parent : window).location.reload()" class="${skCtl} mt-2">🔄 重新載入頁面</button></div>`
    : '';
  const mrRow = prAzRowH();
  const dbg = PR.dbg
    ? `<div class="mt-4 rounded-lg border border-slate-300 dark:border-slate-700 p-3"><div class="flex flex-wrap items-center gap-2 mb-2"><button onclick="skLogCopy()" class="${skCtl}">📋 複製</button><button onclick="skLogClear()" class="${skCtl}">清除</button><button onclick="prDbg()" class="${skCtl}">收起</button></div><div class="flex flex-wrap items-center gap-2 mb-2 text-xs"><span class="text-slate-500">常駐麥克風</span><button onclick="prKeepSet(1)" class="${skSeg(prKeepOn())} !py-1">開</button><button onclick="prKeepSet(0)" class="${skSeg(!prKeepOn())} !py-1">關</button><span class="text-slate-400">開＝和語音練習一樣，整頁只開一次麥克風</span></div><div class="flex flex-wrap items-center gap-2 mb-2 text-xs"><span class="text-slate-500">錄音檔</span><button onclick="prRecSet(1)" class="${skSeg(prRecOn())} !py-1">開</button><button onclick="prRecSet(0)" class="${skSeg(!prRecOn())} !py-1">關</button><span class="text-slate-400">關＝只用語音辨識、不開 getUserMedia（沒有回放，對照測試用）</span></div><div class="flex flex-wrap items-center gap-2 mb-2 text-xs"><span class="text-slate-500">評分</span><button onclick="prStrictSet(0)" class="${skSeg(!prStrictOn())} !py-1">寬鬆</button><button onclick="prStrictSet(1)" class="${skSeg(prStrictOn())} !py-1">嚴格</button><span class="text-slate-400">寬鬆＝5 個候選取最高分；嚴格＝只看引擎第 1 候選</span></div><div class="flex flex-wrap items-center gap-2 mb-2 text-xs"><span class="text-slate-500">直接重播</span><button onclick="prReplaySet(1)" class="${skSeg(prReplayOn())} !py-1">開</button><button onclick="prReplaySet(0)" class="${skSeg(!prReplayOn())} !py-1">關</button><span class="text-slate-400">開＝播放中按 Enter 或頁面的 🔊 立刻從頭播；關＝原本做法（按一下停止，關閉完才能再播）</span></div><pre id="sk-log" class="text-[0.6875rem] leading-snug whitespace-pre-wrap break-all max-h-60 overflow-y-auto text-slate-600 dark:text-slate-300">${esc(skLogText())}</pre></div>`
    : `<div class="mt-3 text-center"><button onclick="prDbg()" class="text-xs text-slate-400 underline underline-offset-2 cursor-pointer">🎙 麥克風測試紀錄</button></div>`;
  ov.innerHTML = `<div class="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/50"${veil ? ' style="background:#020617"' : ''} onclick="if(event.target===this)prClose()">
    <div class="pr-sheet w-full md:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-2xl md:rounded-2xl bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 p-5 shadow-xl" style="padding-bottom:max(1.25rem,env(safe-area-inset-bottom))">
      <div class="flex items-center justify-between gap-2 mb-3"><h3 class="font-bold">${VP.L ? '🎲 語音練習' : '🎙 發音練習'}${nv ? ` <span class="text-xs font-normal text-slate-400">${nv.pos}/${nv.total}</span>` : ''}</h3>
        <span class="text-xs text-slate-500">${rc.b ? `🏆 最高 <b class="rounded px-1.5 py-0.5 ${skPctCls(rc.b)}">${rc.b}%</b> · 練習 ${rc.n} 次` : '還沒練習過'}${rc.pl ? ` · 聽 ${rc.pl} 次` : ''}${rc.az ? `<span class="block mt-1" title="用 Azure 評分的歷來最高分">☁ Azure 最高 <b class="rounded px-1.5 py-0.5 ${skPctCls(rc.az)}">${rc.az}%</b></span>` : ''}</span>
        <button onclick="prClose()" class="text-slate-400 hover:text-slate-600 text-2xl leading-none px-1 cursor-pointer" aria-label="關閉">×</button></div>
      ${PR.back ? `<p class="mb-2"><button onclick="prBackSent()" class="nv nv-2" style="max-width:100%"><span class="truncate">← 回到原句：${esc(PR.back.text.length > 38 ? PR.back.text.slice(0, 38) + '…' : PR.back.text)}</span></button></p>` : ''}${prEnPosH(PR.text)}${S.prEn ? '<p class="text-lg text-slate-400 leading-relaxed mb-3">（英文已隱藏：先聽範例，再憑耳朵念出來）</p>' : `<p id="pr-text" class="${long ? 'text-lg' : 'text-3xl'} font-bold leading-relaxed break-words mb-3">${esc(PR.text)}</p>${(() => { const ds = PR.src && PR.src.dataset, ip = (ds && ds.ipa) || prIpaOf(PR.text) || PR.ipa; return (ip ? `<p class="-mt-2 mb-3 text-base text-slate-500">${esc(ip)}</p>` : '') + (ds && ds.het ? '<p class="-mt-1 mb-3 text-xs text-amber-700 dark:text-amber-300 leading-relaxed">📢 同字不同音：念：' + esc(PR.text) + '</p>' : ''); })()}`}${(() => { const z0 = PR.zh || prZhOf(PR.text), z = !S.prZh ? '' : df && !prDefShown() ? prDefZh(z0) : z0, ps = (PR.src && PR.src.dataset && PR.src.dataset.pos) || PR.pos || prOwnPos(PR.src, PR.text) || prPosOf(PR.text, z0, !!(PR.src && PR.src.dataset && PR.src.dataset.het)); if (!z && !ps) return ''; /* 詞性不受「中文」「英文」顯示開關影響，查得到就一律顯示 */ return `<p class="${prWc(PR.text) > 3 ? '' : '-mt-1 '}mb-3 text-base leading-relaxed text-slate-600 dark:text-slate-300">${ps ? `<span class="inline-block mr-1.5 align-middle text-xs font-semibold rounded px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">${esc(ps)}</span>` : ''}${esc(z).split('\n').map((s, i) => i ? `<span class="block text-sm text-slate-500 dark:text-slate-400">${s}</span>` : s).join('')}</p>`; })()}
      ${prDefH(df)}
      ${warn.length ? `<div class="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-3 mb-3 text-xs text-amber-800 dark:text-amber-300 space-y-1">${warn.map(w => `<p>⚠ ${esc(w)}</p>`).join('')}</div>` : ''}
      <div class="pr-tools flex flex-wrap items-center gap-2 mb-3"><button onclick="prListen()" ${PR.ex === 'settle' || PR.st !== 'idle' ? 'disabled' : ''} class="${skCtl} ${PR.ex === 'settle' || PR.st !== 'idle' ? 'opacity-50' : ''}">${PR.ex === 'settle' ? '⏳ 關閉中…' : PR.ex === 'play' ? '⏹ 停止' : '🔊 聽範例'}</button>${(() => { const has = PR.refUrl && PR.refKey === PR.key && navigator.onLine && window.isSecureContext && prAzLeft() > 0, on = has && PR.st === 'idle' && PR.ex === ''; return on || mob ? `<button onclick="prRefEval()" ${on ? '' : 'disabled'} title="先聽一次範例，才能評範例" class="${skCtl} ${on ? '' : 'opacity-50'}">☁ 評範例</button>` : ''; })()}
        <span class="ml-auto flex flex-wrap items-center justify-end gap-2"><button onclick="prEnToggle()" aria-pressed="${!!S.prEn}" title="鍵盤 ←" class="${skCtl}">${S.prEn ? '👁 英文' : '🙈 英文'}</button>${(() => { const z = PR.zh || prZhOf(PR.text); return z ? `<button onclick="prZhToggle()" title="鍵盤 →" class="${skCtl}">${S.prZh ? '🙈 中文' : '👁 中文'}</button>` : '<span class="text-xs text-slate-400">沒有中文翻譯</span>'; })()}</span></div>
      <section class="pr-mic-box sticky top-0 z-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-md px-3 py-2 mb-2"><div class="flex items-center gap-3">
        <button onclick="prToggle()" ${busy ? 'disabled' : ''} class="h-12 w-12 shrink-0 rounded-full text-xl shadow ${micCls}" aria-label="錄音">${rec ? '⏹' : '🎙'}</button>
        <div class="min-w-0 flex-1"><p class="pr-lbl text-xs text-slate-500 leading-snug">${mob ? lblM : lbl}</p>
          ${mob ? '' : `<p id="pr-heard" class="text-xs text-slate-500 italic break-words line-clamp-2 empty:hidden">${rec ? esc((PR.final + ' ' + PR.interim).trim()) : ''}</p>`}</div>${nv ? [[-1, '↑', nv.prev, '上一句'], [1, '↓', nv.next, '下一句']].map(([d, ic, ok, nm]) => `<button onclick="prNav(${d})" ${ok ? '' : 'disabled'} class="h-10 w-10 shrink-0 rounded-full text-base bg-slate-100 dark:bg-slate-800 ${ok ? 'hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer' : 'opacity-40'}" aria-label="${nm}" title="${nm}（鍵盤 ${d < 0 ? '↑' : '↓'}）">${ic}</button>`).join('') : ''}</div>${mob ? '<p id="pr-heard" class="pr-live" aria-live="off"></p>' : ''}</section>
      <div class="mb-3 flex flex-col items-center gap-2">${PR.err ? `<p class="text-xs text-rose-600 dark:text-rose-400 text-center">${esc(PR.err)}</p>` : ''}${reset}${mrRow}</div>
      ${res ? `<div class="mt-3 pt-4 border-t border-slate-200 dark:border-slate-800 text-left">${res}</div>` : ''}
      ${prRefH()}
      ${dbg}
      <p class="mt-3 text-[0.6875rem] text-slate-400 text-center">快捷鍵：P＝錄音／停止，O＝聽我的錄音，Enter＝聽範例${prReplayOn() ? '（播放中再按＝從頭播）' : ''}，↑／↓＝上一句／下一句，←＝英文顯示／隱藏，→＝中文顯示／隱藏，Esc＝關閉<br>選取上面的英文字、片語或句子，下方會跳出「＋ 入庫」</p>
    </div></div>`;
  ov.dataset.k = PR.key;
  if (top0) ov.querySelector('.pr-sheet').scrollTop = top0;
  if (mob) prHeardSet();
}
const prMob = () => !!(window.matchMedia && matchMedia('(max-width:767px)').matches);
function prHeardSet() { // 即時文字。手機：固定高度的一行，只放最新的 3～5 個字；字太長放不下就減到 1～3 個。電腦：照原本顯示全部
  const el = document.getElementById('pr-heard'); if (!el) return;
  const t = (PR.final + ' ' + PR.interim).trim();
  if (!el.classList.contains('pr-live')) { el.textContent = t || '…'; return; }
  const on = PR.st === 'rec' || PR.st === 'proc', W = on && t ? t.split(/\s+/) : [];
  el.classList.toggle('pr-ph', !W.length);
  if (!W.length) { el.textContent = on ? '…' : '你念的字會顯示在這裡'; return; }
  for (let k = Math.min(5, W.length); k >= 1; k--) { el.textContent = W.slice(-k).join(' '); if (el.scrollWidth <= el.clientWidth + 1) break; }
}
function prZhToggle() { S.prZh = !S.prZh; save(); prRender(); }
function prEnToggle() { S.prEn = S.prEn ? 0 : 1; save(); prRender(); } // 手動隱藏英文（含音標），只靠聽來練習；存在 S.prEn
function prDbg() { PR.dbg = !PR.dbg; prRender(); }

/* ================= 錄音＋語音辨識 =================
   做法沿用語音練習（speak.js）的「手機麥克風穩定化」：
   ① 錄音前先放掉所有播放資源（prRelease），並和上一次收麥克風隔至少 prSettle 毫秒（常駐麥克風開著時為 0）。
   ② 辨識斷線自動用「新物件」重開；6 秒內沒有 soundstart／speechstart／result 就重開辨識（最多 2 次）。
   ③ iPhone 用常駐麥克風（skKeepGet）：視窗開著期間重用同一條串流。
   ④ 開始 1.8 秒後若錄到的完全是 0（peak=0）＝串流死了，立刻停止並提示重新載入（不自動重試）。
   除錯記錄寫進 speak.js 的 skLog，視窗最下方「🐞 除錯記錄」可展開、複製。 */
const prSettle = () => (typeof S.spkWait === 'number' ? S.spkWait : PR.fail ? 700 : SK_MOB ? 350 : 0);
function prToggle() {
  skLog('PR 點麥克風 st=' + PR.st);
  if (PR.st === 'rec') { prStop(); return; }
  if (PR.st !== 'idle') return;
  if (PR.ex !== '' || prPlaying() || SK.mineRel) { try { dnToast('請先按 ⏹ 停止播放，等音檔關閉後再錄音'); } catch (e) {} return; } // 播放（含關閉中）時不接著錄音
  if (prAzOn()) { prAzStart(); return; } // Azure 發音評分（電腦預設）
  PR.az = false;
  const SRc = skSR();
  if (!SRc) { PR.err = '此瀏覽器不支援語音辨識。'; prRender(); return; }
  prKeepLog('錄音前'); prKeepTouch();
  let freed = false;
  if (!prKeepOn() && SK.keepSt && !(typeof cur !== 'undefined' && cur.view === 'speak')) { try { skKeepFree(); freed = true; SK.lastEnd = Date.now(); } catch (e) {} }
  skAudioSession('play-and-record');
  prRelease();
  prCancel(true);
  Object.assign(PR, { err: '', dead: false, final: '', interim: '', alts: [], confs: [], candCf: [], cands: null, res: null, nb: false, restart: 0, rsT: [], stopping: false, wdN: 0, blob: null, st: 'prep', pk: 0, blk: 0 });
  prRender();
  const tk = ++PR.tk, wait = Math.max(Math.max(prSettle(), prKeepOn() ? 0 : (freed ? 600 : 400)) - (Date.now() - (SK.lastEnd || 0)), 0);
  skLog('PR 準備錄音 等待 ' + wait + 'ms');
  if (wait) setTimeout(() => prGo(tk), wait); else prGo(tk); // 沒有要等就同步開始（保留使用者手勢，iOS 需要）
}
function prGo(tk) {
  if (tk !== PR.tk || PR.st !== 'prep') return;
  PR.st = 'rec'; PR.everUp = false; PR.stopping = false;
  const r = prSrNew(tk, true);
  try { r.start(); skLog('PR r.start() 成功'); prSrWatch(tk, r); }
  catch (e) { skLog('PR r.start() 丟出 ' + (e && e.name) + ' ' + (e && e.message)); PR.sr = null; PR.st = 'idle'; PR.err = '語音辨識沒有啟動成功。請再錄一次；還是不行請把 App 從多工畫面上滑關掉再開。'; prRender(); return; }
  prMediaStart(tk);
  clearTimeout(PR.timer); PR.timer = setTimeout(() => { if (PR.st === 'rec' && tk === PR.tk) prStop(); }, prWc(PR.text) <= 3 ? 15000 : 60000);
  prRender();
}
function prSrNew(tk, fresh) { // 每次（含重啟）都建新的辨識物件，比重複 start 同一個穩
  const SRc = skSR(); if (!SRc) return null;
  const r = (fresh && S.prReuse === 1 && PR.keep) || new SRc(); r._ended = false; PR.keep = r; PR.sr = r; PR.t0 = Date.now(); // 預設每次新建（實測：重用時第 2 次就靜音）。S.prReuse=1 才重用（對照測試用）
  r.lang = 'en-US'; r.continuous = S.spkCont !== 0; r.interimResults = true; r.maxAlternatives = 5;
  const id = (PR.srN = (PR.srN || 0) + 1), few = prWc(PR.text) <= 3;
  const ev = n => () => { skLog('PR SR#' + id + ' ' + n + ' +' + (Date.now() - PR.t0) + 'ms' + (r === PR.sr ? '' : '（舊的）')); if ((n === 'soundstart' || n === 'speechstart') && r === PR.sr) PR.everUp = true; }; // 只有 soundstart／speechstart／result 才算真的收到聲音；audiostart 只代表辨識開了
  ['start', 'audiostart', 'soundstart', 'speechstart', 'speechend', 'soundend', 'audioend', 'nomatch'].forEach(n => { r['on' + n] = ev(n); });
  skLog('PR SR#' + id + ' 建立');
  r.onresult = e => {
    if (r !== PR.sr) return;
    PR.everUp = true; PR.rsT = [];
    let itm = '';
    for (let k = e.resultIndex; k < e.results.length; k++) {
      const q = e.results[k];
      if (q.isFinal) { PR.restart = 0; PR.final = (PR.final + ' ' + q[0].transcript).trim(); PR.alts.push(Array.from(q).map(a => a.transcript)); PR.confs.push(Array.from(q).map(a => a.confidence)); }
      else itm += ' ' + q[0].transcript;
    }
    PR.interim = itm.trim();
    prHeardSet();
    if (few && PR.alts.length) prStop(); // 單字／短詞：辨識到一句就自動結束
  };
  r.onerror = e => {
    skLog('PR SR#' + id + ' ERROR ' + e.error + (e.message ? ' ' + e.message : '') + (r === PR.sr ? '' : '（舊的）'));
    if (r !== PR.sr || e.error === 'no-speech' || e.error === 'aborted') return;
    PR.err = ({ 'not-allowed': '麥克風權限被拒絕：請點網址列左邊的圖示（🔒 或 ⚙）→「麥克風」→ 允許，然後重新整理頁面。', 'service-not-allowed': '此瀏覽器不允許語音辨識服務。', 'audio-capture': '找不到麥克風，或被其他程式佔用。', network: '語音辨識需要網路連線。' })[e.error] || ('語音辨識錯誤（' + e.error + '），請再試一次。');
    prStop();
  };
  r.onend = () => {
    r._ended = true;
    skLog('PR SR#' + id + ' end st=' + PR.st + ' stopping=' + PR.stopping + (r === PR.sr ? '' : '（舊的）'));
    if (r !== PR.sr) return;
    if (PR.stopping) { if (PR.srEnd) PR.srEnd(); return; }
    if (PR.st === 'rec') { // 非使用者停止（停頓、瀏覽器自己斷線）→ 用新物件接回去，直到使用者按停止
      if (PR.interim) { PR.final = (PR.final + ' ' + PR.interim).trim(); PR.interim = ''; }
      const now = Date.now(); PR.rsT = (PR.rsT || []).filter(t => now - t < 8000); PR.rsT.push(now);
      if (PR.rsT.length <= 6) { prSrRestart(tk, 0); return; } // 8 秒內連續斷 6 次以上才放棄（代表真的壞了）
      prStop();
    }
  };
  return r;
}
function prSrOff(old) { if (old) { old.onresult = old.onend = old.onerror = old.onaudiostart = old.onsoundstart = old.onspeechstart = null; try { old.abort(); } catch (e) {} } }
function prSrRestart(tk, n) { // start 失敗（上一個還沒完全結束）就等一下再試，不默默放棄
  setTimeout(() => {
    if (tk !== PR.tk || PR.st !== 'rec' || PR.stopping) return;
    skLog('PR 自動重開辨識 n=' + n);
    prSrOff(PR.sr);
    const r = prSrNew(tk);
    try { r.start(); prSrWatch(tk, r); }
    catch (e) { skLog('PR 重開 start() 失敗：' + (e && e.name)); if (n < 8) prSrRestart(tk, n + 1); else { PR.err = '語音辨識沒辦法重新啟動，請把 App 從多工畫面上滑關掉再開。'; prStop(); } }
  }, n ? 250 : 60);
}
function prSrWatch(tk, r) { // 看門狗：開始 6 秒內沒有 soundstart／speechstart／result，就用新的辨識物件重開（最多 2 次）
  clearTimeout(PR.wd); if (PR.everUp) return;
  PR.wd = setTimeout(() => {
    if (r !== PR.sr || tk !== PR.tk || PR.st !== 'rec' || PR.stopping || PR.everUp) return;
    const n = (PR.wdN = (PR.wdN || 0) + 1);
    skLog('PR 看門狗：6 秒內沒有 soundstart／speechstart／result（第 ' + n + ' 次）');
    if (n <= 2) { prSrReopen(tk, n); return; }
    PR.fail++; PR.err = '一直沒有聽到聲音。請靠近麥克風再錄一次。'; prRender();
  }, 6000);
}
async function prSrReopen(tk, n) {
  const old = PR.sr; PR.sr = null; prSrOff(old);
  await new Promise(res => setTimeout(res, 300 * n));
  if (tk !== PR.tk || PR.st !== 'rec' || PR.stopping) return;
  const r = prSrNew(tk);
  try { r.start(); skLog('PR 重開辨識 n=' + n); prSrWatch(tk, r); }
  catch (e) { skLog('PR 重開辨識 start() 失敗 ' + (e && e.name)); PR.err = '語音辨識沒有啟動成功。請再錄一次；還是不行請把 App 從多工畫面上滑關掉再開。'; prRender(); }
}
/* ---------- 同步錄下自己的聲音（只存記憶體；做法同 skMediaStart）＋ 偵測麥克風是不是全靜音 ---------- */
async function prMediaStart(tk) {
  PR.mr = null; PR.chunks = [];
  if (!prRecOn()) return; // 只用語音辨識（S.prRec=0）：完全不碰 getUserMedia
  if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) return;
  const keep = prKeepOn();
  let stream;
  try {
    if (keep) stream = await skKeepGet();
    else { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); const t0 = stream.getAudioTracks()[0] || {}; skLog('PR getUserMedia 成功 track=' + t0.readyState + ' muted=' + t0.muted + ' enabled=' + t0.enabled); }
  } catch (e) {
    skLog('PR getUserMedia 失敗 ' + (e && e.name) + ' ' + (e && e.message));
    if (PR.az) { skLog('PR Azure 模式：取不到錄音用麥克風，只評分、不留錄音'); return; } // 不影響 Azure 評分，只是沒有「聽我的錄音」
    PR.err = e && e.name === 'NotAllowedError' ? '麥克風權限被拒絕：請點網址列左邊的圖示（🔒 或 ⚙）→「麥克風」→ 允許，然後重新整理頁面。' : '取不到麥克風（可能被別的 App 佔用）。請再錄一次；還是不行請把 App 從多工畫面上滑關掉再開。';
    return;
  }
  if ((PR.st !== 'rec' && !(PR.az && PR.st === 'prep')) || tk !== PR.tk) { if (!keep) stream.getTracks().forEach(t => t.stop()); return; }
  try { const t1 = stream.getAudioTracks()[0]; if (t1) skLog('PR 串流 enabled=' + t1.enabled + ' muted=' + t1.muted + ' rs=' + t1.readyState); } catch (e) {}
  if (typeof MediaRecorder === 'undefined' && !skPcmOk()) return;
  if (!keep) PR.stream = stream; // 常駐的串流不放進 PR.stream（錄完不能被 stop）
  const mt = typeof MediaRecorder === 'undefined' ? '' : (['audio/webm', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '');
  try {
    const tc = performance.now();
    const mr = skPcmOk() ? new SkPcmRec(stream) : new MediaRecorder(stream, mt ? { mimeType: mt } : undefined);
    skLog('PR 建錄音器耗時 ' + Math.round(performance.now() - tc) + 'ms'); // 正常 <100ms；上千毫秒代表 iOS 音訊硬體還沒穩定
    PR.mr = mr; PR.mime = mr.mimeType || mt;
    mr.ondataavailable = e => { if (e.data && e.data.size) PR.chunks.push(e.data); };
    mr.onstop = () => {
      if (!keep) stream.getTracks().forEach(t => t.stop());
      if (PR.stream === stream) PR.stream = null;
      if (tk === PR.tk) PR.blob = PR.chunks.length ? new Blob(PR.chunks, { type: PR.mime }) : null;
      PR.chunks = []; PR.mr = null;
      if (PR.mrDone) PR.mrDone();
      if (tk === PR.tk && PR.st === 'idle' && PR.res) { prRender(); } // 辨識先結束、錄音檔稍後才好 → 補上回放鈕
    };
    PR.pk = 0; PR.blk = 0; // 量測這條串流有沒有真的收到聲音（包在 SkPcmRec 的處理函式外面，不改 speak.js）
    if (mr.proc && mr.proc.onaudioprocess) {
      const o = mr.proc.onaudioprocess;
      mr.proc.onaudioprocess = function (e) {
        try { const d = e.inputBuffer.getChannelData(0); let m = 0; for (let i = 0; i < d.length; i += 8) { const v = d[i] < 0 ? -d[i] : d[i]; if (v > m) m = v; } if (m > PR.pk) PR.pk = m; PR.blk++; } catch (x) {}
        return o.apply(this, arguments);
      };
    }
    mr.start();
    clearTimeout(PR.mt); if (!PR.az) PR.mt = setTimeout(() => prMicCheck(tk), 1800); // Azure 模式不做全靜音偵測（Azure 自己會回報錯誤）
  } catch (e) { skLog('PR 建立錄音器失敗 ' + (e && (e.name || e.message))); if (!keep) stream.getTracks().forEach(t => t.stop()); PR.stream = null; PR.mr = null; }
}
function prMicCheck(tk) { // 真的麥克風連環境雜音都不會是精確的 0
  if (tk !== PR.tk || PR.st !== 'rec' || PR.stopping || !PR.mr || PR.mr.state === 'inactive') return;
  if (PR.blk > 0 && PR.pk > 0.0001) { skLog('PR 麥克風檢查 OK peak=' + PR.pk.toFixed(4)); return; }
  skLog('PR 麥克風檢查：沒有訊號 peak=' + PR.pk + ' blocks=' + PR.blk);
  prMicDead();
}
function prMicDead() { // 串流是 live 但全是 0：這個狀態在同一頁內救不回來（實測重試 0／5），所以不重試，直接講清楚
  prKeepLog('檢查失敗');
  PR.dead = true; PR.fail++; PR.err = ''; PR.holdUntil = 0;
  prCancel(true);                    // 停辨識、停錄音器、不留 blob
  try { skKeepFree(); } catch (e) {} // 放掉這條死掉的串流，下次手動再按會重新取
  skAudioSession('play-and-record');
  prRender();
}
function prStop() {
  if (PR.st !== 'rec') return;
  if (PR.az) { prAzStop(); return; }
  skLog('PR 停止錄音');
  PR.st = 'proc'; PR.stopping = true; clearTimeout(PR.timer); clearTimeout(PR.wd); clearTimeout(PR.mt);
  const tk = PR.tk, ws = [];
  if (PR.sr) ws.push(new Promise(res => { PR.srEnd = res; try { PR.sr.stop(); } catch (e) { res(); } }));
  if (PR.mr && PR.mr.state !== 'inactive') ws.push(new Promise(res => { PR.mrDone = res; try { PR.mr.stop(); } catch (e) { res(); } }));
  Promise.race([Promise.all(ws), new Promise(r => setTimeout(r, 1500))]).then(() => { if (tk === PR.tk && PR.st === 'proc') prFinish(); });
  prRender();
}
function prCancel(keepBlob) {
  try { prAzAbort(); } catch (e) {}
  const had = !!(PR.sr || PR.mr || PR.stream); if (had) SK.lastEnd = Date.now();
  PR.tk++; clearTimeout(PR.timer); clearTimeout(PR.wd); clearTimeout(PR.mt); PR.stopping = true;
  const r = PR.sr; PR.sr = null;
  if (r) { r.onresult = r.onend = r.onerror = null; try { r.abort(); } catch (e) {} }
  PR.srEnd = null; PR.st = 'idle';
  const m = PR.mr; PR.mr = null; PR.mrDone = null; PR.chunks = [];
  if (m) { m.ondataavailable = null; m.onstop = null; try { if (m.state !== 'inactive') m.stop(); } catch (e) {} }
  if (PR.stream) { PR.stream.getTracks().forEach(t => t.stop()); PR.stream = null; }
  if (!keepBlob) prMineDrop(); // 換字、關閉視窗、切到背景：舊錄音一律刪掉
}
function prFinish() {
  const r = PR.sr; PR.sr = null; PR.srEnd = null; PR.st = 'idle'; SK.lastEnd = Date.now(); clearTimeout(PR.wd);
  if (r) { r.onresult = r.onend = r.onerror = null; if (!r._ended) { try { r.abort(); } catch (e) {} } } // 確實關掉辨識，釋放麥克風
  const m = PR.mr; PR.mr = null; PR.mrDone = null;
  if (m) { m.ondataavailable = null; m.onstop = null; try { if (m.state !== 'inactive') m.stop(); } catch (e) {} }
  if (PR.stream) { PR.stream.getTracks().forEach(t => t.stop()); PR.stream = null; }
  const heard = (PR.final + ' ' + PR.interim).trim();
  skLog('PR 完成 heard=' + heard.length + '字 blob=' + (PR.blob ? PR.blob.size + 'B' : '無') + ' peak=' + (PR.pk || 0).toFixed(4) + ' blocks=' + PR.blk);
  if (!heard && !PR.err && PR.blk >= 6 && PR.pk <= 0.0001) { PR.res = null; prMicDead(); return; } // 還沒到 1.8 秒檢查就按了停止，但錄到的全是 0：一樣是串流死了
  // 注意：只是「沒說話／沒辨識到」不放掉常駐麥克風（speak.js 實測：放掉再重取＝全靜音）
  PR.fail = heard ? 0 : PR.fail + 1; // 沒辨識到字連續 2 次 → 畫面提醒
  // 候選：只有一段時，辨識引擎給的前幾名候選都試，取最高分（單字常聽成同音字，第二、三名才是對的）
  let c = PR.alts.length === 1 ? PR.alts[0].slice() : [PR.final], cf = PR.alts.length === 1 ? (PR.confs[0] || []).slice() : [PR.confs.length ? PR.confs.reduce((n, a, i) => { const w = Math.max(1, String((PR.alts[i] || [])[0] || '').trim().split(/\s+/).length); n.s += (typeof a[0] === 'number' ? a[0] : 0) * w; n.w += w; return n; }, { s: 0, w: 0 }) : null].map(o => o && o.w && o.s > 0 ? o.s / o.w : undefined); // cf：每個候選的辨識信心（0～1；瀏覽器沒給或只有一段以上時沒有）
  if (PR.interim) { c.push((PR.final + ' ' + PR.interim).trim()); cf.push(undefined); }
  const cp = c.map((s, i) => [String(s).trim(), cf[i]]).filter(p => p[0]);
  PR.cands = cp.map(p => p[0]); PR.candCf = cp.map(p => p[1]);
  if (!PR.cands.length && PR.err) { PR.res = null; prRender(); return; } // 出錯就只顯示錯誤，不要再多一行「沒辨識到聲音」
  prScore(true); prRender();
}
/* 整點時間（ten o'clock ↔ 10:00）的還原、同音字等放寬規則：都在 speechmatch.js（skFixHeard／skEq），這裡不另寫。 */
function prConfH(r) { // 辨識信心（瀏覽器語音辨識給的 confidence）：只顯示，不影響分數與最高分紀錄
  const f = v => typeof v === 'number' && v > 0 ? Math.round(v * 100) : 0, a = f(r.conf), t = f(r.topConf), bits = [];
  if (r.strict) bits.push('<b>嚴格模式</b>：只看引擎第 1 候選' + (r.lenient > r.pct ? '；寬鬆模式（取 5 個候選最高分）會是 <b>' + r.lenient + '%</b>' : ''));
  if (a) bits.push('辨識信心 <b class="' + (a < 60 ? 'text-amber-600 dark:text-amber-400' : '') + '">' + a + '%</b>' + (a < 60 ? '（引擎不太確定，可能沒念清楚）' : ''));
  if (r.alt > 0 && r.top) bits.push('引擎第一選聽成「' + esc(r.top) + '」' + (t ? '（' + t + '%）' : '') + '，分數取第 ' + (r.alt + 1) + ' 個候選');
  if (!a) bits.push('此瀏覽器沒有提供辨識信心（confidence＝' + (typeof r.conf === 'number' ? r.conf : '無') + '）');
  return bits.length ? '<p class="mb-2 text-xs text-slate-500">' + bits.join(' · ') + '<span class="block text-slate-400">信心是引擎對「聽成這些字」的把握，不是發音準確度。</span></p>' : '';
}
function prScore(record) {
  if (!PR.cands || !PR.cands.length) { PR.res = { none: true }; return; }
  const all = skScoreCands([{ t: PR.text }], PR.cands); // speechmatch.js：每個候選各算一次取最高分（含整點時間還原、同音字放寬）；all＝{h, c, i}
  const strict = prStrictOn() && PR.cands.length > 1, best = strict ? skScoreCands([{ t: PR.text }], PR.cands.slice(0, 1)) : all; // 嚴格模式：只拿引擎第 1 候選評分（S.prStrict）；只有 1 個候選時兩種模式相同
  const cf = PR.candCf || [];
  PR.res = { heard: best.h, pct: best.c.pct, words: best.c.sents[0].words, diff: best.c.diff, conf: cf[best.i], alt: best.i, top: PR.cands[0], topConf: cf[0], strict: prStrictOn(), lenient: strict ? all.c.pct : 0 }; // conf＝採用那個候選的辨識信心；alt＞0＝分數取的不是引擎第一選
  if (record) { PR.nb = prRecord(PR.key, best.c.pct); prRefreshBadges(); if (PR.nb) { try { dnToast('🏆 新的最高分 ' + best.c.pct + '%'); } catch (e) {} } }
}

/* ================= 弱字練習（Azure 結果畫面） =================
   prSayWord(i, slow)：播放結果裡第 i 個字的發音（語音合成；slow＝慢速）。走和「聽範例」同一套狀態（PR.ex），所以不會和錄音搶麥克風。
   prPracWord(i)：把這個字單獨開成練習視窗（可聽、可錄、Azure 單字評分、記最高分），上方有「← 回到原句」。
   prBackSent()：回到原本的句子，並還原剛剛的評分結果。 */
function prSayWord(i, slow) {
  const w = PR.res && PR.res.az && PR.res.az.words[i]; if (!w || !w.w) return;
  prSayText(w.w, slow);
}
function prPracWord(i) {
  const a = PR.res && PR.res.az, w = a && a.words[i]; if (!w || !w.w) return;
  const word = String(w.w).replace(/[^A-Za-z0-9'\u2019-]/g, ''); if (!word) return;
  const back = { text: PR.text, src: PR.src, seg: PR.seg, res: PR.res }, ipa = (w.ph || []).map(p => p.p).join('');
  prOpen(word, null);
  PR.back = back; PR.ipa = ipa ? '/' + ipa + '/' : '';
  prRender();
}
function prBackSent() {
  const b = PR.back; if (!b) return;
  prOpen(b.text, b.src, b.seg);
  PR.res = b.res; prRender();
}

/* ================= Azure 發音評分（電腦預設；手機預設仍用瀏覽器辨識） =================
   流程：Cloudflare Worker 用金鑰換短效 token（金鑰不放在網頁）→ Azure Speech SDK 用 token 直接收麥克風 → 回傳「準確度／流暢度／完整度／總分」＋每個字、每個音的分數。
   總分（pronunciationScore）當作這一次的分數，沿用 prRecord／最高分徽章／詳解總分；另外用 prRecordAz 單獨記 Azure 的歷來最高分。
   用量：只記「錄音秒數」（Azure 免費層每月 300 分鐘）存在 S.prAzUse＝{ m：月份, sec：秒數, n：次數 }；這是估算，實際用量以 Azure 入口網站為準。
   開關：S.prAz＝1 強制用 Azure、0 強制用瀏覽器、未設定＝電腦用 Azure／手機用瀏覽器。視窗下方有切換鈕。
   沒有韻律評分（prosody，Azure 另外計費）。Azure 模式另開一條麥克風串流同步錄音（只存記憶體），結果畫面可以「聽我的錄音」。 */
const PR_AZ = {
  worker: 'https://icy-glitter-1619.youngboy7326.workers.dev/',
  sdk: 'https://cdn.jsdelivr.net/npm/microsoft-cognitiveservices-speech-sdk@1.40.0/distrib/browser/microsoft.cognitiveservices.speech.sdk.bundle-min.js',
  free: 300,            // 免費層每月分鐘數（F0）
  tok: null, tokT: 0, loading: null, rec: null, t0: 0, segs: []
};
const prAzMonth = () => new Date().toISOString().slice(0, 7);
function prAzUse() { const u = S.prAzUse; return (u && u.m === prAzMonth()) ? u : { m: prAzMonth(), sec: 0, n: 0 }; }
function prAzAdd(sec) { const u = prAzUse(); u.sec += Math.max(0, Math.round(sec)); u.n++; S.prAzUse = u; save(); }
const prAzLeft = () => Math.max(0, PR_AZ.free * 60 - prAzUse().sec);
const prAzWanted = () => S.prAz === 1 || (S.prAz === undefined && !(typeof SK_MOB !== 'undefined' && SK_MOB));
const prAzOn = () => !!(prAzWanted() && navigator.onLine && window.isSecureContext && prAzLeft() > 0);
function prAzSet(v) { S.prAz = v; save(); try { skLog('PR 設定 評分引擎=' + (v ? 'Azure' : '瀏覽器')); } catch (e) {} prRender(); }
/* 盲測（預設開；S.prBlind = 0 關閉）：不把標準答案送給 Azure，讓它只憑聲音判讀，再由程式用 skScoreCands 拿「聽到的字」比對目標。
   分數＝Azure 發音分數 × 文字符合比例（聽成別的字就扣分，單字聽錯＝0 分）。 */
const prBlindOn = () => S.prBlind !== 0;
function prBlindSet(v) { S.prBlind = v; save(); try { skLog('PR 設定 盲測=' + (v ? '開' : '關')); } catch (e) {} prRender(); }
/* 韻律評分（停頓、語調；預設開，S.prPros = 0 關閉）。只用在 4 個字以上的句子。 */
const prProsOn = () => S.prPros !== 0;
function prProsSet(v) { S.prPros = v; save(); try { skLog('PR 設定 韻律=' + (v ? '開' : '關')); } catch (e) {} prRender(); }
function prAzLoadSdk() {
  if (window.SpeechSDK) return Promise.resolve();
  return PR_AZ.loading || (PR_AZ.loading = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = PR_AZ.sdk; s.onload = () => res();
    s.onerror = () => { PR_AZ.loading = null; rej(new Error('Azure SDK 載入失敗（網路或擋廣告外掛）')); };
    document.head.appendChild(s);
  }));
}
async function prAzToken() { // token 10 分鐘有效，快取 8 分鐘
  if (PR_AZ.tok && Date.now() - PR_AZ.tokT < 8 * 60 * 1000) return PR_AZ.tok;
  const r = await fetch(PR_AZ.worker, { cache: 'no-store' });
  if (!r.ok) throw new Error('取得 Azure token 失敗（HTTP ' + r.status + '）');
  const j = await r.json(); if (!j || !j.token) throw new Error('Azure token 格式不對');
  PR_AZ.tok = j; PR_AZ.tokT = Date.now(); return j;
}
const prAzErr = e => {
  const d = String((e && (e.errorDetails || e.message)) || e || '');
  if (/401|403|Authentication/i.test(d)) { PR_AZ.tok = null; return 'Azure 驗證失敗，請再試一次；還是不行請檢查 Worker 的金鑰設定。'; }
  if (/429|quota|Too many/i.test(d)) return 'Azure 本月免費額度可能已用完，請改用瀏覽器評分。';
  if (/1006|ConnectionFailure|WebSocket|network/i.test(d)) return '連不上 Azure，請檢查網路後再試。';
  if (/NotAllowed|Permission|denied/i.test(d)) return '麥克風權限被拒絕：請點網址列左邊的圖示 → 麥克風 → 允許，然後重新整理頁面。';
  return 'Azure 辨識錯誤：' + d.slice(0, 120);
};
/* ---------- 標準答案轉成「念法」：Azure 拿參考文字逐字比對你念的英文，句子裡的 9:00、10:30、2026、$25、3rd、20% 等寫法對不上，會被當成漏念或低分。
   送出前先轉成英文念法（只影響送去比對的文字，畫面上的句子不變）。轉換前後的對照會記在 notes，結果畫面會列出來。 */
const PR_ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const PR_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
function prNumW(n) { // 0～999,999,999 → 英文念法（二十五念成 twenty five，不用連字號，才會對成兩個字）
  if (n < 20) return PR_ONES[n];
  if (n < 100) return PR_TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + PR_ONES[n % 10] : '');
  if (n < 1000) return PR_ONES[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' ' + prNumW(n % 100) : '');
  if (n < 1e6) return prNumW(Math.floor(n / 1000)) + ' thousand' + (n % 1000 ? ' ' + prNumW(n % 1000) : '');
  if (n < 1e9) return prNumW(Math.floor(n / 1e6)) + ' million' + (n % 1e6 ? ' ' + prNumW(n % 1e6) : '');
  return String(n);
}
const prYearW = y => { const a = Math.floor(y / 100), b = y % 100; if (y >= 2000 && y < 2010) return b ? 'two thousand ' + prNumW(b) : 'two thousand'; return prNumW(a) + ' ' + (b === 0 ? 'hundred' : b < 10 ? 'oh ' + prNumW(b) : prNumW(b)); };
function prOrdW(n) {
  const w = prNumW(n).split(' '); let l = w.pop();
  const map = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
  l = map[l] || (/y$/.test(l) ? l.replace(/y$/, 'ieth') : l + 'th');
  return w.concat(l).join(' ');
}
function prAzRef(text) { // → { text：送給 Azure 的念法, notes：[[原寫法, 念法], …] }
  const notes = [], rec = (a, b) => { if (a !== b && !notes.some(n => n[0] === a)) notes.push([a.trim(), b.trim()]); return b; };
  let t = String(text || '');
  t = t.replace(/\b(\d{1,2}):(\d{2})\b(\s*[AaPp]\.?\s?[Mm]\.?)?/g, (m, h, mi, ap) => { // 時間：9:00 A.M. → nine A.M.；9:00 → nine o'clock；10:30 → ten thirty；9:05 → nine oh five
    h = +h; mi = +mi; if (h > 24 || mi > 59) return m;
    const sp = mi === 0 ? (ap ? prNumW(h) : prNumW(h) + " o'clock") : prNumW(h) + ' ' + (mi < 10 ? 'oh ' : '') + prNumW(mi);
    return rec(m, sp + (ap || ''));
  });
  t = t.replace(/\$\s?(\d[\d,]*)(?:\.(\d{1,2}))?/g, (m, d, c) => { const n = +d.replace(/,/g, ''); if (!isFinite(n) || n >= 1e9) return m; return rec(m, prNumW(n) + (n === 1 ? ' dollar' : ' dollars') + (c ? ' and ' + prNumW(+(c.length === 1 ? c + '0' : c)) + ' cents' : '')); });
  t = t.replace(/(\d+(?:\.\d+)?)\s*%/g, (m, d) => rec(m, (d.includes('.') ? d.replace(/^(\d+)\.(\d+)$/, (x, a, b) => prNumW(+a) + ' point ' + b.split('').map(c => PR_ONES[+c]).join(' ')) : prNumW(+d)) + ' percent'));
  t = t.replace(/\b(\d{1,3})(st|nd|rd|th)\b/gi, (m, d) => rec(m, prOrdW(+d)));
  t = t.replace(/\b(\d+)\.(\d+)\b/g, (m, a, b) => rec(m, prNumW(+a) + ' point ' + b.split('').map(c => PR_ONES[+c]).join(' ')));
  t = t.replace(/\b\d{1,3}(?:,\d{3})+\b|\b\d+\b/g, m => { const n = +m.replace(/,/g, ''); if (!isFinite(n) || n >= 1e9) return m; return rec(m, (!m.includes(',') && m.length === 4 && n >= 1900 && n <= 2099) ? prYearW(n) : prNumW(n)); });
  return { text: t, notes };
}
function prAzSetup(sdk, t, input) { // 建立辨識器＋發音評分設定
  const few = prWc(PR.text) <= 3;
  const cfg = sdk.SpeechConfig.fromAuthorizationToken(t.token, t.region);
  cfg.speechRecognitionLanguage = 'en-US';
  const blind = prBlindOn(), ref = blind ? { text: '', notes: [] } : prAzRef(PR.text);
  const pa = new sdk.PronunciationAssessmentConfig(ref.text, sdk.PronunciationAssessmentGradingSystem.HundredMark, sdk.PronunciationAssessmentGranularity.Phoneme, !blind); // 盲測沒有參考文字，無法判漏念／多念
  pa.nbestPhonemeCount = 5; // 每個音回傳「最像哪幾個音」
  if (prProsOn() && !few) pa.enableProsodyAssessment = true;
  pa.phonemeAlphabet = 'IPA'; // 音素用 IPA（和畫面上的音標同一套）
  const rec = new sdk.SpeechRecognizer(cfg, input);
  pa.applyTo(rec);
  return { rec, blind, notes: ref.notes };
}
async function prAzStart(file) { // file＝拿剛錄好的聲音重評（不開麥克風）；不給＝現場錄音
  const prev = file ? { res: PR.res, blob: PR.blob } : null;
  prMineStop();
  prCancel(!!file); // 清掉上一次（tk++）；也停掉任何還在跑的 Azure 辨識
  const tk = PR.tk;
  Object.assign(PR, { err: '', dead: false, final: '', interim: '', alts: [], confs: [], candCf: [], cands: null, res: null, nb: false, stopping: false, blob: prev && prev.blob, st: file ? 'proc' : 'prep', az: true });
  PR_AZ.segs = []; PR_AZ.t0 = 0;
  prRender();
  const back = msg => { prCancel(true); PR.res = prev && prev.res; PR.err = msg; prRender(); }; // 重評失敗：保留原本的瀏覽器結果
  try {
    let wav = null;
    if (file) { wav = await prToWav(file); if (wav === file) throw new Error('這段錄音無法轉檔'); }
    await prAzLoadSdk(); const t = await prAzToken(); if (tk !== PR.tk) return;
    const sdk = window.SpeechSDK, few = prWc(PR.text) <= 3;
    const { rec, notes, blind } = prAzSetup(sdk, t, file ? sdk.AudioConfig.fromWavFileInput(new File([wav], 'rec.wav', { type: 'audio/wav' })) : sdk.AudioConfig.fromDefaultMicrophoneInput());
    PR_AZ.blind = blind; PR_AZ.notes = notes; PR_AZ.pros = prProsOn(); PR_AZ.rec = rec;
    rec.recognizing = (s, e) => { if (tk !== PR.tk) return; PR.interim = (e.result && e.result.text) || ''; prHeardSet(); };
    rec.recognized = (s, e) => {
      if (tk !== PR.tk || !e.result || e.result.reason !== sdk.ResultReason.RecognizedSpeech) return;
      PR_AZ.segs.push(e.result); PR.final = (PR.final + ' ' + e.result.text).trim(); PR.interim = '';
      prHeardSet();
      if (few && !file) prAzStop(); // 單字／短詞：辨識到一句就自動結束
    };
    let ended = false;
    const fileDone = () => { // 檔案讀到結尾／出錯／逾時
      if (ended || tk !== PR.tk) return; ended = true; clearTimeout(PR.timer);
      if (PR.err || !PR_AZ.segs.length) { back(PR.err || 'Azure 沒有從這段錄音辨識到聲音。'); return; }
      prAzFinish(tk);
    };
    rec.canceled = (s, e) => { if (tk !== PR.tk) return; if (file) { if (e.reason === sdk.CancellationReason.Error) PR.err = prAzErr(e); fileDone(); return; } if (e.reason === sdk.CancellationReason.Error) PR.err = prAzErr(e); if (PR.st === 'rec') prAzStop(); else if (PR.st === 'prep' && PR.err) { prCancel(true); prRender(); } };
    if (file) {
      prAzAdd((wav.size - 44) / 32000); // 16kHz 16bit 單聲道：每秒 32000 bytes
      PR.timer = setTimeout(fileDone, 60000);
      rec.startContinuousRecognitionAsync(() => {}, err => { if (tk === PR.tk) back(prAzErr(err)); });
      return;
    }
    prMediaStart(tk); // 同步另開一條麥克風串流錄音（只存記憶體，給「聽我的錄音」用）；失敗不影響評分
    rec.startContinuousRecognitionAsync(() => {
      if (tk !== PR.tk) return;
      PR.st = 'rec'; PR_AZ.t0 = Date.now();
      clearTimeout(PR.timer); PR.timer = setTimeout(() => { if (PR.st === 'rec' && tk === PR.tk) prAzStop(); }, few ? 12000 : 60000);
      prRender();
    }, err => { if (tk !== PR.tk) return; PR.err = prAzErr(err); prCancel(true); prRender(); });
  } catch (e) { if (tk !== PR.tk) return; if (file) back(prAzErr(e)); else { PR.err = prAzErr(e); prCancel(true); prRender(); } }
}
function prAzAbort() { // 取消／出錯：關掉辨識；已經錄了的秒數照樣計入用量
  const r = PR_AZ.rec; PR_AZ.rec = null; PR_AZ.segs = [];
  if (PR_AZ.t0) { prAzAdd((Date.now() - PR_AZ.t0) / 1000); PR_AZ.t0 = 0; }
  if (r) { try { r.recognizing = r.recognized = r.canceled = null; r.close(); } catch (e) {} }
}
function prAzStop() {
  if (!PR_AZ.rec || PR.st !== 'rec') return;
  const tk = PR.tk, rec = PR_AZ.rec;
  PR.st = 'proc'; clearTimeout(PR.timer);
  if (PR_AZ.t0) { prAzAdd((Date.now() - PR_AZ.t0) / 1000); PR_AZ.t0 = 0; }
  prRender();
  const fin = () => setTimeout(() => prAzFinish(tk), 400); // 停止後稍等一下，讓最後一段辨識結果進來
  const ws = [new Promise(res => { try { rec.stopContinuousRecognitionAsync(res, res); } catch (e) { res(); } })]; // Azure 收尾 ＋ 錄音檔收尾，兩個都好了才算結果
  if (PR.mr && PR.mr.state !== 'inactive') ws.push(new Promise(res => { PR.mrDone = res; try { PR.mr.stop(); } catch (e) { res(); } }));
  Promise.race([Promise.all(ws), new Promise(r => setTimeout(r, 2500))]).then(fin);
}
function prAzParse(segs, blind, notes, heard) { // Azure 回傳 → { az, pct }（不寫任何紀錄）
    const sdk = window.SpeechSDK, W = []; let pros = 0, pn = 0, wn = 0, pron = 0, acc = 0, flu = 0, com = 0;
    segs.forEach(r => {
      const p = sdk.PronunciationAssessmentResult.fromResult(r), d = p.detailResult || {}, ws = d.Words || d.words || [], n = Math.max(1, ws.length);
      wn += n; pron += (p.pronunciationScore || 0) * n; acc += (p.accuracyScore || 0) * n; flu += (p.fluencyScore || 0) * n; com += (p.completenessScore || 0) * n;
      if (typeof p.prosodyScore === 'number') { pros += p.prosodyScore * n; pn += n; }
      ws.forEach(w => W.push(w));
    });
    const words = W.map(w => { const a = w.PronunciationAssessment || {}; return { w: w.Word || w.word || '', s: Math.round(a.AccuracyScore || 0), e: a.ErrorType || 'None', ph: (w.Phonemes || []).map(p => { const pp = p.PronunciationAssessment || {}; return { p: p.Phoneme || '', s: Math.round(pp.AccuracyScore || 0), nb: (pp.NBestPhonemes || []).slice(0, 3).map(n => ({ p: n.Phoneme || '', s: Math.round(n.Score || 0) })) }; }), br: ((((a.Feedback || {}).Prosody || {}).Break || {}).ErrorTypes || []), it: ((((a.Feedback || {}).Prosody || {}).Intonation || {}).ErrorTypes || []) }; });
    let pct = Math.round(pron / wn), m = null;
    if (blind) { // 用聽到的字比對目標（同音字、時間、數字的放寬都在 speechmatch.js）
      const b = skScoreCands([{ t: PR.text }], [heard]);
      m = { match: b.c.pct, say: pct, words: b.c.sents[0].words, diff: b.c.diff, heard: b.h };
      pct = Math.round(pct * m.match / 100);
    }
    return { az: { pros: pn ? Math.round(pros / pn) : null, acc: Math.round(acc / wn), flu: Math.round(flu / wn), com: Math.round(com / wn), words, heard, few: prWc(PR.text) <= 3, notes: notes || [], blind: m }, pct };
}
function prAzFinish(tk) {
  if (tk !== PR.tk || PR.st !== 'proc') return;
  const rec = PR_AZ.rec, segs = PR_AZ.segs; PR_AZ.rec = null; PR_AZ.segs = [];
  if (rec) { try { rec.recognizing = rec.recognized = rec.canceled = null; rec.close(); } catch (e) {} }
  PR.st = 'idle'; SK.lastEnd = Date.now();
  if (!segs.length) { PR.fail++; PR.res = PR.err ? null : { none: true }; prRender(); return; }
  try {
    const { az, pct } = prAzParse(segs, PR_AZ.blind, PR_AZ.notes, PR.final);
    az.set = prAzSetKey(PR_AZ.blind, PR_AZ.pros);
    PR.fail = 0;
    PR.res = { az, pct, heard: PR.final };
    prRecordAz(PR.key, pct);
    PR.nb = prRecord(PR.key, pct); prRefreshBadges();
    if (PR.nb) { try { dnToast('🏆 新的最高分 ' + pct + '%'); } catch (e) {} }
    try { if (typeof pwRecord === 'function' && (!az.blind || az.blind.match >= 100)) pwRecord(PR.res, PR.text); } catch (e) {} // 發音弱點紀錄（pronweak.js）
  } catch (e) { PR.res = null; PR.err = 'Azure 結果解析失敗：' + (e && e.message); }
  prRender();
}
/* ---------- ☁ 評範例：把剛聽過的範例 mp3 送 Azure，只做對照 ----------
   不寫最高分、練習次數、弱點紀錄，也不動你的結果與錄音。同一音檔＋同樣設定只評一次（記在記憶體，重新整理就清掉）。 */
const PR_REF = new Map();
const prAzSetKey = (blind, pros) => (blind ? 'B' : 'b') + (pros ? 'P' : 'p');
function prWavCut(buf, s, e) { // 常用句只取原 mp3 的那一段（prToWav 的輸出：16kHz 16bit 單聲道、44 bytes 檔頭）
  const at = t => Math.min(buf.byteLength, 44 + Math.floor(t * 16000) * 2), body = buf.slice(at(s), at(e));
  const out = new Uint8Array(44 + body.byteLength); out.set(new Uint8Array(buf, 0, 44)); out.set(new Uint8Array(body), 44);
  const v = new DataView(out.buffer); v.setUint32(4, 36 + body.byteLength, true); v.setUint32(40, body.byteLength, true);
  return out.buffer;
}
async function prRefEval() {
  if (PR.st !== 'idle' || PR.ex !== '' || !PR.refUrl || PR.refKey !== PR.key) return;
  prMineStop();
  const url = PR.refUrl, seg = PR.refSeg, set = prAzSetKey(prBlindOn(), prProsOn());
  const id = [url, seg ? seg.s + '-' + seg.e : '', PR.text, set].join('|');
  PR.refErr = '';
  const hit = PR_REF.get(id);
  if (hit) { PR.ref = hit; prRender(); return; }
  const tk = ++PR.tk;
  let rec = null, sent = false;
  const stop = msg => { // 結束（成功或失敗）
    if (tk !== PR.tk) return;
    clearTimeout(PR.timer); PR_AZ.rec = null; PR.st = 'idle';
    if (rec) { try { rec.recognized = rec.canceled = null; rec.close(); } catch (e) {} rec = null; }
    if (msg) PR.refErr = msg;
    prRender();
  };
  PR.st = 'proc'; PR.interim = ''; prRender();
  try {
    const mp3 = new Blob([await prExFetch(url)], { type: 'audio/mpeg' });
    let wav = await prToWav(mp3); if (wav === mp3) throw new Error('範例音檔無法轉檔');
    if (seg) wav = new Blob([prWavCut(await wav.arrayBuffer(), seg.s, seg.e)], { type: 'audio/wav' });
    await prAzLoadSdk(); const t = await prAzToken(); if (tk !== PR.tk) return;
    const sdk = window.SpeechSDK, segs = [], heard = [];
    const o = prAzSetup(sdk, t, sdk.AudioConfig.fromWavFileInput(new File([wav], 'ref.wav', { type: 'audio/wav' })));
    rec = PR_AZ.rec = o.rec; // 放進 PR_AZ.rec：關視窗、換句時 prCancel 會一併關掉
    const done = err => {
      if (sent || tk !== PR.tk) return; sent = true;
      if (err || !segs.length) { stop(err || 'Azure 沒有從範例辨識到聲音。'); return; }
      try {
        const r = prAzParse(segs, o.blind, o.notes, heard.join(' '));
        r.az.set = set;
        PR.ref = { key: PR.key, az: r.az, pct: r.pct };
        PR_REF.set(id, PR.ref); stop('');
      } catch (e) { stop('Azure 結果解析失敗：' + (e && e.message)); }
    };
    rec.recognized = (s, e) => { if (tk !== PR.tk || !e.result || e.result.reason !== sdk.ResultReason.RecognizedSpeech) return; segs.push(e.result); heard.push(e.result.text); };
    rec.canceled = (s, e) => done(e.reason === sdk.CancellationReason.Error ? prAzErr(e) : '');
    prAzAdd((wav.size - 44) / 32000);
    PR.timer = setTimeout(() => done(''), 60000);
    rec.startContinuousRecognitionAsync(() => {}, err => done(prAzErr(err)));
  } catch (e) { stop(prAzErr(e)); }
}
/* 把 Azure 的字對到文稿的字（最長共同子序列）；回傳長度＝文稿字數，對不到的是 null */
function prRefAlign(az) {
  const split = t => prAzRef(t).text.split(/[\s-]+/).map(w => w.toLowerCase().replace(/\u2019/g, "'").replace(/[^a-z0-9']/g, '')).filter(Boolean);
  const T = split(PR.text), A = [];
  az.words.forEach(w => { if (w.e !== 'Insertion' && w.e !== 'Omission') split(w.w).forEach(k => A.push({ k, w })); });
  const L = Array.from({ length: T.length + 1 }, () => new Array(A.length + 1).fill(0));
  for (let i = T.length - 1; i >= 0; i--) for (let j = A.length - 1; j >= 0; j--) L[i][j] = T[i] === A[j].k ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = T.map(t => ({ t, w: null }));
  for (let i = 0, j = 0; i < T.length && j < A.length;) { if (T[i] === A[j].k) { out[i].w = A[j].w; i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
  return out;
}
/* 一個字裡被標記的音（條件同 prWordTips：低於 80 分，或聽起來像別的音） */
function prBadPh(w) {
  const the = String(w.w).toLowerCase() === 'the';
  return (w.ph || []).map((p, k) => {
    const nb = p.nb || []; let to = '';
    if (nb.length && nb[0].p !== p.p && !(the && k === 1)) { const me = nb.find(x => x.p === p.p); if (!me || me.s < 60) to = nb[0].p; }
    return { p: p.p, s: p.s, k, to };
  }).filter(x => x.s < 80 || x.to);
}
const prFlagged = w => !w || w.s < 80 || w.e === 'Mispronunciation' || prBadPh(w).length > 0;
function prRefH() {
  const R = PR.ref; if (!R || R.key !== PR.key) return PR.refErr ? `<p class="mt-3 text-xs text-rose-600 dark:text-rose-400">${esc(PR.refErr)}</p>` : '';
  const me = PR.res && PR.res.az, same = me && me.set === R.az.set, ref = prRefAlign(R.az), mine = same ? prRefAlign(me) : null;
  const ig = '<b style="color:#64748b">範例也被標 → 可先忽略</b>', go = '<b style="color:#e11d48">只有你被標 → 要練</b>';
  const ph = x => `<b>/${esc(x.p)}/</b>${x.to ? ` 像 /${esc(x.to)}/` : ` ${x.s} 分`}`;
  const na = '<b style="color:#d97706">範例沒聽成這個字，無法比對</b>';
  const heard = `<p class="text-sm mb-2">範例聽成：<b>${esc(R.az.heard || '（沒聽到）')}</b></p>`;
  const rows = ref.map((r, i) => {
    const s = r.w, m = mine && mine[i].w;
    if (!mine) return prFlagged(s) ? `<p class="text-sm"><b>${esc(r.t)}</b>　${s ? prBadPh(s).map(ph).join('、') || s.s + ' 分' : '沒辨識到這個字'}</p>` : '';
    if (!prFlagged(m)) return '';
    let lines;
    if (!m) lines = ['你：沒辨識到這個字　' + (s ? go : na)];
    else {
      const sb = s ? prBadPh(s) : [];
      lines = prBadPh(m).map(x => ph(x) + '　' + (!s ? na : sb.some(y => y.k === x.k && y.p === x.p) ? ig : go));
      if (!lines.length) lines = ['整個字 ' + m.s + ' 分　' + (!s ? na : s.s < 80 ? ig : go)];
    }
    return `<div class="text-sm"><b>${esc(r.t)}</b><span class="text-xs text-slate-500">　你 ${m ? m.s : '—'}／範例 ${s ? s.s : '—'}</span>${lines.map(l => `<p class="pl-3">• ${l}</p>`).join('')}</div>`;
  }).join('');
  const head = `<p class="text-sm font-bold mb-2">☁ 範例對照　範例 ${R.pct}%${same ? `／你 ${PR.res.pct}%` : ''}</p>`;
  const tip = !me ? '先用 Azure 評你的錄音，才能並排比較。以下是範例被標記的地方：' : !same ? '你的結果和範例用的盲測／韻律設定不同，請重錄或重評。以下是範例被標記的地方：' : '';
  const none = mine ? '你沒有被標記的字。' : '範例沒有被標記的字。';
  return `<div class="mt-3 pt-4 border-t border-slate-200 dark:border-slate-800">${head}${heard}${tip ? `<p class="text-xs text-slate-500 mb-2">${tip}</p>` : ''}<div class="space-y-2">${rows || `<p class="text-sm text-slate-500">${none}</p>`}</div><p class="mt-2 text-[0.6875rem] text-slate-400">只供參考，不記分。範例沒被標記，不代表你一定念錯。</p></div>`;
}

/* ---------- 結果畫面共用（Azure 與瀏覽器辨識）---------- */
function prGaps(diff) { // 兩個配對字之間的「多說的字」和「漏掉的文稿字」湊成一組（said → want）
  const gaps = []; let g = null;
  (diff || []).forEach(o => {
    if (o.k === 'ok') { g = null; return; }
    if (!g) gaps.push(g = { said: [], want: [] });
    (o.k === 'bad' ? g.said : g.want).push(o.t);
  });
  return gaps;
}
const prScCol = s => s >= 80 ? '#16a34a' : s >= 60 ? '#d97706' : '#e11d48'; // 綠＝高分、黃＝中等、紅＝低分或念錯
function prFixSet(v) { v = v ? 1 : 0; if ((S.prFix || 0) !== v) { S.prFix = v; save(); } } // 記住「單字練習」上次是開是關
function prFixH(body, n) { return body ? `<details class="mb-3" ${S.prFix ? 'open' : ''} ontoggle="prFixSet(this.open)"><summary class="text-sm font-bold text-slate-600 dark:text-slate-300 cursor-pointer mb-2">單字練習${n ? `（${n}）` : ''}</summary><div class="space-y-2">${body}</div></details>` : ''; }
function prWordScores(words, azw) { // 目標句的每個字對到 Azure 的哪個字（依順序找），回傳 { s, i }；對不到＝null
  let p = 0;
  return words.map(w => {
    if (!w.ok) return null;
    const t = skToks(w.w); if (!t.length) return null;
    for (let j = p; j < azw.length && j < p + 8; j++) {
      if (azw[j].wrong || skToks(azw[j].w)[0] !== t[0]) continue;
      const part = azw.slice(j, j + t.length); p = j + part.length;
      return { s: Math.min(...part.map(x => x.s)), i: j };
    }
    return null;
  });
}
function prLineH(words, gaps, sc) { // 目標句：念對的字用一般字色，紅字下面標出聽到什麼
  const nBad = words.filter(w => !w.ok).length, RED = '#e11d48';
  const heardFor = []; gaps.forEach(x => x.want.forEach((_, i) => heardFor.push(x.said.length === x.want.length ? x.said[i] : i === 0 ? x.said.join(' ') : '')));
  const canNote = heardFor.length === nBad; let k = 0;
  return (words).map((w, wi) => {
    if (w.ok) { // 有 Azure 分數就依分數上色；沒有（瀏覽器辨識）＝聽對了就是綠色
      const x = sc && sc[wi];
      return `<span style="display:inline-block;vertical-align:top;color:${x ? prScCol(x.s) : '#16a34a'}${x ? `;cursor:pointer" title="${x.s} 分｜點一下聽發音" onclick="prSayWord(${x.i})` : ''}">${esc(w.w)}</span>`;
    }
    const h = canNote ? heardFor[k++] : '';
    return `<span style="display:inline-block;vertical-align:top;text-align:center"><b style="color:${RED};border-bottom:2px solid ${RED}">${esc(w.w)}</b>${canNote ? `<span style="display:block;font-size:12px;line-height:1.4;color:#64748b">${h ? '聽成 ' + esc(h) : '沒聽到'}</span>` : ''}</span>`;
  }).join(' ');
}
function prCardsH(gaps) {
  const RED = '#e11d48', ab = `${skCtl} !px-2.5 !py-1 text-xs`;
  // 錯字卡片
  const ipa = t => { try { return prIpaOf(t) || ''; } catch (e) { return ''; } };
  const q = t => esc(JSON.stringify(t)); // 放進 onclick 用
  const side = (label, t, c) => `<div><div class="text-[0.6875rem] text-slate-400">${label}</div><b class="text-base" style="color:${c}">${esc(t)}</b>${ipa(t) ? `<div class="text-sm text-slate-500">${esc(ipa(t))}</div>` : ''}</div>`;
  return gaps.filter(x => x.want.length).map(x => {
    const want = x.want.join(' '), said = x.said.join(' ');
    return `<div style="border:1px solid rgba(225,29,72,.4);border-radius:10px;padding:10px 12px"><div class="flex flex-wrap items-start gap-x-8 gap-y-1">${side('應該念', want, '#16a34a')}${said ? side('聽起來像', said, RED) : '<div class="text-sm text-slate-500 self-center">沒有聽到</div>'}</div><div class="flex flex-wrap items-center gap-1.5 mt-2"><button onclick="prSayText(${q(want)})" class="${ab}">🔊 正確念法</button><button onclick="prSayText(${q(want)},1)" class="${ab}" title="慢速">🐢</button>${PR.blob ? `<button onclick="prPlayMine()" class="${ab}" title="鍵盤 O">🎧 我的錄音</button>` : ''}${x.want.length === 1 && prNorm(want) !== PR.key ? `<button onclick="prPracText(${q(want)})" class="${ab}">🎯 練這個字</button>` : ''}</div>${x.want.length > 1 ? `<div class="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-2">${x.want.map(w => `<span class="inline-flex items-center gap-1.5"><b class="text-sm">${esc(w)}</b><button onclick="prSayText(${q(w)})" class="${ab}" title="聽這個字的發音">🔊</button>${prNorm(w) === PR.key ? '' : `<button onclick="prPracText(${q(w)})" class="${ab}">🎯 練這個字</button>`}</span>`).join('')}</div>` : ''}</div>`;
  }).join('');
}
function prBrResH(r) { // 瀏覽器辨識的結果畫面（版面和 Azure 一致）
  const words = r.words || [], ok = r.pct >= 100, gaps = prGaps(ok ? [] : r.diff), nBad = words.filter(w => !w.ok).length;
  const msg = ok || !nBad ? skMsg(r.pct) : `有 ${nBad} 個字聽起來不一樣`;
  const head = `<div class="flex flex-wrap items-center gap-2 mb-3"><span class="rounded-full px-3 py-1 text-sm font-bold ${skPctCls(r.pct)}">${r.pct}%</span><span class="text-sm">${msg}</span>${PR.nb ? '<span class="text-sm font-bold text-amber-600 dark:text-amber-400">🏆 新的最高分！</span>' : ''}</div>`;
  const line = `<p class="text-lg leading-relaxed mb-3">${prLineH(words, gaps)}</p>`;
  const extra = gaps.filter(x => !x.want.length).reduce((n, x) => n.concat(x.said), []);
  let fix = prCardsH(gaps);
  if (extra.length) fix += `<p class="text-xs text-slate-500">多念：<b>${extra.map(esc).join('、')}</b></p>`;
  if (fix) fix = prFixH(fix, gaps.filter(x => x.want.length).length);
  const conf = prConfH(r);
  const detail = `<details ${PR.det ? 'open' : ''} ontoggle="PR.det=this.open"><summary class="text-xs text-slate-500 cursor-pointer">分數明細</summary><div class="mt-2">${conf}<p class="text-xs text-slate-500 break-words">瀏覽器聽到：${esc(r.heard)}</p><p class="text-xs text-slate-400 mt-1">分數＝文字符合比例，不代表發音準確度。</p></div></details>`;
  return head + line + fix + detail;
}

/* ---------- 單字發音：有 mp3 就播 mp3，沒有才用語音合成 ---------- */
function prWordMp3(word) { // 共用單字庫 words/ → vocab/（檔名規則同 notes.js 的 dnSelAudio）；沒有回傳空字串
  try {
    const k = dnSlug(String(word).replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '')) + '.mp3';
    if (VW.files && VW.files.has(k)) return 'audio/daily/words/' + k + (VW.v ? '?v=' + VW.v : '');
    if (VA.files && VA.files.has(k)) return 'audio/daily/vocab/' + k + (VA.v ? '?v=' + VA.v : '');
  } catch (e) {}
  return '';
}
/* ---------- 發音提醒：把音素結果翻成看得懂的中文 ---------- */
const PR_PH_EX = { i: 'see 的 ee', 'ɪ': 'sit 的 i', 'eɪ': 'day 的 ay', 'ɛ': 'bed 的 e', 'æ': 'cat 的 a', 'ɑ': 'hot 的 o', 'ɔ': 'saw 的 aw', 'oʊ': 'go 的 o', 'ʊ': 'book 的 oo', u: 'too 的 oo', 'ʌ': 'cup 的 u', 'ə': 'about 的 a', 'aɪ': 'my 的 y', 'aʊ': 'now 的 ow', 'ɔɪ': 'boy 的 oy', 'ɝ': 'bird 的 ir', 'ɚ': 'teacher 的 er', 'ɑɹ': 'car 的 ar', 'ɔɹ': 'for 的 or', 'ɛɹ': 'air', 'ɪɹ': 'ear', 'ʊɹ': 'tour 的 our', 'aʊɹ': 'our', p: 'pen 的 p', b: 'bad 的 b', t: 'tea 的 t', d: 'do 的 d', k: 'key 的 k', g: 'go 的 g', f: 'fan 的 f', v: 'van 的 v', 'θ': 'think 的 th', 'ð': 'this 的 th', s: 'see 的 s', z: 'zoo 的 z', 'ʃ': 'she 的 sh', 'ʒ': 'vision 的 si', 'tʃ': 'chair 的 ch', 'dʒ': 'job 的 j', m: 'man 的 m', n: 'no 的 n', 'ŋ': 'sing 的 ng', h: 'he 的 h', l: 'leg 的 l', 'ɹ': 'red 的 r', w: 'we 的 w', j: 'yes 的 y' };
const prPhTxt = p => `<b>/${esc(p)}/</b>${PR_PH_EX[p] ? `<span class="text-slate-400">（${PR_PH_EX[p]}）</span>` : ''}`;
const PR_PH_HOW = { 'ɹ': '舌頭往後縮，舌尖不要碰到上顎', l: '舌尖抵住上排牙齒後面', 'θ': '舌尖輕放在上下齒之間，只送氣', 'ð': '舌尖輕放在上下齒之間，聲帶要振動', s: '舌尖靠近齒齦但不碰，送出清楚的氣音', z: '嘴型像 s，聲帶要振動', v: '上齒輕碰下唇，聲帶要振動', f: '上齒輕碰下唇，只送氣', 'ʃ': '嘴唇稍微噘起送氣', 'æ': '嘴巴張大、舌頭放低', 'ɛ': '嘴巴半開', i: '嘴角往兩邊拉、拉長', 'ɪ': '放鬆、短促', 'ʌ': '嘴巴自然半開、短促', 'ɑ': '嘴巴張大、舌頭放低', 'ɔɹ': '嘴唇收圓，最後要帶出 r', 'ɑɹ': '嘴巴張大，最後要帶出 r', 'ŋ': '舌根抵住軟顎，聲音從鼻子出來' };
/* 整個字的音標（Azure 回傳的音素依序排開）；要留意的那一個音標紅，重複的音（例如兩個 z）才分得出是哪一個 */
function prFullIpa(c) {
  const ph = c.w.ph || []; if (!ph.length || ph.some(p => !p.p)) return '';
  return `<span class="text-base text-slate-500" style="white-space:nowrap">/${ph.map((p, k) => c.bad.includes(k) ? `<b style="color:#e11d48;border-bottom:2px solid #e11d48" title="${p.s} 分">${esc(p.p)}</b>` : esc(p.p)).join('')}/</span>`;
}
function prWordTips(words) { // 一個字一張卡：分數低的音＋「聽起來像別的音」合在一起；words 要帶 i、wrong
  const cards = [], minor = [], the = [];
  words.forEach((w, n) => {
    if (w.wrong || w.e === 'Omission' || w.e === 'Insertion') return;
    const ph = w.ph || [], isThe = String(w.w).toLowerCase().replace(/[^a-z]/g, '') === 'the';
    const alike = p => { // 第一名不是正確的音，而且正確的音沒進前三名或分數低於 60
      const nb = p.nb || []; if (!nb.length || nb[0].p === p.p) return '';
      const me = nb.find(x => x.p === p.p); return !me || me.s < 60 ? nb[0].p : '';
    };
    if (isThe && ph[1] && ph[1].nb) { // the 的母音：只有念法和後面的字不搭時才提醒（母音前念 ði、子音前念 ðə）
      const hit = ph[1].nb.find(x => x.p === 'ə' || x.p === 'i' || x.p === 'ɪ'), nx = words[n + 1], f = nx && nx.ph && nx.ph[0];
      if (hit && f) {
        const vow = /^[iɪeɛæɑɔoʊuʌəaɝɚ]/.test(f.p), want = vow ? 'i' : 'ə';
        if (hit.p === (vow ? 'ə' : 'i')) the.push(`<p class="text-sm">the ${esc(nx.w)}：你念的像 <b>/ð${hit.p}/</b><span class="text-xs text-slate-400">（這裡一般念 /ð${want}/）</span></p>`);
      }
    }
    const items = ph.map((p, k) => ({ p: p.p, s: p.s, k, to: isThe && k === 1 ? '' : alike(p) })).filter(x => x.s < 80 || x.to);
    if (w.s < 80 || w.e === 'Mispronunciation') cards.push({ w, bad: items.map(x => x.k), items: items.sort((x, y) => x.s - y.s).slice(0, 3).sort((x, y) => x.k - y.k) });
    else if (items.some(x => x.to)) minor.push({ w, bad: items.filter(x => x.to).map(x => x.k), items: items.filter(x => x.to).slice(0, 2) });
  });
  return { cards: cards.sort((x, y) => x.w.s - y.w.s).slice(0, 8), minor, the };
}
function prAzResH(r) { // 結果畫面：一句結果 → 目標句（只有問題字上色）→ 錯字卡片 → 流暢度＋分數明細
  const a = r.az, tint = s => s >= 80 ? ['#16a34a', 'rgba(22,163,74,.12)'] : s >= 60 ? ['#d97706', 'rgba(217,119,6,.14)'] : ['#e11d48', 'rgba(225,29,72,.12)'];
  const col = s => tint(s)[0], RED = '#e11d48';
  const chip = (n, v) => `<span class="inline-flex items-center gap-1 text-xs"><span class="text-slate-500">${n}</span><b class="rounded px-1.5 py-0.5 ${skPctCls(v)}">${v}</b></span>`;
  const badge = s => { const [c, bg] = tint(s); return `<span style="display:inline-block;min-width:1.75rem;text-align:center;padding:1px 6px;border-radius:999px;font-size:12px;font-weight:700;color:${c};background:${bg}">${s}</span>`; };
  const tag = (t, c) => `<span style="font-size:11px;padding:1px 6px;border-radius:4px;color:${c};border:1px solid ${c}">${t}</span>`;
  const ab = `${skCtl} !px-2.5 !py-1 text-xs`;
  const b = a.blind, ok = !b || b.match >= 100;
  // 盲測比對：兩個配對字之間的「多說的字」和「漏掉的文稿字」湊成一組（said → want）
  const gaps = prGaps(ok ? [] : b.diff);
  const nBad = ok ? 0 : (b.words || []).filter(w => !w.ok).length;
  const msg = ok ? skMsg(r.pct) : nBad ? `不錯，但有 ${nBad} 個字聽起來不一樣` : '有多念的字';
  const msg2 = !ok && r.pct < 60 ? `有 ${nBad} 個字聽起來不一樣，放慢再試一次` : msg;
  const head = `<div class="flex flex-wrap items-center gap-2 mb-3"><span class="rounded-full px-3 py-1 text-sm font-bold ${skPctCls(r.pct)}">${r.pct}%</span><span class="text-sm">${msg2}</span>${PR.nb ? '<span class="text-sm font-bold text-amber-600 dark:text-amber-400">🏆 新的最高分！</span>' : ''}</div>`;

  // 聽錯的字：Azure 的分數是針對「聽到的字」打的，不能當成目標字的分數
  const badLeft = {}; gaps.forEach(x => x.said.forEach(t => { badLeft[t] = (badLeft[t] || 0) + 1; }));
  const AW = a.words.map((w, i) => {
    const t = skToks(w.w).join(' '), wrong = badLeft[t] > 0; if (wrong) badLeft[t]--;
    return Object.assign({}, w, { i, wrong });
  });

  // 目標句：依分數上色
  let line;
  if (!ok) { // 紅字＝目標字，下面標出實際聽到什麼
    line = prLineH(b.words, gaps, prWordScores(b.words, AW));
  } else {
    line = a.words.map((w, wi) => w.e === 'Omission' ? `<span style="color:#94a3b8;text-decoration:line-through" title="漏念">${esc(w.w)}</span>` : w.e === 'Insertion' ? `<span style="color:#94a3b8" title="多念的字">+${esc(w.w)}</span>` : `<span style="cursor:pointer;color:${prScCol(w.s)}" title="${w.s} 分｜點一下聽這個字的發音" onclick="prSayWord(${wi})">${esc(w.w)}</span>`).join(' ');
  }
  const sent = `<p class="text-lg leading-relaxed mb-3">${line}</p>`;

  const cards = prCardsH(gaps);
  const extraSaid = gaps.filter(x => !x.want.length).reduce((n, x) => n.concat(x.said), []);


  const miss = AW.filter(w => w.e === 'Omission'), extra = a.words.filter(w => w.e === 'Insertion').map(w => w.w).concat(extraSaid);
  const wt = prWordTips(AW);
  const acts = w => `<button onclick="prSayWord(${w.i})" class="${ab}" title="聽這個字的發音">🔊</button><button onclick="prSayWord(${w.i},1)" class="${ab}" title="慢速">🐢</button>${prNorm(w.w) === PR.key ? '' : `<button onclick="prPracWord(${w.i})" class="${ab}" title="把這個字單獨拿出來練習">🎯 練這個字</button>`}`;
  const tone = (p, c) => `<span style="color:${c}"><b>/${esc(p)}/</b>${PR_PH_EX[p] ? `（${PR_PH_EX[p]}）` : ''}</span>`; // 綠＝應該念的音、紅＝聽起來像的音
  const say = x => x.to ? `應念 ${tone(x.p, '#16a34a')}，聽起來像 ${tone(x.to, '#e11d48')}` : `${prPhTxt(x.p)} 不清楚<span class="text-xs text-slate-400">（${x.s} 分）</span>`;
  const card = c => `<div style="border:1px solid rgba(148,163,184,.4);border-radius:10px;padding:8px 10px"><div class="flex flex-wrap items-center gap-2"><b class="text-base">${esc(c.w.w)}</b>${prFullIpa(c)}${badge(c.w.s)}<span class="ml-auto flex flex-wrap items-center gap-1.5">${acts(c.w)}</span></div>${c.items.map(x => `<p class="mt-1 text-sm">• ${say(x)}${PR_PH_HOW[x.p] ? `<span class="block text-xs text-slate-500 pl-3">${PR_PH_HOW[x.p]}</span>` : ''}</p>`).join('') || '<p class="mt-1 text-sm text-slate-500">整個字不夠清楚，先聽一次再念。</p>'}</div>`;
  let fix = cards;
  if (miss.length) fix += `<p class="text-xs">${tag('漏念', '#64748b')} ${miss.map(w => `<span class="inline-flex items-center gap-1 mr-2"><b>${esc(w.w)}</b><button onclick="prSayWord(${w.i})" class="${ab}" title="聽這個字的發音">🔊</button>${prNorm(w.w) === PR.key ? '' : `<button onclick="prPracWord(${w.i})" class="${ab}" title="單獨練習">🎯</button>`}</span>`).join('')}</p>`;
  if (extra.length) fix += `<p class="text-xs">${tag('多念', '#64748b')} <b>${extra.map(esc).join('、')}</b></p>`;
  fix += wt.cards.map(card).join('');
  if (wt.minor.length) fix += `<div><p class="text-xs font-bold text-slate-500 mb-1">可以留意（整個字分數不低）</p>${wt.minor.map(c => `<p class="text-sm mb-1"><b>${esc(c.w.w)}</b> ${prFullIpa(c)} <button onclick="prSayWord(${c.w.i})" class="${ab}" title="聽這個字的發音">🔊</button>　${c.items.map(say).join('；')}</p>`).join('')}</div>`;
  if (wt.the.length) fix += `<div>${wt.the.join('')}</div>`;
  if (fix) fix = prFixH(fix, gaps.filter(x => x.want.length).length + miss.length + wt.cards.length + wt.minor.length);
  else if (ok) fix = `<p class="mb-3 text-sm" style="color:#16a34a">✔ 每個字都念得很準。</p>`;
  if (wt.cards.length || wt.minor.length) fix += `<p class="mb-3 text-[0.6875rem] text-slate-400">這是機器判斷，請按 O 聽自己的錄音對照。</p>`;

  // 分數明細（預設收起）
  const each = AW.map(w => w.e === 'Omission' ? '' : `<span style="cursor:pointer;color:${w.wrong ? RED : col(w.s)}" onclick="prSayWord(${w.i})">${esc(w.w)}<sub style="font-size:10px;opacity:.7">${w.wrong ? '✘' : w.s}</sub></span>`).join(' ');
  const detail = `<details ${PR.det ? 'open' : ''} ontoggle="PR.det=this.open"><summary class="text-xs text-slate-500 cursor-pointer">分數明細</summary><div class="mt-2"><div class="flex flex-wrap items-center gap-x-3 gap-y-1 mb-1">${chip('準確度', a.acc)}${b ? '' : chip('完整度', a.com)}</div>${b && !ok ? `<p class="text-xs text-slate-500 mb-1">總分 ${r.pct} ＝ 發音分數 ${b.say} × 文字符合 ${b.match}%</p><p class="text-xs text-slate-400 mb-1">✘＝聽成別的字，不列分數。</p>` : ''}<p class="leading-relaxed">${each}</p></div></details>`;
  // 韻律：停頓與語調
  const at = t => a.words.filter(w => (w.br || []).includes(t)).map(w => w.w);
  const ub = at('UnexpectedBreak'), mb = at('MissingBreak'), mono = a.words.some(w => (w.it || []).includes('Monotone'));
  const tips = [ub.length ? `不該停卻停了（在這些字前）：<b>${ub.map(esc).join('、')}</b>` : '', mb.length ? `該停頓沒停（在這些字前）：<b>${mb.map(esc).join('、')}</b>` : '', mono ? '語調偏平' : ''].filter(Boolean);
  const prosH = a.pros == null ? '' : `<div class="mb-2">${chip('韻律', a.pros)}${tips.map(t => `<p class="text-xs text-slate-500 mt-1">${t}</p>`).join('')}</div>`;
  const bottom = `<div class="flex flex-wrap items-start gap-x-4 gap-y-1">${a.few ? '' : chip('流暢度', a.flu)}${detail}</div>`;
  const notes = (a.notes && a.notes.length) ? `<p class="mt-2 text-xs text-slate-500">念法對照（時間、數字已轉成念法再比對）：${a.notes.map(n => `<b>${esc(n[0])}</b> → ${esc(n[1])}`).join('　')}</p>` : '';
  const heard = (!b && a.heard && r.pct < 100) ? `<p class="mt-2 text-xs text-slate-500">Azure 聽到：${esc(a.heard)}</p>` : '';
  return head + sent + fix + prosH + bottom + notes + heard;
}
function prSayText(text, slow) { // 念目標字（盲測聽錯時，Azure 回傳的字不是目標字，所以要直接給文字）
  if (PR.ex === 'play') { prExFinish(); return; }
  if (!prCanPlay()) { try { dnToast('請先等音檔關閉（或按 ⏹ 停止），再播放'); } catch (e) {} return; }
  PR.ex = 'play'; PR.exEl = null; PR.exTts = false; clearTimeout(PR.exT);
  const tk = ++PR.exTk; prAudioForPlay();
  const url = slow ? '' : prWordMp3(text); // 慢速仍用語音合成（mp3 放慢會變調）
  if (url) { prExPlayWeb(url, tk, null, text); prRender(); } else prExTts(tk, text, slow ? 0.55 : 0.95);
}
function prPracText(text) {
  const word = String(text).replace(/[^A-Za-z0-9'\u2019-]/g, ''); if (!word) return;
  const back = { text: PR.text, src: PR.src, seg: PR.seg, res: PR.res };
  prOpen(word, null);
  PR.back = back;
  prRender();
}
function prAzRowH() { // 視窗下方：瀏覽器辨識／Azure 兩個按鈕（Azure 附本月用量）；Azure 模式下面才有盲測、韻律
  const u = prAzUse(), min = Math.round(u.sec / 6) / 10, cap = PR_AZ.free, on = prAzOn(), out = prAzLeft() <= 0, hot = u.sec >= cap * 60 * 0.9;
  const sw = (label, fn) => `<button onclick="${fn}" class="underline underline-offset-2 cursor-pointer">${label}</button>`;
  return `<div class="pr-eng mt-2 flex flex-wrap justify-center items-center gap-2 text-xs"><button onclick="prAzSet(1)" class="${skSeg(on)} !py-1">Azure 本月約 <span${hot ? ' style="color:#d97706;font-weight:700"' : ''}>${min}</span>／${cap} 分鐘</button><button onclick="prAzSet(0)" class="${skSeg(!on)} !py-1">瀏覽器辨識</button></div>`
    + (out ? '<p class="mt-1 text-[0.6875rem] text-center text-amber-600">Azure 免費額度已用完，已自動改用瀏覽器</p>' : '')
    + (on ? `<p class="mt-1 text-[0.6875rem] text-slate-400 text-center">${sw('盲測：' + (prBlindOn() ? '開' : '關'), `prBlindSet(${prBlindOn() ? 0 : 1})`)} · ${sw('韻律：' + (prProsOn() ? '開' : '關'), `prProsSet(${prProsOn() ? 0 : 1})`)}</p>` : '');
}

/* ---------- 快捷鍵（視窗開著時） ----------
   P＝錄音／停止　O＝聽我的錄音（再按一次停止）　Enter＝聽範例（播放中再按＝從頭播）
   ↑／↓＝上一句／下一句　←＝顯示／隱藏英文　→＝顯示／隱藏中文翻譯　Esc＝關閉
   A＝改用 Azure 評分　S＝改用瀏覽器辨識（用 e.code 判斷實體按鍵）
   空白鍵不再有功能（只擋掉預設行為，避免焦點還在按鈕上時被當成再點一次按鈕）。 */
document.addEventListener('keydown', e => {
  if (!document.getElementById('pron-ov') || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  if (e.key === 'Escape') { e.preventDefault(); prClose(); }
  else if (e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); } // 空白鍵不再有功能，只擋掉捲動／誤觸焦點按鈕
  else if (e.code === 'KeyO') { e.preventDefault(); if (e.repeat) return; if (PR.blob) prPlayMine(); else { try { dnToast('還沒有錄音，先按 P 錄一次再聽'); } catch (x) {} } } // O＝聽我的錄音（再按一次停止）
  else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); prNav(e.key === 'ArrowUp' ? -1 : 1); } // ↑ 上一句／↓ 下一句（長按可連續切換）
  else if (e.key === 'ArrowLeft') { e.preventDefault(); if (e.repeat) return; prEnToggle(); } // ←＝顯示／隱藏英文
  else if (e.key === 'ArrowRight') { e.preventDefault(); if (e.repeat) return; if (PR.zh || prZhOf(PR.text)) prZhToggle(); else { try { dnToast('這一句沒有中文翻譯'); } catch (x) {} } } // →＝顯示／隱藏中文翻譯
  else if (e.key === 'Enter') { e.preventDefault(); if (prReplayOn() && e.repeat) return; prListen(prReplayOn()); }
  else if (e.code === 'KeyP') { e.preventDefault(); if (e.repeat) return; prToggle(); } // P＝錄音／停止
  else if (e.code === 'KeyA' || e.code === 'KeyS') { // A＝Azure 評分　S＝瀏覽器辨識
    e.preventDefault(); if (e.repeat) return;
    if (PR.st !== 'idle') { try { dnToast('錄音／辨識中，結束後再切換'); } catch (x) {} return; }
    prAzSet(e.code === 'KeyA' ? 1 : 0);
    try { dnToast(prAzOn() ? '☁ Azure 評分' : e.code === 'KeyA' ? 'Azure 目前無法使用，暫用瀏覽器辨識' : '🌐 瀏覽器辨識'); } catch (x) {}
  }
}, true);
document.addEventListener('keyup', e => { if (document.getElementById('pron-ov') && (e.key === ' ' || e.key === 'Spacebar')) e.preventDefault(); }, true);
/* ---------- 在練習視窗裡選取英文字／片語／句子 → 入庫 ----------
   做法與 notes.js 詳解頁的 dnSelDetail 相同：選取後在畫面下方跳出入庫列（dnBar），入庫、看詳解、本篇複習等按鈕都沿用 notes.js，
   入庫範圍是全域（不分週次），所在文章（qid）取自目前的詳解頁；不在詳解頁就用目前開著的那一篇。 */
let PR_SELT;
document.addEventListener('selectionchange', () => { clearTimeout(PR_SELT); PR_SELT = setTimeout(prSelRead, 250); });
function prSelRead() {
  try {
    const el = document.getElementById('pr-text'); if (!document.getElementById('pron-ov') || !el) return; // 英文被隱藏時沒有 #pr-text
    const s = window.getSelection(); if (!s || !s.rangeCount || s.isCollapsed) return;
    const rg = s.getRangeAt(0); if (!el.contains(rg.startContainer) || !el.contains(rg.endContainer)) return;
    let qid = '', head = '';
    const D = (typeof cur !== 'undefined' && cur.view === 'detail' && typeof dnDetailData === 'function') ? dnDetailData() : null;
    if (D) { qid = idOf(D.x); head = (D.e && D.e.text) || ''; }
    else { const x = find(cur.w, cur.d); if (x) qid = idOf(x); }
    if (!qid) return;
    const full = el.textContent || '';
    const off = (node, o) => { const r = document.createRange(); r.selectNodeContents(el); r.setEnd(node, o); return r.toString().length; };
    let a = off(rg.startContainer, rg.startOffset), b = off(rg.endContainer, rg.endOffset);
    if (b < a) [a, b] = [b, a];
    const wc = /[A-Za-z0-9'’$%-]/;
    while (a < b && /[\s,;:"“”()]/.test(full[a])) a++;               // 去掉頭尾的空白與標點
    while (b > a && /[\s,;:"“”()]/.test(full[b - 1])) b--;
    while (a > 0 && wc.test(full[a]) && wc.test(full[a - 1])) a--;     // 選到字的一半 → 補成整個字
    while (b < full.length && wc.test(full[b - 1]) && wc.test(full[b])) b++;
    let text = full.slice(a, b).trim();
    if (dnWordN(text) <= 6) text = text.replace(/[.!?]+$/, '');
    if (!text || !/[A-Za-z]/.test(text) || /[\u4e00-\u9fff]/.test(text) || text.length > 300) return;
    const n = dnWordN(text);
    DN.sel = { qid, text, type: n <= 1 ? 'word' : n <= 6 ? 'phrase' : 'sentence', ctx: full.length > 400 ? text : full, src: 'detail', head };
    dnBar();
    const bar = document.getElementById('dn-bar'); if (bar) bar.style.zIndex = '55'; // 練習視窗是 z-50、對話框是 z-60：入庫列夾在中間
  } catch (e) { console.error(e); }
}
(function () { // 從入庫列進入別的詳解／學習頁時（dnNav），先把練習視窗關掉，不然視窗會蓋在新頁面上
  if (typeof dnNav !== 'function' || dnNav._pr) return;
  const orig = dnNav;
  dnNav = function (view) {
    if (VPEMB) { // 疊在單字練習頁上：這裡沒有詳解頁，請單字練習頁換過去
      const d = cur.det, x = find(cur.w, cur.d), w = view === 'detail' && d ? d.text || (x && x.vocab && x.vocab[d.i] || {}).word : '';
      vpEnd('keep'); prClose(); window.parent.vpGoWord(w || ''); return;
    }
    try { if (document.getElementById('pron-ov')) { if (VP.L) { vpEnd(true); closePractice(); } prClose(); } } catch (e) {} return orig.apply(this, arguments);
  };
  dnNav._pr = true;
})();

document.addEventListener('visibilitychange', () => { if (document.hidden) { if (PR.ex === 'play') prExFinish(true); if (document.getElementById('pron-ov')) { prCancel(); prRender(); } } });
window.addEventListener('pagehide', () => { try { if (PR.ex === 'play') prExFinish(true); } catch (e) {} prCancel(); });

/* ================= 🎲 語音練習（單字練習頁挑好題目，一題一題練） =================
   題目由 voicepick.js 挑好、排好順序（vpTake／vpNext）；sessionStorage 的 vpI＝做到第幾題（重新載入頁面會接著做）。
   兩種開法，都留在單字練習、視窗疊在上面：
     · 從 Daily 的便利貼（back＝pop）：這一頁直接開視窗，疊在便利貼上。
     · 單獨的 practice.html（back＝page）：practice.html 用透明的 iframe 開 daily.html?vp=1，只畫視窗（vpEmbed），題庫直接用外層已經讀好的，不重新下載。
   視窗就是原本的發音練習視窗；差別只有 ↑／↓ 走這份清單。最後一題再按 ↓＝照選的順序重排再來一輪。
   範例音檔：用一顆看不見的 🔊（VP.btn）走 vplay，和詳解頁同一套找檔規則。 */
const VP = { L: null, i: 0, back: '', btn: null };
const vpOn = () => !!VP.L; // 語音練習開著時，↑／↓ 一律走這份清單（單獨練錯字卡的字時也一樣），不會走到詳解頁的順序
function vpBusy() { return !!VP.L; } // practice.html（便利貼裡的 iframe）會來問
function vpClear() { try { sessionStorage.removeItem('vpQ'); sessionStorage.removeItem('vpI'); } catch (e) {} }
const vpHost = () => VPEMB ? window.parent : document.querySelector('#pr-pop iframe').contentWindow; // 單字練習頁（voicepick.js）
function vpResume() { // 向單字練習頁拿清單並開始；沒有清單回 false
  let o = null; try { o = vpHost().vpTake(); } catch (e) { console.error(e); }
  if (!o) return false; const i = o.i;
  if (VPEMB) try { S = Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); document.documentElement.classList.toggle('dark', !!S.dark); } catch (e) {} // 視窗會重複使用：每次打開都重讀紀錄
  Object.assign(VP, { L: o.L, back: VPEMB ? 'page' : 'pop' });
  if (!VP.btn) { VP.btn = document.createElement('button'); VP.btn.type = 'button'; VP.btn.style.display = 'none'; document.body.appendChild(VP.btn); }
  try { if (document.activeElement) document.activeElement.blur(); window.focus(); } catch (e) {} // 焦點從便利貼的 iframe 拿回來，快捷鍵才有作用
  vpShow(Math.min(i, o.L.length - 1));
  return true;
}
function vpBoot() { let b = ''; try { b = sessionStorage.getItem('vpB'); } catch (e) {} if (!b && !document.getElementById('pr-pop')) vpClear(); } // daily.js 啟動時呼叫：便利貼沒開著就清掉沒做完的清單；開著的話由裡面的單字練習頁接著做（vpAgain）
function vpEmbed() { // daily.html?vp=1：不畫任何頁面、不整理紀錄，只準備好題庫就開視窗
  const items = window.parent.vpItems(); LIB = items.find(isLib) || null; DATA = items.filter(x => !isLib(x));
  render = function () {}; // 入庫後會重畫頁面：這裡沒有頁面
  auLoad(); window.parent.vpReady(vpResume());
}
function vpShow(i) {
  const x = VP.L[i], b = VP.btn; VP.i = i; try { sessionStorage.setItem('vpI', i); } catch (e) {}
  b.setAttribute('onclick', `vplay('', this.dataset.t, '${x.y === 'd' && /^_\w+$/.test(x.u) ? x.u : x.y === 's' ? '_ctx' : ''}', this.dataset.w)`);
  b.dataset.t = x.w || x.t; b.dataset.w = x.t; if (x.h) b.dataset.het = '1'; else delete b.dataset.het;
  prOpen(x.t, b);
}
function vpNav(dir) {
  const j = VP.i + dir, n = VP.L.length;
  if (j < 0) { try { dnToast('已經是第一題'); } catch (e) {} return; }
  if (j < n) { vpShow(j); return; }
  const now = PR.key; let L = null;
  try { L = vpHost().vpNext(); } catch (e) { console.error(e); L = VP.L; } // 照單字練習頁選的順序、用最新的紀錄重排（voicepick.js）
  if (!L) { try { dnToast('🎉 這個範圍沒有題目了'); } catch (e) {} return; }
  if (L.length > 1 && L[0].k === now) [L[0], L[1]] = [L[1], L[0]]; // 不要連續兩次同一題
  VP.L = L;
  vpShow(0); try { dnToast('這一輪練完了，接著下一輪（' + L.length + ' 題）'); } catch (e) {}
}
function vpEnd(stay) { // 關視窗：回單字練習；stay＝要去看詳解，留在這一頁；'keep'＝看完詳解還要回到這一題（vpB）
  VP.L = null; if (stay === 'keep') { try { sessionStorage.setItem('vpB', '1'); } catch (e) {} return; } vpClear(); if (stay) return;
  if (VPEMB) { window.parent.vpClosed(); return; }
  try { const f = document.querySelector('#pr-pop iframe'); if (f) f.contentWindow.refresh(); } catch (e) { console.error(e); } // 便利貼：更新題數
}
