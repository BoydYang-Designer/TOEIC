# -*- coding: utf-8 -*-
"""media-5校對.py — ⑤ 存你在網頁上校對後的文字；按「校對完成」時檢查

由 media-0影音維護.py 呼叫；單獨雙擊這個檔，也會開啟影音維護。
"""
import re
from importlib import import_module

_c = import_module('media-共用')
Stop = _c.Stop
LOCK = _c.LOCK
jm = _c.jm
jload = _c.jload
jset = _c.jset


def tidy(t):
    t = jm()._ODD_WS.sub(' ', str(t or '').replace('\r', '').replace('\u00a0', ' '))
    t = '\n'.join(re.sub(r'[ \t]+', ' ', ln).strip() for ln in t.split('\n'))
    return re.sub(r'\n{3,}', '\n\n', t).strip()


def do_proof(i, q):
    """存校對後的文字；ok＝校對完成。"""
    with LOCK:
        j = jload(i)
        by = {str(c['s']): c for c in j.get('chaps') or []}
        for s, v in (q.get('chaps') or {}).items():
            if s in by:
                by[s]['title'] = str(v.get('title') or '').strip()[:120]
                by[s]['text'] = tidy(v.get('text')) if q.get('ok') else str(v.get('text') or '')
        if q.get('ok'):
            for c in by.values():
                if not c['skip'] and not c['text']:
                    raise Stop('有一章沒有文字。不要這一章的話，請回「分章」選「不要」。')
                if not c['skip'] and re.search(r'[\u4e00-\u9fff]', c['text']):
                    raise Stop('文章裡有中文字，請只留英文原文（中文翻譯是最後一步才做）。')
        jset(i, drop=() if q.get('ok') else ('proof',), chaps=j.get('chaps'), **({'proof': 1} if q.get('ok') else {}))


if __name__ == '__main__':
    import_module('media-0影音維護').run()
