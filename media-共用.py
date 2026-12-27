# -*- coding: utf-8 -*-
"""media-共用.py — 影音工具共用的部分：找工具、執行外部程式、每支影片的工作資料、讀寫 daily.json

不用自己執行；請雙擊 media-0影音維護.py。
"""
import glob
import importlib
import importlib.util
import json
import os
import re
import shutil
import socket
import subprocess
import threading
import time

BASE = os.path.dirname(os.path.abspath(__file__))
HOST, PORT, VER = '127.0.0.1', 5503, 1
WORK = os.path.join(os.path.expanduser('~'), 'TOEIC影音暫存')
DAILY = os.path.join(BASE, 'daily.json')
AUD = os.path.join(BASE, 'audio', 'daily')
PIP = ['yt-dlp[default]', 'deno', 'imageio-ffmpeg', 'faster-whisper', 'av<16']     # av 16 以上會讓 faster-whisper 讀不到音檔
MODELS = {'base.en': '一般（約 150 MB）', 'small.en': '較準（約 480 MB，比較慢）'}
CHAP_WORDS = 300          # 一章大約幾個字
MAX_UPLOAD = 4 * 1024 ** 3
NOWIN = {'creationflags': 0x08000000} if os.name == 'nt' else {}   # 執行外部程式時不要一直跳黑視窗
PC = socket.gethostname()


class Stop(Exception):
    """要給使用者看的錯誤訊息。"""


_MOD = {}


def load(pattern):
    if pattern not in _MOD:
        ps = sorted(glob.glob(os.path.join(BASE, pattern)))
        if not ps:
            raise Stop('找不到 %s（要和本程式放在同一個資料夾）' % pattern)
        spec = importlib.util.spec_from_file_location('m_' + re.sub(r'\W', '_', pattern, flags=re.A), ps[0])
        m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(m)
        _MOD[pattern] = m
    return _MOD[pattern]


def jm():
    return load('json_merge*.py')


def dt():
    return load('daily_timestamps*.py')


# ───────────────────────── 外部工具 ─────────────────────────

def has(mod):
    try:
        return importlib.util.find_spec(mod) is not None
    except (ImportError, ValueError):
        return False


def ffmpeg():
    if has('imageio_ffmpeg'):
        import imageio_ffmpeg
        try:
            return imageio_ffmpeg.get_ffmpeg_exe()
        except RuntimeError:
            pass
    return shutil.which('ffmpeg')


def deno():
    if has('deno'):
        import deno as d
        try:
            return d.find_deno_bin()
        except (AttributeError, OSError):
            pass
    return shutil.which('deno')


def tools():
    importlib.invalidate_caches()
    return {'yt-dlp': has('yt_dlp'), 'deno': bool(deno()), 'ffmpeg': bool(ffmpeg()), 'faster-whisper': has('faster_whisper')}


def run_cmd(args, on_line=None, env=None):
    """執行外部程式，逐行回報；回傳 (結束代碼, 最後 40 行)。"""
    e = dict(os.environ, PYTHONIOENCODING='utf-8', PYTHONUTF8='1', **(env or {}))
    p = subprocess.Popen(args, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, cwd=BASE, env=e, **NOWIN)
    tail = []
    for raw in p.stdout:
        ln = raw.decode('utf-8', 'replace').rstrip()
        if not ln:
            continue
        tail = (tail + [ln])[-40:]
        if on_line:
            on_line(ln)
    return p.wait(), tail


def ff(args, what):
    exe = ffmpeg()
    if not exe:
        raise Stop('還沒有安裝 ffmpeg，請先按上方的「安裝」。')
    code, tail = run_cmd([exe, '-hide_banner', '-nostdin', '-y', '-v', 'error'] + args)
    if code:
        raise Stop('%s失敗：%s' % (what, tail[-1] if tail else '不明原因'))


# ───────────────────────── 工作資料 ─────────────────────────

LOCK = threading.RLock()                 # 讀寫 job.json
NOW = {'id': None, 'step': '', 'pct': None, 'msg': '', 'log': []}   # 目前正在執行的工作（一次只做一件）


def jdir(i):
    if not re.fullmatch(r'[A-Za-z0-9_-]{1,40}', str(i or '')):
        raise Stop('網址紀錄的編號不對')
    return os.path.join(WORK, i)


def jload(i):
    with LOCK:
        try:
            with open(os.path.join(jdir(i), 'job.json'), encoding='utf-8') as f:
                return json.load(f)
        except FileNotFoundError:
            return {'id': i}


def put_json(path, data):
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False)
    os.replace(tmp, path)


def jset(i, drop=(), **kw):
    with LOCK:
        j = jload(i)
        j.update(kw)
        for k in drop:
            j.pop(k, None)
        os.makedirs(jdir(i), exist_ok=True)
        put_json(os.path.join(jdir(i), 'job.json'), j)
        return j


def say(msg, pct=None):
    NOW['msg'], NOW['pct'] = msg, pct
    if pct is None or not NOW['log'] or NOW['log'][-1] != msg:
        NOW['log'] = (NOW['log'] + [msg])[-60:]


def raw_file(i):
    ps = [p for p in glob.glob(os.path.join(glob.escape(jdir(i)), 'src.*')) if not p.endswith(('.part', '.ytdl', '.json', '.tmp'))]
    return ps[0] if ps else None


def duration(path):
    """音檔長度（秒）。用 ffmpeg 讀，不需要 ffprobe。"""
    exe = ffmpeg()
    if not exe:
        raise Stop('還沒有安裝 ffmpeg，請先按上方的「安裝」。')
    r = subprocess.run([exe, '-hide_banner', '-nostdin', '-i', path], stdin=subprocess.DEVNULL, capture_output=True, **NOWIN)
    m = re.search(r'Duration: (\d+):(\d+):([\d.]+)', r.stderr.decode('utf-8', 'replace'))
    return int(m[1]) * 3600 + int(m[2]) * 60 + float(m[3]) if m else 0.0


# ───────────────────────── daily.json ─────────────────────────

_DJ = {'key': None}
DLOCK = threading.RLock()                # 讀、寫 daily.json 不同時進行（Windows 換檔的瞬間會讀不到）


def daily():
    """唯讀（同一份檔案沒改過就不重讀）。要修改請用 daily_edit。別的工具正在換檔時，等一下再讀。"""
    with DLOCK:
        for n in range(8):
            try:
                st = os.stat(DAILY)
                if _DJ['key'] != (st.st_mtime_ns, st.st_size):
                    with open(DAILY, encoding='utf-8-sig') as f:
                        d = json.load(f)
                    _DJ.update(items=d['items'], key=(st.st_mtime_ns, st.st_size))
                    _DJ['words'] = {norm(v.get('text')) for x in d['items'] for v in x.get('extra_vocab') or [] if isinstance(v, dict)}
                return _DJ['items']
            except (OSError, ValueError):
                if n == 7:
                    raise
                time.sleep(0.4)


norm = lambda s: re.sub(r'\s+', ' ', str(s or '').strip().lower())


def daily_edit(change, prefix):
    """重新讀檔 → 修改 → 備份 → 寫入。寫入前發現檔案被別的程式改過就停下來。"""
    with DLOCK:
        key = lambda: (os.stat(DAILY).st_mtime_ns, os.stat(DAILY).st_size)
        k0 = key()
        with open(DAILY, encoding='utf-8-sig') as f:
            d = json.load(f)
        r = change(d['items'])
        if key() != k0:
            raise Stop('daily.json 剛剛被別的工具改過，這次沒有寫入。請再按一次。')
        jm().backup_main(DAILY, prefix)
        jm().write_main(DAILY, d, compact=True)
        return r


aid = lambda x: 'w%dd8-%d' % (x['week'], x['day'] - 7)


def arts_of(aids):
    s = set(aids or [])
    return [x for x in daily() if isinstance(x.get('day'), int) and x['day'] >= 8 and aid(x) in s] if s else []


def builtin_vols():
    """projects.js 內建的本：{id: (name, code, 已列的專案數)} 與已列的週次。"""
    with open(os.path.join(BASE, 'projects.js'), encoding='utf-8-sig') as f:
        src = f.read()
    V, weeks = {}, set()
    for m in re.finditer(r"\{ id: '(\w+)', name: '([^']*)', code: '(\w+)', list: \[(.*?)\] \}", src):
        ws = [int(n) for n in re.findall(r'\[(\d+),', m.group(4))]
        V[m.group(1)] = (m.group(2), m.group(3), len(ws))
        weeks |= set(ws)
    return V, weeks


def make_book(b, items, week=None):
    """網頁選的本 → 文章的 book 欄位。同名的本已有文章時沿用它的 id 和代號（不會變成兩本）。"""
    b = b or {}
    name = str(b.get('name') or '').strip()
    V, _ = builtin_vols()
    if b.get('id') in V:
        i, (name, code, n) = b['id'], V[b['id']]
    else:
        old = next((x['book'] for x in items if isinstance(x.get('book'), dict) and x['book'].get('name') == name), None)
        i, code, n = (old or b).get('id'), (old or b).get('code'), 0
    if not name or not re.fullmatch(r'work|speak|case|b\w+', str(i or '')) or not re.fullmatch(r'[A-Z]{1,2}', str(code or '')):
        raise Stop('不知道要放哪一本，請重新選一次。')
    nos = [x['book'].get('no') for x in items if isinstance(x.get('book'), dict) and x['book'].get('id') == i and x.get('week') != week]
    return {'id': i, 'name': name, 'code': code, 'no': max([n] + [k for k in nos if isinstance(k, int)]) + 1}


def new_week(items, reserve):
    """還沒用過的週次：避開現有文章、projects.js、Trash，和網頁上已複製提示詞但還沒合併的編號。"""
    used = {x['week'] for x in items if isinstance(x.get('day'), int) and x['day'] >= 8} | builtin_vols()[1] | {int(w) for w in reserve or []}
    try:
        with open(os.path.join(BASE, 'trash-index.json'), encoding='utf-8-sig') as f:
            used |= {int(x['week']) for x in json.load(f).get('items') or [] if int(x.get('day') or 0) >= 8}
    except (OSError, ValueError, KeyError, TypeError):
        pass
    for p in os.listdir(AUD) if os.path.isdir(AUD) else []:
        m = re.match(r'w(\d+)d8-\d+\.mp3$', p, re.I)
        if m:
            used.add(int(m[1]))
    return max(used | {8}) + 1


def timing_note(x):
    """(對到幾句, 全部幾句)"""
    ss = {tuple(s) for s in dt().split_sentences(x.get('passage') or '')}
    return len(ss & {(t.get('from'), t.get('to')) for t in x.get('timing') or []}), len(ss)


def lack(x):
    """文章還缺什麼內容（和網頁「🧩 文章待補」同一套欄位）。"""
    r = [t for k, t in (('zh', '中文翻譯'), ('level', '難度'), ('vocab', '核心單字／片語'), ('questions', '隨堂測驗'), ('presentation_phrases', '句型')) if not x.get(k)]
    n = sum(norm(v.get('word')) not in _DJ['words'] for v in x.get('vocab') or [])
    return r + (['%d 個單字的詳解' % n] if n else [])
