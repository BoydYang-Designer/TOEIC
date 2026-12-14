/* tw-check.js — 提醒「有新的 Tailwind 樣式還沒編譯」
   原理：網頁顯示後，檢查畫面上每個元素用到的 Tailwind 樣式名稱，tailwind.css 裡有沒有。
   有缺就在畫面上方跳出黃色提醒（列出缺哪些）→ 到電腦按 build-css.bat，再上傳 tailwind.css。
   只會檢查「長得像 Tailwind」的名稱，自己取的名稱（mk、pr-badge、sk-hd…）不會誤報。
   關閉：localStorage.setItem('twcheck','off')；重新開啟：localStorage.removeItem('twcheck') */
(function () {
  try { if (localStorage.getItem('twcheck') === 'off') return; } catch (e) {}
  var V = '(?:sm|md|lg|xl|2xl|dark|hover|focus|active|disabled|group-hover|first|last|odd|even|placeholder|print|focus-within|focus-visible)';
  var COLOR = '(?:bg|text|border|ring|fill|stroke|from|to|via|divide|outline|decoration|accent|caret|placeholder|border-[tblrxy])';
  var RULES = [
    new RegExp('^' + V + ':'),                                                   // md:… dark:… hover:…
    /^!?-?[a-z][a-z0-9-]*-\[[^\]]+\]/,                                          // bottom-[4.5rem]
    new RegExp('^' + COLOR + '-(?:[a-z]+-\\d{2,3}(?:\\/\\d+)?|white|black|transparent|current)$'), // bg-red-500
    /^-?(?:p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|w|h|min-w|min-h|max-w|max-h|gap|gap-x|gap-y|space-x|space-y|inset|inset-x|inset-y|top|bottom|left|right|z|basis|size)-(?:\d+(?:\.\d+)?|px|full|screen|auto|\d+\/\d+)$/,
    /^text-(?:xs|sm|base|lg|[2-9]?xl|left|center|right|justify)$/,
    /^font-(?:thin|light|normal|medium|semibold|bold|extrabold|black|mono|sans|serif)$/,
    /^(?:rounded|shadow)(?:-(?:none|sm|md|lg|xl|2xl|3xl|full|inner|t|b|l|r))?$/,
    /^border(?:-(?:[0-9]|dashed|dotted|none|[tblrxy](?:-\d)?))?$/,
    /^(?:flex|grid)-(?:1|auto|none|col|row|wrap|nowrap|shrink-0|grow|grow-0|cols-\d+)$/,
    /^(?:items|justify|self|content|place-items)-(?:start|end|center|between|around|evenly|stretch|baseline)$/,
    /^(?:leading|tracking)-(?:none|tight|snug|normal|relaxed|loose|wide|wider|widest|\d+)$/,
    /^(?:opacity|duration|delay|scale|rotate)-\d+$/,
    /^(?:hidden|block|inline|inline-block|inline-flex|flex|grid|fixed|absolute|relative|sticky|static|truncate|italic|underline|uppercase|lowercase|capitalize|shrink-0|grow|cursor-pointer|select-none|overflow-(?:hidden|auto|x-auto|y-auto)|whitespace-(?:nowrap|pre-line|pre-wrap)|break-words|transition|list-none|resize-none)$/
  ];
  var looksTw = function (t) { return RULES.some(function (r) { return r.test(t); }); };
  var seen = {}, dismissed = false, timer = 0;
  var known = function () {
    var set = {}, walk = function (rules) {
      for (var i = 0; i < rules.length; i++) {
        var r = rules[i];
        if (r.selectorText) { var m = r.selectorText.match(/\.(?:\\.|[\w-])+/g) || []; for (var j = 0; j < m.length; j++) set[m[j].slice(1).replace(/\\/g, '')] = 1; }
        if (r.cssRules) walk(r.cssRules);
      }
    };
    for (var s = 0; s < document.styleSheets.length; s++) { try { walk(document.styleSheets[s].cssRules); } catch (e) { /* 跨網域樣式表讀不到：略過 */ } }
    return set;
  };
  function check() {
    timer = 0; if (dismissed || !document.body) return;
    var K = known(), miss = {}, n = 0, els = document.body.querySelectorAll('[class]');
    if (!Object.keys(K).length) return; // 樣式表還沒載入／讀不到：不誤報
    for (var i = 0; i < els.length; i++) {
      if (els[i].closest && els[i].closest('#tw-warn')) continue;
      var c = els[i].classList;
      for (var j = 0; j < c.length; j++) { var t = c[j]; if (!K[t] && !miss[t] && looksTw(t)) { miss[t] = 1; n++; } }
    }
    if (!n) return;
    var list = Object.keys(miss), key = list.join(' ');
    if (seen[key]) return; seen[key] = 1;
    var b = document.getElementById('tw-warn');
    if (!b) { b = document.createElement('div'); b.id = 'tw-warn'; b.style.cssText = 'position:fixed;left:8px;right:8px;top:calc(env(safe-area-inset-top,0px) + 8px);z-index:99998;background:#fef3c7;color:#78350f;border:1px solid #f59e0b;border-radius:10px;padding:8px 10px;font:13px/1.4 system-ui,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.25)'; document.body.appendChild(b); }
    var esc = function (s) { return s.replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); };
    b.innerHTML = '<div style="display:flex;gap:8px;align-items:flex-start"><div style="flex:1;min-width:0"><b>⚠ 有 ' + list.length + ' 個樣式還沒編譯</b>：請在電腦按 <b>build-css.bat</b>，再上傳 <b>tailwind.css</b>。<div style="margin-top:4px;font:11px/1.4 monospace;word-break:break-all;opacity:.85">' + esc(list.slice(0, 12).join('  ')) + (list.length > 12 ? ' …' : '') + '</div></div><button type="button" style="flex:none;font-size:18px;line-height:1;padding:2px 6px;background:none;border:0;color:inherit" aria-label="關閉" onclick="document.getElementById(\'tw-warn\').remove();window.__twOff=1">×</button></div>';
  }
  var later = function () { if (window.__twOff) { dismissed = true; return; } if (!timer) timer = setTimeout(check, 1200); };
  if (window.MutationObserver) new MutationObserver(later).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  window.addEventListener('load', later); later();
})();
