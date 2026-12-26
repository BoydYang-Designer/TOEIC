/* wordforms.js — TOEIC Daily Coach 的「單字變化形」：原形 ↔ 過去式、過去分詞、-ing、複數、第三人稱、比較級
   載入順序：notes.js 之前（daily.html）。執行時才用到 daily.js／notes.js 的 DATA／LIB／dnArts／dnExtraOf 與 tsl.js 的 TSL_WORDS。
   用在：
   ① 文章黃底（daily.js passageChunker）：原形在庫，文章裡是 left／applied／children 這種「開頭不一樣」的變化形也標，點了開原形的詳解。
      （arrived、stopped 這種「原形開頭＋字尾」的，passageChunker 原本就會標。）
   ② 圈選入庫（notes.js dnSelForm）：圈到變化形 → 找原形；沒把握的列出來讓使用者選。
   ③ 詳解頁「在文章裡」（notes.js dnInPassage）：原形不在文章裡時，改找它的變化形。
   要補不規則動詞／複數：改 WF_IRR；某個字常被誤認：加進 WF_AMB（圈選時讓使用者選）或 WF_NOT（根本不是變化形）。 */
const WF_IRR = {}; // 原形 → [不規則變化]
('arise arose arisen|awake awoke awoken|bear bore borne born|beat beaten|become became|begin began begun|bend bent|bet|bid bade bidden|bind bound|bite bit bitten|bleed bled|blow blew blown|break broke broken|breed bred|bring brought|broadcast|build built|burn burnt|burst|buy bought|catch caught|choose chose chosen|cling clung|come came|creep crept|cut|deal dealt|dig dug|dive dove|do did done does|draw drew drawn|dream dreamt|drink drank drunk|drive drove driven|dwell dwelt|eat ate eaten|fall fell fallen|feed fed|feel felt|fight fought|find found|flee fled|fling flung|fly flew flown|forbid forbade forbidden|forecast|foresee foresaw foreseen|forget forgot forgotten|forgive forgave forgiven|freeze froze frozen|get got gotten|give gave given|go went gone goes|grind ground|grow grew grown|hang hung|have had has|hear heard|hide hid hidden|housekeep housekept|overhear overheard|sightsee sightsaw sightseen|hold held|keep kept|kneel knelt|know knew known|lay laid|lead led|lean leant|leap leapt|learn learnt|leave left|lend lent|lie lay lain|light lit|lose lost|make made|mean meant|meet met|mislead misled|mistake mistook mistaken|misunderstand misunderstood|outgrow outgrew outgrown|overcome overcame|oversee oversaw overseen|overtake overtook overtaken|overthrow overthrew overthrown|partake partook partaken|pay paid|plead pled|prepay prepaid|prove proven|quit|rebuild rebuilt|redo redid redone|repay repaid|resell resold|rewrite rewrote rewritten|ride rode ridden|ring rang rung|rise rose risen|run ran|say said|see saw seen|seek sought|sell sold|send sent|sew sewn|shake shook shaken|shine shone|shoot shot|show shown|shrink shrank shrunk|sing sang sung|sink sank sunk|sit sat|sleep slept|slide slid|sow sown|speak spoke spoken|speed sped|spend spent|spill spilt|spin spun|spoil spoilt|spring sprang sprung|stand stood|steal stole stolen|stick stuck|sting stung|stink stank stunk|strike struck stricken|strive strove striven|swear swore sworn|sweep swept|swell swollen|swim swam swum|swing swung|take took taken|teach taught|tear tore torn|tell told|think thought|throw threw thrown|undergo underwent undergone|understand understood|undertake undertook undertaken|undo undid undone|unwind unwound|uphold upheld|wake woke woken|wear wore worn|weave wove woven|weep wept|win won|wind wound|withdraw withdrew withdrawn|withhold withheld|withstand withstood|write wrote written|'
  + 'man men|woman women|child children|person people|foot feet|tooth teeth|goose geese|mouse mice|ox oxen|half halves|knife knives|leaf leaves|life lives|loaf loaves|self selves|shelf shelves|thief thieves|wife wives|wolf wolves|calf calves|scarf scarves|analysis analyses|basis bases|crisis crises|thesis theses|hypothesis hypotheses|diagnosis diagnoses|emphasis emphases|axis axes|criterion criteria|phenomenon phenomena|medium media|bacterium bacteria|curriculum curricula|memorandum memoranda|datum data|stimulus stimuli|alumnus alumni|nucleus nuclei|index indices|appendix appendices|'
  + 'good better best|well better best|bad worse worst|far farther farthest further furthest').split('|').forEach(r => { const a = r.trim().split(' '); if (a[0]) WF_IRR[a[0]] = (WF_IRR[a[0]] || []).concat(a.slice(1)); });
const WF_BACK = new Map(); // 不規則變化 → [原形]
Object.entries(WF_IRR).forEach(([b, fs]) => fs.forEach(f => { if (!WF_BACK.has(f)) WF_BACK.set(f, []); if (!WF_BACK.get(f).includes(b)) WF_BACK.get(f).push(b); }));
/* 拼法和變化形相同、但意思完全無關的常用字（left 左邊、found 創立、saw 鋸子…）：圈選時讓使用者選；標黃底時看前後文 */
const WF_HOMO = new Set('left found saw rose lay ground wound bound bore bored shot spoke felt thought bit fell lit dove stole wove born leaves lives bases axes'.split(' '));
/* 本身就常當形容詞／名詞／介系詞用的 -ed、-ing、複數：圈選時讓使用者選 */
const WF_AMB = new Set([...WF_HOMO, ...('lost broken known given hidden drunk better best further people data media done gone proven excited interested surprised confused disappointed satisfied pleased tired worried concerned experienced qualified complicated detailed limited advanced dedicated devoted committed related used supposed married crowded sophisticated united skilled talented motivated exhausted organized based aged required '
  + 'building meeting training marketing shipping housing clothing accounting engineering banking advertising catering seating parking packaging funding lighting heating flooring opening setting painting drawing feeling finding recording greeting landing listing offering planning pricing processing purchasing manufacturing printing reading writing speaking understanding wiring warning beginning ending being hearing gathering filing dressing dining cooking cleaning bearing turning crossing outstanding upcoming ongoing exciting interesting surprising confusing disappointing challenging leading existing missing promising demanding rewarding following according including regarding concerning considering pending working living standing stunning charming willing '
  + 'goods customs means glasses savings earnings belongings contents arms proceeds premises minutes papers works spirits manners looks terms hours times later latter lower upper latest elder cooler lighter cleaner closer').split(' ')]);
/* 看起來像變化形、其實不是的字：不還原 */
const WF_NOT = new Set(('during morning evening ceiling something anything everything nothing pudding wedding sibling herring earring inning outing sterling darling string spring bring hundred kindred sacred naked wicked rugged indeed feed seed need weed reed heed deed speed breed bleed exceed proceed succeed embed biped shed sled crooked specimen regimen abdomen acumen omen '
  + 'news series species this thus does has was yes its his hers ours yours theirs plus always perhaps sometimes whereas besides afterwards towards headquarters gas lens canvas atlas bias chaos alias pajamas scissors trousers jeans pants tennis '
  + 'number offer order other either rather whether never ever over under after water paper power tower shower former matter letter member interest request guest forest honest harvest invest test modest protest contest suggest west rest nest quest arrest chest manifest').split(' '));
const wfSyl = w => (w.replace(/^qu|(?<=[a-z])qu/g, 'q').replace(/e$/, '').match(/[aeiouy]+/g) || []).length;
function wfForms(b, adj) { // 原形 → 所有變化形（不含自己）；adj＝也列 -er／-est
  b = String(b || '').trim().toLowerCase(); if (!/^[a-z]{2,}$/.test(b)) return [];
  const S = new Set(WF_IRR[b] || (/[a-z]{3}(man|person)$/.test(b) && !/(hu|ger|ro)man$/.test(b) ? [b.replace(/man$/, 'men').replace(/person$/, 'people')] : [])), irrV = S.size > 0, cy = /[^aeiou]y$/.test(b), st = cy ? b.slice(0, -1) + 'i' : b;
  S.add(cy ? b.slice(0, -1) + 'ies' : /(s|x|z|ch|sh|[^aeiou]o)$/.test(b) ? b + 'es' : b + 's');
  if (/[^aeiou]o$/.test(b)) S.add(b + 's'); // memos、autos
  const stems = [], dbl = /[aeiou][^aeiouwxy]$/.test(b.replace(/qu/g, 'q')) && !/[aeiou]{2}[^aeiou]$/.test(b.replace(/qu/g, 'q')); // 單母音＋單子音結尾 → 可能重複字尾
  if (dbl) stems.push(b + b.slice(-1)); if (/ic$/.test(b)) stems.push(b + 'k'); else if (!dbl || wfSyl(b) > 1) stems.push(b); // plan → planned；offer → offered、refer → referred（兩種都列）
  if (/ie$/.test(b)) S.add(b.slice(0, -2) + 'ying');
  stems.forEach(s => {
    const e = /e$/.test(s);
    if (!/ie$/.test(s)) S.add((e && !/(ee|oe|ye)$/.test(s) ? s.slice(0, -1) : s) + 'ing');
    const ed = (cy ? st : s) + (e ? 'd' : 'ed'); if (!irrV || /^(burn|dream|dwell|lean|leap|learn|light|prove|show|sew|sow|spill|spoil|plead|dive|speed|swell|strive|index|well|lie)$/.test(b)) S.add(ed);
    if (adj && !irrV) { S.add((cy ? st : s) + (e ? 'r' : 'er')); S.add((cy ? st : s) + (e ? 'st' : 'est')); }
  });
  S.delete(b); return [...S];
}
/* 題庫裡看過的字（判斷還原出來的原形是不是真的字）：詳解、核心單字、TSL、所有文章的內文 */
let WF_K = null, WF_KN = -1;
function wfKnown() {
  const n = DATA.length; if (WF_K && WF_KN === n) return WF_K;
  const K = { all: new Set(Object.keys(WF_IRR)), head: new Set(), adj: new Set('early late great clear large high low big small new old long short fast slow strong weak cheap easy busy happy simple wide narrow heavy light deep safe quick hard soft warm cold hot cool young rich poor tall bright dark clean close nice smart tight loose'.split(' ')) }, one = t => { t = String(t || '').trim().toLowerCase(); return /^[a-z]+$/.test(t) ? t : ''; };
  dnArts().forEach(a => {
    (a.vocab || []).concat(dnExtraOf(a)).forEach(e => { const w = one(e.text || e.word), l = one(e.lemma); if (w) { K.all.add(w); K.head.add(w); if (/\badj/i.test(String(e.pos || ''))) K.adj.add(w); } if (l) K.all.add(l); });
    (String(a.passage || '').toLowerCase().match(/[a-z]+/g) || []).forEach(w => K.all.add(w));
  });
  if (typeof TSL_WORDS !== 'undefined') TSL_WORDS.forEach(w => { w = one(w); if (w) K.all.add(w); });
  WF_KN = n; return (WF_K = K);
}
function wfBases(text) { // 變化形 → { list:[原形…], sure }；不是變化形回傳 null。sure＝只有一種可能，可以直接用原形
  const w = String(text || '').trim().toLowerCase(); if (!/^[a-z]{3,}$/.test(w) || WF_NOT.has(w) || (/(ss|us|is|ics)$/.test(w) && !WF_BACK.has(w))) return null;
  const K = wfKnown(), C = new Set(), add = b => { if (b.length >= 2 && /[aeiouy]/.test(b) && b !== w) C.add(b); }, both = s => { add(s); add(s + 'e'); if (/([^aeiou])\1$/.test(s)) add(s.slice(0, -1)); };
  if (/(men|people)$/.test(w) && !WF_BACK.has(w)) add(w.replace(/men$/, 'man').replace(/people$/, 'person'));
  if (/icked$|icking$/.test(w)) add(w.replace(/k(ed|ing)$/, ''));
  if (/ies$/.test(w)) { add(w.slice(0, -3) + 'y'); add(w.slice(0, -1)); } else if (/s$/.test(w)) { add(w.slice(0, -1)); if (/es$/.test(w)) add(w.slice(0, -2)); }
  if (/ying$/.test(w)) add(w.slice(0, -4) + 'ie'); if (/ing$/.test(w)) both(w.slice(0, -3));
  if (/ied$/.test(w)) { add(w.slice(0, -3) + 'y'); add(w.slice(0, -1)); } else if (/ed$/.test(w)) both(w.slice(0, -2));
  const cmp = new Set(); [['er', 2], ['est', 3]].forEach(([suf, n]) => { if (!w.endsWith(suf)) return; const s = w.slice(0, -n); [s, s + 'e', /([^aeiou])\1$/.test(s) ? s.slice(0, -1) : '', /i$/.test(s) ? s.slice(0, -1) + 'y' : ''].forEach(b => { if (K.adj.has(b) && wfForms(b, true).includes(w)) cmp.add(b); }); });
  const fit = [...C].filter(b => wfForms(b).includes(w)), irr = WF_BACK.get(w) || [];
  let list = [...new Set(irr.concat(fit.filter(b => K.all.has(b)), [...cmp]))], ok = list.length === 1;
  if (!list.length) { // 題庫沒看過這個原形：只在 -ed／-ing／-s 時猜，並讓使用者確認
    list = fit.filter(b => !(fit.length > 1 && /e$/.test(b) && WF_NOE.test(b.slice(0, -1)))).sort((a, b) => wfGuess(b) - wfGuess(a)).slice(0, 2); if (!list.length) return null;
    ok = list.length === 1; // strayed → 只剩 stray 合理
  }
  return { list: list.slice(0, 3), sure: ok && !WF_AMB.has(w) && !K.head.has(w) };
}
const WF_NOE = /(er|en|[aeiou][yw]|[aeiou]{2}[^svzcg]|sh|ch|ck|[lrnms][dkmnpt]|ss|ll|ff|zz|ct|pt|xt|st)$/; // 這些結尾的字，原形後面通常沒有 e（stray、mutter、crook）
const wfGuess = b => /[^aeiou][aeiou](c|s|v|z|u|g|r|l|n|t|d|k|m)e$/.test(b) || /(at|iz|bl|pl|tl|dl|gl|rs|ns|rc|nc|rg|dg|v)e$/.test(b) ? 2 : /([^aeiouls])\1$/.test(b) ? 0 : 1; // 沒看過的字：recline 比 reclin 像
/* 同形異義字：看前後文，明顯不是動詞變化的不算（the left、turn left、a saw、the ground、句子中間的人名 Rose） */
function wfSkip(t, i, m) {
  const w = m.toLowerCase(); if (!WF_HOMO.has(w)) return false;
  const pre = t.slice(Math.max(0, i - 40), i), pw = ((/([A-Za-z]+)\s+$/.exec(pre) || [])[1] || '').toLowerCase(), nx = ((/^\s+([A-Za-z]+)/.exec(t.slice(i + m.length, i + m.length + 30)) || [])[1] || '').toLowerCase();
  if (/^[A-Z]/.test(m) && pw && !/[.!?:\n"“]\s*$/.test(pre)) return true;
  if (w === 'left') return /^(the|a|on|to|turn|turned|your|my|our|far|upper|lower|top|bottom)$/.test(pw) || /^(side|hand|turn|lane|corner|arm|foot|leg|wing|column)$/.test(nx) || /^,?\s+(or|and)\s+right\b/i.test(t.slice(i + m.length));
  if (w === 'leaves' || w === 'lives' || w === 'bases' || w === 'axes') return false;
  return /^(a|an|the|my|your|our|their|its|every|another|on|under|this)$/.test(pw);
}
function wfFindIn(p, base) { // 文章裡第一個「原形的變化形」：{ i, w } 或 null（原形開頭一樣的由呼叫端先找）
  const b = String(base || '').trim().toLowerCase(), F = wfForms(b); if (!F.length) return null;
  const re = new RegExp('\\b(?:' + F.join('|') + ')\\b', 'gi'); let m;
  while ((m = re.exec(p))) if (!wfSkip(p, m.index, m[0])) return { i: m.index, w: m[0] };
  return null;
}
