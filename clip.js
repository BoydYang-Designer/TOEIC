/* clip.js — 單字的「文章那一句」：句子和文章裡的某一句完全相同時，直接播文章 mp3 的那一段（daily.html、practice.html 共用）
   資料：audio/daily/clips.json → { v, items: { 句子識別碼（dnSentId）: [文章id, timing 第幾段, start, end, 播放起點, 播放終點] } }
   收全部文章裡對時正常、前後有停頓的句子（不管有沒有自錄 mp3）；不在清單裡的照舊播 audio/daily/vocab/ 的句子 mp3，也沒有就用機器發音。
   播放前會核對文章目前的文字和對時：文稿改過或重新對時過就不用這份資料，自動改播句子 mp3。
   播單句不經過文章播放器，所以不會算進「整篇聽過幾次」。
   緊急關閉：把 CLIP_ON 改成 false，全部恢復播原本的句子 mp3。
   載入順序：projects.js／audio.js → clip.js → notes.js；dnSentId 在 notes.js 和 practice.html 各有一份（執行時才用）。 */
const CLIP_ON = true;
const CLIP = { items: null };
if (CLIP_ON) fetch('audio/daily/clips.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(j => { if (j && j.items) CLIP.items = j.items; }).catch(() => {});
function clipOf(text, find, src) { // find(文章id) → 文章；src(文章) → mp3 網址。回傳 { url, s, e, id, i }，不能用時回 null
  if (!CLIP.items || !text) return null;
  const id = dnSentId(text), c = CLIP.items[id]; if (!c) return null;
  const x = find(c[0]), t = x && x.timing && x.timing[c[1]];
  if (!t || t.start !== c[2] || t.end !== c[3] || dnSentId(String(x.passage || '').slice(t.from, t.to)) !== id) return null;
  return { url: src(x), s: c[4], e: c[5], id: c[0], i: c[1], cut: clipLab(text, t) };
}
/* 句子開頭的說話者名稱（Traveler:、Sales Representative:）有幾個字元：文章 mp3 沒有念出來，詳解顯示時去掉。
   只認「每個字都是大寫開頭、最多三個字」而且對時的第一個字在冒號後面的；To／Subject 等信件標頭、句子裡本來的冒號都不動。 */
function clipLab(text, t) {
  const m = /^([A-Z][A-Za-z'’]*\.?(?: [A-Z][a-z'’]+\.?){0,2}):\s+/.exec(text), w = t.words && t.words[0];
  if (!m || !w || m[1] === m[1].toUpperCase() && m[1].length > 1 || /^(?:To|From|Subject|Date|Cc|Bcc|Re|Fwd|Note|Notice|Attention|Memo|Reminder|Brief)\b/i.test(m[1])) return 0;
  return w[0] >= t.from + m[0].length ? m[0].length : 0;
}
function clipAudio(c) { // 只播這一段的 <audio>：先靜音，跳到起點才出聲，到終點就暫停。_clip 給 pron.js 用（手機改走 Web Audio 時也只播這一段）
  const a = new Audio(c.url); let iv = 0;
  a._clip = { s: c.s, e: c.e }; a.muted = true;
  const on = () => { a.muted = false; };
  a.addEventListener('loadedmetadata', () => {
    if (c.s < 0.05) { on(); return; }
    a.addEventListener('seeked', on, { once: true });
    try { a.currentTime = c.s; } catch (e) { on(); }
  }, { once: true });
  a.addEventListener('playing', () => { clearInterval(iv); iv = setInterval(() => { if (a.paused) { clearInterval(iv); return; } if (!a.muted && a.currentTime >= c.e) { clearInterval(iv); a.pause(); } }, 20); });
  return a;
}
