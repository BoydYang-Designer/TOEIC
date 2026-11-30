#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
patch_notes.py —— 修補 notes.js 的「🔧 音檔修復」面板
  1. 新增「複製缺的檔名」按鈕（貼到 auto-speech.py 的「只補單字詳解」欄位就能只補這些缺檔）
  2. 孤兒檔判斷改良：補上 _se／_dx／_hp／_hs 與追加例句（_p1x2…），並在每個孤兒檔下方顯示「判斷理由」
用法：把本檔放在 notes.js 同一資料夾，執行  python patch_notes.py   （或 python patch_notes.py 路徑\\notes.js）
安全：先備份成 notes.js.bak；任何一處找不到、或找到不只一處，就整個不修改。已修補過會直接提示並結束。
"""
import re, sys, shutil
from pathlib import Path

path = Path(sys.argv[1] if len(sys.argv) > 1 else "notes.js")
raw = path.read_bytes().decode("utf-8")
crlf = "\r\n" in raw
s = raw.replace("\r\n", "\n")

if "DN_AU_RE" in s:
    print("notes.js 已經修補過了，不需要再執行。")
    sys.exit(0)

def fail(msg):
    print("✗ " + msg + "\n  notes.js 沒有被修改。請把這段訊息貼給我。")
    sys.exit(1)

# ---------- 1) 孤兒檔：整個 dnAuOrphans 換成新版（含理由）----------
NEW_ORPH = r'''/* 孤兒檔判斷（與 auto-speech.py 的檔名規則一致）：檔名＝{單字slug}_{後綴}{第幾筆}[x{第幾句}].mp3
   後綴對應的詳解欄位見 DN_AU_FLD；「共用庫」那幾類現在放 words/，舊的 vocab/ 檔不會再被播放。 */
const DN_AU_RE = /^(.*?)_(lm|en|cp|cf|cw|c|fx|f|mx|m|dx|d|pw|pr|p|sw|se|sm|sx|s|kw|hp|hs|e)(\d*)(?:x(\d+))?\.mp3$/;
const DN_AU_FLD = { p: 'pos_uses', pw: 'pos_uses', hp: 'pos_uses', s: 'senses', sw: 'senses', se: 'senses', hs: 'senses', c: 'collocations', cp: 'collocations', cf: 'confusable', cw: 'confusable', f: 'forms', fx: 'forms', m: 'family', mx: 'family', d: 'derived', dx: 'derived', sm: 'similar', sx: 'similar', kw: 'key_words', pr: 'paraphrase', e: 'examples' };
const DN_AU_SHARED = new Set(['lm', 'pw', 'sw', 'cp', 'cw', 'f', 'm', 'd', 'sm', 'kw']); // 現在走共用庫 words/
function dnAuWhy(m, e) { // 為什麼判成孤兒（給人核對用）
  const sfx = m[2], k = +m[3] || 0, j = +m[4] || 0, lab = dnAuLabel('_' + sfx + (m[3] || '') + (m[4] ? 'x' + m[4] : ''));
  if (DN_AU_SHARED.has(sfx)) return `【${lab}】舊格式：這類單字發音現在放共用庫 words/，vocab/ 的這個檔不會再被播放`;
  if (sfx === 'hp' || sfx === 'hs') return `【${lab}】這個字目前不是「同字不同音」，不需要專屬念法檔`;
  if (sfx === 'en') return `【${lab}】詳解目前沒有這句英文解說（en${m[3] ? m[3] : ''}）`;
  const fld = DN_AU_FLD[sfx], arr = dnArr(e[fld]);
  if (!k) return `【${lab}】檔名沒有編號，無法對應到詳解的 ${fld}`;
  if (k > arr.length) return `【${lab}】詳解的 ${fld} 現在只有 ${arr.length} 筆，第 ${k} 筆已不存在`;
  if (j) { const n = dnArr(arr[k - 1] && arr[k - 1].extra_examples).length; return `【${lab}】${fld} 第 ${k} 筆底下的追加例句現在只有 ${n} 句，第 ${j} 句已不存在`; }
  return `【${lab}】${fld} 第 ${k} 筆還在，但它現在沒有要念的文字（例如例句被刪掉了）`;
}
function dnAuOrphans(slots) { // 這個字名下、檔名像 {單字slug}_xx 的 mp3，但目前詳解沒有任何 🔊 會用到它；回傳 [{ name, why }]
  const D = dnDetailData(); if (!D || !VA.files) return [];
  const bases = new Set([dnSlug(D.e.at || D.e.text), dnSlug(D.e.text)]), used = new Set(slots.map(r => r.name)), out = [];
  VA.files.forEach(f => { const m = DN_AU_RE.exec(f); if (m && bases.has(m[1]) && !used.has(f)) out.push({ name: f, why: dnAuWhy(m, D.e) }); });
  return out.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}
'''
pat = re.compile(r"^function dnAuOrphans\(slots\) \{.*?^\}\n", re.S | re.M)
ms = pat.findall(s)
if len(ms) != 1: fail("找不到 function dnAuOrphans（或不只一個）")
s = pat.sub(lambda m: NEW_ORPH, s, count=1)

# ---------- 2) dnOpenAudioFix 裡處理孤兒的那一行 ----------
pat = re.compile(r"^  for \(const f of orph\) \{.*$", re.M)
if len(pat.findall(s)) != 1: fail("找不到 dnOpenAudioFix 裡的 for (const f of orph) 那一行")
s = pat.sub(lambda m: "  for (const o of orph) { o.dir = 'audio/daily/vocab/'; Object.assign(o, await dnAuMeta(o)); const rec = log && log[o.dir + o.name]; if (rec) o.rec = rec.date || ''; }", s, count=1)

# ---------- 3) dnAuRender 的孤兒清單：加上理由 ----------
NEW_ORows = r"""  const orows = A.orph.map(r => `<li class="flex flex-wrap items-center gap-2"><input type="checkbox" class="dn-au-ok" data-n="${esc(r.name)}"><code class="text-xs">${esc(r.dir + r.name)}</code>${dnAuCpBtn(r.name)}<span class="text-xs text-slate-500">${r.rec ? '錄 ' + esc(r.rec) : r.mtime ? '改 ' + fm(r.mtime) : ''} ${kb(r.size)}</span><button onclick="dnAuPlayFile('${esc(r.dir + r.name)}')" class="${dnSm}">▶</button><span class="basis-full text-[0.6875rem] text-amber-700 dark:text-amber-300">判斷理由：${esc(r.why || '')}</span></li>`).join('');"""
pat = re.compile(r"^  const orows = .*$", re.M)
if len(pat.findall(s)) != 1: fail("找不到 dnAuRender 裡的 const orows 那一行")
s = pat.sub(lambda m: NEW_ORows, s, count=1)

# ---------- 4) 工具列：加「複製缺的檔名」按鈕 ----------
old = """<button onclick="dnAuCopy('del')" class="${dnSm}">複製刪除指令（勾選）</button>"""
if s.count(old) != 1: fail("找不到工具列的「複製刪除指令（勾選）」按鈕")
s = s.replace(old, old + """<button onclick="dnAuCopyMissing()" class="${dnSm}" title="貼到 auto-speech.py 的「只補單字詳解」欄位，只補這些缺檔">複製缺的檔名${miss ? '（' + miss + '）' : ''}</button>""")

# ---------- 5) 新函式 dnAuCopyMissing ----------
NEW_FN = r'''function dnAuCopyMissing() { // 複製「現在詳解頁上缺 mp3」的檔名（逗號分隔）：貼到 auto-speech.py 的「只補單字詳解」→「勾選並開始」，或命令列 w:檔名
  const A = DN.au; if (!A) return;
  const ns = [...new Set(A.slots.filter(r => !r.has).map(r => r.name))];
  if (!ns.length) { dnToast('沒有缺檔 ✔'); return; }
  const txt = ns.join(', ');
  (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => dnToast(`已複製 ${ns.length} 個缺檔名，貼到 auto-speech.py 的「只補單字詳解」`), () => { dnDownload('missing-mp3.txt', txt, 'text/plain'); dnToast('已下載 missing-mp3.txt'); });
}
'''
anchor = "function dnGoExtra(el) {"
if s.count(anchor) != 1: fail("找不到 function dnGoExtra（插入新函式的位置）")
s = s.replace(anchor, NEW_FN + anchor)

shutil.copyfile(path, str(path) + ".bak")
out = s.replace("\n", "\r\n") if crlf else s
path.write_bytes(out.encode("utf-8"))
print("✔ 完成。已備份為 " + str(path) + ".bak")
print("  接著：網頁按 Ctrl+F5，開詳解頁 → 🔧 音檔修復，就會看到「複製缺的檔名」與孤兒檔的判斷理由。")
