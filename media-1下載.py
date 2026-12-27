# -*- coding: utf-8 -*-
"""media-1下載.py — ① 下載影片的聲音（yt-dlp），或使用電腦裡的檔案；也負責安裝下載需要的工具

原始檔放在暫存資料夾的 src.*，另外轉一份 orig.mp3 給網頁試聽。
由 media-0影音維護.py 呼叫；單獨雙擊這個檔，也會開啟影音維護。
"""
import glob
import json
import os
import re
import sys
from importlib import import_module

_c = import_module('media-共用')
Stop = _c.Stop
NOW = _c.NOW
PIP = _c.PIP
say = _c.say
ff = _c.ff
ffmpeg = _c.ffmpeg
deno = _c.deno
has = _c.has
tools = _c.tools
run_cmd = _c.run_cmd
jdir = _c.jdir
jload = _c.jload
jset = _c.jset
raw_file = _c.raw_file
duration = _c.duration


def clear_src(i):
    for p in glob.glob(os.path.join(glob.escape(jdir(i)), '*')):
        if os.path.basename(p).startswith(('src.', 'orig.', 'clean.', 'sents.', 'words.')):
            os.remove(p)


def after_source(i, src, title):
    say('整理音檔…')
    f = raw_file(i)
    ff(['-i', f, '-vn', '-ac', '1', '-ar', '44100', '-b:a', '96k', os.path.join(jdir(i), 'orig.mp3')], '讀取聲音')
    j = jload(i)
    jset(i, drop=('nr', 'a', 'b', 'chaps', 'cut', 'proof', 'model'), src=src, title=(title or j.get('title') or '未命名')[:120],
         dur=round(duration(os.path.join(jdir(i), 'orig.mp3')), 1), ver=j.get('ver', 0) + 1)


def do_download(i, q):
    url = str(q.get('url') or '').strip()
    if not re.match(r'https?://[^\s]+$', url, re.I):
        raise Stop('網址要以 http:// 或 https:// 開頭')
    t = tools()
    if not t['yt-dlp'] or not t['ffmpeg']:
        raise Stop('還沒有安裝下載工具，請先按上方的「安裝」。')
    os.makedirs(jdir(i), exist_ok=True)
    clear_src(i)
    say('連線中…')
    args = [sys.executable, '-m', 'yt_dlp', '--ignore-config', '--no-playlist', '--newline', '--no-mtime', '-f', 'ba/b', '--match-filter', '!is_live',
            '--ffmpeg-location', ffmpeg(), '--write-info-json', '-o', os.path.join(jdir(i).replace('%', '%%'), 'src.%(ext)s')]
    if deno():
        args += ['--js-runtimes', 'deno:' + deno()]

    def line(s):
        m = re.search(r'\[download\]\s+([\d.]+)%', s)
        if m:
            say('下載中', float(m[1]))
        else:
            NOW['log'] = (NOW['log'] + [s[:300]])[-60:]
    code, tail = run_cmd(args + ['--', url], line)
    if code or not raw_file(i):
        e = next((s for s in reversed(tail) if 'ERROR' in s), tail[-1] if tail else '不明原因')
        raise Stop('下載失敗：%s\n可以先按「更新工具」再試一次；還是不行，就自己下載後用「選電腦裡的檔案」。' % re.sub(r'^ERROR:\s*', '', e)[:400])
    title = ''
    try:
        with open(os.path.join(jdir(i), 'src.info.json'), encoding='utf-8') as f:
            title = json.load(f).get('title') or ''
    except (OSError, ValueError):
        pass
    after_source(i, 'url', re.sub(r'\s+', ' ', title).strip())


def do_install(i, q):
    say('安裝／更新工具（第一次約 100 MB，請等一下）…')
    code, tail = run_cmd([sys.executable, '-m', 'pip', 'install', '--upgrade', '--upgrade-strategy', 'only-if-needed', '--disable-pip-version-check'] + (PIP if not has('faster_whisper') else PIP[:3]),
                         lambda s: say(s[:120]))
    if code:
        raise Stop('安裝失敗：' + next((s for s in reversed(tail) if 'ERROR' in s), tail[-1] if tail else ''))
    if not all(tools().values()):
        raise Stop('安裝好了，但還找不到工具。請關掉這個工具的黑色視窗，再雙擊開啟一次。')


if __name__ == '__main__':
    import_module('media-0影音維護').run()
