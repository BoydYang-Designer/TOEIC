# -*- coding: utf-8 -*-
"""clips_文章片段清單.py — 判斷「單字的文章那一句」能不能直接播文章 mp3，寫進 audio/daily/clips.json

平常不用自己執行：對時（daily_timestamps_文章對時.py）和「更新音檔清單」（scan_audio_更新音檔索引.py）會自動呼叫。
每一句「播放起點／終點」在對時的時候就用 mp3 的音量算好（annotate），存在 timing 的 clip；daily.json 不再存整條音量資料。
auto_speech_產生語音mp3.py 也用同一套判斷：能播文章的句子不列入「缺 mp3」。
雙擊執行＝重新判斷一次並顯示結果。只讀 daily.json 和檔案大小，不讀、不產生、不移動任何 mp3。

clips.json：{ v, items: { 句子識別碼: [文章id, timing 第幾段（0 起）, start, end, 播放起點, 播放終點] } }（網頁 clip.js 使用）

每一句的判斷：
  clip  能播文章：對時正常，而且這一句前後都有安靜的地方（切得乾淨）
  wait  文章還沒準備好：缺文章 mp3、還沒對時、文稿改過，或文章 mp3 換過還沒重新對時 → 先不錄，對時後再判斷
  rec   切不乾淨或對時可疑 → 要另外錄
規則：清單裡已經有的句子，條件沒變就維持原樣；本來就有自錄 mp3、又不在清單裡的句子，照舊播自錄的。
"""
import json
import math
import os
import re
import sys
import time

OUT = os.path.join('audio', 'daily', 'clips.json')
VOCAB = os.path.join('audio', 'daily', 'vocab')
HOP = 0.05
_ABBR = {'mr', 'ms', 'mrs', 'dr', 'inc', 'co', 'ltd', 'no', 'vs', 'st', 'jr', 'sr'}


def _norm(s):
    return re.sub(r'\s+', ' ', str(s or '').strip().lower())


def sent_id(text):
    """必須與 auto_speech_產生語音mp3.py 的 sent_id、notes.js 的 dnSentId 完全一致，不要改。"""
    k = _norm(text).replace('\u2019', "'").replace('\u2018', "'").replace('\u201c', '"').replace('\u201d', '"')
    h = 0xCBF29CE484222325
    for b in k.encode('utf-8'):
        h = ((h ^ b) * 0x100000001B3) & 0xFFFFFFFFFFFFFFFF
    return ('%016x' % h)[:12]


def _slug(text):
    """舊檔名：必須與 auto_speech_產生語音mp3.py 的 slug 完全一致，不要改。"""
    k = _norm(text)
    s = re.sub(r'[^a-z0-9]+', '-', k).strip('-')
    if s and len(s) <= 40:
        return s
    h = 0x811C9DC5
    for b in k.encode('utf-8'):
        h = ((h ^ b) * 0x01000193) & 0xFFFFFFFF
    return s[:40].rstrip('-') + ('-' if s else '') + ('%08x' % h)[:6]


def art_id(x):
    w, d = int(x['week']), int(x['day'])
    return 'w%dd8-%d' % (w, d - 7) if d >= 8 else 'w%dd%d' % (w, d)


def split_sentences(text):
    """與 daily_timestamps_文章對時.py、timing.js 的切句規則相同。"""
    res, pos = [], 0
    for line in text.split('\n'):
        st = 0
        cuts = []
        for m in re.finditer(r'(?<=[.!?])\s+(?=[A-Z"\'(])', line):
            ws = line[st:m.start()].split()
            last = ws[-1] if ws else ''
            if last.rstrip('.').lower() in _ABBR or re.fullmatch(r'(?:[A-Za-z]\.){2,}', last):
                continue
            cuts.append((st, m.start()))
            st = m.end()
        cuts.append((st, len(line)))
        for a, b in cuts:
            seg = line[a:b]
            lead = len(seg) - len(seg.lstrip())
            seg = seg.strip()
            if seg:
                res.append((pos + a + lead, pos + a + lead + len(seg)))
        pos += len(line) + 1
    return res


def _ready(root, x):
    """這篇的 mp3、對時、播放起點終點（timing 的 clip）都在，而且互相符合。"""
    T, P = x.get('timing'), x.get('prosody') or {}
    f = os.path.join(root, x['audio']) if x.get('audio') else os.path.join(root, 'audio', 'daily', art_id(x) + '.mp3')
    try:
        size = os.path.getsize(f)
    except OSError:
        return False
    if size < 1000 or not isinstance(T, list) or not T or not P.get('src') or any('clip' not in t for t in T):
        return False
    if P['src'] != size:   # 對時之後又換過 mp3
        return False
    try:
        return all(t['start'] < t['end'] for t in T) and {(t['from'], t['to']) for t in T} <= set(split_sentences(x['passage']))
    except (KeyError, TypeError):
        return False


def _cut(passage, T, V, i, thr):
    """第 i 段 → [播放起點, 播放終點]；不適合時回傳 None。播到真的安靜為止（對時的 end 常常早 0.3～0.6 秒），但不碰到隔壁句。"""
    N, t = len(V), T[i]
    S, E = t['start'], t['end']
    n, d = len(re.findall(r"[A-Za-z0-9][\w'’-]*", passage[t['from']:t['to']])), E - S
    if d < 0.5 or n / d > 5.5 or (n > 2 and n / d < 1):   # 太短、每秒字數不合理：對時可疑
        return None

    def quiet(f):
        return f >= N or f < 0 or V[f] <= thr
    nx = T[i + 1]['start'] if i + 1 < len(T) else N * HOP + 0.3
    pv = T[i - 1]['end'] if i else -0.3
    f, lim = int((E - 0.05) / HOP), int((nx + 0.1) / HOP)
    while f <= lim and not quiet(f):
        f += 1
    if f > lim:
        return None
    while True:   # 安靜不到 0.2 秒又有短短一聲（句尾的 t、s）：再往後
        g = f
        while quiet(g) and g < N:
            g += 1
        if g >= N or g - f > 3:
            break
        h = g
        while not quiet(h):
            h += 1
        if h - g > 5 or h * HOP > nx - 0.05:
            break
        f = h
    g = f
    while g < N and quiet(g):
        g += 1
    t1 = f * HOP + min(0.15, (g - f) * HOP * 0.6) if g < N else min(N * HOP, f * HOP + 0.25)
    b, lo = int((S + 0.05) / HOP), int((pv - 0.1) / HOP)
    while b >= lo and not quiet(b):
        b -= 1
    if b < lo:
        return None
    e = b
    while e >= 0 and quiet(e):
        e -= 1
    t0 = max(0, min(S, (b + 1) * HOP) - min(0.1, (b - e) * HOP * 0.6)) if b >= 0 else 0
    return None if t1 < E - 0.1 or t1 - t0 < 0.4 else [round(t0, 2), round(t1, 2)]


def _soft(W, nxt, V):
    """每個字和下一個字之間：連著念的地方，附近最小聲的那一格（網頁 sentcut.js 把長句切小段時用，兩邊算法要一致）。
    W＝這一句的逐字時間、nxt＝下一句的第一個字。一個字一個字元：數字＝從空檔中點前 0.1 秒起算第幾格，-＝有停頓或沒有資料。"""
    out = []
    for p, q in zip(W, W[1:] + nxt):
        a, b = p[3], max(p[3], q[2])
        mid, best, lo = (a + b) / 2, None, math.inf
        k0 = k = math.ceil((mid - 0.1) / HOP - 0.5)
        while b - a < 0.12 and (k + 0.5) * HOP <= mid + 0.1:
            if 0 <= k < len(V):
                s = V[k] + abs((k + 0.5) * HOP - mid) * 60
                if s < lo:
                    best, lo = k - k0, s
            k += 1
        out.append('-' if best is None else str(best))
    return ''.join(out).ljust(len(W), '-')


def annotate(passage, timing, vol):
    """對時的時候呼叫：用整個 mp3 的音量（每 0.05 秒一格，0–100）算好需要的結果，寫進每一句，音量本身就不用存。
    clip＝[播放起點, 播放終點]，切不乾淨或對時可疑是 []；cut＝長句切小段用（見 _soft），沒有逐字時間的句子沒有。"""
    thr = max(12, sorted(vol)[len(vol) // 20] + 5)   # 安靜的標準：有背景聲的文章放寬一點
    for i, t in enumerate(timing):
        t['clip'] = _cut(passage, timing, vol, i, thr) or []
        t.pop('cut', None)
        if t.get('words'):
            t['cut'] = _soft(t['words'], (timing[i + 1].get('words') or [])[:1] if i + 1 < len(timing) else [], vol)


def build(root, items=None):
    """→ (clips, state)。state：{句子識別碼: 'clip'／'wait'／'rec'}，只含文章裡的句子。只計算，不寫檔。"""
    root = str(root)
    if items is None:
        with open(os.path.join(root, 'daily.json'), encoding='utf-8-sig') as f:
            j = json.load(f)
        items = j['items'] if isinstance(j, dict) else j
    try:
        with open(os.path.join(root, OUT), encoding='utf-8') as f:
            prev = json.load(f)['items']
    except (OSError, ValueError, KeyError, TypeError):
        prev = {}
    files = set()
    if os.path.isdir(os.path.join(root, VOCAB)):
        with os.scandir(os.path.join(root, VOCAB)) as it:
            files = {e.name for e in it if e.name.endswith('.mp3') and e.stat().st_size > 1000}
    own = {m[1] for m in (re.search(r'-([0-9a-f]{12})\.mp3$', n) for n in files) if m}
    clips, state, keep = {}, {}, {}
    for x in items:
        if not isinstance(x, dict) or 'week' not in x or 'day' not in x or x.get('library') or not x.get('passage'):
            continue
        a, p = art_id(x), x['passage']
        ok = _ready(root, x)
        at = {(t['from'], t['to']): i for i, t in enumerate(x['timing'])} if ok else {}
        for r in split_sentences(p):
            s = p[r[0]:r[1]]
            k = sent_id(s)
            if not ok:
                state.setdefault(k, 'wait')
                continue
            i = at.get(r)
            c = x['timing'][i]['clip'] if i is not None else None
            if c and k not in prev and (k in own or _slug(s) + '.mp3' in files):   # 已有自錄 mp3：照舊播自錄的
                c = None
            if not c:
                if state.get(k) != 'clip':
                    state[k] = 'rec'
                continue
            t = x['timing'][i]
            c = [a, i, t['start'], t['end']] + c
            if prev.get(k) == c:   # 沒有變：維持原本選的那一篇
                keep[k] = c
            clips.setdefault(k, c)
            state[k] = 'clip'
    clips.update(keep)
    return clips, state


def update(root, items=None, log=print):
    """重新判斷並寫入 clips.json（內容沒變就不寫）。"""
    clips, state = build(root, items)
    path = os.path.join(str(root), OUT)
    try:
        with open(path, encoding='utf-8') as f:
            old = json.load(f)['items']
    except (OSError, ValueError, KeyError, TypeError):
        old = None
    n = list(state.values())
    if old != clips:
        tmp = path + '.tmp'
        with open(tmp, 'w', encoding='utf-8', newline='\n') as f:
            json.dump({'v': int(time.time()), 'items': clips}, f, separators=(',', ':'))
        os.replace(tmp, path)
    old = old or {}
    add, gone = len(set(clips) - set(old)), len(set(old) - set(clips))
    log('文章原句：%d 句直接播文章 mp3（這次新增 %d、移除 %d）；不適合直接播 %d 句；等文章對時 %d 句'
        % (len(clips), add, gone, n.count('rec'), n.count('wait')))
    return clips, state


if __name__ == '__main__':
    try:
        update(os.path.dirname(os.path.abspath(__file__)))
    except Exception:
        import traceback
        traceback.print_exc()
    try:
        input('\n按 Enter 關閉視窗…')
    except (EOFError, RuntimeError):
        pass
