/* audio.js — 共用音檔模組（Daily 與考題區都載入）：按鈕回饋 spkBtn、音檔索引 AU／auLoad、複製 auCopy
   audio/index.json 由 scan_audio_更新音檔索引.py 產生，開頁時讀一次。考題區專用的播放函式在 exam/exam_audio.js。 */
/* 按鈕回饋：點 🔊 時按鈕脈動，直到播完／失敗（要在點擊事件同步呼叫；回傳「結束脈動」的函式） */
function spkBtn() {
  const ev = window.event, b = ev && ev.target && ev.target.closest ? ev.target.closest('button') : null;
  if (!b) return () => {};
  b.classList.add('spk-on'); let off = false;
  const done = () => { if (!off) { off = true; b.classList.remove('spk-on'); } };
  setTimeout(done, 30000); return done;
}
const AU = { idx: null, el: null, bad: {}, noLet: false, rate: 1, speed: 1 };
async function auLoad() { try { const r = await fetch('audio/index.json', { cache: 'no-cache' }); if (r.ok) AU.idx = await r.json(); } catch (e) {} }
function auCopy(t) {
  const b = typeof event !== 'undefined' && event && event.target, o = b && b.textContent, done = () => { if (b) { b.textContent = '✓'; setTimeout(() => { b.textContent = o; }, 1000); } };
  const fb = () => { const ta = document.createElement('textarea'); ta.value = t; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) {} ta.remove(); done(); };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(done, fb); else fb();
}
