#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
remove_extra_刪除錯誤詳解.py — 從 daily.json 的 extra_vocab 移除指定單字／片語的詳解

【雙擊使用】放在 daily.json 同一個資料夾，雙擊執行：
    1. 輸入要移除的字（例如 apples），可以一個接一個輸入，直接按 Enter 結束
    2. 會列出找到的項目：
         「完全相同」＝你輸入的那個字（預設只移除這些）
         「相近」    ＝單複數或原形相同的字（例如輸入 apples 時的 apple），要不要一起刪由你選編號
    3. 確認後才會移除，並先自動備份 daily.json
    4. 最後會問要不要一併處理：① vocab_tags.json 裡這個字的分類 ② 網頁「新單字」「入庫彙整」裡的同一個字（預設＝是）
       daily.json 裡找不到、但還躺在網頁新單字裡的錯字，也可以用同一個流程清掉（輸入字 → 問要不要加入網頁移除清單）

    例：apple 已入庫，後來又遇到 apples，只想刪 apples
        → 輸入 apples → 直接按 Enter（只移除「完全相同」的 apples，apple 不會動）

【命令列（進階）】
    python remove_extra_刪除錯誤詳解.py apples            預覽（只列出，不改檔）
    python remove_extra_刪除錯誤詳解.py apples --apply    只移除「完全相同」的項目（會先備份）
    加 --delete-audio 一併刪除這個詞專屬的 mp3；--json 路徑、--root 路徑 可指定位置
    加 --web 一併處理 vocab_tags.json 的分類與網頁移除清單（要搭配 --apply 才會真的寫入；daily.json 裡找不到這個字時也能用）

注意：
    · 網頁裡的「新單字」「入庫彙整」是存在瀏覽器裡的，Python 碰不到。所以本程式會寫一份「網頁移除清單」removed_words.json（放在 daily.json 旁邊）：
      上傳後，網頁載入時會依清單自動移除這個瀏覽器裡「文字完全相同」的新單字與入庫項目（相近的字不動；移除之後才重新加入的同一個字不會被誤刪）。
      需要搭配更新後的 newwords.js。要換瀏覽器／手機也生效，只要那台開啟網頁一次即可。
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


WEB_FILE = 'removed_words.json'
TAGS_FILE = 'vocab_tags.json'


def web_record(root, texts):
    """寫入「網頁移除清單」removed_words.json。網頁載入時依這份清單，移除這個瀏覽器裡「文字完全相同」的新單字與入庫項目。
    每筆帶時間 at（毫秒）：只移除建立時間早於 at 的項目，所以之後你重新加入同一個字不會被誤刪。最多保留最近 300 筆。"""
    p = os.path.join(root, WEB_FILE)
    cur = []
    if os.path.isfile(p):
        try:
            j = json.loads(open(p, encoding='utf-8-sig').read())
            cur = [o for o in ((j.get('items') if isinstance(j, dict) else j) or []) if isinstance(o, dict) and o.get('text')]
        except Exception:
            cur = []
    now = int(time.time() * 1000)
    words = sorted({norm(t) for t in texts if norm(t)})
    cur = [o for o in cur if norm(o.get('text')) not in set(words)] + [{'text': w, 'at': now} for w in words]
    tmp = p + '.tmp'
    with open(tmp, 'w', encoding='utf-8', newline='\n') as f:
        json.dump({'v': 1, 'items': cur[-300:]}, f, ensure_ascii=False, indent=1)
        f.write('\n')
    os.replace(tmp, p)
    return len(words), p


def tag_hits(root, texts):
    """vocab_tags.json 裡「文字完全相同」的分類項目。回傳 (路徑, 資料, 命中的項目)；沒有這個檔或讀不了就回傳空。"""
    p = os.path.join(root, TAGS_FILE)
    if not os.path.isfile(p):
        return p, None, []
    try:
        data = json.loads(open(p, encoding='utf-8-sig').read())
    except Exception:
        return p, None, []
    items = data.get('items') if isinstance(data, dict) else None
    if not isinstance(items, list):
        return p, None, []
    want = {norm(t) for t in texts}
    return p, data, [x for x in items if isinstance(x, dict) and norm(x.get('word')) in want]


def tag_remove(p, data, hits):
    bak = '%s.bak-%s' % (p, time.strftime('%Y%m%d-%H%M%S'))
    shutil.copy2(p, bak)
    ids = {id(x) for x in hits}
    data['items'] = [x for x in data['items'] if id(x) not in ids]
    tmp = p + '.tmp'
    with open(tmp, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write('\n')
    os.replace(tmp, p)
    return os.path.basename(bak)


def web_step(root, texts, only_web=False, auto=False):
    """收尾：① 移除 vocab_tags.json 裡這些字的分類 ② 寫入網頁移除清單。auto=True（命令列 --web --apply）不再詢問。"""
    p, data, hits = tag_hits(root, texts)
    if hits:
        print('\n-- vocab_tags.json 裡有這些字的分類 --')
        for x in hits:
            print('  %s  %s' % (x.get('word'), x.get('topic')))
        if auto or ask('一併從 vocab_tags.json 移除這些分類嗎？（Enter＝是，n＝否）：').lower() != 'n':
            print('[完成] 已移除 %d 筆分類；備份：%s' % (len(hits), tag_remove(p, data, hits)))
    q = ('daily.json 裡沒有，但它可能還在網頁的「新單字」或「入庫彙整」裡。要加入網頁移除清單嗎？（Enter＝是，n＝略過）：' if only_web
         else '要一併從網頁的「新單字」「入庫彙整」移除嗎？（Enter＝是，n＝否）：')
    if auto or ask(q).lower() != 'n':
        n, wp = web_record(root, texts)
        print('[完成] 已寫入網頁移除清單（%d 個字）：%s' % (n, os.path.basename(wp)))
        print('       請把 %s 一起上傳；網頁重新整理後會自動移除「文字完全相同」的新單字與入庫項目。' % WEB_FILE)


def load(jp):
    if not os.path.isfile(jp):
        raise SystemExit('找不到 %s\n請把這個程式放在 daily.json 同一個資料夾再執行。' % jp)
    rawb = open(jp, 'rb').read()
    raw = rawb.decode('utf-8-sig')
    return json.loads(raw), raw, rawb.startswith(b'\xef\xbb\xbf')


def json_merge():
    """借用 json_merge 的 write_main（daily.json 的排版只在那裡維護一份）。"""
    import glob, importlib.util
    ps = sorted(glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), "json_merge*.py")))
    if not ps:
        raise FileNotFoundError("找不到 json_merge_合併JSON.py（要放在同一個資料夾），daily.json 沒有修改")
    spec = importlib.util.spec_from_file_location("json_merge", ps[0])
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def save(jp, data, raw, bom, picked):
    bak = '%s.bak-%s' % (jp, time.strftime('%Y%m%d-%H%M%S'))
    shutil.copy2(jp, bak)
    ids = {id(e) for _, e in picked}
    for cont, _ in picked:
        cont['extra_vocab'] = [e for e in cont['extra_vocab'] if id(e) not in ids]
    json_merge().write_main(jp, data, compact=True)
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
            web_step(here, [target], only_web=True)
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
        web_step(here, [etext(e) for _, e in picked])
        print('（全部做完後：執行 scan_audio_更新音檔索引.py -> 上傳（含 removed_words.json）-> 網頁強制重新整理。）\n')


def cli():
    ap = argparse.ArgumentParser(description='從 daily.json 移除某個詞的詳解（extra_vocab）')
    ap.add_argument('phrase')
    ap.add_argument('--json', default='daily.json')
    ap.add_argument('--root', default=None)
    ap.add_argument('--apply', action='store_true')
    ap.add_argument('--delete-audio', action='store_true')
    ap.add_argument('--web', action='store_true', help='一併處理 vocab_tags.json 的分類與網頁移除清單（需搭配 --apply 才會寫入）')
    a = ap.parse_args()
    root = a.root or os.path.dirname(os.path.abspath(a.json))
    target = norm(a.phrase)
    data, raw, bom = load(a.json)
    exact, similar, mention = classify(collect(data), target)
    print('目標：「%s」' % target)
    if not exact and not similar:
        print('找不到這個詞的詳解。')
        if a.web:
            if a.apply:
                web_step(root, [target], auto=True)
            else:
                print('（預覽）加上 --apply 會把它加入網頁移除清單 %s，並移除 vocab_tags.json 裡的分類。）' % WEB_FILE)
        return
    show(exact, similar, mention, target)
    print('（命令列只移除「完全相同」的；要連相近的一起刪，請用雙擊／互動模式選編號。）')
    aud = report_extras(root, a.json, exact) if exact else []
    if not a.apply:
        print('\n這是預覽，沒有改任何檔案。確認無誤後加上 --apply 才會真的移除。')
        if a.web:
            print('（加了 --web：--apply 時還會一併移除 vocab_tags.json 裡的分類，並寫入網頁移除清單 %s。）' % WEB_FILE)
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
    if a.web:
        web_step(root, [etext(e) for _, e in exact], auto=True)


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
