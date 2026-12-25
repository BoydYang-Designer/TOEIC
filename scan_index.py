# -*- coding: utf-8 -*-
"""scan_index.py — 專案掃描器：挑要改的範圍，產生一份給 AI 看的 Markdown 文件（只讀，不會改動你的任何檔案）。

用法（放在專案根目錄，與 index.html 同層）：
  python scan_index.py                    互動選單：選範圍 → 選詳細程度 → 寫任務說明 → 產生 scan_output/*.md
  python scan_index.py daily              直接掃 daily（可多個：daily part7 index）
  python scan_index.py daily --full       這些範圍的程式碼全部完整輸出
  python scan_index.py --file daily.js:1200-1300     只要某檔的某幾行（可重複 --file，不加行數＝整個檔）
  python scan_index.py --grep "w\\d+d8"    全專案文字檔搜尋（正規表示式），列出命中的行
  python scan_index.py --grep "day" --in json_merge.py,notes.js   只搜指定檔案（逗號分隔，每檔最多 400 行）
  python scan_index.py --rel              只看「腳本 ↔ 資料檔」關聯表（所有根目錄的 .py）
  python scan_index.py --list             列出所有範圍名稱
  python scan_index.py --maint            維護總檢查：列出每篇文章缺什麼（mp3／timing），並告訴你下一步做什麼（直接印在畫面上）
  python scan_index.py --quiz             單字練習出題資料盤點：詳解各欄位（forms／derived／family／collocations／confusable／similar／senses／paraphrase…）有多少字有資料、各種新題型能出幾題、欄位實際長相 → scan_output/quiz_*.md
  python scan_index.py --audio            單字練習音檔檢查：practice.html 會找的 mp3（例句 vocab/、單字 words/）有沒有、index.json 有沒有登記、缺哪些 → scan_output/audio_*.md
  python scan_index.py --ls audio/daily/vocab audio/daily/words   資料夾「完整檔名清單」（檔名＋大小＋修改時間，不截斷）→ scan_output/ls_*.md
  python scan_index.py --diag w2d8-1      單篇診斷：mp3 長度、timing 涵蓋範圍、漏掉的句子、原因與處理方式 → scan_output/diag_*.md（可多篇：--diag w2d8-1,w1d3）

【連續模式】不會跑一次就關閉：每個指令跑完會回到「下一個 >」提示，可以一直貼指令，直到輸入 q 才結束。
  - 一次貼多個指令：用 && 隔開，例如  --ls audio/daily/vocab && --audio && --maint
  - 提示列可貼完整指令（python scan_index.py … 或只貼 --xxx …）、範圍名稱（daily part7）、m（維護診斷）、
    直接按 Enter＝顯示完整選單、q＝離開。每個指令各自產生一份 scan_output/*.md。

輸出：scan_output/scan_<範圍>_<時間>.md → 整份貼給 AI，或直接上傳。
安全：金鑰／token／密碼樣式的字串會自動換成 ***REDACTED***；SKIP 清單內的檔案完全不讀。
      請把 scan_output/ 加進 .gitignore，避免被推上 GitHub。

【給 AI：怎麼更新這支腳本】
  只需要編輯下面「MODULES」區塊（範圍定義）與 SKIP／REDACT。新增範圍＝在 MODULES 加一項：
    '名稱': {'title': '說明', 'files': ['檔名或 *.glob', ...], 'dirs': ['只列檔名的資料夾', ...]}
  不要改其他邏輯，除非使用者要求。改完請整份回傳 scan_index.py。
"""
import os, re, sys, glob, json, time, fnmatch, ast

try:
    sys.stdout.reconfigure(encoding='utf-8')
except Exception:
    pass

# >>> MODULES（AI 可改這一段）>>>
MODULES = {
    'index': {'title': '首頁 index.html、維護總覽、專案地圖',
              'files': ['index.html', 'map.html', 'map.js', 'style.css', 'cloud-sync.js', 'site_files.json', 'index.json', 'trash-index.json'],
              'dirs': []},
    'daily': {'title': 'Daily practice（daily.html、js、daily.json）＋維護腳本（合併／對時／Trash／Scan／語音）',
              'files': ['daily.html', 'daily.js', 'daily.json', 'cloud-sync.js', 'audio.js', 'timing.js', 'speak.js', 'notes.js',
                        'newwords.js', 'tsl.js', 'pron.js', 'style.css', 'json_merge.py', 'daily_timestamps.py', 'daily_trash.py',
                        'daily_trash.bat', 'Scan總表與音檔.py', 'auto-speech.py', 'audio/index.json', 'vocab.html', 'vocab_index.json'],
              'dirs': ['audio/daily', '_trash']},
    'tools': {'title': '所有 .py／.bat 工具腳本', 'files': ['*.py', '*.bat'], 'dirs': []},
    'docs': {'title': '說明文件', 'files': ['*.md'], 'dirs': []},
    'tsl': {'title': 'TSL 總表與詳解（無文章單字詳解功能用：vocab.html、daily.js、notes.js、合併與掃描腳本）',
            'files': ['vocab.html', 'daily.js', 'notes.js', 'tsl.js', 'daily.html', 'cloud-sync.js', 'json_merge.py',
                      'Scan總表與音檔.py', 'vocab_index.json', 'tsl_extra.json'],
            'dirs': []},
    'practice': {'title': '單字練習與測驗（整合 TSL 總表／入庫單字／新單字；用詳解欄位出題：閃卡間隔複習、例句克漏字、詞性變化 forms/derived、搭配詞 collocations、易混字 confusable、聽寫、🎤 口說）',
                 'files': ['practice*.html', 'practice*.js', 'practice*.json', 'practice*.md',   # 練習頁；檔案還沒建立時這幾項不會出現
                           'daily.json', 'tsl.js', 'newwords.js', 'vocab_index.json', 'tsl_extra.json',   # 題庫來源：入庫詳解／TSL 字表／新單字／索引
                           'daily.js', 'notes.js', 'speak.js', 'pron.js', 'cloud-sync.js', 'style.css',   # 入庫 marks、口說評分、同步、樣式
                           'vocab.html', 'index.html', 'Scan總表與音檔.py', 'json_merge.py',
                           'audio/daily/vocab/index.json', 'audio/daily/words/index.json'],   # 音檔清單（practice 靠它判斷有沒有 mp3）
                 'dirs': ['audio/daily/vocab', 'audio/daily/words']},
}
for _n in range(1, 8):   # part1 … part7：同樣的檔案結構
    MODULES['part%d' % _n] = {'title': 'Part %d（part%d.html／.js／.json＋音檔清單）' % (_n, _n),
                              'files': ['exam/part%d.html' % _n, 'exam/part%d.js' % _n, 'part%d.json' % _n, 'style.css', 'PART_UI_GUIDE.md'],
                              'dirs': ['audio/p%d' % _n]}
# <<< MODULES <<<

SKIP = ['azure-usage.json', 'voices-log.json', '.env', '*.pdf', '*.mp3', '*.jpg', '*.png', '*.zip']   # 完全不讀（含敏感或太大／二進位）
SKIP_DIRS = {'.git', '.vscode', 'node_modules', '__pycache__', 'scan_output', 'backup', 'merged', 'images', '_trash'}
REDACT = [  # (樣式, 取代成)
    (re.compile(r'''(?i)((?:api[_-]?key|secret|token|password|passwd|subscription[_-]?key|private[_-]?key|authorization)["']?\s*[:=]\s*["'])[^"'\n]{8,}(["'])'''), r'\1***REDACTED***\2'),
    (re.compile(r'AIza[0-9A-Za-z_\-]{30,}'), '***REDACTED***'),
    (re.compile(r'\b[0-9a-f]{32,}\b'), '***REDACTED***'),
]
FULL_KB = 40        # 「骨架」模式：小於這個大小的檔案仍完整輸出；更大的只列骨架
MAX_LINE = 600      # 單行太長（如單字總表）只留前面
ROOT = os.path.dirname(os.path.abspath(__file__))
if '--root' in sys.argv:
    ROOT = os.path.abspath(sys.argv[sys.argv.index('--root') + 1])


def rel(p):
    return os.path.relpath(p, ROOT).replace('\\', '/')


def skipped(p):
    r = rel(p)
    return any(fnmatch.fnmatch(os.path.basename(r), s) or fnmatch.fnmatch(r, s) for s in SKIP)


def read(p):
    try:
        with open(p, encoding='utf-8-sig', errors='replace') as f:
            t = f.read()
    except Exception as e:
        return '(讀取失敗：%s)' % e
    for rx, sub in REDACT:
        t = rx.sub(sub, t)
    return t


def cap(line):
    return line if len(line) <= MAX_LINE else line[:MAX_LINE] + ' …（此行共 %d 字，已截斷）' % len(line)


def fence(lang, body):
    return '```%s\n%s\n```' % (lang, body.rstrip('\n'))


LANG = {'.js': 'js', '.py': 'python', '.html': 'html', '.css': 'css', '.json': 'json', '.md': 'markdown', '.bat': 'bat'}
OUTLINE_RX = {
    '.js': re.compile(r'^\s{0,2}(?:async\s+)?function\s+\w+|^(?:const|let|var)\s+\w+\s*=|^/\*\s*=+'),
    '.py': re.compile(r'^(?:def|class)\s+\w+|^[A-Z_][A-Z0-9_]*\s*=|^\s{4}def\s+\w+|^#\s*[─=]{3,}'),
    '.html': re.compile(r'<script|<link|<title|<main|<aside|<section id|id="[^"]+"'),
}


def py_outline(text):
    """Python 骨架：模組說明前幾行、頂層常數、class／def（含行號與說明第一行）。"""
    try:
        tree = ast.parse(text)
    except SyntaxError:
        return None
    first = lambda n: ((ast.get_docstring(n) or '').strip().split('\n') or [''])[0][:90]
    out = ['（骨架：檔案共 %d 行；列出模組說明、常數、class／def 與其說明第一行）' % (text.count('\n') + 1)]
    md = (ast.get_docstring(tree) or '').strip().split('\n')[:6]
    if md and md[0]:
        out += ['模組說明：'] + ['  ' + cap(x) for x in md]
    for n in tree.body:
        if isinstance(n, ast.Assign) and all(isinstance(t, ast.Name) for t in n.targets):
            out.append('%5d  %s = …' % (n.lineno, ', '.join(t.id for t in n.targets)))
        elif isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)):
            out.append('%5d  def %s(%s)  %s' % (n.lineno, n.name, ', '.join(a.arg for a in n.args.args)[:60], first(n)))
        elif isinstance(n, ast.ClassDef):
            out.append('%5d  class %s  %s' % (n.lineno, n.name, first(n)))
            for m in n.body:
                if isinstance(m, (ast.FunctionDef, ast.AsyncFunctionDef)):
                    out.append('%5d    def %s(%s)  %s' % (m.lineno, m.name, ', '.join(a.arg for a in m.args.args)[:50], first(m)))
    return '\n'.join(out)


FILE_RX = re.compile(r'''["']([\w\u4e00-\u9fff./\-]*\.(?:json|js|html|css|mp3|py|bat|md|txt))["']''')
DIR_RX = re.compile(r'''["'](_trash|backup|merged|audio(?:/[\w\-]+)?|images)/?["']''')


def py_relations(paths):
    """腳本 ↔ 檔案關聯：每支 py 的程式碼字串裡出現的檔名／資料夾，以及它 import 或載入了哪支 py（靜態掃描，供參考）。"""
    rows = []
    for p in paths:
        text = read(p)
        refs = sorted({m for m in FILE_RX.findall(text) if not m.startswith('.') and len(m) < 60})
        dirs = sorted(set(DIR_RX.findall(text)))
        mods = set(re.findall(r'^\s*(?:import|from)\s+([A-Za-z_]\w*)', text, re.M)) | set(re.findall(r'''["']([\w\u4e00-\u9fff\-]+\.py)["']''', text))
        local = sorted(m for m in mods if os.path.isfile(os.path.join(ROOT, m if m.endswith('.py') else m + '.py')))
        mark = lambda f: f if os.path.exists(os.path.join(ROOT, f)) or any(c in f for c in '%{*') else f + '（不存在）'
        rows.append('%s\n  檔案：%s\n  資料夾：%s\n  用到的腳本：%s' % (rel(p), '、'.join(mark(f) for f in refs) or '—', '、'.join(dirs) or '—', '、'.join(local) or '—'))
    return '\n\n'.join(rows)


def outline(text, ext):
    if ext == '.py':
        o = py_outline(text)
        if o:
            return o
    lines = text.split('\n')
    rx = OUTLINE_RX.get(ext)
    out = ['（骨架：檔案共 %d 行；只列開頭與定義行，要看內容請用 --file 檔名:起-迄）' % len(lines), '']
    out += ['%5d  %s' % (i + 1, cap(l)) for i, l in enumerate(lines[:12])]
    if rx:
        out.append('  ……')
        out += ['%5d  %s' % (i + 1, cap(l[:160])) for i, l in enumerate(lines) if i >= 12 and rx.search(l)]
    return '\n'.join(out)


def json_summary(p, text):
    """大型資料 json：只列結構與每篇一行摘要，不輸出全文。"""
    try:
        d = json.loads(text)
    except Exception as e:
        return '（不是合法 json：%s）' % e
    out = []

    def shape(v, depth=0):
        if isinstance(v, dict):
            return '{%s}' % ', '.join('%s: %s' % (k, shape(x, depth + 1) if depth < 1 else type(x).__name__) for k, x in list(v.items())[:25])
        if isinstance(v, list):
            return 'list[%d]' % len(v)
        return type(v).__name__

    def one(x):
        keys = [k for k in ('id', 'week', 'day', 'tag', 'type', 'subtopic', 'project', 'title') if k in x]
        s = ' '.join('%s=%s' % (k, str(x[k])[:36]) for k in keys)
        lv = x.get('level')
        if isinstance(lv, dict) and 'score' in lv:
            s += ' score=%s' % lv['score']
        return s or ', '.join(list(x)[:8])
    items = d if isinstance(d, list) else d.get('items') if isinstance(d, dict) and isinstance(d.get('items'), list) else None
    out.append('結構：' + shape(d))
    if isinstance(d, dict) and '_spec' in d:
        out.append('_spec 頂層鍵：' + '、'.join(d['_spec'].keys()) if isinstance(d['_spec'], dict) else '_spec 存在')
    if items is not None:
        out.append('items：%d 筆' % len(items))
        if items and isinstance(items[0], dict):
            out.append('第一筆的欄位：' + '、'.join(items[0].keys()))
            out += ['  - ' + one(x) for x in items[:300] if isinstance(x, dict)]
    return '\n'.join(out)


def render_file(p, mode, lines=None):
    r, ext = rel(p), os.path.splitext(p)[1].lower()
    if skipped(p):
        return '### `%s`\n（在 SKIP 清單內，未讀取）\n' % r
    if not os.path.isfile(p):
        return '### `%s`\n（找不到）\n' % r
    size = os.path.getsize(p)
    text = read(p)
    head = '### `%s`（%.1f KB）' % (r, size / 1024)
    if lines:
        a, b = lines
        ls = text.split('\n')
        body = '\n'.join('%5d  %s' % (i + 1, cap(l)) for i, l in enumerate(ls) if a <= i + 1 <= b)
        return '%s　第 %d–%d 行\n%s\n' % (head, a, b, fence('', body))
    if ext == '.json' and mode != 'jsonfull' and size > 30 * 1024:
        return '%s　資料檔，只列結構與摘要（要全文請加 --json-full，或 --file）\n%s\n' % (head, fence('', json_summary(p, text)))
    if mode == 'full' or mode == 'jsonfull' or size <= FULL_KB * 1024:
        body = '\n'.join(cap(l) for l in text.split('\n'))
        return '%s\n%s\n' % (head, fence(LANG.get(ext, ''), body))
    return '%s\n%s\n' % (head, fence('', outline(text, ext)))


def expand(patterns):
    out = []
    for pat in patterns:
        hits = sorted(glob.glob(os.path.join(ROOT, pat))) if any(c in pat for c in '*?[') else [os.path.join(ROOT, pat)]
        for h in hits:
            if h not in out:
                out.append(h)
    return out


def dir_listing(d):
    p = os.path.join(ROOT, d)
    if not os.path.isdir(p):
        return '### 資料夾 `%s/`\n（不存在）\n' % d
    names = sorted(os.listdir(p))
    files = [n for n in names if os.path.isfile(os.path.join(p, n))]
    subs = [n for n in names if os.path.isdir(os.path.join(p, n))]
    body = []
    if len(files) > 150:
        body.append('檔案 %d 個（太多，只列前 40 個）：' % len(files))
        body += files[:40]
    else:
        body.append('檔案 %d 個：' % len(files))
        body += files
    for s in subs:
        n = sum(len(fs) for _, _, fs in os.walk(os.path.join(p, s)))
        body.append('[資料夾] %s/（內含 %d 個檔案）' % (s, n))
    return '### 資料夾 `%s/`（只列檔名）\n%s\n' % (d, fence('', '\n'.join(body)))


def tree():
    out = []
    for n in sorted(os.listdir(ROOT)):
        p = os.path.join(ROOT, n)
        if os.path.isdir(p):
            if n in SKIP_DIRS or n.startswith('.'):
                out.append('%s/  （%d 個檔案，不展開）' % (n, sum(len(fs) for _, _, fs in os.walk(p))))
            else:
                out.append('%s/  （%d 個檔案）' % (n, sum(len(fs) for _, _, fs in os.walk(p))))
        else:
            out.append('%s  (%.1f KB)' % (n, os.path.getsize(p) / 1024))
    return '\n'.join(out)


def grep(pattern, only=None):
    """only＝只搜這幾個檔（檔名清單）；指定檔案時每個檔最多列 400 行，否則 80 行。"""
    rx = re.compile(pattern, re.I)
    out, n = [], 0
    cap_n = 400 if only else 80
    for d, ds, fs in os.walk(ROOT):
        ds[:] = [x for x in ds if x not in SKIP_DIRS and not x.startswith('.')]
        for f in sorted(fs):
            p = os.path.join(d, f)
            if only and rel(p) not in only:
                continue
            if os.path.splitext(f)[1].lower() not in LANG or skipped(p) or os.path.getsize(p) > 3_000_000:
                continue
            hits = [(i + 1, l) for i, l in enumerate(read(p).split('\n')) if rx.search(l)]
            if hits:
                out.append('### `%s`（%d 行命中）' % (rel(p), len(hits)))
                out.append(fence('', '\n'.join('%5d  %s' % (i, cap(l[:240])) for i, l in hits[:cap_n])))
                n += len(hits)
    return '## 搜尋：`%s`　共 %d 行命中\n\n%s\n' % (pattern, n, '\n'.join(out) or '（沒有命中）')


def parse_file_arg(s):
    m = re.match(r'^(.*?):(\d+)-(\d+)$', s)
    return (m.group(1), (int(m.group(2)), int(m.group(3)))) if m else (s, None)


# ===== 維護診斷（--maint／--diag）：讀 daily.json、audio/daily/*.mp3，算出每篇缺什麼、該做什麼 =====
def _daily_items():
    p = os.path.join(ROOT, 'daily.json')
    try:
        with open(p, encoding='utf-8-sig') as f:
            d = json.load(f)
    except Exception as e:
        print('讀不到 daily.json：%s' % e)
        return []
    return d if isinstance(d, list) else (d.get('items') or [])


def _item_id(x):   # 與 daily.js 的 idOf 相同：day>=8 是 D8 專案文章 → w2d8-1、w2d8-2…
    day = x.get('day', 0)
    return 'w%sd%s' % (x.get('week'), '8-%d' % (day - 7) if day >= 8 else day)


def mp3_seconds(path):
    """mp3 長度（秒）。有裝 mutagen 就精確；否則讀第一個影格的位元率來估算。"""
    try:
        from mutagen.mp3 import MP3
        return float(MP3(path).info.length), '精確'
    except Exception:
        pass
    try:
        with open(path, 'rb') as f:
            b = f.read(300000)
        i = 0
        if b[:3] == b'ID3':
            i = 10 + ((b[6] & 127) << 21 | (b[7] & 127) << 14 | (b[8] & 127) << 7 | (b[9] & 127))
        br1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
        br2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
        while i + 4 < len(b):
            if b[i] == 0xFF and (b[i + 1] & 0xE0) == 0xE0:
                ver, layer, bi = (b[i + 1] >> 3) & 3, (b[i + 1] >> 1) & 3, (b[i + 2] >> 4) & 15
                if ver != 1 and layer == 1 and 0 < bi < 15:
                    kbps = (br1 if ver == 3 else br2)[bi]
                    return os.path.getsize(path) * 8.0 / (kbps * 1000), '估算（依檔案大小）'
            i += 1
    except Exception:
        pass
    return None, ''


def _sentences(p):
    return [(m.start(), m.end()) for m in re.finditer(r'\S[^\n]*?(?:[.!?]+["\'’”)]*(?=\s|$)|(?=\n)|$)', p)]


def analyze(x):
    """回傳這篇的檢查結果 dict；problems＝[(問題, 處理方式)]。"""
    iid, p = _item_id(x), str(x.get('passage') or '')
    tm = [s for s in (x.get('timing') or []) if isinstance(s, dict)]
    words = len(re.findall(r"[A-Za-z0-9'’]+", p))
    path = x.get('audio') or 'audio/daily/%s.mp3' % iid
    full = os.path.join(ROOT, path)
    has = os.path.isfile(full)
    dur, how = mp3_seconds(full) if has else (None, '')
    expect = words / 2.6          # 一般朗讀約 2.6 字／秒
    tend = max([float(s.get('end') or 0) for s in tm] or [0])
    unc = []
    for i, (a, b) in enumerate(_sentences(p), 1):
        cov = sum(max(0, min(b, int(s.get('to') or 0)) - max(a, int(s.get('from') or 0))) for s in tm)
        if cov < 0.5 * (b - a):
            unc.append((i, p[a:b]))
    pr = []
    if not has:
        pr.append(('沒有 mp3（找不到 %s）' % path, '把音檔命名成 %s.mp3，放進 audio/daily/，然後執行「Scan總表與音檔.py」' % iid))
    elif dur and dur < 0.6 * expect:
        pr.append(('mp3 可能不完整：只有 %.0f 秒，但 %d 字的文稿正常約需 %.0f 秒' % (dur, words, expect),
                   '重新產生這篇的 mp3（要包含完整全文），放回 audio/daily/ → 執行「Scan總表與音檔.py」→ 再重新對時'))
    if not tm:
        pr.append(('還沒有 timing（對時）', '執行 daily_timestamps.py 對時（用法見診斷檔最後附的腳本說明）'))
    elif unc and not (dur and dur < 0.6 * expect):   # mp3 本身不完整時，漏句只是結果，不重複列
        if dur and tend < 0.9 * dur:
            pr.append(('對時只對到 %.1f 秒，但 mp3 有 %.0f 秒；後面 %d 句沒對上（對時失敗）' % (tend, dur, len(unc)),
                       '重新對時：執行 daily_timestamps.py（用法見診斷檔最後附的腳本說明）'))
        else:
            pr.append(('有 %d 句沒被 timing 涵蓋，但對時已涵蓋整段音檔 → 文稿與 mp3 內容可能不一致（文稿改過但 mp3 沒重做？）' % len(unc),
                       '確認 mp3 念的是不是現在這份文稿；不一致就重新產生 mp3，再重新對時'))
    return dict(id=iid, x=x, p=p, tm=tm, words=words, path=path, has=has, dur=dur, how=how, expect=expect,
                tend=tend, unc=unc, problems=pr)


def _script_head(name, n=45):
    p = os.path.join(ROOT, name)
    if not os.path.isfile(p):
        return '### `%s`\n（找不到）\n' % name
    return '### `%s`（開頭 %d 行，內含用法說明）\n%s\n' % (name, n, fence('python', '\n'.join(read(p).split('\n')[:n])))


def do_maint():
    items = sorted(_daily_items(), key=lambda x: (x.get('week', 0), x.get('day', 0)))
    if not items:
        return
    rs = [analyze(x) for x in items]
    bad = [r for r in rs if r['problems']]
    lines = ['維護總檢查：共 %d 篇，完成 %d 篇，需要處理 %d 篇' % (len(rs), len(rs) - len(bad), len(bad)), '']
    for r in bad:
        lines.append('● %s　%s' % (r['id'], (r['x'].get('tag') or '')[:30]))
        for q, a in r['problems']:
            lines += ['    問題：' + q, '    做法：' + a]
        lines.append('    想看細節：python scan_index.py --diag %s' % r['id'])
        lines.append('')
    if not bad:
        lines.append('全部完成 ✔')
    out = '\n'.join(lines)
    print('\n' + out)
    od = os.path.join(ROOT, 'scan_output')
    os.makedirs(od, exist_ok=True)
    name = 'maint_%s.md' % time.strftime('%Y%m%d_%H%M%S')
    with open(os.path.join(od, name), 'w', encoding='utf-8') as f:
        f.write('# 維護總檢查\n\n' + fence('', out) + '\n')
    print('已存：scan_output/%s（要我協助就把這份貼給我）' % name)


def do_diag(ids):
    items = {_item_id(x): x for x in _daily_items()}
    parts = ['# 單篇診斷：%s' % ', '.join(ids), '產生時間：%s' % time.strftime('%Y-%m-%d %H:%M:%S')]
    for i in ids:
        x = items.get(i)
        if not x:
            print('daily.json 裡沒有 %s（有的 id：%s）' % (i, '、'.join(sorted(items)[:40])))
            parts += ['', '## %s：daily.json 裡找不到' % i]
            continue
        r = analyze(x)
        parts += ['', '## %s　%s' % (r['id'], x.get('tag') or ''),
                  '- 文稿 %d 字（正常朗讀約 %.0f 秒）　題目 %d 題' % (r['words'], r['expect'], len(x.get('questions') or [])),
                  '- mp3：%s　長度：%s' % (r['path'] + ('（%.1f KB）' % (os.path.getsize(os.path.join(ROOT, r['path'])) / 1024) if r['has'] else '（不存在）'),
                                        '%.1f 秒（%s）' % (r['dur'], r['how']) if r['dur'] else '未知'),
                  '- timing：%d 段，最後結束於 %.1f 秒' % (len(r['tm']), r['tend']),
                  '', '### 判斷']
        if r['problems']:
            for q, a in r['problems']:
                parts += ['- 問題：' + q, '  做法：' + a]
        else:
            parts.append('- 沒發現問題 ✔')
        sents = _sentences(r['p'])
        miss = {n for n, _ in r['unc']}
        parts += ['', '### 文稿逐句（✔＝有 timing 涵蓋　✖＝漏掉）']
        parts.append(fence('', '\n'.join('%s %2d  %s' % ('✖' if n in miss else '✔', n, cap(r['p'][a:b])) for n, (a, b) in enumerate(sents, 1))))
        parts += ['', '### timing 各段']
        rows = ['%2d  %7.2f–%7.2fs  from=%s to=%s  %s' % (k, float(s.get('start') or 0), float(s.get('end') or 0), s.get('from'), s.get('to'),
                                                          cap(r['p'][int(s.get('from') or 0):int(s.get('to') or 0)])[:80]) for k, s in enumerate(r['tm'], 1)]
        parts.append(fence('', '\n'.join(rows) or '（沒有）'))
        print('\n● %s　%s\n  文稿 %d 字／mp3 %s／timing %d 段（到 %.1f 秒）' % (
            r['id'], x.get('tag') or '', r['words'], ('%.0f 秒' % r['dur']) if r['dur'] else ('有' if r['has'] else '沒有'), len(r['tm']), r['tend']))
        for q, a in r['problems'] or [('沒發現問題 ✔', '')]:
            print('  問題：' + q + ('\n  做法：' + a if a else ''))
    parts += ['', '## 相關腳本說明（讓 AI 知道怎麼對時／掃描）', _script_head('daily_timestamps.py'), _script_head('Scan總表與音檔.py', 30)]
    od = os.path.join(ROOT, 'scan_output')
    os.makedirs(od, exist_ok=True)
    name = 'diag_%s_%s.md' % ('-'.join(ids)[:40], time.strftime('%Y%m%d_%H%M%S'))
    with open(os.path.join(od, name), 'w', encoding='utf-8') as f:
        f.write('\n'.join(parts) + '\n')
    print('\n已存：scan_output/%s（要我協助就把這份貼給我）' % name)


# ===== 單字練習音檔檢查（--audio）：用和 practice.html 完全相同的規則，算出它「會去找」哪些 mp3，再比對實際檔案與 index.json =====
def _js_norm(s):      # = practice.html 的 dnNorm
    return re.sub(r'\s+', ' ', str('' if s is None else s).strip().lower())


def _fnv6(s):         # = dnFnv6（FNV-1a 32 bit，取前 6 碼）
    h = 0x811c9dc5
    for b in s.encode('utf-8'):
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return ('%08x' % h)[:6]


def _slug(t):         # = dnSlug
    k = _js_norm(t)
    s = re.sub(r'^-+|-+$', '', re.sub(r'[^a-z0-9]+', '-', k))
    if s and len(s) <= 40:
        return s
    return re.sub(r'-+$', '', s[:40]) + ('-' if s else '') + _fnv6(k)


def _pnorm(s):        # = practice.html 的 norm（去重音、小寫）
    import unicodedata
    return re.sub('[\u0300-\u036f]', '', unicodedata.normalize('NFD', str(s or '').lower())).strip()


def do_audio():
    import difflib
    items = _daily_items()
    if not items:
        return
    seen, pool = set(), []
    for it in items:                      # 與 practice.html boot() 的 extra_vocab 篩選相同
        for e in (it.get('extra_vocab') or []):
            if not isinstance(e, dict):
                continue
            k = _pnorm(e.get('text'))
            if not k or k in seen:
                continue
            if not e.get('zh') or not (e.get('type') in ('word', 'phrase') or not e.get('type')):
                continue
            seen.add(k)
            exs = []
            for i, z in enumerate(e.get('examples') or [], 1):
                en = z if isinstance(z, str) else (z or {}).get('en')
                if en:
                    exs.append((i, en))
            pool.append(dict(w=e.get('text'), at=e.get('at'), exs=exs, week=it.get('week'), day=it.get('day')))
    # 例句檔：vocab/{slug(at 或 word)}_e{N}.mp3；單字檔：words/{slug(word)}.mp3
    exp_v = {}
    for x in pool:
        for i, en in x['exs']:
            exp_v[_slug(x['at'] or x['w']) + '_e%d.mp3' % i] = (x['w'], en)
    exp_w = {_slug(x['w']) + '.mp3': (x['w'], '') for x in pool}
    parts = ['# 單字練習音檔檢查', '產生時間：%s' % time.strftime('%Y-%m-%d %H:%M:%S'),
             '題庫（和 practice.html 相同規則）：%d 個單字／片語，例句 %d 句' % (len(pool), len(exp_v)), '']
    screen = ['單字練習音檔檢查：題庫 %d 個單字／片語，例句 %d 句' % (len(pool), len(exp_v))]
    for label, sub, exp in (('例句（聽寫／克漏字／聽讀用）', 'audio/daily/vocab', exp_v), ('單字（閃卡 🔊 用）', 'audio/daily/words', exp_w)):
        d = os.path.join(ROOT, sub.replace('/', os.sep))
        disk = set(f for f in os.listdir(d) if f.lower().endswith('.mp3')) if os.path.isdir(d) else set()
        ip = os.path.join(d, 'index.json')
        idx, ver, idx_state = set(), '', ''
        if not os.path.isfile(ip):
            idx_state = '沒有 index.json（practice.html 因此一律退回語音合成！）'
        else:
            try:
                with open(ip, encoding='utf-8-sig') as f:
                    j = json.load(f)
                idx, ver = set(j.get('files') or []), str(j.get('v') or '')
                idx_state = 'index.json 登記 %d 個，v=%s' % (len(idx), ver or '（無）')
            except Exception as e:
                idx_state = 'index.json 讀取失敗：%s' % e
        ok = [f for f in exp if f in disk and f in idx]
        only_disk = [f for f in exp if f in disk and f not in idx]
        only_idx = [f for f in exp if f in idx and f not in disk]
        miss = [f for f in exp if f not in disk and f not in idx]
        orphan = sorted(disk - set(exp))
        parts += ['## %s　`%s/`' % (label, sub),
                  '- 資料夾實際 mp3：%d 個；%s' % (len(disk), idx_state),
                  '- 需要 %d 個：✔ 可播放 %d　⚠ 檔案在但 index.json 沒登記 %d　⚠ index.json 有登記但檔案不在 %d　✖ 完全沒有 %d' % (len(exp), len(ok), len(only_disk), len(only_idx), len(miss)),
                  '- 資料夾裡有、但題庫不會去找的檔案：%d 個（可能是檔名對不上）' % len(orphan), '']
        screen += ['', '【%s】%s/' % (label, sub), '  實際 mp3 %d 個；%s' % (len(disk), idx_state),
                   '  需要 %d：可播放 %d｜在資料夾但沒登記 index.json %d｜登記了但檔案不在 %d｜完全沒有 %d｜多出來對不上的檔案 %d' % (len(exp), len(ok), len(only_disk), len(only_idx), len(miss), len(orphan))]

        def block(title, names, n=40):
            if names:
                parts.append('### %s（共 %d，列前 %d）' % (title, len(names), min(n, len(names))))
                parts.append(fence('', '\n'.join('%s    ← %s %s' % (f, exp[f][0], cap(exp[f][1])[:60]) for f in sorted(names)[:n])))
                parts.append('')
        block('檔案在、但 index.json 沒登記（會退回語音合成）', only_disk)
        block('index.json 有登記、但檔案不在', only_idx)
        block('完全沒有（需要補 mp3）', miss)
        if orphan:
            rows, pool_names = [], list(exp)
            for f in orphan[:40]:
                c = difflib.get_close_matches(f, pool_names, n=1, cutoff=0.6)
                rows.append('%s    ≈ 題庫要的：%s' % (f, c[0] if c else '（找不到相近的）'))
            parts += ['### 多出來的檔案與最像的題庫檔名（共 %d，列前 %d）' % (len(orphan), len(rows)), fence('', '\n'.join(rows)), '']
        parts.append('')
    od = os.path.join(ROOT, 'scan_output')
    os.makedirs(od, exist_ok=True)
    name = 'audio_%s.md' % time.strftime('%Y%m%d_%H%M%S')
    with open(os.path.join(od, name), 'w', encoding='utf-8') as f:
        f.write('\n'.join(parts) + '\n')
    print('\n'.join(screen))
    print('\n已存：scan_output/%s（把這份貼給我）' % name)


# ===== 單字練習出題資料盤點（--quiz）：看詳解（extra_vocab）各欄位有多少資料，能支援哪些測驗題型 =====
def _qarr(a):
    return a if isinstance(a, list) else ([a] if a else [])


def _qobjs(a):
    return [o for o in _qarr(a) if isinstance(o, dict)]


def _qex(o):   # 項目裡的例句英文（example 可能是 dict{en,zh} 或字串）
    ex = o.get('example') if isinstance(o, dict) else None
    return (ex.get('en') if isinstance(ex, dict) else ex if isinstance(ex, str) else '') or ''


def do_quiz():
    from collections import Counter
    items = _daily_items()
    if not items:
        return
    seen, pool = set(), []
    for it in items:   # 與 practice.html 題庫相同的篩選與去重
        for e in (it.get('extra_vocab') or []):
            if not isinstance(e, dict):
                continue
            k = _pnorm(e.get('text'))
            if not k or k in seen:
                continue
            if not e.get('zh') or not (e.get('type') in ('word', 'phrase') or not e.get('type')):
                continue
            seen.add(k)
            pool.append(e)
    kind = lambda e: 'phrase' if (e.get('type') == 'phrase' or (not e.get('type') and ' ' in str(e.get('text')).strip())) else 'word'
    groups = {'word': [e for e in pool if kind(e) == 'word'], 'phrase': [e for e in pool if kind(e) == 'phrase']}

    def ex_list(e):
        return [(z if isinstance(z, str) else (z or {}).get('en')) for z in _qarr(e.get('examples')) if (z if isinstance(z, str) else (z or {}).get('en'))]

    def metrics(e):
        m = {}
        m['examples≥1'] = len(ex_list(e)) >= 1
        m['examples≥2'] = len(ex_list(e)) >= 2
        fo, de, fa = _qobjs(e.get('forms')), _qobjs(e.get('derived')), _qobjs(e.get('family'))
        m['forms'] = any(o.get('w') for o in fo)
        m['forms 有例句'] = any(o.get('w') and _qex(o) for o in fo)
        m['derived'] = any(o.get('w') for o in de)
        m['family'] = any(o.get('w') for o in fa)
        m['family 有例句'] = any(o.get('w') and _qex(o) for o in fa)
        fam = {_pnorm(e.get('text')), _pnorm(e.get('lemma'))} | {_pnorm(o.get('w')) for o in fo + de + fa if o.get('w')}
        fam.discard('')
        m['字族≥3 個不同字（詞性變化題）'] = len(fam) >= 3 and kind(e) == 'word'
        co = _qarr(e.get('collocations'))
        cph = [c if isinstance(c, str) else (c.get('phrase') or c.get('p') or '') for c in co if isinstance(c, (str, dict))]
        m['collocations'] = any(cph)
        m['collocations 有例句'] = any(isinstance(c, dict) and _qex(c) for c in co)
        m['搭配≥2 個（搭配題）'] = len([p for p in cph if p]) >= 2
        for nm, fld in (('confusable', 'confusable'), ('similar', 'similar')):
            ob = _qobjs(e.get(fld))
            m[nm] = bool(ob)
            m[nm + ' 有例句'] = any(_qex(o) for o in ob)
            m[nm + ' 有 diff'] = any(o.get('diff') for o in ob)
        m['易混淆／近義 例句＋diff（辨析題）'] = any(_qex(o) and o.get('diff') for o in _qobjs(e.get('confusable')) + _qobjs(e.get('similar')))
        pu, se = _qobjs(e.get('pos_uses')), _qobjs(e.get('senses'))
        m['pos_uses≥2'] = len(pu) >= 2
        m['senses≥2'] = len(se) >= 2
        m['多詞性／多義 有例句（多義題）'] = (len(pu) >= 2 and sum(1 for o in pu if _qex(o)) >= 2) or (len(se) >= 2 and sum(1 for o in se if _qex(o)) >= 2)
        m['paraphrase 有 en'] = any((o.get('en') if isinstance(o, dict) else o) for o in _qarr(e.get('paraphrase')))
        m['note（說明）'] = bool(e.get('note'))
        m['grammar_note'] = bool(e.get('grammar_note'))
        m['key_words'] = bool(_qarr(e.get('key_words')))
        m['lemma（原形）'] = bool(e.get('lemma'))
        m['ipa'] = bool(e.get('ipa'))
        m['en（英文定義）'] = bool(e.get('en'))
        m['pattern（句型）'] = bool(e.get('pattern'))
        return m
    ms = {g: [metrics(e) for e in lst] for g, lst in groups.items()}
    names = list(ms['word'][0].keys()) if ms['word'] else (list(ms['phrase'][0].keys()) if ms['phrase'] else [])
    rows = ['%-34s %12s %12s' % ('欄位／條件', '單字(%d)' % len(groups['word']), '片語(%d)' % len(groups['phrase']))]
    for n in names:
        cells = []
        for g in ('word', 'phrase'):
            tot = len(ms[g]); c = sum(1 for m in ms[g] if m[n])
            cells.append('%d (%d%%)' % (c, round(100.0 * c / tot)) if tot else '-')
        rows.append('%-34s %12s %12s' % (n, cells[0], cells[1]))
    # 欄位實際長相：每個欄位找第一筆有資料的，印出結構（讓 AI 知道怎麼寫題）
    keys = Counter(k for e in pool for k in e)
    shapes = []
    for fld in ('forms', 'derived', 'family', 'collocations', 'confusable', 'similar', 'pos_uses', 'senses', 'paraphrase', 'key_words', 'examples'):
        sub = Counter()
        sample = None
        for e in pool:
            for o in _qarr(e.get(fld)):
                sub[('str' if isinstance(o, str) else 'dict:' + ','.join(sorted(o.keys())) if isinstance(o, dict) else type(o).__name__)] += 1
                if sample is None and o:
                    sample = o
        if sub:
            shapes.append('%s：%s\n    例：%s' % (fld, '；'.join('%s ×%d' % (k, v) for k, v in sub.most_common(4)), json.dumps(sample, ensure_ascii=False)[:420]))
    rich = max(pool, key=lambda e: len(json.dumps(e, ensure_ascii=False))) if pool else {}
    parts = ['# 單字練習出題資料盤點', '產生時間：%s' % time.strftime('%Y-%m-%d %H:%M:%S'), '題庫（與 practice.html 相同規則）：%d 筆（單字 %d、片語 %d）' % (len(pool), len(groups['word']), len(groups['phrase'])), '',
             '## 各欄位有資料的數量', fence('', '\n'.join(rows)), '', '## 詳解頂層欄位出現次數', fence('', '\n'.join('%-18s %d' % (k, v) for k, v in keys.most_common())), '',
             '## 各欄位項目的實際結構與範例', fence('', '\n'.join(shapes)), '', '## 資料最完整的一筆（截斷）', fence('json', json.dumps(rich, ensure_ascii=False, indent=1)[:3500])]
    od = os.path.join(ROOT, 'scan_output')
    os.makedirs(od, exist_ok=True)
    name = 'quiz_%s.md' % time.strftime('%Y%m%d_%H%M%S')
    with open(os.path.join(od, name), 'w', encoding='utf-8') as f:
        f.write('\n'.join(parts) + '\n')
    print('單字練習出題資料盤點：題庫 %d 筆\n' % len(pool) + '\n'.join(rows))
    print('\n已存：scan_output/%s（把這份貼給我）' % name)


def do_ls(dirs):
    """資料夾完整檔名清單（只列檔名／大小／修改時間；不讀內容，所以 mp3 也可以列）。"""
    parts = ['# 資料夾檔名清單', '產生時間：%s' % time.strftime('%Y-%m-%d %H:%M:%S')]
    for d in dirs:
        p = os.path.join(ROOT, d.replace('/', os.sep))
        if not os.path.isdir(p):
            print('找不到資料夾：%s' % d)
            parts += ['', '## `%s/`：不存在' % d]
            continue
        rows = []
        for f in sorted(os.listdir(p)):
            fp = os.path.join(p, f)
            if os.path.isfile(fp):
                st = os.stat(fp)
                rows.append('%s\t%d\t%s' % (f, st.st_size, time.strftime('%m-%d %H:%M', time.localtime(st.st_mtime))))
        subs = [f for f in sorted(os.listdir(p)) if os.path.isdir(os.path.join(p, f))]
        parts += ['', '## `%s/`（%d 個檔案）' % (d, len(rows)), '欄位：檔名 ⇥ 大小(bytes) ⇥ 修改時間', fence('', '\n'.join(rows))]
        if subs:
            parts.append('子資料夾：' + '、'.join(subs))
        print('%s/：%d 個檔案' % (d, len(rows)))
    od = os.path.join(ROOT, 'scan_output')
    os.makedirs(od, exist_ok=True)
    name = 'ls_%s_%s.md' % ('-'.join(re.sub(r'[^\w]+', '_', d.strip('/')) for d in dirs)[:50], time.strftime('%Y%m%d_%H%M%S'))
    with open(os.path.join(od, name), 'w', encoding='utf-8') as f:
        f.write('\n'.join(parts) + '\n')
    print('\n已存：scan_output/%s（把這份貼給我）' % name)


def menu():
    names = list(MODULES)
    print('專案：%s\n\n要掃哪些範圍？' % ROOT)
    for i, n in enumerate(names, 1):
        print('  %2d. %-8s %s' % (i, n, MODULES[n]['title']))
    print('   m. 維護診斷：列出每篇文章缺什麼、該做什麼（不產生 AI 用的程式碼文件）')
    s = input('\n輸入編號或名稱（可多個，用空白分開；a＝全部；m＝維護診斷；或直接貼 --quiz／--audio／--diag／--grep／--file 指令）：').strip()
    if s.lower() == 'm':
        return None
    if s.startswith('--') or s.lower().startswith('python'):   # 把指令貼在這裡也可以（例如 --diag w2d8-1、--grep "d8"）
        return ('ARGS', s)
    chosen = names if s.lower() == 'a' else [names[int(t) - 1] if t.isdigit() and 1 <= int(t) <= len(names) else t for t in s.split()]
    chosen = [c for c in chosen if c in MODULES]
    if not chosen:
        print('沒有選到任何範圍。')
        return 'NONE'
    m = input('程式碼要多完整？  1＝骨架（小檔完整、大檔只列結構，較短）  2＝全部完整（預設 1）：').strip()
    extra = input('要另外指定檔案或行數嗎？（例如 daily.js:1200-1300，可多個用空白分開；Enter 略過）：').split()
    task = input('這次想請 AI 做什麼？（一行即可，會寫在文件最前面；Enter 略過）：').strip()
    return chosen, ('full' if m == '2' else 'outline'), extra, task


def main():
    a = sys.argv[1:]
    if '--list' in a:
        for n, m in MODULES.items():
            print('%-8s %s' % (n, m['title']))
        return
    task, extra, mode, mods, gp, gin = '', [], 'outline', [], None, None
    i = 0
    while i < len(a):
        t = a[i]
        if t == '--full':
            mode = 'full'
        elif t == '--json-full':
            mode = 'jsonfull'
        elif t == '--file' and i + 1 < len(a):
            extra.append(a[i + 1]); i += 1
        elif t == '--grep' and i + 1 < len(a):
            gp = a[i + 1]; i += 1
        elif t == '--in' and i + 1 < len(a):   # 搭配 --grep：只搜指定檔案（逗號分隔）
            gin = [v.strip() for v in a[i + 1].split(',') if v.strip()]; i += 1
        elif t == '--task' and i + 1 < len(a):
            task = a[i + 1]; i += 1
        elif t == '--root':
            i += 1
        elif t == '--rel':
            pass
        elif t == '--maint':
            do_maint(); return
        elif t == '--audio':
            do_audio(); return
        elif t == '--quiz':
            do_quiz(); return
        elif t == '--ls' and i + 1 < len(a):
            ds = []
            j = i + 1
            while j < len(a) and not a[j].startswith('--'):   # --ls audio/daily/vocab audio/daily/words（也可用逗號分隔）
                ds += [v for v in a[j].split(',') if v]; j += 1
            do_ls(ds); return
        elif t == '--diag' and i + 1 < len(a):
            ids = [v for v in re.split(r'[,\s]+', a[i + 1]) if v]
            j = i + 2
            while j < len(a) and not a[j].startswith('--'):   # 允許 --diag w2d8-1 w1d3 這種空白分隔
                ids += [v for v in re.split(r'[,\s]+', a[j]) if v]; j += 1
            do_diag(ids); return
        elif t in MODULES:
            mods.append(t)
        elif not t.startswith('--'):
            print('不認得的範圍：%s（--list 看有哪些）' % t); return
        i += 1
    if not (mods or extra or gp or '--rel' in a):
        r = menu()
        if r is None:
            do_maint()
            return
        if r == 'NONE':
            return
        if r[0] == 'ARGS':
            import shlex
            toks = [t for t in shlex.split(r[1]) if t.lower() not in ('python', 'py', 'scan_index.py')]
            sys.argv = [sys.argv[0]] + toks
            return main()
        mods, mode, extra, task = r
    parts = ['# 專案掃描：%s' % (' '.join(mods + (['--file'] if extra else []) + (['--grep'] if gp else [])) or '—'),
             '產生時間：%s　專案：%s' % (time.strftime('%Y-%m-%d %H:%M:%S'), os.path.basename(ROOT))]
    if task:
        parts += ['', '## 這次的任務', task]
    parts += ['', '## 專案檔案總覽（根目錄）', fence('', tree())]
    seen = set()
    for n in mods:
        m = MODULES[n]
        parts += ['', '## 範圍：%s　%s' % (n, m['title'])]
        for p in expand(m['files']):
            if p in seen:
                continue
            seen.add(p)
            parts.append(render_file(p, mode))
        for d in m['dirs']:
            parts.append(dir_listing(d))
    pys = [p for p in sorted(seen) if p.lower().endswith('.py')]
    if '--rel' in a:
        pys = sorted(glob.glob(os.path.join(ROOT, '*.py')))
    if pys:
        parts += ['', '## 腳本 ↔ 檔案關聯（py 靜態掃描：程式碼裡寫到的檔名、資料夾、用到的其他腳本）', fence('', py_relations(pys))]
    if extra:
        parts += ['', '## 指定的檔案／行數']
        for s in extra:
            f, ln = parse_file_arg(s)
            parts.append(render_file(os.path.join(ROOT, f), 'full', ln))
    if gp:
        parts += ['', grep(gp, gin)]
    parts += ['', '---', '（本文件由 scan_index.py 產生；API 金鑰類字串已遮蔽。AI 若需要別的檔案或行數，請給使用者一行指令，例如：',
              '`python scan_index.py --file daily.js:1200-1300`、`python scan_index.py part7 --full`、`python scan_index.py --grep "關鍵字"`；',
              '要新增掃描範圍就改 scan_index.py 的 MODULES 區塊並整份回傳。）']
    out = '\n'.join(parts) + '\n'
    od = os.path.join(ROOT, 'scan_output')
    os.makedirs(od, exist_ok=True)
    name = 'scan_%s_%s.md' % ('-'.join(mods) or ('grep' if gp else 'files'), time.strftime('%Y%m%d_%H%M%S'))
    with open(os.path.join(od, name), 'w', encoding='utf-8') as f:
        f.write(out)
    print('\n完成：scan_output/%s（%.0f KB）' % (name, len(out.encode('utf-8')) / 1024))
    if len(out) > 600_000:
        print('⚠ 文件很大，貼給 AI 可能放不下；可改用「骨架」或只掃單一範圍／--file 指定行數。')
    print('請把整份內容貼給 AI（或上傳）。記得把 scan_output/ 加進 .gitignore。')


def run_tokens(toks):
    """跑一個指令（toks＝參數清單）。任何錯誤只印出來，不會讓整個程式結束。"""
    if toks and toks[0].lower() == 'm':
        toks = ['--maint']
    sys.argv = [SCRIPT] + toks
    try:
        main()
    except KeyboardInterrupt:
        print('\n（已中斷這個指令）')
    except EOFError:
        raise
    except SystemExit:
        pass
    except Exception:
        import traceback
        traceback.print_exc()


def run_line(line):
    """一行輸入 → 一個或多個指令（用 && 隔開）。可以直接貼 python scan_index.py … 整行。"""
    import shlex
    try:
        toks = shlex.split(line)
    except ValueError as e:
        print('指令格式錯誤：%s（引號沒有成對？）' % e)
        return
    toks = [t for t in toks if t.lower() not in ('python', 'py', 'python3', 'scan_index.py')]
    cmds, cur = [], []
    for t in toks:
        if t == '&&':
            if cur:
                cmds.append(cur)
            cur = []
        else:
            cur.append(t)
    if cur:
        cmds.append(cur)
    for n, c in enumerate(cmds, 1):
        if len(cmds) > 1:
            print('\n━━ 第 %d／%d 個指令：%s ━━' % (n, len(cmds), ' '.join(c)))
        run_tokens(c)


SCRIPT = sys.argv[0] if sys.argv else 'scan_index.py'


def loop():
    first = sys.argv[1:]
    run_tokens(first)          # 沒帶參數＝顯示選單；有帶參數＝直接執行
    while True:
        print('\n' + '─' * 64)
        print('還可以繼續下一個指令（視窗不會關）：貼 --ls／--grep／--file／--audio／--maint… 或範圍名稱；多個用 && 隔開')
        print('Enter＝顯示完整選單　　q＝離開')
        s = input('下一個 > ').strip()
        if s.lower() in ('q', 'quit', 'exit', '離開'):
            break
        if not s:
            run_tokens([])
        else:
            run_line(s)


if __name__ == '__main__':
    try:
        loop()
    except (EOFError, KeyboardInterrupt):
        pass
    except Exception:   # 出錯時印出完整錯誤，不要讓視窗一閃而過
        import traceback
        traceback.print_exc()
        try:
            input('\n按 Enter 關閉視窗…')
        except Exception:
            pass
