#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
remove_extra.py — 從 daily.json 的 extra_vocab 移除指定單字／片語的詳解

【雙擊使用】放在 daily.json 同一個資料夾，雙擊執行：
    1. 輸入要移除的字（例如 apples），可以一個接一個輸入，直接按 Enter 結束
    2. 會列出找到的項目：
         「完全相同」＝你輸入的那個字（預設只移除這些）
         「相近」    ＝單複數或原形相同的字（例如輸入 apples 時的 apple），要不要一起刪由你選編號
    3. 確認後才會移除，並先自動備份 daily.json

    例：apple 已入庫，後來又遇到 apples，只想刪 apples
        → 輸入 apples → 直接按 Enter（只移除「完全相同」的 apples，apple 不會動）

【命令列（進階）】
    python remove_extra.py apples            預覽（只列出，不改檔）
    python remove_extra.py apples --apply    只移除「完全相同」的項目（會先備份）
    加 --delete-audio 一併刪除這個詞專屬的 mp3；--json 路徑、--root 路徑 可指定位置

注意：
    · 這支程式只處理 daily.json（和音檔）。網頁裡的「入庫彙整」「新單字」是存在瀏覽器裡的，要到網頁刪。
    · 輸入的字只出現在別的字的「屈折變化／衍生字」裡時，那是別的字詳解的一部分，這裡只提示、不會動。
"""
import argparse, glob, json, os, re, shutil, sys, time

# Windows 黑視窗常是 cp950：印不出的字元改成 ?，不要整個程式崩潰
for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(errors='replace')
    except Exception:
        pass

# ---- 與網頁 notes.js 的 dnKey 同一套：單複數視為同字 ----
DN_STOP = {'news', 'series', 'species', 'this', 'does', 'has', 'was', 'yes', 'its', 'plus', 'thus', 'means', 'always',
           'perhaps', 'sometimes', 'whereas', 'physics', 'economics', 'analytics', 'logistics', 'headquarters', 'goods'}


def norm(s):
    return re.sub(r'\s+', ' ', str(s or '')).strip().lower()


def sg(w):
    if len(w) < 4 or w in DN_STOP or not re.fullmatch(r'[a-z]+', w):
        return w
    if re.search(r'[^aeiou]ies$', w) and len(w) > 4:
        return w[:-3] + 'y'
    if re.search(r'(sses|shes|ches|xes)$', w):
        return w[:-2]
    if w.endswith('s') and not re.search(r'(ss|us|is)$', w):
        return w[:-1]
    return w


def key(s):
    return re.sub(r'[a-z]+', lambda m: sg(m.group(0)), norm(s))


def etext(e):
    return str(e.get('text', e.get('word')) or '') if isinstance(e, dict) else ''


def where(cont):
    return 'week %s / day %s%s' % (cont.get('week'), cont.get('day'), '（TSL 字庫）' if cont.get('library') else '')


def collect(node, out=None):
    """所有 extra_vocab 項目：[(所在物件, 項目)]"""
    out = [] if out is None else out
    if isinstance(node, dict):
        ev = node.get('extra_vocab')
        if isinstance(ev, list):
            for e in ev:
                if isinstance(e, dict):
                    out.append((node, e))
        for v in node.values():
            collect(v, out)
    elif isinstance(node, list):
        for v in node:
            collect(v, out)
    return out


def classify(items, target):
    k = key(target)
    exact, similar, mention = [], [], []
    for cont, e in items:
        t = norm(etext(e))
        if not t:
            continue
        if t == target:
            exact.append((cont, e))
            continue
        lem = norm(e.get('lemma'))
        if key(t) == k or (lem and (lem == target or key(lem) == k)):
            similar.append((cont, e))
            continue
        # 只出現在別的字的屈折變化／衍生字裡：提示用
        for blk in ('forms', 'derived'):
            for o in (e.get(blk) or []):
                if isinstance(o, dict) and (norm(o.get('w')) == target):
                    mention.append((cont, e, blk))
    return exact, similar, mention


def find_audio(root, texts):
    ss = set()
    for t in texts:
        p = norm(t)
        ss |= {p.replace(' ', '-'), p.replace(' ', '_'), p.replace(' ', ''), p}
    out = []
    for sub in ('audio/daily/vocab', 'audio/daily/words'):
        d = os.path.join(root, *sub.split('/'))
        if not os.path.isdir(d):
            continue
        for fn in sorted(os.listdir(d)):
            base = os.path.splitext(fn)[0].lower()
            # 檔名＝詞的完整寫法，後面最多接一個短後綴（_e1、_c2、_ctx…）；更長的詞不會被誤抓
            if fn.lower().endswith('.mp3') and any(re.fullmatch(re.escape(x) + r'(_[a-z]{1,4}\d*)?', base) for x in ss):
                out.append(os.path.join(d, fn))
    return out


def other_json_mentions(root, jp, texts):
    res = []
    pats = [re.compile(r'(?<![a-z])' + re.escape(norm(t)) + r'(?![a-z])') for t in texts]
    for p in sorted(glob.glob(os.path.join(root, '**', '*.json'), recursive=True)):
        if os.path.abspath(p) == os.path.abspath(jp) or '.bak-' in p or 'node_modules' in p:
            continue
        try:
            s = open(p, encoding='utf-8-sig').read().lower()
        except Exception:
            continue
        c = sum(len(r.findall(s)) for r in pats)
        if c:
            res.append((os.path.relpath(p, root), c))
    return res


def load(jp):
    if not os.path.isfile(jp):
        raise SystemExit('找不到 %s\n請把這個程式放在 daily.json 同一個資料夾再執行。' % jp)
    rawb = open(jp, 'rb').read()
    raw = rawb.decode('utf-8-sig')
    return json.loads(raw), raw, rawb.startswith(b'\xef\xbb\xbf')


def save(jp, data, raw, bom, picked):
    bak = '%s.bak-%s' % (jp, time.strftime('%Y%m%d-%H%M%S'))
    shutil.copy2(jp, bak)
    ids = {id(e) for _, e in picked}
    for cont, _ in picked:
        cont['extra_vocab'] = [e for e in cont['extra_vocab'] if id(e) not in ids]
    m = re.search(r'\n( +)\S', raw)
    out = json.dumps(data, ensure_ascii=False, indent=len(m.group(1)) if m else None)
    if '\r\n' in raw:
        out = out.replace('\r\n', '\n').replace('\n', '\r\n')
    with open(jp, 'wb') as f:
        f.write((b'\xef\xbb\xbf' if bom else b'') + out.encode('utf-8'))
    return os.path.basename(bak)


def brief(e):
    zh = str(e.get('zh') or '').strip()
    return '%s%s' % ({'word': '單字', 'phrase': '片語', 'sentence': '句子'}.get(e.get('type'), e.get('type') or ''), '  ' + zh[:24] if zh else '')


def show(exact, similar, mention, target):
    n = 0
    rows = []
    for tag, lst in (('完全相同', exact), ('相近（單複數／原形）', similar)):
        for cont, e in lst:
            n += 1
            rows.append((n, cont, e, tag))
            print('  [%d] %-22s %s  %s   <-- %s' % (n, etext(e), where(cont), brief(e), tag))
    for cont, e, blk in mention:
        print('  （提示）「%s」也出現在「%s」(%s) 詳解的%s裡，那是它詳解的一部分，這裡不會動。'
              % (target, etext(e), where(cont), '屈折變化' if blk == 'forms' else '衍生字'))
    return rows


def ask(msg):
    try:
        return input(msg).strip()
    except EOFError:
        return ''


def report_extras(root, jp, picked):
    texts = [etext(e) for _, e in picked]
    aud = find_audio(root, texts)
    print('-- 這些詞專屬的音檔（audio/daily/vocab、words）--')
    if aud:
        for p in aud:
            print('  ', os.path.relpath(p, root))
    else:
        print('  沒有找到')
    print('-- 其他 json 裡還提到這些詞的地方（不會自動改）--')
    ms = other_json_mentions(root, jp, texts)
    for p, c in ms:
        print('  %s：%d 處' % (p, c))
    if not ms:
        print('  無')
    return aud


def interactive():
    here = os.path.dirname(os.path.abspath(__file__))
    jp = os.path.join(here, 'daily.json')
    print('=== 從 daily.json 移除單字／片語的詳解 ===')
    print('資料夾：', here, '\n')
    if not os.path.isfile(jp):
        print('這個資料夾裡沒有 daily.json。\n請把這個程式放到 daily.json 旁邊再雙擊執行。')
        return
    while True:
        word = ask('要移除的字或片語（直接按 Enter 結束）：')
        if not word:
            print('結束。')
            return
        target = norm(word)
        data, raw, bom = load(jp)
        exact, similar, mention = classify(collect(data), target)
        print()
        if not exact and not similar:
            print('找不到「%s」的詳解。' % target)
            for cont, e, blk in mention:
                print('（提示）它只出現在「%s」(%s) 詳解的%s裡，那不是獨立的一筆，這裡無法單獨移除。' % (etext(e), where(cont), '屈折變化' if blk == 'forms' else '衍生字'))
            print()
            continue
        print('找到下面這些詳解：')
        rows = show(exact, similar, mention, target)
        print()
        hint = '直接 Enter＝只移除「完全相同」的' if exact else '（沒有「完全相同」的，Enter 不會移除任何東西）'
        sel = ask('輸入要移除的編號（例如 1 或 1,2；0＝取消；%s）：' % hint)
        if sel == '0':
            print('已取消。\n')
            continue
        if sel == '':
            picked = [(c, e) for _, c, e, tag in rows if tag == '完全相同']
        else:
            nums = {int(x) for x in re.findall(r'\d+', sel)}
            picked = [(c, e) for n, c, e, _ in rows if n in nums]
        if not picked:
            print('沒有選到任何項目，沒有改檔。\n')
            continue
        print('\n將移除：', '、'.join('%s（%s）' % (etext(e), where(c)) for c, e in picked))
        aud = report_extras(here, jp, picked)
        if ask('\n確定移除嗎？會先自動備份 daily.json（輸入 y 再按 Enter）：').lower() != 'y':
            print('已取消，沒有改任何檔案。\n')
            continue
        dele = bool(aud) and ask('要一併刪除上面列出的 %d 個音檔嗎？（y / 直接 Enter 略過）：' % len(aud)).lower() == 'y'
        bak = save(jp, data, raw, bom, picked)
        print('\n[完成] 已從 daily.json 移除 %d 筆；備份：%s' % (len(picked), bak))
        if dele:
            for p in aud:
                os.remove(p)
            print('[完成] 已刪除 %d 個音檔' % len(aud))
        print('（全部做完後：執行 Scan總表與音檔.py -> 上傳 -> 網頁強制重新整理；再到網頁「入庫彙整」「新單字」刪掉對應那筆。）\n')


def cli():
    ap = argparse.ArgumentParser(description='從 daily.json 移除某個詞的詳解（extra_vocab）')
    ap.add_argument('phrase')
    ap.add_argument('--json', default='daily.json')
    ap.add_argument('--root', default=None)
    ap.add_argument('--apply', action='store_true')
    ap.add_argument('--delete-audio', action='store_true')
    a = ap.parse_args()
    root = a.root or os.path.dirname(os.path.abspath(a.json))
    target = norm(a.phrase)
    data, raw, bom = load(a.json)
    exact, similar, mention = classify(collect(data), target)
    print('目標：「%s」' % target)
    if not exact and not similar:
        print('找不到這個詞的詳解。')
        return
    show(exact, similar, mention, target)
    print('（命令列只移除「完全相同」的；要連相近的一起刪，請用雙擊／互動模式選編號。）')
    aud = report_extras(root, a.json, exact) if exact else []
    if not a.apply:
        print('\n這是預覽，沒有改任何檔案。確認無誤後加上 --apply 才會真的移除。')
        return
    if not exact:
        print('\n沒有「完全相同」的項目，沒有改檔。')
        return
    bak = save(a.json, data, raw, bom, exact)
    print('\n[完成] 已移除 %d 筆；備份：%s' % (len(exact), bak))
    if a.delete_audio:
        for p in aud:
            os.remove(p)
        print('[完成] 已刪除 %d 個音檔' % len(aud))


if __name__ == '__main__':
    if len(sys.argv) == 1:  # 雙擊：互動模式，結束前停住讓你看得到訊息
        try:
            interactive()
        except SystemExit as e:
            print(e)
        except Exception as e:
            import traceback
            print('\n發生錯誤：', e)
            traceback.print_exc()
        ask('\n按 Enter 關閉視窗…')
    else:
        cli()
