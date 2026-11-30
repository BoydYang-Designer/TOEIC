#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
patch_notes_ctx.py —— 詳解頁「在文章裡」：這個字不在文章裡時，就不要顯示（不再硬湊一句或只顯示字本身）
用法：放在 notes.js 同一資料夾，執行  python patch_notes_ctx.py   （或 python patch_notes_ctx.py 路徑\\notes.js）
安全：先備份成 notes.js.ctx.bak；任何一處找不到或不只一處就整個不修改；修補過會直接提示。
"""
import re, sys, shutil
from pathlib import Path
path = Path(sys.argv[1] if len(sys.argv) > 1 else "notes.js")
raw = path.read_bytes().decode("utf-8"); crlf = "\r\n" in raw; s = raw.replace("\r\n", "\n")
if "function dnInPassage" in s:
    print("notes.js 已經修補過了，不需要再執行。"); sys.exit(0)
def fail(m): print("✗ " + m + "\n  notes.js 沒有被修改。請把這段訊息貼給我。"); sys.exit(1)

NEW = r'''/* 這個字在這篇文章「原文」裡的位置；找不到（-1）＝這個字其實不在這篇文章裡。單字容許字尾變化（submit → submitted），片語須完整出現。 */
function dnInPassage(x, text) {
  const p = String((x && x.passage) || ''), t = String(text || '').trim(); if (!p || !t) return -1;
  if (/\s/.test(t)) return p.toLowerCase().indexOf(t.toLowerCase());
  const mm = new RegExp('\\b' + t.replace(/e$/i, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[a-z]*', 'i').exec(p);
  return mm ? mm.index : -1;
}
const dnMkInArt = q => { const a = dnArt(q.qid); return !!a && q.src !== 'detail' && dnInPassage(a, q.text) >= 0; }; // 這筆入庫真的是從那篇文章選出來的
function dnFullCtx(x, text, m, T) {
  if (T === 'sentence') return m && m.ctx ? dnCleanUi(m.ctx) : (m && m.ctx);
  // 所在句一律從「這篇文章的原文」找：字不在文章裡就回傳空字串（從詳解頁入庫的字，存的 ctx 只是字本身或別處的例句，不能當成文章裡的句子）
  const p = String(x.passage || ''), lt = String(text).toLowerCase(), i0 = dnInPassage(x, text);
  if (i0 < 0) return '';
  const i = m && m.to > m.from && p.toLowerCase().slice(m.from, m.to) === lt ? m.from : i0;
  let full = dnCtxOf(p, i, i + String(text).length, text);
  if (full.length <= String(text).length) { // 切句函式沒有切到（回傳的只有字本身）→ 自己用標點切出這一句
    const a = Math.max(p.lastIndexOf('.', i - 1), p.lastIndexOf('?', i - 1), p.lastIndexOf('!', i - 1), p.lastIndexOf('\n', i - 1)) + 1, r = /[.!?]+(?=\s|$)|\n/.exec(p.slice(i)), b = r ? i + r.index + (r[0] === '\n' ? 0 : r[0].length) : p.length;
    full = p.slice(a, b).trim() || full;
  }
  return full;
}
'''
pat = re.compile(r"^function dnFullCtx\(x, text, m, T\) \{.*?^\}\n", re.S | re.M)
if len(pat.findall(s)) != 1: fail("找不到 function dnFullCtx（或不只一個）")
s = pat.sub(lambda m: NEW, s, count=1)

old = "q.qid !== owner && !done.has("
if s.count(old) != 1: fail("找不到「其他文章的用法」那一行的 q.qid !== owner")
s = s.replace(old, "q.qid !== owner && dnMkInArt(q) && !done.has(")

shutil.copyfile(path, str(path) + ".ctx.bak")
path.write_bytes((s.replace("\n", "\r\n") if crlf else s).encode("utf-8"))
print("✔ 完成。已備份為 " + str(path) + ".ctx.bak\n  網頁按 Ctrl+F5。")
