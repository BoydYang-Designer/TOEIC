# -*- coding: utf-8 -*-
"""media-3轉文字.py — ③ 語音轉文字（faster-whisper，在這台電腦執行，不用付費、不用 token）

聽寫結果切成句子存在 sents.json（含每句的時間），再交給 media-4分章.py 建議切點。
由 media-0影音維護.py 呼叫；單獨雙擊這個檔，也會開啟影音維護。
"""
import os
import re
import subprocess
from importlib import import_module

_c = import_module('media-共用')
Stop = _c.Stop
MODELS = _c.MODELS
CHAP_WORDS = _c.CHAP_WORDS
say = _c.say
has = _c.has
ffmpeg = _c.ffmpeg
NOWIN = _c.NOWIN
dt = _c.dt
jdir = _c.jdir
jload = _c.jload
jset = _c.jset
put_json = _c.put_json
_cut = import_module('media-4分章')
_WM = {}                    # 載入過的辨識模型


ABBR = re.compile(r'(?:\b(?:mr|ms|mrs|dr|inc|co|ltd|no|vs|st|jr|sr)|(?:\b[A-Za-z]\.)+[A-Za-z])\.$', re.I)


def to_sents(words):
    """[(起, 迄, 字)] → 句子 [{t0, t1, text, n 字數, gap 前面停多久}]。沒有標點的長段在停頓處切開。"""
    out, cur = [], []

    def flush():
        if cur:
            t = re.sub(r'\s+', ' ', ''.join(w[2] for w in cur)).strip()
            out.append({'t0': round(cur[0][0], 2), 't1': round(cur[-1][1], 2), 'text': t, 'n': len(t.split()),
                        'gap': round(cur[0][0] - (out[-1]['t1'] if out else 0), 2)})
            cur.clear()
    for k, w in enumerate(words):
        cur.append(w)
        nx = words[k + 1] if k + 1 < len(words) else None
        t = w[2].strip()
        if not nx or re.search(r'[.!?]["\')”’]*$', t) and not ABBR.search(t) and re.match(r'["\'(“‘]*[A-Z0-9]', nx[2].strip()) \
                or len(cur) >= 40 and nx[0] - w[1] > 0.5 or len(cur) >= 80:
            flush()
    return out


def do_text(i, q):
    j = jload(i)
    mp3 = os.path.join(jdir(i), 'clean.mp3')
    if not os.path.isfile(mp3):
        raise Stop('請先做「降噪」。')
    name = q.get('model') if q.get('model') in MODELS else 'base.en'
    if not has('faster_whisper'):
        raise Stop('還沒有安裝語音辨識，請先按上方的「安裝」。')
    say('載入語音辨識（第一次用這個模型會先下載，請等幾分鐘）…')
    model = _WM.get(name) or dt().load_model(name)
    _WM[name] = model
    exe = ffmpeg()
    if not exe:
        raise Stop('還沒有安裝 ffmpeg，請先按上方的「安裝」。')
    r = subprocess.run([exe, '-v', 'error', '-nostdin', '-i', mp3, '-f', 'f32le', '-ac', '1', '-ar', '16000', '-'], stdin=subprocess.DEVNULL, capture_output=True, **NOWIN)
    import numpy as np                       # 自己用 ffmpeg 解碼，不受 av 套件版本影響
    segs, info = model.transcribe(np.frombuffer(r.stdout, dtype=np.float32), language='en', word_timestamps=True, beam_size=5, condition_on_previous_text=False, vad_filter=True)
    words, total = [], max(1, info.duration)
    for s in segs:
        words += [(w.start, w.end, w.word) for w in s.words or [] if w.word.strip()]
        say('轉文字 %d:%02d／%d:%02d' % (s.end // 60, s.end % 60, total // 60, total % 60), min(99, s.end / total * 100))
    if not words:
        raise Stop('沒有聽到英文。請確認影片裡有人說英文，或把降噪調弱再試。')
    S = to_sents(words)
    put_json(os.path.join(jdir(i), 'sents.json'), S)
    j = jset(i, drop=('chaps', 'cut', 'proof'), model=name)
    jset(i, chaps=_cut.build_chaps(j, S, _cut.suggest(S, CHAP_WORDS)))


if __name__ == '__main__':
    import_module('media-0影音維護').run()
