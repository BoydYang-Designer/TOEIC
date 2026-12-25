# -*- coding: utf-8 -*-
"""check_daily_檢查題庫.py — 檢查 daily.json 有沒有錯誤、重複或不必要的內容（雙擊執行；放在 daily.json 同一個資料夾）

只讀取，絕對不會改 daily.json。
畫面只列每一種問題的數量；完整清單（哪一篇、哪個字、哪個欄位）存成 scan_output/daily_check_時間.txt，要請 AI 修正時把需要的段落貼給它。

分三級：
  【錯誤】會讓網頁顯示不對、念錯或對不上的資料
  【可疑】多半需要看一下，但也可能是正常的
  【可精簡】拿掉也不影響網頁的內容，附上可省下的大小
基本規則直接借用 json_merge 的檢查，不在這裡另外維護一份。
"""
import collections
import glob
import importlib.util
import json
import os
import re
import sys
import time
import traceback

BASE = os.path.dirname(os.path.abspath(__file__))
SHOW = 200          # 報告裡每種問題最多列幾筆
CEFR = {'A1', 'A1+', 'A2', 'A2+', 'B1', 'B1+', 'B2', 'B2+', 'C1', 'C1+', 'C2'}
CJK = re.compile(r'[\u4e00-\u9fff]')
# 只收「繁體中文不會用到」的簡體字；後、里、台、面、只、系、干、云、准、据 等繁體也會出現的不收
SIMP = set('们这说时国为发会对让还过经长问间开关门车见现觉观论设话语词请谁谢读调谈课许记计订认识该详误证评试诉译议讲访报场块坚坏备复够头夹夺奖妇妈学实宝审宽宾导层属岁岛师帮带帐并广庄庆库应废张弹强当录彻径忆忧怀态总恋恶悬惊惯愿戏战户扑执扩扫扬扰抚抛抢护担拟拥择挂挡挤挥损换捡掷搅携摄摆摇摊敌数断无旧显晓暂术机杀杂权条来杨极构枪柜标栏树样桥梦检楼欢欧毕气汇汉汤沟没泪泽洁浅测济浏浓涛涨渐湿满滚灭灯灵灾炉点炼烂烟烦烧热爱爷牵犹独狭猎猪玛环现电画畅疗疯痒盖盘监盐矿码砖础确离种积称稳穷窃竞笔笼筑签简粮紧纠红约级纪纯纲纳纵纷纸线练组细织终绍绎绑结绕绘给络绝统继绩绪续维绵综绿缓编缘缩缴网罗罚罢职联聪肃肠肤肿胀胁胜脏脑脚脱脸舰艺节芦苏范药荐荣获虑虫虽补装观规视览觉触誉计订训议讯记讲讳讼许论讽设访诀证评识诈诉诊词译试诗诚话诞询该详语误诱说请诸诺读谁调谅谈谊谋谓谜谢谣谦谨谱贝负贡财责贤败货质贩贪贫购贯贱贴贵贷贸费贺贼资赋赌赏赐赔赖赚赛赞赠赢赶趋跃践踪轨轩转轮软轰轻载较辅辆辈辉输辑边辽达迁迈运还进远违连迟适选递逻遗邓邮邻郑酱释钟钢钥钱铁铃铜银铺链销锁锅锋错锦键镇镜闪闭闯闲闷闹闻阁阅阔队阳阴阵阶际陆陈险随隐难雾静韩页顶项顺须顾顿预领颇频颗题颜额风飞饥饭饮饰饱饼饿馆驱驳驶驻驾验骂骑骗骤鱼鲁鲜鸟鸡鸣鸭鹅鹰麦黄齐齿龙龟')
SIMP -= set('并范复夹')      # 這幾個繁體也會用到


def load_module(pattern, name):
    ps = sorted(glob.glob(os.path.join(BASE, pattern)))
    if not ps:
        return None
    spec = importlib.util.spec_from_file_location(name, ps[0])
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def size(o):
    return len(json.dumps(o, ensure_ascii=False, separators=(',', ':')).encode('utf-8'))


def lst(o, k):
    v = o.get(k) if isinstance(o, dict) else None
    return [x for x in v if isinstance(x, dict)] if isinstance(v, list) else []


def norm(s):
    return re.sub(r'[^a-z0-9]+', ' ', str(s or '').lower()).strip()


def head(o):
    """相關字／易混淆／搭配等小項目的英文本體。"""
    return str(o.get('w') or o.get('word') or o.get('phrase') or '').strip()


class Report:
    def __init__(self):
        self.rows = collections.OrderedDict()

    def kind(self, level, name, why):
        self.rows[name] = {'level': level, 'why': why, 'items': [], 'bytes': 0}

    def add(self, name, where, detail='', saved=0):
        r = self.rows[name]
        r['items'].append('%s%s' % (where, '　' + detail if detail else ''))
        r['bytes'] += saved


def aid(x):
    w, d = x.get('week'), x.get('day')
    return 'w%sd8-%s' % (w, d - 7) if isinstance(d, int) and d >= 8 else 'w%sd%s' % (w, d)


IRREG = {a: b.split() for a, b in (x.split(':') for x in (
    'come:came;get:got gotten;give:gave given;hold:held;stand:stood;catch:caught;bring:brought;grow:grew grown;rise:rose risen;'
    'freeze:froze frozen;forget:forgot forgotten;overcome:overcame;misunderstand:misunderstood;have:had has;make:made;wear:wore worn;'
    'go:went gone;take:took taken;keep:kept;find:found;run:ran;see:saw seen;break:broke broken;choose:chose chosen;speak:spoke spoken;'
    'write:wrote written;drive:drove driven;fall:fell fallen;feel:felt;leave:left;lose:lost;pay:paid;send:sent;spend:spent;build:built;'
    'think:thought;buy:bought;teach:taught;sell:sold;tell:told;say:said;do:did done;be:is are was were been;begin:began begun;know:knew known;'
    'show:shown;throw:threw thrown;fly:flew flown;draw:drew drawn;meet:met;sit:sat;win:won;withdraw:withdrew withdrawn;undergo:underwent;lay:laid;lie:lay lain').split(';'))}


def forms_of(w):
    """片語裡的不規則動詞也換成變化形：give in → gave in。"""
    ws = w.split()
    return [' '.join([v] + ws[1:]) for v in IRREG.get(ws[0], [])] if ws else []


def cefr_step(c):
    return 'ABC'.index(c[0]) * 4 + (int(c[1]) - 1) * 2 + (1 if c.endswith('+') else 0)


def level_pos(p):
    m = re.match(r'[a-z]+', str(p or '').strip().lower())
    k = m.group(0) if m else ''
    return {'vt': 'v', 'vi': 'v', 'verb': 'v', 'noun': 'n', 'adjective': 'adj', 'adverb': 'adv'}.get(k, k)


def meanings(zh):
    s = re.sub(r'（[^）]*）|\([^)]*\)|〔[^〕]*〕', '', str(zh or ''))
    return [w for w in (re.sub(r'[的地…]+$', '', x) for x in re.split(r'[、；;，,／/\s]+', s)) if w]


def level_gap(ks):
    """和網頁「🎚 等級檢查」（levelcheck.js 的 lcGap）同一套規則：只比同一個意思。ks＝[(等級, 詞性, 中文)…]"""
    ss = [(cefr_step(c), p, meanings(z)) for c, p, z in ks]

    def same(a, b):
        if a[1] and b[1] and a[1] != b[1]:
            return False
        return (not a[2] and not b[2]) or any(x == y or (len(x) > 1 and len(y) > 1 and (x in y or y in x)) for x in a[2] for y in b[2])
    n = range(len(ss))
    nb = [[j for j in n if j != i and same(ss[i], ss[j])] for i in n]
    mix = [any(not same(ss[j], ss[k]) for j in nb[i] for k in nb[i] if j != k) for i in n]
    g = 0
    for i in n:
        ds = [abs(ss[i][0] - ss[j][0]) for j in nb[i] if mix[i] or not mix[j]]
        if ds:
            g = max(g, min(ds) if mix[i] else max(ds))
    return g


def ipa_key(s):
    """只留下真的不同的念法：忽略重音以外的寫法差異（ɛ＝e、əl＝l、əʳ、弱母音 ɪ／ə）。"""
    s = re.sub(r'[ːˌ./ ()]', '', s).replace('ɚ', 'ər').replace('ɝ', 'ɜr').replace('ɹ', 'r').replace('ɡ', 'g').replace('ɛ', 'e').replace('ʌ', 'ə').replace('ᵻ', 'ə').replace('ɪ', 'ə')
    s = re.sub(r'ə(?=[lnm](?:[^aeiouəɑɔæɜʊ]|$))', '', s)
    return s.replace('ɜr', 'ər').replace('i', 'ə').replace('o', 'ɔ').replace('ɑ', 'ɔ').replace('ɔʊ', 'oʊ').replace('t', 'd')


def stems(word, entry):
    """這個字可能出現的樣子（本體、原形、屈折變化），用來判斷例句裡有沒有這個字。"""
    out = {norm(word)}
    for k in ('text', 'lemma'):
        out.add(norm(entry.get(k)))
    for f in lst(entry, 'forms'):
        out.add(norm(f.get('w')))
    return {s for s in out if s}


def has_word(sentence, words):
    s = ' %s ' % norm(sentence)
    for w in list(words) + [f for w in words for f in forms_of(w)]:
        if ' %s ' % w in s:
            return True
        if ' ' not in w and re.search(r' %s\w{0,4} ' % re.escape(w[:-1] if len(w) > 3 and w[-1] in 'ey' else w), s):
            return True
    return False


def has_phrase(sentence, phrase):
    """片語的主要字有一半以上（容許字尾變化）出現在例句。"""
    p = re.sub(r'\(.*?\)|（.*?）|\b(?:sb|sth|someone|something|somebody|one s|your|to|do|doing|be|a|an|the|N|V|adj)\b\.?', ' ', str(phrase))
    ws = [w for w in norm(p).split() if len(w) > 2]
    toks = norm(sentence).split()
    ws = [w for w in ws if w not in IRREG] or ws
    if any(' %s ' % norm(f) in ' %s ' % norm(sentence) for f in forms_of(norm(phrase))):
        return True
    if not ws:
        return True
    hit = sum(any(t.startswith(w[:max(3, len(w) - 2)]) or w.startswith(t) and len(t) > 3 for t in toks) for w in ws)
    return hit * 2 >= len(ws)


def check(data, R):
    items = data['items'] if isinstance(data, dict) else data
    K, A = R.kind, R.add
    K('錯誤', '基本規則不符', 'json_merge 合併時會擋下的問題')
    K('錯誤', '文章編號重複', '同一個 week／day 有兩篇，網頁只會顯示一篇')
    K('錯誤', '對時位置不符', 'timing 的句子範圍超出文稿、順序顛倒或和切句不同 → 請重新對時')
    K('錯誤', '同一篇有重複的詳解', '同一篇裡同一個字有兩份詳解')
    K('錯誤', '出現亂碼或隱形字元', '取代字元、零寬空白、控制字元')
    K('錯誤', '英文欄位混入中文', '會被拿去發音的英文裡有中文，機器會念錯')
    K('錯誤', '例句缺英文或中文', '例句只有一半')
    K('錯誤', '音標格式不對', '音標應為 /…/，而且不能有中文')
    K('錯誤', '等級寫法不對', 'cefr 應為 A1～C2（可加 +）')
    K('可疑', '基本規則提醒', 'json_merge 的提醒')
    K('可疑', '不同篇都有同一個字的詳解', '可用「整理重複詳解.bat」統一成一份')
    K('可疑', '例句裡找不到這個字', '例句可能放錯位置；不規則變化也可能被誤列')
    K('可疑', '搭配例句沒用到該搭配', '例句和搭配詞對不上')
    K('可疑', '同一個字音標不一致', '同一個字、同一詞性，在不同地方的念法不同（例如重音位置）；有些字本來就有兩種念法')
    K('可疑', '音標只是寫法不同', '念法相同、符號寫法不同（əl／l、ɛ／e、ɪ／ə），不影響使用')
    K('可疑', '同一個字等級差一級以上', '同一個字、同一個意思在不同地方標的 CEFR 差了整整一級以上，例如 B1 和 B2。用網頁「🎚 等級檢查」修正')
    K('可疑', '中文欄位沒有中文', '可能漏翻譯')
    K('可疑', '出現簡體字', '應為繁體中文')
    K('可疑', '殘留標記或 AI 用語', 'HTML、**粗體**、``` 、TODO、（略）、引用標記等')
    K('可疑', '單字詳解缺必要欄位', '單字缺 zh、ipa、pos、note 或例句')
    K('可疑', '把自己列成相關字', '易混淆、近義、相關字裡出現這個字本身')
    K('可精簡', '沒有程式會用到的欄位', '網頁和工具的程式碼裡都沒有這個欄位名稱')
    K('可精簡', '空白欄位', '內容是空字串或 null（空陣列代表「確認過沒有」，不算）')
    K('可精簡', '同一個字裡重複的例句', '同一句在這個字的詳解裡出現兩次以上')
    K('可精簡', '同一個字裡重複的項目', '同一區塊裡同一個字或搭配列了兩次')
    K('可精簡', '相關字與衍生字重複', '同一個字同時列在 family 和 derived')
    K('可精簡', '不同字共用同一句例句', '同一句出現在多個字的詳解（內容重複，但不一定要刪）')
    K('可精簡', '多餘的空白', '頭尾空白或連續空白')

    jm = load_module('json_merge*.py', 'json_merge')
    ts = load_module('daily_timestamps*.py', 'daily_timestamps')
    if jm:
        P = jm.PROFILES['daily']
        ctx = dict(P.make_ctx(items, data if isinstance(data, dict) else {}), name='daily.json', single=False)
        for x in items:
            if isinstance(x, dict) and not x.get('library'):
                er, wa = P.validate(x, ctx)
                for t in er:
                    A('基本規則不符', aid(x), t)
                for t in wa:
                    A('基本規則提醒', aid(x), t)

    src = ''
    me = os.path.basename(__file__)
    for f in glob.glob(os.path.join(BASE, '*.js')) + glob.glob(os.path.join(BASE, '*.html')) + glob.glob(os.path.join(BASE, '*.py')):
        if os.path.basename(f) != me:
            with open(f, encoding='utf-8', errors='replace') as fh:
                src += fh.read()
    names = set(re.findall(r'[A-Za-z_$][\w$]*', src))

    seen_id, by_text, by_sent = {}, collections.defaultdict(list), collections.defaultdict(set)
    ipa, cefr, unused = collections.defaultdict(dict), collections.defaultdict(lambda: collections.defaultdict(set)), {}

    def walk(o, where, path):
        """每一個字串都檢查一次。"""
        if isinstance(o, dict):
            for k, v in o.items():
                p = path + '.' + k if path else k
                if k not in names:
                    c = unused.setdefault(re.sub(r'\[\]', '', p), [0, 0])
                    c[0] += 1
                    c[1] += size(v) + len(k) + 4
                if v is None or v == '':
                    A('空白欄位', where, p, len(k) + 6)
                walk(v, where, p)
        elif isinstance(o, list):
            for v in o:
                walk(v, where, path)
        elif isinstance(o, str) and o:
            k = path.split('.')[-1]
            if re.search('[\ufffd\u200b-\u200f\u202a-\u202e\u2060\ufeff\x00-\x08\x0b\x0c\x0e-\x1f]', o):
                A('出現亂碼或隱形字元', where, path)
            if o != o.strip() or re.search(r'[ \u3000\t]{2,}', o):
                n = len(o.encode()) - len(re.sub(r'[ \u3000\t]{2,}', ' ', o.strip()).encode())
                if k != 'passage' or o != o.strip():
                    A('多餘的空白', where, path, max(n, 0))
            m = re.search(r'</?[a-z][a-z0-9]*(?: [^<>]*)?>|&(?:nbsp|amp|lt|gt|quot|#\d+);|\*\*|```|\bTODO\b|\bTBD\b|（略）|\(略\)|（待補充?）|待補充|lorem ipsum|cite(?:turn|_start)|oaicite|\[\d+\]\(http|as an ai\b|作為(?:一個)?AI', o, re.I)
            if m:
                A('殘留標記或 AI 用語', where, '%s：%s' % (path, m.group(0)[:30]))
            bad = sorted(set(o) & SIMP)
            if bad:
                A('出現簡體字', where, '%s：%s' % (path, ''.join(bad[:8])))
            if k in ('zh', 'en_zh', 'ctx_zh', 'example_zh', 'meaning') and not CJK.search(o):
                A('中文欄位沒有中文', where, path)
            if k in ('en', 'en2', 'w', 'word', 'phrase', 'text', 'lemma') and CJK.search(o):
                A('英文欄位混入中文', where, '%s：%s' % (path, ''.join(CJK.findall(o))[:12]))
            if k == 'ipa' and (not re.match(r'^/.+/$', o.strip()) or CJK.search(o)):
                A('音標格式不對', where, '%s：%s' % (path, o[:40]))
            if k == 'cefr' and o not in CEFR:
                A('等級寫法不對', where, '%s：%s' % (path, o[:20]))

    def note_word(w, o, where):
        w = str(w or '').strip().lower()
        if not w:
            return
        if isinstance(o.get('ipa'), str) and ' ' not in w:
            pos = re.sub(r'[^a-z]', '', str(o.get('pos') or '').lower().split('/')[0])[:3]
            if pos:
                ipa[w + '（' + pos + '）'].setdefault(ipa_key(o['ipa']), {}).setdefault(o['ipa'], set()).add(where)
        if isinstance(o.get('cefr'), str):
            cefr[w][(o['cefr'], level_pos(o.get('pos')), str(o.get('zh') or '').strip())].add(where)

    for x in items:
        if not isinstance(x, dict):
            continue
        a = aid(x)
        if a in seen_id:
            A('文章編號重複', a)
        seen_id[a] = 1
        walk({k: v for k, v in x.items() if k not in ('extra_vocab', 'timing', 'prosody')}, a, '')

        # 對時
        tm, pas = lst(x, 'timing'), str(x.get('passage') or '')
        if tm and not x.get('library'):
            why = ''
            sp = [list(s)[:2] for s in ts.split_sentences(pas)] if ts else None
            last = -1.0
            for t in tm:
                f, to, s, e = t.get('from'), t.get('to'), t.get('start'), t.get('end')
                if not all(isinstance(v, (int, float)) for v in (f, to, s, e)) or not 0 <= f < to <= len(pas):
                    why = '句子範圍超出文稿'
                elif e <= s or s < last - 0.05:
                    why = '時間順序不對'
                elif any(not (isinstance(w, list) and len(w) == 4 and f <= w[0] < w[1] <= to and w[2] <= w[3]) for w in t.get('words') or []):
                    why = '逐字對時超出句子範圍'
                if why:
                    break
                last = s
            if not why and sp is not None and [[t['from'], t['to']] for t in tm] != sp:
                lines = [ln for ln in sp if ln not in [[t['from'], t['to']] for t in tm]]
                why = '有 %d 句和目前文稿的切句不同' % len(lines) if lines else ''
            if why:
                A('對時位置不符', a, why)

        mine = {}
        for v in lst(x, 'vocab'):
            note_word(v.get('word'), v, a + ' 核心單字')
        for e in lst(x, 'extra_vocab'):
            t = str(e.get('text') or '').strip()
            where, key = '%s「%s」' % (a, t[:50]), norm(t)
            walk(e, where, 'extra_vocab')
            if key in mine:
                A('同一篇有重複的詳解', where, '', size(e))
            mine[key] = 1
            by_text[(e.get('type'), key)].append(a)
            note_word(t, e, where)
            ws = stems(t, e)
            if e.get('type') == 'word' and not e.get('proper'):
                miss = [k for k in ('zh', 'ipa', 'pos', 'note') if not e.get(k)] + ([] if e.get('examples') else ['examples'])
                if miss:
                    A('單字詳解缺必要欄位', where, '、'.join(miss))

            # 例句
            sents = collections.defaultdict(list)

            def sentence(s, path):
                if not isinstance(s, dict):
                    return ''
                en, zh = s.get('en'), s.get('zh')
                if not en or not zh:
                    A('例句缺英文或中文', where, path)
                if en:
                    sents[norm(en)].append((path, size(s)))
                    by_sent[norm(en)].add(where)
                return str(en or '')

            for i, s in enumerate(lst(e, 'examples'), 1):
                en = sentence(s, 'examples 第 %d 句' % i)
                if en and e.get('type') == 'word' and not has_word(en, ws):
                    A('例句裡找不到這個字', where, 'examples 第 %d 句' % i)
            for blk in ('pos_uses', 'senses', 'forms', 'family', 'derived', 'confusable', 'similar', 'collocations'):
                seen = {}
                for i, o in enumerate(lst(e, blk), 1):
                    lab, w = '%s 第 %d 筆' % (blk, i), head(o)
                    en = sentence(o.get('example'), lab) if o.get('example') else ''
                    for s in lst(o, 'extra_examples'):
                        sentence(s, lab + ' 追加例句')
                    if blk not in ('pos_uses', 'senses'):
                        note_word(w, o, where + ' ' + blk)
                    if en:
                        if blk == 'collocations':
                            if not has_phrase(en, w):
                                A('搭配例句沒用到該搭配', where, '%s：%s' % (lab, w[:40]))
                        elif blk in ('pos_uses', 'senses'):
                            if e.get('type') == 'word' and not has_word(en, ws | {norm(w)} - {''}):
                                A('例句裡找不到這個字', where, lab)
                        elif w and not (has_word(en, {norm(w)}) if ' ' not in w else has_phrase(en, w)):
                            A('例句裡找不到這個字', where, '%s：%s' % (lab, w[:40]))
                    if blk in ('family', 'derived', 'confusable', 'similar', 'collocations') and w:
                        k = (norm(w), str(o.get('pos') or '') if blk in ('family', 'derived') else '')
                        if k in seen:
                            A('同一個字裡重複的項目', where, '%s：%s' % (blk, w[:40]), size(o))
                        seen[k] = 1
                        if norm(w) == key and blk != 'collocations':
                            A('把自己列成相關字', where, blk)
            for s, ps in sents.items():
                if len(ps) > 1:
                    A('同一個字裡重複的例句', where, ' ＝ '.join(p for p, _ in ps), sum(n for _, n in ps[1:]))
            fam = {norm(head(o)): size(o) for o in lst(e, 'family')}
            for o in lst(e, 'derived'):
                if norm(head(o)) in fam:
                    A('相關字與衍生字重複', where, head(o)[:40], fam[norm(head(o))])

    for (typ, k), arts in by_text.items():
        if len(set(arts)) > 1:
            A('不同篇都有同一個字的詳解', k[:50], '、'.join(sorted(set(arts))))
    for k, v in by_sent.items():
        if len(v) > 1:
            A('不同字共用同一句例句', '；'.join(sorted(v)[:4]), '（共 %d 個字）' % len(v), (len(v) - 1) * len(k))
    def places(p):
        return sorted(p)[0] + ('等 %d 處' % len(p) if len(p) > 1 else '')

    for w, v in sorted(ipa.items()):
        if len(v) > 1:
            A('同一個字音標不一致', w, '　|　'.join('%s：%s' % (i, places(p)) for g in v.values() for i, p in g.items()))
        elif len(next(iter(v.values()))) > 1:
            A('音標只是寫法不同', w, '　|　'.join(next(iter(v.values()))))
    for w, v in sorted(cefr.items()):
        if level_gap([k for k in v if k[0] in CEFR]) >= 2:
            A('同一個字等級差一級以上', w, '　|　'.join('%s %s：%s' % (c, z, places(v[(c, p, z)])) for c, p, z in sorted(v)))
    for p, (n, b) in sorted(unused.items(), key=lambda z: -z[1][1]):
        A('沒有程式會用到的欄位', p, '%d 筆' % n, b)


def kb(n):
    return '%.1f MB' % (n / 1048576) if n >= 1048576 else '%.1f KB' % (n / 1024)


def main():
    path = os.path.join(BASE, 'daily.json')
    raw = os.path.getsize(path)
    with open(path, encoding='utf-8-sig') as f:
        text = f.read()
    try:
        data = json.loads(text)
    except json.JSONDecodeError as e:
        print('✖ daily.json 不是正確的 JSON：第 %d 行第 %d 字，%s\n請用 backup 資料夾裡最新的備份還原。' % (e.lineno, e.colno, e.msg))
        return
    items = data['items'] if isinstance(data, dict) else data
    print('檢查中…（約 10～30 秒）')
    R = Report()
    check(data, R)
    out = ['daily.json 檢查報告　%s' % time.strftime('%Y-%m-%d %H:%M'), '大小 %s，%d 篇，單字／片語／句子詳解 %d 筆' % (
        kb(raw), len(items), sum(len(x.get('extra_vocab') or []) for x in items)), '']
    pretty = raw - size(data)
    if pretty > 50000:
        out.append('※ 檔案含縮排空白 %s，用合併工具存一次就會壓縮。\n' % kb(pretty))
    part = collections.Counter()
    for x in items:
        for k, v in x.items():
            part[k] += size(v)
    out += ['大小分布：' + '、'.join('%s %s' % (k, kb(n)) for k, n in part.most_common(6)), '']
    for level in ('錯誤', '可疑', '可精簡'):
        out.append('【%s】' % level)
        for n, r in R.rows.items():
            if r['level'] == level:
                out.append('  %s %-22s %5d%s' % ('✔' if not r['items'] else '•', n, len(r['items']), '　可省約 ' + kb(r['bytes']) if r['bytes'] and level == '可精簡' else ''))
        out.append('')
    print('\n'.join(out))
    for n, r in R.rows.items():
        if r['items']:
            out += ['', '=' * 60, '【%s】%s（%d）' % (r['level'], n, len(r['items'])), r['why'], '-' * 60] + r['items'][:SHOW]
            if len(r['items']) > SHOW:
                out.append('…還有 %d 筆' % (len(r['items']) - SHOW))
    d = os.path.join(BASE, 'scan_output')
    os.makedirs(d, exist_ok=True)
    p = os.path.join(d, 'daily_check_%s.txt' % time.strftime('%Y%m%d_%H%M%S'))
    with open(p, 'w', encoding='utf-8') as f:
        f.write('\n'.join(out) + '\n')
    print('完整清單：scan_output/%s' % os.path.basename(p))


if __name__ == '__main__':
    try:
        main()
    except Exception:
        traceback.print_exc()
    try:
        input('\n按 Enter 關閉…')
    except EOFError:
        pass
