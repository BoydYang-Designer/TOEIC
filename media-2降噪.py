# -*- coding: utf-8 -*-
"""media-2降噪.py — ② 降噪（強度 0–30 可調）、只取影片的一段

每次都從原始檔重新處理，所以可以一直換強度試聽，不會越做越糟。
由 media-0影音維護.py 呼叫；單獨雙擊這個檔，也會開啟影音維護。
"""
import os
from importlib import import_module

_c = import_module('media-共用')
Stop = _c.Stop
say = _c.say
ff = _c.ff
jdir = _c.jdir
jload = _c.jload
jset = _c.jset
raw_file = _c.raw_file


def nr_filter(nr):
    """強度 0–30 → ffmpeg 濾鏡：切掉低頻轟隆聲，再壓低固定雜音（冷氣、電流、底噪）。"""
    return ['-af', 'highpass=f=70,afftdn=nr=%d:nf=-35:tn=1' % nr] if nr else []


def do_clean(i, q):
    f, j = raw_file(i), jload(i)
    if not f:
        raise Stop('請先下載聲音。')
    nr = max(0, min(30, int(q.get('nr') or 0)))
    a = max(0.0, float(q.get('a') or 0))
    b = float(q.get('b') or 0) or j['dur']
    b = min(b, j['dur'])
    if b - a < 1:
        raise Stop('開始和結束的時間不對。')
    say('降噪中…' if nr else '處理中…')
    ff(['-ss', '%.3f' % a, '-t', '%.3f' % (b - a), '-i', f, '-vn'] + nr_filter(nr) + ['-ac', '1', '-ar', '44100', '-b:a', '96k', os.path.join(jdir(i), 'clean.mp3')], '降噪')
    same = (j.get('a'), j.get('b')) == (a, b)      # 只改降噪強度：時間沒變，已經做好的文字留著
    jset(i, drop=() if same else ('chaps', 'cut', 'proof'), nr=nr, a=a, b=b, ver=j.get('ver', 0) + 1)


if __name__ == '__main__':
    import_module('media-0影音維護').run()
