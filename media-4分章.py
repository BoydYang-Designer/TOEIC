# -*- coding: utf-8 -*-
"""media-4分章.py — ④ 太長的音檔分章

依停頓和字數建議切點，由你在網頁試聽、增減切點、改章名、略過不要的章；確認後才會切 mp3（media-6放進本裡.py）。
切點一定在兩句中間，不會把一句話切斷。
由 media-0影音維護.py 呼叫；單獨雙擊這個檔，也會開啟影音維護。
"""
import json
import os
from importlib import import_module

_c = import_module('media-共用')
Stop = _c.Stop
jdir = _c.jdir
jload = _c.jload
jset = _c.jset
arts_of = _c.arts_of


def sents_of(i):
    try:
        with open(os.path.join(jdir(i), 'sents.json'), encoding='utf-8') as f:
            return json.load(f)
    except FileNotFoundError:
        return []


def suggest(S, target):
    """建議的切點（每章從第幾句開始）：每章接近 target 字，優先切在停頓較久的地方。"""
    total = sum(s['n'] for s in S)
    k = max(1, round(total / target)) if target else 1
    if k == 1 or len(S) < 2:
        return [0]
    cuts, cum, acc = [0], [], 0
    for s in S:
        cum.append(acc)
        acc += s['n']
    for c in range(1, k):
        want = total * c / k
        cand = [n for n in range(cuts[-1] + 1, len(S)) if abs(cum[n] - want) <= total / k * 0.35]
        if not cand:
            cand = [min(range(cuts[-1] + 1, len(S)), key=lambda n: abs(cum[n] - want))] if cuts[-1] + 1 < len(S) else []
        if cand:
            cuts.append(max(cand, key=lambda n: min(S[n]['gap'], 3) - abs(cum[n] - want) / (total / k) * 2))
    return cuts


def para(S):
    """句子 → 分段的文章：停頓較久、或已經滿 5 句就換段。"""
    ps, cur = [], []
    for k, s in enumerate(S):
        if cur and (len(cur) >= 5 or len(cur) >= 2 and s['gap'] >= 0.9) and len(S) - k >= 2:
            ps.append(' '.join(cur))
            cur = []
        cur.append(s['text'])
    return '\n\n'.join(ps + [' '.join(cur)])


def build_chaps(j, S, cuts, titles=None, skips=None):
    """切點 → 章。句子範圍沒變的章，保留已經校對過的文字。"""
    cuts = sorted({c for c in cuts if 0 <= c < len(S)} | {0})
    old = {(c['s'], c['e']): c for c in j.get('chaps') or []}
    end, out = float(j['b']) - float(j['a']), []
    for k, s in enumerate(cuts):
        e = cuts[k + 1] if k + 1 < len(cuts) else len(S)
        t0 = max(0, S[s]['t0'] - 0.3) if s == 0 else (S[s - 1]['t1'] + S[s]['t0']) / 2     # 切在兩句中間
        t1 = min(end, S[e - 1]['t1'] + 0.6) if e == len(S) else (S[e - 1]['t1'] + S[e]['t0']) / 2
        o = old.get((s, e))
        out.append({'s': s, 'e': e, 't0': round(t0, 2), 't1': round(t1, 2), 'n': sum(x['n'] for x in S[s:e]),
                    'title': str((titles or {}).get(str(s)) or '').strip()[:120], 'skip': bool((skips or {}).get(str(s))), 'text': o['text'] if o else para(S[s:e])})
    return out


def do_cut(i, q):
    """分章：{target} 重新建議；{cuts, titles, skips} 存使用者調整後的切點；ok＝確認分章。"""
    j, S = jload(i), sents_of(i)
    if not S or not j.get('chaps'):
        raise Stop('請先轉文字。')
    if j.get('aids') and arts_of(j['aids']):
        raise Stop('文章已經放進本裡，不能再改分章。')
    if q.get('target') is not None:
        ch = build_chaps(j, S, suggest(S, max(0, int(q['target']))))
    else:
        ch = build_chaps(j, S, [int(c) for c in q.get('cuts') or []], q.get('titles'), q.get('skips'))
    if q.get('ok') and all(c['skip'] for c in ch):
        raise Stop('每一章都選了「不要」，至少要留一章。')
    jset(i, drop=('proof',) if q.get('ok') else ('proof', 'cut'), chaps=ch, **({'cut': 1} if q.get('ok') else {}))


if __name__ == '__main__':
    import_module('media-0影音維護').run()
