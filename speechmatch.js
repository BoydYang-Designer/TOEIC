/* speechmatch.js — 語音評分的「唯一入口」（純文字比對，不碰畫面、不碰錄音）
   念出來的字和文稿逐字比對（LCS）：同音字、所有格／複數、縮寫、數字、複合字、整點時間等「放寬」規則全部在這個檔案。
   ★ 所有語音評分都必須經過這裡，不要在別處另寫比對：
       ・speak.js     文章語音練習：skFinish 呼叫 skScoreHeard；即時追蹤 skLiveAlign 也用 skEq／skFixHeard
       ・quizart.js   qaScore() → skScoreHeard（文章測驗 B／C；quiz.js 的 qzSvScore（單字測驗口說題 sv）也經過 qaScore）
       ・pron.js      單字／片語念讀 prScore() → skScoreCands（引擎給的多個候選各算一次，取最高分）
       ・practice.html 單字練習頁的「念句子」judge() → skScoreHeard
   ★ 要改放寬規則：改 skEq（比對）或 skRaw（正規化）；要加「同音不同字」：只改本檔開頭的 SK_HOMO_GROUPS。
   ★ 改了辨識結果的前處理（skFixHeard）或候選數（maxAlternatives＝5、skScoreHeard 的 alts），上面每個呼叫端都要確認一次。

   載入順序：speechmatch.js → （speak.js、quizart.js、pron.js）。本檔不依賴任何其他檔案。
   同音字的自動收集（音標完全相同）會讀資料：預設讀 daily.js 的 DATA 與 LIB；沒有 DATA 的頁面（practice.html）用 skSetDataSrc(() => 資料陣列) 指定。

   ───────── 還沒接入的頁面（之後要確認） ─────────
   part1.html ～ part7.html、vocab.html：不確定有沒有語音評分。
   有的話：載入 speechmatch.js，把自己的比對換成 skScoreHeard(sents, heard, alts) 或 skScoreCands(sents, cands)。
   檢查方法：搜尋 SpeechRecognition／webkitSpeechRecognition／skCompare。
   （notes.js、newwords.js 的 SpeechRecognition 只是「語音輸入文字」，不評分，不需要接。）

   ───────── 接入方式 ─────────
   skScoreHeard(sents, heard, alts)：sents＝[{t: 文稿}]（一句或整篇的句子陣列）；heard＝辨識到的整段文字；
     alts＝（可省略）每個「定稿片段」的候選陣列的陣列，例如 [[候選1, 候選2, …]]。只有「恰好一個定稿片段」時才會拿候選各算一次取最高分
     （單字／短句常聽成同音字，第二、三名才是對的）；多段連續說話只算 heard 那一份。
     回傳 {c: skCompare 的結果, h: 實際採用的那一份文字, i: 候選編號（0＝引擎第一選）, top: 引擎第一選的文字}。
   skScoreCands(sents, cands)：已經有一串候選字串時用（pron.js），回傳同樣的 {c, h, i}。
   辨識器請設 maxAlternatives = 5，並在每個 isFinal 的結果把 Array.from(result).map(a => a.transcript) 存起來。 */

/* ===== 同音不同字清單 SK_HOMO_GROUPS（原 homophones.js，2026-12 併入 speechmatch.js）=====

   用途：念出來是同一個音，就該判對。辨識引擎聽到同音字時會隨機挑一種拼法（hear → here），
   只要兩個字在同一組，評分時就視為同一個字。
   ★ 以後要新增同音字，只改這一段（SK_HOMO_GROUPS），其他地方都不用動。
   ★ 它被這些地方共用（評分只有一份：speechmatch.js 的 skCompare → skEq）：
       文章語音練習 speak.js、文章測驗 B／C 與單字測驗口說題 quizart.js／quiz.js、單字／片語念讀 pron.js、單字練習頁 practice.html


   規則：
   ・每組第一個字是代表字；同一個字只能出現在一組（重複時以先出現的那組為準，並在 console 顯示警告）。
   ・只放單字（片語不處理），一律小寫。
   ・同一個拼法有兩種念法的字不要放（read、lead、record、present、route、bass…），否則會把念錯的也判對。
   ・不是「完全同音」的不要放（accept／except、affect／effect 母音不同，念錯就該判錯）。
   ・數字詞要寫阿拉伯數字（'2'、'4'、'1'、'8'）：評分前 one／two／four／eight 會先被轉成數字。
   ・縮寫（it's／its、you're／your、they're／their、who's／whose）不用放，speechmatch.js 另外處理。
   ・美式／英式拼法（canceled／cancelled、color／colour）是同一個字的兩種寫法、念法相同，辨識引擎可能回傳任一種，所以也放在這裡（見最後一區）。
     變化形要各自成一組（cancel 不用放，因為兩種拼法一樣；canceled／cancelled、canceling／cancelling 要分開放）。
   ・另外還有一條自動的路：vocab／extra_vocab 裡音標（IPA）完全相同、而且只有一種音標的單字，會自動互認，不必手動加；
     這份清單是補「其中一個字不在你的字庫裡」的情況。 */
const SK_HOMO_GROUPS = [
  /* ---- 數字詞：skRaw 會把 one／two／four／eight 轉成 1／2／4／8，所以代表字要寫阿拉伯數字（辨識引擎常把 to／for 直接寫成 2／4） ---- */
  ['2', 'to', 'too'], ['4', 'for', 'fore'], ['1', 'won'], ['8', 'ate'],
  /* ---- 最常被辨識引擎隨機挑拼法的 ---- */
  ['their', 'there'], ['by', 'buy', 'bye'], ['no', 'know'], ['write', 'right', 'rite'],
  ['hear', 'here'], ['see', 'sea'], ['be', 'bee'], ['i', 'eye'],
  ['in', 'inn'], ['would', 'wood'], ['which', 'witch'], ['wear', 'where'],
  ['weather', 'whether'], ['hour', 'our'], ['some', 'sum'], ['son', 'sun'],
  ['new', 'knew'], ['week', 'weak'], ['wait', 'weight'], ['way', 'weigh'],
  ['waist', 'waste'], ['whole', 'hole'], ['meet', 'meat'], ['piece', 'peace'],
  ['plane', 'plain'], ['sale', 'sail'], ['road', 'rode', 'rowed'], ['threw', 'through'],
  ['blew', 'blue'], ['heard', 'herd'], ['hair', 'hare'], ['hi', 'high'],
  ['die', 'dye'], ['dear', 'deer'], ['tail', 'tale'], ['tea', 'tee'],
  ['steal', 'steel'], ['stair', 'stare'], ['scene', 'seen'], ['role', 'roll'],
  ['rain', 'reign', 'rein'], ['real', 'reel'], ['pair', 'pear', 'pare'], ['pain', 'pane'],
  ['pail', 'pale'], ['night', 'knight'], ['not', 'knot'], ['made', 'maid'],
  ['mail', 'male'], ['main', 'mane'], ['loan', 'lone'], ['lessen', 'lesson'],
  ['heal', 'heel'], ['hall', 'haul'], ['guest', 'guessed'], ['great', 'grate'],
  ['groan', 'grown'], ['flour', 'flower'], ['flew', 'flu'], ['find', 'fined'],
  ['fair', 'fare'], ['feat', 'feet'], ['bear', 'bare'], ['beat', 'beet'],
  ['bored', 'board'], ['brake', 'break'], ['bread', 'bred'], ['cell', 'sell'],
  ['cellar', 'seller'], ['cent', 'scent', 'sent'], ['cents', 'scents'], ['chews', 'choose'],
  ['coarse', 'course'], ['core', 'corps'], ['crews', 'cruise'], ['days', 'daze'],
  ['dew', 'due'], ['earn', 'urn'], ['hay', 'hey'], ['higher', 'hire'],
  ['hoarse', 'horse'], ['holy', 'wholly'], ['knead', 'need'], ['knows', 'nose'],
  ['lain', 'lane'], ['miner', 'minor'], ['missed', 'mist'], ['mind', 'mined'],
  ['morning', 'mourning'], ['muscle', 'mussel'], ['none', 'nun'], ['pause', 'paws'],
  ['peak', 'peek'], ['peer', 'pier'], ['pray', 'prey'], ['raise', 'rays'],
  ['rap', 'wrap'], ['ring', 'wring'], ['rose', 'rows'], ['seam', 'seem'],
  ['sees', 'seas', 'seize'], ['sole', 'soul'], ['soar', 'sore'], ['stake', 'steak'],
  ['straight', 'strait'], ['tide', 'tied'], ['toe', 'tow'], ['vain', 'vane', 'vein'],
  ['war', 'wore'], ['warn', 'worn'], ['wail', 'whale'], ['whine', 'wine'],
  ['yolk', 'yoke'], ['band', 'banned'], ['bail', 'bale'], ['berth', 'birth'],
  ['boar', 'bore'], ['faze', 'phase'], ['flair', 'flare'], ['frees', 'freeze'],
  ['hoard', 'horde'], ['lapse', 'laps'], ['pour', 'pore'], ['praise', 'prays'],
  ['patience', 'patients'], ['presence', 'presents'], ['profit', 'prophet'], ['sealing', 'ceiling'],
  ['sweet', 'suite'], ['tacks', 'tax'], ['allowed', 'aloud'], ['sight', 'site', 'cite'],
  ['berry', 'bury'], ['beach', 'beech'], ['bridal', 'bridle'], ['chord', 'cord'],
  ['leased', 'least'], ['foul', 'fowl'], ['fir', 'fur'], ['flea', 'flee'],
  ['gait', 'gate'], ['genes', 'jeans'],
  /* ---- 多益常見（商務、旅遊、辦公室情境） ---- */
  ['complement', 'compliment'], ['complements', 'compliments'], ['complementary', 'complimentary'], ['principal', 'principle'], ['principals', 'principles'],
  ['stationary', 'stationery'], ['council', 'counsel'], ['overdue', 'overdo'], ['waive', 'wave'],
  ['lessor', 'lesser'], ['forward', 'foreword'], ['discreet', 'discrete'], ['cue', 'queue'],
  ['aisle', 'isle'], ['altar', 'alter'], ['bazaar', 'bizarre'], ['dual', 'duel'],
  ['gilt', 'guilt'], ['hangar', 'hanger'], ['idle', 'idol'], ['cache', 'cash'],
  ['censor', 'sensor'], ['cymbal', 'symbol'], ['incite', 'insight'], ['manner', 'manor'],
  ['medal', 'meddle'], ['metal', 'mettle'], ['naval', 'navel'], ['palate', 'palette', 'pallet'],
  ['pedal', 'peddle'], ['capital', 'capitol'], ['carat', 'carrot'], ['cereal', 'serial'],
  ['chili', 'chilly', 'chile'], ['colonel', 'kernel'], ['storey', 'story'], ['sundae', 'sunday'],
  ['licence', 'license'],
  /* ---- 美式／英式拼法（同一個字、念法相同；辨識引擎可能回傳任一種） ---- */
  /* 雙寫 l：美式單 l、英式雙 l（過去式、現在分詞各自成組） */
  ['canceled', 'cancelled'], ['canceling', 'cancelling'], ['traveled', 'travelled'], ['traveling', 'travelling'],
  ['traveler', 'traveller'], ['travelers', 'travellers'], ['labeled', 'labelled'], ['labeling', 'labelling'],
  ['modeled', 'modelled'], ['modeling', 'modelling'], ['fueled', 'fuelled'], ['fueling', 'fuelling'],
  ['counselor', 'counsellor'], ['jewelry', 'jewellery'], ['enrollment', 'enrolment'], ['fulfill', 'fulfil'],
  ['cancellation', 'cancelation'], ['cancellations', 'cancelations'],
  /* -or／-our */
  ['color', 'colour'], ['colors', 'colours'], ['favorite', 'favourite'], ['favorites', 'favourites'],
  ['neighbor', 'neighbour'], ['neighbors', 'neighbours'], ['behavior', 'behaviour'], ['honor', 'honour'],
  ['labor', 'labour'], ['harbor', 'harbour'], ['flavor', 'flavour'], ['humor', 'humour'],
  /* -er／-re */
  ['center', 'centre'], ['centers', 'centres'], ['theater', 'theatre'], ['meter', 'metre'],
  ['fiber', 'fibre'], ['liter', 'litre'],
  /* -ize／-ise */
  ['organize', 'organise'], ['organized', 'organised'], ['organization', 'organisation'], ['recognize', 'recognise'],
  ['realize', 'realise'], ['apologize', 'apologise'], ['authorize', 'authorise'], ['customize', 'customise'],
  ['finalize', 'finalise'], ['maximize', 'maximise'], ['minimize', 'minimise'], ['specialize', 'specialise'],
  /* 其他 */
  ['program', 'programme'], ['check', 'cheque'], ['gray', 'grey'], ['catalog', 'catalogue'],
  ['dialog', 'dialogue'], ['defense', 'defence'], ['offense', 'offence'], ['pretense', 'pretence'],
  ['plow', 'plough'], ['tire', 'tyre'], ['curb', 'kerb'], ['aluminum', 'aluminium'],
  ['analyze', 'analyse'], ['pajamas', 'pyjamas'], ['mold', 'mould'], ['skeptical', 'sceptical'],
];


/* 對話開頭的說話者標籤（Customer: ／ Agent: ／ Woman 1: ／ Mr. Lee: ）：畫面照常顯示，但評分、字數、機器發音都不算（speak.js 的 skStrip／skWc 也用它） */
const SK_LAB = /^\s*[A-Z][A-Za-z0-9.'’-]*(?:\s+[A-Za-z0-9.'’-]+){0,2}\s*:(?:\s+|$)/;

/* 同音字自動收集要讀的資料：預設 DATA（＋LIB）；沒有 DATA 的頁面用 skSetDataSrc 指定 */
let SK_DATA_FN = null;
const skSetDataSrc = fn => { SK_DATA_FN = typeof fn === 'function' ? fn : null; };
function skDataSrc() {
  if (SK_DATA_FN) { try { const d = SK_DATA_FN(); return Array.isArray(d) ? d : []; } catch (e) { return []; } }
  return (typeof DATA !== 'undefined' ? DATA : []).concat(typeof LIB !== 'undefined' && LIB ? [LIB] : []);
}

/* ================= 比對（沿用 quiz.js 的 LCS 作法，加上縮寫／數字正規化） ================= */
const SK_NUM = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const SK_ORD = [0, 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth', 'twentieth', 'twenty first', 'twenty second', 'twenty third', 'twenty fourth', 'twenty fifth', 'twenty sixth', 'twenty seventh', 'twenty eighth', 'twenty ninth', 'thirtieth', 'thirty first'];
const SK_EXPAND = { ave: 'avenue', blvd: 'boulevard', rd: 'road', st: 'street', hwy: 'highway', apt: 'apartment', dept: 'department', govt: 'government', gov: 'governor', approx: 'approximately', jr: 'junior', sr: 'senior', prof: 'professor', sgt: 'sergeant', lt: 'lieutenant', capt: 'captain', mt: 'mountain', inc: 'incorporated', corp: 'corporation', ltd: 'limited' }; // 辨識引擎愛縮寫的字；St. 後面接大寫字（St. Louis）已在 skRaw 開頭先轉成 saint，剩下的才是 street
const SK_UNIT = { 'km/h': ['kilometer per hour', 'kilometers per hour'], kph: ['kilometer per hour', 'kilometers per hour'], mph: ['mile per hour', 'miles per hour'], km: ['kilometer', 'kilometers'], kg: ['kilogram', 'kilograms'], cm: ['centimeter', 'centimeters'], mm: ['millimeter', 'millimeters'], ml: ['milliliter', 'milliliters'], lb: ['pound', 'pounds'], lbs: ['pound', 'pounds'], oz: ['ounce', 'ounces'], ft: ['foot', 'feet'], hr: ['hour', 'hours'], hrs: ['hour', 'hours'], min: ['minute', 'minutes'], mins: ['minute', 'minutes'], sec: ['second', 'seconds'], secs: ['second', 'seconds'] }; // 單位縮寫只在「數字後面」才展開（5 km → 5 kilometers；1 km → 1 kilometer）
function skRaw(s) { // 正規化後切成字（英文數字詞尚未合併）
  s = String(s).replace(/\bSt\.?(?=\s+[A-Z])/g, 'saint').toLowerCase().replace(/[’‘`]/g, "'")
    .replace(/\b([ap])\.m\.?/g, '$1m').replace(/(\d)\s?(am|pm)\b/g, '$1 $2')
    .replace(/\b((?:[a-z]\.){2,})/g, m => m.replace(/\./g, '')) // U.S. → us
    .replace(/\b(\d{1,2})(st|nd|rd|th)\b/g, (m, n) => SK_ORD[+n] || m) // 5th → fifth
    .replace(/\bmr\b\.?/g, 'mister').replace(/\b(ms|mrs|miss|miz)\b\.?/g, 'ms').replace(/\bdr\b\.?/g, 'doctor')
    .replace(/(\d(?:[\d,]*\d)?(?:\.\d+)?)\s?(km\/h|kph|mph|km|kg|cm|mm|ml|lbs?|oz|ft|hrs?|mins?|secs?)\b\.?/g, (m, n, u) => n + ' ' + SK_UNIT[u][n === '1' ? 0 : 1]) // 5 km → 5 kilometers
    .replace(/\b(ave|blvd|rd|st|hwy|apt|dept|govt|gov|approx|jr|sr|prof|sgt|lt|capt|mt|inc|corp|ltd)\b\.?/g, (m, a) => SK_EXPAND[a]) // Ave.／Blvd.／Dr. 這類：文稿與辨識結果同時展開，才對得上
    .replace(/\bco\./g, 'company').replace(/\bno\.\s*(?=\d)/g, 'number ').replace(/#\s?(?=\d)/g, 'number ') // Co.／No. 5／#5
    .replace(/\beg\b/g, 'for example').replace(/\bie\b/g, 'that is') // e.g.／i.e.（上面已把句點拿掉）
    .replace(/\bw\/o\b/g, 'without').replace(/\bw\//g, 'with ').replace(/\+/g, ' plus ').replace(/@/g, ' at ') // w/o、w/、+、@
    .replace(/°\s?c\b/g, ' degrees celsius').replace(/°\s?f\b/g, ' degrees fahrenheit').replace(/°/g, ' degrees ') // 30°C
    .replace(/\bok\b/g, 'okay').replace(/\betc\b\.?/g, 'et cetera').replace(/\bvs\b\.?/g, 'versus')
    .replace(/(\d)\.(\d)/g, '$1 point $2') // 1.5 → 1 point 5
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(/\b(\d{1,2}):00\b/g, '$1').replace(/\b(\d{1,2}):0(\d)\b/g, '$1 0 $2').replace(/\b(\d{1,2}):(\d\d)\b/g, '$1 $2')
    .replace(/\$\s?(\d+)/g, '$1 dollars')
    .replace(/%/g, ' percent').replace(/&/g, ' and ')
    .replace(/\bcan't\b/g, 'cannot').replace(/\bwon't\b/g, 'will not')
    .replace(/n't\b/g, ' not').replace(/'re\b/g, ' are').replace(/'m\b/g, ' am').replace(/'ve\b/g, ' have').replace(/'ll\b/g, ' will').replace(/'d\b/g, ' would')
    .replace(/\b(it|that|there|what|he|she|who|let|here|how|where)'s\b/g, '$1 is')
    .replace(/'s\b/g, '')
    .replace(/-/g, ' ').replace(/[^a-z0-9\s']/g, ' ').replace(/'/g, '');
  return s.split(/\s+/).filter(Boolean);
}
const skToks = s => skNumMerge(skRaw(s));
/* 英文數字詞轉阿拉伯數字：twenty five→25、five hundred→500、ten thirty→10 30（不會硬湊成 40）；ten oh five→10 0 5 */
const skHas = w => Object.prototype.hasOwnProperty.call(SK_NUM, w);
function skNumMergeIx(ws) { // 回傳 [{t, ix}]：t＝合併後的字，ix＝它涵蓋原本第幾個字
  const out = []; let th = 0, cur = null, on = false, ix = [];
  const flush = () => { if (on) out.push({ t: String(th + (cur || 0)), ix }); th = 0; cur = null; on = false; ix = []; };
  ws.forEach((w, i) => {
    if (skHas(w)) {
      const v = SK_NUM[w];
      if (on && cur !== null && ((cur % 100 >= 20 && cur % 10 === 0 && v >= 1 && v <= 9) || (cur >= 100 && cur % 100 === 0 && v < 100))) { cur += v; ix.push(i); }
      else if (on && cur !== null && th === 0 && (cur === 19 || cur === 20) && v >= 10) { cur = cur * 100 + v; ix.push(i); } // 年份：twenty twenty→2020、nineteen ninety nine→1999
      else if (on && cur === null && th) { cur = v; ix.push(i); }
      else { flush(); cur = v; on = true; ix = [i]; }
    } else if (w === 'oh' && on && cur !== null && th === 0 && (cur === 19 || cur === 20) && SK_NUM[ws[i + 1]] >= 1 && SK_NUM[ws[i + 1]] <= 9) { cur *= 100; ix.push(i); } // twenty oh five→2005
    else if (w === 'and' && on && ((cur !== null && cur >= 100 && cur % 100 === 0) || (cur === null && th)) && skHas(ws[i + 1])) ix.push(i); // one hundred and five
    else if ((w === 'hundred' || w === 'thousand') && !on && out.length && out[out.length - 1].t === 'a') { // a hundred／a thousand
      const p = out.pop(); on = true; ix = p.ix.concat(i);
      if (w === 'hundred') cur = 100; else { th = 1000; cur = null; }
    }
    else if (w === 'hundred' && on && cur !== null && cur < 100) { cur *= 100; ix.push(i); }
    else if (w === 'thousand' && on && cur !== null && cur < 1000) { th += cur * 1000; cur = null; ix.push(i); }
    else { flush(); out.push({ t: w, ix: [i] }); }
  });
  flush();
  out.forEach((o, k) => { if (o.t === 'oh' && out[k - 1] && /^\d+$/.test(out[k - 1].t) && out[k + 1] && /^[1-9]$/.test(out[k + 1].t)) o.t = '0'; });
  return out;
}
const skNumMerge = ws => skNumMergeIx(ws).map(o => o.t);
/* 同音字：音標（IPA）完全相同的不同拼法，評分時視為同一個字（board／bored 都是 /bɔːrd/）
   音標從 DATA 與 LIB 的 vocab、extra_vocab（含 forms／senses／pos_uses 等）自動收集；
   同一個字有兩種以上音標（read、record）整個排除；只認單字，片語不處理。 */
let SK_HM = null, SK_HM_SIG = '';
function skHomoBuild() {
  const D = skDataSrc();
  const sig = D.length + ':' + D.reduce((n, x) => n + (x.vocab || []).length + (x.extra_vocab || []).length, 0);
  if (SK_HM && sig === SK_HM_SIG) return;
  const ipas = new Map(); // 單字 → Set(音標)
  const add = (w, ipa) => {
    ipa = String(ipa || '').replace(/[\/\s]/g, ''); if (!ipa) return;
    const k = skRaw(String(w || '')); if (k.length !== 1) return; // 只收單字，並用評分同一套正規化
    (ipas.get(k[0]) || ipas.set(k[0], new Set()).get(k[0])).add(ipa);
  };
  const walk = (o, d) => {
    if (!o || typeof o !== 'object' || d > 5) return;
    if (Array.isArray(o)) { o.forEach(v => walk(v, d + 1)); return; }
    if (o.ipa) add(o.w || o.word || o.phrase || o.text, o.ipa);
    for (const k in o) if (o[k] && typeof o[k] === 'object') walk(o[k], d + 1);
  };
  D.forEach(x => {
    (x.vocab || []).forEach(v => v && add(v.word, v.ipa));
    (x.extra_vocab || []).forEach(e => {
      if (!e || typeof e !== 'object') return;
      walk(e, 0);
      const base = e.lemma || e.text || e.word; // senses／pos_uses 的音標屬於原形
      ['senses', 'pos_uses'].forEach(f => (e[f] || []).forEach(o => o && o.ipa && add(o.w || base, o.ipa)));
    });
  });
  const by = new Map(); // 音標 → [單字]（只收「只有一種音標」的字）
  ipas.forEach((st, w) => { if (st.size !== 1) return; const p = [...st][0]; (by.get(p) || by.set(p, []).get(p)).push(w); });
  const m = new Map();
  by.forEach(ws => { if (ws.length < 2) return; ws.sort(); ws.forEach(w => m.set(w, ws[0])); });
  SK_HM = m; SK_HM_SIG = sig;
}
/* 所有格 's 與複數 s 唸起來一樣（office's／offices 都是 /ˈɒfɪsɪz/），辨識引擎只會挑其中一種拼法。
   評分前先收集「文稿或辨識結果裡出現過所有格 's」的字根（office's → office）；比對時，字根 X 和 Xs／Xes 視為同一個字。
   沒出現過所有格的字不受影響（office 對 offices 仍然算錯）。 */
let SK_POSS = new Set();
const SK_NOPOSS = new Set(['it', 'that', 'there', 'what', 'he', 'she', 'who', 'let', 'here', 'how', 'where']); // 這幾個的 's 是 is／us，skRaw 另外處理
function skPossBuild(script, heard) {
  const S = new Set();
  [script, heard].forEach(t => { String(t || '').toLowerCase().replace(/[’‘`]/g, "'").replace(/\b([a-z]{2,})'s\b/g, (m, w) => { if (!SK_NOPOSS.has(w)) S.add(w); return m; }); });
  SK_POSS = S;
}
/* 固定的同音字：清單在本檔開頭的 SK_HOMO_GROUPS；這裡把它攤成「字 → 代表字」的表。
   唸起來一樣、辨識引擎會隨機挑一種拼法。清單讀不到時用下面這份小清單，評分仍然正常。 */
const SK_HOMO_FALLBACK = [['their', 'there'], ['2', 'to', 'too'], ['4', 'for'], ['by', 'buy', 'bye'], ['no', 'know'], ['write', 'right']];
const SK_HOMO0 = (() => {
  const m = Object.create(null), G = typeof SK_HOMO_GROUPS !== 'undefined' && Array.isArray(SK_HOMO_GROUPS) ? SK_HOMO_GROUPS : SK_HOMO_FALLBACK;
  G.forEach(g => { if (!Array.isArray(g) || g.length < 2) return; const rep = String(g[0]).toLowerCase(); g.forEach(w => { w = String(w).toLowerCase(); if (m[w] !== undefined && m[w] !== rep) { try { console.warn('[homophones.js] 「' + w + '」同時在兩組（' + m[w] + '／' + rep + '），以先出現的為準'); } catch (e) {} return; } m[w] = rep; }); });
  return m;
})();
/* 縮寫要先展開成兩個字（it's → it is），但唸起來和 its／your／their／whose 一樣：
   一邊有 its、另一邊是 it is，就把 it is 併成 its；一邊沒有 its 就不動（所以只念 it 還是只會扣 is 那一個字）。 */
const SK_PAIR = { 'it is': 'its', 'you are': 'your', 'they are': 'their', 'who is': 'whose' };
function skPairMerge(arr, own, other) {
  const rep = new Set([...other].map(x => SK_HOMO0[x] || x)), A = [], O = own ? [] : null;
  for (let i = 0; i < arr.length; i++) {
    const p = i + 1 < arr.length ? SK_PAIR[arr[i] + ' ' + arr[i + 1]] : '';
    if (p && rep.has(SK_HOMO0[p] || p)) { A.push(p); if (O) O.push(own[i].concat(own[i + 1])); i++; } else { A.push(arr[i]); if (O) O.push(own ? own[i] : null); }
  }
  return [A, O];
}
function skEq(h, t) {
  if (h === t) return true;
  { const a = SK_HOMO0[h]; if (a !== undefined && a === SK_HOMO0[t]) return true; }
  if (SK_POSS.size) { const a = h.length < t.length ? h : t, b = a === h ? t : h; if (SK_POSS.has(a) && (b === a + 's' || b === a + 'es')) return true; }
  const M = SK_HM; if (!M) return false;
  const a = M.get(h); return a !== undefined && a === M.get(t);
}
function skDigRun(arr, own) { // 相鄰的純數字字合併；own（可省略）跟著合併
  const A = [], O = [], D = t => /^\d+$/.test(t);
  arr.forEach((t, i) => {
    if (A.length && D(t) && D(A[A.length - 1])) { A[A.length - 1] += t; if (own) O[O.length - 1] = O[O.length - 1].concat(own[i]); }
    else { A.push(t); if (own) O.push(own[i]); }
  });
  return [A, O];
}
/* sents：[{t}]；heard：辨識到的整段文字。回傳 {pct, sents:[{pct, words:[{w, ok}]}]} */
function skCompare(sents, heard) {
  heard = skFixHeard(heard, sents.map(q => q.t).join(' ')); // 辨識常把 ten o'clock 寫成 10:00，先還原（文稿有寫 o'clock 才處理）
  skHomoBuild(); skPossBuild(sents.map(q => q.t).join(' '), heard);
  const H = skToks(heard), T = [], own = [];
  const disp = sents.map(s => { // 說話者標籤的字 k＝[]：不參與比對，也不扣分
    const out = [];
    String(s.t).split('\n').forEach(line => {
      const lab = (SK_LAB.exec(line) || [''])[0];
      (lab.match(/\S+/g) || []).forEach(w => out.push({ w, k: [] }));
      (line.slice(lab.length).match(/\S+/g) || []).forEach(w => out.push({ w, k: skRaw(w) }));
    });
    return out;
  });
  const R = [], RO = []; // 文稿的每個原始字，以及它屬於哪一句的哪個字（英文數字詞要跨字合併，如 twenty five → 25）
  disp.forEach((ws, si) => ws.forEach((d, wi) => d.k.forEach(k => { R.push(k); RO.push([si, wi]); })));
  skNumMergeIx(R).forEach(o => { T.push(o.t); own.push(o.ix.map(i => RO[i])); });
  /* 連續的數字合併成一個字：1234 ＝ 1 2 3 4（one two three four）＝ 12 34（twelve thirty four）＝ 1,234；電話、房號、時間也一樣 */
  { const c = skDigRun(T, own), h = skDigRun(H);
    T.length = 0; c[0].forEach(t => T.push(t)); own.length = 0; c[1].forEach(o => own.push(o)); H.length = 0; h[0].forEach(t => H.push(t)); }
  { const Hs0 = new Set(H), Ts0 = new Set(T), a = skPairMerge(T, own, Hs0), b = skPairMerge(H, null, Ts0); // its／it's、your／you're、their／they're、whose／who's
    T.length = 0; a[0].forEach(t => T.push(t)); own.length = 0; a[1].forEach(o => own.push(o)); H.length = 0; b[0].forEach(t => H.push(t)); }
  /* 複合字：念出來／辨識出來可能是 email、e mail、e-mail；check-in、check in、checkin ——相鄰兩字黏起來剛好等於另一邊的某個字就視為同一個字 */
  const Ts = new Set(T), H2 = [];
  for (let i = 0; i < H.length; i++) {
    const j = i + 1 < H.length ? H[i] + H[i + 1] : '';
    if (j && !/\d/.test(j) && Ts.has(j) && !(Ts.has(H[i]) && Ts.has(H[i + 1]))) { H2.push(j); i++; } else H2.push(H[i]);
  }
  const Hs = new Set(H2), T2 = [], own2 = [];
  for (let j = 0; j < T.length; j++) {
    const c = j + 1 < T.length ? T[j] + T[j + 1] : '';
    if (c && !/\d/.test(c) && Hs.has(c) && !(Hs.has(T[j]) && Hs.has(T[j + 1]))) { T2.push(c); own2.push(own[j].concat(own[j + 1])); j++; } else { T2.push(T[j]); own2.push(own[j]); }
  }
  H.length = 0; H2.forEach(h => H.push(h)); T.length = 0; T2.forEach(t => T.push(t)); own.length = 0; own2.forEach(o => own.push(o));
  const m = H.length, n = T.length, hit = new Array(n).fill(false), pairs = [];
  if (m && n) {
    const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) dp[i][j] = skEq(H[i - 1], T[j - 1]) ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
    let i = m, j = n;
    while (i > 0 && j > 0) {
      if (skEq(H[i - 1], T[j - 1])) { hit[j - 1] = true; pairs.push([i - 1, j - 1]); i--; j--; }
      else if (dp[i - 1][j] >= dp[i][j - 1]) i--; else j--;
    }
  }
  const okc = disp.map(ws => ws.map(() => 0));
  own.forEach((os, j) => { if (hit[j]) os.forEach(([si, wi]) => okc[si][wi]++); });
  let totAll = 0, okAll = 0;
  const out = disp.map((ws, si) => {
    let tot = 0, ok = 0;
    const words = ws.map((d, wi) => { tot += d.k.length; ok += okc[si][wi]; return { w: d.w, ok: d.k.length === 0 || okc[si][wi] === d.k.length }; });
    totAll += tot; okAll += ok;
    return { pct: tot ? Math.round(ok / tot * 100) : 100, words };
  });
  /* 「你說的」逐字對照：ok＝念對；bad＝念錯或多念（紅字）；miss＝文稿有、你沒念到（顯示成 (字)）。
     依 LCS 配對由左到右走一遍：兩個配對之間，先列出你多說／說錯的字，再列出漏掉的文稿字。 */
  const diff = [], tShow = j => { const o = own[j] && own[j][0]; return o ? disp[o[0]][o[1]].w.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '') || disp[o[0]][o[1]].w : T[j]; };
  const walk = (hEnd, tEnd, hs, ts) => {
    for (let a = hs; a < hEnd; a++) diff.push({ t: H[a], k: 'bad' });
    for (let b = ts; b < tEnd; b++) diff.push({ t: tShow(b), k: 'miss' });
  };
  let hp = 0, tp = 0;
  pairs.reverse().forEach(([pi, pj]) => { walk(pi, pj, hp, tp); diff.push({ t: H[pi], k: 'ok' }); hp = pi + 1; tp = pj + 1; });
  walk(m, n, hp, tp);
  return { pct: totAll ? Math.round(okAll / totAll * 100) : 0, sents: out, diff };
}
/* 語音辨識常把「ten o'clock」聽寫成 10:00（整點時間）。比對前還原成 10 o'clock，免得被判錯。
   只在文稿裡有寫 o'clock 時才處理（文稿若寫 10:00，辨識結果也是 10:00，本來就對得上）；10:30 之類不動。可重複套用。 */
function skFixHeard(h, script) {
  h = String(h == null ? '' : h);
  if (!/o['’]?clock/i.test(String(script || ''))) return h;
  return h.replace(/\b(\d{1,2}):00(?!\d)(?!\s*[ap]\.?m\b)/gi, "$1 o'clock");
}
/* 候選：cands＝一串候選字串（引擎第一選在最前面）；每個都用 skCompare 算，取最高分（同分取前面的）。回傳 {c, h, i} */
function skScoreCands(sents, cands) {
  const script = sents.map(q => q.t).join(' '), list = (cands || []).map(h => skFixHeard(h, script)).filter(h => String(h).trim());
  let best = null;
  list.forEach((h, i) => { const c = skCompare(sents, h); if (!best || c.pct > best.c.pct) best = { h, c, i }; });
  return best || { h: '', c: skCompare(sents, ''), i: 0 };
}
/* 一般入口：heard＝整段文字；alts＝每個定稿片段的候選陣列的陣列。恰好一個定稿片段（且有多個候選）才展開候選；
   heard 本身（可能多了尚未定稿的字）永遠也算一個候選。回傳 {c, h, i, top} */
function skScoreHeard(sents, heard, alts) {
  heard = String(heard == null ? '' : heard).trim();
  const list = [];
  if (Array.isArray(alts) && alts.length === 1 && Array.isArray(alts[0]) && alts[0].length > 1) alts[0].forEach(a => { a = String(a || '').trim(); if (a && !list.includes(a)) list.push(a); });
  if (heard && !list.includes(heard)) list.push(heard);
  const r = skScoreCands(sents, list.length ? list : [heard]);
  r.top = list.length ? skFixHeard(list[0], sents.map(q => q.t).join(' ')) : heard;
  return r;
}
