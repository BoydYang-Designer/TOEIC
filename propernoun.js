/* propernoun.js — 新增單字時自動認出專有名詞（daily.html、index.html、practice.html 共用；要在 newwords.js 之前載入）
   三種字：
     PN_NAME  地名、公司名…：自動改成正確大小寫，並標 🌏 專有名詞（proper:1，詳解用專有名詞模板）
     PN_CAP   月份、星期、國籍／語言…：只改成正確大小寫，不標專有名詞（詳解照一般單字寫）
     PN_AMB   大小寫意思不同（march／March）：不自動改，畫面上給一個按鈕讓使用者選
   名單沒有的名字（人名、小地名）不會自動改，畫面會問；也可以自己勾 🌏。要加字，直接加在下面的名單（用 | 隔開，寫正確的大小寫）。 */
const PN = (() => {
  const NAME = ('Tokyo|Osaka|Kyoto|Yokohama|Nagoya|Sapporo|Fukuoka|Okinawa|Seoul|Busan|Incheon|Beijing|Shanghai|Shenzhen|Guangzhou|Hong Kong|Macau|Taipei|New Taipei|Taichung|Tainan|Kaohsiung|Hsinchu|Taoyuan|Keelung|Hualien|'
    + 'Bangkok|Phuket|Singapore|Jakarta|Bali|Kuala Lumpur|Penang|Manila|Cebu|Hanoi|Ho Chi Minh City|Da Nang|Phnom Penh|Yangon|Mumbai|New Delhi|Delhi|Bangalore|Kolkata|Chennai|Dubai|Abu Dhabi|Doha|Riyadh|Istanbul|Ankara|Tel Aviv|Jerusalem|Cairo|Nairobi|Lagos|Cape Town|Johannesburg|Casablanca|'
    + 'London|Manchester|Liverpool|Birmingham|Edinburgh|Glasgow|Oxford|Cambridge|Dublin|Paris|Lyon|Marseille|Berlin|Munich|Frankfurt|Hamburg|Geneva|Zurich|Vienna|Brussels|Amsterdam|Rotterdam|Madrid|Barcelona|Lisbon|Rome|Milan|Venice|Florence|Naples|Athens|Prague|Budapest|Warsaw|Copenhagen|Stockholm|Oslo|Helsinki|Moscow|Kyiv|'
    + 'New York|New York City|Los Angeles|San Francisco|San Diego|San Jose|Seattle|Chicago|Boston|Houston|Dallas|Austin|Denver|Atlanta|Miami|Orlando|Philadelphia|Detroit|Las Vegas|Washington|New Orleans|Honolulu|Silicon Valley|Wall Street|Manhattan|Brooklyn|Hollywood|California|Texas|Florida|New Jersey|Hawaii|Alaska|'
    + 'Toronto|Vancouver|Montreal|Ottawa|Mexico City|Sao Paulo|Rio de Janeiro|Buenos Aires|Santiago|Bogota|Sydney|Melbourne|Brisbane|Perth|Canberra|Auckland|Wellington|'
    + 'Taiwan|Japan|Korea|South Korea|North Korea|Thailand|Vietnam|Malaysia|Indonesia|Philippines|Cambodia|Laos|Myanmar|India|Pakistan|Bangladesh|Sri Lanka|Nepal|Mongolia|Saudi Arabia|Qatar|Kuwait|Israel|Iran|Iraq|Egypt|Morocco|Kenya|Nigeria|Ethiopia|South Africa|'
    + 'United States|United Kingdom|United Arab Emirates|United Nations|England|Scotland|Wales|Ireland|Britain|Great Britain|France|Germany|Italy|Spain|Portugal|Netherlands|Belgium|Switzerland|Austria|Sweden|Norway|Denmark|Finland|Iceland|Poland|Hungary|Czech Republic|Greece|Russia|Ukraine|Romania|Bulgaria|Croatia|'
    + 'Canada|Mexico|Brazil|Argentina|Peru|Colombia|Venezuela|Ecuador|Cuba|Panama|Costa Rica|Puerto Rico|Australia|New Zealand|Asia|Southeast Asia|Europe|Africa|North America|South America|Latin America|Middle East|European Union|USA|UK|NATO|'
    + 'Google|Microsoft|Facebook|Instagram|YouTube|LinkedIn|Netflix|Spotify|Airbnb|Uber|Tesla|Toyota|Honda|Nissan|Hyundai|BMW|Volkswagen|Sony|Panasonic|Samsung|Nintendo|IBM|Nvidia|TSMC|Foxconn|Starbucks|McDonald\'s|Costco|Walmart|IKEA|Nike|Adidas|Uniqlo|FedEx|DHL|PayPal|eBay|Wikipedia|ChatGPT|OpenAI|iPhone|iPad|'
    + 'Christmas|Christmas Eve|Halloween|Black Friday|Lunar New Year|New Year\'s Eve|New Year\'s Day|Valentine\'s Day|Mother\'s Day|Father\'s Day|Labor Day').split('|');
  const CAP = ('January|February|April|June|July|September|October|November|December|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|'
    + 'Asian|European|African|American|Taiwanese|Chinese|Japanese|Korean|Thai|Vietnamese|Malaysian|Indonesian|Filipino|Singaporean|Indian|British|English|Scottish|Irish|French|German|Italian|Spanish|Portuguese|Dutch|Belgian|Swiss|Austrian|Swedish|Norwegian|Danish|Finnish|Greek|Russian|Ukrainian|Canadian|Mexican|Brazilian|Australian|Arabic|Latin|Mandarin|Cantonese|'
    + 'TOEIC|TOEFL|IELTS').split('|');
  const AMB = { // 小寫：[大寫寫法, 大寫的意思, 小寫的意思, 是不是 🌏 專有名詞]
    march: ['March', '三月', '行進、行軍', 0], may: ['May', '五月', '可能、可以', 0], august: ['August', '八月', '莊嚴的', 0], polish: ['Polish', '波蘭的、波蘭語', '擦亮、潤飾', 0],
    china: ['China', '中國', '瓷器', 1], turkey: ['Turkey', '土耳其', '火雞', 1], reading: ['Reading', '英國城市雷丁', '閱讀', 1], chile: ['Chile', '智利', '辣椒（chili 的另一種拼法）', 1], jordan: ['Jordan', '約旦、人名', '', 1],
    nice: ['Nice', '法國城市尼斯', '好的', 1], bath: ['Bath', '英國城市巴斯', '洗澡', 1], cork: ['Cork', '愛爾蘭城市科克', '軟木塞', 1], phoenix: ['Phoenix', '美國城市鳳凰城', '鳳凰', 1], jersey: ['Jersey', '澤西島', '運動衫', 1], cologne: ['Cologne', '德國城市科隆', '古龍水', 1], java: ['Java', '爪哇島、程式語言', '咖啡', 1],
    apple: ['Apple', '蘋果公司', '蘋果', 1], amazon: ['Amazon', '亞馬遜公司、亞馬遜河', '', 1], target: ['Target', '美國零售商 Target', '目標', 1], shell: ['Shell', '殼牌石油', '殼', 1], gap: ['Gap', '服飾品牌 Gap', '差距', 1], ford: ['Ford', '福特汽車', '淺灘', 1], visa: ['Visa', 'Visa 信用卡', '簽證', 1], oracle: ['Oracle', '甲骨文公司', '神諭', 1],
    delta: ['Delta', '達美航空', '三角洲', 1], zoom: ['Zoom', '視訊軟體 Zoom', '急速移動、放大', 1], intel: ['Intel', '英特爾', '情報', 1], meta: ['Meta', 'Meta 公司', '關於自身的', 1], azure: ['Azure', '微軟雲端平台', '天藍色', 1], windows: ['Windows', '微軟作業系統', '窗戶', 1], excel: ['Excel', '微軟試算表', '擅長', 1],
    mark: ['Mark', '人名馬克', '標記', 1], bill: ['Bill', '人名比爾', '帳單、法案', 1], frank: ['Frank', '人名法蘭克', '坦率的', 1], grant: ['Grant', '人名格蘭特', '補助金、給予', 1], grace: ['Grace', '人名葛蕾絲', '優雅', 1], will: ['Will', '人名威爾', '將會、遺囑', 1], rose: ['Rose', '人名蘿絲', '玫瑰、上升（過去式）', 1]
  };
  const nz = t => String(t == null ? '' : t).trim().replace(/\s+/g, ' ').replace(/’/g, "'"), clean = t => String(t == null ? '' : t).trim().replace(/\s+/g, ' ');
  const M = new Map(); CAP.forEach(w => M.set(w.toLowerCase(), { w, p: 0 })); NAME.forEach(w => M.set(w.toLowerCase(), { w, p: 1 }));
  // 片語裡的名字也一起改（fly to tokyo → fly to Tokyo）；長的先比對，New York City 才不會只改到 New York
  const RE = new RegExp('(?<![A-Za-z0-9])(' + [...M.keys()].sort((a, b) => b.length - a.length).map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(?![A-Za-z0-9])', 'gi');
  const low = t => /^[A-Z][a-z'’-]+$/.test(t) ? t.toLowerCase() : t; // 原本的規則：只有首字大寫的單字轉小寫
  const fix = t => { t = clean(t); const h = M.get(nz(t).toLowerCase()); return h ? h.w : low(t).replace(RE, s => M.get(s.toLowerCase()).w); };
  const isName = t => { const h = M.get(nz(t).toLowerCase()); return !!(h && h.p); };
  const known = t => M.has(nz(t).toLowerCase());
  const amb = t => { const k = nz(t).toLowerCase(), a = Object.prototype.hasOwnProperty.call(AMB, k) ? AMB[k] : null; return a ? { k, w: a[0], zh: a[1], lowZh: a[2], p: a[3] } : null; };
  const title = t => /[A-Z]/.test(t) ? t : t.replace(/[a-z][a-z'’]*/g, (s, i) => i && /^(of|the|and|de|for|in)$/.test(s) ? s : s[0].toUpperCase() + s.slice(1)); // 勾了 🌏 但全部小寫 → 每個字首大寫
  /* 決定要存成什麼：d＝{ w 輸入的字, pu 使用者自己動過 🌏, p 🌏 勾選, x 使用者按過的選擇 { k, t, p } } → { t 要存的文字, p 要不要標專有名詞 } */
  const resolve = d => {
    const w = clean(d && d.w), k = w.toLowerCase();
    if (d && d.x && d.x.k === k) return { t: d.x.t, p: d.x.p ? 1 : 0 };
    if (d && d.pu) { if (!d.p) return { t: isName(w) ? w.toLowerCase() : fix(w), p: 0 }; const a = amb(w); return { t: known(w) ? fix(w) : a ? a.w : title(fix(w) === w.toLowerCase() ? w : fix(w)), p: 1 }; }
    return { t: fix(w), p: isName(w) ? 1 : 0 };
  };
  /* 要不要問使用者：回傳 { msg, btns:[{ label, t, p }] } 或 null（btns 按下去＝把 { k, t, p } 存進 d.x） */
  const ask = (d, heard) => {
    const w = clean(d && d.w), k = w.toLowerCase(), r = resolve(d), a = amb(w); if (!w) return null;
    if (a) return { msg: r.t === a.w ? `會存成 ${a.w}（${a.zh}）` : `會存成小寫 ${k}${a.lowZh ? `（${a.lowZh}）` : ''}`, btns: [r.t === a.w ? { label: `改回小寫 ${k}`, t: k, p: 0 } : { label: `我要的是 ${a.w}（${a.zh}）`, t: a.w, p: a.p }] };
    if (r.t !== k && fix(k) !== k && r.t === fix(k)) return { msg: `自動改成 ${r.t}${r.p ? '（🌏 專有名詞）' : ''}`, btns: [{ label: `不對，用小寫 ${k}`, t: k, p: 0 }] };
    if (d && d.x && d.x.k === k) return known(w) || r.t !== k ? { msg: `會存成 ${r.t}`, btns: [{ label: known(w) ? `改回 ${fix(k)}` : `改回小寫 ${k}`, t: known(w) ? fix(k) : k, p: known(w) && isName(w) ? 1 : 0 }] } : null;
    const c = /^[A-Z][a-z'’-]+$/.test(w) ? w : (heard && heard.toLowerCase() === k && heard !== k ? heard : '');
    return c && !(d && d.pu && d.p) ? { msg: `會存成小寫 ${r.t}`, btns: [{ label: `這是名字，存成 ${c}`, t: c, p: 1 }] } : null;
  };
  return { fix, isName, amb, resolve, ask };
})();
if (typeof module !== 'undefined') module.exports = PN;
