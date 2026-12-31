# -*- coding: utf-8 -*-
"""maint_單字維護區.py — 單字維護區的電腦入口（雙擊執行；放在網站根目錄，與 daily.html 同一層）

它做的事：
  ① 啟動網站並用 Microsoft Edge 開啟「單字維護區」（daily.html#wmaint）。畫面、數字、複製按鈕都是網頁原本的，不另外重寫。
     · 已經按了 Go Live → 直接用它；沒有的話由本程式啟動（只有這台電腦連得到）。
     · 網址固定用 127.0.0.1:5502（與 Go Live 相同，讀 .vscode/settings.json）。入庫、新單字、回報等資料存在
       「這個瀏覽器＋這個網址」裡，換瀏覽器、換埠號或用 localhost 都會看不到，所以不會自動改用別的埠號。
  ② 貼上並存檔：把 AI 回覆整段複製後按一下 → 找出裡面的 JSON（可以不只一份）→ 檢查 → 用正確檔名存到專案資料夾。
  ③ 收進下載的檔案：把「下載」資料夾裡 AI 給的檔案（w1d3_extra.json、…_quiz.json、vt…_tags.json、w0d1_levels_….json…）移到專案資料夾。
  🔄 更新：本程式開啟的視窗平常只接收、不上傳，也不會自動同步。打開時是這台電腦上次的資料，按「更新」（這裡或網頁上的按鈕都可以）才抓雲端最新紀錄。
     在維護區做的修改（刪入庫單字、處理回報…）存在這台電腦，更新時和雲端合併、不會被蓋掉；改了才會出現「⬆ 回傳」，按了就上傳；
     沒按的話，用同一個 Edge 打開首頁或 Daily 時也會上傳。
  📥 收入庫清單：在本程式開啟的視窗按「更新」後，網頁把「還在雲端的入庫、新單字」送到 127.0.0.1:5504，本程式存成
     使用者資料夾的 TOEIC維護暫存/pending_marks.json（不在專案裡），合併工具合併時用它把來源寫進 bank_marks.json。
  ④ 開啟合併工具：開 json_merge，由你確認後才合併。本程式不會改 daily.json 或任何主檔。

只用 Python 內建功能。檔案種類與檔名規則直接借用 json_merge，不在這裡另外維護一份。
"""
import glob
import http.client
import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import traceback
import webbrowser
from http.server import BaseHTTPRequestHandler, SimpleHTTPRequestHandler, ThreadingHTTPServer

BASE = os.path.dirname(os.path.abspath(__file__))
HOST = '127.0.0.1'          # 不要改成 localhost：瀏覽器會當成另一個網站，資料會看不到
PAGE = 'daily.html'
DOWNLOADS = os.path.join(os.path.expanduser('~'), 'Downloads')
DL_DAYS = 7                 # 只看最近幾天下載的檔案


def live_port():
    """Go Live 的埠號（.vscode/settings.json）；讀不到就用 5502。"""
    try:
        with open(os.path.join(BASE, '.vscode', 'settings.json'), encoding='utf-8-sig') as f:
            m = re.search(r'"liveServer\.settings\.port"\s*:\s*(\d+)', f.read())
        return int(m.group(1)) if m and int(m.group(1)) else 5502
    except OSError:
        return 5502


# ───────────────────────── 網站 ─────────────────────────

class Handler(SimpleHTTPRequestHandler):
    """靜態檔案；支援 Range（mp3 拖曳播放需要），並要求瀏覽器每次確認新版。"""
    extensions_map = dict(SimpleHTTPRequestHandler.extensions_map, **{   # 有些 Windows 會把 .js 登記成純文字，這裡固定
        '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.html': 'text/html', '.mp3': 'audio/mpeg'})

    def __init__(self, *a, **k):
        super().__init__(*a, directory=BASE, **k)

    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        self.send_header('Accept-Ranges', 'bytes')
        super().end_headers()

    def do_GET(self):
        m = re.match(r'bytes=(\d*)-(\d*)$', self.headers.get('Range') or '')
        path = self.translate_path(self.path)
        if not m or not (m.group(1) or m.group(2)) or not os.path.isfile(path):
            return self._safe(super().do_GET)
        size = os.path.getsize(path)
        if m.group(1):
            a, b = int(m.group(1)), min(int(m.group(2) or size - 1), size - 1)
        else:
            a, b = max(0, size - int(m.group(2))), size - 1
        if a > b:
            self.send_response(416)
            self.send_header('Content-Range', 'bytes */%d' % size)
            self.send_header('Content-Length', '0')
            self.end_headers()
            return
        self.send_response(206)
        self.send_header('Content-Type', self.guess_type(path))
        self.send_header('Content-Range', 'bytes %d-%d/%d' % (a, b, size))
        self.send_header('Content-Length', str(b - a + 1))
        self.end_headers()

        def body():
            with open(path, 'rb') as f:
                f.seek(a)
                self.wfile.write(f.read(b - a + 1))
        self._safe(body)

    @staticmethod
    def _safe(fn):
        try:
            fn()
        except (ConnectionError, BrokenPipeError):   # 瀏覽器中途取消，正常
            pass


INBOX_PORT = 5504   # 收件用的埠（bankmarks.js 的 BM_PORT）；和網站分開，用 Go Live 開網站時也收得到
INBOX = {'fn': None}


class Inbox(BaseHTTPRequestHandler):
    """收單字維護區網頁送來的「還在雲端的入庫」，存成本機暫存檔給 json_merge 用（使用者資料夾裡，不在專案、不會上傳）。"""

    def log_message(self, *a):
        pass

    def _origin(self):
        o = self.headers.get('Origin') or ''
        return o if o == 'http://%s:%d' % (HOST, live_port()) else ''

    def _end(self, code):
        self.send_response(code)
        if self._origin():
            self.send_header('Access-Control-Allow-Origin', self._origin())
        self.send_header('Content-Length', '0')
        self.end_headers()

    def do_POST(self):
        n = int(self.headers.get('Content-Length') or 0)
        if self.path != '/marks' or not self._origin() or not 0 < n < 20000000:   # 只收本專案網頁送來的
            return self._end(403)
        try:
            d = json.loads(self.rfile.read(n).decode('utf-8'))
            if d.get('v') != 1 or not isinstance(d.get('marks'), list) or not isinstance(d.get('del'), list):
                raise ValueError('格式不對')
            p = jm().BANK_PENDING
            os.makedirs(os.path.dirname(p), exist_ok=True)
            with open(p + '.tmp', 'w', encoding='utf-8') as f:
                json.dump(d, f, ensure_ascii=False)
            os.replace(p + '.tmp', p)
        except (ValueError, OSError, AttributeError):
            traceback.print_exc()
            return self._end(400)
        self._end(200)
        if INBOX['fn']:
            INBOX['fn'](len(d['marks']))


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = os.name != 'nt'   # Windows 開啟這個會讓兩個程式同時佔用同一個埠


def probe(port):
    """'ours'＝這個埠已經是本專案的網站；'other'＝被別的程式佔用；None＝沒有人用。"""
    if not _connectable(port):      # 先快速確認：Windows 連沒人用的埠要等 2 秒才會說「拒絕」，本機有人用的話一定馬上連得到
        return None
    c = http.client.HTTPConnection(HOST, port, timeout=3)
    try:
        c.request('GET', '/' + PAGE)
        body = c.getresponse().read()
    except ConnectionRefusedError:
        return None
    except OSError:
        return 'other'
    except http.client.HTTPException:
        return 'other'
    finally:
        c.close()
    return 'ours' if b'<title>TOEIC Daily Coach</title>' in body else 'other'


def _connectable(port):
    import socket
    try:
        socket.create_connection((HOST, port), timeout=0.3).close()
        return True
    except OSError:
        return False


def start_server(port):
    s = Server((HOST, port), Handler)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


def find_edge():
    for k in ('ProgramFiles(x86)', 'ProgramFiles', 'LocalAppData'):
        p = os.path.join(os.environ.get(k) or '', 'Microsoft', 'Edge', 'Application', 'msedge.exe')
        if os.environ.get(k) and os.path.isfile(p):
            return p
    return shutil.which('msedge')


def open_page(url):
    """用 Edge 開成獨立視窗（沿用你平常的 Edge 資料）；回傳是否用到 Edge。"""
    edge = find_edge()
    if edge:
        subprocess.Popen([edge, '--app=' + url])
        return True
    webbrowser.open(url)
    return False


# ───────────────────────── 辨識 AI 回覆 ─────────────────────────

_JM = {}


def merge_path():
    ps = sorted(glob.glob(os.path.join(BASE, 'json_merge*.py')))
    return ps[0] if ps else None


def jm():
    p = merge_path()
    ver = os.path.getmtime(p) if p else None
    if 'm' not in _JM or (p and _JM['ver'] != ver):        # 合併工具更新過 → 重新載入，不用關掉這個視窗
        if not p:
            raise FileNotFoundError('找不到 json_merge_合併JSON.py（要和本程式放在同一個資料夾）')
        spec = importlib.util.spec_from_file_location('json_merge', p)
        m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(m)
        _JM['m'], _JM['ver'] = m, ver
    return _JM['m']


class BadJson(ValueError):
    pass


def extract_json(text):
    """從一段文字裡找出所有 JSON，回傳 [(起點, 資料)]。JSON 壞掉時丟 BadJson，不會只存一部分。"""
    dec, out, i = json.JSONDecoder(), [], 0
    while True:
        m = re.compile(r'[{\[]').search(text, i)
        if not m:
            return out
        a = m.start()
        try:
            data, end = dec.raw_decode(text, a)
        except json.JSONDecodeError as e:
            if re.match(r'\{\s*"|\[\s*\{', text[a:a + 200]):   # 看起來真的是 JSON，只是有錯 → 停下來講清楚
                near = text[max(0, e.pos - 40):e.pos + 40].replace('\n', ' ')
                raise BadJson('JSON 有錯，沒有存檔。\n位置：第 %d 行第 %d 字附近\n內容：…%s…\n原因：%s\n\n'
                              '常見原因是 AI 回覆沒有複製完整，或被截斷。請重新複製，或請 AI 重新輸出。' % (e.lineno, e.colno, near, e.msg))
            i = a + 1
            continue
        if isinstance(data, (dict, list)) and data:
            out.append((a, data))
        i = end


def kind_of_data(data):
    """回傳 (題庫代號, 項目清單)；看不出來回傳 (None, [])。"""
    J = jm()
    if isinstance(data, dict) and isinstance(data.get('levels'), list):      # 🎚 等級檢查：json_merge 會展開成各篇的等級補丁
        return 'daily', data['levels']
    if isinstance(data, dict):
        for k, prof in (('quiz_items', 'quiz'), ('reports', 'reports'), ('explains', 'explain'), ('words', 'vtags')):
            if isinstance(data.get(k), (list, dict)) and 'week' not in data:
                return prof, (J.PROFILES[prof].get_entries(data)[0] or [])
    if isinstance(data, list):
        items = data
    else:
        items = next((data[k] for k in ('items', 'week_entries', 'entries') if isinstance(data.get(k), list)), [data])
    k = J.kind_of(items[0]) if items else None
    return (k, items) if k else (None, [])


def art_id(e):
    w, d = e.get('week'), e.get('day')
    if not isinstance(w, int) or not isinstance(d, int):
        return None
    return 'w%dd8-%d' % (w, d - 7) if d >= 8 else 'w%dd%d' % (w, d)


def default_name(kind, data, items):
    """AI 沒有寫檔名時，依內容取一個 json_merge 認得的檔名。"""
    J, t, e = jm(), time.strftime('%Y%m%d-%H%M%S'), items[0] if items and isinstance(items[0], dict) else {}
    if kind == 'daily' and isinstance(data, dict) and isinstance(data.get('levels'), list):
        return 'w0d1_levels_%s.json' % time.strftime('%m%d%H%M%S')
    if kind == 'daily':
        a = art_id(e)
        if not a:
            return None
        D = J.PROFILES['daily']
        return a + ('_fix' if D.is_fix(e) else '_passage' if D.is_text_patch(e) else '_extra' if D.is_patch(e) else '_ext' if D.is_ext(e) else '') + '.json'
    if kind == 'quiz':
        a = str((data.get('a') if isinstance(data, dict) else '') or e.get('a') or 'w0d1').strip().lower()
        return re.sub(r'[^\w\-]', '', a) + '_quiz.json'
    if kind == 'photo':
        return '%s.json' % re.sub(r'[^\w\-]', '', str(e.get('id') or 'photo'))
    if kind.startswith('part'):
        return 'p%s_%s_x%d.json' % (kind[4:], re.sub(r'[^\w\-]', '', str(e.get('id') or t)), len(items))
    if kind == 'deep':
        return '%s_%s_deep.json' % (re.sub(r'[^A-Za-z0-9]+', '_', str(e.get('word') or 'word')).strip('_') or 'word', t)
    return {'vtags': 'vt%s_tags.json', 'reports': 'reports-ai-%s.json', 'explain': 'x%s_explain.json'}[kind] % t


def fits(kind, name):
    """這個檔名是不是這種資料在 json_merge 會認得的名字。"""
    P = jm().PROFILES[kind]
    if name.lower() in jm().MAIN_NAMES or name.lower().startswith('ref_') or '_current' in name.lower():
        return False
    return P.is_candidate(name) and (P.is_auto(name) or kind == 'part4' or (kind == 'daily' and name.lower().endswith('_group.json')))


def free_path(name):
    """已經有同名檔時加上時間，不覆蓋（題庫照片的檔名必須剛好是題號，不能加）。"""
    p = os.path.join(BASE, name)
    if not os.path.exists(p):
        return p
    t = time.time()
    while True:                                            # 同一秒存好幾份同名檔（例如同一篇的考題）時往後加 1 秒，不互相蓋掉
        p = os.path.join(BASE, name[:-5] + time.strftime('_%H%M%S', time.localtime(t)) + '.json')
        if not os.path.exists(p):
            return p
        t += 1


def save_reply(text):
    """把 AI 回覆存成檔案。回傳 [(路徑, 題庫代號, 項目數)]。"""
    blocks = extract_json(text)
    if not blocks:
        raise BadJson('剪貼簿裡沒有找到 JSON。\n請把 AI 的回覆（含程式碼區塊）整段複製後再按一次。')
    names = [(m.start(), m.group(0)) for m in re.finditer(r'[\w\-]+\.json', text)]
    plan, used = [], set()
    for a, data in blocks:
        kind, items = kind_of_data(data)
        if not kind:
            continue
        cand = [n for p, n in names if fits(kind, n) and n not in used]
        before = [n for p, n in names if p < a and n in cand]
        want = default_name(kind, data, items)
        if kind == 'daily' and want:                       # 週／天以內容為準，避免用到別篇的檔名
            head = re.match(r'w\d+d\d+(?:-\d+)?', want).group(0)
            ok = lambda n: n.lower().endswith('_group.json') or re.match(re.escape(head) + r'(?![\d-])', n, re.I)
            cand, before = [n for n in cand if ok(n)], [n for n in before if ok(n)]
            if '_levels_' in want:                         # 等級統一檔：檔名一定要有 _levels_，才不會和詳解補丁混淆
                cand, before = [n for n in cand if '_levels_' in n], [n for n in before if '_levels_' in n]
        name = before[-1] if before else cand[0] if len(cand) == 1 and len(blocks) == 1 else want
        if not name:
            continue
        used.add(name)
        plan.append((name, kind, data, len(items)))
    if not plan:
        raise BadJson('找到 JSON，但看不出是哪一種資料，沒有存檔。\n請確認貼的是維護區提示詞得到的回覆。')
    out = []
    for name, kind, data, n in plan:
        p = free_path(name)
        tmp = p + '.tmp'
        with open(tmp, 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
        os.replace(tmp, p)
        out.append((p, kind, n))
    return out


def file_kind(path):
    """檔案是不是可以合併的副檔；是就回傳題庫代號。"""
    name = os.path.basename(path)
    if name.lower() in jm().MAIN_NAMES or not name.lower().endswith('.json'):
        return None
    try:
        data, err = jm().read_json(path)
    except (OSError, ValueError):
        return None
    kind, _ = kind_of_data(data) if not err and data else (None, [])
    return kind if kind and fits(kind, name) else None


def named_like_patch(name):
    """先只看檔名（不讀內容），避免把專案或下載資料夾裡無關的大檔打開。"""
    if not name.lower().endswith('.json') or name.lower() in jm().MAIN_NAMES:
        return False
    return any(fits(k, name) for k in jm().ORDER)


def list_patches(folder, days=None):
    out = []
    try:
        names = os.listdir(folder)
    except OSError:
        return out
    for n in names:
        p = os.path.join(folder, n)
        if not named_like_patch(n) or not os.path.isfile(p):
            continue
        if days and time.time() - os.path.getmtime(p) > days * 86400:
            continue
        k = file_kind(p)
        if k:
            out.append((p, k))
    return sorted(out, key=lambda x: -os.path.getmtime(x[0]))


def check_file(path, kind):
    """用 json_merge 的規則檢查一個副檔，回傳 (可合併數, [問題…])。只讀取，不改任何檔案。"""
    J = jm()
    P = J.PROFILES[kind]
    main = J.main_file(P) if hasattr(J, 'main_file') else os.path.join(BASE, P.main_name)
    data, items = {}, []
    if os.path.isfile(main):
        data, err = J.read_json(main)
        if err:
            return 0, ['主檔 %s 讀不到：%s' % (P.main_name, err)]
        items, err = J.split_main(data)
        if err:
            return 0, ['主檔 %s：%s' % (P.main_name, err)]
    info = J.analyze(P, path, P.make_ctx(items, data), items)
    if info['fatal']:
        return 0, [info['fatal']]
    bad = ['%s：%s' % (P.label_of(e), '；'.join(er[:3])) for e, er, wa in info['entries'] if er]
    return len(info['entries']) - len(bad), bad


# ───────────────────────── 視窗 ─────────────────────────

def run_gui():
    import tkinter as tk
    from tkinter import messagebox, ttk
    port = live_port()
    sync_url = 'http://%s:%d/%s?sync=%%s#wmaint' % (HOST, port, PAGE)
    st = {'srv': None, 'ok': False}

    root = tk.Tk()
    root.title('單字維護區')
    root.geometry('560x610')
    root.minsize(480, 520)
    font, bold = ('Microsoft JhengHei UI', 10), ('Microsoft JhengHei UI', 11, 'bold')
    ttk.Style().configure('TButton', font=font, padding=7)
    ttk.Style().configure('Big.TButton', font=bold, padding=10)
    box = ttk.Frame(root, padding=14)
    box.pack(fill='both', expand=True)
    state = tk.StringVar(value='啟動中…')
    ttk.Label(box, textvariable=state, font=font, wraplength=520, justify='left').pack(anchor='w', pady=(0, 10))
    ttk.Button(box, text='① 開啟單字維護區（複製提示詞）', style='Big.TButton', command=lambda: go()).pack(fill='x', pady=3)
    ttk.Button(box, text='② 貼上 AI 回覆並存檔', style='Big.TButton', command=lambda: paste()).pack(fill='x', pady=3)
    row = ttk.Frame(box)
    row.pack(fill='x', pady=3)
    ttk.Button(row, text='　或：收進下載的 JSON 檔', command=lambda: collect()).pack(side='left', fill='x', expand=True)
    top = tk.BooleanVar(value=False)
    ttk.Checkbutton(row, text='視窗保持最上層', variable=top,
                    command=lambda: root.attributes('-topmost', top.get())).pack(side='left', padx=(10, 0))
    row2 = ttk.Frame(box)
    row2.pack(fill='x', pady=3)
    ttk.Button(row2, text='🔄 更新（載入最新同步資料）', command=lambda: sync('pull')).pack(side='left', fill='x', expand=True)
    ttk.Label(box, text='等待合併的檔案', font=bold).pack(anchor='w', pady=(12, 4))
    tree = ttk.Treeview(box, columns=('k', 'f'), show='headings', height=5, selectmode='browse')
    tree.heading('k', text='種類')
    tree.heading('f', text='檔名')
    tree.column('k', width=150, stretch=False)
    tree.pack(fill='both', expand=True)
    ttk.Button(box, text='③ 開啟合併工具', style='Big.TButton', command=lambda: merge()).pack(fill='x', pady=(8, 3))
    log = tk.Text(box, height=6, font=font, wrap='word', state='disabled', relief='flat', background='#f1f5f9')
    log.pack(fill='x', pady=(8, 0))

    def say(t):
        log.configure(state='normal')
        log.insert('end', time.strftime('%H:%M ') + t + '\n')
        log.see('end')
        log.configure(state='disabled')

    def guard(fn):
        try:
            return fn()
        except BadJson as e:
            messagebox.showwarning('沒有存檔', str(e), parent=root)
        except Exception as e:
            traceback.print_exc()
            messagebox.showerror('發生錯誤', '%s：%s' % (type(e).__name__, e), parent=root)

    def refresh():
        def f():
            tree.delete(*tree.get_children())
            for p, k in list_patches(BASE):
                tree.insert('', 'end', iid=p, values=(jm().TITLE_OF[k], os.path.basename(p)), tags=(k,))
        guard(f)

    def boot(target=None):
        who = probe(port)
        if who is None:
            try:
                st['srv'] = start_server(port)
                state.set('● 網站已啟動（%s:%d）。關閉這個視窗，網站就會停止。' % (HOST, port))
                st['ok'] = True
            except OSError as e:
                state.set('✖ 無法啟動網站：%s' % e)
        elif who == 'ours':
            state.set('● 使用已經開啟的網站（Go Live，%s:%d）。' % (HOST, port))
            st['ok'] = True
        else:
            state.set('✖ 埠號 %d 被別的程式佔用。請關掉它再重新開啟本程式；不能改用別的埠號，否則會看不到你的入庫資料。' % port)
        refresh()
        if st['ok']:
            go(target)
            if target is None:
                say('已開啟，還沒更新。要載入最新資料請按「🔄 更新」。')

    def sync(v):
        go(sync_url % v)
        if st['ok']:
            say('更新中：在新開的視窗載入最新資料。舊的視窗可以關掉。')

    def go(target=None):
        if not st['ok']:
            messagebox.showwarning('網站沒有啟動', state.get(), parent=root)
            return
        if st['srv'] is None and probe(port) != 'ours':      # 剛才用的 Go Live 已經關掉 → 自己接手
            boot(target)
            return
        if not guard(lambda: open_page(target or sync_url % 'hold')):
            say('找不到 Edge，已用預設瀏覽器開啟；若不是你平常用的瀏覽器，會看不到入庫資料。')

    def report(p, kind):
        n, bad = check_file(p, kind)
        say('✔ %s（%s，%s可合併）' % (os.path.basename(p), jm().TITLE_OF[kind], '會改到 %d 篇，' % n if '_levels_' in os.path.basename(p) else '%d 筆' % n))
        for b in bad[:5]:
            say('　⚠ ' + b)
        return bad

    def paste():
        def f():
            try:
                text = root.clipboard_get()
            except tk.TclError:
                raise BadJson('剪貼簿裡沒有文字。\n請先複製 AI 的回覆。')
            bad = []
            for p, k, n in save_reply(text):
                bad += report(p, k)
            refresh()
            if bad:
                messagebox.showwarning('已存檔，但有問題', '有 %d 筆不符合規則，合併時會被略過：\n\n%s' % (len(bad), '\n'.join(bad[:8])), parent=root)
        guard(f)

    def collect():
        def f():
            fs = list_patches(DOWNLOADS, DL_DAYS)
            if not fs:
                messagebox.showinfo('沒有檔案', '「下載」資料夾最近 %d 天沒有可以合併的 JSON 檔。' % DL_DAYS, parent=root)
                return
            if not messagebox.askokcancel('收進專案', '把這 %d 個檔案從「下載」移到專案資料夾？\n\n%s' % (
                    len(fs), '\n'.join('%s（%s）' % (os.path.basename(p), time.strftime('%m/%d %H:%M', time.localtime(os.path.getmtime(p)))) for p, k in fs[:15])
                    + ('\n…' if len(fs) > 15 else '')), parent=root):
                return
            for p, k in fs:
                q = free_path(os.path.basename(p))
                shutil.move(p, q)
                report(q, k)
            refresh()
        guard(f)

    def merge():
        def f():
            p = merge_path()
            if not p:
                raise FileNotFoundError('找不到 json_merge_合併JSON.py')
            subprocess.Popen([sys.executable, p], cwd=BASE)   # 合併工具會自動判斷每個檔案的種類
            say('已開啟合併工具。合併完成後，回到維護區按 Ctrl+F5 更新數字。')
        guard(f)

    def close():
        if st['srv'] and not messagebox.askokcancel('關閉', '關閉後網站會停止，維護區視窗就不能再操作。要關閉嗎？', parent=root):
            return
        if st['srv']:
            threading.Thread(target=st['srv'].shutdown, daemon=True).start()
        root.destroy()

    root.protocol('WM_DELETE_WINDOW', close)
    root.bind('<FocusIn>', lambda e: refresh() if e.widget is root else None)   # 合併完回到視窗時，清單自動更新
    got = {'n': None, 'shown': None}   # 收件在別的執行緒：由主執行緒定時顯示
    INBOX['fn'] = lambda n: got.update(n=n)

    def tick():
        if got['n'] is not None and got['n'] != got['shown']:
            got['shown'] = got['n']
            say('已收到最新的入庫清單（雲端還有 %d 筆），合併時會自動帶入來源。' % got['n'])
        root.after(700, tick)
    try:
        box_srv = Server((HOST, INBOX_PORT), Inbox)
        threading.Thread(target=box_srv.serve_forever, daemon=True).start()
    except OSError:
        say('⚠ 收不到入庫清單：另一個單字維護區視窗已經開著。請只留一個。')
    tick()
    root.after(100, boot)
    root.mainloop()


if __name__ == '__main__':
    try:
        run_gui()
    except Exception:
        traceback.print_exc()
        input('\n發生錯誤（上面是詳細訊息）。按 Enter 關閉…')
