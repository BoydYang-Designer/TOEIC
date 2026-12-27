# -*- coding: utf-8 -*-
"""media-0影音維護.py — 把「網址紀錄」裡入庫的影片做成文章（雙擊執行；放在網站根目錄，與 daily.html 同一層）

用法：雙擊 → 自動用 Edge 開啟「影音維護」（media.html）→ 每支影片照順序按：
  ① 下載聲音（或選電腦裡的 mp3／mp4） ② 降噪、只取一段 ③ 轉文字 ④ 分章 ⑤ 校對 ⑥ 放進本裡 ⑦ 對時 ⑧ 補內容（AI）
用的時候這個黑色視窗不要關；做完再關。每一步都要在網頁上按了才會執行，不會自己往下跑。

檔名依作業順序：media-1下載、2降噪、3轉文字、4分章、5校對、6放進本裡、7對時，加上 media-共用。少一個都不能用，不要改檔名。

分工：
  · 網址存在瀏覽器（localStorage toeicLinksV1，會雲端同步），本程式讀不到，由 media.html 交過來。
  · 本程式只在這台電腦開一個小服務（127.0.0.1:5503），只接受本網站網頁的要求，別的電腦連不到。
  · 處理中的檔案放在「使用者資料夾\\TOEIC影音暫存」（不在專案裡，不會上傳 GitHub）。
  · 會改到專案的只有三個動作，寫 daily.json 前都先備份到 backup/：
      ⑥ 放進本裡：audio/daily/w?d8-?.mp3、daily.json 新增文章
      ⑦ 對時：執行 daily_timestamps_文章對時.py 和 scan_audio_更新音檔索引.py（和平常自己執行相同）
      改放別的本：只改 daily.json 裡文章的 book 欄位；文章編號、mp3、學習紀錄都不變
  · daily.json 的寫法借用 json_merge_合併JSON.py，不在這裡另外維護一份。

需要的工具（網頁上按「安裝」才會裝，用 pip，不改系統設定）：
  yt-dlp（下載影片聲音）、deno（YouTube 下載要用）、imageio-ffmpeg（內含 ffmpeg：轉 mp3、降噪、切檔）、faster-whisper（語音辨識，對時工具本來就在用）
"""
import json
import os
import re
import subprocess
import sys
import threading
import time
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from importlib import import_module
from urllib.parse import parse_qs, urlparse

_c = import_module('media-共用')
Stop = _c.Stop
BASE = _c.BASE
WORK = _c.WORK
HOST = _c.HOST
PORT = _c.PORT
VER = _c.VER
PC = _c.PC
MODELS = _c.MODELS
MAX_UPLOAD = _c.MAX_UPLOAD
NOW = _c.NOW
load = _c.load
tools = _c.tools
jdir = _c.jdir
jload = _c.jload
jset = _c.jset
raw_file = _c.raw_file
daily = _c.daily
aid = _c.aid
arts_of = _c.arts_of
builtin_vols = _c.builtin_vols
timing_note = _c.timing_note
lack = _c.lack
BUSY = threading.Lock()        # 一次只做一件


def view(i, link=None):
    """給網頁看的一支影片。st＝現在該做第幾步（9＝全部完成）。"""
    j = jload(i)
    aids = j.get('aids') or (link or {}).get('aids') or []
    xs = arts_of(aids)
    o = {'id': i, 'title': j.get('title') or '', 'dur': j.get('dur'), 'err': j.get('err') or '', 'src': j.get('src'),
         'nr': j.get('nr'), 'a': j.get('a'), 'b': j.get('b'), 'model': j.get('model'), 'ver': j.get('ver', 0), 'here': bool(j.get('src')) or bool(j.get('aids'))}
    if xs:
        o['arts'] = []
        for x in xs:
            got, n = timing_note(x)
            o['arts'].append({'id': aid(x), 'week': x['week'], 'tag': x.get('tag'), 'got': got, 'n': n, 'lack': lack(x), 'curve': bool(x.get('prosody'))})
        o['book'], o['week'] = xs[0].get('book'), xs[0]['week']
        o['st'] = 7 if any(not a['got'] or not a['curve'] for a in o['arts']) else 8 if any(a['lack'] for a in o['arts']) else 9
        return o
    o['chaps'] = j.get('chaps')
    if not j.get('src') or not raw_file(i):
        o['st'] = 1
    elif j.get('nr') is None or not os.path.isfile(os.path.join(jdir(i), 'clean.mp3')):
        o['st'] = 2
    elif not j.get('chaps'):
        o['st'] = 3
    else:
        o['st'] = 6 if j.get('proof') else 5 if j.get('cut') else 4
    return o


_dl, _cl, _tx, _cu, _pr, _pu, _ti = (import_module('media-' + n) for n in ('1下載', '2降噪', '3轉文字', '4分章', '5校對', '6放進本裡', '7對時'))
ACTS = {'download': ('下載聲音', _dl.do_download), 'clean': ('降噪', _cl.do_clean), 'text': ('轉文字', _tx.do_text), 'put': ('放進本裡', _pu.do_put),
        'timing': ('對時', _ti.do_timing), 'move': ('改放別的本', _pu.do_move), 'install': ('安裝工具', _dl.do_install)}
QUICK = {'cut': _cu.do_cut, 'proof': _pr.do_proof}      # 馬上做完、不佔用工作列


def start(act, i, q):
    if not BUSY.acquire(blocking=False):
        raise Stop('正在做「%s」，做完才能做下一件。' % NOW['step'])
    label, fn = ACTS[act]
    NOW.update(id=i, step=label, act=act, pct=None, msg='開始…', log=[], err='')
    if i:
        try:
            jset(i, err='')
        except BaseException:
            NOW.update(id=None, step='')
            BUSY.release()
            raise

    def work():
        err = ''
        try:
            fn(i, q)
        except Stop as e:
            err = str(e)
        except Exception as e:
            traceback.print_exc()
            err = '發生錯誤：%s：%s' % (type(e).__name__, e)
        print(time.strftime('%H:%M'), label, '失敗：' + err if err else '完成')
        if i and err:
            jset(i, err=err)
        NOW.update(id=None, step='', act='', err=err, done=time.time())
        BUSY.release()
    threading.Thread(target=work, daemon=True).start()


# ───────────────────────── 給 media.html 用的服務 ─────────────────────────

def live_port():
    try:
        return load('maint_*.py').live_port()
    except Exception:
        return 5502


SEEN = {}                     # 網頁交過來的網址（這次開啟期間）：讓 Claude 在另一個瀏覽器也能接著做同一支


def state(q):
    for x in q.get('links') or []:
        if x.get('url'):
            SEEN[str(x.get('id'))] = {k: x.get(k) for k in ('id', 'url', 'note', 'book')}
    if q.get('title') and q.get('id'):
        jset(q['id'], title=str(q['title']).strip()[:120])
    jobs = [view(x['id'], x) for x in q.get('links') or [] if re.fullmatch(r'[A-Za-z0-9_-]{1,40}', str(x.get('id') or ''))]
    P = {}
    lw = builtin_vols()[1]
    for x in daily():
        if x.get('day', 0) >= 8 and x['week'] not in lw:
            p = P.setdefault(x['week'], {'week': x['week'], 'name': x.get('project') or '', 'book': x.get('book'), 'n': 0})
            p['n'] += 1
    return {'ver': VER, 'pc': PC, 'tools': tools(), 'now': NOW, 'jobs': jobs, 'projects': [P[k] for k in sorted(P)], 'models': MODELS, 'work': WORK, 'seen': list(SEEN.values())}


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *a):
        pass

    def ok_from(self):
        """只接受本網站的網頁（擋掉其他網站偷偷呼叫）。"""
        if self.headers.get('Host') != '%s:%d' % (HOST, PORT):
            return False
        o = self.headers.get('Origin')
        return o in self.server.origins if o else self.command == 'GET'

    def send(self, code, body=b'', ctype='application/json; charset=utf-8', extra=()):
        if not isinstance(body, bytes):
            body = json.dumps(body, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        o = self.headers.get('Origin')
        if o in self.server.origins:
            self.send_header('Access-Control-Allow-Origin', o)
            self.send_header('Vary', 'Origin')
        for k, v in extra:
            self.send_header(k, v)
        self.send_header('Content-Type', ctype)
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        if not self.ok_from():
            return self.send(403)
        self.send(204, extra=[('Access-Control-Allow-Methods', 'GET, POST'), ('Access-Control-Allow-Headers', 'Content-Type'), ('Access-Control-Allow-Private-Network', 'true')])

    def do_GET(self):
        try:
            u = urlparse(self.path)
            q = {k: v[0] for k, v in parse_qs(u.query).items()}
            if not self.ok_from():
                return self.send(403)
            if u.path == '/api/ping':
                return self.send(200, {'app': 'toeic-media', 'ver': VER, 'base': BASE})
            if u.path == '/api/audio' and q.get('f') in ('orig', 'clean'):
                return self.audio(os.path.join(jdir(q.get('id')), q['f'] + '.mp3'))
            self.send(404)
        except Stop:
            self.send(404)
        except (ConnectionError, BrokenPipeError):
            pass

    def audio(self, path):
        if not os.path.isfile(path):
            return self.send(404)
        size = os.path.getsize(path)
        m = re.match(r'bytes=(\d+)-(\d*)$', self.headers.get('Range') or '')
        a = int(m[1]) if m else 0
        b = min(int(m[2]) if m and m[2] else size - 1, size - 1)
        if a > b:
            return self.send(416, extra=[('Content-Range', 'bytes */%d' % size)])
        with open(path, 'rb') as f:
            f.seek(a)
            body = f.read(b - a + 1)
        self.send(206 if m else 200, body, 'audio/mpeg', [('Accept-Ranges', 'bytes')] + ([('Content-Range', 'bytes %d-%d/%d' % (a, b, size))] if m else []))

    def do_POST(self):
        try:
            if not self.ok_from():
                self.close_connection = True
                return self.send(403)
            u = urlparse(self.path)
            n = int(self.headers.get('Content-Length') or 0)
            if u.path == '/api/file':
                return self.upload({k: v[0] for k, v in parse_qs(u.query).items()}, n)
            if n > 20 * 1024 * 1024:
                self.close_connection = True
                return self.send(413, {'err': '資料太大'})
            q = json.loads(self.rfile.read(n) or b'{}')
            act = u.path.rsplit('/', 1)[-1]
            if act == 'state':
                return self.send(200, state(q))
            if act == 'sents':
                return self.send(200, _cu.sents_of(q.get('id')))
            if act in QUICK:
                if NOW['id'] and NOW['id'] == q.get('id'):
                    raise Stop('正在做「%s」，請等它做完。' % NOW['step'])
                QUICK[act](q.get('id'), q)
                return self.send(200, {'ok': 1})
            if act in ACTS:
                start(act, q.get('id'), q)
                return self.send(200, {'ok': 1})
            if act == 'restart':               # 程式檔更新後重新載入，不用關視窗再開
                if BUSY.locked():
                    raise Stop('正在做「%s」，做完才能重新載入。' % NOW['step'])
                self.send(200, {'ok': 1})
                self.wfile.flush()
                os._exit(RESTART)
            if act == 'folder':
                p = jdir(q['id']) if q.get('id') else WORK
                os.makedirs(p, exist_ok=True)
                if os.name == 'nt':
                    os.startfile(p)
                return self.send(200, {'ok': 1})
            self.send(404, {'err': '沒有這個功能'})
        except Stop as e:
            self.send(400, {'err': str(e)})
        except (ConnectionError, BrokenPipeError):
            pass
        except Exception as e:
            traceback.print_exc()
            self.send(500, {'err': '發生錯誤：%s：%s' % (type(e).__name__, e)})

    def upload(self, q, n):
        """選電腦裡的檔案：先存到暫存資料夾，再當成下載好的聲音處理。"""
        self.close_connection = True
        i, ext = q.get('id'), os.path.splitext(q.get('name') or '')[1].lower()
        jdir(i)
        if not re.fullmatch(r'\.(mp3|mp4|m4a|wav|webm|mkv|mov|aac|ogg|opus|flac)', ext):
            raise Stop('請選聲音或影片檔（mp3、mp4、m4a、wav…）。')
        if not 0 < n <= MAX_UPLOAD:
            raise Stop('檔案太大。')
        if BUSY.locked():
            raise Stop('正在做「%s」，做完才能選檔案。' % NOW['step'])
        os.makedirs(jdir(i), exist_ok=True)
        tmp = os.path.join(jdir(i), 'up.tmp')
        left = n
        with open(tmp, 'wb') as f:
            while left:
                b = self.rfile.read(min(left, 1 << 20))
                if not b:
                    raise Stop('檔案沒有傳完，請再選一次。')
                f.write(b)
                left -= len(b)

        def use(i, _):
            _dl.clear_src(i)
            os.replace(tmp, os.path.join(jdir(i), 'src' + ext))
            _dl.after_source(i, 'file', os.path.splitext(q['name'])[0])
        ACTS['file'] = ('讀取檔案', use)
        start('file', i, q)
        self.send(200, {'ok': 1})


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = os.name != 'nt'


def already():
    import http.client
    c = http.client.HTTPConnection(HOST, PORT, timeout=2)
    try:
        c.request('GET', '/api/ping')
        return json.loads(c.getresponse().read()).get('app') == 'toeic-media'
    except (OSError, ValueError, http.client.HTTPException):
        return False
    finally:
        c.close()


def main():
    for s in (sys.stdout, sys.stderr):
        try:
            s.reconfigure(encoding='utf-8', errors='replace')
        except AttributeError:
            pass
    M, port = load('maint_*.py'), live_port()
    page = 'http://%s:%d/media.html' % (HOST, port)
    if already():
        print('影音維護已經開著了，直接開啟網頁。')
        M.open_page(page)
        return
    try:
        srv = Server((HOST, PORT), Handler)
    except OSError:
        raise Stop('連接埠 %d 被別的程式佔用，無法啟動。請重新開機後再試。' % PORT)
    srv.origins = {'http://%s:%d' % (h, port) for h in (HOST, 'localhost')} | {'http://%s:%d' % (HOST, PORT)}     # 後者＝本工具自己的位址，給 Claude 操作用
    os.makedirs(WORK, exist_ok=True)
    who = M.probe(port)
    if who == 'other':
        raise Stop('連接埠 %d 被別的網站佔用。請先關掉其他專案的 Go Live，再開啟本工具。' % port)
    if who is None:
        M.start_server(port)                   # 沒開 Go Live 也能用
    if '--no-browser' not in sys.argv:
        M.open_page(page)
    print('影音維護已啟動。用完之前請不要關這個視窗。\n網頁：%s\n暫存資料夾：%s\n' % (page, WORK))
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


RESTART = 75


def run():
    if '--serve' not in sys.argv:             # 外層只負責看著；收到「重新載入」就重開內層
        args = [a for a in sys.argv[1:]] + ['--serve']
        while subprocess.call([sys.executable, os.path.join(BASE, 'media-0影音維護.py')] + args) == RESTART:
            args = ['--serve', '--no-browser']
        return
    try:
        main()
    except Stop as e:
        print(e)
        input('\n按 Enter 關閉視窗…')
    except Exception:
        traceback.print_exc()
        input('\n按 Enter 關閉視窗…')


if __name__ == '__main__':
    run()
