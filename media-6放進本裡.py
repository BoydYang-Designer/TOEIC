# -*- coding: utf-8 -*-
"""media-6放進本裡.py — ⑥ 切成每章一個 mp3、寫進 daily.json；也負責把專案改放別的本

改本只改文章的 book 欄位，文章編號、mp3 檔名、學習紀錄都不變。寫 daily.json 前都會先備份到 backup/。
由 media-0影音維護.py 呼叫；單獨雙擊這個檔，也會開啟影音維護。
"""
import os
from importlib import import_module

_c = import_module('media-共用')
Stop = _c.Stop
AUD = _c.AUD
say = _c.say
ff = _c.ff
jm = _c.jm
jload = _c.jload
jset = _c.jset
raw_file = _c.raw_file
daily = _c.daily
daily_edit = _c.daily_edit
arts_of = _c.arts_of
builtin_vols = _c.builtin_vols
make_book = _c.make_book
new_week = _c.new_week
nr_filter = import_module('media-2降噪').nr_filter


def do_put(i, q):
    j, f = jload(i), raw_file(i)
    if arts_of(j.get('aids')):
        raise Stop('這支影片已經放進本裡了。')
    if not j.get('proof') or not f:
        raise Stop('請先完成校對。')
    ch = [c for c in j['chaps'] if not c['skip']]
    title = str(q.get('title') or j.get('title') or '未命名').strip()[:120]
    for k, c in enumerate(ch, 1):
        er, _ = jm().split_problems(c['text'])
        if er:
            raise Stop('第 %d 章：%s' % (k, er[0]))
    items = daily()
    wk = new_week(items, q.get('reserve'))
    ids = ['w%dd8-%d' % (wk, k) for k in range(1, len(ch) + 1)]
    os.makedirs(AUD, exist_ok=True)
    made = []
    try:
        for k, (c, a) in enumerate(zip(ch, ids)):
            say('切 mp3：第 %d／%d 章' % (k + 1, len(ch)), k / len(ch) * 100)
            out = os.path.join(AUD, a + '.mp3')
            if os.path.exists(out):
                raise Stop('audio/daily 已經有 %s.mp3，沒有覆蓋。' % a)
            made.append(out)
            ff(['-ss', '%.3f' % (j['a'] + c['t0']), '-t', '%.3f' % (c['t1'] - c['t0']), '-i', f, '-vn'] + nr_filter(j['nr'])
               + ['-ac', '1', '-ar', '44100', '-b:a', '64k', '-map_metadata', '-1', out], '切 mp3 ')
        say('寫入 daily.json…')

        def add(L):
            if any(x.get('week') == wk and x.get('day', 0) >= 8 for x in L):
                raise Stop('編號 w%dd8 剛被用掉，請再按一次。' % wk)
            bk = make_book(q.get('book'), L)
            for k, (c, a) in enumerate(zip(ch, ids), 1):
                tag = c['title'] or (title if len(ch) == 1 else '%s (%d/%d)' % (title, k, len(ch)))
                L.append({'id': a, 'week': wk, 'day': 7 + k, 'tag': tag, 'project': title, 'book': dict(bk), 'type': 'Listening', 'passage': c['text'],
                          'zh': '', 'vocab': [], 'questions': [], 'presentation_phrases': [], 'timing': []})
            L.sort(key=lambda x: (x['week'], x['day']))
        daily_edit(add, 'daily')
    except BaseException:
        for p in made:                         # 沒有寫進 daily.json 就不留下孤兒 mp3
            if os.path.exists(p):
                os.remove(p)
        raise
    jset(i, aids=ids, title=title)


def do_move(i, q):
    """整個專案改放別的本：只改 book 欄位。"""
    w = int(q.get('week') or 0)

    def ch(L):
        xs = [x for x in L if x.get('week') == w and x.get('day', 0) >= 8]
        if not xs or w in builtin_vols()[1]:
            raise Stop('這個專案不能從這裡改本。')
        bk = make_book(q.get('book'), L, w)
        if (xs[0].get('book') or {}).get('id') == bk['id']:
            raise Stop('已經在「%s」裡了。' % bk['name'])
        for x in xs:
            x['book'] = dict(bk)
    daily_edit(ch, 'daily')


if __name__ == '__main__':
    import_module('media-0影音維護').run()
