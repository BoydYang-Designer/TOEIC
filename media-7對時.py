# -*- coding: utf-8 -*-
"""media-7對時.py — ⑦ 對時並更新音檔清單

直接執行原本的 daily_timestamps_文章對時.py 和 scan_audio_更新音檔索引.py，只是把它們的提示視窗改成顯示在網頁上。
由 media-0影音維護.py 呼叫；單獨雙擊這個檔，也會開啟影音維護。
"""
import glob
import os
import re
import sys
from importlib import import_module

_c = import_module('media-共用')
Stop = _c.Stop
BASE = _c.BASE
WORK = _c.WORK
AUD = _c.AUD
DAILY = _c.DAILY
NOW = _c.NOW
say = _c.say
run_cmd = _c.run_cmd
jm = _c.jm
dt = _c.dt
jload = _c.jload
arts_of = _c.arts_of
timing_note = _c.timing_note
aid = _c.aid


_STUB = r"""
import sys, runpy, builtins, tkinter as tk
from tkinter import messagebox
class T:
    def __getattr__(s, n): return lambda *a, **k: None
tk.Tk = T
for n in ('showinfo', 'showwarning', 'showerror'): setattr(messagebox, n, lambda t='', m='', **k: print('【%s】%s' % (t, m)))
builtins.input = lambda *a: ''
p = sys.argv[1]; sys.argv = sys.argv[1:]
runpy.run_path(p, run_name='__main__')
"""


def do_timing(i, q):
    aids = jload(i).get('aids') or q.get('aids') or []
    xs = arts_of(aids)
    if not xs:
        raise Stop('請先放進本裡。')
    miss = [aid(x) for x in xs if not os.path.isfile(os.path.join(AUD, aid(x) + '.mp3'))]
    if miss:
        raise Stop('audio/daily 找不到 %s.mp3（如果是在另一台電腦做的，請先 Pull）。' % miss[0])
    jm().backup_main(DAILY, 'daily')
    n = [0]

    def line(s):
        m = re.match(r'=====\s*(\S+)', s)
        if m:
            n[0] += 1
            say('對時 %d／%d：%s' % (n[0], len(xs), m[1]), (n[0] - 1) / len(xs) * 100)
        else:
            NOW['log'] = (NOW['log'] + [s[:300]])[-60:]
    tp, stub = dt().__file__, os.path.join(WORK, 'run_timing.py')
    with open(stub, 'w', encoding='utf-8') as f:
        f.write(_STUB)
    code, tail = run_cmd([sys.executable, stub, tp, '--json', DAILY] + [os.path.join(AUD, aid(x) + '.mp3') for x in xs], line)
    if code or any('Traceback' in s for s in tail):
        raise Stop('對時失敗：' + (tail[-1] if tail else '不明原因'))
    say('更新音檔清單…')
    ps = sorted(glob.glob(os.path.join(BASE, 'scan_audio*.py')))
    code, tail = run_cmd([sys.executable, ps[0]]) if ps else (1, ['找不到 scan_audio_更新音檔索引.py'])
    if code:
        raise Stop('對時已完成，但更新音檔清單失敗：' + (tail[-1] if tail else ''))
    if not all(timing_note(x)[0] for x in arts_of(aids)):
        raise Stop('有文章一句都沒對到。請確認文字和聲音是同一段。')


if __name__ == '__main__':
    import_module('media-0影音維護').run()
