#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
TOEIC Coach ─ 題庫合併工具（daily / photo / part2 / part3 / part4 / part5 / part6 / part7 共用）

用法：把這支程式放在 daily.json、part1.json、part2.json、part3.json、part4.json、part5.json、part6.json、part7.json 所在的資料夾，雙擊執行。
  1. 直接用「自動判斷」：資料夾裡的副檔會自己認出種類、自動勾選，按一次合併就依序處理。檔名和內容對不上、或看不出種類的不會自動勾選，
     要選取後按「指定種類…」。也可以像以前一樣自己選題庫：
     最上方選擇題庫：每日文章（daily.json）／Part 1 照片（part1.json）／Part 2 應答（part2.json）／Part 3 對話（part3.json）／Part 4 獨白（part4.json）／Part 5 填空（part5.json）／Part 6 段落填空（part6.json）／Part 7 閱讀理解（part7.json）。
     啟動時是「自動判斷」；也可用  python json_merge_合併JSON.py part2  直接指定。
  2. 自動列出該題庫的副檔：
       daily  → w1d3.json 這類（其他 .json 也會列出，但不會自動勾選）
                也支援「補丁」副檔 w1d3_extra.json：只含 week、day、extra_vocab（網頁「入庫彙整」產生的提示詞，AI 回傳的詳解），
                會把 extra_vocab 併進主檔該篇文章（同一個 text 取代舊的、其餘新增），不動文章的其他欄位。
       photo  → d1-002-m.json 這類（檔名是題目 id）
       part2  → p2_d1-001-h_x5.json 這類（網頁「新增題目」產生的檔名）
       part3  → p3_d1-002-m_x2.json 這類（網頁「新增題目」產生的檔名）
       part4  → p4_d1-002-m_x2.json 這類（網頁「新增題目」產生的檔名）
       part5  → p5_d1-002-m_x3.json 這類（網頁「新增題目」產生的檔名）
       part6  → p6_d1-002-m_x2.json 這類（網頁「新增題目」產生的檔名）
       part7  → p7_d1-002-m_x2.json 這類（網頁「新增題目」產生的檔名）
     找不到的話，把副檔放到程式所在資料夾，再按「重新掃描」。
  ※ 合併前可先按「模擬合併（預覽變更）」：在複本上試跑，列出會新增／修改／刪除的內容與受影響的 mp3，不寫入任何檔案。
  3. 選取要合併的副檔（可多選：Ctrl / Shift）→「合併」→ 確認 → 寫回主檔（寫入前自動備份到 backup 資料夾）。
     鍵盤：主畫面按 Enter＝合併；確認視窗再按 Enter＝確認（是／確定），Esc＝取消。
副檔可以是：單筆題目、題目陣列、或含 items 的物件；AI 貼出的 ```json 圍欄也能自動處理。
選錯題庫時（例如把 part2 的檔案放在 daily 模式），會直接提示「這是哪個題庫的題目」。
  4. 合併完只顯示「合併完成」，不會再詢問錄音。要自動語音：自己執行 auto_speech_產生語音mp3.py（或 auto-speech-kokoro.bat）。
     要手動錄製 mp3：按合併視窗下方「手動錄音清單…」，視窗列出缺少的 mp3，每個檔案可一鍵複製「文本」「檔名」「資料夾路徑」（也能直接開啟資料夾）。
     自己錄好放進去 → 按「重新檢查」→ 整組齊了就打勾 → daily 文章會問要不要跑 daily_timestamps_文章對時.py 對時，
     其餘題庫會問要不要跑 scan_audio_更新音檔索引.py。視窗不用關，可以再跑一次。
     （需要 auto_speech_產生語音mp3.py、daily_timestamps_文章對時.py、scan_audio_更新音檔索引.py 放在同一個資料夾或其 audio 子資料夾。）
  3b. 文稿補丁 w1d3_passage.json（網頁維護頁「✏️ 文稿」按「複製文稿修改」產生）：{week, day, passage, presentation_phrases?}
     （可多附 "keep_audio": true＝「mp3 念的就是新文稿」，例如只是修正聽寫錯字）
     只換該篇的 passage；timing 清成 []；寫入 edited（日期）與 review_pending: true；有附句型（非空陣列）才整組取代句型。
     合併前驗證切句（daily_timestamps_文章對時.py 與網頁 timing.js 一致；有 node 才能真正比對），不一致就擋下不寫入。
     舊 mp3 與改之前的整筆資料會先複製到 _trash/w1d3-edit-時間/（版本備份，meta.kind='version'），主檔寫成功後才移走舊 mp3。
     只改標點／大小寫／空白（念起來一樣），或附了 keep_audio：mp3 留在原位，不用重錄，只要重新對時。
     之後接既有流程：自動語音／手動錄音 → daily_timestamps_文章對時.py 對時 → scan_audio_更新音檔索引.py。
  3c. 修正補丁 w1d3_fix.json（網頁維護頁「複製調整提示詞」給 AI，AI 回傳）：{week, day, fix:{zh, level?, vocab:{upsert,remove}, extra_vocab:{upsert,remove},
     questions, presentation_phrases, changes}}。空字串／空陣列／省略＝不改；questions、presentation_phrases 有內容就整組取代；
     vocab、extra_vocab 依 word／text 做 upsert、remove；changes 只給人看。合併前把補丁套到舊文章上，用整篇驗證檢查結果；
     成功後清除 review_pending（欄位全空的 fix 也一樣，只清旗標）。確認視窗會逐題顯示 questions 新舊對照。
  3d. 只追加補丁（「＋新增易混淆字」專用，放在 w1d3_extra.json 的 extra_vocab 裡）：
     {"text":"overlook","confusable_add":[{word,ipa,diff,kind,example}],"similar_add":[…],"nw_done":[{id,result}]}
     不是完整詳解：程式把新項目接到該字既有 confusable／similar 陣列的最後面（重複的略過），其他欄位原樣不動；
     既有項目順序不變，所以 mp3 位置編號（_cf1、_cf2…）不會位移。week／day 必須是那個字現有詳解所在的那一篇。
  3e. 例句追加補丁（網頁詳解頁每個用法後面的「＋」專用，放在 w1d3_extra.json 的 extra_vocab 裡）：
     {"text":"surcharge","example_add":[{"block":"pos_uses","pos":"n.","zh":"額外費用、附加費","examples":[{"en":"…","zh":"…"}]}],"ex_done":[{"id":"x…","result":"added"}]}
     block：pos_uses／senses／collocations／forms／family／similar／derived／examples／paraphrase（省略時只在 pos_uses、senses 裡找 pos＋zh，兩邊都有就要寫 block）。
     只追加、不改動既有內容：用法底下的句子接在該筆的 extra_examples 最後面（原本的 example 不動）；examples／paraphrase 直接接在陣列最後面（新項目帶 added:1）。
     英文句子重複（含與原本那句重複）會自動略過，沒有數量上限；每句都要有 en 與 zh。mp3 檔名 {字}_{後綴}{第幾筆}x{第幾句}.mp3（例如 surcharge_p1x2.mp3），既有編號不會位移。
     整筆取代詳解時，extra_examples、added 句子與 ex_done 會自動帶過去（對不上的會在確認視窗與完成訊息警告）。
  3f. 新增搭配補丁（網頁「常用搭配」的「＋ 搭配」專用，同樣放在 extra_vocab 裡，可和 example_add、ex_done 並存）：
     {"text":"against","collocation_add":[{"phrase":"race against time","zh":"與時間賽跑","example":{"en":"…","zh":"…"}}],"ex_done":[{"id":"x…","result":"added"}]}
     每筆要有 phrase、zh、example.en（單字型搭配另要 ipa）；接在 collocations 最後面（重複的略過），既有 mp3 編號 _cp{n}／_c{n} 不位移；
     新搭配的 phrase 與 example 音檔（{字}_cp{n}.mp3、{字}_c{n}.mp3）由自動語音產生。example_add 可以是空陣列（視為沒有）。
  3g. 專有名詞（地名、人名、公司名）：完整詳解多寫 "proper": true 與 "pk"（place／person／company／other），type 仍是 word／phrase；
     不檢查 collocations／forms／derived／pos_uses／senses 有沒有寫（這些欄位若有內容會提醒建議刪掉）；網頁「未完整詳解」也只檢查 en。
  3h. 單字等級補丁（CEFR；網頁維護區「AI prompts 維護更新」的「補評等級」專用，放在 w1d1_extra.json 的 extra_vocab 裡）：
     {"text":"submit","cefr":"B1","level_set":[{"block":"derived","w":"resubmit","cefr":"B2"},{"block":"collocations","phrase":"submit a report","cefr":"B1"},{"block":"confusable","word":"summit","cefr":"C1"}]}
     只標等級、不動其他內容：頂層 cefr＝詞條本身；level_set 每筆指到現有詳解的某一項（block：derived／family／confusable／similar／collocations；
     鍵：derived、family 用 w，confusable 用 word 或 phrase，similar 用 phrase 或 word，collocations 用 phrase），在該項寫入 cefr。同一區塊有兩個同樣的字（delegate v.／n.）時，可加 zh（照抄中文）指定是哪一個。沒有延伸字要標時 level_set 寫 []。
     cefr 值只能是 A1／A2／A2+／B1／B1+／B2／B2+／C1／C2；找不到對應項目會擋下。不影響音檔。完整詳解（整筆取代）也可以直接帶 cefr 欄位，缺的會提醒。
  3j. 延伸單字清單 w1d3_ext.json（網頁文章頁工具列「🔗 請 AI 選延伸單字」專用）：
     {"week":1,"day":3,"max":8,"ext_add":[{"text":"confirm receipt of","type":"phrase","from":"confirm","why":"回信常用"}]}
     只有單字、沒有詳解：接在該篇的 ext_words 後面，網頁會放進「🔗 詳解延伸」並列為待補詳解；不動其他欄位，也不影響音檔。
     重複的自動略過並提醒：本篇已有的、別篇的核心單字、已經有詳解的、已在別篇延伸的。超過 max（沒寫＝EXT_ADD_MAX）的也略過。
  3g. 綜合測驗題（方案 B）：選上方「綜合測驗題（quiz_items.json）」。副檔 w1d1_quiz.json（網頁綜合測驗「📋 資料（給 AI）」的提示詞，AI 回傳）：
     {"a":"w1d1","quiz_items":[{"id","a","w","src","kind","stem","opts":[…3~4 個],"ans":正解位置(從 0 算；複選寫陣列，如 [0,2]),"why","cov":[考點 ID…],"retired":true（只有淘汰舊題才加）}],"skipped":[…給人看，不合併]}
     合併進獨立的主檔 quiz_items.json（第一次會自動建立）；不會動 daily.json。以 id 為鍵：同 id 覆蓋（作答紀錄也以 id 為鍵，所以不要隨便改 id）。
     a 也可以是字庫 w0d1（TSL 字庫的通用詳解）。src 是「這題考詳解的哪一段」（grammar_note／pattern／sentence／note），不是題目來源；題目來源（電腦題／AI 題／深入詳解題）由網頁在載入時標記，檔案裡不放。
     cov＝這題實際考到的詳解考點 ID（只能用網頁提示詞給的清單，格式「類型:鍵」，類型：col／cf／sim／sn／pos／gn／pat／der／note／deep）。
     retired:true＝淘汰這一題（原樣抄回舊題再加這個欄位，同 id 覆蓋）：網頁不再出這題，但作答紀錄保留。答案或考點實質改變時，請用新 id，舊題標 retired。
  3i. 單字分類：選上方「單字分類（vocab_tags.json）」。副檔 vt20260101-1530_tags.json（網頁「🏷 單字分類」的提示詞，AI 回傳；檔名結尾 _tags.json）：
     {"words":{"negotiate":{"topic":"BO","ctx":["biz","work"],"cross":["FL"],"reg":"neutral","cefr":"B2","why":"…","review":false}}}
     合併進獨立的主檔 vocab_tags.json（第一次會自動建立）；不會動 daily.json，也不影響音檔。以 word（小寫）為鍵：同一個字覆蓋。
     英式標籤（網頁按「複製給電腦」）只有 {"words":{"lorry":{"uk":true}}}：只改 uk，其他分類不變；還沒分類的字會擋下。
     主題／情境／語域的代碼表以主檔 _spec 為準；代碼不在表內、缺 topic 或 reg 會擋下；word 不在詳解或 TSL 清單、AL 沒有 cross、UC 沒標 review 會提醒。
     也可以跟詳解放在同一份 w1d3_extra.json：在最外層多一個 "words"（格式同上）。合併詳解時會一起寫進 vocab_tags.json；
     只新增還沒分類的字，已有分類的一律不覆蓋；分類有誤只會略過該字的分類，不影響詳解。
     同一份檔案也可以在最外層附 "quiz"（考題）：{"quiz":{"audit":[{"cov":["collocations:1"],"stem","opts","ans","why"}]}}
     cov 寫「區塊:第幾筆」，合併時換成考點 ID，並自動補 id／a／w／src／kind，寫進 quiz_items.json；考點都已經有題目的不重複加，題目有誤只略過那一題。
     檢查：id 格式與不重複、a 是 daily.json 裡有的文章、選項 3~4 個且不重複、ans 在範圍內、題幹與解析不為空；w 不在該篇詳解裡或 id 與不同的字撞名只給提醒。
     只能檢查格式，檢查不了「正解是否正確、有沒有漏掉」，合併前請自己抽看幾題。
"""
import copy
import difflib
import importlib.util
import hashlib
import json
import os
import queue
import re
import time
import shutil
import subprocess
import sys
import threading
import traceback
from datetime import datetime
from pathlib import Path

BASE = os.path.dirname(os.path.abspath(__file__))
ID_RE = re.compile(r'^d([1-7])-(\d{3})-([emh])$')
# 單字分類副檔：vt…_tags.json，也接受 vt…_tags(1).json、_tags (1).json、_tags_2.json、_tags-2.json、_tags.json(1)、_tags.json_2
TAGS_RE = re.compile(r'_tags(?:[\s_-]*\(?\d+\)?)?\.json(?:[\s_-]*\(?\d+\)?)?$', re.I)
# 副檔結尾：_quiz／_deep／_explain 後面可以接任意備註：瀏覽器重複下載加的 (1)、-1、_2，或自己加的字（例如 w1d1_quiz (1).json、w1d1_quiz_revolutionary.json）；_quizzes.json 這種不算
def _suffix_re(kind):
    return re.compile(r'_' + kind + r'(?:[\s_\-(][^\\/]*?)?\.json$', re.I)
QUIZ_RE, DEEP_RE, EXPLAIN_RE = _suffix_re('quiz'), _suffix_re('deep'), _suffix_re('explain')


EXT_ADD_MAX = 15   # 延伸單字清單沒寫 max 時，一次最多收幾個（平常以網頁提示詞帶的 max 為準）


# ---------- 詳解音檔位置檢查（與 auto_speech_產生語音mp3.py 的 plan_daily／網頁 notes.js 的檔名規則一致）----------
# 例句 mp3 的檔名是「{單字slug}_{後綴}{第幾筆}.mp3」，不含句子內容。所以 AI 回傳的整筆詳解只要在
# examples／collocations／forms／family／confusable／similar／pos_uses／senses／paraphrase 中間插入、刪除、
# 重新排序或改寫了句子，後面的編號就會位移，網頁會用舊 mp3 念錯的句子（而且不會有任何錯誤訊息）。
def _slot_norm(s):
    return re.sub(r'\s+', ' ', str(s or '').strip().lower())


def _slot_fnv6(s):
    h = 0x811C9DC5
    for b in s.encode('utf-8'):
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return ('%08x' % h)[:6]


def _slot_slug(text):
    k = _slot_norm(text)
    s = re.sub(r'[^a-z0-9]+', '-', k).strip('-')
    if s and len(s) <= 40:
        return s
    return s[:40].rstrip('-') + ('-' if s else '') + _slot_fnv6(k)


_AU_IDS = {}


def _au_name(base, slot, text):
    """這一句實際的 mp3 檔名（只用在合併前的說明）。已經用新檔名 {重點字}-{識別碼}.mp3 錄過的回傳新檔名，否則回傳舊檔名。
    識別碼算法與 auto_speech_產生語音mp3.py 的 sent_id 完全一致。"""
    old = '%s_%s.mp3' % (base, slot.lstrip('_'))
    if re.match(r'_(en|pe|se|cp)\d*$', slot):
        return old
    if 'ids' not in _AU_IDS:
        _AU_IDS['ids'] = {}
        try:
            with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'audio', 'daily', 'vocab', 'index.json'), encoding='utf-8-sig') as f:
                for fn in json.load(f).get('files') or []:
                    m = re.search(r'-([0-9a-f]{12})\.mp3$', fn)
                    if m:
                        _AU_IDS['ids'].setdefault(m.group(1), fn)
        except (OSError, ValueError, AttributeError):
            pass
    k = _slot_norm(text).replace('\u2019', "'").replace('\u2018', "'").replace('\u201c', '"').replace('\u201d', '"')
    h = 0xCBF29CE484222325
    for b in k.encode('utf-8'):
        h = ((h ^ b) * 0x100000001B3) & 0xFFFFFFFFFFFFFFFF
    return _AU_IDS['ids'].get(('%016x' % h)[:12], old)


def audio_slots(v):
    """一筆詳解 → {mp3 後綴: 句子}（只含「檔名依位置編號」的例句類；單字本身走共用庫 words/，不會位移）。"""
    out = {}
    if not isinstance(v, dict):
        return out

    def en_of(o):
        ex = o.get('example') if isinstance(o, dict) else None
        t = ex.get('en') if isinstance(ex, dict) else None
        return t.strip() if isinstance(t, str) and t.strip() else None

    for k, ex in enumerate(v.get('examples') or [], 1):
        t = ex if isinstance(ex, str) else (ex or {}).get('en')
        if isinstance(t, str) and t.strip():
            out['_e%d' % k] = t.strip()
    for key, suf in (('collocations', '_c'), ('forms', '_fx'), ('family', '_mx'), ('confusable', '_cf'),
                     ('similar', '_sx'), ('pos_uses', '_p'), ('senses', '_s'), ('derived', '_dx')):
        for k, o in enumerate(v.get(key) or [], 1):
            t = en_of(o)
            if t:
                out['%s%d' % (suf, k)] = t
            for j, x in enumerate((o.get('extra_examples') if isinstance(o, dict) else None) or [], 1):   # 使用者追加的例句：{後綴}{第幾筆}x{第幾句}
                tx = x.get('en') if isinstance(x, dict) else (x if isinstance(x, str) else None)
                if isinstance(tx, str) and tx.strip():
                    out['%s%dx%d' % (suf, k, j)] = tx.strip()
    for k, o in enumerate(v.get('senses') or [], 1):   # 多義每個意思的英文解說：_se{k}
        t = o.get('en') if isinstance(o, dict) else None
        if isinstance(t, str) and t.strip():
            out['_se%d' % k] = t.strip()
    for k, o in enumerate(v.get('collocations') or [], 1):   # 搭配片語本身：_cp{k}
        t = o.get('phrase') if isinstance(o, dict) else None
        if isinstance(t, str) and t.strip():
            out['_cp%d' % k] = t.strip()
    for k, o in enumerate(v.get('pos_uses') or [], 1):   # 每個詞性的英文解說：_pe{k}
        t = o.get('en') if isinstance(o, dict) else None
        if isinstance(t, str) and t.strip():
            out['_pe%d' % k] = t.strip()
    for k, o in enumerate(v.get('paraphrase') or [], 1):
        t = o.get('en') if isinstance(o, dict) else (o if isinstance(o, str) else None)
        if isinstance(t, str) and t.strip():
            out['_pr%d' % k] = t.strip()
    for key, suf in (('en', '_en'), ('en2', '_en2')):
        if isinstance(v.get(key), str) and v[key].strip():
            out[suf] = v[key].strip()
    return out


def audio_slot_report(old_v, new_v):
    """比對同一個字的新舊詳解 → (說明行, 要刪掉重錄的 mp3 檔名)。只列「會讓現有 mp3 對不上」的位置。"""
    a, b = audio_slots(old_v), audio_slots(new_v)
    base = _slot_slug(old_v.get('text') or new_v.get('text'))
    changed = [s for s in a if s in b and _slot_norm(a[s]) != _slot_norm(b[s])]
    gone = [s for s in a if s not in b]
    fresh = [s for s in b if s not in a]
    key = lambda s: (re.sub(r'\d+$', '', s), int(re.search(r'(\d+)$', s).group(1)) if re.search(r'\d+$', s) else 0)
    lines = []
    for s in sorted(changed, key=key):
        lines.append('     ✖ %s：舊「%s」→ 新「%s」（要重錄）' % (_au_name(base, s, a[s]), a[s][:40], b[s][:40]))
    for s in sorted(gone, key=key):
        lines.append('     ✖ %s：新版已沒有這一筆（舊「%s」），沒有別處使用時會變孤兒檔' % (_au_name(base, s, a[s]), a[s][:40]))
    for s in sorted(fresh, key=key):
        lines.append('     ＋ %s：新增「%s」（沒錄過的要錄音，檔名依句子自動產生）' % (s.lstrip('_'), b[s][:40]))
    stale = [_au_name(base, s, a[s]) for s in changed + gone]
    return lines, stale


# ---------- 只追加補丁（confusable_add／similar_add）----------
# 「＋新增易混淆字」的 AI 回傳不再整筆重寫詳解，只回要新增的項目：
#   {"text":"overlook","confusable_add":[{word,ipa,diff,kind,example}],"similar_add":[…],"nw_done":[{id,result}]}
# 合併時由程式接到既有 confusable／similar 陣列「最後面」：既有項目的順序與內容完全不動，
# 所以 mp3 的位置編號（_cf1、_cf2…）不會位移；AI 根本碰不到既有項目。
# collocation_add（網頁常用搭配的「＋ 搭配」）：{phrase, ipa（單字才要）, zh, example:{en,zh}}，同樣接在 collocations 最後面
ADD_FIELDS = (('confusable_add', 'confusable'), ('similar_add', 'similar'), ('collocation_add', 'collocations'))
ADD_ALLOWED = {'text', 'type', 'confusable_add', 'similar_add', 'collocation_add', 'nw_done', 'example_add', 'ex_done', 'cefr', 'level_set', 'say_add'}
# 單字等級（CEFR）：詞條頂層 cefr；延伸字用 level_set 指到 derived／family／confusable／similar／collocations 的某一項
CEFR_VALUES = ('A1', 'A2', 'A2+', 'B1', 'B1+', 'B2', 'B2+', 'C1', 'C2')
PROPER_PK = ('place', 'person', 'company', 'other')   # 專有名詞（proper: true）的子類別：地名／人名／公司品牌機構／其他
PROPER_NOT_USED = ('forms', 'derived', 'family', 'pos_uses', 'senses', 'confusable', 'similar', 'lemma')   # 專有名詞不需要的欄位（有內容會提醒）
LV_BLOCKS = {'derived': ('w',), 'family': ('w',), 'confusable': ('word', 'phrase'), 'similar': ('phrase', 'word'), 'collocations': ('phrase', 'p')}
CF_KINDS = ('spell', 'sound', 'meaning', 'root', 'zhsame', 'antonym', 'related')


def is_add_entry(v):
    """只追加格式：有 confusable_add／similar_add；或只有 text（＋type）＋nw_done（AI 找不到合適的字，只回報處理結果）。"""
    if not isinstance(v, dict):
        return False
    return any(k in v for k, _ in ADD_FIELDS) or 'example_add' in v or 'level_set' in v or 'say_add' in v \
        or (('nw_done' in v or 'ex_done' in v) and set(v) <= {'text', 'type', 'nw_done', 'ex_done'})


def _say_key(o):
    t = o.get('say') if isinstance(o, dict) else ''
    return re.sub(r'\s+', ' ', str(t or '').strip().lower())


def _merge_says(old, new):
    """網頁「＋」自訂發音：says:[{say,zh,ipa}]。以文字去重；同一句再合併時，用新的非空 zh／ipa 更新。"""
    out, at = [], {}
    for o in list(old or []) + list(new or []):
        k = _say_key(o)
        if not k:
            continue
        item = {x: y for x, y in o.items() if y not in ('', None)}
        item['say'] = re.sub(r'\s+', ' ', o['say'].strip())
        if k in at:
            item['say'] = out[at[k]]['say']
            out[at[k]].update(item)
        else:
            at[k] = len(out)
            out.append(item)
    return out


def _add_key(o):
    if isinstance(o, str):
        t = o
    elif isinstance(o, dict):
        t = o.get('word') or o.get('phrase') or ''
    else:
        t = ''
    return re.sub(r'\s+', ' ', str(t).strip().lower())


def _lv_norm(t):
    return re.sub(r'\s+', ' ', str(t or '').strip().lower())


def _lv_key(o, blk):
    """level_set 的一筆（或詳解裡的一項）在 blk 區塊的鍵：依該區塊的欄位順序取第一個有值的。"""
    if isinstance(o, str):
        return _lv_norm(o)
    if not isinstance(o, dict):
        return ''
    return next((_lv_norm(o[f]) for f in LV_BLOCKS[blk] if o.get(f)), '')


def _lv_finds(v, blk, a):
    """在詳解 v 的 blk 區塊裡找 level_set 這一筆 a 指的項目（dict 清單）。
    同一區塊可能有兩個同樣的字（delegation 的 derived 有 delegate v. 和 n.）：a 有 zh 時找中文相同的每一項，沒有 zh 時只取第一項。"""
    k = _lv_key(a, blk)
    if not k:
        return []
    os_ = [o for o in (v.get(blk) or []) if isinstance(o, dict) and _lv_key(o, blk) == k]
    return [o for o in os_ if _zh_key(o.get('zh')) == _zh_key(a['zh'])] if 'zh' in a else os_[:1]


def apply_level_set(m, nv):
    """把 nv 的 cefr／level_set 就地寫進詳解 m（呼叫端已 deepcopy）：只改 cefr 欄位。"""
    if nv.get('cefr') in CEFR_VALUES:
        m['cefr'] = nv['cefr']
    for a in nv.get('level_set') or []:
        if isinstance(a, dict) and a.get('block') in LV_BLOCKS and a.get('cefr') in CEFR_VALUES:
            for o in _lv_finds(m, a['block'], a):
                o['cefr'] = a['cefr']


def _zh_key(t):
    return re.sub(r'\s+', '', str(t or '')).replace('(', '（').replace(')', '）')


def expand_levels(data, items):
    """3i. 等級統一檔 w0d1_levels_….json（網頁維護區「🎚 等級檢查」）：
         {"levels":[{"word":"access","cefr":"B1"},{"word":"hike","cefr":"A2+","by_zh":{"（價格、利率）大幅上漲":"C1"}}]}
       AI 只要決定每個字的等級；這裡找出全題庫用到這個字的每一處，展開成既有的 cefr／level_set 補丁（只改 cefr 欄位），
       之後的檢查、預覽、備份都走原本的流程。by_zh：中文意思（照抄）等級不同時才寫，其餘用 cefr。
       回傳 (補丁清單, 錯誤訊息)。"""
    want, bad = {}, []
    for a in data['levels']:
        w = _lv_norm(a.get('word')) if isinstance(a, dict) else ''
        bp = a.get('by_zh') if isinstance(a, dict) else None
        vals = [a.get('cefr')] + (list(bp.values()) if isinstance(bp, dict) else []) if w else []
        if not w or any(v not in CEFR_VALUES for v in vals) or (bp is not None and not isinstance(bp, dict)):
            bad.append(w or str(a)[:40])
            continue
        want[w] = (a['cefr'], {_zh_key(k): v for k, v in (bp or {}).items()})
    if bad:
        return None, 'levels 有 %d 筆格式不對（要有 word 與 cefr，cefr 只能是 %s）：%s' % (len(bad), '／'.join(CEFR_VALUES), '、'.join(bad[:8]))
    out, hit = [], set()
    for x in items:
        ps = []
        for v in (x.get('extra_vocab') or []) if isinstance(x, dict) else []:
            if not isinstance(v, dict) or not v.get('text'):
                continue
            p, ls, seen = {'text': v['text']}, [], set()
            k = _lv_norm(v['text'])
            if k in want:
                hit.add(k)
                lv = want[k][1].get(_zh_key(v.get('zh')), want[k][0])
                if v.get('cefr') and v['cefr'] != lv:
                    p['cefr'] = lv
            for blk, fs in LV_BLOCKS.items():
                keys = [_lv_key(o, blk) if isinstance(o, dict) else '' for o in v.get(blk) or []]
                for o, k in zip(v.get(blk) or [], keys):
                    if k not in want:
                        continue
                    hit.add(k)
                    lv = want[k][1].get(_zh_key(o.get('zh')), want[k][0])
                    sk = (blk, k, _zh_key(o.get('zh')))
                    if o.get('cefr') and o['cefr'] != lv and sk not in seen:
                        seen.add(sk)
                        f = next(f for f in fs if o.get(f))
                        ls.append({'block': blk, f: o[f], 'cefr': lv})
                        if keys.count(k) > 1:   # 同一區塊有兩個同樣的字：加 zh 指定是哪一個
                            ls[-1]['zh'] = str(o.get('zh') or '')
            if ls or 'cefr' in p:
                ps.append(dict(p, level_set=ls))
        if ps:
            out.append({'week': x['week'], 'day': x['day'], 'extra_vocab': ps})
    if not out:
        miss = [w for w in want if w not in hit]
        return None, '沒有需要修改的等級（%s）' % ('題庫裡找不到：' + '、'.join(miss[:8]) if miss else '題庫已經是這些等級')
    return out, None


# ---------- 等級一致（和網頁「🎚 等級檢查」levelcheck.js 同一套規則；check_daily_檢查題庫.py 直接用這裡的 lv_gap）----------
# 同一個字、同一個意思（中文有共同的詞）要同一個等級；兩邊都有標詞性而且不同時不比。
LV_STEP = {'A1': 0, 'A2': 2, 'A2+': 3, 'B1': 4, 'B1+': 5, 'B2': 6, 'B2+': 7, 'C1': 8, 'C2': 10}
LV_APART = {'notice': ('通知（如離職預告）',)}   # 刻意分開標等級的用法：字 → 中文（照抄）。改這裡時，levelcheck.js 的 LC_APART 要一起改
LV_VERB = ('用', '使', '使感', '發揮', '開立')   # 長的詞只是在前面多了這些字＝動詞用法（發揮功能），和名詞（功能）不算同一個意思


def _lv_pos(p):
    m = re.match(r'[a-z]+', str(p or '').strip().lower())
    k = m.group(0) if m else ''
    return {'vt': 'v', 'vi': 'v', 'verb': 'v', 'noun': 'n', 'adjective': 'adj', 'adverb': 'adv'}.get(k, k)


def _lv_word(x, y):
    if x == y:
        return True
    if min(len(x), len(y)) < 2:
        return False
    a, b = (x, y) if len(x) > len(y) else (y, x)
    i = a.find(b)
    return i >= 0 and a[:i] not in LV_VERB


def _lv_spot(word, cefr, pos, zh):
    """一處等級 → (等級, 詞性, 中文意思清單, 刻意分開的用法)"""
    zh = str(zh or '').strip()
    s = re.sub(r'（[^）]*）|\([^)]*\)|〔[^〕]*〕', '', zh)
    m = [w for w in (re.sub(r'[的地…]+$', '', x) for x in re.split(r'[、；;，,／/\s]+', s)) if w]
    return cefr, _lv_pos(pos), m, zh if zh in LV_APART.get(word, ()) else ''


def _lv_same(a, b):
    if a[1] and b[1] and a[1] != b[1] or a[3] != b[3]:
        return False
    return (not a[2] and not b[2]) or any(_lv_word(x, y) for x in a[2] for y in b[2])


def _lv_gap(ss):
    n = range(len(ss))
    d = lambda i, j: abs(LV_STEP[ss[i][0]] - LV_STEP[ss[j][0]])
    nb = [[j for j in n if j != i and _lv_same(ss[i], ss[j])] for i in n]
    mix = [any(not _lv_same(ss[j], ss[k]) for j in nb[i] for k in nb[i] if j != k) for i in n]   # 同時含兩種意思的項目：符合其中一種的等級就算一致
    g = 0
    for i in n:
        ds = [d(i, j) for j in nb[i] if mix[i] or not mix[j]]
        if ds:
            g = max(g, min(ds) if mix[i] else max(ds))
    return g


def lv_gap(ks, word=''):
    """這個字的不一致程度（0＝一致；2＝差一級）。ks＝[(等級, 詞性, 中文)…]"""
    return _lv_gap([_lv_spot(word, c, p, z) for c, p, z in ks if c in LV_STEP])


def _lv_items(v):
    """一筆詳解裡每一處可標等級的項目：(字, 該項 dict)；含詞條本身，以及只追加補丁的 confusable_add 等。"""
    out = [(_lv_norm(v.get('text')), v)] if v.get('text') else []
    for blk in LV_BLOCKS:
        for f in (blk,) + tuple(ak for ak, fld in ADD_FIELDS if fld == blk):
            out += [(_lv_key(o, blk), o) for o in (v.get(f) if isinstance(v.get(f), list) else []) if isinstance(o, dict) and _lv_key(o, blk)]
    return out


_LV_BANK = {'items': None, 'map': {}}


def _lv_bank(items):
    """全題庫每一處等級：{字: [(等級資料, 屬於哪個詞條)…]}。同一份 items 只算一次。"""
    if _LV_BANK['items'] is not items:
        m = {}
        for x in items:
            for v in (x.get('extra_vocab') or []) if isinstance(x, dict) else []:
                if isinstance(v, dict):
                    own = _lv_norm(v.get('text'))
                    for w, o in _lv_items(v):
                        if o.get('cefr') in LV_STEP:
                            m.setdefault(w, []).append((_lv_spot(w, o['cefr'], o.get('pos'), o.get('zh')), own))
        _LV_BANK.update(items=items, map=m)
    return _LV_BANK['map']


def harmonize_levels(e, items, more=None):
    """合併新詳解時，同一個字、同一個意思沿用題庫已有的等級，才不會每次合併都冒出新的不一致。就地改 e，回傳說明（list）。
    只改「會造成不一致」的項目；AI 給的等級和題庫不衝突就照用。要改題庫已有的等級，請用「🎚 等級檢查」。
    more＝同一次合併、排在前面的檔案的等級 {字: [等級資料…]}，會把 e 的也加進去。"""
    vs = e.get('extra_vocab')
    if Daily.is_fix(e):
        vs = (Daily.fix_body(e).get('extra_vocab') or {}).get('upsert')
    vs = [v for v in vs if isinstance(v, dict)] if isinstance(vs, list) else []
    bank, notes = _lv_bank(items), []
    more = {} if more is None else more
    fresh = {_lv_norm(v.get('text')) for v in vs if not is_add_entry(v)}   # 整筆取代的詞條：舊內容不算
    olds = {}
    if any('level_set' in v or is_add_entry(v) for v in vs):
        art = next((x for x in items if isinstance(x, dict) and Daily().key(x) == Daily().key(e)), {})
        olds = {Daily.xkey(o): o for o in art.get('extra_vocab') or [] if isinstance(o, dict)}
    here = {}
    for v in vs:
        ov = olds.get(Daily.xkey(v)) or {} if is_add_entry(v) else {}
        todo = []   # (字, 要改的 dict, 詞性, 中文)
        for w, o in _lv_items(v):
            if o is v and is_add_entry(v):
                if not ov or ov.get('cefr'):   # 已經有等級、這次特地要改的，不動
                    continue
                todo.append((w, o, ov.get('pos'), ov.get('zh')))
            else:
                todo.append((w, o, o.get('pos'), o.get('zh')))
        for a in v.get('level_set') or [] if isinstance(v.get('level_set'), list) else []:   # 補評等級：題庫裡還沒標的項目
            if isinstance(a, dict) and a.get('block') in LV_BLOCKS:
                for t in _lv_finds(ov, a['block'], a)[:1]:
                    if not t.get('cefr'):
                        todo.append((_lv_key(a, a['block']), a, t.get('pos'), t.get('zh')))
        for w, o, pos, zh in todo:
            c = o.get('cefr')
            if c not in LV_STEP:
                continue
            pool = [s for s, own in bank.get(w, ()) if own not in fresh] + more.get(w, []) + here.get(w, [])
            me = _lv_spot(w, c, pos, zh)
            near = [s[0] for s in pool if _lv_same(me, s)]
            if near and c not in near or near and len(set(near)) > 1:
                base = _lv_gap(pool)
                if _lv_gap(pool + [me]) > base:
                    cands = sorted(set(near), key=lambda x: (-near.count(x), abs(LV_STEP[x] - LV_STEP[c])))
                    best = min(cands, key=lambda x: max(base, _lv_gap(pool + [(x,) + me[1:]])))   # 同分取排在前面的
                    if best != c:
                        o['cefr'] = best
                        me = (best,) + me[1:]
                        notes.append('%s（%s）%s → %s' % (o.get('text') or o.get('w') or o.get('word') or o.get('phrase') or w, str(zh or '').strip() or '沒有中文', c, best))
            here.setdefault(w, []).append(me)
    for w, ss in here.items():
        more.setdefault(w, []).extend(ss)
    return notes


def level_set_applied(old_v, nv):
    """cefr／level_set 是不是都已經是現有詳解的值（重複合併同一個檔案時視為相同）。"""
    if nv.get('cefr') in CEFR_VALUES and old_v.get('cefr') != nv['cefr']:
        return False
    for a in nv.get('level_set') or []:
        if isinstance(a, dict) and a.get('block') in LV_BLOCKS and a.get('cefr') in CEFR_VALUES:
            os_ = _lv_finds(old_v, a['block'], a)
            if not os_ or any(o.get('cefr') != a['cefr'] for o in os_):
                return False
    return True


def level_set_lines(ov, nv):
    """合併確認視窗：這個補丁會把哪些項目的 cefr 改成什麼。"""
    ch = []
    if nv.get('cefr') in CEFR_VALUES and ov.get('cefr') != nv['cefr']:
        ch.append('詞條本身 %s → %s' % (ov.get('cefr') or '（未標）', nv['cefr']))
    for a in nv.get('level_set') or []:
        if isinstance(a, dict) and a.get('block') in LV_BLOCKS and a.get('cefr') in CEFR_VALUES:
            for o in _lv_finds(ov, a['block'], a):
                if o.get('cefr') == a['cefr']:
                    continue
                ch.append('%s「%s」%s → %s' % (a['block'], a.get(LV_BLOCKS[a['block']][0]) or a.get('word') or a.get('phrase'), o.get('cefr') or '（未標）', a['cefr']))
    if not ch:
        return []
    return ['     ＋ 只標 CEFR 等級 %d 筆（不影響音檔）：%s' % (len(ch), '；'.join(ch[:6]) + ('…' if len(ch) > 6 else ''))]


def apply_add_entry(old_v, nv):
    """把只追加的 nv 併進既有詳解 old_v：新項目一律接在陣列最後面，重複（含本字自己）略過，其餘欄位原樣。"""
    m = copy.deepcopy(old_v)
    own = Daily.xkey(m)
    for ak, fld in ADD_FIELDS:
        add = nv.get(ak)
        if not isinstance(add, list) or not add:
            continue
        cur = m.get(fld) if isinstance(m.get(fld), list) else []
        have = {_add_key(o) for o in cur}
        for o in add:
            k = _add_key(o)
            if not k or k == own or k in have:
                continue
            cur.append(copy.deepcopy(o))
            have.add(k)
        m[fld] = cur
    if nv.get('say_add'):
        m['says'] = _merge_says(m.get('says'), nv['say_add'])
    ea = nv.get('example_add')
    if isinstance(ea, list) and ea:
        apply_example_add(m, ea)
    apply_level_set(m, nv)
    for dk in ('nw_done', 'ex_done'):
        nd = nv.get(dk)
        if isinstance(nd, list) and nd:
            old_nd = [o for o in (m.get(dk) or []) if isinstance(o, dict)]
            new_ids = {o.get('id') for o in nd if isinstance(o, dict)}
            m[dk] = [o for o in old_nd if o.get('id') not in new_ids] + copy.deepcopy([o for o in nd if isinstance(o, dict)])
    return m


def add_applied(old_v, nv):
    """這個只追加是不是已經合併過了（重複合併同一個檔案時，視為相同）。"""
    for ak, fld in ADD_FIELDS:
        have = {_add_key(o) for o in (old_v.get(fld) or [])}
        if any(_add_key(o) not in have for o in (nv.get(ak) or []) if _add_key(o) and _add_key(o) != Daily.xkey(old_v)):
            return False
    if nv.get('say_add') and _merge_says(old_v.get('says'), nv['say_add']) != _merge_says(old_v.get('says'), []):
        return False
    for a in nv.get('example_add') or []:
        if not example_add_applied(old_v, a):
            return False
    if not level_set_applied(old_v, nv):
        return False
    for dk in ('nw_done', 'ex_done'):
        ids = {o.get('id') for o in (old_v.get(dk) or []) if isinstance(o, dict)}
        if not all(isinstance(o, dict) and o.get('id') in ids for o in (nv.get(dk) or [])):
            return False
    return True


# ---------- 例句追加補丁（example_add）----------
# 網頁詳解頁每個用法（詞性、多義、搭配、屈折變化、相關字、近義、例句、同義改寫）後面的「＋」：
# 使用者手打一句，或請 AI 再多寫 N 句；手打的句子一定要經過 AI 檢查並補中文翻譯，才會合併進 daily.json。
#   {"text":"surcharge","example_add":[{"block":"pos_uses","pos":"n.","zh":"額外費用、附加費","examples":[{"en":"…","zh":"…"}]}],
#    "ex_done":[{"id":"x…","result":"added"}]}
# 存放位置（都是「只追加」，既有內容與 mp3 編號不會位移）：
#   pos_uses／senses／collocations／forms／family／similar 的每一筆 → 該筆底下 extra_examples:[{en,zh}]，接在最後面，原本的 example 不動
#   examples／paraphrase（整個區塊就是一串句子）→ 直接接在該陣列最後面，新項目多一個 added:1 當記號
# extra_examples 的 mp3 檔名：{字slug}_{後綴}{第幾筆}x{第幾句}.mp3，例如 surcharge_p1x2.mp3（網頁 notes.js、auto_speech_產生語音mp3.py 用同一套）。
EX_BLOCKS = {   # block → (清單欄位, 用什麼比對是哪一筆, mp3 後綴)
    'pos_uses': ('pos_uses', 'pos_zh', 'p'),
    'senses': ('senses', 'pos_zh', 's'),
    'collocations': ('collocations', 'phrase', 'c'),
    'forms': ('forms', 'w', 'fx'),
    'family': ('family', 'w', 'mx'),
    'confusable': ('confusable', 'phrase', 'cf'),
    'similar': ('similar', 'phrase', 'sx'),
    'derived': ('derived', 'w', 'dx'),   # 同字族（Word Family）每個字的例句
}
EX_DIRECT = {'examples': ('examples', 'e'), 'paraphrase': ('paraphrase', 'pr')}   # block → (陣列欄位, mp3 後綴)
EX_ADD_KEYS = {'block', 'pos', 'zh', 'phrase', 'p', 'word', 'w', 'label', 'examples'}


def _nz(s):
    return re.sub(r'\s+', ' ', str(s or '').strip().lower())


def _en_key(s):
    """英文句子的比對鍵：忽略大小寫、多餘空白、句尾標點與彎引號（用來判斷「重複的英文句子」）。"""
    s = str(s or '').replace('\u2019', "'").replace('\u2018', "'").replace('\u201c', '"').replace('\u201d', '"')
    s = re.sub(r'\s+', ' ', s.strip().lower())
    return re.sub(r'[\s.!?"\']+$', '', s)


def _ex_en(o):
    if isinstance(o, str):
        return o
    return o.get('en') if isinstance(o, dict) else None


def _ex_usage_key(blk, o):
    kind = EX_BLOCKS[blk][1]
    if kind == 'pos_zh':
        return (_nz(o.get('pos')), _nz(o.get('zh')))
    if kind == 'phrase':
        return _nz(o.get('phrase') or o.get('p') or o.get('word'))
    return _nz(o.get('w') or o.get('word'))


def _ex_usage_label(blk, o):
    kind = EX_BLOCKS[blk][1]
    if kind == 'pos_zh':
        return '%s %s' % (o.get('pos') or '', o.get('zh') or '')
    return str(o.get('phrase') or o.get('p') or o.get('w') or o.get('word') or '')


def resolve_ex_target(v, a):
    """example_add 的一筆要加到詳解 v 的哪裡。回傳 (block, 第幾筆（0 起算；examples／paraphrase 是 None）, 錯誤訊息或 None)。"""
    if not isinstance(a, dict):
        return None, None, '不是物件'
    blk = a.get('block')
    if blk is not None and blk not in EX_BLOCKS and blk not in EX_DIRECT:
        return None, None, 'block「%s」不認得（可用：%s）' % (blk, '／'.join(list(EX_BLOCKS) + list(EX_DIRECT)))
    if blk in EX_DIRECT:
        return blk, None, None
    cand = [blk] if blk else ['pos_uses', 'senses']
    hits = []
    for b in cand:
        key = _ex_usage_key(b, a)
        if (not key) if isinstance(key, str) else not any(key):
            continue
        for i, o in enumerate(v.get(EX_BLOCKS[b][0]) or []):
            if isinstance(o, dict) and _ex_usage_key(b, o) == key:
                hits.append((b, i))
    if blk == 'forms' and len(hits) > 1 and a.get('label'):
        hits = [h for h in hits if _nz(v['forms'][h[1]].get('label')) == _nz(a['label'])]
    if len(hits) == 1:
        return hits[0][0], hits[0][1], None
    if hits:
        return None, None, '有 %d 筆一樣的用法（%s），無法判斷是哪一筆；請加上 block%s' % (
            len(hits), '、'.join(sorted({h[0] for h in hits})), '（forms 同一個字有兩種 label 時再加 label）' if blk == 'forms' else '')
    names = []
    for b in cand:
        names += ['%s：%s' % (b, _ex_usage_label(b, o).strip()) for o in (v.get(EX_BLOCKS[b][0]) or []) if isinstance(o, dict)]
    return None, None, '找不到對應的用法（%s）；現有：%s' % (
        '、'.join(str(a.get(k)) for k in ('pos', 'zh', 'phrase', 'w') if a.get(k)) or '沒有寫 pos／zh／phrase／w',
        '、'.join(names[:8]) or '（這個詳解沒有這個區塊）')


def _ex_have(v, blk, idx):
    """這個位置目前已有的英文句子鍵集合，以及目前的筆數（用來算新檔名）。"""
    if blk in EX_DIRECT:
        arr = v.get(EX_DIRECT[blk][0]) or []
        return {_en_key(_ex_en(o)) for o in arr if _ex_en(o)}, len(arr)
    item = v[EX_BLOCKS[blk][0]][idx]
    ex = item.get('extra_examples') if isinstance(item.get('extra_examples'), list) else []
    have = {_en_key(_ex_en(item.get('example'))), *[_en_key(_ex_en(x)) for x in ex]}
    have.discard('')
    return have, len(ex)


def _ex_clean(x):
    return {'en': str(x.get('en')).strip(), 'zh': str(x.get('zh') or '').strip()}


def apply_example_add(m, adds):
    """把 example_add 就地併進詳解 m（呼叫端已 deepcopy）：只追加，重複的英文句子略過。回傳 (新增句數, 略過句數)。"""
    n_new = n_skip = 0
    for a in adds:
        blk, idx, err = resolve_ex_target(m, a)
        if err:
            continue   # 驗證已擋下，這裡只是保險
        have, _ = _ex_have(m, blk, idx)
        for x in a.get('examples') or []:
            if not isinstance(x, dict) or not str(x.get('en') or '').strip():
                continue
            k = _en_key(x['en'])
            if k in have:
                n_skip += 1
                continue
            have.add(k)
            n_new += 1
            if blk in EX_DIRECT:
                fld = EX_DIRECT[blk][0]
                if not isinstance(m.get(fld), list):
                    m[fld] = []
                o = _ex_clean(x)
                o['added'] = 1
                m[fld].append(o)
            else:
                item = m[EX_BLOCKS[blk][0]][idx]
                if not isinstance(item.get('extra_examples'), list):
                    item['extra_examples'] = []
                item['extra_examples'].append(_ex_clean(x))
    return n_new, n_skip


def example_add_applied(v, a):
    """這一筆 example_add 的句子是不是都已經在詳解裡了（重複合併同一個檔案時視為相同）。"""
    blk, idx, err = resolve_ex_target(v, a)
    if err:
        return False
    have, _ = _ex_have(v, blk, idx)
    return all(_en_key(x.get('en')) in have for x in a.get('examples') or [] if isinstance(x, dict) and str(x.get('en') or '').strip())


def example_add_lines(ov, nv):
    """合併確認視窗：這個 example_add 會新增哪些句子、要錄哪些 mp3。"""
    out = []
    for a in nv.get('example_add') or []:
        blk, idx, err = resolve_ex_target(ov, a)
        if err:
            continue
        have, n0 = _ex_have(ov, blk, idx)
        seen, new = set(have), []
        for x in a.get('examples') or []:
            if isinstance(x, dict) and str(x.get('en') or '').strip() and _en_key(x['en']) not in seen:
                seen.add(_en_key(x['en']))
                new.append(x)
        skip = len([x for x in a.get('examples') or [] if isinstance(x, dict)]) - len(new)
        if blk in EX_DIRECT:
            where = blk
        else:
            where = '%s「%s」' % (blk, _ex_usage_label(blk, ov[EX_BLOCKS[blk][0]][idx]).strip())
        if new or skip:
            out.append('   「%s」：%s 追加 %d 句%s' % (ov.get('text'), where, len(new), '（另有 %d 句重複，略過）' % skip if skip else ''))
        if new:
            out.append('     ＋ 新增 %d 句例句要錄音，檔名依句子自動產生；既有的 mp3 不變' % len(new))
    return out


def carry_extras(old_v, new_v):
    """整筆取代詳解時，把舊詳解裡「使用者追加的」東西帶到新的那一筆：extra_examples（依用法比對）、
    examples／paraphrase 裡 added:1 的句子、ex_done。回傳 (帶過去之後的新詳解, 對不上而會丟掉的說明 list)。"""
    new_v = copy.deepcopy(new_v)
    lost = []
    if not isinstance(old_v, dict) or not isinstance(new_v, dict):
        return new_v, lost
    for blk, (fld, _kind, _suf) in EX_BLOCKS.items():
        for o in old_v.get(fld) or []:
            ex = o.get('extra_examples') if isinstance(o, dict) else None
            if not ex:
                continue
            key = _ex_usage_key(blk, o)
            tgt = next((n for n in (new_v.get(fld) or []) if isinstance(n, dict) and _ex_usage_key(blk, n) == key), None)
            if tgt is None:
                lost.append('%s「%s」底下的 %d 句追加例句（新版已沒有這個用法）' % (blk, _ex_usage_label(blk, o).strip(), len(ex)))
                continue
            cur = tgt.get('extra_examples') if isinstance(tgt.get('extra_examples'), list) else []
            have = {_en_key(_ex_en(tgt.get('example'))), *[_en_key(_ex_en(x)) for x in cur]}
            for x in ex:
                if _en_key(_ex_en(x)) not in have:
                    cur.append(copy.deepcopy(x))
                    have.add(_en_key(_ex_en(x)))
            tgt['extra_examples'] = cur
    for blk, (fld, _suf) in EX_DIRECT.items():
        added = [o for o in (old_v.get(fld) or []) if isinstance(o, dict) and o.get('added')]
        if not added:
            continue
        cur = new_v.get(fld) if isinstance(new_v.get(fld), list) else []
        have = {_en_key(_ex_en(o)) for o in cur}
        for o in added:
            if _en_key(o.get('en')) not in have:
                cur.append(copy.deepcopy(o))
                have.add(_en_key(o.get('en')))
        new_v[fld] = cur
    old_ed = [o for o in (old_v.get('ex_done') or []) if isinstance(o, dict)]
    if old_ed:
        new_ids = {o.get('id') for o in (new_v.get('ex_done') or []) if isinstance(o, dict)}
        new_v['ex_done'] = [o for o in old_ed if o.get('id') not in new_ids] + [o for o in (new_v.get('ex_done') or []) if isinstance(o, dict)]
    if old_v.get('says'):
        new_v['says'] = _merge_says(old_v['says'], new_v.get('says'))
    return new_v, lost


def did(week, day):
    """文章 id：D8 是專案，day 8、9、10… ＝ 專案內第 1、2、3 篇 → w1d8-1、w1d8-2…；其他天照舊 w1d3。"""
    return 'w%dd8-%d' % (week, day - 7) if day >= 8 else 'w%dd%d' % (week, day)


def dlab(day):
    return 'D8-%d' % (day - 7) if day >= 8 else 'D%d' % day
TIER = {'e': 'easy', 'm': 'medium', 'h': 'hard'}
TIER_ZH = {'easy': '初級', 'medium': '中級', 'hard': '高級'}
TIER_RANGE = {'easy': (500, 550), 'medium': (600, 650), 'hard': (700, 800)}
DEFAULT_SCENES = {'d1': ['office'], 'd2': ['restaurant'], 'd3': ['store'], 'd4': ['street', 'station'],
                  'd5': ['workplace'], 'd6': ['hotel', 'home'], 'd7': ['outdoor']}


# ───────────────────────── 共用工具 ─────────────────────────

def read_json(path):
    """讀取 JSON，回傳 (資料, 錯誤訊息)。容許 UTF-8 BOM 與 ```json 圍欄。"""
    with open(path, 'r', encoding='utf-8-sig') as f:
        text = f.read()
    try:
        return json.loads(text), None
    except json.JSONDecodeError as first:
        err = first
    t = text.strip()
    if t.startswith('```'):
        t = re.sub(r'^```[a-zA-Z]*\s*\n', '', t)
        t = re.sub(r'\n?```\s*$', '', t)
        try:
            return json.loads(t), None
        except json.JSONDecodeError as second:
            err = second
    return None, 'JSON 語法錯誤（第 %d 行、第 %d 欄）：%s' % (err.lineno, err.colno, err.msg)


def split_main(data):
    if isinstance(data, list):
        return data, None
    if isinstance(data, dict) and isinstance(data.get('items'), list):
        return data['items'], None
    return None, '主檔格式不正確（需為陣列，或含 items 陣列的物件）'


def domains_of(data):
    """主題對照：以主檔 _spec.domains 為準，沒有就用預設。"""
    d = data.get('_spec', {}).get('domains') if isinstance(data, dict) else None
    if isinstance(d, dict) and d:
        return {k: list(v.get('scenes', [])) for k, v in d.items() if isinstance(v, dict)}
    return DEFAULT_SCENES


def norm(s):
    return re.sub(r'[^a-z0-9 ]', '', str(s).lower()).strip()


def n_words(s):
    return len(re.findall(r"[A-Za-z0-9']+", str(s)))


def cefr_of_score(s):
    # 與 daily.js 的 cefrOf、daily.json _spec 的 rules.difficulty.cefr 同一套（≤550 A2+、600 B1、650 B1+、700–750 B2、800 B2+、≥850 C1；中間值依區間）
    return 'A2+' if s < 575 else 'B1' if s < 625 else 'B1+' if s < 675 else 'B2' if s < 775 else 'B2+' if s < 825 else 'C1'


def similar(a, b, th=0.85):
    """兩句（已 norm）是否相同或雷同。"""
    if not a or not b:
        return False
    if a == b:
        return True
    sm = difflib.SequenceMatcher(None, a, b)
    return sm.real_quick_ratio() >= th and sm.quick_ratio() >= th and sm.ratio() >= th


def sort_key_id(e):
    m = ID_RE.match(str(e.get('id') if isinstance(e, dict) else ''))
    return (int(m.group(1)), int(m.group(2)), 'emh'.index(m.group(3))) if m else (99, 0, 0)


def build_index(items):
    """把主檔題目建成索引，檢查 tag／vocab／句子／圖片／問句重複時用。"""
    idx = {'tag': {}, 'vocab': {}, 'pool': {}, 'image': {}, 'q': []}
    for o in items:
        if not isinstance(o, dict):
            continue
        i = o.get('id')
        t = str(o.get('tag') or '').strip()
        if t:
            idx['tag'].setdefault(t, set()).add(i)
        if o.get('image'):
            idx['image'].setdefault(o['image'], set()).add(i)
        for v in o.get('vocab') or []:
            if isinstance(v, dict) and v.get('word'):
                idx['vocab'].setdefault(norm(v['word']), set()).add(i)
        for p in o.get('pool') or []:
            if isinstance(p, dict) and p.get('t'):
                idx['pool'].setdefault(norm(p['t']), set()).add(i)
        q = o.get('q')
        if isinstance(q, dict) and isinstance(q.get('t'), str):
            idx['q'].append((i, q['t'], norm(q['t'])))
    return idx


def others_of(table, key, self_id):
    return sorted(str(x) for x in table.get(key, ()) if x != self_id)


def check_level(e, suffix, er, wa):
    """photo / part2 共用的 level 檢查。"""
    lv = e.get('level')
    if not isinstance(lv, dict):
        er.append('缺少 level')
        return
    sc = lv.get('score')
    if not isinstance(sc, int) or isinstance(sc, bool):
        er.append('level.score 必須是整數')
    elif sc % 50:
        wa.append('level.score 建議為 50 的倍數')
    if lv.get('tier') != TIER[suffix]:
        er.append('level.tier 必須等於 id 尾碼（%s → %s），目前是 %r' % (suffix, TIER[suffix], lv.get('tier')))
    elif isinstance(sc, int) and not isinstance(sc, bool):
        lo, hi = TIER_RANGE[lv['tier']]
        if not lo <= sc <= hi:
            er.append('level.score %d 不在%s的範圍 %d–%d（初級 500–550、中級 600–650、高級 700–800）' % (
                sc, TIER_ZH[lv['tier']], lo, hi))
        elif lv.get('cefr') and lv['cefr'] != cefr_of_score(sc):
            wa.append('level.cefr 建議為 %s（score %d），目前是 %s' % (cefr_of_score(sc), sc, lv['cefr']))
    for k in ('cefr', 'why'):
        if not lv.get(k):
            wa.append('level.%s 是空的' % k)


def check_vocab(e, blob, ctx, er, wa, lo=2, hi=4):
    """photo / part2 共用的 vocab 檢查。blob = 單字應出現的文字（已 norm）。"""
    vocab = e.get('vocab')
    if not isinstance(vocab, list) or not vocab:
        er.append('缺少 vocab')
        return
    if not lo <= len(vocab) <= hi:
        wa.append('vocab 有 %d 個（建議 %d–%d 個）' % (len(vocab), lo, hi))
    seen = set()
    for i, v in enumerate(vocab, 1):
        if not isinstance(v, dict):
            er.append('vocab 第 %d 項不是物件' % i)
            continue
        miss = [k for k in ('word', 'ipa', 'pos', 'col', 'zh') if not str(v.get(k) or '').strip()]
        if miss:
            er.append('vocab 第 %d 項缺少：%s' % (i, ', '.join(miss)))
            continue
        w = norm(v['word'])
        stem = w if ' ' in w else re.sub(r'e$', '', w)
        if blob and not re.search(r'\b' + re.escape(stem), blob):
            wa.append('單字「%s」沒有出現在題目的句子中' % v['word'])
        if w in seen:
            wa.append('單字「%s」在本題重複' % v['word'])
        seen.add(w)
        dup = others_of(ctx['idx']['vocab'], w, e.get('id'))
        if dup:
            wa.append('單字「%s」與其他題目重複：%s' % (v['word'], '、'.join(dup[:5])))


def check_pool_common(e, ctx, er, wa, trap_ok, wmin, wmax, pattern_ok=None):
    """photo / part2 共用的 pool 檢查。回傳 pool 句子（已 norm）。"""
    pool = e.get('pool')
    texts = []
    if not isinstance(pool, list) or len(pool) != 12:
        er.append('pool 必須剛好 12 句（目前 %s）' % (len(pool) if isinstance(pool, list) else '沒有'))
        return texts
    n_ok, kinds, patterns = 0, set(), []
    for i, p in enumerate(pool, 1):
        if not isinstance(p, dict) or not str(p.get('t') or '').strip() or not isinstance(p.get('ok'), bool):
            er.append('pool 第 %d 句格式不對（需要 t 與 ok:true/false）' % i)
            continue
        texts.append(norm(p['t']))
        if p['ok']:
            n_ok += 1
            if p.get('trap') != 'correct':
                er.append("pool 第 %d 句 ok:true，trap 應為 'correct'" % i)
            if not str(p.get('why', '')).startswith('正解：'):
                wa.append("pool 第 %d 句（正解）的 why 建議以「正解：」開頭" % i)
            if pattern_ok is not None:
                if p.get('pattern') not in pattern_ok:
                    wa.append('pool 第 %d 句（正解）pattern %r 不在合法值（%s）' % (i, p.get('pattern'), '、'.join(pattern_ok)))
                patterns.append(p.get('pattern'))
        elif p.get('trap') not in trap_ok:
            er.append('pool 第 %d 句 trap 不合法：%r' % (i, p.get('trap')))
        else:
            kinds.add(p['trap'])
        if not str(p.get('zh') or '').strip():
            wa.append('pool 第 %d 句缺少 zh' % i)
        if not str(p.get('why') or '').strip():
            wa.append('pool 第 %d 句缺少 why' % i)
        if not wmin <= n_words(p['t']) <= wmax:
            wa.append('pool 第 %d 句有 %d 個字（建議 %d–%d）' % (i, n_words(p['t']), wmin, wmax))
    if n_ok != 3:
        er.append('pool 必須 3 句 ok:true、9 句 ok:false（目前 ok:true 有 %d 句）' % n_ok)
    if len(set(texts)) != len(texts):
        er.append('pool 裡有重複的句子')
    if pattern_ok is not None:
        e['_patterns'] = patterns   # 暫存給呼叫端，之後會移除
    if n_ok == 3 and len(kinds) < 4 and pattern_ok is not None:
        wa.append('錯誤句只涵蓋 %d 種 trap（建議 4 種以上）' % len(kinds))
    dup = sorted({o for t in texts for o in others_of(ctx['idx']['pool'], t, e.get('id'))})
    if dup:
        wa.append('有句子與既有題目重複：%s' % '、'.join(dup))
    return texts


# ───────────────────────── 題庫設定（三種題庫的差異都在這裡） ─────────────────────────

class Profile(object):
    name = ''            # daily / photo / part2
    title = ''           # 介面顯示名稱
    main_name = ''       # 主檔檔名
    backup_prefix = ''
    has_dups = False     # 是否要做「問句雷同」人工確認（part2）
    compact = False      # 主檔寫回時是否去掉縮排與換行（檔案很大的 daily.json、quiz_items.json 用）
    empty_hint = ''
    done_note = ''

    # 題目身分
    def key(self, e):
        raise NotImplementedError

    def label_of(self, e):
        return str(self.key(e))

    def fmt_key(self, k):
        return str(k)

    def key_sort(self, k):
        return k

    def describe(self, e):
        return str(e.get('tag', '')) if isinstance(e, dict) else ''

    # 檔案
    def get_entries(self, data):
        raise NotImplementedError

    def is_candidate(self, fname):
        return True

    def is_auto(self, fname):
        return False

    # 檢查
    def make_ctx(self, items, data):
        return {}

    def validate(self, e, ctx):
        return [], []

    def extra_detail(self, e):
        return []

    def find_dups(self, e, refs):
        return []

    # 合併
    def same_content(self, a, b):
        return a == b

    def finalize(self, e, old):
        pass

    def sort_items(self, items):
        pass

    def merge_prepare(self, new_by_key):
        """合併前（finalize 之前）取得需要的資訊，回傳值會原封不動交給 merge_finish。"""
        return None

    def merge_finish(self, out, token):
        """所有題目合併完、排序前呼叫；回傳要顯示給使用者看的說明（list[str]）。"""
        return []

    # 寫檔前後的副作用（目前只有 daily 的文稿補丁會用到：把舊版備份進 _trash、移走舊 mp3）
    def confirm_notes(self, batch, existing, root):
        return []

    def before_write(self, main_path, new_by_key, old_by_key):
        return None

    def after_write(self, state):
        pass

    def abort_write(self, state):
        pass


class IdProfile(Profile):
    """photo、part2：以 id 為鍵。"""

    def key(self, e):
        return e.get('id') if isinstance(e, dict) else None

    def label_of(self, e):
        return str(self.key(e) or '（無 id）')

    def key_sort(self, k):
        return sort_key_id({'id': k})

    def get_entries(self, data):
        if isinstance(data, list):
            return data, None
        if isinstance(data, dict):
            if isinstance(data.get('items'), list):
                return data['items'], None
            if 'id' in data:
                return [data], None
        return None, '不是題庫資料（需為單一題目物件、題目陣列，或含 items 的物件）'

    def sort_items(self, items):
        items.sort(key=sort_key_id)


# ───── daily ─────

class Daily(Profile):
    name = 'daily'
    title = '每日文章'
    main_name = 'daily.json'
    backup_prefix = 'daily'
    name_re = re.compile(r'^w(\d+)d(\d+)(?:-(\d+))?', re.I)   # w1d3、w1d8-2（D8 專案：d8-N ＝ day 7+N）
    empty_hint = '資料夾內沒有找到其他 .json 檔。\n請把副檔放在程式所在資料夾，再按「重新掃描」，例如 w1d3.json。'
    done_note = '記得把對應的 mp3 放進 audio 資料夾（例如 audio/daily/w1d3.mp3），並完成 timing 對時。（若合併的是 _extra 或 _fix 補丁，重新整理網頁即可看到；文稿補丁需要重錄 mp3 並重新對時。）'
    XTYPES = ('word', 'phrase', 'sentence')
    compact = True   # daily.json 很大：寫回時一個單字一行、不縮排（dump_lines）

    @staticmethod
    def is_patch(e):
        """補丁：只有 week／day／extra_vocab，沒有文章本體。"""
        return isinstance(e, dict) and 'extra_vocab' in e and 'fix' not in e and not any(k in e for k in ('passage', 'questions', 'vocab', 'zh', 'tag'))

    # ── P2／P3a：文稿補丁 與 修正（fix）補丁 ──────────────────────────────
    # 文稿補丁  w1d1_passage.json：{week, day, passage, presentation_phrases?, keep_audio?}（只有這些鍵；句型空陣列或不附＝不改）
    # 修正補丁  w1d1_fix.json    ：{week, day, fix:{zh, vocab:{upsert,remove}, extra_vocab:{upsert,remove}, questions, presentation_phrases, changes}}
    #           （也接受把這些欄位平鋪在最外層、並加上 "fix": true 的寫法）
    TEXT_PATCH_KEYS = ('week', 'day', 'passage', 'presentation_phrases', 'keep_audio')
    FIX_FIELDS = ('zh', 'level', 'vocab', 'extra_vocab', 'questions', 'presentation_phrases', 'changes')

    @staticmethod
    def fix_body(e):
        f = e.get('fix') if isinstance(e, dict) else None
        if isinstance(f, dict):
            return f
        if f is True:
            return {k: e[k] for k in Daily.FIX_FIELDS if k in e}
        return None

    @staticmethod
    def is_fix(e):
        if not isinstance(e, dict) or 'fix' not in e or Daily.fix_body(e) is None:
            return False
        allowed = {'week', 'day', 'fix'} | (set(Daily.FIX_FIELDS) if e.get('fix') is True else set())
        return set(e) <= allowed

    @staticmethod
    def is_text_patch(e):
        return isinstance(e, dict) and 'passage' in e and set(e) <= set(Daily.TEXT_PATCH_KEYS)

    @staticmethod
    def is_ext(e):
        """延伸單字清單：只有 week／day／ext_add（max 選填）。"""
        return isinstance(e, dict) and 'ext_add' in e and set(e) <= {'week', 'day', 'max', 'ext_add'}

    def ext_filter(self, e, olds):
        """→ (要加的, [(字, 略過原因)])。olds＝{(week, day): 文章}。"""
        me, used = self.key(e), {}
        for k, x in olds.items():
            here = k == me
            for v in x.get('vocab') or []:
                if isinstance(v, dict):
                    for f in self.word_forms(v.get('word')):
                        used.setdefault(f, '本篇的核心單字' if here else '%s 的核心單字' % self.fmt_key(k))
            for v in x.get('extra_vocab') or []:
                used.setdefault(self.xkey(v), '已經有詳解（%s）' % ('TSL 字庫' if x.get('library') else self.fmt_key(k)))
            for v in x.get('ext_words') or []:
                used.setdefault(self.xkey(v), '本篇選過了' if here else '已在 %s 延伸' % self.fmt_key(k))
        used.pop('', None)
        cap = e['max'] if isinstance(e.get('max'), int) and not isinstance(e.get('max'), bool) and e['max'] > 0 else EXT_ADD_MAX
        keep, skip = [], []
        for v in e['ext_add']:
            t = re.sub(r'\s+', ' ', v['text'].strip())
            why = used.get(t.lower()) or ('超過這次的上限 %d 個' % cap if len(keep) >= cap else '')
            if why:
                skip.append((t, why))
                continue
            used[t.lower()] = '清單裡重複'
            keep.append({'text': t, 'type': v.get('type') or ('phrase' if ' ' in t else 'word'), 'from': str(v.get('from') or '').strip(), 'why': str(v.get('why') or '').strip()})
        return keep, skip

    def validate_ext(self, e, ctx):
        er, old = self._patch_target(e, ctx, '延伸單字')
        wa, xs = [], e.get('ext_add')
        if old is not None and old.get('library'):
            er.append('延伸單字要放在文章裡，不能放在 TSL 字庫')
        if not isinstance(xs, list) or not xs:
            er.append('ext_add 必須是非空陣列')
            return er, wa
        for i, v in enumerate(xs, 1):
            t = v.get('text') if isinstance(v, dict) else None
            if not isinstance(t, str) or not re.search(r'[A-Za-z]', t) or re.search(r'[\u4e00-\u9fff]', t) or len(t.strip()) > 80:
                er.append('ext_add 第 %d 項的 text 必須是英文單字或片語' % i)
            elif v.get('type') not in (None, '', 'word', 'phrase'):
                er.append('「%s」type 只能是 word 或 phrase' % t)
        if er:
            return er, wa
        keep, skip = self.ext_filter(e, ctx.get('olds') or {})
        wa += ['略過「%s」：%s' % s for s in skip]
        if not keep:
            wa.append('沒有新的延伸單字可以加')
        e['ext_add'] = keep   # 之後的合併與預覽只處理留下來的
        return er, wa

    @staticmethod
    def wkey(v):
        return re.sub(r'\s+', ' ', str(v.get('word') if isinstance(v, dict) else v or '').strip().lower())

    @staticmethod
    def norm_passage(p):
        return str(p).replace('\r\n', '\n').replace('\r', '\n')

    def keeps_audio(self, old, e):
        """文稿補丁：mp3 可以留著嗎？念的字沒變（只改標點、大小寫、空白），或補丁寫了 keep_audio（mp3 念的本來就是新文稿）。"""
        return e.get('keep_audio') is True or _redo_text_key(old.get('passage')) == _redo_text_key(e.get('passage'))

    def apply_text_patch(self, old, e):
        """只換 passage；timing 清空；寫 edited（日期）與 review_pending；有附句型（非空）才整組取代句型。
        文稿其實沒變（只是順便換簡報句型）時：timing、mp3、edited、review_pending 都不動，只換句型。"""
        m = copy.deepcopy(old)
        if self.norm_passage(e['passage']) != old.get('passage'):
            m['passage'] = self.norm_passage(e['passage'])
            m['timing'] = []
            m['edited'] = datetime.now().strftime('%Y-%m-%d')
            m['review_pending'] = True
        pp = e.get('presentation_phrases')
        if isinstance(pp, list) and pp:
            m['presentation_phrases'] = copy.deepcopy(pp)
        return m

    def apply_fix(self, old, e):
        """fix 補丁套用到舊文章（回傳新的一份，不改 old）。空欄位＝不改；一律清除 review_pending。"""
        f, m = self.fix_body(e), copy.deepcopy(old)
        if isinstance(f.get('zh'), str) and f['zh'].strip():
            m['zh'] = f['zh']
        if isinstance(f.get('level'), dict) and f['level']:
            m['level'] = copy.deepcopy(f['level'])
        for fld, kf in (('vocab', self.wkey), ('extra_vocab', self.xkey)):
            ch = f.get(fld)
            if not isinstance(ch, dict) or not (ch.get('upsert') or ch.get('remove')):
                continue
            cur = list(m.get(fld) or [])
            rm = {kf(x) for x in (ch.get('remove') or [])}
            cur = [o for o in cur if kf(o) not in rm]
            for nv in ch.get('upsert') or []:
                i = next((j for j, o in enumerate(cur) if kf(o) == kf(nv)), None)
                if i is None:
                    cur.append(copy.deepcopy(nv))
                elif fld == 'extra_vocab':
                    cur[i] = carry_extras(cur[i], nv)[0]   # 使用者追加的例句一併帶過去
                else:
                    cur[i] = copy.deepcopy(nv)
            if cur:
                m[fld] = cur
            else:
                m.pop(fld, None)
        for fld in ('questions', 'presentation_phrases'):
            if isinstance(f.get(fld), list) and f[fld]:
                m[fld] = copy.deepcopy(f[fld])
        m.pop('review_pending', None)
        return m

    @staticmethod
    def xkey(v):
        return re.sub(r'\s+', ' ', str(v.get('text') if isinstance(v, dict) else v or '').strip().lower())

    def key(self, e):
        return (e.get('week'), e.get('day')) if isinstance(e, dict) else (None, None)

    def label_of(self, e):
        if isinstance(e, dict) and isinstance(e.get('week'), int) and isinstance(e.get('day'), int):
            return 'W%d %s' % (e['week'], dlab(e['day']))
        return '（無 week/day）'

    def fmt_key(self, k):
        return 'W%dD%d' % k if all(isinstance(x, int) for x in k) else str(k)

    def key_sort(self, k):
        return tuple(x if isinstance(x, int) else 0 for x in k)

    def get_entries(self, data):
        if isinstance(data, list):
            return data, None
        if isinstance(data, dict):
            for k in ('items', 'week_entries', 'entries'):
                if isinstance(data.get(k), list):
                    return data[k], None
            if 'week' in data and 'day' in data:
                return [data], None
        return None, '不是題庫資料（需為單筆題目、題目陣列，或含 items 的物件）'

    def is_candidate(self, fname):
        stem = os.path.splitext(fname)[0]
        return not ID_RE.match(stem) and not fname.lower().startswith('p2_') and not QUIZ_RE.search(fname) and not DEEP_RE.search(fname) and not TAGS_RE.search(fname)

    def is_auto(self, fname):
        return bool(self.name_re.match(fname)) and not QUIZ_RE.search(fname) and not DEEP_RE.search(fname) and not TAGS_RE.search(fname)

    def describe(self, e):
        if self.is_ext(e):
            return '延伸單字 %d 個' % len(e.get('ext_add') or [])
        if isinstance(e, dict) and self.is_fix(e):
            f = self.fix_body(e)
            names = [k for k in ('zh', 'level', 'vocab', 'extra_vocab', 'questions', 'presentation_phrases') if f.get(k)]
            return '修正補丁（%s）' % ('、'.join(names) if names else '只清除 review_pending')
        if isinstance(e, dict) and self.is_text_patch(e):
            return '文稿補丁（英文 %d 字%s）' % (len(re.findall(r"[A-Za-z0-9']+", str(e.get('passage') or ''))),
                                          '，含簡報句型' if e.get('presentation_phrases') else '')
        return str(e.get('tag', '')) if isinstance(e, dict) else ''

    def same_content(self, a, b):
        """不比對 timing（主檔的 timing 通常已對時、副檔是空的）。補丁：每一筆都已經在主檔且內容相同才算「相同」。"""
        if self.is_ext(b):   # 驗證時已經拿掉重複的：沒有剩下的字＝不用合併
            return isinstance(a, dict) and not b['ext_add']
        if self.is_text_patch(b):
            pp = b.get('presentation_phrases')
            return isinstance(a, dict) and self.norm_passage(b['passage']) == a.get('passage') and (not pp or pp == a.get('presentation_phrases'))
        if self.is_fix(b):
            return isinstance(a, dict) and self.apply_fix(a, b) == a
        if self.is_patch(b):
            old = {self.xkey(v): v for v in (a.get('extra_vocab') or []) if isinstance(v, dict)}
            if patch_tags(b)[0] or patch_quiz(b, extra_owners([a]) if isinstance(a, dict) else {})[0]:   # 詳解相同，但附的分類或考題還沒寫進去 → 仍要合併
                return False
            return isinstance(a, dict) and all(self.xkey(v) in old and (add_applied(old[self.xkey(v)], v) if is_add_entry(v) else old[self.xkey(v)] == v) for v in b['extra_vocab'])
        strip = lambda e: {k: v for k, v in e.items() if k != 'timing'}
        return isinstance(a, dict) and isinstance(b, dict) and strip(a) == strip(b)

    def finalize(self, e, old):
        if self.is_ext(e):   # 延伸單字清單：接在 ext_words 後面，其他欄位不動
            merged, at = copy.deepcopy(old), int(time.time() * 1000)
            merged['ext_words'] = list(merged.get('ext_words') or []) + [dict(v, at=at) for v in e['ext_add']]
            e.clear()
            e.update(merged)
            return
        if self.is_fix(e) or self.is_text_patch(e):   # 文稿補丁／修正補丁：e 整個換成合併後的文章
            merged = self.apply_fix(old, e) if self.is_fix(e) else self.apply_text_patch(old, e)
            e.clear()
            e.update(merged)
            return
        if self.is_patch(e):   # 補丁：把 extra_vocab 併進舊文章（同 text 取代、其餘新增），e 整個換成合併後的文章
            merged = copy.deepcopy(old)
            cur = list(merged.get('extra_vocab') or [])
            for nv in e['extra_vocab']:
                k = self.xkey(nv)
                i = next((j for j, o in enumerate(cur) if self.xkey(o) == k), None)
                if is_add_entry(nv):   # 只追加：接在既有陣列最後面，其他欄位原樣（驗證已確認那一筆存在）
                    if i is not None:
                        cur[i] = apply_add_entry(cur[i], nv)
                    continue
                if i is None:
                    cur.append(nv)
                else:
                    ou = cur[i].get('usages') if isinstance(cur[i], dict) else None
                    if ou:   # 整筆取代時，舊的 usages（別篇的用法）一定保留，只追加／更新新的
                        nv = dict(nv)
                        nv['usages'] = merge_usages(ou, nv.get('usages'))
                    nv, lost = carry_extras(cur[i], nv)   # 使用者追加的例句（extra_examples／added／ex_done）一併帶過去
                    for lx in lost:
                        LAST_MERGE_INFO.append('⚠ 「%s」整筆取代後，%s對不上新版用法，已丟掉；請重新按「＋」補回。' % (nv.get('text'), lx))
                    cur[i] = nv
            merged['extra_vocab'] = cur
            e.clear()
            e.update(merged)
            return
        if old and 'extra_vocab' not in e and old.get('extra_vocab'):
            e['extra_vocab'] = old['extra_vocab']   # 整篇重新合併時，保留已寫回的詳解
        if old and 'ext_words' not in e and old.get('ext_words'):
            e['ext_words'] = old['ext_words']   # 整篇重新合併時，保留 AI 選的延伸單字
        if old and 'book' not in e and old.get('book'):
            e['book'] = old['book']   # 整篇重新合併時，仍留在原本那一本
        e.setdefault('timing', [])
        if old and not e['timing'] and old.get('passage') == e.get('passage'):
            e['timing'] = old.get('timing', [])   # 文稿沒變 → 保留舊的對時資料
        if old and 'prosody' not in e and old.get('prosody') and old.get('passage') == e.get('passage'):
            e['prosody'] = old['prosody']   # 上次對時用的 mp3 檔案大小（判斷 mp3 有沒有換過），文稿沒變就一起保留

    def sort_items(self, items):
        if all(isinstance(x, dict) and isinstance(x.get('week'), int) and isinstance(x.get('day'), int) for x in items):
            items.sort(key=lambda x: (x['week'], x['day']))

    def make_ctx(self, items, data):
        sp = (data.get('_spec') or {}).get('subtopics') if isinstance(data, dict) else None
        return {'passages': {self.key(x): ('' if x.get('library') else str(x.get('passage') or '')) for x in items if isinstance(x, dict)},   # 字庫（library）沒有真正的內文：留空，補丁才不會對每個字警告「沒有出現在文章裡」
                'subtopics': sp or {},
                'extras': extra_owners(items), 'olds': {self.key(x): x for x in items if isinstance(x, dict)}}

    def merge_prepare(self, new_by_key):
        """這次補丁寫進哪一篇的哪些字：{字: (week, day)}。補丁內容是完整的一筆，同字重複時以它為準。"""
        fresh = {}
        for k, e in new_by_key.items():
            if self.is_patch(e):
                for v in e.get('extra_vocab') or []:
                    if isinstance(v, dict) and self.xkey(v):
                        fresh[self.xkey(v)] = k
            elif self.is_fix(e):
                for v in ((self.fix_body(e).get('extra_vocab') or {}).get('upsert') or []):
                    if isinstance(v, dict) and self.xkey(v):
                        fresh[self.xkey(v)] = k
        return fresh

    def merge_finish(self, out, token):
        notes = unify_extra(out, token)
        self._owners = extra_owners(out)   # 每個字的詳解最後放在哪一篇：附的考題要掛在那一篇
        return notes

    def extra_detail(self, e):
        if self.is_ext(e):
            return ['     延伸單字 %d 個：%s' % (len(e['ext_add']), '、'.join(v['text'] for v in e['ext_add'] if isinstance(v, dict) and v.get('text')))] if isinstance(e.get('ext_add'), list) else []
        if self.is_text_patch(e) or self.is_fix(e):
            return ['     ' + self.describe(e)]
        if self.is_patch(e):
            xs = e.get('extra_vocab')
            na = sum(1 for v in xs if is_add_entry(v)) if isinstance(xs, list) else 0
            return ['     補丁：extra_vocab %d 筆%s' % (len(xs) if isinstance(xs, list) else 0, '（其中 %d 筆只追加）' % na if na else '')] + (
                ['     附單字分類：會新增 %d 筆' % len(patch_tags(e)[0])] if e.get('words') else []) + (
                ['     附考題：%d 題' % sum(len(q) for q in quiz_by_word(e).values())] if e.get('quiz') else [])
        if isinstance(e, dict) and isinstance(e.get('questions'), list):
            return ['     題數 %d、單字 %d、type %s' % (len(e['questions']), len(e.get('vocab') or []), e.get('type'))]
        return []

    def _patch_target(self, e, ctx, what):
        """文稿補丁／修正補丁共用：week／day 要是整數，主檔要有那一篇。回傳 (errors, old)。"""
        er = ['%s 必須是整數' % k for k in ('week', 'day') if not isinstance(e.get(k), int) or isinstance(e.get(k), bool)]
        old = None if er else (ctx.get('olds') or {}).get(self.key(e))
        if not er and old is None:
            er.append('主檔沒有 W%dD%d，%s無處可合（請先合併該篇文章）' % (self.key(e) + (what,)))
        return er, old

    @staticmethod
    def _dedupe(xs):
        seen, out = set(), []
        for x in xs:
            if x not in seen:
                seen.add(x)
                out.append(x)
        return out

    def validate_text_patch(self, e, ctx):
        """文稿補丁：先確認形狀，再把它套到舊文章上，用整篇驗證（Daily.validate）檢查合併後的結果，並檢查切句一致（風險 7）。"""
        er, wa = [], []
        e2, old = self._patch_target(e, ctx, '文稿補丁')
        er += e2
        p = e.get('passage')
        if not isinstance(p, str) or not p.strip():
            er.append('passage 必須是非空字串')
        pp = e.get('presentation_phrases')
        if pp is not None and not isinstance(pp, list):
            er.append('presentation_phrases 必須是陣列（空陣列或不附＝不改）')
        if not isinstance(e.get('keep_audio', False), bool):
            er.append('keep_audio 只能是 true 或 false')
        if er:
            return er, wa
        if '\r' in p:
            wa.append('passage 含有換行字元 \\r（合併時會統一成 \\n）')
        er2, wa2 = self.validate(self.apply_text_patch(old, e), dict(ctx, name=None, single=False))
        er += er2
        wa += [w for w in wa2 if not w.startswith('timing 是空的')]
        e3, w3 = split_problems(self.norm_passage(p))
        er += e3
        wa += w3
        if self.norm_passage(p) == old.get('passage') and not pp:
            wa.append('文稿與主檔相同，沒有需要更新的內容')
        elif pp is None and old.get('presentation_phrases'):
            wa.append('這篇有簡報句型（%d 句），但補丁沒附 presentation_phrases：句型不會被改（文稿改了，建議之後用「調整提示詞」一起檢查）' % len(old['presentation_phrases']))
        return self._dedupe(er), self._dedupe(wa)

    def validate_fix(self, e, ctx):
        """修正補丁：形狀 → 套到舊文章 → 整篇驗證合併後的結果；extra_vocab 的 upsert 逐項套用 _extra 補丁的同一套檢查。"""
        er, wa = [], []
        e2, old = self._patch_target(e, ctx, '修正補丁')
        er += e2
        f = self.fix_body(e)
        if f is None:
            er.append('fix 必須是物件（或寫成 "fix": true 並把欄位平鋪）')
        if er:
            return er, wa
        for k in f:
            if k not in self.FIX_FIELDS:
                er.append('fix 裡不認得的欄位「%s」（可用：%s）' % (k, '、'.join(self.FIX_FIELDS)))
        if 'zh' in f and not isinstance(f['zh'], str):
            er.append('zh 必須是字串（不改請留空字串或省略）')
        if 'level' in f and not isinstance(f['level'], dict):
            er.append('level 必須是物件（score、range、cefr、why；不改請省略）')
        elif f.get('level') and (not isinstance(f['level'].get('score'), int) or isinstance(f['level'].get('score'), bool)):
            er.append('level.score 必須是整數')
        if 'changes' in f and not (isinstance(f['changes'], str) or (isinstance(f['changes'], list) and all(isinstance(c, str) for c in f['changes']))):
            er.append('changes 必須是字串或字串陣列（只給人看，不會寫進主檔）')
        for fld, label in (('vocab', 'word'), ('extra_vocab', 'text')):
            ch = f.get(fld)
            if ch is None:
                continue
            if not isinstance(ch, dict) or not set(ch) <= {'upsert', 'remove'}:
                er.append('%s 必須是 {"upsert": [...], "remove": [...]}（不改請省略）' % fld)
                continue
            if not isinstance(ch.get('upsert') or [], list) or not all(isinstance(o, dict) for o in ch.get('upsert') or []):
                er.append('%s.upsert 必須是物件陣列' % fld)
            if not isinstance(ch.get('remove') or [], list) or not all(isinstance(o, str) and o.strip() for o in ch.get('remove') or []):
                er.append('%s.remove 必須是「%s」字串陣列' % (fld, label))
        for fld in ('questions', 'presentation_phrases'):
            if fld in f and not isinstance(f[fld], list):
                er.append('%s 必須是陣列（空陣列＝不改，有內容＝整組取代）' % fld)
        if er:
            return er, wa
        # 同一個字不能同時 upsert 與 remove
        for fld, kf in (('vocab', self.wkey), ('extra_vocab', self.xkey)):
            ch = f.get(fld) or {}
            both = {kf(o) for o in ch.get('upsert') or []} & {kf(o) for o in ch.get('remove') or []}
            if both:
                er.append('%s：「%s」同時出現在 upsert 與 remove' % (fld, '、'.join(sorted(both))))
            have = {kf(o) for o in (old.get(fld) or []) if isinstance(o, dict)}
            gone = [o for o in ch.get('remove') or [] if kf(o) not in have]
            if gone:
                wa.append('%s.remove 的「%s」在 W%dD%d 本來就沒有（略過）' % (fld, '、'.join(gone), old['week'], old['day']))
        if er:
            return er, wa
        merged = self.apply_fix(old, e)
        er2, wa2 = self.validate(merged, dict(ctx, name=None, single=False))
        er += er2
        wa += wa2
        passage = str(old.get('passage') or '')
        for v in (f.get('vocab') or {}).get('upsert') or []:   # 修正補丁裡的新單字一定要出現在文稿（一般驗證只警告，這裡擋下）
            w = str(v.get('word') or '').strip()
            stem = w if re.search(r'\s', w) else re.sub(r'e$', '', w, flags=re.I)
            if w and not re.search(r'\b' + re.escape(stem), passage, re.I):
                er.append('vocab.upsert 的「%s」沒有出現在目前的文稿，網頁無法標示（請改選文稿裡真的有的字）' % w)
        ups = (f.get('extra_vocab') or {}).get('upsert') or []
        if ups:
            er3, wa3 = self.validate_patch({'week': old['week'], 'day': old['day'], 'extra_vocab': ups}, ctx)
            er += er3
            wa += wa3
        if not any(f.get(k) for k in ('zh', 'level', 'questions', 'presentation_phrases')) \
                and not any((f.get(k) or {}).get('upsert') or (f.get(k) or {}).get('remove') for k in ('vocab', 'extra_vocab')):
            wa.append('所有欄位都是空的：合併後只會清除 review_pending，其他欄位不動')
        return self._dedupe(er), self._dedupe(wa)

    def confirm_notes(self, batch, existing, root):
        """合併確認視窗要多顯示的說明（文稿補丁：mp3／timing 會怎樣；修正補丁：questions 新舊對照與 changes）。"""
        out = []
        for k in sorted(batch, key=self.key_sort):
            e, old = batch[k], existing.get(k)
            lab = self.fmt_key(k)
            if LV_NOTES.get(k):
                out += ['', '【等級 %s】和題庫已有的等級不同，已自動改成題庫的等級（%d 處）：' % (lab, len(LV_NOTES[k]))] + ['   • ' + t for t in LV_NOTES[k]]
            if not old:
                continue
            if self.is_patch(e) and e.get('words'):
                tags, probs = patch_tags(e)
                out += ['', '【單字分類 %s】會同時寫進 vocab_tags.json：新增 %d 筆%s' % (
                    lab, len(tags), '（' + '、'.join('%s %s' % (t['word'], t['topic']) for t in tags) + '）' if tags else '')]
                out += ['  ⚠ ' + p for p in probs]
            if self.is_patch(e) and e.get('quiz'):
                qs, probs = patch_quiz(e, extra_owners(existing.values()))
                out += ['', '【考題 %s】會同時寫進 quiz_items.json：新增 %d 題' % (lab, len(qs))]
                out += ['   • ' + s for s in quiz_summary(e, qs)] + ['  ⚠ ' + p for p in probs]
            if self.is_patch(e):   # 詳解補丁：檢查新舊詳解的例句位置，避免 mp3 編號位移後念錯句
                olds = {self.xkey(o): o for o in (old.get('extra_vocab') or []) if isinstance(o, dict)}
                blk, stale_all = [], []
                for nv in e.get('extra_vocab') or []:
                    ov = olds.get(self.xkey(nv))
                    if not ov:
                        continue
                    if is_add_entry(nv):   # 只追加：一定接在最後面，既有的 mp3 編號不會位移
                        for ak, fld in ADD_FIELDS:
                            have = {_add_key(o) for o in (ov.get(fld) or [])}
                            ws = [(o.get('word') or o.get('phrase')) for o in (nv.get(ak) or []) if isinstance(o, dict) and _add_key(o) and _add_key(o) not in have and _add_key(o) != self.xkey(nv)]
                            if ws:
                                n0 = len(ov.get(fld) or [])
                                blk += ['   「%s」：只追加 %s %d 筆，接在第 %d 筆之後：%s' % (nv.get('text'), fld, len(ws), n0, '、'.join(str(w) for w in ws))]
                                if fld == 'collocations':
                                    _nm = ['words/%s.mp3' % _slot_slug(w) for w in ws]
                                    blk += ['     ＋ 新搭配的音檔要錄音：%s，以及各自的例句（檔名依句子自動產生）；既有的 %d 筆 mp3 不變' % ('；'.join(_nm[:4]) + ('…' if len(_nm) > 4 else ''), n0)]
                                else:
                                    blk += ['     ＋ 新增的例句音檔（第 %s 筆）要錄音；既有的 %d 筆 mp3 編號不變' % (('%d' % (n0 + 1)) if len(ws) == 1 else ('%d–%d' % (n0 + 1, n0 + len(ws))), n0)]
                        blk += example_add_lines(ov, nv)
                        before_say = _merge_says(ov.get('says'), [])
                        for o in _merge_says(before_say, nv.get('say_add')):
                            if o not in before_say:
                                blk.append('   「%s」自訂發音「%s」%s %s → 音檔 audio/daily/words/%s.mp3' % (nv.get('text'), o['say'], o.get('ipa', ''), o.get('zh', ''), _slot_slug(o['say'])))
                        _lsl = level_set_lines(ov, nv)
                        if _lsl:
                            blk += ['   「%s」：' % nv.get('text')] + _lsl
                        continue
                    nv2, lost = carry_extras(ov, nv)   # 整筆取代：使用者追加的例句會自動帶過去，只有對不上的才會丟
                    if lost:
                        blk += ['   「%s」：⚠ 整筆取代後，下面這些追加的例句對不上新版用法、會被丟掉（合併後要重新按「＋」）：' % nv.get('text')] + ['     ✖ ' + x for x in lost]
                    ls, stale = audio_slot_report(ov, nv2)
                    if ls:
                        blk += ['   「%s」：' % nv.get('text')] + ls
                        stale_all += stale
                if blk:
                    out += ['', '【詳解補丁 %s：例句音檔】' % lab] + blk
                    if stale_all:
                        out += ['  ⚠ 上面標 ✖ 的 mp3 內容和新句子不符。改了句子的檔合併後會自動標記重錄，請接著執行自動語音；',
                                '    重錄前網頁仍會播舊句子；「新版已沒有這一筆」的孤兒檔不會標記。若不是你要的改動，請取消合併，要 AI 把新增項目接在陣列最後面。']
            elif self.is_text_patch(e) and self.norm_passage(e['passage']) == old.get('passage'):
                out += ['', '【文稿補丁 %s】' % lab, '  • 文稿本身沒變，只換簡報句型（%d → %d 句）；timing 與 mp3 都不動。' % (
                    len(old.get('presentation_phrases') or []), len(e.get('presentation_phrases') or []))]
            elif self.is_text_patch(e):
                ap = old.get('audio') or 'audio/daily/w%dd%d.mp3' % k
                has = os.path.isfile(os.path.join(root, ap))
                out += ['', '【文稿補丁 %s】' % lab,
                        '  • timing 會清成空陣列（需重新對時）；加上 edited 日期與 review_pending。',
                        ('  • mp3（%s）留在原位，不用重錄（%s）；只要重新對時。' % (
                            ap, '你勾選了「mp3 念的就是新文稿」' if e.get('keep_audio') else '只改標點或大小寫，念起來一樣')) if has and self.keeps_audio(old, e)
                        else ('  • 舊 mp3（%s）會移到 _trash（版本備份），文稿與錄音不再相符，之後要重錄；重錄前網頁改用機器發音。' % ap) if has
                        else '  • 找不到舊 mp3（%s），沒有檔案需要移動。' % ap]
                if e.get('presentation_phrases'):
                    out.append('  • 簡報句型：整組取代（%d → %d 句）。' % (len(old.get('presentation_phrases') or []), len(e['presentation_phrases'])))
            elif self.is_fix(e):
                f = self.fix_body(e)
                out += ['', '【修正補丁 %s】' % lab]
                ch = f.get('changes')
                if ch:
                    out += ['  說明：' + x for x in ([ch] if isinstance(ch, str) else ch)][:8]
                for fld, name in (('vocab', '核心單字'), ('extra_vocab', '詳解')):
                    c = f.get(fld) or {}
                    if c.get('upsert') or c.get('remove'):
                        kf = self.wkey if fld == 'vocab' else self.xkey
                        up = [str(o.get('word') or o.get('text')) for o in c.get('upsert') or []]
                        out.append('  • %s：更新／新增 %s；移除 %s' % (name, '、'.join(up) or '—', '、'.join(c.get('remove') or []) or '—'))
                if f.get('zh'):
                    out.append('  • 中文翻譯：整篇取代' if old.get('zh') else '  • 中文翻譯：新增')
                if f.get('level'):
                    out.append('  • 難度：%s → %s' % ((old.get('level') or {}).get('score') or '無', f['level'].get('score')))
                if f.get('presentation_phrases'):
                    out.append('  • 簡報句型：整組取代（%d → %d 句）' % (len(old.get('presentation_phrases') or []), len(f['presentation_phrases'])))
                if f.get('questions'):
                    out += ['  • 題目：整組取代（%d → %d 題），逐題對照：' % (len(old.get('questions') or []), len(f['questions']))]
                    out += question_diff(old.get('questions') or [], f['questions'])
                if old.get('review_pending'):
                    out.append('  • 合併後清除 review_pending。')
        return out[:120] + (['…（說明太長，其餘略）'] if len(out) > 120 else [])

    def before_write(self, main_path, new_by_key, old_by_key):
        """寫主檔之前：文稿補丁要把舊版（整筆資料＋舊 mp3）複製到 _trash 當「版本備份」。回傳要交給 after_write 的狀態。"""
        root, jobs, tags, quiz = os.path.dirname(os.path.abspath(main_path)), [], {}, []
        for k, e in new_by_key.items():
            if self.is_patch(e):   # 詳解附的單字分類：finalize 會把 e 換成整篇文章，所以先取出來
                for t in patch_tags(e)[0]:
                    tags.setdefault(t['word'], t)
                if e.get('quiz'):
                    quiz.append(copy.deepcopy({k_: e.get(k_) for k_ in ('week', 'day', 'extra_vocab', 'quiz')}))
            if self.is_text_patch(e) and old_by_key.get(k):
                pp = ['presentation_phrases'] if e.get('presentation_phrases') else []
                if self.norm_passage(e['passage']) != old_by_key[k].get('passage'):
                    stay = self.keeps_audio(old_by_key[k], e)   # True＝mp3 留在原位
                    jobs.append(dict(version_backup(root, old_by_key[k], ['passage', 'timing', 'edited', 'review_pending'] + pp, os.path.basename(main_path), audio=not stay),
                                     text=True, stay=(old_by_key[k].get('audio') or 'audio/daily/%s.mp3' % did(*k), self.norm_passage(e['passage'])) if stay else None))
                elif pp:   # 只換句型：備份舊句型，音檔不動
                    jobs.append(dict(version_backup(root, old_by_key[k], pp, os.path.basename(main_path), audio=False), text=False))
        return {'root': root, 'jobs': jobs, 'tags': list(tags.values()), 'quiz': quiz} if jobs or tags or quiz else None

    def after_write(self, state):
        if not state:
            return
        if state['tags']:
            write_patch_tags(state['tags'])
        if state['quiz']:
            write_patch_quiz(state['quiz'], self._owners)
        if not state['jobs']:
            return
        for j in state['jobs']:
            for a in j['abs']:
                try:
                    os.remove(a)
                except OSError as ex:
                    LAST_MERGE_INFO.append('⚠ 已複製到 _trash，但舊音檔無法刪除（%s），請手動刪除：%s' % (ex, a))
            LAST_MERGE_INFO.append('舊版已備份到 _trash/%s（版本備份%s）。要還原：雙擊 daily_trash.bat →「2 Trash 管理」。' % (
                j['folder'], '，含 %d 個音檔' % len(j['abs']) if j['abs'] else '，沒有音檔'))
        try:
            trash_rebuild_index(state['root'])
        except Exception as ex:
            LAST_MERGE_INFO.append('⚠ 無法更新 trash-index.json（%s），請執行一次 daily_trash.bat 重建。' % ex)
        kept = [j['stay'] for j in state['jobs'] if j.get('stay')]
        if kept:
            keep_voice_text(state['root'], kept)
        if any(j.get('text') for j in state['jobs']):
            LAST_MERGE_INFO.append('下一步：回到網頁按 Ctrl+F5，在那篇維護頁的「改文章步驟」照順序做：先檢查翻譯、單字、題目 → '
                                   + ('mp3 不用重錄' if len(kept) == len([j for j in state['jobs'] if j.get('text')]) else '產生 mp3（auto_speech_產生語音mp3.py）；錄好之前學習頁用機器發音')
                                   + ' → 對時（daily_timestamps_文章對時.py）→ 更新音檔清單。')

    def abort_write(self, state):
        if not state:
            return
        for j in state['jobs']:
            shutil.rmtree(os.path.join(state['root'], '_trash', j['folder']), ignore_errors=True)

    def validate_add(self, v, t, key, ctx, er, wa):
        """只追加格式（confusable_add／similar_add）：不是完整詳解，只檢查要追加的項目，以及它要接的那筆現有詳解在不在。"""
        extra = [k for k in v if k not in ADD_ALLOWED]
        if extra:
            er.append('「%s」是「只追加」格式，只能有 text、confusable_add、similar_add、collocation_add、example_add、cefr／level_set、nw_done、ex_done（type 可省略），多了：%s。要改其他欄位請用整筆詳解的格式，不要混用' % (t, '、'.join(extra)))
        k = self.xkey(v)
        owner = (ctx.get('extras') or {}).get(k)
        ov = None
        if owner and owner != key:
            er.append('「%s」的詳解在 W%dD%d，不在 W%dD%d：請把檔案的 week／day 改成 %d、%d（只追加要對著現有詳解那一篇）' % (t, owner[0], owner[1], key[0], key[1], owner[0], owner[1]))
        else:
            art = (ctx.get('olds') or {}).get(key) or {}
            ov = next((o for o in (art.get('extra_vocab') or []) if isinstance(o, dict) and self.xkey(o) == k), None)
            if not ov:
                er.append('「%s」在 W%dD%d 還沒有詳解，無法只追加；請改用完整詳解的格式' % (t, key[0], key[1]))
        n_add = 0
        for ak, fld in ADD_FIELDS:
            if ak not in v:
                continue
            lst = v[ak]
            if not isinstance(lst, list):
                er.append('「%s」%s 必須是陣列' % (t, ak))
                continue
            have = {_add_key(o) for o in ((ov or {}).get(fld) or [])}
            seen = set()
            for j, o in enumerate(lst, 1):
                p = '「%s」%s 第 %d 筆' % (t, ak, j)
                if not isinstance(o, dict):
                    er.append(p + '不是物件')
                    continue
                w = _add_key(o)
                if not w:
                    er.append(p + '缺少 %s' % ('word（片語用 phrase）' if fld == 'confusable' else ('phrase' if fld == 'collocations' else 'phrase（單字用 word）')))
                    continue
                if w == k:
                    wa.append(p + '「%s」就是它自己，合併時會略過' % w)
                    continue
                if w in have or w in seen:
                    wa.append(p + '「%s」已經在 %s 裡，合併時會略過' % (w, fld))
                    continue
                seen.add(w)
                n_add += 1
                if fld == 'collocations':
                    if not str(o.get('zh') or '').strip():
                        er.append(p + '（%s）缺少 zh（搭配的中文意思）' % w)
                elif not str(o.get('diff') or '').strip():
                    er.append(p + '（%s）缺少 diff' % w)
                ex = o.get('example')
                if not (isinstance(ex, dict) and str(ex.get('en') or '').strip()):
                    er.append(p + '（%s）缺少 example.en' % w)
                else:
                    if not str(ex.get('zh') or '').strip():
                        wa.append(p + '（%s）example 缺少 zh' % w)
                    if w not in ex['en'].lower():
                        wa.append(p + '（%s）的例句沒有出現這個字（變化形可忽略）' % w)
                if fld == 'confusable':
                    kd = o.get('kind')
                    if not (isinstance(kd, list) and kd and all(x in CF_KINDS for x in kd)):
                        wa.append(p + '（%s）kind 缺少或不合法（值：%s）' % (w, '／'.join(CF_KINDS)))
                if ' ' not in w and not str(o.get('ipa') or '').strip():
                    wa.append(p + '（%s）是單字但缺 ipa' % w)
        if 'say_add' in v:
            lst = v['say_add']
            if not isinstance(lst, list) or not all(_say_key(o) and re.search(r'[A-Za-z0-9]', o['say']) for o in lst):
                er.append('「%s」say_add 必須是陣列，每一項要有英文的 say' % t)
            else:
                before = _merge_says((ov or {}).get('says'), [])
                n_add += sum(1 for o in _merge_says(before, lst) if o not in before)
        if 'level_set' in v or 'cefr' in v:
            n_add += self.validate_level_set(v, t, ov, er, wa)
        if 'example_add' in v and v['example_add'] != []:   # 空陣列＝這次沒有要追加的例句（例如只新增搭配），不報錯
            n_add += self.validate_example_add(v, t, ov, er, wa)
        done_ok = lambda d: isinstance(d, list) and d and all(isinstance(o, dict) and str(o.get('id') or '').strip() and o.get('result') in ('added', 'covered', 'unclear') for o in d)
        nd = v.get('nw_done')
        if nd is not None and not done_ok(nd):
            er.append('「%s」nw_done 必須是非空陣列，每一項需含 id 與 result（added／covered／unclear）' % t)
        xd = v.get('ex_done')
        if xd is not None and not done_ok(xd):
            er.append('「%s」ex_done 必須是非空陣列，每一項需含 id 與 result（added／covered／unclear）' % t)
        if not n_add and nd is None and xd is None and not extra:
            er.append('「%s」沒有任何可追加的新項目，也沒有 nw_done／ex_done；這個檔案合併了也不會有任何變化' % t)

    def validate_level_set(self, v, t, ov, er, wa):
        """cefr（詞條本身）與 level_set（延伸字）：值要合法、指到的項目要在現有詳解裡。回傳會改動的筆數。"""
        n = 0
        if 'cefr' in v:
            if v['cefr'] not in CEFR_VALUES:
                er.append('「%s」cefr 只能是 %s，目前是 %r' % (t, '／'.join(CEFR_VALUES), v['cefr']))
            else:
                n += 1
        if 'level_set' not in v:
            return n
        ls = v['level_set']
        if not isinstance(ls, list):
            er.append('「%s」level_set 必須是陣列（沒有延伸字要標就寫 []）' % t)
            return n
        seen = set()
        for j, a in enumerate(ls, 1):
            p = '「%s」level_set 第 %d 筆' % (t, j)
            if not isinstance(a, dict):
                er.append(p + '不是物件')
                continue
            blk = a.get('block')
            if blk not in LV_BLOCKS:
                er.append(p + ' block 必須是 %s，目前是 %r' % ('／'.join(LV_BLOCKS), blk))
                continue
            k = _lv_key(a, blk)
            if not k:
                er.append(p + '缺少 %s（%s 區塊的鍵）' % ('／'.join(LV_BLOCKS[blk]), blk))
                continue
            if a.get('cefr') not in CEFR_VALUES:
                er.append(p + '（%s）cefr 只能是 %s，目前是 %r' % (k, '／'.join(CEFR_VALUES), a.get('cefr')))
                continue
            bad = [x for x in a if x not in ('block', 'cefr', 'zh') + LV_BLOCKS[blk]]
            if bad:
                er.append(p + '（%s）多了欄位：%s；level_set 每筆只能有 block、鍵、cefr（和選填的 zh）' % (k, '、'.join(bad)))
                continue
            sk = (blk, k, _zh_key(a['zh']) if 'zh' in a else None)
            if sk in seen:
                wa.append(p + '（%s）在這個檔案裡重複，只採用第一筆' % k)
                continue
            seen.add(sk)
            if ov is not None and not _lv_finds(ov, blk, a):
                er.append(p + '：現有詳解的 %s 裡找不到「%s」（鍵要照抄現有項目的拼法）' % (blk, k))
                continue
            n += 1
        return n

    def validate_example_add(self, v, t, ov, er, wa):
        """example_add：每一筆指到現有詳解的某個用法，examples 每句都要有 en 與 zh。回傳會新增的句數。"""
        ea = v.get('example_add')
        if not isinstance(ea, list) or not ea:
            er.append('「%s」example_add 必須是非空陣列' % t)
            return 0
        if not ov:
            return 0   # 現有詳解不存在：validate_add 已報錯
        n_new = 0
        stem_of = lambda w: (w if re.search(r'\s', w) else re.sub(r'e$', '', w, flags=re.I))
        for j, a in enumerate(ea, 1):
            p = '「%s」example_add 第 %d 筆' % (t, j)
            if not isinstance(a, dict):
                er.append(p + '不是物件')
                continue
            bad = [k for k in a if k not in EX_ADD_KEYS]
            if bad:
                er.append(p + '有不認得的欄位：%s（可用：%s）' % ('、'.join(bad), '、'.join(sorted(EX_ADD_KEYS))))
            blk, idx, err = resolve_ex_target(ov, a)
            if err:
                er.append(p + err)
                continue
            exs = a.get('examples')
            if not isinstance(exs, list) or not exs:
                er.append(p + ' examples 必須是非空陣列（每項 { en, zh }）')
                continue
            have, _ = _ex_have(ov, blk, idx)
            item = ov[EX_BLOCKS[blk][0]][idx] if blk in EX_BLOCKS else None
            target = ''
            if blk in ('collocations', 'similar'):
                target = str(item.get('phrase') or item.get('p') or item.get('word') or '').strip()
            elif blk in ('forms', 'family', 'derived'):
                target = str(item.get('w') or '').strip()
            else:
                target = str(ov.get('lemma') or ov.get('text') or '').strip()
            for k, x in enumerate(exs, 1):
                q = p + ' 第 %d 句' % k
                en = x.get('en') if isinstance(x, dict) else None
                if not isinstance(en, str) or not en.strip():
                    er.append(q + '缺少 en')
                    continue
                if not str(x.get('zh') or '').strip():
                    er.append(q + '缺少 zh（手動輸入的句子要由 AI 補中文翻譯）')
                key = _en_key(en)
                if key in have:
                    wa.append(q + '與現有的句子重複，合併時會略過：%s' % en.strip()[:40])
                    continue
                have.add(key)
                n_new += 1
                nw = n_words(en)
                if not 3 <= nw <= 30:
                    wa.append(q + '有 %d 個字（建議 8–15 字）' % nw)
                if not re.search(r'[.?!][\"”\')]?\s*$', en.strip()):
                    wa.append(q + '句尾沒有標點')
                if target and not re.search(r'\s', target) and not re.search(r'\b' + re.escape(stem_of(target)), en, re.I):
                    wa.append(q + '沒有出現「%s」（變化形可忽略）' % target)
        return n_new

    def validate_patch(self, e, ctx):
        er, wa = [], []
        for k in ('week', 'day'):
            if not isinstance(e.get(k), int) or isinstance(e.get(k), bool):
                er.append('%s 必須是整數' % k)
        passages = ctx.get('passages') or {}
        key = self.key(e)
        if not er and key not in passages:
            er.append('主檔沒有 W%dD%d，補丁無處可合（請先合併該篇文章）' % key)
        xs = e.get('extra_vocab')
        if not isinstance(xs, list) or not xs:
            er.append('extra_vocab 必須是非空陣列')
            return er, wa
        passage = passages.get(key, '').lower()
        seen = set()
        for i, v in enumerate(xs, 1):
            if not isinstance(v, dict):
                er.append('extra_vocab 第 %d 項不是物件' % i)
                continue
            t = str(v.get('text') or '').strip()
            if not t:
                er.append('extra_vocab 第 %d 項缺少 text' % i)
                continue
            if is_add_entry(v):   # 只追加格式：不是完整詳解，另外驗證
                if self.xkey(v) in seen:
                    er.append('「%s」在這個檔案裡重複' % t)
                seen.add(self.xkey(v))
                self.validate_add(v, t, key, ctx, er, wa)
                continue
            if v.get('type') not in self.XTYPES:
                er.append("「%s」type 必須是 word／phrase／sentence" % t)
                continue
            if 'proper' in v:   # 專有名詞（地名、人名、公司名）：只是旗標，type 仍是 word／phrase
                if v['proper'] is not True:
                    er.append('「%s」proper 只能是 true（不是專有名詞就不要寫這個欄位）' % t)
                elif v['type'] == 'sentence':
                    er.append('「%s」是句子，不能標 proper' % t)
                elif v.get('pk') not in PROPER_PK:
                    er.append('「%s」是專有名詞，需要 pk（%s）' % (t, '／'.join(PROPER_PK)))
                else:
                    bad = [f for f in PROPER_NOT_USED if v.get(f)]
                    if bad:
                        wa.append('「%s」是專有名詞，不需要 %s（測驗會出奇怪的題目），建議刪掉' % (t, '、'.join(bad)))
            elif 'pk' in v:
                er.append('「%s」有 pk 但沒有 proper: true' % t)
            k = self.xkey(v)
            if k in seen:
                er.append('「%s」在這個檔案裡重複' % t)
            seen.add(k)
            owner = (ctx.get('extras') or {}).get(k)
            if owner and owner != key:
                wa.append('「%s」已在 W%dD%d 有詳解（同一個字全題庫只留一份）：合併時會更新那一份，不會在 W%dD%d 另外新增' % (t, owner[0], owner[1], key[0], key[1]))
            if not str(v.get('zh') or '').strip():
                er.append('「%s」缺少 zh' % t)
            if passage and t.lower() not in passage:
                wa.append('「%s」沒有出現在文章裡（網頁無法畫底線；請確認 text 是照抄）' % t)
            ex = v.get('examples')
            if ex is not None and (not isinstance(ex, list) or not all(isinstance(o, dict) and str(o.get('en') or '').strip() for o in ex)):
                er.append('「%s」examples 每一項需含 en（zh 建議也寫）' % t)
            elif v['type'] in ('word', 'phrase') and (not ex or len(ex) < 2):
                wa.append('「%s」例句少於 2 句' % t)
            if v['type'] == 'word' and not (v.get('ipa') and v.get('pos')):
                wa.append('「%s」缺少 ipa 或 pos' % t)
            if v['type'] == 'sentence' and not (v.get('structure') or v.get('grammar')):
                wa.append('「%s」沒有 structure／grammar' % t)
            if v['type'] == 'sentence':
                ch = v.get('chunks')
                if not (isinstance(ch, list) and ch and all(isinstance(c, dict) and str(c.get('en') or '').strip() and str(c.get('zh') or '').strip() for c in ch)):
                    wa.append('「%s」沒有 chunks（意群斷句，每筆需 en 與 zh）' % t)
                elif re.sub(r'[^a-z0-9]', '', ''.join(str(c['en']) for c in ch).lower()) != re.sub(r'[^a-z0-9]', '', t.lower()):
                    wa.append('「%s」chunks 的 en 接起來和整句不一致（不可增減或改寫任何字）' % t)
                pr = v.get('paraphrase')
                if not (isinstance(pr, list) and pr and all(isinstance(c, dict) and str(c.get('en') or '').strip() for c in pr)):
                    wa.append('「%s」沒有 paraphrase（同義改寫，每筆需 en）' % t)
                if not str(v.get('pattern') or '').strip():
                    wa.append('「%s」沒有 pattern（句型模板）' % t)
                kw = v.get('key_words')
                if not isinstance(kw, list):
                    wa.append('「%s」沒有 key_words（重點字詞；沒有請寫 []）' % t)
                elif any(not (isinstance(k, dict) and k.get('w') and k.get('zh') and (' ' in str(k['w']).strip() or (k.get('ipa') and k.get('pos')))) for k in kw):
                    wa.append('「%s」key_words 有項目缺 w／zh，或單字缺 ipa／pos' % t)
            if v['type'] in ('word', 'phrase') and not str(v.get('en') or '').strip():
                wa.append('「%s」缺少 en（英文解說）' % t)
            if v['type'] == 'word' and not v.get('proper'):   # 專有名詞沒有屈折變化、衍生字、多詞性…，不檢查這些欄位有沒有寫
                cs = v.get('collocations')
                if not (isinstance(cs, list) and cs):
                    wa.append('「%s」沒有 collocations（常用搭配＋例句）' % t)
                elif any(not (isinstance(c, dict) and isinstance(c.get('example'), dict) and str(c['example'].get('en') or '').strip()) for c in cs):
                    wa.append('「%s」有搭配沒有例句（collocations[].example.en）' % t)
                fs = v.get('forms')
                if isinstance(fs, list) and any(not (isinstance(f, dict) and f.get('ipa')) for f in fs):
                    wa.append('「%s」forms 有項目缺 ipa（詞性變化需要音標）' % t)
                if isinstance(fs, list) and any(not (isinstance(f, dict) and isinstance(f.get('example'), dict) and str(f['example'].get('en') or '').strip()) for f in fs):
                    wa.append('「%s」forms 有項目缺例句（forms[].example.en；每個屈折變化都要有例句，缺的會列入網頁的「未完整詳解」）' % t)
                if not isinstance(fs, list):
                    wa.append('「%s」沒有 forms（單複數、過去式等詞性變化；沒有請寫 []）' % t)
                fm = v.get('family')
                if isinstance(fm, list) and any(not (isinstance(f, dict) and f.get('ipa') and isinstance(f.get('example'), dict) and str(f['example'].get('en') or '').strip()) for f in fm):
                    wa.append('「%s」family 有項目缺 ipa 或例句' % t)
                ds = v.get('derived')
                if not isinstance(ds, list):
                    wa.append('「%s」沒有 derived（同字族；真的沒有請寫 []）' % t)
                elif any(not (isinstance(f, dict) and f.get('w') and f.get('zh') and f.get('link')) for f in ds):
                    wa.append('「%s」derived 有項目缺 w／zh／link（記憶連結）' % t)
                elif any(not (isinstance(f, dict) and isinstance(f.get('example'), dict) and str(f['example'].get('en') or '').strip()) for f in ds):
                    wa.append('「%s」derived（同字族）有項目缺例句（derived[].example.en；舊資料可忽略，新詳解每個字都要有例句）' % t)
                for fk, lab in (('pos_uses', '多詞性'), ('senses', '多義')):
                    pv = v.get(fk)
                    if not isinstance(pv, list):
                        wa.append('「%s」沒有 %s（%s；只有一種請寫 []）' % (t, fk, lab))
                    elif any(not (isinstance(f, dict) and f.get('pos') and f.get('zh') and isinstance(f.get('example'), dict) and str(f['example'].get('en') or '').strip()) for f in pv):
                        wa.append('「%s」%s 有項目缺 pos／zh／例句（example.en）' % (t, fk))
            gn = v.get('grammar_note')
            if gn is not None and not (isinstance(gn, str) and gn.strip()):
                er.append('「%s」grammar_note 必須是非空字串（沒有就省略此欄位）' % t)
            if isinstance(v.get('confusable'), list) and any(isinstance(c, dict) and 'usage' in c and not (isinstance(c['usage'], str) and c['usage'].strip()) for c in v['confusable']):
                er.append('「%s」confusable[].usage 必須是非空字串（沒有就省略）' % t)
            cf = v.get('confusable')
            if v.get('type') != 'sentence' and isinstance(cf, list) and any(not (isinstance(c, dict) and isinstance(c.get('example'), dict) and str(c['example'].get('en') or '').strip()) for c in cf):
                wa.append('「%s」confusable 有項目缺例句（confusable[].example.en）' % t)
            sm = v.get('similar')
            if v.get('type') != 'sentence' and isinstance(sm, list) and any(not (isinstance(c, dict) and isinstance(c.get('example'), dict) and str(c['example'].get('en') or '').strip()) for c in sm):
                wa.append('「%s」similar 有項目缺例句（similar[].example.en）' % t)
            # 單字音標：多詞性、衍生字、多義、易混淆、近義、搭配裡「單字」（沒有空格）的項目都要有 ipa；片語不用（缺的會列入網頁的「未完整詳解」）
            if v['type'] in ('word', 'phrase'):
                def _noipa(o):
                    return isinstance(o, dict) and not str(o.get('ipa') or '').strip()
                def _oneword(s):
                    return bool(s) and not re.search(r'\s', str(s).strip())
                _ipa_chk = [('confusable', lambda o: o.get('word') or o.get('phrase')), ('similar', lambda o: o.get('phrase') or o.get('word')), ('collocations', lambda o: o.get('phrase') or o.get('p'))]
                if v['type'] == 'word':
                    _ipa_chk += [('pos_uses', lambda o: 'x'), ('derived', lambda o: o.get('w')), ('senses', lambda o: 'x')]
                for _k, _kf in _ipa_chk:
                    _lst = v.get(_k)
                    if isinstance(_lst, list):
                        _bad = [o for o in _lst if isinstance(o, dict) and _oneword(_kf(o)) and _noipa(o)]
                        if _bad:
                            wa.append('「%s」%s 有 %d 筆單字缺 ipa（美式音標；片語不用）' % (t, _k, len(_bad)))
            us = v.get('usages')   # 別篇的用法：[{src, ctx, zh}]，一篇一筆
            if us is not None:
                if not isinstance(us, list):
                    er.append('「%s」usages 必須是陣列（每一項 { src, ctx, zh }）' % t)
                else:
                    ks = []
                    for j, u in enumerate(us, 1):
                        if not isinstance(u, dict) or not str(u.get('src') or '').strip():
                            er.append('「%s」usages 第 %d 項必須是物件並有 src（篇名，如 W3·D6）' % (t, j))
                            continue
                        if not str(u.get('ctx') or '').strip() or not str(u.get('zh') or '').strip():
                            wa.append('「%s」usages 第 %d 項（%s）缺 ctx（所在句）或 zh（解說）' % (t, j, u.get('src')))
                        if not str(u.get('ctx_zh') or '').strip():
                            wa.append('「%s」usages 第 %d 項（%s）缺 ctx_zh（所在句的中文翻譯，發音練習視窗要用）' % (t, j, u.get('src')))
                        ks.append(usage_key(u))
                    if len(ks) != len(set(ks)):
                        wa.append('「%s」usages 有同一篇重複的項目，合併時會只留一筆' % t)
            if v.get('type') in ('word', 'phrase'):   # 單字等級：詞條本身與延伸字各自的 CEFR（不是文章的程度）
                _cfs = [('詞條本身', v)] + [(b, o) for b in LV_BLOCKS for o in (v.get(b) or []) if isinstance(o, dict)]
                _bad = ['%s：%r' % (b, o.get('cefr')) for b, o in _cfs if 'cefr' in o and o['cefr'] not in CEFR_VALUES]
                if _bad:
                    er.append('「%s」cefr 只能是 %s，有不合法的值：%s' % (t, '／'.join(CEFR_VALUES), '；'.join(_bad[:5])))
                elif not v.get('cefr') and not v.get('proper'):
                    wa.append('「%s」缺少 cefr（詞條本身的 CEFR 等級；網頁維護區可請 AI 補評）' % t)
                elif any('cefr' not in o for _, o in _cfs[1:]):
                    wa.append('「%s」derived／family／confusable／similar／collocations 有項目缺 cefr（舊資料可忽略，新詳解每一筆都要有）' % t)
            nd = v.get('nw_done')   # 新單字備註的處理結果（網頁靠它把新單字標成「已更新」）
            if nd is not None and not (isinstance(nd, list) and nd and all(isinstance(o, dict) and str(o.get('id') or '').strip() and o.get('result') in ('added', 'covered', 'unclear') for o in nd)):
                er.append('「%s」nw_done 必須是非空陣列，每一項需含 id 與 result（added／covered／unclear）' % t)
            for lk in ('forms', 'family', 'derived', 'pos_uses', 'senses', 'confusable', 'similar', 'grammar', 'key_words', 'chunks', 'paraphrase', 'nw_done', 'usages'):
                if lk in v and not isinstance(v[lk], list):
                    er.append('「%s」%s 必須是陣列' % (t, lk))
        return er, wa + patch_tags(e)[1] + patch_quiz(e, ctx.get('extras') or {})[1]

    PROJ_LISTED = 8   # 週次 1–8 的專案屬於哪一本寫在 projects.js；之後的看文章的 book 欄位

    def check_book(self, e, ctx, er, wa):
        """book＝這篇專案文章放在網頁的哪一本：{"id": "speak", "name": "口說練習本", "code": "V", "no": 4}（網頁「新增文章」的提示詞會附上）。"""
        w, d, b = e.get('week'), e.get('day'), e.get('book')
        if b is not None:
            if not (isinstance(b, dict) and re.match(r'^(work|speak|case|b\w+)$', str(b.get('id') or '')) and str(b.get('name') or '').strip()
                    and re.match(r'^[A-Z]{1,2}$', str(b.get('code') or '')) and isinstance(b.get('no'), int) and not isinstance(b.get('no'), bool) and b['no'] >= 1):
                er.append('book 格式不對：請把網頁提示詞裡的 book 整個物件原樣貼上（id、name、code、no 四個欄位）')
            return
        if not (isinstance(w, int) and isinstance(d, int)) or d < 8 or w <= self.PROJ_LISTED:
            return
        if not any(k[0] == w and isinstance(k[1], int) and k[1] >= 8 and o.get('book') for k, o in (ctx.get('olds') or {}).items() if isinstance(k[0], int)):
            wa.append('沒有 book 欄位（AI 漏掉了），這篇會被放進「工作專案本」。要放別本：取消合併，把提示詞裡「・book：」後面的 {…} 補進 JSON 再合併')

    @staticmethod
    def word_forms(w):
        """單字和常見變化形（-s／-es／-d／-ed／-ing、y→ies／ied），用來判斷是不是同一個字；片語只比對原樣。"""
        w = re.sub(r'\s+', ' ', str(w or '').strip().lower())
        if not w or ' ' in w:
            return {w} - {''}
        e, y = re.sub(r'e$', '', w), re.sub(r'y$', '', w)
        return {w, w + 's', w + 'es', w + 'd', w + 'ed', w + 'ing', e + 'ing'} | ({y + 'ies', y + 'ied'} if y != w else set())

    def check_used_words(self, e, ctx, wa):
        """核心單字以前用過就提醒（不擋合併）：比對所有本的核心單字，以及已經掛在文章底下的詳解。字庫（library）只是通用詳解，不算用過。"""
        me, olds = self.key(e), ctx.get('olds') or {}
        mine = {self.wkey(v) for v in (olds.get(me) or {}).get('vocab') or [] if isinstance(v, dict)}   # 這篇原本就有的字（修正補丁、重新合併）不用再提醒
        core, extra = {}, {}
        for k, x in sorted((p for p in olds.items() if p[0] != me and not p[1].get('library')), key=lambda p: self.key_sort(p[0])):
            for fld, key, into in (('vocab', 'word', core), ('extra_vocab', 'text', extra)):
                for v in x.get(fld) or []:
                    if isinstance(v, dict):
                        for f in self.word_forms(v.get(key)):
                            into.setdefault(f, (k, str(v.get(key)).strip()))
        for v in e.get('vocab') or []:
            if not isinstance(v, dict) or not str(v.get('word') or '').strip() or self.wkey(v) in mine:
                continue
            forms = self.word_forms(v['word'])
            for into, name in ((core, '當過核心單字'), (extra, '已有詳解')):
                hit = next((into[f] for f in sorted(forms, key=len) if f in into), None)
                if hit:
                    wa.append('已用過的單字「%s」：%s %s（%s）。可以照樣合併，或請 AI 換一個字' % (v['word'].strip(), self.fmt_key(hit[0]), name, hit[1]))
                    break

    def validate(self, e, ctx):
        er, wa = [], []
        if not isinstance(e, dict):
            return ['內容不是物件'], wa
        if self.is_ext(e):
            return self.validate_ext(e, ctx)
        if self.is_fix(e):
            return self.validate_fix(e, ctx)
        if self.is_text_patch(e):
            return self.validate_text_patch(e, ctx)
        if self.is_patch(e):
            return self.validate_patch(e, ctx)
        filename, single = ctx.get('name'), ctx.get('single')

        for k in ('week', 'day'):
            if not isinstance(e.get(k), int) or isinstance(e.get(k), bool):
                er.append('%s 必須是整數' % k)
        if isinstance(e.get('day'), int) and not 1 <= e['day'] <= 499:   # 書切成小段後，一個專案可以超過 100 篇
            er.append('day 必須 ≥ 1（1–7 一般主題；8 以上＝D8 專案的第 1、2、3… 篇）')
        if e.get('project') is not None and not str(e.get('project')).strip():
            er.append('project 若有填，不可是空字串')
        if not str(e.get('tag') or '').strip():
            er.append('缺少 tag')
        if isinstance(e.get('day'), int) and e['day'] >= 8:
            if not str(e.get('project') or '').strip():
                wa.append('D8 建議填 project（專案小標籤，例如 6H12專案），之後比較好查找')
        elif not str(e.get('subtopic') or '').strip():
            wa.append('缺少 subtopic（子題材），建議補上以便題材輪替')
        else:
            pool = ((ctx.get('subtopics') or {}).get('D%s' % min(e.get('day'), 8)))
            if pool and e['subtopic'] not in pool:
                wa.append('subtopic「%s」不在 D%s 的子題材清單內' % (e['subtopic'], e.get('day')))
        self.check_book(e, ctx, er, wa)
        if e.get('type') not in ('Reading', 'Listening'):
            er.append("type 必須是 'Reading' 或 'Listening'")
        for k in ('passage', 'zh'):
            if not str(e.get(k) or '').strip():
                er.append('缺少 %s' % k)

        if filename and single:
            m = self.name_re.match(filename)
            if m:
                fday = int(m.group(2)) + (int(m.group(3)) - 1 if m.group(3) and int(m.group(2)) == 8 else 0)
                if (int(m.group(1)), fday) != self.key(e):
                    wa.append('檔名是 %s，但內容是 week %s／day %s（%s）' % (m.group(0), e.get('week'), e.get('day'), did(e['week'], e['day']) if isinstance(e.get('week'), int) and isinstance(e.get('day'), int) else ''))

        lv = e.get('level')
        if not isinstance(lv, dict):
            wa.append('缺少 level')
        else:
            if not isinstance(lv.get('score'), int):
                wa.append('level.score 應為整數')
            elif lv['score'] % 5:
                wa.append('level.score 建議為 5 的倍數')
            if not re.match(r'^\d+-\d+$', str(lv.get('range', ''))):
                wa.append("level.range 格式應為 '600-700'")
            for k in ('cefr', 'why'):
                if not lv.get(k):
                    wa.append('level.%s 是空的' % k)

        vocab = e.get('vocab')
        passage = str(e.get('passage') or '')
        if not isinstance(vocab, list) or not vocab:
            er.append('缺少 vocab')
        else:
            if not 3 <= len(vocab) <= 6:
                wa.append('vocab 有 %d 個（建議 3–6 個）' % len(vocab))
            for i, v in enumerate(vocab, 1):
                if not isinstance(v, dict):
                    er.append('vocab 第 %d 項不是物件' % i)
                    continue
                miss = [k for k in ('word', 'ipa', 'pos', 'col', 'zh') if not str(v.get(k) or '').strip()]
                if miss:
                    er.append('vocab 第 %d 項缺少：%s' % (i, ', '.join(miss)))
                    continue
                w = v['word'].strip()
                stem = w if re.search(r'\s', w) else re.sub(r'e$', '', w, flags=re.I)
                if not re.search(r'\b' + re.escape(stem), passage, re.I):
                    wa.append('單字「%s」沒有出現在 passage，網頁無法標示' % w)
            self.check_used_words(e, ctx, wa)

        qs = e.get('questions')
        if not isinstance(qs, list) or not qs:
            er.append('缺少 questions')
        else:
            if not 4 <= len(qs) <= 10:
                wa.append('共 %d 題（建議 4–10 題）' % len(qs))
            seen_part5 = False
            for i, q in enumerate(qs, 1):
                if not isinstance(q, dict):
                    er.append('第 %d 題不是物件' % i)
                    continue
                if q.get('kind') not in ('context', 'part5'):
                    er.append("第 %d 題 kind 必須是 'context' 或 'part5'" % i)
                if not str(q.get('q') or '').strip():
                    er.append('第 %d 題缺少題目 q' % i)
                opts, why, ans = q.get('opts'), q.get('why'), q.get('ans')
                if not isinstance(opts, list) or len(opts) != 4:
                    er.append('第 %d 題 opts 必須剛好 4 個' % i)
                if not isinstance(ans, int) or isinstance(ans, bool) or not 0 <= ans <= 3:
                    er.append('第 %d 題 ans 必須是 0–3 的整數' % i)
                if not isinstance(why, list) or len(why) != 4:
                    er.append('第 %d 題 why 必須剛好 4 句' % i)
                if q.get('kind') == 'part5':
                    seen_part5 = True
                    if not re.search(r'_{3,}', str(q.get('q', ''))):
                        wa.append("第 %d 題（part5）題目沒有 '______' 空格" % i)
                elif q.get('kind') == 'context' and seen_part5:
                    wa.append('第 %d 題 context 排在 part5 之後（建議先 context 後 part5）' % i)
            answers = [q.get('ans') for q in qs if isinstance(q, dict) and isinstance(q.get('ans'), int)]
            if len(answers) >= 4 and len(set(answers)) == 1:
                wa.append('所有題目的正解位置都相同')

        pp = e.get('presentation_phrases')
        if e.get('day') == 7 and not pp:
            wa.append('D7 建議附 presentation_phrases')
        if pp is not None:
            if not isinstance(pp, list):
                er.append('presentation_phrases 必須是陣列')
            else:
                for i, p in enumerate(pp, 1):
                    if not isinstance(p, dict) or not all(str(p.get(k) or '').strip() for k in ('phrase', 'meaning', 'usage')):
                        er.append('presentation_phrases 第 %d 項需含 phrase / meaning / usage' % i)

        if 'timing' not in e:
            wa.append('沒有 timing，合併時會補上空陣列（需另外對時）')
        elif not isinstance(e['timing'], list):
            er.append('timing 必須是陣列')
        elif not e['timing']:
            wa.append('timing 是空的（尚未對時，網頁只會顯示純文字文稿）')
        return er, wa


# ───── photo ─────

class Photo(IdProfile):
    name = 'photo'
    title = 'Part 1 照片'
    main_name = 'part1.json'
    backup_prefix = 'photo'
    PHOTO_TYPES = ('single', 'multi', 'none')
    TRAPS = ('sound-alike', 'not-in-photo', 'wrong-action', 'wrong-place-or-number', 'over-inference')
    OLD_FIELDS = ('focus', 'set', 'no', 'ans', 'statements', 'zh', 'why', 'traps', 'audio')
    empty_hint = '資料夾內沒有找到副檔。\n請把 AI 回傳的 JSON 存成 d1-002-m.json 這類檔名放進來後按「重新掃描」。'
    done_note = '記得把對應的圖片放進 exam/images 資料夾，並重新整理網頁。'

    def is_candidate(self, fname):
        return bool(ID_RE.match(os.path.splitext(fname)[0]))

    def is_auto(self, fname):
        return self.is_candidate(fname)

    def make_ctx(self, items, data):
        return {'domains': domains_of(data), 'base': BASE, 'idx': build_index(items)}

    def validate(self, e, ctx):
        er, wa = [], []
        if not isinstance(e, dict):
            return ['內容不是物件'], wa
        if 'skip' in e:
            return ['AI 回報寫不出這個難度，不應合併：%s' % e.get('skip')], wa
        m = ID_RE.match(str(e.get('id', '')))
        if not m:
            return ['id 格式必須是 d{1-7}-{3 位數}-{e|m|h}，例如 d1-002-m'], wa
        dom, suffix, me = 'd' + m.group(1), m.group(3), e['id']
        idx = ctx['idx']

        if e.get('domain') != dom:
            er.append('domain 應為 %s（要等於 id 前段），目前是 %r' % (dom, e.get('domain')))
        scenes = ctx['domains'].get(dom, [])
        if e.get('scene') not in scenes:
            er.append('scene %r 不屬於 %s（可用：%s）' % (e.get('scene'), dom, '、'.join(scenes)))
        if e.get('photo_type') not in (None, '') and e.get('photo_type') not in self.PHOTO_TYPES:
            er.append('photo_type 若有填，必須是 %s（依圖片實際人數）' % ' / '.join(self.PHOTO_TYPES))
        if not str(e.get('tag') or '').strip():
            er.append('缺少 tag')
        check_level(e, suffix, er, wa)

        img = e.get('image')
        if not isinstance(img, str) or not re.match(r'^images/.+\.jpg$', img):
            er.append('image 必須是 images/xxx.jpg 的路徑')
        else:
            if img != 'images/%s.jpg' % me:
                wa.append('image 建議為 images/%s.jpg（目前是 %s）' % (me, img))
            share = others_of(idx['image'], img, me)
            if share:
                wa.append('與 %s 共用同一張圖片；每題應各有獨立的圖' % '、'.join(share))
            if not any(os.path.isfile(os.path.join(ctx['base'], d, img)) for d in ('', 'exam')):
                wa.append('找不到圖片檔 %s（記得放進 exam/images 資料夾）' % img)

        texts = check_pool_common(e, ctx, er, wa, self.TRAPS, 6, 14)
        check_vocab(e, ' '.join(texts), ctx, er, wa)

        tag = str(e.get('tag') or '').strip()
        if tag and others_of(idx['tag'], tag, me):
            wa.append('tag「%s」與其他題目相同' % tag)
        old = [k for k in self.OLD_FIELDS if k in e]
        if old:
            wa.append('含舊欄位（網頁不使用）：%s' % '、'.join(old))
        if 'issues' not in e:
            wa.append('沒有 issues 欄位（無瑕疵請填 []）')
        elif e['issues']:
            wa.append('圖片備註：%s' % '；'.join(map(str, e['issues'])))
        return er, wa


# ───── part2 ─────

class Part2(IdProfile):
    name = 'part2'
    title = 'Part 2 應答'
    main_name = 'part2.json'
    backup_prefix = 'part2'
    has_dups = True
    QTYPES = ('q1', 'q2', 'q3', 'q4', 'q5', 'q6')
    WH = ('who', 'what', 'which', 'when', 'where', 'why', 'how')
    TRAPS = ('sound-alike', 'word-repeat', 'wrong-wh', 'association', 'wrong-tense-person')
    PATTERNS = {'q1': ('direct', 'indirect', 'unsure'), 'q2': ('direct', 'indirect', 'unsure'),
                'q3': ('pick-one', 'both-either-neither', 'third-option', 'no-preference'),
                'q4': ('confirm', 'correct', 'indirect'),
                'q5': ('respond', 'offer-help', 'question-back', 'emotion'),
                'q6': ('accept', 'decline', 'ask-detail')}
    empty_hint = ('資料夾內沒有找到副檔。\n請把網頁「新增題目」產生的檔案（例如 p2_d1-001-h_x5.json）放進來，'
                  '再按「重新掃描」。')
    done_note = '合併後重新整理網頁，題數就會更新。若有整題 mp3，請放進 audio 資料夾；沒有音檔時網頁會用機器發音。'

    def is_candidate(self, fname):
        return fname.lower().startswith('p2_')

    def is_auto(self, fname):
        return self.is_candidate(fname)

    def describe(self, e):
        q = e.get('q') if isinstance(e, dict) else None
        return q.get('t', '') if isinstance(q, dict) else ''

    def make_ctx(self, items, data):
        spec = data.get('_spec') if isinstance(data, dict) and isinstance(data.get('_spec'), dict) else {}
        qt = spec.get('qtypes') if isinstance(spec.get('qtypes'), dict) else {}
        pats = {q: tuple(v.get('patterns') or self.PATTERNS.get(q, ())) for q, v in qt.items() if isinstance(v, dict)}
        for q, v in self.PATTERNS.items():
            pats.setdefault(q, v)
        traps = [k for k in (spec.get('traps') or {}) if k != 'correct'] or list(self.TRAPS)
        return {'domains': domains_of(data), 'idx': build_index(items), 'patterns': pats, 'traps': traps}

    def find_dups(self, e, refs):
        q = e.get('q') if isinstance(e, dict) else None
        if not isinstance(q, dict) or not isinstance(q.get('t'), str):
            return []
        me, n = self.key(e), norm(q['t'])
        return [(i, t) for i, t in refs if i != me and similar(n, norm(t))]

    def extra_detail(self, e):
        if isinstance(e, dict) and isinstance(e.get('q'), dict):
            extra = (' · ' + str(e['wh'])) if e.get('wh') else ''
            return ['     %s%s｜Q：%s' % (e.get('qtype', ''), extra, e['q'].get('t', ''))]
        return []

    def validate(self, e, ctx):
        er, wa = [], []
        if not isinstance(e, dict):
            return ['內容不是物件'], wa
        if 'skip' in e:
            return ['AI 回報寫不出這個難度，不應合併：%s' % e.get('skip')], wa
        m = ID_RE.match(str(e.get('id', '')))
        if not m:
            return ['id 格式必須是 d{1-7}-{3 位數}-{e|m|h}，例如 d1-002-h'], wa
        dom, suffix, me = 'd' + m.group(1), m.group(3), e['id']
        idx = ctx['idx']

        if e.get('domain') != dom:
            er.append('domain 應為 %s（要等於 id 前段），目前是 %r' % (dom, e.get('domain')))
        scenes = ctx['domains'].get(dom, [])
        if e.get('scene') not in scenes:
            er.append('scene %r 不屬於 %s（可用：%s）' % (e.get('scene'), dom, '、'.join(scenes)))
        if not str(e.get('tag') or '').strip():
            er.append('缺少 tag')
        check_level(e, suffix, er, wa)

        qt = e.get('qtype')
        if qt not in self.QTYPES:
            er.append('qtype 必須是 q1–q6，目前是 %r' % qt)
        wh = e.get('wh')
        if qt == 'q1':
            if wh not in self.WH:
                er.append('q1 必須填 wh（%s），目前是 %r' % ('／'.join(self.WH), wh))
        elif wh not in (None, ''):
            wa.append('wh 只有 q1 需要填')

        q = e.get('q')
        qtext = ''
        if not isinstance(q, dict) or not isinstance(q.get('t'), str) or not q['t'].strip():
            er.append('缺少問句 q.t')
        else:
            qtext = q['t'].strip()
            if not str(q.get('zh') or '').strip():
                wa.append('q 缺少 zh')
            n = n_words(qtext)
            if not 5 <= n <= 16:
                wa.append('問句有 %d 個字（建議 5–16）' % n)
            if qt == 'q1' and wh in self.WH and not re.search(r'\b%s\b' % wh, qtext, re.I):
                wa.append('wh 填 %s，但問句裡沒有這個疑問詞' % wh)
            if qt == 'q1' and not re.search(r'\b(who|what|which|when|where|why|how)\b', qtext, re.I):
                wa.append('Q1 問句應含疑問詞')
            if qt == 'q2' and not re.match(r'^(do|does|did|is|are|am|was|were|have|has|had|can|could|will|would|should|shall)\b', qtext, re.I):
                wa.append('Q2 問句應以助動詞或 be 動詞開頭')
            if qt == 'q3' and not re.search(r'\bor\b', qtext, re.I):
                wa.append('Q3 問句應含 or')
            if qt == 'q4' and not re.search(r",\s*\w+(n't)?\s+(I|you|he|she|it|we|they|there)\s*\??$", qtext, re.I):
                wa.append('Q4 句尾應為附加問句')
            for oid, _, on in idx['q']:
                if oid != me and similar(norm(qtext), on):
                    wa.append('問句與 %s 雷同' % oid)
                    break

        pat_ok = ctx['patterns'].get(qt) if qt in self.QTYPES else None
        texts = check_pool_common(e, ctx, er, wa, ctx['traps'], 2, 15, pattern_ok=pat_ok or ())
        pats = e.pop('_patterns', [])
        if suffix != 'e' and len(pats) == 3 and len(set(pats)) < 2:
            wa.append('3 句正解 pattern 都一樣（中高級建議用不同 pattern）')

        check_vocab(e, ' '.join([norm(qtext)] + texts), ctx, er, wa)

        tag = str(e.get('tag') or '').strip()
        if tag and others_of(idx['tag'], tag, me):
            wa.append('tag「%s」與其他題目相同' % tag)
        if 'issues' not in e:
            wa.append('沒有 issues 欄位（沒有備註請填 []）')
        elif e['issues']:
            wa.append('備註：%s' % '；'.join(map(str, e['issues'])))
        return er, wa


# ───── part3 ─────

class Part3(IdProfile):
    """Part 3 簡短對話：一組＝一段對話（dialogue）＋3 題四選一（questions）。"""
    name = 'part3'
    title = 'Part 3 對話'
    main_name = 'part3.json'
    backup_prefix = 'part3'
    has_dups = True
    QTYPES = ('main', 'detail', 'infer', 'intent', 'next', 'graphic')
    TRAPS = ('mention-not-ask', 'wrong-speaker', 'number-mix', 'sound-alike', 'over-infer', 'opposite', 'partial')
    PATTERNS = ('direct', 'paraphrase', 'summary')
    empty_hint = ('資料夾內沒有找到副檔。\n請把網頁「新增題目」產生的檔案（例如 p3_d1-002-m_x2.json）放進來，'
                  '再按「重新掃描」。')
    done_note = ('合併後重新整理網頁，題數就會更新。音檔請放進 exam/audio/p3/（{id}-s01.mp3…，一句對話一檔），'
                 '再執行 scan_audio_更新音檔索引.py；沒有音檔時網頁會用機器發音。')

    def is_candidate(self, fname):
        return fname.lower().startswith('p3_')

    def is_auto(self, fname):
        return self.is_candidate(fname)

    def describe(self, e):
        d = e.get('dialogue') if isinstance(e, dict) else None
        return d[0].get('t', '') if isinstance(d, list) and d and isinstance(d[0], dict) else ''

    def make_ctx(self, items, data):
        spec = data.get('_spec') if isinstance(data, dict) and isinstance(data.get('_spec'), dict) else {}
        traps = [k for k in (spec.get('traps') or {}) if k != 'correct'] or list(self.TRAPS)
        return {'domains': domains_of(data), 'idx': build_index(items), 'traps': traps}

    def find_dups(self, e, refs):
        t = self.describe(e)
        if not t:
            return []
        me, n = self.key(e), norm(t)
        return [(i, x) for i, x in refs if i != me and similar(n, norm(x))]

    def extra_detail(self, e):
        if isinstance(e, dict) and isinstance(e.get('dialogue'), list):
            qs = [str(q.get('qtype', '?')) for q in e.get('questions') or [] if isinstance(q, dict)]
            return ['     %s｜%d 句｜%s' % (e.get('form', ''), len(e['dialogue']), '／'.join(qs))]
        return []

    def validate(self, e, ctx):
        er, wa = [], []
        if not isinstance(e, dict):
            return ['內容不是物件'], wa
        if 'skip' in e:
            return ['AI 回報寫不出這個難度，不應合併：%s' % e.get('skip')], wa
        m = ID_RE.match(str(e.get('id', '')))
        if not m:
            return ['id 格式必須是 d{1-7}-{3 位數}-{e|m|h}，例如 d1-002-h'], wa
        dom, suffix, me = 'd' + m.group(1), m.group(3), e['id']
        idx = ctx['idx']
        if e.get('domain') != dom:
            er.append('domain 應為 %s（要等於 id 前段），目前是 %r' % (dom, e.get('domain')))
        scenes = ctx['domains'].get(dom, [])
        if e.get('scene') not in scenes:
            er.append('scene %r 不屬於 %s（可用：%s）' % (e.get('scene'), dom, '、'.join(scenes)))
        if not str(e.get('tag') or '').strip():
            er.append('缺少 tag')
        check_level(e, suffix, er, wa)

        # 形式與說話者
        form = e.get('form')
        if form not in ('2p', '3p'):
            er.append("form 必須是 '2p' 或 '3p'，目前是 %r" % form)
        sp = e.get('speakers')
        sids = []
        if not isinstance(sp, list) or not sp:
            er.append('缺少 speakers')
        else:
            for s in sp:
                if not isinstance(s, dict) or not s.get('id') or s.get('gender') not in ('F', 'M'):
                    er.append("speakers 每項需要 id 與 gender（'F' 或 'M'）")
                    break
                sids.append(s['id'])
            if len(set(sids)) != len(sids):
                er.append('speakers 的 id 重複')
            want = 2 if form == '2p' else 3 if form == '3p' else None
            if want and len(sp) != want:
                er.append('form 是 %s，speakers 應有 %d 位（目前 %d）' % (form, want, len(sp)))
            genders = [s.get('gender') for s in sp if isinstance(s, dict)]
            if form == '3p' and genders and len(set(genders)) == 1:
                wa.append('三人對話的說話者全是同一性別，不易分辨')
            if form == '2p' and len(genders) == 2 and len(set(genders)) == 1:
                wa.append('兩人對話建議一男一女')

        # 對話
        dl = e.get('dialogue')
        blob = []
        if not isinstance(dl, list) or not dl:
            er.append('缺少 dialogue')
            dl = []
        else:
            if not 5 <= len(dl) <= 16:
                wa.append('對話有 %d 句（建議 5–16）' % len(dl))
            elif suffix == 'e' and not 6 <= len(dl) <= 8:
                wa.append('初級對話建議 6–8 句（目前 %d 句）' % len(dl))
            spoke = set()
            for i, l in enumerate(dl):
                if not isinstance(l, dict) or not str(l.get('t') or '').strip():
                    er.append('dialogue 第 %d 句格式不對（需要 sp、t）' % i)
                    continue
                if sids and l.get('sp') not in sids:
                    er.append('dialogue 第 %d 句的 sp %r 不在 speakers 內' % (i, l.get('sp')))
                spoke.add(l.get('sp'))
                if not str(l.get('zh') or '').strip():
                    wa.append('dialogue 第 %d 句缺少 zh' % i)
                n = n_words(l['t'])
                if not 3 <= n <= 30:
                    wa.append('dialogue 第 %d 句有 %d 個字（建議 3–30）' % (i, n))
                blob.append(norm(l['t']))
            if sids and not set(sids) <= spoke:
                wa.append('有說話者沒有發言：%s' % '、'.join(sorted(set(sids) - spoke)))
        dtext = ' '.join(blob)

        # 圖表
        g = e.get('graphic')
        if g is not None:
            cols = g.get('columns') if isinstance(g, dict) else None
            rows = g.get('rows') if isinstance(g, dict) else None
            if not isinstance(g, dict) or not g.get('title') or not isinstance(cols, list) or not cols \
                    or not isinstance(rows, list) or not rows:
                er.append('graphic 需要 title、columns（陣列）、rows（二維陣列）')
            elif any(not isinstance(r, list) or len(r) != len(cols) for r in rows):
                er.append('graphic.rows 每列的欄數必須等於 columns（%d 欄）' % len(cols))

        # 題目
        qs = e.get('questions')
        has_gq, last_ev = False, -1
        if not isinstance(qs, list) or len(qs) != 3:
            er.append('questions 必須剛好 3 題（目前 %s）' % (len(qs) if isinstance(qs, list) else '沒有'))
            qs = qs if isinstance(qs, list) else []
        for qi, q in enumerate(qs, 1):
            tag = '第 %d 題' % qi
            if not isinstance(q, dict):
                er.append('%s 不是物件' % tag)
                continue
            qt = q.get('qtype')
            if qt not in self.QTYPES:
                er.append('%s qtype 必須是 %s，目前是 %r' % (tag, '／'.join(self.QTYPES), qt))
            qq = q.get('q')
            qtext = ''
            if not isinstance(qq, dict) or not str(qq.get('t') or '').strip():
                er.append('%s 缺少 q.t' % tag)
            else:
                qtext = qq['t'].strip()
                if not str(qq.get('zh') or '').strip():
                    wa.append('%s 缺少 q.zh' % tag)
            blob.append(norm(qtext))
            if qt == 'graphic':
                has_gq = True
                if g is None:
                    er.append('%s 是圖表題，但沒有 graphic' % tag)
                if qtext and not qtext.lower().startswith('look at the graphic'):
                    wa.append('%s 圖表題題目應以 Look at the graphic 開頭' % tag)
            if qt == 'intent':
                mq = re.search(r'["“](.+?)["”]', qtext)
                if not mq:
                    wa.append('%s 意圖題應在題目中引用對話裡的一句話（用引號）' % tag)
                elif norm(mq.group(1)) not in dtext:
                    wa.append('%s 引用的句子不在對話中：%s' % (tag, mq.group(1)))
            ch = q.get('choices')
            if not isinstance(ch, list) or len(ch) != 4:
                er.append('%s choices 必須剛好 4 個（目前 %s）' % (tag, len(ch) if isinstance(ch, list) else '沒有'))
            else:
                texts, n_ok = [], 0
                for ci, c in enumerate(ch, 1):
                    if not isinstance(c, dict) or not str(c.get('t') or '').strip() or not isinstance(c.get('ok'), bool):
                        er.append('%s 選項 %d 格式不對（需要 t 與 ok:true/false）' % (tag, ci))
                        continue
                    texts.append(norm(c['t']))
                    blob.append(norm(c['t']))
                    if not str(c.get('zh') or '').strip():
                        wa.append('%s 選項 %d 缺少 zh' % (tag, ci))
                    if not str(c.get('why') or '').strip():
                        wa.append('%s 選項 %d 缺少 why' % (tag, ci))
                    if c['ok']:
                        n_ok += 1
                        if c.get('pattern') not in self.PATTERNS:
                            wa.append('%s 正解 pattern %r 不在合法值（%s）' % (tag, c.get('pattern'), '、'.join(self.PATTERNS)))
                        if not str(c.get('why', '')).startswith('正解：'):
                            wa.append('%s 正解的 why 建議以「正解：」開頭' % tag)
                    elif c.get('trap') not in ctx['traps']:
                        er.append('%s 選項 %d trap 不合法：%r' % (tag, ci, c.get('trap')))
                if n_ok != 1:
                    er.append('%s 必須剛好 1 個正解（目前 %d）' % (tag, n_ok))
                if len(set(texts)) != len(texts):
                    er.append('%s 有重複的選項' % tag)
            ev = q.get('evidence')
            if not isinstance(ev, list) or not ev:
                wa.append('%s 缺少 evidence（證據句索引）' % tag)
            elif any(not isinstance(i, int) or isinstance(i, bool) or not 0 <= i < max(len(dl), 1) for i in ev):
                er.append('%s evidence 必須是 0–%d 的整數索引：%r' % (tag, len(dl) - 1, ev))
            else:
                if min(ev) < last_ev:
                    wa.append('%s 的證據句比前一題更前面（答案順序通常與題號一致）' % tag)
                last_ev = max(last_ev, min(ev))
        if g is not None and qs and not has_gq:
            wa.append('有 graphic 但沒有任何圖表題')

        check_vocab(e, ' '.join([dtext] + blob), ctx, er, wa)
        tg = str(e.get('tag') or '').strip()
        if tg and others_of(idx['tag'], tg, me):
            wa.append('tag「%s」與其他題目相同' % tg)
        if e.get('issues'):
            wa.append('備註：%s' % '；'.join(map(str, e['issues'])))
        return er, wa


# ───── part4 ─────

class Part4(Part3):
    """Part 4 簡短獨白：一組＝一段獨白（script，單一說話者）＋3 題四選一（questions）。"""
    name = 'part4'
    title = 'Part 4 獨白'
    main_name = 'part4.json'
    backup_prefix = 'part4'
    QTYPES = ('main', 'detail', 'infer', 'intent', 'next', 'graphic', 'who')
    MTYPES = ('voicemail', 'announcement', 'news', 'ad', 'radio', 'tour', 'meeting', 'speech')
    LEN = {'e': (6, 8), 'm': (8, 10), 'h': (10, 14)}
    empty_hint = ('資料夾內沒有找到副檔。\n請把網頁「新增題目」產生的檔案（例如 p4_d1-002-m_x2.json）放進來，'
                  '再按「重新掃描」。')
    done_note = ('合併後重新整理網頁，題數就會更新。音檔請放進 exam/audio/p4/（{id}.mp3，整段獨白錄一個檔），'
                 '再執行 scan_audio_更新音檔索引.py；沒有音檔時網頁會用機器發音。')

    def is_candidate(self, fname):
        return fname.lower().startswith('p4_')

    def is_auto(self, fname):
        return self.is_candidate(fname)

    def describe(self, e):
        d = e.get('script') if isinstance(e, dict) else None
        return d[0].get('t', '') if isinstance(d, list) and d and isinstance(d[0], dict) else ''

    def extra_detail(self, e):
        if isinstance(e, dict) and isinstance(e.get('script'), list):
            qs = [str(q.get('qtype', '?')) for q in e.get('questions') or [] if isinstance(q, dict)]
            return ['     %s｜%d 句｜%s' % (e.get('mtype', ''), len(e['script']), '／'.join(qs))]
        return []

    def validate(self, e, ctx):
        if not isinstance(e, dict):
            return ['內容不是物件'], []
        if 'skip' in e:
            return ['AI 回報寫不出這個難度，不應合併：%s' % e.get('skip')], []
        pre, extra_er, extra_wa = [], [], []
        if e.get('form') != 'talk':
            extra_er.append("form 必須是 'talk'，目前是 %r" % e.get('form'))
        if e.get('mtype') not in self.MTYPES:
            extra_er.append('mtype 必須是 %s，目前是 %r' % ('／'.join(self.MTYPES), e.get('mtype')))
        sp = e.get('speakers')
        g = 'F'
        if not isinstance(sp, list) or len(sp) != 1 or not isinstance(sp[0], dict) or sp[0].get('gender') not in ('F', 'M'):
            extra_er.append("speakers 必須剛好 1 位，且需要 gender（'F' 或 'M'）")
        else:
            g = sp[0]['gender']
        sc = e.get('script')
        if 'dialogue' in e:
            extra_er.append('Part 4 使用 script，不是 dialogue')
        if not isinstance(sc, list) or not sc:
            extra_er.append('缺少 script')
            sc = []
        # 轉成 Part 3 的格式重用共同檢查（同一位說話者 S，加一位假想說話者湊足兩人）
        e2 = dict(e)
        e2['form'] = '2p'
        e2['speakers'] = [{'id': 'S', 'gender': g}, {'id': '_x', 'gender': 'M' if g == 'F' else 'F'}]
        e2['dialogue'] = [dict(l, sp='S') if isinstance(l, dict) else l for l in sc]
        er, wa = Part3.validate(self, e2, ctx)
        skip = ('沒有發言', '兩人對話', '對話有', '初級對話', "form 必須是 '2p'")
        er = [x for x in er if not x.startswith("form 必須是 '2p'")]
        wa = [x for x in wa if not any(k in x for k in skip)]
        er = [x.replace('dialogue', 'script') for x in er]
        wa = [x.replace('dialogue', 'script') for x in wa]
        m = ID_RE.match(str(e.get('id', '')))
        if m and sc:
            lo, hi = self.LEN[m.group(3)]
            if not lo <= len(sc) <= hi:
                wa.append('%s獨白建議 %d–%d 句（目前 %d 句）' % (TIER_ZH[TIER[m.group(3)]], lo, hi, len(sc)))
        if m and m.group(3) == 'h':
            qts = [q.get('qtype') for q in e.get('questions') or [] if isinstance(q, dict)]
            if 'graphic' not in qts and 'intent' not in qts:
                wa.append('高級題建議至少含 1 題圖表題或意圖題')
        return extra_er + er, extra_wa + wa


# ───── part5 ─────

class Part5(IdProfile):
    """Part 5 句子填空：一題＝一個句子（恰好一個 _____）＋1 個正解＋11 個干擾項（網頁每次抽 3 個，共顯示 4 個）。"""
    name = 'part5'
    title = 'Part 5 填空'
    main_name = 'part5.json'
    backup_prefix = 'part5'
    BLANK = '_____'
    POINTS = {'wordform': 'grammar', 'tense': 'grammar', 'voice': 'grammar', 'agree': 'grammar', 'verbform': 'grammar',
              'conj': 'grammar', 'prep': 'grammar', 'pronoun': 'grammar', 'relative': 'grammar', 'compare': 'grammar',
              'quant': 'grammar', 'vmeaning': 'vocab', 'vcolloc': 'vocab', 'vconfuse': 'vocab'}
    TRAPS = ('pos', 'tense', 'voice', 'agree', 'form', 'case', 'structure', 'logic', 'confusable', 'collocation', 'meaning')
    LEN = {'e': (8, 14), 'm': (12, 20), 'h': (15, 28)}
    empty_hint = ('資料夾內沒有找到副檔。\n請把網頁「新增題目」產生的檔案（例如 p5_d1-002-m_x3.json）放進來，'
                  '再按「重新掃描」。')
    done_note = ('合併後重新整理網頁，題數就會更新。音檔請放進 exam/audio/p5/（{id}.mp3，一題一檔，朗讀答案填入的完整句），'
                 '再執行 scan_audio_更新音檔索引.py；沒有音檔時網頁會用機器發音。')

    def is_candidate(self, fname):
        return fname.lower().startswith('p5_')

    def is_auto(self, fname):
        return self.is_candidate(fname)

    def describe(self, e):
        s = e.get('sentence') if isinstance(e, dict) else None
        return s.get('t', '') if isinstance(s, dict) else ''

    def make_ctx(self, items, data):
        idx = build_index(items)
        idx['sent'] = {}
        for o in items:
            t = self.describe(o) if isinstance(o, dict) else ''
            if t:
                idx['sent'].setdefault(norm(t), set()).add(o.get('id'))
        return {'domains': domains_of(data), 'idx': idx}

    def extra_detail(self, e):
        if isinstance(e, dict) and isinstance(e.get('sentence'), dict):
            return ['     %s／%s｜%s' % (e.get('kind', ''), e.get('point', ''), e['sentence'].get('t', ''))]
        return []

    def validate(self, e, ctx):
        er, wa = [], []
        if not isinstance(e, dict):
            return ['內容不是物件'], wa
        if 'skip' in e:
            return ['AI 回報寫不出這個題目，不應合併：%s' % e.get('skip')], wa
        m = ID_RE.match(str(e.get('id', '')))
        if not m:
            return ['id 格式必須是 d{1-7}-{3 位數}-{e|m|h}，例如 d1-002-m'], wa
        dom, suffix, me = 'd' + m.group(1), m.group(3), e['id']
        idx = ctx['idx']

        if e.get('domain') != dom:
            er.append('domain 應為 %s（要等於 id 前段），目前是 %r' % (dom, e.get('domain')))
        scenes = ctx['domains'].get(dom, [])
        if e.get('scene') not in scenes:
            er.append('scene %r 不屬於 %s（可用：%s）' % (e.get('scene'), dom, '、'.join(scenes)))
        if e.get('biz') not in (None, '') and e.get('biz') not in ('hr', 'marketing', 'finance', 'manufacturing', 'it', 'general'):
            wa.append('biz 建議為 hr／marketing／finance／manufacturing／it／general，目前是 %r' % e.get('biz'))

        kind, point = e.get('kind'), e.get('point')
        if kind not in ('grammar', 'vocab'):
            er.append("kind 必須是 'grammar' 或 'vocab'，目前是 %r" % kind)
        if point not in self.POINTS:
            er.append('point 必須是 %s，目前是 %r' % ('／'.join(self.POINTS), point))
        elif kind in ('grammar', 'vocab') and self.POINTS[point] != kind:
            er.append('point %s 屬於 %s，但 kind 填了 %s' % (point, self.POINTS[point], kind))
        if not str(e.get('tag') or '').strip():
            er.append('缺少 tag')
        check_level(e, suffix, er, wa)
        if e.get('voice') not in ('F', 'M'):
            wa.append("voice 應為 'F' 或 'M'（音檔與機器發音的性別），目前是 %r" % e.get('voice'))

        # 句子
        s = e.get('sentence')
        st = ''
        if not isinstance(s, dict) or not isinstance(s.get('t'), str) or not s['t'].strip():
            er.append('缺少 sentence.t')
        else:
            st = s['t']
            n_blank = st.count(self.BLANK)
            if n_blank != 1:
                er.append('sentence.t 必須恰好有一個 %s（五個底線），目前有 %d 個' % (self.BLANK, n_blank))
            elif re.search(r'_{6,}', st):
                er.append('sentence.t 的空格必須剛好是五個底線 %s' % self.BLANK)
            if not str(s.get('zh') or '').strip():
                wa.append('sentence 缺少 zh')

        # 正解
        a = e.get('answer')
        at = ''
        if not isinstance(a, dict) or not str(a.get('t') or '').strip():
            er.append('answer.t 不可為空')
        else:
            at = a['t'].strip()
            for k in ('zh', 'pos'):
                if not str(a.get(k) or '').strip():
                    wa.append('answer 缺少 %s' % k)
            if not str(a.get('why', '')).startswith('正解：'):
                wa.append('answer.why 建議以「正解：」開頭')

        # 句長（以答案填回後的字數計）
        if st and at and st.count(self.BLANK) == 1:
            full = st.replace(self.BLANK, at)
            lo, hi = self.LEN[suffix]
            n = n_words(full)
            if not lo <= n <= hi:
                wa.append('句長 %d 字，不在%s的範圍 %d–%d 字' % (n, TIER_ZH[TIER[suffix]], lo, hi))

        # 干擾項
        ds = e.get('distractors')
        texts = [at.lower()] if at else []
        if not isinstance(ds, list) or len(ds) != 11:
            er.append('distractors 必須剛好 11 個（目前 %s）' % (len(ds) if isinstance(ds, list) else '沒有'))
            ds = ds if isinstance(ds, list) else []
        n_near = n_root = 0
        for i, d in enumerate(ds, 1):
            if not isinstance(d, dict):
                er.append('干擾項第 %d 個不是物件' % i)
                continue
            miss = [k for k in ('t', 'zh', 'pos', 'trap', 'why') if not str(d.get(k) or '').strip()]
            if miss:
                er.append('干擾項第 %d 個（%s）缺少：%s' % (i, d.get('t', ''), ', '.join(miss)))
            if d.get('trap') and d.get('trap') not in self.TRAPS:
                er.append('干擾項第 %d 個 trap 不合法：%r（可用：%s）' % (i, d.get('trap'), '／'.join(self.TRAPS)))
            if d.get('t'):
                texts.append(str(d['t']).strip().lower())
            n_near += 1 if d.get('near') is True else 0
            n_root += 1 if d.get('fam') == 'root' else 0
            if d.get('near') is not None and not isinstance(d.get('near'), bool):
                er.append('干擾項第 %d 個 near 必須是 true/false' % i)
            if d.get('fam') not in ('root', 'other'):
                wa.append('干擾項第 %d 個（%s）fam 應為 root 或 other' % (i, d.get('t', '')))
            if kind == 'vocab' and at and a and d.get('pos') and a.get('pos') and d['pos'] != a['pos']:
                wa.append('單字題干擾項「%s」詞性 %s 與正解 %s 不同' % (d.get('t'), d['pos'], a['pos']))
        if len(set(texts)) != len(texts):
            er.append('12 個選項（正解＋干擾項）裡有文字重複（忽略大小寫）')
        if ds and n_near < 3:
            wa.append('near:true 只有 %d 個（建議至少 3 個）' % n_near)
        if point == 'wordform' and ds and n_root < 4:
            wa.append('wordform 題的 root（同字根）干擾項只有 %d 個（建議至少 4 個）' % n_root)

        # clue
        cl = e.get('clue')
        if not isinstance(cl, dict) or not str(cl.get('text') or '').strip() or not isinstance(cl.get('steps'), list):
            wa.append('缺少 clue（需要 text 與 steps）')
        elif len(cl['steps']) != 4 or any(not str(x or '').strip() for x in cl['steps']):
            wa.append('clue.steps 應為 4 句（四步驟解題法）')

        # vocab（網頁用 vocab 做單字發音；缺少時只提醒）
        if not isinstance(e.get('vocab'), list) or not e['vocab']:
            wa.append('缺少 vocab')
        else:
            blob = norm(' '.join([st.replace(self.BLANK, ' ' + at + ' '), at]))
            check_vocab(e, blob, ctx, er, wa, lo=2, hi=3)

        tg = str(e.get('tag') or '').strip()
        if tg and others_of(idx['tag'], tg, me):
            wa.append('tag「%s」與其他題目相同：%s' % (tg, '、'.join(others_of(idx['tag'], tg, me))))
        if st:
            n = norm(st)
            hit = sorted({o for k, v in idx['sent'].items() if similar(n, k) for o in v if o != me})
            if hit:
                wa.append('句子與其他題目相同或雷同：%s' % '、'.join(hit))
        if e.get('issues'):
            wa.append('備註：%s' % '；'.join(map(str, e['issues'])))
        return er, wa


# ───── part6 ─────

class Part6(IdProfile):
    """Part 6 段落填空：一題＝一篇文章（4 個空格 [[1]]–[[4]]）；非插入題 1 正解＋7 干擾項，插入題 1 正解句＋3 干擾句。"""
    name = 'part6'
    title = 'Part 6 段落填空'
    main_name = 'part6.json'
    backup_prefix = 'part6'
    POINTS = {'wordform': 'grammar', 'tense': 'grammar', 'voice': 'grammar', 'agree': 'grammar', 'verbform': 'grammar',
              'conj': 'grammar', 'prep': 'grammar', 'pronoun': 'grammar', 'relative': 'grammar', 'quant': 'grammar',
              'vmeaning': 'vocab', 'vcolloc': 'vocab', 'vconfuse': 'vocab',
              'transition': 'transition', 'insert': 'insert'}
    TRAPS = ('pos', 'tense', 'voice', 'agree', 'form', 'case', 'structure', 'logic', 'confusable', 'collocation',
             'meaning', 'topic', 'reference', 'sequence', 'contradiction', 'redundant', 'tone')
    INSERT_TRAPS = ('topic', 'reference', 'sequence', 'contradiction', 'logic', 'redundant', 'tone')
    DOCS = ('email', 'letter', 'memo', 'notice', 'article', 'ad', 'instructions')
    WORDS = {'e': (80, 110), 'm': (100, 140), 'h': (130, 180)}
    MARK = re.compile(r'\[\[(\d)\]\]')
    empty_hint = ('資料夾內沒有找到副檔。\n請把網頁「新增題目」產生的檔案（例如 p6_d1-002-m_x2.json）放進來，'
                  '再按「重新掃描」。')
    done_note = ('合併後重新整理網頁，題數就會更新。音檔請放進 exam/audio/p6/（{id}.mp3，一篇一檔，朗讀答案填入的整篇），'
                 '再執行 scan_audio_更新音檔索引.py；沒有音檔時網頁會用機器發音。')

    def is_candidate(self, fname):
        return fname.lower().startswith('p6_')

    def is_auto(self, fname):
        return self.is_candidate(fname)

    @staticmethod
    def answers(e):
        out = {}
        for q in e.get('questions') or []:
            if isinstance(q, dict) and isinstance(q.get('answer'), dict):
                out[q.get('n')] = str(q['answer'].get('t') or '').strip()
        return out

    def filled(self, e):
        """body 把 [[n]] 換成正解；回傳段落清單。"""
        ans = self.answers(e)
        return [self.MARK.sub(lambda m: ans.get(int(m.group(1)), m.group(0)), p) for p in e.get('body') or [] if isinstance(p, str)]

    @staticmethod
    def first_sentence(paras):
        t = ' '.join(paras).strip()
        m = re.search(r'[.?!](\s|$)', t)
        return t[:m.end()].strip() if m else t

    @staticmethod
    def subject(e):
        for ln in e.get('head') or []:
            if isinstance(ln, str) and re.match(r'\s*subject\s*:', ln, re.I):
                return ln.split(':', 1)[1].strip()
        h = e.get('head')
        return str(h[0]).strip() if isinstance(h, list) and h and isinstance(h[0], str) else ''

    def describe(self, e):
        if not isinstance(e, dict):
            return ''
        return '%s｜%s' % (e.get('doc', ''), e.get('tag', ''))

    def make_ctx(self, items, data):
        idx = build_index(items)
        idx['first'], idx['subj'] = {}, {}
        for o in items:
            if not isinstance(o, dict) or not isinstance(o.get('body'), list):
                continue
            f = norm(self.first_sentence(self.filled(o)))
            if f:
                idx['first'].setdefault(f, set()).add(o.get('id'))
            s = norm(self.subject(o))
            if s:
                idx['subj'].setdefault(s, set()).add(o.get('id'))
        docs = data.get('_spec', {}).get('docs') if isinstance(data, dict) else None
        return {'domains': domains_of(data), 'idx': idx, 'docs': list(docs) if isinstance(docs, dict) and docs else list(self.DOCS)}

    def extra_detail(self, e):
        if isinstance(e, dict) and isinstance(e.get('questions'), list):
            ks = ['%s/%s' % (q.get('kind', ''), q.get('point', '')) for q in e['questions'] if isinstance(q, dict)]
            return ['     %s｜%s' % (e.get('doc', ''), '、'.join(ks))]
        return []

    def validate(self, e, ctx):
        er, wa = [], []
        if not isinstance(e, dict):
            return ['內容不是物件'], wa
        if 'skip' in e:
            return ['AI 回報寫不出這個題目，不應合併：%s' % e.get('skip')], wa
        m = ID_RE.match(str(e.get('id', '')))
        if not m:
            return ['id 格式必須是 d{1-7}-{3 位數}-{e|m|h}，例如 d1-002-m'], wa
        dom, suffix, me = 'd' + m.group(1), m.group(3), e['id']
        idx = ctx['idx']

        # 基本欄位
        if e.get('domain') != dom:
            er.append('domain 應為 %s（要等於 id 前段），目前是 %r' % (dom, e.get('domain')))
        scenes = ctx['domains'].get(dom, [])
        if e.get('scene') not in scenes:
            er.append('scene %r 不屬於 %s（可用：%s）' % (e.get('scene'), dom, '、'.join(scenes)))
        if e.get('biz') not in (None, '') and e.get('biz') not in ('hr', 'marketing', 'finance', 'manufacturing', 'it', 'general'):
            wa.append('biz 建議為 hr／marketing／finance／manufacturing／it／general，目前是 %r' % e.get('biz'))
        if e.get('doc') not in ctx['docs']:
            er.append('doc 必須是 %s，目前是 %r' % ('／'.join(ctx['docs']), e.get('doc')))
        if not str(e.get('tag') or '').strip():
            er.append('缺少 tag')
        check_level(e, suffix, er, wa)
        if e.get('voice') not in ('F', 'M'):
            er.append("voice 必須是 'F' 或 'M'，目前是 %r" % e.get('voice'))

        # 標頭、本文、翻譯
        head, body, zh = e.get('head'), e.get('body'), e.get('zh')
        if not isinstance(head, list) or any(not isinstance(x, str) for x in head):
            er.append('head 必須是字串陣列（可為空陣列）')
            head = []
        elif len(head) > 5:
            wa.append('head 有 %d 行（建議 0–5 行）' % len(head))
        if not isinstance(body, list) or any(not isinstance(x, str) or not x.strip() for x in body):
            er.append('body 必須是字串陣列（段落）')
            return er, wa
        if not 2 <= len(body) <= 4:
            er.append('body 必須 2–4 段（目前 %d 段）' % len(body))
        if not isinstance(zh, list) or len(zh) != len(body):
            er.append('zh 必須是與 body 同長的陣列（body %d 段，zh %s）' % (len(body), len(zh) if isinstance(zh, list) else '沒有'))

        # 空格標記
        marks = [int(x) for p in body for x in self.MARK.findall(p)]
        if marks != [1, 2, 3, 4]:
            er.append('[[1]]–[[4]] 必須在 body 內各出現一次且依閱讀順序（目前順序：%s）' % (marks or '沒有'))

        # 題目
        qs = e.get('questions')
        if not isinstance(qs, list) or len(qs) != 4 or any(not isinstance(q, dict) for q in qs):
            er.append('questions 必須剛好 4 題（目前 %s）' % (len(qs) if isinstance(qs, list) else '沒有'))
            return er, wa
        if [q.get('n') for q in qs] != [1, 2, 3, 4]:
            er.append('questions 的 n 必須依序是 1、2、3、4，目前是 %s' % [q.get('n') for q in qs])
        n_ins = sum(1 for q in qs if q.get('kind') == 'insert')
        if n_ins != 1:
            er.append('每篇必須剛好 1 題 insert（目前 %d 題）' % n_ins)
        kinds, pts, scopes = [], [], []
        for q in qs:
            n = q.get('n')
            kind, point = q.get('kind'), q.get('point')
            kinds.append(kind)
            pts.append(point)
            scopes.append(q.get('scope'))
            lab = '第 %s 題' % n
            if kind not in ('grammar', 'vocab', 'transition', 'insert'):
                er.append("%s kind 必須是 grammar／vocab／transition／insert，目前是 %r" % (lab, kind))
            if point not in self.POINTS:
                er.append('%s point 必須是 %s，目前是 %r' % (lab, '／'.join(self.POINTS), point))
            elif kind in ('grammar', 'vocab', 'transition', 'insert') and self.POINTS[point] != kind:
                er.append('%s point %s 屬於 %s，但 kind 填了 %s' % (lab, point, self.POINTS[point], kind))
            if q.get('scope') not in ('local', 'near', 'far'):
                wa.append("%s scope 應為 local／near／far，目前是 %r" % (lab, q.get('scope')))
            if not str(q.get('tag') or '').strip():
                wa.append('%s 缺少 tag' % lab)

            a = q.get('answer')
            at = ''
            if not isinstance(a, dict) or not str(a.get('t') or '').strip():
                er.append('%s answer.t 不可為空' % lab)
            else:
                at = a['t'].strip()
                if not str(a.get('why', '')).startswith('正解：'):
                    er.append('%s answer.why 必須以「正解：」開頭' % lab)
                if not str(a.get('zh') or '').strip():
                    wa.append('%s answer 缺少 zh' % lab)
                if kind != 'insert' and not str(a.get('pos') or '').strip():
                    wa.append('%s answer 缺少 pos' % lab)

            is_ins = kind == 'insert'
            want = 3 if is_ins else 7
            ds = q.get('distractors')
            if not isinstance(ds, list) or len(ds) != want:
                er.append('%s distractors 必須剛好 %d 個（目前 %s）' % (lab, want, len(ds) if isinstance(ds, list) else '沒有'))
                ds = ds if isinstance(ds, list) else []
            texts = [at.lower()] if at else []
            n_near = n_root = 0
            poss = set([a.get('pos')] if isinstance(a, dict) and a.get('pos') else [])
            traps = set()
            for i, d in enumerate(ds, 1):
                if not isinstance(d, dict):
                    er.append('%s 干擾項第 %d 個不是物件' % (lab, i))
                    continue
                need = ('t', 'zh', 'trap', 'why') if is_ins else ('t', 'zh', 'pos', 'trap', 'why')
                miss = [k for k in need if not str(d.get(k) or '').strip()]
                if miss:
                    er.append('%s 干擾項第 %d 個（%s）缺少：%s' % (lab, i, d.get('t', ''), ', '.join(miss)))
                if d.get('trap') and d.get('trap') not in self.TRAPS:
                    er.append('%s 干擾項第 %d 個 trap 不合法：%r' % (lab, i, d.get('trap')))
                elif is_ins and d.get('trap') and d['trap'] not in self.INSERT_TRAPS:
                    wa.append('%s 插入題干擾句第 %d 個 trap %r 不在插入題常用原因（%s）' % (lab, i, d['trap'], '／'.join(self.INSERT_TRAPS)))
                traps.add(d.get('trap'))
                if d.get('t'):
                    texts.append(str(d['t']).strip().lower())
                if not is_ins:
                    if not isinstance(d.get('near'), bool):
                        er.append('%s 干擾項第 %d 個 near 必須是 true/false' % (lab, i))
                    if d.get('fam') not in ('root', 'other'):
                        er.append("%s 干擾項第 %d 個 fam 必須是 'root' 或 'other'" % (lab, i))
                    n_near += 1 if d.get('near') is True else 0
                    n_root += 1 if d.get('fam') == 'root' else 0
                    poss.add(d.get('pos'))
            if len(set(texts)) != len(texts):
                er.append('%s 的選項（正解＋干擾項）裡有文字重複（忽略大小寫）' % lab)
            if not is_ins and ds:
                if n_near < 2:
                    er.append('%s near:true 至少要有 2 個（目前 %d 個）' % (lab, n_near))
                if point == 'wordform' and n_root < 3:
                    er.append("%s wordform 題 fam:'root' 至少要有 3 個（目前 %d 個）" % (lab, n_root))
                if kind == 'vocab' and len(poss - {None, ''}) > 1:
                    er.append('%s 單字題的正解與干擾項詞性必須一致（目前有 %s）' % (lab, '／'.join(sorted(poss - {None, ''}))))
            if is_ins and len(ds) == 3 and len(traps) < 2:
                wa.append('%s 插入題 3 個干擾句只用了 1 種 trap（建議至少 2 種）' % lab)

            cl = q.get('clue')
            if not isinstance(cl, dict) or not str(cl.get('text') or '').strip() or not isinstance(cl.get('steps'), list):
                er.append('%s 缺少 clue（需要 text 與 steps）' % lab)
            else:
                if len(cl['steps']) != 4 or any(not str(x or '').strip() for x in cl['steps']):
                    er.append('%s clue.steps 必須剛好 4 句' % lab)
                ct = cl['text']
                src = list(head) + list(body) + self.filled(e)
                if not any(ct in ln for ln in src):
                    er.append('%s clue.text 必須是 head 或 body 的原文片段：%r' % (lab, ct))

        # 填回答案後的檢查
        full = self.filled(e)
        if any('[[' in p for p in full):
            er.append('把正解填回後，全文仍殘留 [[ 標記')
        for q in qs:
            if q.get('kind') != 'insert':
                continue
            tok = '[[%s]]' % q.get('n')
            for pi, p in enumerate(body):
                i = p.find(tok)
                if i < 0:
                    continue
                pre = p[:i]
                if pre.strip() and not re.search(r'[.?!]["”’)]?\s+$', pre):
                    er.append('insert 空格 %s 必須在句首（前面要是句號／問號／驚嘆號，或段首）' % tok)
                if pi == 0 and not pre.strip():
                    er.append('insert 空格 %s 不可是全文第一句' % tok)

        # vocab
        vocab = e.get('vocab')
        if not isinstance(vocab, list) or not 3 <= len(vocab) <= 5:
            er.append('vocab 必須 3–5 個（目前 %s）' % (len(vocab) if isinstance(vocab, list) else '沒有'))
        if isinstance(vocab, list) and vocab:
            blob = norm(' '.join(head + full))
            check_vocab(e, blob, ctx, er, wa, lo=3, hi=5)

        # 警告
        lo, hi = self.WORDS[suffix]
        nw = n_words(' '.join(full))
        if not lo <= nw <= hi:
            wa.append('本文 %d 字，不在%s的範圍 %d–%d 字' % (nw, TIER_ZH[TIER[suffix]], lo, hi))
        if all(s == 'local' for s in scopes):
            wa.append('scope 全是 local（文章不合格，會變成 Part 5）')
        elif not any(s in ('near', 'far') for s in scopes):
            wa.append('沒有任何 near／far 題')
        if sum(1 for s in scopes if s in ('near', 'far')) < 2:
            wa.append('至少要有 2 題 scope 為 near 或 far')
        if not any(k in ('vocab', 'transition') for k in kinds):
            wa.append('沒有 vocab 或 transition 題')
        if not any(k == 'grammar' for k in kinds):
            wa.append('沒有文法題')
        for p in sorted({p for p in pts if p and pts.count(p) >= 3}):
            wa.append('同一個 point（%s）出現 %d 次' % (p, pts.count(p)))
        if e.get('say') and '[[' in str(e['say']):
            wa.append('say 含有 [[ 標記')
        tg = str(e.get('tag') or '').strip()
        if tg and others_of(idx['tag'], tg, me):
            wa.append('tag「%s」與其他題目相同：%s' % (tg, '、'.join(others_of(idx['tag'], tg, me))))
        s = norm(self.subject(e))
        if s:
            hit = sorted({o for k, v in idx['subj'].items() if similar(s, k) for o in v if o != me})
            if hit:
                wa.append('標頭主旨與其他題目相同或雷同：%s' % '、'.join(hit))
        f = norm(self.first_sentence(full))
        if f:
            hit = sorted({o for k, v in idx['first'].items() if similar(f, k) for o in v if o != me})
            if hit:
                wa.append('首句與其他題目相同或雷同：%s' % '、'.join(hit))
        if e.get('issues'):
            wa.append('備註：%s' % '；'.join(map(str, e['issues'])))
        return er, wa


# ───── part7 ─────

class Part7(IdProfile):
    """Part 7 閱讀理解：一題＝一個題組（1–3 份文件＋2–5 題）；每題 4 選項（1 正解＋3 干擾項）。"""
    name = 'part7'
    title = 'Part 7 閱讀'
    main_name = 'part7.json'
    backup_prefix = 'part7'
    FORMATS = {'single': (1, (2, 4)), 'double': (2, (5, 5)), 'triple': (3, (5, 5))}
    KINDS = ('email', 'letter', 'memo', 'notice', 'article', 'ad', 'review', 'webpage', 'form', 'invoice',
             'schedule', 'table', 'chat')
    QTYPES = ('purpose', 'detail', 'notTrue', 'inference', 'vocab', 'intent', 'insert')
    TRAPS = ('unmentioned', 'distort', 'opposite', 'partial', 'overreach', 'wrongdoc', 'commonmeaning',
             'nearmeaning', 'position')
    WORDS = {'single': {'e': (80, 150), 'm': (150, 250), 'h': (220, 350)},
             'double': {'e': (200, 300), 'm': (280, 420), 'h': (380, 520)},
             'triple': {'e': (300, 420), 'm': (400, 580), 'h': (550, 750)}}
    ONCE_PER_SET = ('vocab', 'notTrue', 'insert')
    WEEKDAYS = ('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday')
    MONTHS = ('january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october',
              'november', 'december')
    empty_hint = ('資料夾內沒有找到副檔。\n請把網頁「新增題目」產生的檔案（例如 p7_d1-002-m_x2.json）放進來，'
                  '再按「重新掃描」。')
    done_note = ('合併後重新整理網頁，題數就會更新。音檔請放進 exam/audio/p7/（{id}-d{k}.mp3，一份文件一檔，k＝文件序號從 1 起；'
                 'form／invoice／schedule／table 與 read:false 的文件不需要），再執行 scan_audio_更新音檔索引.py；沒有音檔時網頁會用機器發音。')

    def is_candidate(self, fname):
        return fname.lower().startswith('p7_')

    def is_auto(self, fname):
        return self.is_candidate(fname)

    # ── 文字來源 ──
    @staticmethod
    def doc_texts(d):
        """文件裡所有可被 evidence 引用的文字欄位（各自獨立，不相接）。"""
        out = []
        if not isinstance(d, dict):
            return out
        for k in ('head', 'body'):
            if isinstance(d.get(k), list):
                out += [t for t in d[k] if isinstance(t, str)]
        if isinstance(d.get('messages'), list):
            out += [m['t'] for m in d['messages'] if isinstance(m, dict) and isinstance(m.get('t'), str)]
        tb = d.get('table')
        if isinstance(tb, dict):
            out += [c for c in (tb.get('header') or []) if isinstance(c, str)]
            for r in tb.get('rows') or []:
                if isinstance(r, list):
                    out += [c for c in r if isinstance(c, str)]
        if isinstance(d.get('say'), str):
            out.append(d['say'])
        return out

    @staticmethod
    def doc_body_texts(d):
        """正文（不含 head）：body、messages、表格儲存格。"""
        out = []
        if isinstance(d.get('body'), list):
            out += [t for t in d['body'] if isinstance(t, str)]
        if isinstance(d.get('messages'), list):
            out += [m['t'] for m in d['messages'] if isinstance(m, dict) and isinstance(m.get('t'), str)]
        tb = d.get('table')
        if isinstance(tb, dict):
            out += [c for c in (tb.get('header') or []) if isinstance(c, str)]
            for r in tb.get('rows') or []:
                if isinstance(r, list):
                    out += [c for c in r if isinstance(c, str)]
        return out

    def count_words(self, e):
        n = 0
        for d in e.get('docs') or []:
            if isinstance(d, dict):
                n += sum(n_words(t) for t in self.doc_texts({k: v for k, v in d.items() if k != 'say'}))
        return n

    @staticmethod
    def fix_quote(s):
        return str(s).replace('\u2019', "'").replace('\u2018', "'").replace('\u201c', '"').replace('\u201d', '"')

    def first_sentence(self, e):
        docs = e.get('docs') or []
        if not docs or not isinstance(docs[0], dict):
            return ''
        d = docs[0]
        t = ' '.join(self.doc_body_texts(d))
        t = re.sub(r'\s*\[[1-4]\]\s*', ' ', t)
        for s in re.split(r'(?<=[.?!])\s+', t):
            if n_words(s) >= 5:
                return s.strip()
        return t[:80].strip()

    def head_of(self, e):
        docs = e.get('docs') or []
        if docs and isinstance(docs[0], dict) and isinstance(docs[0].get('head'), list):
            return ' / '.join(str(x) for x in docs[0]['head'])
        return ''

    def describe(self, e):
        return str(e.get('tag', '')) if isinstance(e, dict) else ''

    def make_ctx(self, items, data):
        idx = build_index(items)
        idx['first'] = {}
        idx['head'] = {}
        for o in items:
            if not isinstance(o, dict):
                continue
            f = norm(self.first_sentence(o))
            if f:
                idx['first'].setdefault(f, set()).add(o.get('id'))
            h = norm(self.head_of(o))
            if h:
                idx['head'].setdefault(h, set()).add(o.get('id'))
        spec = data.get('_spec') if isinstance(data, dict) and isinstance(data.get('_spec'), dict) else {}
        kinds = tuple(spec['kinds']) if isinstance(spec.get('kinds'), dict) and spec['kinds'] else self.KINDS
        qtypes = tuple(spec['qtypes']) if isinstance(spec.get('qtypes'), dict) and spec['qtypes'] else self.QTYPES
        traps = tuple(spec['traps']) if isinstance(spec.get('traps'), dict) and spec['traps'] else self.TRAPS
        return {'domains': domains_of(data), 'idx': idx, 'kinds': kinds, 'qtypes': qtypes, 'traps': traps}

    def extra_detail(self, e):
        if not isinstance(e, dict):
            return []
        docs = [d.get('kind', '?') for d in e.get('docs') or [] if isinstance(d, dict)]
        qs = [q.get('type', '?') for q in e.get('questions') or [] if isinstance(q, dict)]
        return ['     %s｜文件：%s｜題型：%s' % (e.get('format', ''), '＋'.join(docs), '、'.join(qs))]

    # ── 日期與星期 ──
    def check_dates(self, e, wa):
        text = ' '.join(t for d in e.get('docs') or [] for t in self.doc_texts(d))
        for q in e.get('questions') or []:
            if isinstance(q, dict):
                text += ' ' + str(q.get('stem') or '')
                for o in q.get('options') or []:
                    if isinstance(o, dict):
                        text += ' ' + str(o.get('t') or '')
        mon = '(' + '|'.join(m.capitalize() for m in self.MONTHS) + ')'
        wd = '(' + '|'.join(w.capitalize() for w in self.WEEKDAYS) + ')'
        pairs = []
        for m in re.finditer(wd + r',?\s+' + mon + r'\.?\s+(\d{1,2})\b', text):
            pairs.append((m.group(1), m.group(2), int(m.group(3))))
        for m in re.finditer(mon + r'\.?\s+(\d{1,2})(?:st|nd|rd|th)?\s*[,(]\s*' + wd + r'\b', text):
            pairs.append((m.group(3), m.group(1), int(m.group(2))))
        if not pairs:
            return
        years = None
        for w, mo, dd in pairs:
            ok = set()
            for y in range(2020, 2036):
                try:
                    if datetime(y, self.MONTHS.index(mo.lower()) + 1, dd).weekday() == self.WEEKDAYS.index(w.lower()):
                        ok.add(y)
                except ValueError:
                    pass
            if not ok:
                wa.append('星期與日期對不上：%s, %s %d（2020–2035 年都沒有這一天）' % (w, mo, dd))
                return
            years = ok if years is None else years & ok
            if not years:
                wa.append('文中的星期與日期無法落在同一年（請用程式驗算）：%s' % '；'.join(
                    '%s, %s %d' % p for p in pairs[:4]))
                return

    # ── 主驗證 ──
    def validate(self, e, ctx):
        er, wa = [], []
        if not isinstance(e, dict):
            return ['內容不是物件'], wa
        if 'skip' in e:
            return ['AI 回報寫不出這個題目，不應合併：%s' % e.get('skip')], wa
        m = ID_RE.match(str(e.get('id', '')))
        if not m:
            return ['id 格式必須是 d{1-7}-{3 位數}-{e|m|h}，例如 d1-002-m'], wa
        dom, suffix, me = 'd' + m.group(1), m.group(3), e['id']
        idx = ctx['idx']

        if e.get('domain') != dom:
            er.append('domain 應為 %s（要等於 id 前段），目前是 %r' % (dom, e.get('domain')))
        scenes = ctx['domains'].get(dom, [])
        if e.get('scene') not in scenes:
            er.append('scene %r 不屬於 %s（可用：%s）' % (e.get('scene'), dom, '、'.join(scenes)))
        if e.get('biz') not in (None, '') and e.get('biz') not in ('hr', 'marketing', 'finance', 'manufacturing', 'it', 'general'):
            wa.append('biz 建議為 hr／marketing／finance／manufacturing／it／general，目前是 %r' % e.get('biz'))
        if not str(e.get('tag') or '').strip():
            er.append('缺少 tag')
        check_level(e, suffix, er, wa)

        fmt = e.get('format')
        if fmt not in self.FORMATS:
            er.append("format 必須是 single／double／triple，目前是 %r" % fmt)
            return er, wa
        n_docs, (qlo, qhi) = self.FORMATS[fmt]

        # ── 文件 ──
        docs = e.get('docs')
        if not isinstance(docs, list) or len(docs) != n_docs:
            er.append('%s 的 docs 必須剛好 %d 份（目前 %s）' % (fmt, n_docs, len(docs) if isinstance(docs, list) else '沒有'))
            docs = docs if isinstance(docs, list) else []
        for i, d in enumerate(docs):
            p = '文件 %d' % (i + 1)
            if not isinstance(d, dict):
                er.append('%s 不是物件' % p)
                continue
            if d.get('kind') not in ctx['kinds']:
                er.append('%s kind %r 不在 _spec.kinds（%s）' % (p, d.get('kind'), '／'.join(ctx['kinds'])))
            if d.get('voice') not in ('F', 'M'):
                er.append("%s voice 必須是 'F' 或 'M'，目前是 %r" % (p, d.get('voice')))
            if not str(d.get('label') or '').strip():
                wa.append('%s 缺少 label（中文名稱）' % p)
            if d.get('read') is not None and not isinstance(d.get('read'), bool):
                er.append('%s read 必須是 true/false' % p)
            if isinstance(d.get('head'), list) and len(d['head']) > 5:
                wa.append('%s head 有 %d 行（建議 0–5 行）' % (p, len(d['head'])))
            if d.get('kind') == 'chat':
                ms, sp = d.get('messages'), d.get('speakers')
                if not isinstance(ms, list) or not ms:
                    er.append('%s（chat）必須有 messages' % p)
                    ms = []
                if not isinstance(sp, dict) or not sp:
                    er.append('%s（chat）必須有 speakers（姓名 → F/M）' % p)
                    sp = {}
                for k, g in sp.items():
                    if g not in ('F', 'M'):
                        er.append("%s speakers[%s] 必須是 'F' 或 'M'" % (p, k))
                for j, ms_ in enumerate(ms):
                    if not isinstance(ms_, dict) or not str(ms_.get('t') or '').strip() or not str(ms_.get('who') or '').strip():
                        er.append('%s messages[%d] 需要 who、time、t、zh' % (p, j))
                        continue
                    if ms_['who'] not in sp:
                        er.append('%s messages[%d] 的 who「%s」不在 speakers 內' % (p, j, ms_['who']))
                    for k in ('time', 'zh'):
                        if not str(ms_.get(k) or '').strip():
                            wa.append('%s messages[%d] 缺少 %s' % (p, j, k))
            else:
                b = d.get('body')
                if not isinstance(b, list) or not b or any(not isinstance(t, str) or not t.strip() for t in b):
                    er.append('%s 必須有 body（非空字串陣列）' % p)
                else:
                    z = d.get('zh')
                    if not isinstance(z, list) or len(z) != len(b):
                        er.append('%s 的 zh 必須與 body 同長（body %d 段，zh %s）' % (
                            p, len(b), len(z) if isinstance(z, list) else '沒有'))
            tb = d.get('table')
            if tb is not None:
                if not isinstance(tb, dict) or not isinstance(tb.get('header'), list) or not isinstance(tb.get('rows'), list):
                    er.append('%s table 必須是 {header:[…], rows:[[…]]}' % p)
                else:
                    w = len(tb['header'])
                    if any(not isinstance(r, list) or len(r) != w for r in tb['rows']):
                        er.append('%s table 的每一列長度必須等於 header（%d 欄）' % (p, w))

        # ── 題目 ──
        qs = e.get('questions')
        if not isinstance(qs, list) or not qlo <= len(qs) <= qhi:
            er.append('%s 的 questions 必須是 %s 題（目前 %s）' % (
                fmt, str(qlo) if qlo == qhi else '%d–%d' % (qlo, qhi), len(qs) if isinstance(qs, list) else '沒有'))
            qs = qs if isinstance(qs, list) else []
        for i, q in enumerate(qs, 1):
            if isinstance(q, dict) and q.get('n') != i:
                er.append('第 %d 題的 n 應為 %d（題號必須連號），目前是 %r' % (i, i, q.get('n')))
        type_n, n_int, n_longest, n_len_chk, n_detail = {}, 0, 0, 0, 0
        docs_ok = [d for d in docs if isinstance(d, dict)]
        all_text = [' '.join(self.doc_texts(d)) for d in docs]
        for i, q in enumerate(qs, 1):
            p = '第 %d 題' % i
            if not isinstance(q, dict):
                er.append('%s 不是物件' % p)
                continue
            qt = q.get('type')
            if qt not in ctx['qtypes']:
                er.append('%s type %r 不在 _spec.qtypes（%s）' % (p, qt, '／'.join(ctx['qtypes'])))
            type_n[qt] = type_n.get(qt, 0) + 1
            n_detail += 1 if qt == 'detail' else 0
            if not str(q.get('stem') or '').strip():
                er.append('%s 缺少 stem' % p)
            if not str(q.get('stem_zh') or '').strip():
                wa.append('%s 缺少 stem_zh' % p)
            src = q.get('src')
            src_ok = isinstance(src, list) and src and all(isinstance(s, int) and not isinstance(s, bool) and 0 <= s < len(docs) for s in src)
            if not src_ok:
                er.append('%s src 必須是合法的文件索引陣列（0–%d）' % (p, max(len(docs) - 1, 0)))
                src = []
            integ = len(src) >= 2
            n_int += 1 if integ else 0
            if integ and fmt == 'single':
                er.append('%s 單篇組不可能有整合題（src 長度 ≥ 2）' % p)

            # 選項
            ops = q.get('options')
            oks = []
            if not isinstance(ops, list) or len(ops) != 4:
                er.append('%s options 必須剛好 4 個（目前 %s）' % (p, len(ops) if isinstance(ops, list) else '沒有'))
                ops = []
            else:
                texts = []
                for j, o in enumerate(ops, 1):
                    if not isinstance(o, dict) or not str(o.get('t') or '').strip() or not isinstance(o.get('ok'), bool):
                        er.append('%s 選項 %d 格式不對（需要 t 與 ok:true/false）' % (p, j))
                        continue
                    texts.append(o['t'].strip().lower())
                    if not str(o.get('zh') or '').strip():
                        wa.append('%s 選項 %d 缺少 zh' % (p, j))
                    if not str(o.get('why') or '').strip():
                        er.append('%s 選項 %d 缺少 why' % (p, j))
                    if o['ok']:
                        oks.append(o)
                        if not str(o.get('why', '')).startswith('正解：'):
                            er.append('%s 正解的 why 必須以「正解：」開頭' % p)
                    elif o.get('trap') not in ctx['traps']:
                        er.append('%s 選項 %d（%s）trap 不合法：%r（可用：%s）' % (p, j, o['t'], o.get('trap'), '／'.join(ctx['traps'])))
                if len(oks) != 1:
                    er.append('%s 必須剛好 1 個 ok:true（目前 %d 個）' % (p, len(oks)))
                if len(set(texts)) != len(texts):
                    er.append('%s 選項文字有重複' % p)
                lens = [len(str(o.get('t') or '')) for o in ops if isinstance(o, dict)]
                if qt not in ('insert',) and lens and min(lens) > 0 and max(lens) > 2 * min(lens) and max(lens) > 12:
                    wa.append('%s 選項長度差超過 2 倍（%d–%d 字元）' % (p, min(lens), max(lens)))
                if qt not in ('insert', 'vocab') and len(oks) == 1 and lens:
                    n_len_chk += 1
                    if len(str(oks[0].get('t') or '')) == max(lens) and lens.count(max(lens)) == 1:
                        n_longest += 1
                if qt == 'insert':
                    if [str(o.get('t')) for o in ops if isinstance(o, dict)] != ['[1]', '[2]', '[3]', '[4]']:
                        er.append('%s（insert）options 的 t 必須依序是 [1]、[2]、[3]、[4]' % p)
                if qt == 'vocab' and not any(isinstance(o, dict) and o.get('trap') == 'commonmeaning' for o in ops):
                    er.append('%s（vocab）至少要有 1 個 trap:commonmeaning 的干擾項' % p)
                # 正解疑似照抄原文
                if qt not in ('insert',) and len(oks) == 1:
                    w = norm(oks[0]['t']).split()
                    if len(w) >= 6:
                        grams = {' '.join(w[a:a + 6]) for a in range(len(w) - 5)}
                        for dt in all_text:
                            nd = norm(dt)
                            if any(g in nd for g in grams):
                                wa.append('%s 正解與原文有連續 6 個以上相同單字（疑似照抄，請改成同義轉述）' % p)
                                break

            # evidence
            ev = q.get('evidence')
            if not isinstance(ev, list) or not ev:
                er.append('%s evidence 至少 1 筆' % p)
                ev = []
            ev_docs = set()
            for j, x in enumerate(ev, 1):
                if not isinstance(x, dict) or not isinstance(x.get('doc'), int) or isinstance(x.get('doc'), bool) \
                        or not isinstance(x.get('quote'), str) or not x['quote'].strip():
                    er.append('%s evidence 第 %d 筆需要 doc（整數）與 quote' % (p, j))
                    continue
                if not 0 <= x['doc'] < len(docs) or not isinstance(docs[x['doc']], dict):
                    er.append('%s evidence 第 %d 筆的 doc 索引 %d 不存在' % (p, j, x['doc']))
                    continue
                if src and x['doc'] not in src:
                    er.append('%s evidence 第 %d 筆的 doc %d 不在 src %s 內' % (p, j, x['doc'], src))
                ev_docs.add(x['doc'])
                if not any(x['quote'] in t for t in self.doc_texts(docs[x['doc']])):
                    er.append('%s evidence 第 %d 筆的 quote 沒有逐字出現在文件 %d：%r' % (p, j, x['doc'] + 1, x['quote'][:40]))
            if integ and (len(ev) < 2 or len(ev_docs) < 2):
                er.append('%s 是整合題，evidence 需要 ≥ 2 筆且來自不同文件（目前 %d 筆、%d 份文件）' % (p, len(ev), len(ev_docs)))
            if integ and ops and not any(isinstance(o, dict) and o.get('trap') in ('partial', 'wrongdoc') for o in ops):
                wa.append('%s 整合題建議至少 1 個干擾項標 partial 或 wrongdoc（只看單一文件會選的答案）' % p)
            if qt == 'notTrue' and len(ev) < 3:
                wa.append('%s（notTrue）建議列出 3 個有被提到的選項的證據（目前 %d 筆）' % (p, len(ev)))

            # clue
            cl = q.get('clue')
            if not isinstance(cl, dict) or not isinstance(cl.get('steps'), list):
                er.append('%s 缺少 clue（需要 text 與 steps）' % p)
            else:
                if len(cl['steps']) != 4 or any(not str(s or '').strip() for s in cl['steps']):
                    er.append('%s clue.steps 必須剛好 4 句' % p)
                ct = str(cl.get('text') or '').strip()
                if not ct or not any(ct in t for t in all_text):
                    er.append('%s clue.text 必須是任一文件的原文片段：%r' % (p, ct[:40]))

            # 各題型
            tg = q.get('target')
            if qt == 'vocab':
                if not isinstance(tg, dict) or not isinstance(tg.get('doc'), int) or not str(tg.get('word') or '').strip():
                    er.append('%s（vocab）需要 target:{doc, word}' % p)
                elif not 0 <= tg['doc'] < len(docs) or not isinstance(docs[tg['doc']], dict):
                    er.append('%s（vocab）target.doc 索引不存在' % p)
                else:
                    body = ' '.join(self.doc_body_texts(docs[tg['doc']]))
                    cnt = len(re.findall(r'(?<![A-Za-z])' + re.escape(tg['word']) + r'(?![A-Za-z])', body, re.I))
                    if cnt != 1:
                        er.append('%s（vocab）目標字「%s」在文件 %d 正文中必須恰好出現 1 次（目前 %d 次）' % (p, tg['word'], tg['doc'] + 1, cnt))
                    if src and tg['doc'] not in src:
                        er.append('%s（vocab）target.doc 不在 src 內' % p)
            elif qt == 'intent':
                if not isinstance(tg, dict) or not isinstance(tg.get('doc'), int) or not isinstance(tg.get('msg'), int):
                    er.append('%s（intent）需要 target:{doc, msg}' % p)
                elif not 0 <= tg['doc'] < len(docs) or not isinstance(docs[tg['doc']], dict):
                    er.append('%s（intent）target.doc 索引不存在' % p)
                elif docs[tg['doc']].get('kind') != 'chat':
                    er.append('%s（intent）只能用在 kind 為 chat 的文件' % p)
                else:
                    msgs = docs[tg['doc']].get('messages') or []
                    if not 0 <= tg['msg'] < len(msgs) or not isinstance(msgs[tg['msg']], dict):
                        er.append('%s（intent）target.msg 索引 %d 不存在' % (p, tg['msg']))
                    else:
                        mm = msgs[tg['msg']]
                        stem = self.fix_quote(q.get('stem') or '')
                        quoted = re.findall(r'"(.+?)"', stem)
                        mt = self.fix_quote(mm.get('t') or '')
                        if not quoted:
                            er.append('%s（intent）題幹必須包含引號內的原句' % p)
                        elif not any(x.strip(' .,!?') in mt for x in quoted):
                            er.append('%s（intent）題幹的引號句與 target.msg 的訊息不一致：%r' % (p, quoted[0][:40]))
                        if str(mm.get('time') or '').strip() and str(mm['time']).strip() not in str(q.get('stem') or ''):
                            er.append('%s（intent）題幹必須包含該則訊息的時間 %s' % (p, mm['time']))
            elif qt == 'insert':
                if not isinstance(tg, dict) or not isinstance(tg.get('doc'), int) or not str(tg.get('sentence') or '').strip():
                    er.append('%s（insert）需要 target:{doc, sentence}' % p)
                elif not 0 <= tg['doc'] < len(docs) or not isinstance(docs[tg['doc']], dict):
                    er.append('%s（insert）target.doc 索引不存在' % p)
                else:
                    dd = docs[tg['doc']]
                    if dd.get('kind') == 'chat':
                        er.append('%s（insert）文件必須是散文（不可為 chat）' % p)
                    body = ' '.join(t for t in (dd.get('body') or []) if isinstance(t, str))
                    for mk in '1234':
                        c = body.count('[%s]' % mk)
                        if c != 1:
                            er.append('%s（insert）文件 %d 的 body 中 [%s] 必須恰好出現 1 次（目前 %d 次）' % (p, tg['doc'] + 1, mk, c))
                    nsent = len([s for s in re.split(r'(?<=[.?!])\s+', re.sub(r'\[[1-4]\]', '', body)) if n_words(s) >= 3])
                    if nsent < 4:
                        wa.append('%s（insert）文件只有 %d 句（建議 ≥ 4 句散文）' % (p, nsent))
                    if not str(tg.get('sentence_zh') or '').strip():
                        wa.append('%s（insert）缺少 target.sentence_zh' % p)
                    if src and tg['doc'] not in src:
                        er.append('%s（insert）target.doc 不在 src 內' % p)

        # ── 組內規則 ──
        for t in self.ONCE_PER_SET:
            if type_n.get(t, 0) > 1:
                er.append('每組 %s 題最多 1 題（目前 %d 題）' % (t, type_n[t]))
        if fmt in ('double', 'triple'):
            if n_int < 2:
                er.append('%s 至少要有 2 題整合題（src 長度 ≥ 2），目前 %d 題' % ('雙篇' if fmt == 'double' else '三篇', n_int))
            if qs and n_int == len(qs):
                wa.append('全部題目都是整合題（建議也放 1–2 題單文件題）')
            if fmt == 'triple' and not any(isinstance(q, dict) and isinstance(q.get('src'), list) and len(q['src']) >= 2
                                           and len(set(x.get('doc') for x in q.get('evidence') or [] if isinstance(x, dict))) >= 2
                                           for q in qs):
                wa.append('三篇建議至少 1 題用到 2 份以上文件的資訊並比對')
        if fmt == 'single' and qs and not n_detail:
            wa.append('單篇組沒有 detail（細節題）')
        if n_len_chk >= 3 and n_longest / float(n_len_chk) >= 0.6:
            wa.append('正解是最長選項的題目有 %d / %d 題（容易被猜中，請調整選項長度）' % (n_longest, n_len_chk))

        # ── vocab（單字表） ──
        blob = norm(' '.join(' '.join(self.doc_texts(d)) for d in docs_ok))
        check_vocab(e, blob, ctx, er, wa, lo=3, hi=6)

        # ── 字數 ──
        nw = self.count_words(e)
        lo, hi = self.WORDS[fmt][suffix]
        if not lo <= nw <= hi:
            wa.append('字數 %d，不在%s%s的範圍 %d–%d 字' % (nw, TIER_ZH[TIER[suffix]], {'single': '單篇', 'double': '雙篇', 'triple': '三篇'}[fmt], lo, hi))

        # ── 日期與重複 ──
        self.check_dates(e, wa)
        tg_ = str(e.get('tag') or '').strip()
        if tg_ and others_of(idx['tag'], tg_, me):
            wa.append('tag「%s」與其他題目相同：%s' % (tg_, '、'.join(others_of(idx['tag'], tg_, me))))
        h = norm(self.head_of(e))
        if h:
            hit = sorted({o for k, v in idx['head'].items() if similar(h, k) for o in v if o != me})
            if hit:
                wa.append('文件標頭與其他題目相同或雷同：%s' % '、'.join(hit))
        f = norm(self.first_sentence(e))
        if f:
            hit = sorted({o for k, v in idx['first'].items() if similar(f, k) for o in v if o != me})
            if hit:
                wa.append('首句與其他題目相同或雷同：%s' % '、'.join(hit))
        if e.get('issues'):
            wa.append('備註：%s' % '；'.join(map(str, e['issues'])))
        return er, wa


# ───── quiz（AI 補寫的綜合測驗選擇題；主檔 quiz_items.json，與 daily.json 分開）─────

_QUIZ_ART = {'sig': None, 'arts': {}}


def quiz_articles():
    """daily.json 的文章 id（w1d1）→ 該篇詳解字（_nz 後）。找不到 daily.json 回傳 {}；依檔案修改時間快取。"""
    p = os.path.join(BASE, 'daily.json')
    try:
        sig = (os.path.getmtime(p), os.path.getsize(p))
    except OSError:
        return {}
    if _QUIZ_ART['sig'] == sig:
        return _QUIZ_ART['arts']
    arts = {}
    try:
        data, err = read_json(p)
        items, _ = split_main(data) if not err else (None, err)
        for x in items or []:
            if isinstance(x, dict) and isinstance(x.get('week'), int) and isinstance(x.get('day'), int):   # 字庫（library，w0d1）也收：它的 extra_vocab 就是通用詳解字
                arts[did(x['week'], x['day'])] = {_nz(ev.get('text')) for ev in (x.get('extra_vocab') or [])
                                                          if isinstance(ev, dict) and ev.get('text')}
    except Exception:
        arts = {}
    _QUIZ_ART['sig'], _QUIZ_ART['arts'] = sig, arts
    return arts


class Quiz(IdProfile):
    name = 'quiz'
    title = '綜合測驗題'
    main_name = 'quiz_items.json'
    backup_prefix = 'quiz'
    compact = True
    KINDS = ('文法', '片語句型', '句型', '重點')
    SRCS = ('grammar_note', 'pattern', 'sentence', 'note')
    ID_OK = re.compile(r'^[A-Za-z0-9][A-Za-z0-9_.\-]*$')
    A_OK = re.compile(r'^w(\d+)d(\d+)(?:-(\d+))?$')
    FIELDS = ('id', 'a', 'w', 'src', 'kind', 'stem', 'opts', 'ans', 'why', 'cov', 'retired')
    COV_OK = re.compile(r'^(col|cf|sim|sn|pos|gn|pat|der|note|deep):\S.*$')
    empty_hint = ('資料夾內沒有找到副檔。\n請把 AI 回傳的 JSON 存成 w1d1_quiz.json 這類檔名（結尾是 _quiz.json；瀏覽器重複下載加的 (1)、(2) 也可以），'
                  '放在這個資料夾後按「重新掃描」。')
    done_note = '重新整理網頁，新題目就會進題池。之後要改同一題，請用同一個 id 覆蓋（作答紀錄以 id 為鍵）。'

    def is_candidate(self, fname):
        return bool(QUIZ_RE.search(fname))

    def is_auto(self, fname):
        return self.is_candidate(fname)

    def get_entries(self, data):
        if isinstance(data, dict) and isinstance(data.get('quiz_items'), list):
            a = str(data.get('a') or '').strip().lower()
            out = []
            for it in data['quiz_items']:
                if isinstance(it, dict) and a and not it.get('a'):
                    it = dict(it, a=a)
                out.append(it)
            return out, None
        return IdProfile.get_entries(self, data)

    def label_of(self, e):
        return str(e.get('id') or '（無 id）') if isinstance(e, dict) else '（內容不是物件）'

    def key_sort(self, k):
        return str(k)

    @staticmethod
    def _a_sort(a):
        m = Quiz.A_OK.match(str(a or ''))
        return (int(m.group(1)), int(m.group(2)) + (7 + int(m.group(3)) - int(m.group(2)) if m.group(3) else 0)) if m else (999, 0)

    def sort_items(self, items):
        items.sort(key=lambda x: (self._a_sort(x.get('a')) if isinstance(x, dict) else (999, 0), str(x.get('id')) if isinstance(x, dict) else ''))

    def describe(self, e):
        return '%s／%s' % (e.get('w', ''), e.get('kind', '')) if isinstance(e, dict) else ''

    def make_ctx(self, items, data):
        return {'arts': quiz_articles(), 'ids': {x.get('id'): x for x in items if isinstance(x, dict)}}

    @staticmethod
    def ans_list(ans):
        """ans → 正解位置清單；格式不對回傳 None。陣列只接受 2 個以上（單選請寫整數）。"""
        xs = ans if isinstance(ans, list) else [ans]
        if not all(isinstance(i, int) and not isinstance(i, bool) for i in xs):
            return None
        if isinstance(ans, list) and (len(xs) < 2 or len(set(xs)) != len(xs)):
            return None
        return xs

    def ans_texts(self, e):
        """這題的正解文字；資料不完整回傳 None。"""
        opts, idx = e.get('opts'), self.ans_list(e.get('ans'))
        if not isinstance(opts, list) or idx is None or not all(0 <= i < len(opts) for i in idx):
            return None
        return [str(opts[i]) for i in idx]

    def validate(self, e, ctx):
        er, wa = [], []
        if not isinstance(e, dict):
            return ['內容不是物件'], wa
        s = lambda k: e.get(k).strip() if isinstance(e.get(k), str) else ''
        qid = s('id')
        if not qid:
            er.append('缺少 id')
        elif not self.ID_OK.match(qid):
            er.append('id 只能用英數字與 - _ .（不能有空白、| 或中文）：%r' % qid)
        a = s('a')
        arts = ctx.get('arts') or {}
        if not self.A_OK.match(a):
            er.append('a（文章代號）必須像 w1d1：%r' % e.get('a'))
        elif arts and a not in arts:
            er.append('daily.json 裡找不到文章 %s' % a)
        elif not arts:
            wa.append('找不到 daily.json（或裡面沒有文章），無法確認 a=%s 是否存在' % a)
        w = s('w')
        if not w:
            er.append('缺少 w（對應的詳解字）')
        elif arts.get(a) is not None and _nz(w) not in arts[a]:
            wa.append('w「%s」不在 %s 的詳解字裡（網頁會把這題當成不屬於文章單字）' % (w[:40], a))
        if not s('kind'):
            er.append('缺少 kind（題型標籤）')
        elif s('kind') not in self.KINDS:
            wa.append('kind「%s」不是慣用的 %s' % (s('kind'), '／'.join(self.KINDS)))
        if 'src' not in e:
            wa.append('沒有 src（來源欄位：%s），「已出過題」的統計會對不上' % '／'.join(self.SRCS))
        elif e.get('src') not in self.SRCS:
            wa.append('src「%s」不是 %s' % (e.get('src'), '／'.join(self.SRCS)))
        if not s('stem'):
            er.append('題幹（stem）是空的')
        opts = e.get('opts')
        if not isinstance(opts, list) or not all(isinstance(o, str) and o.strip() for o in opts):
            er.append('opts 必須是字串陣列，且每個選項不能是空的')
        else:
            if not 3 <= len(opts) <= 4:
                er.append('opts 要 3～4 個選項（目前 %d 個）' % len(opts))
            elif len(opts) == 3:
                wa.append('只有 3 個選項（一般是 4 個）')
            if len({_nz(o) for o in opts}) != len(opts):
                er.append('選項有重複（忽略大小寫與空白後相同）')
        ans = e.get('ans')   # 單選＝整數；複選＝整數陣列（2 個以上、不重複、至少留一個錯的選項）
        idx = self.ans_list(ans)
        if idx is None:
            er.append('ans 必須是整數（單選），或 2 個以上不重複整數的陣列（複選）；位置從 0 算：%r' % (ans,))
        elif isinstance(opts, list):
            if not all(0 <= i < len(opts) for i in idx):
                er.append('ans=%r 超出選項範圍（0～%d）' % (ans, len(opts) - 1))
            elif len(idx) > 1 and len(idx) >= len(opts):
                er.append('複選題至少要留 1 個錯的選項（目前全部都是正解）')
            elif len(idx) > 1:
                wa.append('複選題（正解 %d 個）：請確認每個正解都明確成立' % len(idx))
        if not s('why'):
            wa.append('沒有 why（解析是空的）')
        cov = e.get('cov')
        if cov is None:
            wa.append('沒有 cov（考點標記）：網頁的「尚未出題」統計會把這題當成「無法判斷」')
        elif not isinstance(cov, list) or not cov:
            er.append('cov 必須是考點 ID 的陣列（至少 1 個）：%r' % (cov,))
        else:
            bad = [c for c in cov if not isinstance(c, str) or not self.COV_OK.match(c.strip())]
            if bad:
                er.append('cov 的考點 ID 格式要像 col:make a bid（類型：col／cf／sim／sn／pos／gn／pat／der／note／deep）：%s' % '、'.join(repr(c) for c in bad[:3]))
            elif len({c.strip() for c in cov}) != len(cov):
                er.append('cov 有重複的考點 ID')
        if 'retired' in e and not isinstance(e.get('retired'), bool):
            er.append('retired 必須是 true 或 false：%r' % (e.get('retired'),))
        old = ctx.get('ids', {}).get(qid)
        if old and _nz(old.get('w')) != _nz(w):
            wa.append('id「%s」已存在而且對應不同的字（舊：%s）；合併會覆蓋它' % (qid, old.get('w')))
        elif old and not e.get('retired'):
            before, after = self.ans_texts(old), self.ans_texts(e)
            if before and after and {_nz(t) for t in before} != {_nz(t) for t in after}:
                wa.append('id「%s」的正解改變了（舊：%s → 新：%s）：作答紀錄以 id 為鍵，建議改用新 id，並把舊題加上 retired:true' % (qid, ' / '.join(before)[:60], ' / '.join(after)[:60]))
        extra = [k for k in e if k not in self.FIELDS]
        if extra:
            wa.append('含多的欄位（網頁不使用）：%s' % '、'.join(extra))
        return er, wa

    def finalize(self, e, old):
        clean = {k: e[k] for k in self.FIELDS if k in e}
        clean.update({k: v for k, v in e.items() if k not in clean})
        for k in ('id', 'a', 'w', 'src', 'kind', 'stem', 'why'):
            if isinstance(clean.get(k), str):
                clean[k] = clean[k].strip()
        clean['opts'] = [str(o).strip() for o in clean.get('opts', [])]
        if isinstance(clean.get('cov'), list):
            clean['cov'] = [c.strip() for c in clean['cov'] if isinstance(c, str)]
        if clean.get('retired') is False:
            clean.pop('retired', None)   # false 等於沒有，不寫進檔案
        e.clear()
        e.update(clean)


# quiz_items.json 的 _spec（第一次建立時寫入；給 AI 看的欄位說明。舊檔想更新，把這一段貼到檔案最上面的 _spec 即可）
QUIZ_SPEC = {
    'purpose': 'TOEIC Daily Coach 綜合測驗／單字小測驗：AI 補寫的選擇題。由 json_merge_合併JSON.py（綜合測驗題）合併 w1d1_quiz.json 產生，網頁開啟時讀取。這個檔案裡的題一律是「AI 題」；電腦題由程式自動產生，深入詳解題在 word_deep.json。題目來源由網頁載入時標記，檔案裡不放來源欄位。',
    'fields': {
        'id': '題目 id（作答紀錄以它為鍵，有效的舊題不可隨意改）。格式：文章-字-碼-編號，例如 w1d1-attendance-g-1；碼 g／p／s／n 對應 src',
        'a': '詳解所在的文章，例如 w1d1；TSL 字庫的字用 w0d1',
        'w': '詳解字（和詳解的 text 完全一致）',
        'src': '這題考詳解的哪一段：grammar_note／pattern／sentence／note（不是題目來源）',
        'kind': '題型標籤：文法／片語句型／句型／重點',
        'stem': '題幹（要考的地方用 ______ 挖空）',
        'opts': '3~4 個選項',
        'ans': '正解在 opts 的位置（從 0 算）；單選＝整數，複選＝2 個以上的整數陣列（至少留 1 個錯的選項）',
        'why': '繁體中文解析，說明規則與其他選項為什麼錯',
        'cov': '這題實際考到的詳解考點 ID 陣列。ID 由網頁從詳解產生（col／cf／sim／sn／pos／gn／pat／der／note／deep，格式「類型:鍵」），AI 只能從提示詞的考點清單原樣複製，不可自創。沒有 cov 的舊題，網頁顯示「無法判斷」',
        'retired': '淘汰舊題時加 true（原樣抄回舊題再加）：網頁不再出這題，作答紀錄保留',
    },
    'rules': [
        '只出正解明確、沒有爭議的題（預設單選；兩個以上都明確正確且值得一起學才出複選）；有爭議的放 skipped，不合併',
        '舊題只有文字潤飾、答案與考點不變 → 沿用原 id；正確答案或考點實質改變 → 新 id，舊題標 retired',
        '不使用 lv 或難度欄位',
    ],
}


class Explain(Quiz):
    """綜合測驗解說：w1d1_explain.json {"explains":[{"id":題目key,"explain":…}]} → quiz_explain.json（同 id 覆蓋）。"""
    name = 'explain'
    title = '綜合測驗解說'
    main_name = 'quiz_explain.json'
    backup_prefix = 'explain'
    empty_hint = '請把 AI 回傳的 JSON 存成 w1d1_explain.json（結尾是 _explain.json），放在這個資料夾後按「重新掃描」。'
    done_note = '重新整理網頁，下次答完這些題就會看到解說。'

    def is_candidate(self, fname):
        return bool(EXPLAIN_RE.search(fname)) and fname.lower() != self.main_name

    def get_entries(self, data):
        if isinstance(data, dict) and isinstance(data.get('explains'), list):
            return data['explains'], None
        return IdProfile.get_entries(self, data)

    def sort_items(self, items):
        items.sort(key=lambda x: str(x.get('id')))

    def describe(self, e):
        return str(e.get('explain', ''))[:30] if isinstance(e, dict) else ''

    def make_ctx(self, items, data):
        return {}

    def validate(self, e, ctx):
        ok = isinstance(e, dict) and all(isinstance(e.get(k), str) and e[k].strip() for k in ('id', 'explain'))
        return ([] if ok else ['需要非空白的 id 和 explain']), []

    def finalize(self, e, old):
        clean = {'id': e['id'], 'explain': e['explain'].strip()}
        e.clear()
        e.update(clean)


# ───── vtags（單字分類；主檔 vocab_tags.json，與 daily.json 分開，多個網站共用）─────
# 副檔：網頁「🏷 單字分類」產生的提示詞，AI 回傳的 JSON 存成 vt20260101-1530_tags.json（結尾是 _tags.json）：
#   {"words": {"negotiate": {"topic":"BO","ctx":["biz","work"],"cross":["FL"],"reg":"neutral","cefr":"B2","why":"…","review":false}, …}}
# 主檔格式：{"_spec": {topics, ctx, reg, rules, …}, "items": [{"word":"negotiate","topic":"BO", …}]}；以 word（小寫）為鍵，同字覆蓋。
# 代碼表與規則以主檔的 _spec 為準；主檔沒有 _spec 時用下面這份預設（與 vocab_tags.json 出廠的 _spec 相同）。

VT_DEFAULT_SPEC = json.loads(r'''{
  "version": 1,
  "purpose": "單字分類資料庫（多個網站共用，例如 TOEIC Daily、Small Talk）。主題、情境、語域的代碼表與判斷規則都在這裡；網頁「🏷 單字分類」用它產生給 AI 的提示詞，json_merge_合併JSON.py「單字分類」用它驗證 AI 的回傳。要新增情境或調整規則，改這裡即可，不必動程式。",
  "item_fields": {
    "word": "單字或片語（小寫，與詳解的 text 一致）",
    "topic": "主題代碼，單選必填（見 topics）",
    "ctx": "使用情境代碼陣列，0–3 個（見 ctx）",
    "cross": "跨領域，topic 代碼陣列，0–3 個，不可等於 topic",
    "reg": "語域代碼，必填（見 reg）",
    "cefr": "A1／A2／A2+／B1／B1+／B2／B2+／C1／C2，或 null（待確認；不可猜）",
    "why": "一句繁中判斷依據",
    "uk": "（選填）英式用法：true＝整個字都是英式；陣列＝只有這幾個意思是英式（寫詳解裡那個意思的 zh）；false＝不是英式。沒有這個欄位＝依詳解有沒有寫「英式」自動判斷",
    "review": "true＝待確認（模糊、多義或資訊不足），網頁會列在「待確認」"
  },
  "topics": {
    "BW": {
      "zh": "商業與職場",
      "en": "Business & Workplace",
      "rule": "人與辦公室：雇用、離職、升遷、薪資福利、培訓、求職面試、職稱、辦公室日常與設備、會議與職場溝通（郵件、公告、備忘錄）"
    },
    "FL": {
      "zh": "財務與法律",
      "en": "Finance & Legal",
      "rule": "錢與法：預算、帳務、發票、帳單、銀行、貸款、投資、稅、保險給付；合約條款、授權、違約、法規、訴訟、稽核、房產租賃的合約面"
    },
    "BO": {
      "zh": "商業營運",
      "en": "Business Operations",
      "rule": "產品與生產銷售：採購、供應鏈、庫存、製造與品管、物流運送、行銷廣告、銷售、客服、退換貨、零售與電商、展覽活動"
    },
    "TT": {
      "zh": "交通與旅遊",
      "en": "Travel & Transportation",
      "rule": "交通工具、機場與航班、訂房住宿、行程、觀光、租車、交通異動、出差旅行（餐廳與飲食不在這裡，歸 DC）"
    },
    "DC": {
      "zh": "生活與消費",
      "en": "Daily Life & Consumer",
      "rule": "日常生活：飲食與餐廳、購物、家居用品、服飾、日常活動、生活服務、一般消費者的角度"
    },
    "CE": {
      "zh": "建築與環境",
      "en": "Construction & Environment",
      "rule": "建築、施工、維修、設施與空間、能源、污染與環保、氣候與天氣（房地產買賣租賃的合約面歸 FL）"
    },
    "TC": {
      "zh": "科技與資訊",
      "en": "Technology & Communication",
      "rule": "電腦軟硬體、網路、通訊設備、資料與系統、電子產品、數位工具"
    },
    "HM": {
      "zh": "健康與醫療",
      "en": "Health & Medical",
      "rule": "疾病、症狀、醫療、藥物、保健、健檢、醫療照護（保險金額與理賠的財務面歸 FL）"
    },
    "EC": {
      "zh": "教育與文化",
      "en": "Education & Culture",
      "rule": "學校、課程、學習與研究、考試、圖書館、文化、歷史、宗教、藝術與文物"
    },
    "SP": {
      "zh": "社會與公共服務",
      "en": "Society & Public Services",
      "rule": "政府機關的服務、公用事業、警消、郵政、社區、慈善與公益、公共設施、社會議題"
    },
    "GP": {
      "zh": "地理與地名",
      "en": "Geography & Places",
      "rule": "國家、城市、地區名稱、地形、方位、地理概念"
    },
    "PI": {
      "zh": "政治與國際關係",
      "en": "Politics & International Relations",
      "rule": "政府與政策、選舉、外交、國際組織、國際貿易政策"
    },
    "MD": {
      "zh": "軍事與國防",
      "en": "Military & Defense",
      "rule": "軍隊、武器、戰爭、國防、軍事行動"
    },
    "AF": {
      "zh": "農業與畜牧",
      "en": "Agriculture & Farming",
      "rule": "農作物、耕作、畜牧、漁業、農產品的生產"
    },
    "AE": {
      "zh": "動植物與生態",
      "en": "Animals, Plants & Ecology",
      "rule": "動物、植物、生態系、自然保育、野生生物（農場的畜養與農作歸 AF）"
    },
    "ER": {
      "zh": "情緒與人際關係",
      "en": "Emotions & Relationships",
      "rule": "情緒與感受、家人朋友同事等關係、社交互動、人與人之間的往來"
    },
    "PB": {
      "zh": "個人特質與行為",
      "en": "Personality & Behavior",
      "rule": "性格、態度、習慣、品行、能力與行為方式的描述（偏「人是什麼樣」；偏「感受」歸 ER）"
    },
    "TQ": {
      "zh": "時間、數量與測量",
      "en": "Time, Quantity & Measurement",
      "rule": "日期與時間、頻率、數量詞、單位、尺寸與重量等度量（金額與財務面歸 FL）"
    },
    "SC": {
      "zh": "運動與競賽",
      "en": "Sports & Competition",
      "rule": "運動項目、比賽、健身、競爭與勝負"
    },
    "EP": {
      "zh": "娛樂與表演藝術",
      "en": "Entertainment & Performing Arts",
      "rule": "電影、音樂、戲劇、演出、媒體節目、遊戲、休閒娛樂活動"
    },
    "AL": {
      "zh": "抽象概念與邏輯表達",
      "en": "Abstract Concepts & Logical Expressions",
      "rule": "不屬於特定領域的抽象詞、邏輯連接與評價詞（如 factor、approach、despite、significant）。先想具體領域，真的都不適合才用；用了必須填 cross"
    },
    "UC": {
      "zh": "待分類",
      "en": "Unclassified",
      "rule": "最後備用。盡量不用；用了必須 review 設為 true，並在 why 說明為什麼歸不了類"
    }
  },
  "ctx": {
    "conv": {
      "zh": "日常會話",
      "en": "Daily Conversation",
      "rule": "朋友、家人、陌生人之間的日常對話與閒聊（Small Talk 網站以此為主）"
    },
    "biz": {
      "zh": "商業英文",
      "en": "Business English",
      "rule": "商業活動與公司往來的用語"
    },
    "work": {
      "zh": "職場溝通",
      "en": "Workplace Communication",
      "rule": "同事、主管、客戶之間的口頭與書面溝通"
    },
    "acad": {
      "zh": "學術英文",
      "en": "Academic English",
      "rule": "論文、研究、課堂與學術討論"
    },
    "formal": {
      "zh": "正式寫作",
      "en": "Formal Writing",
      "rule": "正式文章、公告、報告、規定的書面語"
    },
    "informal": {
      "zh": "非正式英文",
      "en": "Informal English",
      "rule": "口語、簡訊、社群、輕鬆場合"
    },
    "email": {
      "zh": "郵件與商業文件",
      "en": "Emails & Documents",
      "rule": "電子郵件、備忘錄、表單、合約、發票等文件"
    },
    "exam": {
      "zh": "英文考試",
      "en": "Exams & Tests",
      "rule": "多益等英文考試常考、常出現在題目中的字"
    }
  },
  "reg": {
    "formal": {
      "zh": "正式",
      "en": "Formal"
    },
    "neutral": {
      "zh": "中性",
      "en": "Neutral"
    },
    "informal": {
      "zh": "口語",
      "en": "Informal"
    },
    "academic": {
      "zh": "學術",
      "en": "Academic"
    },
    "technical": {
      "zh": "專業術語",
      "en": "Technical"
    },
    "literary": {
      "zh": "文學",
      "en": "Literary"
    }
  },
  "rules": [
    "先理解詞義再分類。以清單附的詞性與中文釋義為準，不要只看拼字或表面意思。",
    "topic（主題）每個詞條只選 1 個，選「最典型的使用情境」。跨領域的字，主題選最典型的一個，其他領域寫進 cross。",
    "商業三類的分界：人與辦公室 → BW；錢與法律 → FL；產品、生產、銷售 → BO。",
    "AL 只給無法歸入具體領域的抽象詞；選 AL 時 cross 至少填 1 個。",
    "盡量不要用 UC；一定要用時，review 必須是 true，並在 why 說明原因。",
    "ctx（使用情境）填 0–3 個；cross（跨領域）填 0–3 個，值用 topic 的代碼，且不可以和 topic 相同。",
    "reg（語域）依實際語感選 1 個；沒有特別色彩就選 neutral。",
    "cefr：只能抄清單裡已附的等級；清單沒附就填 null，不可以自己猜。",
    "任何欄位不確定，就把 review 設為 true，並在 why 寫出疑慮；不要硬猜。",
    "why：用一句繁體中文（30 字內）說明為什麼這樣分，尤其是模糊或多義的字。",
    "清單內每一個詞條都要回傳，key 要和清單中的單字完全一樣；不要新增清單以外的詞。",
    "片語（phr.）依整個片語的意思分類，不要拆開分類。"
  ],
  "example": {
    "negotiate": {
      "topic": "BO",
      "ctx": [
        "biz",
        "work",
        "email"
      ],
      "cross": [
        "FL"
      ],
      "reg": "neutral",
      "cefr": "B2",
      "why": "多指價格與條件的協商，最典型在商業往來",
      "review": false
    },
    "considerable": {
      "topic": "AL",
      "ctx": [
        "biz",
        "acad",
        "formal"
      ],
      "cross": [
        "TQ"
      ],
      "reg": "formal",
      "cefr": null,
      "why": "修飾程度與數量的抽象形容詞，無特定領域",
      "review": false
    }
  }
}''')

_VT_KNOWN = {'sig': None, 'words': set()}


def vtags_known_words():
    """daily.json 的詳解字與核心單字，加上 tsl.js 的 TSL_WORDS（都 _nz 後）。
    用來提醒「不在任何字庫裡」的字（可能拼錯，或 AI 自己加的）。找不到檔案就回傳空集合（不提醒）；依檔案修改時間快取。"""
    paths = [os.path.join(BASE, 'daily.json'), os.path.join(BASE, 'tsl.js')]
    try:
        sig = tuple((os.path.getmtime(p), os.path.getsize(p)) if os.path.isfile(p) else None for p in paths)
    except OSError:
        return set()
    if _VT_KNOWN['sig'] == sig:
        return _VT_KNOWN['words']
    words = set()
    try:
        if os.path.isfile(paths[0]):
            data, err = read_json(paths[0])
            items, _ = split_main(data) if not err else (None, err)
            for x in items or []:
                if not isinstance(x, dict):
                    continue
                for ev in x.get('extra_vocab') or []:
                    if isinstance(ev, dict) and ev.get('text'):
                        words.add(_nz(ev['text']))
                for v in x.get('vocab') or []:
                    if isinstance(v, dict) and v.get('word'):
                        words.add(_nz(v['word']))
        if os.path.isfile(paths[1]):
            with open(paths[1], 'r', encoding='utf-8-sig') as f:
                m = re.search(r'TSL_WORDS\s*=\s*\("(.*?)"\)', f.read(), re.S)
            if m:
                words.update(_nz(w) for w in m.group(1).split(',') if w.strip())
    except Exception:
        words = set()
    _VT_KNOWN['sig'], _VT_KNOWN['words'] = sig, words
    return words


def _vt_list(v):
    """陣列欄位正規化：字串轉成單一元素、去空白、去重（保留順序）。不是陣列也不是字串就原樣回傳（交給 validate 報錯）。"""
    if v is None:
        return []
    if isinstance(v, str):
        v = [v] if v.strip() else []
    if not isinstance(v, list):
        return v
    out = []
    for x in v:
        s = x.strip() if isinstance(x, str) else x
        if s and s not in out:
            out.append(s)
    return out


def _vt_clean(e):
    """把一筆分類整理成標準樣子（不改原物件）：word 小寫、topic 大寫代碼、ctx／reg 小寫代碼、欄位順序固定。"""
    s = lambda k: e.get(k).strip() if isinstance(e.get(k), str) else e.get(k)
    c = {'word': _nz(e.get('word'))}
    t = s('topic')
    c['topic'] = t.upper() if isinstance(t, str) else t
    ctx = _vt_list(e.get('ctx'))
    c['ctx'] = [x.lower() if isinstance(x, str) else x for x in ctx] if isinstance(ctx, list) else ctx
    cr = _vt_list(e.get('cross'))
    c['cross'] = [x.upper() if isinstance(x, str) else x for x in cr] if isinstance(cr, list) else cr
    r = s('reg')
    c['reg'] = r.lower() if isinstance(r, str) else r
    cf = s('cefr')
    c['cefr'] = cf.upper() if isinstance(cf, str) and cf else (None if cf in ('', None) else cf)
    c['why'] = s('why') if isinstance(e.get('why'), str) else ''
    c['review'] = e.get('review') if isinstance(e.get('review'), bool) else False
    if isinstance(c['cross'], list) and isinstance(c['topic'], str):
        c['cross'] = [x for x in c['cross'] if x != c['topic']]
    uk = e.get('uk')   # 英式標籤（選填）：true／false／[意思…]；null 或空陣列＝不寫，恢復自動判斷
    if isinstance(uk, list):
        uk = [str(x).strip() for x in uk if str(x).strip()]
    if uk is not None and uk != []:
        c['uk'] = uk
    return c


class VTags(Profile):
    name = 'vtags'
    title = '單字分類'
    main_name = 'vocab_tags.json'
    backup_prefix = 'vtags'
    compact = False
    FIELDS = ('word', 'topic', 'ctx', 'cross', 'reg', 'cefr', 'why', 'review', 'uk')
    CEFR_OK = ('A1', 'A2', 'A2+', 'B1', 'B1+', 'B2', 'B2+', 'C1', 'C2')
    empty_hint = ('資料夾內沒有找到副檔。\n請把 AI 回傳的 JSON 存成 vt20260101-1530_tags.json 這類檔名（結尾是 _tags.json），'
                  '放在這個資料夾後按「重新掃描」。')
    done_note = '到網頁「🏷 單字分類」按「重新載入」，已分類的字就會從「未分類」消失；標為待確認的字會列在「待確認」。'

    def is_candidate(self, fname):
        return bool(TAGS_RE.search(fname))

    def is_auto(self, fname):
        return self.is_candidate(fname)

    def get_entries(self, data):
        """接受：{"words": {字: {…}}}、{"words": [{word, …}]}、{"items": [...]}、[{word, …}]、單一 {word, …}。"""
        if isinstance(data, dict):
            w = data.get('words')
            if isinstance(w, dict):
                return [dict(v, word=k) if isinstance(v, dict) else v for k, v in w.items()], None
            if isinstance(w, list):
                return w, None
            if isinstance(data.get('items'), list):
                return data['items'], None
            if 'word' in data:
                return [data], None
        elif isinstance(data, list):
            return data, None
        return None, '不是單字分類資料（需為 {"words": {…}}、含 word 的物件陣列，或單一含 word 的物件）'

    def key(self, e):
        return _nz(e.get('word')) if isinstance(e, dict) and e.get('word') else None

    def label_of(self, e):
        return str(e.get('word') or '（無 word）') if isinstance(e, dict) else '（內容不是物件）'

    def describe(self, e):
        return '%s／%s' % (e.get('word', ''), e.get('topic', '')) if isinstance(e, dict) else ''

    @staticmethod
    def codes(data):
        sp = data.get('_spec') if isinstance(data, dict) and isinstance(data.get('_spec'), dict) else {}
        pick = lambda k: sp.get(k) if isinstance(sp.get(k), dict) and sp.get(k) else VT_DEFAULT_SPEC[k]
        return {'topics': pick('topics'), 'ctx': pick('ctx'), 'reg': pick('reg')}

    def make_ctx(self, items, data):
        return dict(self.codes(data), known=vtags_known_words(), have={self.key(x): x for x in items if isinstance(x, dict)})

    def validate(self, e, ctx):
        er, wa = [], []
        if not isinstance(e, dict):
            return ['內容不是物件'], wa
        old = (ctx.get('have') or {}).get(self.key(e))
        if 'uk' in e and not any(k in e for k in ('topic', 'reg')):   # 網頁「複製給電腦」的英式標籤：只有 uk，其他欄位沿用原本的分類
            if not old:
                return ['還沒有分類，不能只加英式標籤（請先補這個字的分類）'], wa
            e.update({k: copy.deepcopy(v) for k, v in old.items() if k not in ('uk', 'word')})
        else:   # AI 給的分類：只收「整個字是英式」；沒寫就保留原本的標籤
            if e.get('uk') is not True:
                e.pop('uk', None)
            if 'uk' not in e and old and old.get('uk') is not None:
                e['uk'] = copy.deepcopy(old['uk'])
        if not (e.get('uk') is None or isinstance(e['uk'], bool) or isinstance(e['uk'], list) and all(isinstance(x, str) for x in e['uk'])):
            er.append('uk（英式標籤）必須是 true、false、null 或中文意思的陣列')
        c = _vt_clean(e)
        topics, cx, rg = ctx.get('topics') or {}, ctx.get('ctx') or {}, ctx.get('reg') or {}
        w = c['word']
        if not w:
            er.append('缺少 word（單字）')
        elif len(w) > 60:
            er.append('word 太長（%d 字），不像單字或片語' % len(w))
        elif ctx.get('known') and w not in ctx['known']:
            wa.append('「%s」不在 daily.json 的詳解字或 TSL 清單裡（確認是否拼錯，或是 AI 自己加的字）' % w)
        if not isinstance(e.get('topic'), str) or not e['topic'].strip():
            er.append('缺少 topic（主題代碼）')
        elif c['topic'] not in topics:
            er.append('topic「%s」不是有效代碼（可用：%s）' % (e['topic'], '、'.join(topics)))
        if not isinstance(c['ctx'], list) or not all(isinstance(x, str) for x in c['ctx']):
            er.append('ctx 必須是代碼陣列（可以是空陣列）')
        else:
            bad = [x for x in c['ctx'] if x not in cx]
            if bad:
                er.append('ctx 有無效代碼：%s（可用：%s）' % ('、'.join(bad), '、'.join(cx)))
            if len(c['ctx']) > 3:
                wa.append('ctx 有 %d 個（建議 0–3 個）' % len(c['ctx']))
        if not isinstance(c['cross'], list) or not all(isinstance(x, str) for x in c['cross']):
            er.append('cross 必須是 topic 代碼陣列（可以是空陣列）')
        else:
            bad = [x for x in c['cross'] if x not in topics]
            if bad:
                er.append('cross 有無效代碼：%s' % '、'.join(bad))
            if len(c['cross']) > 3:
                wa.append('cross 有 %d 個（建議 0–3 個）' % len(c['cross']))
            if isinstance(e.get('cross'), list) and isinstance(c['topic'], str) and c['topic'] in [str(x).strip().upper() for x in e['cross']]:
                wa.append('cross 包含和 topic 相同的 %s（合併時會自動移除）' % c['topic'])
        if not isinstance(e.get('reg'), str) or not e['reg'].strip():
            er.append('缺少 reg（語域代碼）')
        elif c['reg'] not in rg:
            er.append('reg「%s」不是有效代碼（可用：%s）' % (e['reg'], '、'.join(rg)))
        if c['cefr'] is not None and c['cefr'] not in self.CEFR_OK:
            er.append('cefr「%s」不是有效等級（A1／A2／A2+／B1／B1+／B2／B2+／C1／C2，或 null）' % (e.get('cefr'),))
        if 'review' in e and not isinstance(e.get('review'), bool):
            er.append('review 必須是 true 或 false')
        if not c['why']:
            wa.append('沒有 why（判斷依據）')
        if c['topic'] == 'UC' and not c['review']:
            wa.append('用了 UC（待分類）但 review 不是 true')
        if c['topic'] == 'AL' and isinstance(c['cross'], list) and not c['cross']:
            wa.append('用了 AL（抽象概念）但沒有 cross（跨領域）')
        extra = [k for k in e if k not in self.FIELDS]
        if extra:
            wa.append('含多的欄位（會被保留但網頁不使用）：%s' % '、'.join(extra))
        return er, wa

    def same_content(self, a, b):
        return _vt_clean(a) == _vt_clean(b)

    def finalize(self, e, old):
        clean = _vt_clean(e)
        clean.update({k: v for k, v in e.items() if k not in self.FIELDS})
        e.clear()
        e.update(clean)

    def sort_items(self, items):
        items.sort(key=lambda x: _nz(x.get('word')) if isinstance(x, dict) else '')


# ───── 詳解補丁附的單字分類（w1d3_extra.json 最外層的 "words"）─────
_SIDE_MAIN = {}


def _side_main(name):
    """讀詳解補丁會一起寫的主檔（vtags＝vocab_tags.json、quiz＝quiz_items.json）→ (路徑, 資料, 錯誤)；
    檔案不存在就給空的主檔（附預設規格）。依修改時間快取，只供讀取。"""
    path = main_file(PROFILES[name])
    if not os.path.isfile(path):
        return path, empty_main(name), None
    c = _SIDE_MAIN.setdefault(name, {'sig': None, 'val': None})
    sig = (path, os.path.getmtime(path), os.path.getsize(path))
    if c['sig'] != sig:
        try:
            data, err = read_json(path)
            err = err or split_main(data)[1]
        except (OSError, ValueError) as ex:
            data, err = None, str(ex)
        c['sig'], c['val'] = sig, (data, err)
    return (path,) + c['val']


def _side_write(name, path, data, items):
    """排序、備份後寫回（data 是複本，items 是它的項目陣列）。"""
    P = PROFILES[name]
    P.sort_items(items)
    if os.path.isfile(path):
        backup_main(path, P.backup_prefix)
    write_main(path, data, compact=P.compact)


def patch_tags(e):
    """詳解補丁附的分類 → (可以新增的分類, 問題說明)。已有分類的字直接略過（不覆蓋）；cefr 用同一筆詳解的等級。
    分類的問題只當提醒，不會擋下詳解。"""
    if not isinstance(e, dict) or not e.get('words'):
        return [], []
    P = PROFILES['vtags']
    path, data, err = _side_main('vtags')
    if err:
        return [], ['vocab_tags.json 讀不到，這次不寫入分類：%s' % err]
    have = {P.key(x) for x in split_main(data)[0]}
    ctx = P.codes(data)
    det = {_nz(v.get('text')): v for v in (e.get('extra_vocab') or []) if isinstance(v, dict) and v.get('type') in ('word', 'phrase')}
    out, probs, seen = [], [], set()
    raws, err = P.get_entries({'words': e['words']})
    if err:
        return [], ['words（單字分類）格式不對，這次不寫入分類']
    for raw in raws:
        k = P.key(raw)
        if not k:
            probs.append('有一筆單字分類看不出是哪個字，略過')
            continue
        if k in have or k in seen:
            continue
        seen.add(k)
        if k not in det:
            probs.append('「%s」的分類略過：這份檔案沒有這個字的詳解' % k)
            continue
        cf = det[k].get('cefr')
        raw = dict(raw, cefr=cf if cf in P.CEFR_OK else None)
        er, _ = P.validate(raw, ctx)
        if er:
            probs.append('「%s」的分類略過（詳解照常合併）：%s' % (k, '；'.join(er[:3])))
            continue
        P.finalize(raw, None)
        out.append(raw)
    miss = [k for k in det if k not in have and k not in seen]
    if miss:
        probs.append('AI 沒有附上分類，會留在「未分類」：%s' % '、'.join(miss))
    return out, probs


def write_patch_tags(tags):
    """詳解寫成功後，把分類加進 vocab_tags.json（先備份）。失敗只提醒，詳解不受影響。"""
    try:
        path, data, err = _side_main('vtags')
        if err:
            raise ValueError(err)
        P, data = PROFILES['vtags'], copy.deepcopy(data)
        items = split_main(data)[0]
        have = {P.key(x) for x in items}
        new = [t for t in tags if P.key(t) not in have]
        if not new:
            return
        items.extend(new)
        _side_write('vtags', path, data, items)
        LAST_MERGE_INFO.append('🏷 已同時分類 %d 個單字（寫進 vocab_tags.json，不用再到「單字分類」做一次）：%s' % (
            len(new), '、'.join(t['word'] for t in new)))
        rv = [t['word'] for t in new if t['review']]
        if rv:
            LAST_MERGE_INFO.append('   其中 AI 標為「待確認」：%s' % '、'.join(rv))
    except Exception as ex:
        LAST_MERGE_INFO.append('⚠ 詳解已合併，但單字分類沒有寫入：%s。這些字仍在「🏷 單字分類」的「未分類」。' % ex)


# ───── 詳解補丁附的考題（w1d3_extra.json 最外層的 "quiz"）─────
# {"quiz": {"audit": [{"cov": ["collocations:2"], "stem": "…", "opts": […], "ans": 0, "why": "…"}]}}
# 出題時詳解還沒寫進題庫，AI 拿不到考點 ID，所以只標「區塊:第幾筆」，由這裡換成 ID，並補 id／a／w／src／kind。

def _cov_norm(s):
    return re.sub(r'\s+', ' ', re.sub(r'[^a-z0-9\u4e00-\u9fff]+', ' ', str('' if s is None else s).lower())).strip()


def cov_points(e):
    """詳解 → [(區塊, 第幾筆, 考點 ID)…]。規則和網頁 quiz.js 的 qzCovPoints 完全相同（改一邊要改兩邊）；不含深入詳解。"""
    out, seen = [], set()

    def add(blk, i, pre, key):
        key = str(key or '').strip()
        if not key:
            return
        cid, n = pre + ':' + key, 1
        while cid in seen:
            n += 1
            cid = '%s:%s#%d' % (pre, key, n)
        seen.add(cid)
        out.append((blk, i, cid))

    def rows(k):
        v = e.get(k)
        return [(i, o) for i, o in enumerate(v if isinstance(v, list) else [], 1) if isinstance(o, dict)]
    first = lambda s, n: ' '.join(_cov_norm(s).split(' ')[:n])
    for blk, pre, ks in (('collocations', 'col', ('phrase', 'p')), ('confusable', 'cf', ('word', 'phrase')),
                         ('similar', 'sim', ('phrase', 'word')), ('derived', 'der', ('w',))):
        for i, o in rows(blk):
            add(blk, i, pre, _cov_norm(next((o[k] for k in ks if o.get(k)), '')))
    for blk, pre in (('senses', 'sn'), ('pos_uses', 'pos')):
        for i, o in rows(blk):
            add(blk, i, pre, _cov_norm(o.get('pos')) + ':' + _cov_norm(o.get('zh')))
    if e.get('type') == 'sentence':
        for i, o in rows('grammar'):
            if o.get('point'):
                add('grammar', i, 'gn', first(o['point'], 8) or _cov_norm(o['point'])[:16])
    else:
        ps = [p.strip() for p in re.split(r'\n\s*\n', str(e.get('grammar_note') or '')) if p.strip()]
        for i, p in enumerate(ps, 1):
            lines = [x.strip() for x in p.split('\n') if x.strip()]
            m = next((m for m in (re.match(r'[✓✗✔✘×○]\s*(.+)$', x) for x in lines) if m), None)
            if m:
                en = re.sub(r'[（(].*$', '', m.group(1))
            else:
                m = re.search(r"[A-Za-z][A-Za-z' -]{3,}", p)
                en = m.group(0) if m else ''
            add('grammar_note', i, 'gn', first(en, 6) or _cov_norm(lines[0])[:12])
    if str(e.get('pattern') or '').strip():
        add('pattern', 1, 'pat', _cov_norm(e['pattern'])[:40])
    if str(e.get('note') or '').strip():
        add('note', 1, 'note', 'main')
    return out


_QZ_BLOCK = {'collocations': ('pattern', '片語句型', 'p'), 'pattern': ('pattern', '片語句型', 'p'), 'grammar_note': ('grammar_note', '文法', 'g')}   # 區塊 → (src, kind, id 碼)；其餘是重點（和 quiz.js 的 MAP 相同）


def quiz_by_word(e):
    """補丁的 "quiz" → {字（_nz 後）: [題目…]}。接受 {字: [題…]}，也接受每題自帶 w 的陣列。格式不對回傳 {}。"""
    q, out = e.get('quiz'), {}
    pairs = list(q.items()) if isinstance(q, dict) else [(o.get('w'), [o]) for o in q if isinstance(o, dict)] if isinstance(q, list) else []
    for w, qs in pairs:
        if _nz(w) and isinstance(qs, list):
            out.setdefault(_nz(w), []).extend(o for o in qs if isinstance(o, dict))
    return out


def _quiz_details(e):
    return {_nz(v.get('text')): v for v in (e.get('extra_vocab') or []) if isinstance(v, dict) and v.get('type') in ('word', 'phrase')}


def patch_quiz(e, owners, more=()):
    """詳解補丁附的考題 → (可以新增的題目（quiz_items.json 的格式）, 問題說明)。owners＝{字: (week, day)} 詳解放在哪一篇，沒有就是補丁這一篇。
    考點都已經有題目的不加（同一份檔案重複合併不會多出題目）。題目的問題只當提醒，不會擋下詳解。more＝同一次合併前面已經要加的題。"""
    if not isinstance(e, dict) or not e.get('quiz'):
        return [], []
    P = PROFILES['quiz']
    path, data, err = _side_main('quiz')
    if err:
        return [], ['quiz_items.json 讀不到，這次不寫入考題：%s' % err]
    qs = quiz_by_word(e)
    if not qs:
        return [], ['quiz（考題）格式不對，這次不寫入考題']
    bank = [x for x in split_main(data)[0] if isinstance(x, dict)] + list(more)
    det, out, probs = _quiz_details(e), [], []
    for k, raws in qs.items():
        v = det.get(k)
        if not v:
            probs.append('「%s」的考題略過：這份檔案沒有這個字的詳解' % k)
            continue
        text = str(v['text']).strip()
        aid = did(*(owners.get(Daily.xkey(v)) or (e.get('week'), e.get('day'))))
        names = {k, _nz(v.get('lemma') or k)}
        have = {str(c) for x in bank if x.get('a') == aid and not x.get('retired') and _nz(x.get('w')) in names for c in (x.get('cov') or [])}
        pts = {'%s:%d' % (b, i): cid for b, i, cid in cov_points(v)}
        slug = re.sub(r'[^a-z0-9]+', '-', text.lower()).strip('-')[:28] or 'x'
        top = {}
        for x in bank + out:
            m = re.match(re.escape('%s-%s-' % (aid, slug)) + r'([gpsn])-(\d+)', str(x.get('id') or ''))
            if m:
                top[m.group(1)] = max(top.get(m.group(1), 0), int(m.group(2)))
        bad = 0
        for q in raws:
            cv = q.get('cov') if isinstance(q.get('cov'), list) else [q.get('cov')]
            refs = [r for r in dict.fromkeys(re.sub(r'\s+', '', str(c or '')) for c in cv) if r in pts]
            if not refs:
                bad += 1
                probs.append('「%s」有一題略過：cov 對不到這筆詳解的內容（%s）' % (text, '、'.join(map(str, cv))[:60]))
                continue
            cov = list(dict.fromkeys(pts[r] for r in refs))
            if all(c in have for c in cov):
                continue
            src, kind, code = _QZ_BLOCK.get(refs[0].split(':')[0], ('note', '重點', 'n'))
            it = {'id': '%s-%s-%s-%d' % (aid, slug, code, top.get(code, 0) + 1), 'a': aid, 'w': text, 'src': src, 'kind': kind}
            it.update({f: q.get(f) for f in ('stem', 'opts', 'ans', 'why')}, cov=cov)
            er, _ = P.validate(it, {'arts': {aid: {k}}, 'ids': {}})
            if er:
                bad += 1
                probs.append('「%s」有一題略過（詳解照常合併）：%s' % (text, '；'.join(er[:2])))
                continue
            P.finalize(it, None)
            top[code] = top.get(code, 0) + 1
            out.append(it)
    miss = [str(v['text']) for k, v in det.items() if k not in qs and Daily.xkey(v) not in owners]
    if miss:
        probs.append('AI 沒有附上考題，會留在「AI 考題維護」：%s' % '、'.join(miss))
    return out, probs


def quiz_summary(e, items):
    """每個字一行：幾題、詳解的考點涵蓋幾項。"""
    out = []
    for k, v in _quiz_details(e).items():
        its = [x for x in items if _nz(x['w']) == k]
        if its:
            ids = {c for _, _, c in cov_points(v)}
            n = len(ids & {c for x in its for c in x['cov']})
            out.append('%s：%d 題，考點 %d／%d%s' % (v['text'], len(its), n, len(ids), '' if n == len(ids) else '（其餘留在「AI 考題維護」）'))
    return out


def write_patch_quiz(patches, owners):
    """詳解寫成功後，把考題加進 quiz_items.json（先備份）。失敗只提醒，詳解不受影響。"""
    try:
        path, data, err = _side_main('quiz')
        if err:
            raise ValueError(err)
        data, new, lines = copy.deepcopy(data), [], []
        for e in patches:
            qs, _ = patch_quiz(e, owners, new)
            new += qs
            lines += quiz_summary(e, qs)
        if not new:
            return
        items = split_main(data)[0]
        items.extend(new)
        _side_write('quiz', path, data, items)
        LAST_MERGE_INFO.append('🎯 已同時加入 %d 題考題（寫進 quiz_items.json）。請抽看幾題，程式檢查不了正解對不對：' % len(new))
        LAST_MERGE_INFO.extend('   ' + s for s in lines)
    except Exception as ex:
        LAST_MERGE_INFO.append('⚠ 詳解已合併，但考題沒有寫入：%s。這些字仍在「AI 考題維護」。' % ex)


# ───── deep（深入詳解；主檔 word_deep.json，與 daily.json 分開）─────
# 副檔：網頁詳解頁「深入詳解」複製提示詞，AI 回傳的 JSON，檔名結尾是 _deep.json。以 id 為鍵：同 id 覆蓋。
class WordDeep(Profile):
    name = 'deep'
    title = '深入詳解'
    main_name = 'word_deep.json'
    backup_prefix = 'deep'
    compact = False
    empty_hint = '資料夾內沒有找到副檔。\n請把 AI 回傳的 JSON 存成結尾是 _deep.json 的檔名，放在這個資料夾後按「重新掃描」。'
    done_note = '重新打開網頁上那個字的詳解頁，「深入詳解」區就會顯示答案。'

    def is_candidate(self, fname):
        return bool(DEEP_RE.search(fname))

    def is_auto(self, fname):
        return self.is_candidate(fname)

    def get_entries(self, data):
        if isinstance(data, dict) and isinstance(data.get('items'), list):
            return data['items'], None
        return None, '不是深入詳解資料（需為 {"items": [...]}）'

    def key(self, e):
        return str(e.get('id')) if isinstance(e, dict) and e.get('id') else None

    def label_of(self, e):
        return str(e.get('word') or '（無 word）') if isinstance(e, dict) else '（內容不是物件）'

    def describe(self, e):
        return '%s／%s' % (e.get('word', ''), e.get('title') or e.get('q', '')) if isinstance(e, dict) else ''

    def make_ctx(self, items, data):
        return {}

    def validate(self, e, ctx):
        if not isinstance(e, dict):
            return ['內容不是物件'], []
        er = ['缺少 %s' % k for k in ('id', 'word', 'q') if not str(e.get(k) or '').strip()]
        if e.get('type') not in ('grammar', 'usage', 'compare', 'story'):
            er.append('type 必須是 grammar／usage／compare／story')
        if not (e.get('text') or e.get('en')):
            er.append('沒有回答內容（text 或 en）')
        same = lambda s: re.sub(r'[\W_]+', '', str(s or '')).lower()
        if not str(e.get('title') or '').strip():
            er.append('缺少 title（標題）。請回覆 AI：「每題依回答重點補上 20 字以內的 title，重新輸出完整 JSON」')
        elif same(e['title']) == same(e.get('q')):
            er.append('title 和你的問題 q 一樣。請回覆 AI：「title 要依回答重點重寫，不要照抄 q」')
        for k in ('words', 'examples'):
            if k in e and not isinstance(e[k], list):
                er.append('%s 必須是陣列' % k)
        qz = e.get('quiz')   # 練習題：[{q, options:[…], answer:索引（0 起算，或 A～）, why}]
        if qz is not None:
            if not isinstance(qz, list):
                er.append('quiz 必須是陣列')
            else:
                for i, x in enumerate(qz, 1):
                    opts = x.get('options') if isinstance(x, dict) else None
                    if not isinstance(opts, list) or len(opts) < 2 or any(not str(o or '').strip() for o in opts):
                        er.append('quiz 第 %d 題：options 要有 2 個以上、不能空白' % i)
                        continue
                    if not str(x.get('q') or '').strip():
                        er.append('quiz 第 %d 題：缺少 q' % i)
                    a = x.get('answer')
                    pos = a if isinstance(a, int) and not isinstance(a, bool) else 'ABCDEF'.find(str(a or '').strip().upper()[:1] or '?')
                    if not 0 <= pos < len(opts):
                        er.append('quiz 第 %d 題：answer 要是 0～%d 的索引（或 A～）' % (i, len(opts) - 1))
        return er, []

    def same_content(self, a, b):
        return a == b

    def finalize(self, e, old):
        pass

    def sort_items(self, items):
        items.sort(key=lambda x: str(x.get('word', '')).lower() if isinstance(x, dict) else '')


# ───── reports（回報回覆；主檔 reports_ai.json）─────
# 副檔：AI 回傳的 reports-ai-….json。以回報 id 為鍵；網頁打開回報頁時讀 reports_ai.json，自動套用到這個瀏覽器裡同 id 的回報。
class ReportsAI(Profile):
    name = 'reports'
    title = '回報回覆'
    main_name = 'reports_ai.json'
    backup_prefix = 'reports'
    empty_hint = '資料夾內沒有找到副檔。\n請把 AI 回傳的 reports-ai-….json 放在這個資料夾後按「重新掃描」。'
    done_note = '把 reports_ai.json 放到網站後，打開「測驗回報」或「詳解回報」頁就會自動套用。'

    def is_candidate(self, fname):
        return bool(re.match(r'reports-ai[^\\/]*\.json$', fname, re.I))

    def is_auto(self, fname):
        return self.is_candidate(fname)

    def get_entries(self, data):
        if isinstance(data, dict):
            for k in ('items', 'reports'):   # 主檔用 items，AI 的副檔用 reports
                if isinstance(data.get(k), list):
                    return data[k], None
        return None, '不是回報回覆資料（需為 {"reports": [...]}）'

    def key(self, e):
        return str(e.get('id')) if isinstance(e, dict) and e.get('id') else None

    def label_of(self, e):
        return str(e.get('qid') or '（無 qid）') + ' ' + str(e.get('id') or '') if isinstance(e, dict) else '（內容不是物件）'

    def describe(self, e):
        return '%s／%s' % (e.get('status', ''), e.get('adminNote', '')) if isinstance(e, dict) else ''

    def make_ctx(self, items, data):
        return {'old': {self.key(x): x for x in items if isinstance(x, dict)}}

    def validate(self, e, ctx):
        if not isinstance(e, dict):
            return ['內容不是物件'], []
        er = ['缺少 %s' % k for k in ('id', 'qid') if not str(e.get(k) or '').strip()]
        if e.get('status') not in ('open', 'fixing', 'fixed', 'wontfix'):
            er.append('status 必須是 open／fixing／fixed／wontfix')
        up = e.get('updated')
        if not isinstance(up, int) or isinstance(up, bool):
            er.append('updated 必須是整數（毫秒）')
        else:
            old = ctx.get('old', {}).get(self.key(e))
            if old and isinstance(old.get('updated'), int) and old['updated'] > up:
                er.append('主檔裡這筆回覆比較新，不覆蓋')
        return er, []


# ───────────────────────── 詳解（extra_vocab）全題庫同一個字只留一筆 ─────────────────────────
# 規則：同一個字（text 忽略大小寫與多餘空白）不管在哪幾篇入庫，全題庫只有一筆詳解，放在「最早（週、天）有這個字」的那一篇。
# 網頁端本來就是這樣找（本篇沒有就找最早有的那篇）；這裡讓資料也維持同樣的唯一性。
def usage_key(u):
    """usages（別篇的用法）的身分＝篇名：W3·D6、W3 D6、w3d6 都算同一篇。"""
    s = str((u or {}).get('src') or '') if isinstance(u, dict) else str(u or '')
    m = re.search(r'W(\d+)\D*?D(\d+)', s, re.I) or re.search(r'W(\d+)\D+(\d+)', s, re.I)
    return '%s-%s' % (m.group(1), m.group(2)) if m else re.sub(r'\s+', ' ', s.strip().lower())


def merge_usages(old_list, new_list):
    """整筆取代詳解時保護別篇的用法：舊的每一篇都留著（同一篇以新的為準），新的篇接在後面；絕不因為 AI 漏抄而刪掉。"""
    new_by = {usage_key(o): o for o in (new_list or []) if isinstance(o, dict) and usage_key(o)}
    out, seen = [], set()
    for o in old_list or []:
        if not isinstance(o, dict):
            continue
        k = usage_key(o)
        if k in seen:
            continue
        seen.add(k)
        out.append(copy.deepcopy(new_by.get(k, o)))
    for o in new_list or []:
        if isinstance(o, dict) and usage_key(o) not in seen:
            seen.add(usage_key(o))
            out.append(copy.deepcopy(o))
    return out


_XID_FIELDS = {'examples': ('en',), 'collocations': ('phrase', 'p'), 'forms': ('w',), 'family': ('w',), 'derived': ('w',),
               'confusable': ('word', 'phrase'), 'similar': ('phrase', 'word'), 'grammar': ('point',), 'key_words': ('w',), 'nw_done': ('id',)}


def _xid(field, o):
    """清單項目的身分（用來判斷兩筆是不是同一項）。forms 的同一個字可有不同 label（update 名詞／動詞），所以一起算。"""
    if isinstance(o, dict):
        keys = _XID_FIELDS.get(field, ('w', 'word', 'phrase', 'en'))
        parts = [re.sub(r'\s+', ' ', str(next((o[k] for k in keys if o.get(k)), '')).strip().lower())]
        if field == 'usages':     # 別篇的用法：同一篇算同一項
            parts = [usage_key(o)]
        if field == 'forms':
            parts.append(str(o.get('label') or '').strip())
        if field == 'pos_uses':   # 多詞性：同一個詞性（＋該筆的拼法 w）算同一項
            parts = [str(o.get('pos') or '').strip().lower(), re.sub(r'\s+', ' ', str(o.get('w') or '').strip().lower())]
        if field == 'senses':     # 多義：詞性＋中文意思算同一項
            parts = [str(o.get('pos') or '').strip().lower(), re.sub(r'\s+', ' ', str(o.get('zh') or '').strip())]
        sid = '|'.join(parts)
        return sid if sid.strip('|') else json.dumps(o, sort_keys=True, ensure_ascii=False)
    return re.sub(r'\s+', ' ', str(o).strip().lower())


def _union_record(base, other, other_label):
    """以 base 為底，把 other 多出來的內容併進來：清單（例句、搭配、衍生字…）依身分去重後補在後面；
    純文字欄位 base 有就用 base 的；兩邊說明 note 不同時，把 other 的附在後面並標出來源篇。"""
    out = copy.deepcopy(base)
    for k, v in other.items():
        if isinstance(v, list):
            cur = out.get(k)
            if not isinstance(cur, list):
                if k not in out:
                    out[k] = copy.deepcopy(v)
                continue
            seen = {_xid(k, o) for o in cur}
            for o in v:
                if _xid(k, o) not in seen:
                    cur.append(copy.deepcopy(o))
                    seen.add(_xid(k, o))
                elif isinstance(o, dict) and o.get('extra_examples'):   # 同一筆用法：把追加的例句也併過來（英文重複的略過）
                    b = next((c for c in cur if isinstance(c, dict) and _xid(k, c) == _xid(k, o)), None)
                    if b is not None:
                        bx = b.setdefault('extra_examples', [])
                        have = {_en_key(_ex_en(c)) for c in bx} | {_en_key(_ex_en(b.get('example')))}
                        for x in o['extra_examples']:
                            if _en_key(_ex_en(x)) not in have:
                                bx.append(copy.deepcopy(x))
                                have.add(_en_key(_ex_en(x)))
        elif k not in out or out[k] in ('', None):
            out[k] = copy.deepcopy(v)
        elif k == 'note' and str(v).strip() and str(v).strip() != str(out[k]).strip():
            out[k] = str(out[k]).rstrip() + '\n【%s】' % other_label + str(v).strip()
    return out


def _arts_sorted(items):
    return sorted((x for x in items if isinstance(x, dict) and isinstance(x.get('week'), int) and isinstance(x.get('day'), int)),
                  key=lambda x: (x['week'], x['day']))


def extra_owners(items):
    """{字: (week, day)}：每個字的詳解目前放在哪一篇（最早那篇）。"""
    owners = {}
    for a in _arts_sorted(items):
        for v in a.get('extra_vocab') or []:
            if isinstance(v, dict) and Daily.xkey(v):
                owners.setdefault(Daily.xkey(v), (a['week'], a['day']))
    return owners


def unify_extra(items, fresh=None):
    """讓每個字全題庫只留一筆詳解，放在最早有這個字的那一篇。回傳說明文字（list）。
    fresh＝{字: (week, day)}：這次補丁剛寫進的字，以補丁內容為準（補丁本來就是完整的一筆，含舊內容），搬到最早那一篇。
    沒有 fresh 的重複（舊資料）：以最早那篇為底，把其他篇多出來的例句／搭配／衍生字等併進來，說明 note 不同時附在後面。"""
    fresh = fresh or {}
    holders = {}
    for a in _arts_sorted(items):
        for v in a.get('extra_vocab') or []:
            if isinstance(v, dict) and Daily.xkey(v):
                holders.setdefault(Daily.xkey(v), []).append((a, v))
    lab = lambda a: 'W%dD%d' % (a['week'], a['day'])
    notes, drop = [], {}
    for k, hs in holders.items():
        if len(hs) < 2:
            continue
        canon_a, canon_v = hs[0]
        src = next((h for h in hs if (h[0]['week'], h[0]['day']) == fresh.get(k)), None) if k in fresh else None
        if src:
            new = copy.deepcopy(src[1])
            rest = [h for h in hs if h is not src and h is not hs[0]]   # 補丁取代最早那筆；其餘舊重複才併入
            how = '以這次補丁的內容為準'
        else:
            new = copy.deepcopy(canon_v)
            rest = hs[1:]
            how = '把各篇的內容併成一筆'
        for a, v in rest:
            new = _union_record(new, v, lab(a))
        idx = next(i for i, o in enumerate(canon_a['extra_vocab']) if o is canon_v)
        canon_a['extra_vocab'][idx] = new
        for a, v in hs[1:]:
            drop.setdefault(id(a), (a, set()))[1].add(id(v))
        notes.append('「%s」原本在 %s 各有一筆 → %s，統一放在 %s' % (
            canon_v.get('text'), '、'.join(sorted({lab(a) for a, _ in hs}, key=lambda s: tuple(map(int, re.findall(r'\d+', s))))), how, lab(canon_a)))
    for a, ids in drop.values():
        left = [o for o in a['extra_vocab'] if id(o) not in ids]
        if left:
            a['extra_vocab'] = left
        else:
            del a['extra_vocab']
    return notes


# ───────────────────────── 文稿補丁／修正補丁的共用函式（P2／P3a） ─────────────────────────

_ODD_WS = re.compile('[\x1c-\x1f\x85\ufeff]')   # Python 的 \s／strip 與 JS 的 \s／trim 判斷不同的字元


def js_split(passage):
    """用 node 執行網頁的 timing.js 切句，回傳 [[from, to], ...]；沒有 node 或找不到 timing.js 回傳 None（無法比對）。"""
    node, tj = shutil.which('node'), find_script('timing.js')
    if not node or not tj:
        return None
    import tempfile
    tmp = inp = None
    try:
        with open(tj, encoding='utf-8') as f:
            src = f.read()
        tmp = tempfile.NamedTemporaryFile('w', suffix='.js', delete=False, encoding='utf-8')
        tmp.write(src + '\nconsole.log(JSON.stringify(splitSentences(JSON.parse(require("fs").readFileSync(process.argv[2], "utf8")))));\n')
        tmp.close()
        inp = tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf-8')
        json.dump(passage, inp)
        inp.close()
        r = subprocess.run([node, tmp.name, inp.name], capture_output=True, encoding='utf-8', timeout=30)
        return json.loads(r.stdout) if r.returncode == 0 else None
    except Exception:
        return None
    finally:
        for t in (tmp, inp):
            if t is not None:
                try:
                    os.unlink(t.name)
                except OSError:
                    pass


def split_problems(passage):
    """新文稿的切句檢查（風險 7）。回傳 (errors, warnings)。
    ① 含 Python 與 JS 判斷不同的空白字元 → 擋下；② 有 node 時，daily_timestamps_文章對時.py 與網頁 timing.js 各切一次，不一致 → 擋下；
    ③ 沒有 node 就只做 ①，並提醒可執行 python test_split.py。"""
    bad = sorted({'U+%04X' % ord(c) for c in _ODD_WS.findall(passage)})
    if bad:
        return ['文稿含有特殊字元（%s）：對時腳本（Python）與網頁 timing.js 對它們的空白判斷不同，切句會不一致。請把這些字元刪掉再做補丁' % '、'.join(bad)], []
    try:
        py = [list(r) for r in timing_module().split_sentences(passage)]
    except Exception as ex:
        return [], ['無法載入 daily_timestamps_文章對時.py，沒有檢查切句是否一致（%s）' % ex]
    js = js_split(passage)
    if js is None:
        return [], ['沒有檢查「對時腳本」與網頁 timing.js 的切句是否一致（這台電腦找不到 node）；想檢查可執行 python test_split.py --json']
    if js != py:
        diff = [(a, b) for a, b in zip(js, py) if a != b][:2] or [(js[len(py):][:1], py[len(js):][:1])]
        return ['切句不一致：timing.js 切出 %d 句、daily_timestamps_文章對時.py 切出 %d 句（第一處差異：JS %s／Python %s）。這樣對時後網頁會判成「timing 異常」，請調整文稿標點再做補丁' % (
            len(js), len(py), diff[0][0], diff[0][1])], []
    return [], []


def question_diff(old, new, lim=60):
    """修正補丁的 questions 新舊逐題對照（文字行）。"""
    cut = lambda t: (str(t)[:lim] + '…') if len(str(t)) > lim else str(t)
    out, same = [], []
    for i in range(max(len(old), len(new))):
        o = old[i] if i < len(old) else None
        n = new[i] if i < len(new) else None
        if not isinstance(o, dict) and not isinstance(n, dict):
            continue
        if o is None:
            out.append('    Q%d 新增：%s' % (i + 1, cut(n.get('q'))))
        elif n is None:
            out.append('    Q%d 刪除：%s' % (i + 1, cut(o.get('q'))))
        elif o == n:
            same.append('Q%d' % (i + 1))
        else:
            out.append('    Q%d 修改' % (i + 1))
            if o.get('q') != n.get('q'):
                out += ['      舊：' + cut(o.get('q')), '      新：' + cut(n.get('q'))]
            if o.get('opts') != n.get('opts'):
                out.append('      選項有改')
            if o.get('ans') != n.get('ans'):
                out.append('      答案 %s → %s' % ('ABCD'[o['ans']] if isinstance(o.get('ans'), int) and 0 <= o['ans'] < 4 else '?',
                                              'ABCD'[n['ans']] if isinstance(n.get('ans'), int) and 0 <= n['ans'] < 4 else '?'))
            if o.get('why') != n.get('why'):
                out.append('      解析有改')
            if o.get('kind') != n.get('kind'):
                out.append('      kind %s → %s' % (o.get('kind'), n.get('kind')))
    if same:
        out.append('    不變：' + '、'.join(same))
    return out


def _write_json_file(path, obj):
    tmp = path + '.tmp'
    text = json.dumps(obj, ensure_ascii=False, indent=2)
    with open(tmp, 'w', encoding='utf-8') as f:
        f.write(text)
        f.write('\n')
    os.replace(tmp, path)


def keep_voice_text(root, kept):
    """mp3 留著、文稿改了：把 voices-log.json 裡這個 mp3 的文字換成新文稿，語音工具才不會以為是舊的而重錄蓋掉。kept：[(mp3 相對路徑, 新文稿)]。沒有文字紀錄的不用改。"""
    path = os.path.join(root, 'voices-log.json')
    try:
        if not os.path.isfile(path):
            return
        with open(path, encoding='utf-8-sig') as f:
            data = json.load(f)
        ch = False
        for rel, text in kept:
            rec = (data.get('files') or {}).get(rel)
            if isinstance(rec, dict) and rec.get('text') and rec['text'] != text.strip():
                rec['text'], ch = text.strip(), True
        if ch:   # 格式和 auto_speech_產生語音mp3.py 的 save_log 相同
            tmp = path + '.tmp'
            with open(tmp, 'w', encoding='utf-8') as f:
                f.write(json.dumps(data, ensure_ascii=False, indent=1))
            os.replace(tmp, path)
    except Exception as ex:
        LAST_MERGE_INFO.append('⚠ 沒有更新 voices-log.json（%s）：語音工具若把這篇文章列為 ↻ 重錄，請不要勾選。' % ex)


def _ensure_trash_ignored(root):
    p = os.path.join(root, '.gitignore')
    try:
        text = open(p, encoding='utf-8').read() if os.path.isfile(p) else ''
        if any(l.strip().rstrip('/') in ('_trash', '/_trash') for l in text.splitlines()):
            return
        with open(p, 'a', encoding='utf-8') as f:
            f.write(('' if not text or text.endswith('\n') else '\n') + '_trash/\n')
        LAST_MERGE_INFO.append('已在 .gitignore 加入 _trash/，避免備份的 mp3 被上傳。')
    except Exception:
        pass


def version_backup(root, old, fields, note='', audio=True):
    """文稿補丁的「版本備份」：把改之前的整筆資料與舊 mp3 複製到 _trash/w1d1-edit-時間/，格式與 daily_trash_刪除文章.py 的 Trash 相同（meta v:2），
    但 meta.kind＝'version'，與「刪除」區分。回傳 {'folder': 資料夾名, 'abs': [之後要移除的原音檔絕對路徑]}。"""
    root = os.path.abspath(root)
    sid = did(old['week'], old['day'])
    base = '%s-edit-%s' % (sid, datetime.now().strftime('%Y%m%d-%H%M%S'))
    name, n = base, 1
    while os.path.exists(os.path.join(root, '_trash', name)):
        n += 1
        name = '%s-%d' % (base, n)
    fdir = os.path.join(root, '_trash', name)
    os.makedirs(fdir)
    rels, absn = [], []
    ap = os.path.normpath(os.path.join(root, old.get('audio') or 'audio/daily/%s.mp3' % sid))
    if audio and ap.startswith(root + os.sep) and os.path.isfile(ap):
        rel = os.path.relpath(ap, root).replace('\\', '/')
        dst = os.path.join(fdir, 'files', *rel.split('/'))
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copy2(ap, dst)
        rels.append(rel)
        absn.append(ap)
    _write_json_file(os.path.join(fdir, 'item.json'), old)
    _write_json_file(os.path.join(fdir, 'meta.json'), {
        'v': 2, 'kind': 'version', 'id': sid, 'deleted': datetime.now().isoformat(timespec='seconds'),
        'note': '文稿補丁前的版本' + (('（%s）' % note) if note else ''), 'fields': fields,
        'files': rels, 'mp3': rels[0] if rels else None, 'extra_moved': [], 'extra_kept': []})
    _ensure_trash_ignored(root)
    return {'folder': name, 'abs': absn}


def trash_nfiles(meta):
    return len(meta.get('files') or []) if meta.get('files') is not None else (1 if meta.get('mp3') else 0)


def trash_rebuild_index(root):
    """重建 root/trash-index.json（daily_trash_刪除文章.py 與文稿補丁共用同一份實作）。每筆多了 kind：'delete'（刪除）或 'version'（文稿版本備份）。"""
    root = os.path.abspath(root)
    tdir, entries = os.path.join(root, '_trash'), []
    for name in (sorted(os.listdir(tdir)) if os.path.isdir(tdir) else []):
        f = os.path.join(tdir, name)
        if not (os.path.isfile(os.path.join(f, 'meta.json')) and os.path.isfile(os.path.join(f, 'item.json'))):
            continue
        meta, e1 = read_json(os.path.join(f, 'meta.json'))
        item, e2 = read_json(os.path.join(f, 'item.json'))
        if e1 or e2 or not isinstance(meta, dict) or not isinstance(item, dict):
            continue
        p = str(item.get('passage') or '')
        lv = item.get('level') if isinstance(item.get('level'), dict) else {}
        entries.append({
            'folder': name, 'id': meta.get('id'), 'kind': meta.get('kind') or 'delete', 'week': item.get('week'), 'day': item.get('day'),
            'tag': item.get('tag'), 'subtopic': item.get('subtopic'), 'type': item.get('type'),
            'score': lv.get('score'), 'deleted': meta.get('deleted'), 'note': meta.get('note') or '',
            'fields': meta.get('fields') or [],
            'has_mp3': trash_nfiles(meta) > 0, 'n_files': trash_nfiles(meta),
            'words': len(re.findall(r"[A-Za-z0-9']+", p)),
            'n_vocab': len(item.get('vocab') or []), 'n_questions': len(item.get('questions') or []),
            'extra_moved': meta.get('extra_moved') or [], 'extra_kept': meta.get('extra_kept') or [],
            'preview': p[:160],
        })
    entries.sort(key=lambda e: str(e.get('deleted') or ''), reverse=True)
    _write_json_file(os.path.join(root, 'trash-index.json'), {'v': 2, 'updated': datetime.now().isoformat(timespec='seconds'), 'items': entries})
    return entries


PROFILES = {'daily': Daily(), 'photo': Photo(), 'part2': Part2(), 'part3': Part3(), 'part4': Part4(), 'part5': Part5(), 'part6': Part6(), 'part7': Part7(), 'quiz': Quiz(), 'explain': Explain(), 'vtags': VTags(), 'deep': WordDeep(), 'reports': ReportsAI()}
ORDER = ('daily', 'quiz', 'explain', 'vtags', 'deep', 'reports', 'photo', 'part2', 'part3', 'part4', 'part5', 'part6', 'part7')

# 合併完成後，詢問是否接著執行「補錄音檔」腳本（找不到該檔就不問）。
# 現在 8 個題庫共用同一支 auto_speech_產生語音mp3.py，用題庫代號指定（photo＝Part 1）。
AUTO_SPEECH_FILE = 'auto_speech_產生語音mp3.py'
SPEECH_PART = {'daily': 'daily', 'photo': 'part1', 'part2': 'part2', 'part3': 'part3',
               'part4': 'part4', 'part5': 'part5', 'part6': 'part6', 'part7': 'part7'}   # quiz（綜合測驗題）沒有音檔
# 舊版（每個題庫一支 *-auto-speech.py）：找不到 auto_speech_產生語音mp3.py 時才會退回使用，全部換完後可以刪掉這張表。
AUTO_SPEECH = {
    'daily': 'daily-auto-speech.py',
    'photo': 'part1-auto-speech.py',
    'part2': 'part2-auto-speech.py',
    'part3': 'part3-auto-speech.py',
    'part4': 'part4-auto-speech.py',
    'part5': 'part5-auto-speech.py',
    'part6': 'part6-auto-speech.py',
    'part7': 'part7-auto-speech.py',
}


# ───────────────────────── 補錄音檔：自動語音／手動錄製 ─────────────────────────
# 手動錄製的清單直接借用 auto_speech_產生語音mp3.py（舊版：各題庫的 *-auto-speech.py）的 build_plan()：
# 「錄哪段文字、檔名怎麼取、放哪個資料夾」只維護那一份，兩邊不會不一致。

SCAN_NAME = 'scan_audio_更新音檔索引.py'
TIMING_NAME = 'daily_timestamps_文章對時.py'
FEMALE_VOICES = ('Aria', 'Sonia', 'Natasha')
_SPEECH = {}


def find_script(name):
    """在程式所在資料夾、audio 子資料夾、上一層找腳本；找不到回傳 None。"""
    for d in (BASE, os.path.join(BASE, 'audio'), os.path.dirname(BASE)):
        p = os.path.join(d, name)
        if os.path.isfile(p):
            return p
    return None


class _MergedSpeech(object):
    """把共用的 auto_speech_產生語音mp3.py 包成「單一題庫」的樣子，介面與舊版各題庫腳本相同（build_plan／write_manifest）。"""

    def __init__(self, mod, part):
        self.mod, self.part = mod, part

    def build_plan(self, root):
        return self.mod.build_plan(self.part, root)

    def write_manifest(self, root, log=print):
        return self.mod.write_manifest(root, log)

    def note(self):
        """待錄清單的補充說明（有句子在等文章對時才有）。"""
        f = getattr(self.mod, 'clip_note', None)
        return f() if f and self.part == 'daily' else ''


def _load_script(modname, path):
    spec = importlib.util.spec_from_file_location(modname, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def speech_module(key):
    """載入 auto_speech_產生語音mp3.py（只借用它的 build_plan／write_manifest，不會執行它的主程式）。
    找不到時退回舊版各題庫的 *-auto-speech.py。"""
    if key not in _SPEECH:
        merged = find_script(AUTO_SPEECH_FILE)
        if merged:
            if '*' not in _SPEECH:
                _SPEECH['*'] = _load_script('toeic_speech_all', merged)
            _SPEECH[key] = _MergedSpeech(_SPEECH['*'], SPEECH_PART[key])
        else:
            name = AUTO_SPEECH.get(key, '')
            path = find_script(name) if name else None
            if not path:
                raise FileNotFoundError('找不到 %s（請放在 json_merge_合併JSON.py 同一個資料夾，或它的 audio 子資料夾）' % AUTO_SPEECH_FILE)
            _SPEECH[key] = _load_script('toeic_speech_' + key, path)
    return _SPEECH[key]


def scope_names(key, keys):
    """把這次合併的題目 key 轉成 build_plan 的群組名稱（daily 是 w1d3，其餘就是題目 id）。"""
    out = set()
    for k in keys:
        if key == 'daily':
            if isinstance(k, tuple) and len(k) == 2 and all(isinstance(x, int) for x in k):
                out.add('w%dd%d' % k)
        else:
            out.add(str(k))
    return out


def in_scope(key, g, scope):
    if scope is None:
        return True
    k = str(g.get('key', ''))
    return k in scope or (key == 'daily' and k.split(':', 1)[0] in scope)


def mp3_ok(p):
    """與各 auto-speech 腳本的 ok_file 相同：存在且大於 1000 bytes 才算有。"""
    try:
        return os.path.isfile(p) and os.path.getsize(p) > 1000
    except OSError:
        return False


def voice_hint(key, job):
    def gender(v):
        return '女聲' if any(n in str(v) for n in FEMALE_VOICES) else '男聲'

    def short(v):
        return str(v).split('-')[-1].replace('Neural', '')

    parts = job.get('parts')
    vs = []
    for v in ([p[1] for p in parts] if parts else [job.get('voice')]):
        if v and v not in vs:
            vs.append(v)
    txt = '、'.join('%s（%s）' % (gender(v), short(v)) for v in vs)
    if key in ('part3', 'part7') and job.get('sp'):
        txt = '%s｜%s' % (job['sp'], txt)
    return txt


def open_manual(root, key, folder, scope, state):
    """手動錄製視窗（非強制回應：開著也能繼續用合併工具）。scope＝只看這些題目；None＝全部缺檔。"""
    import tkinter as tk
    from tkinter import ttk, messagebox

    old = state.get('rec_win')
    if old:
        try:
            if old['win'].winfo_exists():
                old['load'](key, folder, scope)
                old['win'].deiconify()
                old['win'].lift()
                return
        except tk.TclError:
            pass

    win = tk.Toplevel(root)
    win.geometry('1060x780')
    win.minsize(760, 560)
    S = {'key': key, 'folder': folder, 'scope': scope, 'groups': [], 'done': set()}
    only_var = tk.BooleanVar(value=scope is not None)
    head_var = tk.StringVar()
    q = queue.Queue()

    ttk.Label(win, textvariable=head_var, foreground='#555').pack(anchor='w', padx=10, pady=(8, 0))
    ttk.Label(win, foreground='#555', text='錄好 mp3 後，依「檔名」放進「資料夾」；放好按「重新檢查」，整組齊了就在最左邊的方框打勾。').pack(anchor='w', padx=10)
    bar = ttk.Frame(win)
    bar.pack(fill='x', padx=10, pady=(4, 2))
    only_cb = ttk.Checkbutton(bar, text='只顯示這次合併的題目', variable=only_var, command=lambda: load())
    only_cb.pack(side='left')

    tf = ttk.Frame(win)
    tf.pack(fill='x', padx=10)
    cols = ('chk', 'id', 'miss', 'voice', 'sample')
    tree = ttk.Treeview(tf, columns=cols, show='headings', selectmode='browse', height=7)
    for c, t, w in zip(cols, ('勾', '題組', '缺/總', '聲音', '第一個缺檔的文字'), (40, 190, 80, 220, 460)):
        tree.heading(c, text=t)
        tree.column(c, width=w, anchor='center' if c in ('chk', 'miss') else 'w', stretch=(c == 'sample'))
    tsb = ttk.Scrollbar(tf, orient='vertical', command=tree.yview)
    tree.configure(yscrollcommand=tsb.set)
    tree.pack(side='left', fill='x', expand=True)
    tsb.pack(side='right', fill='y')

    summary = ttk.Label(win, font=(None, 10, 'bold'))
    summary.pack(anchor='w', padx=10, pady=(6, 0))

    df = ttk.Frame(win)
    df.pack(fill='both', expand=True, padx=10, pady=4)
    canvas = tk.Canvas(df, highlightthickness=0)
    dsb = ttk.Scrollbar(df, orient='vertical', command=canvas.yview)
    canvas.configure(yscrollcommand=dsb.set)
    canvas.pack(side='left', fill='both', expand=True)
    dsb.pack(side='right', fill='y')
    inner = ttk.Frame(canvas)
    inner_id = canvas.create_window((0, 0), window=inner, anchor='nw')
    wraps = []

    def on_inner(_=None):
        canvas.configure(scrollregion=canvas.bbox('all'))

    def on_canvas(e):
        canvas.itemconfigure(inner_id, width=e.width)
        for lb in wraps:
            try:
                lb.configure(wraplength=max(260, e.width - 190))
            except tk.TclError:
                pass

    inner.bind('<Configure>', on_inner)
    canvas.bind('<Configure>', on_canvas)

    def wheel(e):
        canvas.yview_scroll(-1 if (e.delta > 0 or getattr(e, 'num', 0) == 4) else 1, 'units')

    def bind_wheel(_=None):
        canvas.bind_all('<MouseWheel>', wheel)
        canvas.bind_all('<Button-4>', wheel)
        canvas.bind_all('<Button-5>', wheel)

    def unbind_wheel(_=None):
        for ev in ('<MouseWheel>', '<Button-4>', '<Button-5>'):
            canvas.unbind_all(ev)

    df.bind('<Enter>', bind_wheel)
    df.bind('<Leave>', unbind_wheel)

    act = ttk.Frame(win)
    act.pack(fill='x', padx=10, pady=(0, 4))
    logbox = tk.Text(win, height=5, wrap='none', background='#101418', foreground='#d6e2ee')
    logbox.pack(fill='x', padx=10, pady=(0, 10))

    def log(m):
        logbox.insert('end', m + '\n')
        logbox.see('end')

    def title_of(g):
        return ('%s %s' % (g['kind'], g['key'])) if g.get('kind') else str(g['key'])

    def n_left(g):
        return sum(1 for j in g['jobs'] if not mp3_ok(j['path']))

    def cur_group():
        s = tree.selection()
        return S['groups'][int(s[0])] if s else None

    def update_summary():
        miss = sum(n_left(g) for g in S['groups'])
        summary.config(text='共 %d 組，還缺 %d 個 mp3；已打勾 %d 組' % (len(S['groups']), miss, len(S['done'])))

    def repaint(sel=None):
        if sel is None and tree.selection():
            sel = tree.selection()[0]
        tree.delete(*tree.get_children())
        for i, g in enumerate(S['groups']):
            n = n_left(g)
            first = str(g['jobs'][0]['text']).replace('\n', ' ')
            tree.insert('', 'end', iid=str(i), values=(
                '☑' if str(i) in S['done'] else '☐', title_of(g), '齊了 ✔' if not n else '缺 %d/%d' % (n, len(g['jobs'])),
                g.get('voice', ''), first[:80]))
        if sel is not None and tree.exists(sel):
            tree.selection_set(sel)
        update_summary()

    def copy_to(btn, txt):
        win.clipboard_clear()
        win.clipboard_append(txt)
        win.update()
        o = btn.cget('text')
        btn.config(text='已複製 ✔')
        win.after(1200, lambda: btn.winfo_exists() and btn.config(text=o))

    def open_folder(path):
        try:
            os.makedirs(path, exist_ok=True)
            if sys.platform.startswith('win'):
                os.startfile(path)
            elif sys.platform == 'darwin':
                subprocess.Popen(['open', path])
            else:
                subprocess.Popen(['xdg-open', path])
        except Exception as ex:
            messagebox.showerror('無法開啟資料夾', str(ex), parent=win)

    def show_detail(g):
        for w in inner.winfo_children():
            w.destroy()
        del wraps[:]
        if not g:
            return
        jobs = g['jobs']
        for n, j in enumerate(jobs, 1):
            ok = mp3_ok(j['path'])
            box = ttk.LabelFrame(inner, text='  %d/%d　%s %s  ' % (n, len(jobs), '✔ 已有' if ok else '✖ 缺', j['name']))
            box.pack(fill='x', pady=3, padx=2)
            box.columnconfigure(1, weight=1)
            hint = voice_hint(S['key'], j)
            if hint:
                ttk.Label(box, text='聲音參考', foreground='#555').grid(row=0, column=0, sticky='w', padx=6, pady=(4, 0))
                ttk.Label(box, text=hint, foreground='#555').grid(row=0, column=1, columnspan=3, sticky='w', pady=(4, 0))
            ttk.Label(box, text='文本').grid(row=1, column=0, sticky='nw', padx=6, pady=3)
            lb = tk.Label(box, text=str(j['text']), justify='left', anchor='w', bg='#ffffff', fg='#111111',
                          relief='solid', borderwidth=1, padx=6, pady=4, wraplength=700)
            lb.grid(row=1, column=1, sticky='ew', pady=3)
            wraps.append(lb)
            b = ttk.Button(box, text='複製文本')
            b.configure(command=lambda b=b, t=str(j['text']): copy_to(b, t))
            b.grid(row=1, column=2, columnspan=2, padx=6, sticky='ne', pady=3)
            ttk.Label(box, text='檔名').grid(row=2, column=0, sticky='w', padx=6, pady=3)
            e1 = ttk.Entry(box)
            e1.insert(0, j['name'])
            e1.configure(state='readonly')
            e1.grid(row=2, column=1, sticky='ew', pady=3)
            b = ttk.Button(box, text='複製檔名')
            b.configure(command=lambda b=b, t=j['name']: copy_to(b, t))
            b.grid(row=2, column=2, columnspan=2, padx=6, pady=3)
            folder_path = os.path.abspath(os.path.dirname(str(j['path'])))
            ttk.Label(box, text='資料夾').grid(row=3, column=0, sticky='w', padx=6, pady=(3, 6))
            e2 = ttk.Entry(box)
            e2.insert(0, folder_path)
            e2.configure(state='readonly')
            e2.grid(row=3, column=1, sticky='ew', pady=(3, 6))
            b = ttk.Button(box, text='複製路徑')
            b.configure(command=lambda b=b, t=folder_path: copy_to(b, t))
            b.grid(row=3, column=2, padx=(6, 0), pady=(3, 6))
            ttk.Button(box, text='開啟資料夾', command=lambda p=folder_path: open_folder(p)).grid(row=3, column=3, padx=6, pady=(3, 6))
        canvas.update_idletasks()
        on_canvas(type('E', (), {'width': canvas.winfo_width()})())
        canvas.yview_moveto(0)

    def timing_args(groups):
        """自動帶入：勾選的（沒勾就用目前選取的）「文章」組 → 已存在的 mp3，加上網站根目錄的 daily.json。"""
        gs = groups if groups is not None else [S['groups'][int(i)] for i in sorted(S['done'], key=int) if int(i) < len(S['groups'])]
        if not gs:
            g = cur_group()
            gs = [g] if g else []
        mp3s = []
        for g in gs:
            if g.get('kind') != '文章':
                continue
            for j in g['jobs']:
                if mp3_ok(j['path']) and str(j['path']) not in mp3s:
                    mp3s.append(str(j['path']))
        jp = os.path.join(S['folder'], 'daily.json')
        return (['--json', jp] + mp3s) if (mp3s and os.path.isfile(jp)) else []

    def run_timing(groups=None):
        path = find_script(TIMING_NAME)
        if not path:
            messagebox.showerror('找不到對時程式', '找不到 %s，請放在 json_merge_合併JSON.py 同一個資料夾。' % TIMING_NAME, parent=win)
            return
        kw = {'creationflags': subprocess.CREATE_NEW_CONSOLE} if sys.platform.startswith('win') else {}
        try:
            args = timing_args(groups)
            subprocess.Popen([sys.executable, path] + args, cwd=os.path.dirname(path), **kw)
            if args:
                log('已開啟 %s：自動帶入 %d 個 mp3 → %s（不用再選檔）。' % (TIMING_NAME, len(args) - 2, args[1]))
            else:
                log('已開啟 %s：沒有可自動帶入的 mp3（請先錄好放進資料夾並勾選／選取該組），請在它的視窗手動選 mp3 與 daily.json。' % TIMING_NAME)
        except Exception as ex:
            messagebox.showerror('無法啟動', '%s\n\n%s' % (TIMING_NAME, ex), parent=win)

    def run_scan():
        path = find_script(SCAN_NAME)
        if not path:
            messagebox.showerror('找不到程式', '找不到 %s，請放在 json_merge_合併JSON.py 同一個資料夾。' % SCAN_NAME, parent=win)
            return
        log('執行 %s …' % SCAN_NAME)

        def work():
            try:
                r = subprocess.run([sys.executable, path], cwd=os.path.dirname(path), capture_output=True, text=True,
                                   errors='replace', input='\n')
                out = ((r.stdout or '') + (r.stderr or '')).strip() or '%s 已執行。' % SCAN_NAME
            except Exception as ex:
                out = '執行失敗：%s' % ex
            q.put(out)

        threading.Thread(target=work, daemon=True).start()

    def after_done(g):
        if S['key'] == 'daily':
            if g.get('kind') == '文章':
                if messagebox.askyesno('下一步：對時', '「%s」的 mp3 齊了。\n要現在執行 %s 對時嗎？\n（會開新視窗，自動帶入這個 mp3 與 daily.json）\n\n之後也可以按下方「執行對時」再跑一次。' % (
                        title_of(g), TIMING_NAME), parent=win):
                    run_timing([g])
            else:
                try:
                    speech_module('daily').write_manifest(Path(S['folder']), log)
                except Exception as ex:
                    log('✗ 更新詳解音檔清單失敗：%s' % ex)
        elif messagebox.askyesno('下一步：更新 index.json', '「%s」的 mp3 齊了。\n要執行 %s 更新 index.json 嗎？\n（網頁之後按 Ctrl+F5 重新整理）' % (
                title_of(g), SCAN_NAME), parent=win):
            run_scan()

    def toggle(iid):
        g = S['groups'][int(iid)]
        if iid in S['done']:
            S['done'].discard(iid)
            repaint(iid)
            return
        miss = [j for j in g['jobs'] if not mp3_ok(j['path'])]
        if miss:
            messagebox.showwarning('還有檔案沒放好', '「%s」還缺 %d 個 mp3：\n%s\n\n放進資料夾後，按「重新檢查」再打勾。' % (
                title_of(g), len(miss), '\n'.join('• ' + j['name'] for j in miss[:8]) + ('\n…' if len(miss) > 8 else '')), parent=win)
            repaint(iid)
            show_detail(g)
            return
        S['done'].add(iid)
        repaint(iid)
        after_done(g)

    def on_click(e):
        if tree.identify_region(e.x, e.y) == 'cell' and tree.identify_column(e.x) == '#1':
            iid = tree.identify_row(e.y)
            if iid:
                tree.selection_set(iid)
                toggle(iid)
                return 'break'

    def recheck():
        repaint()
        show_detail(cur_group())
        log('已重新檢查。')

    def load(key_=None, folder_=None, scope_=None):
        if key_ is not None:
            S.update(key=key_, folder=folder_, scope=scope_)
            only_var.set(scope_ is not None)
        only_cb.configure(state='normal' if S['scope'] is not None else 'disabled')
        win.title('手動錄製 mp3 ─ %s' % PROFILES[S['key']].title)
        head_var.set('題庫：%s　　資料夾：%s' % (PROFILES[S['key']].title, os.path.join(S['folder'], 'audio')))
        timing_btn.configure(state='normal' if S['key'] == 'daily' else 'disabled')
        groups = []
        try:
            sm = speech_module(S['key'])
            groups = sm.build_plan(Path(S['folder']))
            note = getattr(sm, 'note', lambda: '')()
            if note:
                log('※ ' + note)
        except Exception as ex:
            messagebox.showerror('無法讀取待錄清單', '%s' % ex, parent=win)
        sc = S['scope'] if (only_var.get() and S['scope'] is not None) else None
        S['groups'] = [g for g in groups if g.get('jobs') and in_scope(S['key'], g, sc)]
        S['done'] = set()
        repaint()
        show_detail(None)
        if S['groups']:
            tree.selection_set('0')
        else:
            log('✔ 沒有缺的 mp3。')

    ttk.Button(act, text='重新檢查', command=recheck).pack(side='left')
    ttk.Button(act, text='重新載入清單', command=lambda: load()).pack(side='left', padx=6)
    ttk.Button(act, text='關閉', command=win.destroy).pack(side='right')
    ttk.Button(act, text='執行 scan_audio_更新音檔索引.py', command=run_scan).pack(side='right', padx=6)
    timing_btn = ttk.Button(act, text='執行對時（daily_timestamps_文章對時.py）', command=run_timing)
    timing_btn.pack(side='right')

    tree.bind('<Button-1>', on_click)
    tree.bind('<<TreeviewSelect>>', lambda e: show_detail(cur_group()))

    def poll():
        try:
            while True:
                log(q.get_nowait())
        except queue.Empty:
            pass
        if win.winfo_exists():
            win.after(150, poll)

    state['rec_win'] = {'win': win, 'load': load}
    load()
    poll()


_TIMING = {}


def timing_module():
    """載入 daily_timestamps_文章對時.py（只借它的 切句與對時函式，不會執行它的主程式）。"""
    if 'm' not in _TIMING:
        p = find_script(TIMING_NAME)
        if not p:
            raise FileNotFoundError('找不到 %s（請放在 json_merge_合併JSON.py 同一個資料夾）' % TIMING_NAME)
        _TIMING['m'] = _load_script('toeic_timing_review', p)
    return _TIMING['m']


MAIN_NAMES = {p.main_name.lower() for p in PROFILES.values()}
TITLE_OF = {k: v.title for k, v in PROFILES.items()}


def kind_of(e):
    """依欄位判斷這筆題目屬於哪個題庫；看不出來回傳 None。"""
    if not isinstance(e, dict):
        return None
    if 'qid' in e and 'status' in e:
        return 'reports'
    if 'word' in e and 'q' in e and 'type' in e:
        return 'deep'
    if 'word' in e and 'topic' in e and 'reg' in e:
        return 'vtags'
    if 'explain' in e and 'id' in e:
        return 'explain'
    if 'stem' in e and 'opts' in e:
        return 'quiz'
    if 'week' in e or 'passage' in e:
        return 'daily'
    if 'sentence' in e and 'distractors' in e:
        return 'part5'
    if isinstance(e.get('docs'), list) and 'questions' in e and 'format' in e:
        return 'part7'
    if 'body' in e and 'head' in e and 'questions' in e:
        return 'part6'
    if 'script' in e or e.get('form') == 'talk':
        return 'part4'
    if 'dialogue' in e or 'questions' in e:
        return 'part3'
    if 'qtype' in e:
        return 'part2'
    if 'image' in e or 'photo_type' in e:
        return 'photo'
    return None


# ───────────────────────── 分析與合併（與介面無關） ─────────────────────────

def is_ext_data(data):
    """整個檔案是不是延伸單字清單（w1d1_ext.json）。內容很明確，選錯種類也以內容為準。"""
    xs = data if isinstance(data, list) else [data]
    return bool(xs) and all(Daily.is_ext(x) for x in xs)


def is_ext_file(path):
    try:
        data, err = read_json(path)
    except (OSError, ValueError):
        return False
    return not err and is_ext_data(data)


def tool_mtime():
    try:
        return os.path.getmtime(os.path.abspath(__file__))
    except OSError:
        return None


TOOL_MTIME = tool_mtime()   # 開啟時的程式版本：之後程式檔被更新，視窗裡跑的還是舊版


def analyze(P, path, ctx_base, items):
    """分析一個副檔。回傳 dict：path / name / fatal / entries[(entry, errors, warnings)]。"""
    info = {'path': path, 'name': os.path.basename(path), 'fatal': None, 'entries': []}
    try:
        data, err = read_json(path)
    except Exception as ex:
        info['fatal'] = '無法讀取：%s' % ex
        return info
    if err:
        info['fatal'] = err
        return info
    if P.name == 'daily' and isinstance(data, dict) and isinstance(data.get('levels'), list):
        data, err = expand_levels(data, items)   # 等級統一檔 → 展開成各篇的等級補丁
        if err:
            info['fatal'] = err
            return info
    if P.name != 'daily' and is_ext_data(data):
        info['fatal'] = '這是延伸單字清單，請把上方切換成「自動判斷」或「每日文章」再合併'
        return info
    entries, err = P.get_entries(data)
    if err:
        info['fatal'] = err
        return info
    if not entries:
        info['fatal'] = '檔案內沒有任何題目'
        return info
    single = len(entries) == 1
    unified = P.name == 'daily' and isinstance(data, dict) and 'levels' in data
    info['levels'] = {}   # 沿用題庫等級的說明：{題目的鍵: [說明…]}
    for e in entries:
        k = kind_of(e)
        if k and k != P.name:
            er, wa = ['這是「%s」的題目，請在上方切換成「%s」再合併' % (TITLE_OF[k], TITLE_OF[k])], []
        else:
            ctx = dict(ctx_base, name=info['name'], single=single)
            er, wa = P.validate(e, ctx)
            if P.name == 'daily' and not er and not unified:   # 等級統一檔是特地要改等級的，不套用
                info['levels'][P.key(e)] = harmonize_levels(e, items)
        info['entries'].append((e, er, wa))
    return info


LV_NOTES = {}   # 這次合併沿用題庫等級的說明：{題目的鍵: [說明…]}，給確認視窗顯示


def plan_merge(P, paths, items, data):
    """規劃合併內容，回傳 dict：batch / add / replace / same / skipped / warned / file_ok / dups。"""
    ctx_base = P.make_ctx(items, data)
    existing = {P.key(x): x for x in items if isinstance(x, dict)}
    batch, skipped, file_ok, warned = {}, [], {}, 0
    more = {}
    LV_NOTES.clear()
    for p in paths:
        info = analyze(P, p, ctx_base, items)
        file_ok[p] = True
        if info['fatal']:
            skipped.append((info['name'], info['fatal']))
            file_ok[p] = False
            continue
        for e, er, wa in info['entries']:
            if er:
                skipped.append((info['name'] + ' ' + P.label_of(e), '；'.join(er[:3]) + ('…' if len(er) > 3 else '')))
                file_ok[p] = False
                continue
            k = P.key(e)
            if k in batch:
                skipped.append((info['name'] + ' ' + P.label_of(e), '與本次另一個檔案重複（%s）' % os.path.basename(batch[k][1])))
                file_ok[p] = False
                continue
            warned += 1 if wa else 0
            if k in info['levels']:   # 再比一次同一批前面的檔案
                LV_NOTES[k] = info['levels'][k] + harmonize_levels(e, items, more)
            batch[k] = (e, p)
    same = sorted((k for k in batch if k in existing and P.same_content(existing[k], batch[k][0])), key=P.key_sort)
    add = sorted((k for k in batch if k not in existing), key=P.key_sort)
    replace = sorted((k for k in batch if k in existing and k not in same), key=P.key_sort)
    for k in same:
        del batch[k]

    dups = {}
    if P.has_dups:   # 問句與既有題目（或本批較前面的題目）雷同 → 交給使用者決定
        refs = [(P.key(x), P.describe(x)) for x in items if isinstance(x, dict) and P.key(x) not in batch]
        for k in sorted(batch, key=P.key_sort):
            hit = P.find_dups(batch[k][0], refs)
            if hit:
                dups[k] = hit
            refs.append((k, P.describe(batch[k][0])))
    return {'batch': batch, 'add': add, 'replace': replace, 'same': same, 'skipped': skipped,
            'warned': warned, 'file_ok': file_ok, 'dups': dups, 'existing': existing}


def drop_keys(plan, keys, reason):
    """把某些題目從計畫中拿掉（該副檔不會被移到 merged）。"""
    for k in keys:
        if k not in plan['batch']:
            continue
        e, p = plan['batch'].pop(k)
        plan['file_ok'][p] = False
        plan['skipped'].append((os.path.basename(p) + ' ' + str(k), reason))
    plan['add'] = [k for k in plan['add'] if k in plan['batch']]
    plan['replace'] = [k for k in plan['replace'] if k in plan['batch']]


def main_file(P):
    """主檔位置：先找根目錄，沒有再找 exam/（多益考題區 part1～7.json 收在那裡）。"""
    p = os.path.join(BASE, P.main_name)
    q = os.path.join(BASE, 'exam', P.main_name)
    return q if not os.path.isfile(p) and os.path.isfile(q) else p


def empty_main(name):
    """第一次使用、主檔還不存在時的空主檔；沒有預設內容的題庫回傳 None。"""
    return {'quiz': {'_spec': QUIZ_SPEC, 'items': []}, 'vtags': {'_spec': VT_DEFAULT_SPEC, 'items': []},
            'explain': {'items': []}, 'deep': {'items': []}, 'reports': {'items': []}}.get(name)


def ensure_main(P):
    """主檔位置；不存在而且可以自動建立的就先建立。"""
    p, data = main_file(P), empty_main(P.name)
    if data and not os.path.isfile(p):
        try:
            write_main(p, data, compact=P.compact)
        except OSError:
            pass
    return p


def proj_root(main_path):
    """主檔所在的專案根目錄；主檔在 exam/ 時回傳上一層（backup、audio 都在根目錄）。"""
    d = os.path.dirname(os.path.abspath(main_path))
    return os.path.dirname(d) if os.path.basename(d).lower() == 'exam' else d


def backup_main(main_path, prefix):
    d = os.path.join(proj_root(main_path), 'backup')
    os.makedirs(d, exist_ok=True)
    dst = os.path.join(d, '%s_%s.json' % (prefix, datetime.now().strftime('%Y%m%d_%H%M%S')))
    shutil.copy2(main_path, dst)
    return dst


def dump_lines(data):
    """一筆一行的 JSON（daily.json、quiz_items.json 用）：文章的每個欄位一行、每個單字詳解一行，不縮排，大小和壓成一行差不多。
    目的：兩台電腦改到不同的字時 Git 能自動合併，也看得出改了哪個字。逗號放在行首，新增一筆才不會動到上一行。
    daily_timestamps、remove_extra、全.py 寫 daily.json 時都借用這個函式，排版只在這裡維護一份。"""
    J = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':'))

    def rows(a, one):
        return '[\n' + '\n,'.join(one(o) for o in a) + '\n]' if a else '[]'

    def field(v):       # 物件陣列（extra_vocab、vocab、questions、timing…）→ 一筆一行；其他值一行
        return rows(v, J) if isinstance(v, list) and v and all(isinstance(o, dict) for o in v) else J(v)

    def item(o):
        if isinstance(o, dict) and ('passage' in o or 'extra_vocab' in o):
            return '{' + '\n,'.join(J(k) + ':' + field(v) for k, v in o.items()) + '}'
        return J(o)
    if isinstance(data, list):
        return rows(data, item) + '\n'
    return '{' + '\n,'.join(J(k) + ':' + (rows(v, item) if k == 'items' and isinstance(v, list) else J(v)) for k, v in data.items()) + '}\n'


def write_main(main_path, data, compact=False):
    """compact=True：一筆一行、不縮排（daily.json、quiz_items.json；daily.json 不論怎麼呼叫都用這種）。寫入前先確認讀回來完全相同。"""
    compact = compact or os.path.basename(main_path).lower() == 'daily.json'
    tmp = main_path + '.tmp'
    if compact:
        text = dump_lines(data)
        if json.loads(text) != json.loads(json.dumps(data)):
            raise ValueError('寫入前檢查失敗：排版後的內容和原本不同，主檔沒有修改')
    else:
        text = json.dumps(data, ensure_ascii=False, indent=2) + '\n'
    with open(tmp, 'w', encoding='utf-8', newline='\n' if compact else None) as f:
        f.write(text)
    os.replace(tmp, main_path)
    if os.path.basename(main_path).lower() == 'daily.json':
        write_ver(main_path)


def write_ver(main_path):
    """daily-ver.txt：daily.json 的「大小 識別碼」。手機靠它知道題庫有沒有新版（dailydata.js），沒有新版就不用重新下載。
    用程式直接改 daily.json（沒經過 write_main）時，要再呼叫這個函式，或執行 scan_audio_更新音檔索引.py。"""
    with open(main_path, 'rb') as f:
        b = f.read().replace(b'\r\n', b'\n')   # 網站上的檔案是 LF
    line = '%d %s\n' % (len(b), hashlib.sha256(b).hexdigest()[:16])
    p = os.path.join(os.path.dirname(os.path.abspath(main_path)), 'daily-ver.txt')
    try:
        with open(p, encoding='ascii') as f:
            if f.read() == line:
                return
    except (OSError, ValueError):
        pass
    with open(p, 'w', encoding='ascii', newline='\n') as f:
        f.write(line)


def move_to_merged(path):
    d = os.path.join(os.path.dirname(path), 'merged')
    os.makedirs(d, exist_ok=True)
    dst = os.path.join(d, os.path.basename(path))
    if os.path.exists(dst):
        stem, ext = os.path.splitext(dst)
        dst = '%s_%s%s' % (stem, datetime.now().strftime('%H%M%S'), ext)
    shutil.move(path, dst)
    return dst


LAST_MERGE_NOTES = []
LAST_MERGE_INFO = []


# ---------- 合併後自動標記重錄（auto_speech_產生語音mp3.py 會讀 audio-redo*.json）----------
MERGE_REDO_NAME = 'audio-redo-merge.json'


def _redo_text_key(t):   # 和 auto_speech_產生語音mp3.py 的 text_key 一致
    return re.sub(r"[^a-z0-9$%\u00c0-\u024f\u4e00-\u9fff]+", " ", str(t or "").lower()).strip()


def mark_redo_after_merge(P, main_path, old_by_key, out):
    """比對合併前後：句子改了、而且 mp3 已經存在 → 寫進重錄清單。失敗只提醒，不影響合併。"""
    try:
        if not hasattr(P, 'xkey'):
            return
        root = proj_root(main_path)
        try:
            with open(os.path.join(root, 'voices-log.json'), encoding='utf-8-sig') as f:
                log = json.load(f).get('files') or {}
        except (OSError, ValueError, AttributeError):
            log = {}
        found = []
        for item in out:
            old = old_by_key.get(P.key(item)) if isinstance(item, dict) else None
            if not old:
                continue
            olds = {P.xkey(o): o for o in (old.get('extra_vocab') or []) if isinstance(o, dict)}
            for nv in item.get('extra_vocab') or []:
                ov = olds.get(P.xkey(nv)) if isinstance(nv, dict) else None
                if not ov:
                    continue
                a, b = audio_slots(ov), audio_slots(nv)
                base = _slot_slug(ov.get('text') or nv.get('text'))
                for slot in a:
                    if slot not in b or _redo_text_key(a[slot]) == _redo_text_key(b[slot]):
                        continue   # 被刪掉的位置不標：否則會照舊文字重錄出孤兒檔
                    rel = 'audio/daily/vocab/%s_%s.mp3' % (base, slot.lstrip('_'))
                    said = (log.get(rel) or {}).get('text')
                    if os.path.isfile(os.path.join(root, rel)) and not (said and _redo_text_key(said) == _redo_text_key(b[slot])):
                        found.append(rel)
        if not found:
            return
        path = os.path.join(root, MERGE_REDO_NAME)
        files = {}
        if os.path.isfile(path):
            with open(path, encoding='utf-8-sig') as f:
                files = json.load(f).get('files') or {}
        now = int(time.time() * 1000)
        found = sorted(set(found))
        files.update({rel: now for rel in found})
        with open(path, 'w', encoding='utf-8') as f:
            json.dump({'files': files}, f, ensure_ascii=False, indent=1)
        LAST_MERGE_INFO.append('🚩 已標記 %d 個音檔重錄（%s）。下一步：auto_speech_產生語音mp3.py 視窗按「重錄已標記」，或執行 python auto_speech_產生語音mp3.py --marked。'
                               % (len(found), MERGE_REDO_NAME))
        LAST_MERGE_INFO.extend('   • ' + os.path.basename(r) for r in found[:15])
        if len(found) > 15:
            LAST_MERGE_INFO.append('   …其餘略')
    except Exception as ex:
        LAST_MERGE_INFO.append('⚠ 自動標記重錄失敗（合併本身已完成）：%s' % ex)


def apply_merge(P, main_path, data, items, keep):
    """備份 → 合併 → 排序 → 寫回主檔。回傳備份檔路徑。"""
    bak = backup_main(main_path, P.backup_prefix)
    global LAST_MERGE_NOTES
    del LAST_MERGE_INFO[:]
    new_by_key = {k: v[0] for k, v in keep.items()}
    old_by_key = {P.key(x): copy.deepcopy(x) for x in items if isinstance(x, dict)}   # 深拷貝：finalize 會就地改文章，版本備份要的是改之前的樣子
    state = P.before_write(main_path, new_by_key, old_by_key)   # 先把舊版複製進 _trash（還沒動主檔，失敗不會丟資料）
    token = P.merge_prepare(new_by_key)
    out = [x for x in items if not (isinstance(x, dict) and P.key(x) in new_by_key)]
    for k in sorted(new_by_key, key=P.key_sort):
        e = new_by_key[k]
        P.finalize(e, old_by_key.get(k))
        out.append(e)
    LAST_MERGE_NOTES = P.merge_finish(out, token) or []
    P.sort_items(out)
    if isinstance(data, list):
        data = out
    else:
        data['items'] = out
    try:
        write_main(main_path, data, compact=P.compact)
    except Exception:
        P.abort_write(state)
        raise
    P.after_write(state)   # 主檔寫成功之後，才移走舊音檔、更新 trash-index.json
    mark_redo_after_merge(P, main_path, old_by_key, out)
    return bak


# ───────────────────────── 模擬合併（只算不寫：預覽會改到什麼） ─────────────────────────

def simulate_merge(P, data, items, keep):
    """跑一次和 apply_merge 相同的合併步驟，但全部在複本上：不備份、不寫主檔、不動音檔。回傳 (合併後的 items, 合併時的提醒)。"""
    global LAST_MERGE_INFO
    saved = list(LAST_MERGE_INFO)
    del LAST_MERGE_INFO[:]
    try:
        items = copy.deepcopy(items)
        new_by_key = {k: copy.deepcopy(v[0]) for k, v in keep.items()}
        old_by_key = {P.key(x): copy.deepcopy(x) for x in items if isinstance(x, dict)}
        token = P.merge_prepare(new_by_key)
        out = [x for x in items if not (isinstance(x, dict) and P.key(x) in new_by_key)]
        for k in sorted(new_by_key, key=P.key_sort):
            e = new_by_key[k]
            P.finalize(e, old_by_key.get(k))
            out.append(e)
        notes = list(P.merge_finish(out, token) or [])
        return out, list(LAST_MERGE_INFO) + notes
    finally:
        del LAST_MERGE_INFO[:]
        LAST_MERGE_INFO.extend(saved)


_ID_KEYS = ('text', 'word', 'phrase', 'id')   # 陣列裡用來認「同一筆」的欄位（只用在 extra_vocab、vocab、usages）
_KEYED_LISTS = ('extra_vocab', 'vocab', 'usages', 'ext_words')


def _brief(v, lim=300):
    if isinstance(v, str):
        t = v
    elif isinstance(v, dict):
        head = next((v[k] for k in ('text', 'word', 'phrase', 'w', 'en', 'q', 'zh') if isinstance(v.get(k), str)), None)
        t = ('%s　%s' % (head, v.get('zh') if isinstance(v.get('zh'), str) and v.get('zh') != head else '')) if head else json.dumps(v, ensure_ascii=False)
    else:
        t = json.dumps(v, ensure_ascii=False)
    return t if len(t) <= lim else t[:lim] + '…'


def _list_ids(xs):
    ids = []
    for o in xs:
        k = next((str(o[f]).strip().lower() for f in _ID_KEYS if isinstance(o, dict) and o.get(f)), None)
        if k is None or k in ids:
            return None
        ids.append(k)
    return ids


def diff_values(old, new, path=(), field=''):
    """逐欄位比對 → [(類型 'add'｜'del'｜'chg'｜'info', 路徑, 舊值, 新值)]。一般陣列依「第幾筆」比（音檔就是依第幾筆命名）。"""
    if old == new:
        return []
    if field in ('timing', 'prosody'):
        n = lambda v: len(v) if isinstance(v, (list, dict)) else 0
        return [('info', path, None, '資料有變動（%d 筆 → %d 筆）' % (n(old), n(new)))]
    out = []
    if isinstance(old, dict) and isinstance(new, dict):
        for k in list(old) + [k for k in new if k not in old]:
            if k not in new:
                out.append(('del', path + (k,), old[k], None))
            elif k not in old:
                out.append(('add', path + (k,), None, new[k]))
            else:
                out += diff_values(old[k], new[k], path + (k,), k)
        return out
    if isinstance(old, list) and isinstance(new, list):
        a, b = (_list_ids(old), _list_ids(new)) if field in _KEYED_LISTS else (None, None)
        if a is not None and b is not None:
            for i, k in enumerate(a):
                if k not in b:
                    out.append(('del', path + (k,), old[i], None))
                else:
                    out += diff_values(old[i], new[b.index(k)], path + (k,), '')
            out += [('add', path + (k,), None, new[i]) for i, k in enumerate(b) if k not in a]
            if [k for k in a if k in b] != [k for k in b if k in a]:
                out.append(('info', path, None, '順序有調整'))
            return out
        for i in range(max(len(old), len(new))):
            p = path + ('第%d筆' % (i + 1),)
            if i >= len(new):
                out.append(('del', p, old[i], None))
            elif i >= len(old):
                out.append(('add', p, None, new[i]))
            else:
                out += diff_values(old[i], new[i], p, field)
        return out
    return [('chg', path, old, new)]


FIELD_ZH = {'passage': '英文文稿', 'zh': '中文翻譯', 'timing': '對時資料', 'prosody': '對時用的 mp3 紀錄', 'questions': '隨堂測驗題', 'presentation_phrases': '簡報句型', 'level': '等級',
            'tag': '標題', 'subtopic': '子題材', 'type': '文章類型', 'edited': '修改日期', 'review_pending': '「待檢查」標記', 'project': '專案名稱', 'book': '所在的本',
            'extra_vocab': '單字詳解', 'vocab': '核心單字', 'ext_words': '延伸單字'}


def change_summary(P, data, items, keep):
    """確認視窗用的文字：照實際差異列出會新增、修改、刪除什麼（只看主檔已有的題目）。→ (行, 是否會修改或刪除)。只在複本上試算。"""
    out, _ = simulate_merge(P, data, items, keep)
    old = {P.key(x): x for x in items if isinstance(x, dict)}
    new = {P.key(x): x for x in out if isinstance(x, dict)}
    cut = lambda ws, n=20: '、'.join(ws[:n]) + ('…等 %d 個' % len(ws) if len(ws) > n else '')
    lines, risky = [], False
    for k in sorted(set(old), key=P.key_sort):
        a, b = old[k], new.get(k)
        if a == b:
            continue
        lines.append('%s　%s%s' % (P.fmt_key(k), P.describe(a), '' if k in keep else '（同一個字只留一份詳解，連帶變動）'))
        if b is None:
            lines.append('   ⚠ 刪除整筆')
            risky = True
            continue
        added, words, other = {}, {}, {}   # 整筆新增的字、內容有變的字、其他欄位
        for typ, path, x, y in diff_values(a, b):
            fld = path[0]
            if P.name == 'daily' and fld in _KEYED_LISTS + ('ext_words',) and len(path) == 1 and typ in ('add', 'del') and isinstance(y if typ == 'add' else x, list):
                ws = [str(o.get('text') or o.get('word') or '') if isinstance(o, dict) else str(o) for o in (y if typ == 'add' else x)]
                if typ == 'add':
                    added.setdefault(fld, []).extend(ws)
                else:
                    words.setdefault(fld, {}).update({w: {'gone'} for w in ws})
            elif P.name == 'daily' and fld in _KEYED_LISTS and len(path) == 2 and typ in ('add', 'del') and not str(path[1]).startswith('第'):
                if typ == 'add':
                    added.setdefault(fld, []).append(str(path[1]))
                else:
                    words.setdefault(fld, {})[str(path[1])] = {'gone'}
            elif P.name == 'daily' and fld in _KEYED_LISTS and len(path) >= 2:
                words.setdefault(fld, {}).setdefault(str(path[1]), set()).add(typ)
            else:
                other.setdefault(fld, set()).add(typ)
        for fld, ws in added.items():
            lines.append('   ＋ 新增%s %d 個：%s' % (FIELD_ZH.get(fld, fld), len(ws), cut(ws)))
        for fld, m in words.items():
            nm = FIELD_ZH.get(fld, fld)
            for t, ws in (('   ＋ 補充%s %d 個（只加內容，原有的不動）：%s', [w for w, c in m.items() if c == {'add'}]),
                          ('   ⚠ 修改%s %d 個：%s', [w for w, c in m.items() if c != {'add'} and 'gone' not in c]),
                          ('   ⚠ 刪除%s %d 個：%s', [w for w, c in m.items() if 'gone' in c])):
                if ws:
                    lines.append(t % (nm, len(ws), cut(ws)))
                    risky = risky or '⚠' in t
        for t, fs in (('   ＋ 新增欄位：%s', [f_ for f_, c in other.items() if c == {'add'}]),
                      ('   ⚠ 修改：%s', [f_ for f_, c in other.items() if c not in ({'add'}, {'del'})]),
                      ('   ⚠ 刪除：%s', [f_ for f_, c in other.items() if c == {'del'} and f_ != 'review_pending'])):
            if fs:
                lines.append(t % cut([FIELD_ZH.get(f_, str(f_)) for f_ in fs]))
                risky = risky or '⚠' in t
        if other.get('review_pending') == {'del'}:
            lines.append('   • 清除「待檢查」標記')
    return lines, risky


def preview_changes(P, data, items, keep):
    """→ (sections, 提醒)；sections＝[(標題, 'new'｜'del'｜'chg', 差異清單)]。"""
    out, notes = simulate_merge(P, data, items, keep)
    old = {P.key(x): x for x in items if isinstance(x, dict)}
    new = {P.key(x): x for x in out if isinstance(x, dict)}
    secs = []
    for k in sorted(set(old) | set(new), key=P.key_sort):
        a, b = old.get(k), new.get(k)
        if a == b:
            continue
        lab = '%s　%s' % (P.fmt_key(k), P.describe(b if b is not None else a))
        if a is None:
            secs.append((lab, 'new', [('add', (f,), None, v) for f, v in b.items()]))
        elif b is None:
            secs.append((lab, 'del', []))
        else:
            secs.append((lab, 'chg', diff_values(a, b)))
    return secs, notes


def open_preview(root, title, secs, notes, audio_notes, skipped, on_merge):
    """模擬合併的結果視窗：紅底刪除線＝舊內容、綠底＝新內容；可搜尋。"""
    import tkinter as tk
    from tkinter import ttk
    win = tk.Toplevel(root)
    win.title('模擬合併預覽（尚未寫入任何檔案）─ ' + title)
    win.geometry('1050x720')
    bar = ttk.Frame(win, padding=(10, 10, 10, 4))
    bar.pack(fill='x')
    ttk.Label(bar, text='搜尋：').pack(side='left')
    q = tk.StringVar()
    ent = ttk.Entry(bar, textvariable=q, width=36)
    ent.pack(side='left')
    msg = tk.StringVar()
    foot = ttk.Frame(win, padding=10)
    foot.pack(side='bottom', fill='x')
    box = ttk.Frame(win, padding=(10, 0))
    box.pack(fill='both', expand=True)
    t = tk.Text(box, wrap='word', relief='solid', borderwidth=1, padx=8, pady=6)
    sb = ttk.Scrollbar(box, orient='vertical', command=t.yview)
    t.configure(yscrollcommand=sb.set)
    t.pack(side='left', fill='both', expand=True)
    sb.pack(side='right', fill='y')
    t.tag_configure('h', font=(None, 11, 'bold'), spacing1=12, spacing3=4)
    t.tag_configure('path', foreground='#475569', font=(None, 9, 'bold'))
    t.tag_configure('old', background='#fee2e2', foreground='#991b1b')
    t.tag_configure('new', background='#dcfce7', foreground='#166534')
    t.tag_configure('delw', background='#fca5a5', overstrike=True)
    t.tag_configure('addw', background='#86efac')
    t.tag_configure('audio', background='#fae8ff', foreground='#86198f')
    t.tag_configure('dim', foreground='#64748b')
    t.tag_configure('hit', background='#fde047', foreground='#000000')

    def words(a, b):
        sp = lambda x: re.findall(r'[A-Za-z0-9\']+|\s+|.', x, re.S)
        x, y = sp(a), sp(b)
        ops = difflib.SequenceMatcher(None, x, y, autojunk=False).get_opcodes()
        for side, base, mark, parts, name in ((0, 'old', 'delw', x, '舊'), (1, 'new', 'addw', y, '新')):
            t.insert('end', '    %s：' % name, 'dim')
            for op, i1, i2, j1, j2 in ops:
                seg = ''.join(parts[j1:j2] if side else parts[i1:i2])
                if seg:
                    t.insert('end', seg, (base,) if op == 'equal' else (base, mark))
            t.insert('end', '\n')

    n = {'add': 0, 'del': 0, 'chg': 0, 'info': 0}
    for _, _, ds in secs:
        for d in ds:
            n[d[0]] += 1
    t.insert('end', '這是模擬結果，主檔和音檔都還沒有任何變動。\n', 'dim')
    t.insert('end', '受影響 %d 筆；欄位新增 %d、修改 %d、刪除 %d。\n' % (len(secs), n['add'], n['chg'], n['del']))
    if audio_notes:
        t.insert('end', '音檔與合併說明\n', 'h')
        for line in audio_notes:
            t.insert('end', line + '\n', 'audio' if '✖' in line else ())
    if notes:
        t.insert('end', '合併時的提醒\n', 'h')
        for line in notes:
            t.insert('end', '• %s\n' % line)
    if skipped:
        t.insert('end', '不會合併（略過）\n', 'h')
        for s_ in skipped:
            t.insert('end', '• %s：%s\n' % s_, 'old')
    if not secs:
        t.insert('end', '\n合併後主檔內容不會有任何變化。\n', 'h')
    for lab, kind, ds in secs:
        t.insert('end', '%s　%s\n' % ({'new': '【新增】', 'del': '【移除】', 'chg': '【修改】'}[kind], lab), 'h')
        for typ, path, a, b in ds:
            t.insert('end', '  %s\n' % ' › '.join(str(p) for p in path), 'path')
            if typ == 'chg' and isinstance(a, str) and isinstance(b, str):
                words(a, b)
                continue
            if typ == 'info':
                t.insert('end', '    %s\n' % b, 'dim')
                continue
            if typ in ('del', 'chg'):
                t.insert('end', '    舊：', 'dim')
                t.insert('end', _brief(a) + '\n', 'old')
            if typ in ('add', 'chg'):
                t.insert('end', '    新：', 'dim')
                t.insert('end', _brief(b, 600) + '\n', 'new')
    t.configure(state='disabled')

    pos = {'q': None, 'at': '1.0'}

    def find(_=None):
        s_ = q.get().strip()
        t.tag_remove('hit', '1.0', 'end')
        if not s_:
            msg.set('')
            return
        if s_ != pos['q']:
            pos.update(q=s_, at='1.0')
        i = t.search(s_, pos['at'], stopindex='end', nocase=True) or t.search(s_, '1.0', stopindex='end', nocase=True)
        if not i:
            msg.set('找不到')
            return
        end = '%s+%dc' % (i, len(s_))
        t.tag_add('hit', i, end)
        t.tag_raise('hit')
        t.see(i)
        pos['at'] = end
        msg.set('')

    ttk.Button(bar, text='找下一個', command=find).pack(side='left', padx=6)
    ttk.Label(bar, textvariable=msg).pack(side='left')
    ent.bind('<Return>', find)

    def go():
        win.destroy()
        on_merge()

    ttk.Button(foot, text='關閉（不合併）', command=win.destroy).pack(side='right')
    ttk.Button(foot, text='前往合併…', command=go).pack(side='right', padx=8)
    ttk.Label(foot, text='紅底＝舊內容　綠底＝新內容　紫底＝mp3 會對不上', foreground='#64748b').pack(side='left')
    return win


def folder_jsons(folder):
    """資料夾「直接底下」的 .json 檔（不含子資料夾、不含隱藏檔），新的排前面。"""
    try:
        names = os.listdir(folder)
    except OSError:
        return []
    out = []
    for n in names:
        p = os.path.join(folder, n)
        if n.lower().endswith('.json') and not n.startswith('.') and os.path.isfile(p):
            out.append(p)
    return sorted(out, key=lambda q: (os.path.getmtime(q), q), reverse=True)


def cleanup_targets(main_path):
    """backup／merged 資料夾可能在主檔旁邊，也可能在程式所在資料夾；兩處都找（去重）。"""
    roots, seen = [], set()
    for r in (proj_root(main_path) if main_path else None, BASE):
        if r and os.path.normcase(os.path.abspath(r)) not in seen:
            seen.add(os.path.normcase(os.path.abspath(r)))
            roots.append(os.path.abspath(r))
    return {sub: [d for d in (os.path.join(r, sub) for r in roots) if os.path.isdir(d)] for sub in ('backup', 'merged')}


def delete_files(paths):
    """逐一刪除，回傳（成功數, 釋放的位元組, 失敗清單）。"""
    ok, size, bad = 0, 0, []
    for p in paths:
        try:
            s = os.path.getsize(p)
            os.remove(p)
            ok += 1
            size += s
        except OSError as ex:
            bad.append('%s（%s）' % (os.path.basename(p), ex))
    return ok, size, bad


def fmt_size(n):
    return '%.1f MB' % (n / 1048576.0) if n >= 1048576 else '%.0f KB' % (n / 1024.0)


def list_candidates(P, folder, main_path):
    found = []
    try:
        names = sorted(os.listdir(folder))
    except OSError:
        names = []
    for n in names:
        p = os.path.join(folder, n)
        if (n.lower().endswith('.json') or TAGS_RE.search(n)) and os.path.isfile(p) and not n.startswith('.') \
                and n.lower() not in MAIN_NAMES and os.path.abspath(p) != main_path and P.is_candidate(n):
            found.append(os.path.abspath(p))
    return found


# ---------- 自動判斷副檔種類：檔名和內容都對得上才算確定 ----------
SITE_JSON = {'audio_check_cache.json', 'audio-renames.json', 'azure-usage.json', 'deep-audio.json', 'kokoro-voices.json', 'site_files.json',
             'trash-index.json', 'vocab_index.json', 'voices-log.json', 'bank_marks.json'}   # 網站自己用的檔案，不是副檔


def name_kinds(fname):
    """檔名像哪些題庫的副檔。"""
    ks = [k for k in ORDER if PROFILES[k].is_candidate(fname) and PROFILES[k].is_auto(fname)]
    return [k for k in ks if k != 'daily'] or ks   # w1d1_explain.json 也符合 daily 的檔名規則：以較明確的為準


def content_kind(data):
    """內容是哪個題庫的副檔；看不出來、或混了好幾種，回傳 None。"""
    if isinstance(data, dict):
        if isinstance(data.get('levels'), list):   # 等級統一檔
            return 'daily'
        for k, prof in (('quiz_items', 'quiz'), ('reports', 'reports'), ('explains', 'explain'), ('words', 'vtags')):
            if isinstance(data.get(k), (list, dict)) and 'week' not in data:
                return prof
        data = next((data[k] for k in ('items', 'week_entries', 'entries') if isinstance(data.get(k), list)), [data])
    ks = {kind_of(x) for x in data} if isinstance(data, list) else set()
    return ks.pop() if len(ks) == 1 else None


def detect_kind(path):
    """→ (種類, 不確定的原因)。種類 None 而且原因是空的＝不是副檔；有原因＝不要自動合併，讓使用者自己選。"""
    name = os.path.basename(path)
    if name.lower() in SITE_JSON or name.lower().startswith(('ref_', 'audio-redo')) or '_current' in name.lower():
        return None, ''
    named = name_kinds(name)
    if not named and os.path.getsize(path) > 3 * 1024 * 1024:   # 檔名不像副檔的大檔：不讀
        return None, ''
    try:
        data, err = read_json(path)
    except (OSError, ValueError) as ex:
        data, err = None, str(ex)
    if err:
        return (named[0], '') if len(named) == 1 else (None, err)   # 檔名很明確：交給檢查去顯示哪裡壞掉
    k = content_kind(data)
    if not k:
        return None, '檔名像「%s」，但內容看不出是哪一種' % TITLE_OF[named[0]] if named else ''
    if named and k not in named:
        return None, '檔名像「%s」，內容卻像「%s」' % (TITLE_OF[named[0]], TITLE_OF[k])
    return k, '' if named else '檔名看不出種類，內容像「%s」' % TITLE_OF[k]


def list_auto(folder):
    """自動判斷模式的副檔清單：[(路徑, 種類, 不確定的原因)]，依題庫順序（詳解先合併，考題與分類才對得到字）。"""
    try:
        names = sorted(os.listdir(folder))
    except OSError:
        return []
    out = []
    for n in names:
        p = os.path.abspath(os.path.join(folder, n))
        if (n.lower().endswith('.json') or TAGS_RE.search(n)) and not n.startswith('.') and n.lower() not in MAIN_NAMES and os.path.isfile(p):
            out.append((p,) + detect_kind(p))
    return sorted(out, key=lambda x: ORDER.index(x[1]) if x[1] else len(ORDER))


# ───────────────────────── 入庫來源寫進題庫（bank_marks.json）─────────────────────────
# 手機／網頁的入庫（哪個字、從哪一篇、哪個位置）存在雲端，本程式讀不到；單字維護區視窗按「更新」後，由 maint_單字維護區.py 收成 BANK_PENDING。
# 合併時把「daily.json 已有詳解」的那些寫進 bank_marks.json；push 後正式網站讀到，才會從雲端拿掉（bankmarks.js）。我的備註不寫進來（倉庫是公開的）。

BANK_NAME = 'bank_marks.json'
BANK_PENDING = os.path.join(os.path.expanduser('~'), 'TOEIC維護暫存', 'pending_marks.json')
RP_DONE = {}    # 這次合併成功的修正檔裡寫的回報碼：{回報 id: 複製提示詞的時間}
BANK_DAYS = 3   # 太久以前收到的不用（可能已經在別處刪掉），請他重新按「更新」
_SG_STOP = {'news', 'series', 'species', 'this', 'does', 'has', 'was', 'yes', 'its', 'plus', 'thus', 'means', 'always', 'perhaps', 'sometimes',
            'whereas', 'physics', 'economics', 'analytics', 'logistics', 'headquarters', 'goods'}


def _dn_sg(m):   # 和 notes.js 的 dnSg 一致
    w = m.group(0)
    if len(w) < 4 or w in _SG_STOP:
        return w
    if re.search(r'[^aeiou]ies$', w) and len(w) > 4:
        return w[:-3] + 'y'
    if re.search(r'(sses|shes|ches|xes)$', w):
        return w[:-2]
    if w.endswith('s') and not re.search(r'(ss|us|is)$', w):
        return w[:-1]
    return w


def dn_key(s):   # 和 notes.js 的 dnKey 一致：小寫、空白合併、單複數視為同一個字
    return re.sub(r'[a-z]+', _dn_sg, re.sub(r'\s+', ' ', str(s or '').strip().lower()))


def bank_id(x):
    d = int(x['day'])
    return 'w%sd%s' % (x['week'], d if d < 8 else '8-%d' % (d - 7))


def bank_clean(m):
    return {k: m[k] for k in sorted(m) if k not in ('note', 'updated') and m[k] is not None}


def bank_plan(items, bank, pend):
    """→ (新的清單, 新增數, 更新數, 移除數)。只收「已有詳解、文章還在」的；已經有的（同 id，或同一篇同一個字）不重複加。"""
    arts, words = set(), set()
    for x in items:
        arts.add(bank_id(x))
        words.update(dn_key(e.get('text') or e.get('word')) for e in x.get('extra_vocab') or [] if isinstance(e, dict))
    slot = lambda m: (m['qid'], re.sub(r'\s+', ' ', str(m['text']).strip().lower()), bool(m.get('own')))
    marks = [bank_clean(m) for m in pend.get('marks') or [] if isinstance(m, dict) and m.get('id') and m.get('qid') and m.get('text')]
    here = {m['id'] for m in marks}
    gone = {i for i in pend.get('del') or [] if i not in here}
    out = [m for m in bank if m['id'] not in gone]
    removed = len(bank) - len(out)
    at, slots = {m['id']: i for i, m in enumerate(out)}, {slot(m) for m in out}
    add = upd = 0
    for m in marks:
        if m['qid'] not in arts or dn_key(m['text']) not in words:
            continue
        if m['id'] in at:
            if out[at[m['id']]] != m:
                slots.discard(slot(out[at[m['id']]]))
                out[at[m['id']]] = m
                slots.add(slot(m))
                upd += 1
        elif slot(m) not in slots:
            at[m['id']] = len(out)
            slots.add(slot(m))
            out.append(m)
            add += 1
    return out, add, upd, removed


def bank_words(items, words, used, pend):
    """新單字：已有詳解的從雲端移到題庫檔。words＝還沒有文章用過（新文章優先帶入），used＝{字: 日期}（用過了，只留給單字練習認得）。
    → (words, used, 新增數, 移到 used 的數量, 移除數)"""
    have, recs = set(), set()
    for x in items:
        for e in x.get('extra_vocab') or []:
            if isinstance(e, dict):
                have.add(dn_key(e.get('text') or e.get('word')))
                recs.update(q.get('id') for q in e.get('nw_done') or [] if isinstance(q, dict))
    used, add, moved = dict(used), 0, 0
    mine = {n['id'] for n in pend.get('words') or []}
    gone = {i for i in pend.get('del') or [] if i not in mine}
    out = [n for n in words if n['id'] not in gone]
    removed = len(words) - len(out)
    adopted = set(pend.get('used') or [])
    for n in [n for n in out if n['id'] in adopted]:
        out.remove(n)
        used[n['k']] = n.get('created') or 0
        moved += 1
    at = {n['id']: i for i, n in enumerate(out)}
    keys = {n['k'] for n in out}
    for n in pend.get('words') or []:
        k = dn_key(n['text'])
        if k not in have or (n.get('wait') and n['id'] not in recs):   # 還沒有詳解、或備註還沒處理：留在雲端
            continue
        if n.get('used'):
            if n['id'] in at or k not in used and k not in keys:
                moved += 1
            if n['id'] in at:
                out[at[n['id']]] = None
            if k not in keys or n['id'] in at:
                used[k] = n.get('created') or 0
            continue
        m = {q: n[q] for q in sorted(n) if q not in ('wait', 'used', 'note', 'updated', 't', 'k')}
        m['k'] = k
        if n['id'] in at:
            if out[at[n['id']]] != m:
                out[at[n['id']]] = m
                add += 1
        elif k not in keys:
            keys.add(k)
            at[n['id']] = len(out)
            out.append(m)
            used.pop(k, None)
            add += 1
    return [n for n in out if n], used, add, moved, removed


def rp_collect(paths):
    """修正檔最外層的 rp_done（"回報id@時間"）：檔案整份合併成功才算處理好，所以由 merge_one 在寫入後呼叫。"""
    for p in paths:
        try:
            data, err = read_json(p)
        except (OSError, ValueError):
            continue
        for d in ([] if err else data if isinstance(data, list) else [data]):
            for t in (d.get('rp_done') or [] if isinstance(d, dict) else []):
                m = re.fullmatch(r'\s*(r\w+)@(\d{13})\s*', str(t))
                if m:
                    RP_DONE[m.group(1)] = max(int(m.group(2)), RP_DONE.get(m.group(1), 0))


def bank_load(path):
    if not os.path.isfile(path):
        return {'v': 1, 'items': [], 'words': [], 'used': {}, 'reports': {}}
    with open(path, encoding='utf-8') as f:
        d = json.load(f)
    return {'v': 1, 'items': d['items'], 'words': d.get('words') or [], 'used': d.get('used') or {}, 'reports': d.get('reports') or {}}


def bank_read(path):
    return bank_load(path)['items']


def bank_write(path, items, words=(), used=None, reports=None):
    """一筆一行；寫完讀回來逐筆核對，不對就不換掉原本的檔。"""
    if len({m['id'] for m in items}) != len(items):
        raise ValueError('入庫編號重複')
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8', newline='\n') as f:
        f.write('{"v":1,"items":[\n' + '\n,'.join(json.dumps(m, ensure_ascii=False, separators=(',', ':')) for m in items) + '\n],"words":[\n' + '\n,'.join(json.dumps(m, ensure_ascii=False, separators=(',', ':')) for m in words) + '\n],"used":' + json.dumps(used or {}, ensure_ascii=False, separators=(',', ':'))
                + ',"reports":' + json.dumps(reports or {}, separators=(',', ':')) + '}\n')
    if bank_load(tmp) != {'v': 1, 'items': items, 'words': list(words), 'used': used or {}, 'reports': reports or {}}:
        os.remove(tmp)
        raise ValueError('寫入後核對不符，沒有更新')
    os.replace(tmp, path)


def bank_pending(path=None):
    """→ (待入庫資料 或 None, 說明)"""
    p = path or BANK_PENDING
    if not os.path.isfile(p):
        return None, ''
    with open(p, encoding='utf-8') as f:
        d = json.load(f)
    if datetime.now().timestamp() - d.get('t', 0) / 1000 > BANK_DAYS * 86400:
        return None, '入庫清單是超過 %d 天前收到的，這次沒有使用：請在單字維護區按「更新」再合併一次。' % BANK_DAYS
    return d, ''


def bank_update(write=True):
    """用目前的 daily.json 更新 bank_marks.json，回傳要顯示的一句話（沒有要做的事＝空字串）。write=False 只算不寫。"""
    pend, why = bank_pending()
    if not pend and not RP_DONE:
        return why
    pend = pend or {}
    main = os.path.join(BASE, 'daily.json')
    data, err = read_json(main)
    if err:
        raise ValueError(err)
    path = os.path.join(BASE, BANK_NAME)
    was, items = bank_load(path), split_main(data)[0]
    old = was['items']
    out, add, upd, rem = bank_plan(items, old, pend)
    words, used, wa, wu, wr = bank_words(items, was['words'], was['used'], pend)
    reps = dict(was['reports'])
    for k, t in RP_DONE.items():
        reps[k] = max(t, reps.get(k, 0))
    wp = sum(1 for k in reps if reps[k] != was['reports'].get(k))
    if not (add or upd or rem or wa or wu or wr or wp):
        return why
    if write:
        if old or was['words']:
            backup_main(path, 'bankmarks')
        bank_write(path, out, words, used, reps)
        RP_DONE.clear()
    return '入庫來源：新增 %d 筆%s%s；新單字：%d 個完成詳解、%d 個文章已用過%s%s。Commit、push 後，雲端的這幾筆會自動清掉。%s' % (
        add, '、更新 %d 筆' % upd if upd else '', '、移除 %d 筆' % rem if rem else '', wa, wu, '、移除 %d 個' % wr if wr else '',
        '；回報：%d 則處理完成' % wp if wp else '', '\n' + why if why else '')


def bank_try(write=True):
    try:
        return bank_update(write)
    except Exception as ex:   # 不影響已經完成的合併；雲端那幾筆還在，下次合併會再試
        traceback.print_exc()
        return '⚠ 入庫來源沒有寫進 %s：%s（雲端的紀錄還在，下次合併會再試）' % (BANK_NAME, ex)


# ───────────────────────── 介面 ─────────────────────────

def bind_enter(win, action):
    """在 win 按 Enter（含數字鍵盤）執行 action；若用 Tab 移到某個按鈕上，則改按那個按鈕。
    「在這個視窗按下、再放開」才算一次：按住不放或前一個視窗殘留的按鍵，不會連續觸發。"""
    from tkinter import ttk
    down = {'v': False}

    def press(_):
        down['v'] = True

    def release(_):
        if not down['v']:
            return
        down['v'] = False
        w = win.focus_get()
        if isinstance(w, ttk.Button):
            w.invoke()
        else:
            action()

    for key in ('Return', 'KP_Enter'):
        win.bind('<KeyPress-%s>' % key, press)
        win.bind('<KeyRelease-%s>' % key, release)


def ask_text(root, title, text, mode='okcancel', enter=True):
    """可選取、可複製的確認視窗（取代 messagebox.askokcancel / askyesnocancel，後者的文字無法選取）。
    mode='okcancel'：確定→True、取消→False；mode='yesnocancel'：是→True、否→False、取消／關閉視窗→None。
    enter=True：按 Enter＝是／確定；False＝不接受 Enter（要逐題判斷的問題用）。"""
    import tkinter as tk
    from tkinter import ttk
    yn = (mode == 'yesnocancel')
    cancel_val = None if yn else False
    res = {'v': cancel_val}
    win = tk.Toplevel(root)
    win.title(title)
    win.transient(root)
    win.geometry('780x560')
    win.minsize(480, 320)
    n_lines = text.count('\n') + 1
    ttk.Label(win, text='可用滑鼠選取文字、Ctrl+C 複製，或按「複製全部」。').pack(anchor='w', padx=10, pady=(8, 2))
    bar = ttk.Frame(win)
    bar.pack(side='bottom', fill='x', padx=10, pady=8)
    body = ttk.Frame(win)
    body.pack(side='top', fill='both', expand=True, padx=10, pady=4)
    sb = ttk.Scrollbar(body, orient='vertical')
    txt = tk.Text(body, wrap='word', yscrollcommand=sb.set, font=('Microsoft JhengHei UI', 10), padx=8, pady=6, undo=False)
    sb.config(command=txt.yview)
    sb.pack(side='right', fill='y')
    txt.pack(side='left', fill='both', expand=True)
    txt.insert('1.0', text)
    txt.config(state='disabled')   # 唯讀，但仍可選取與複製
    txt.bind('<Button-1>', lambda e: txt.focus_set())
    txt.bind('<Control-a>', lambda e: (txt.tag_add('sel', '1.0', 'end-1c'), 'break')[1])
    txt.bind('<Control-A>', lambda e: (txt.tag_add('sel', '1.0', 'end-1c'), 'break')[1])

    def copy_all():
        root.clipboard_clear()
        root.clipboard_append(text)
        root.update()
        btn_copy.config(text='已複製 ✓')
        win.after(1500, lambda: btn_copy.winfo_exists() and btn_copy.config(text='複製全部'))

    def done(v):
        res['v'] = v
        win.destroy()

    btn_copy = ttk.Button(bar, text='複製全部', command=copy_all)
    btn_copy.pack(side='left')
    hint = '（Enter）' if enter else ''
    if yn:
        ttk.Button(bar, text='取消', command=lambda: done(None)).pack(side='right')
        ttk.Button(bar, text='否', command=lambda: done(False)).pack(side='right', padx=6)
        ttk.Button(bar, text='是' + hint, command=lambda: done(True)).pack(side='right')
    else:
        ttk.Button(bar, text='取消', command=lambda: done(False)).pack(side='right')
        ttk.Button(bar, text='確定' + hint, command=lambda: done(True)).pack(side='right', padx=6)
    win.protocol('WM_DELETE_WINDOW', lambda: done(cancel_val))
    win.bind('<Escape>', lambda e: done(cancel_val))
    if enter:
        bind_enter(win, lambda: done(True))
    try:
        win.update_idletasks()
        x = root.winfo_rootx() + max(0, (root.winfo_width() - win.winfo_width()) // 2)
        y = root.winfo_rooty() + max(0, (root.winfo_height() - win.winfo_height()) // 3)
        win.geometry('+%d+%d' % (x, y))
    except Exception:
        pass
    win.grab_set()
    txt.focus_set()
    root.wait_window(win)
    return res['v']


def run_gui(start):
    import tkinter as tk
    from tkinter import ttk, filedialog, messagebox

    root = tk.Tk()
    root.geometry('1120x720')
    root.minsize(760, 600)

    st = {'prof': PROFILES.get(start), 'main': None, 'rows': {}, 'infos': {}, 'merged': {}, 'same': [], 'kinds': {}, 'force': {}}   # prof＝None：自動判斷；kinds＝{路徑: 種類}；force＝使用者指定的種類
    show_hidden_var = tk.BooleanVar(value=False)   # 預設隱藏：不是題庫的 json、內容與主檔相同的副檔
    move_var = tk.BooleanVar(value=True)
    del_same_var = tk.BooleanVar(value=True)   # 內容與主檔相同、不需合併的副檔：直接刪除（不移到 merged）
    main_var = tk.StringVar()
    prof_var = tk.StringVar(value=start)
    ttk.Style().configure('Treeview', rowheight=28)

    def P():
        return st['prof']

    # 題庫選擇列
    sel0 = ttk.Frame(root, padding=(12, 12, 12, 0))
    sel0.pack(fill='x')
    ttk.Label(sel0, text='種類：', font=(None, 10, 'bold')).pack(side='left')
    sel = ttk.Frame(root, padding=(12, 4, 12, 0))
    sel.pack(fill='x')
    ttk.Label(sel, text='自己選：', font=(None, 10, 'bold')).pack(side='left')
    sel2 = ttk.Frame(root, padding=(12, 4, 12, 0))   # 第二排：Part 1–7
    sel2.pack(fill='x')
    ttk.Label(sel2, text='Part：', font=(None, 10, 'bold')).pack(side='left')
    ttk.Radiobutton(sel0, text='自動判斷（建議）', value='auto', variable=prof_var, command=lambda: switch()).pack(side='left', padx=(8, 0))
    for k in ORDER:
        row = sel2 if k == 'photo' or k.startswith('part') else sel
        ttk.Radiobutton(row, text='%s（%s）' % (PROFILES[k].title, PROFILES[k].main_name), value=k,
                        variable=prof_var, command=lambda: switch()).pack(side='left', padx=(8, 0))

    # 主檔列
    top = ttk.Frame(root, padding=(12, 8, 12, 4))
    top.pack(fill='x')
    ttk.Label(top, text='主檔：', font=(None, 10, 'bold')).pack(side='left')
    ttk.Label(top, textvariable=main_var).pack(side='left', fill='x', expand=True)

    # 副檔列
    mid = ttk.Frame(root, padding=(12, 8, 12, 4))
    mid.pack(fill='x')
    ttk.Label(mid, text='副檔（可多選：Ctrl / Shift）', font=(None, 10, 'bold')).pack(side='left')
    ttk.Button(mid, text='重新掃描', command=lambda: outdated() or refresh()).pack(side='right')
    ttk.Checkbutton(mid, text='顯示不相關／內容相同的檔案', variable=show_hidden_var, command=lambda: refresh()).pack(side='right', padx=(0, 12))
    ttk.Button(mid, text='刪除內容相同的副檔', command=lambda: delete_same()).pack(side='right', padx=(0, 8))
    force_btn = ttk.Menubutton(mid, text='指定種類…')
    force_menu = tk.Menu(force_btn, tearoff=False)
    for k in ORDER:
        force_menu.add_command(label=TITLE_OF[k], command=lambda k=k: force_kind(k))
    force_btn.configure(menu=force_menu)

    # 清單
    box = ttk.Frame(root, padding=(12, 0))
    box.pack(fill='both', expand=True)
    tree = ttk.Treeview(box, columns=('file', 'content', 'status'), show='headings', selectmode='extended', height=8)
    for c, t, w in (('file', '檔名', 170), ('content', '內容', 260), ('status', '狀態', 380)):
        tree.heading(c, text=t)
        tree.column(c, width=w, anchor='w')
    sb = ttk.Scrollbar(box, orient='vertical', command=tree.yview)
    tree.configure(yscrollcommand=sb.set)
    tree.pack(side='left', fill='both', expand=True)
    sb.pack(side='right', fill='y')

    # 詳細訊息
    ttk.Label(root, text='詳細檢查結果（點選上方檔案查看）', padding=(12, 8, 12, 2)).pack(anchor='w')
    dbox = ttk.Frame(root, padding=(12, 0))
    dbox.pack(fill='both', expand=True)
    detail = tk.Text(dbox, height=9, wrap='word', state='disabled', relief='solid', borderwidth=1)
    dsb = ttk.Scrollbar(dbox, orient='vertical', command=detail.yview)
    detail.configure(yscrollcommand=dsb.set)
    detail.pack(side='left', fill='both', expand=True)
    dsb.pack(side='right', fill='y')

    # 底部
    bot = ttk.Frame(root, padding=12)
    bot.pack(fill='x')
    ttk.Checkbutton(bot, text='合併成功後，把副檔移到 merged 資料夾', variable=move_var).pack(side='left')
    ttk.Checkbutton(bot, text='內容相同的副檔直接刪除', variable=del_same_var).pack(side='left', padx=(12, 0))
    ttk.Button(bot, text='清理 backup／merged…', command=lambda: open_cleanup()).pack(side='left', padx=(12, 0))
    ttk.Button(bot, text='合併選取的檔案（Enter）', command=lambda: do_merge()).pack(side='right')
    ttk.Button(bot, text='模擬合併（預覽變更）', command=lambda: do_preview()).pack(side='right', padx=(0, 8))
    ttk.Button(bot, text='手動錄音清單…', command=lambda: manual_clicked()).pack(side='right', padx=(0, 8))

    def audio_folder():
        """auto-speech 腳本讀的是「放 json 的資料夾」；主檔若在別處，就用主檔所在資料夾。"""
        m = st['main']
        if m and P() and os.path.basename(m).lower() == P().main_name.lower():
            return proj_root(m)
        return BASE

    def manual_clicked():
        k = prof_var.get()
        if k == 'auto':
            k = next((x for x in ORDER if st['merged'].get(x) and x not in ('quiz', 'explain', 'vtags', 'deep', 'reports')), 'daily')
        if k in ('quiz', 'explain', 'vtags', 'deep'):
            messagebox.showinfo('手動錄音清單', '%s沒有音檔，不需要錄音。' % TITLE_OF[k], parent=root)
            return
        open_manual(root, k, audio_folder(), st['merged'].get(k) or None, st)

    def set_detail(text):
        detail.configure(state='normal')
        detail.delete('1.0', 'end')
        detail.insert('1.0', text)
        detail.configure(state='disabled')

    def load_main(p):
        if not p or not os.path.isfile(p):
            return None, None, '找不到主檔'
        data, err = read_json(p)
        if err:
            return None, None, err
        items, err = split_main(data)
        if err:
            return None, None, err
        return data, items, None

    def main_path(p_):
        """這個題庫的主檔：手動選題庫時用畫面上那個，自動判斷時用預設位置。"""
        return st['main'] if P() else ensure_main(p_)

    def set_main(p):
        st['main'] = p
        main_var.set(p if p else '（尚未選擇）')

    def switch():
        st['prof'] = PROFILES.get(prof_var.get())
        st['force'].clear()
        open_default_main()
        refresh()

    def force_kind(k):
        ps = [st['rows'][i] for i in tree.selection() if i in st['rows']]
        if not ps:
            messagebox.showinfo('沒有選取檔案', '請先在清單中點選要指定種類的檔案。', parent=root)
            return
        ext = [p for p in ps if k != 'daily' and is_ext_file(p)]
        if ext:
            messagebox.showinfo('種類已經確定', '延伸單字清單一律併進「每日文章」，不用另外指定：\n\n%s' % '\n'.join(os.path.basename(p) for p in ext), parent=root)
        st['force'].update({p: 'daily' if p in ext else k for p in ps})
        refresh(select=ps)

    def open_default_main():
        if not P():
            root.title('TOEIC Coach ─ 題庫合併工具（自動判斷）')
            st['main'] = None
            main_var.set('依每個檔案的種類自動選擇')
            force_btn.pack(side='right', padx=(0, 8))
            return
        force_btn.pack_forget()
        root.title('TOEIC Coach ─ 題庫合併工具（%s）' % P().title)
        default = ensure_main(P())
        if os.path.isfile(default):
            set_main(default)
        else:
            set_main(None)
            root.update()
            if messagebox.askokcancel('找不到主檔', '在程式所在資料夾找不到 %s。\n要手動選擇主檔嗎？' % P().main_name, parent=root):
                p = filedialog.askopenfilename(parent=root, title='選擇主檔 %s' % P().main_name, initialdir=BASE,
                                               filetypes=[('JSON', '*.json'), ('所有檔案', '*.*')])
                if p:
                    set_main(os.path.abspath(p))

    def outdated():
        """視窗開著時程式檔被更新了 → 說明並重新開啟。回傳 True＝這次先不要繼續。"""
        if tool_mtime() in (None, TOOL_MTIME):
            return False
        if messagebox.askokcancel('合併工具有新版', '這個視窗開啟之後，合併工具更新過了。\n舊視窗可能認不出新的檔案，要重新開啟才能繼續。\n\n按「確定」自動重新開啟（不會改到任何資料）。', parent=root):
            subprocess.Popen([sys.executable, os.path.abspath(__file__)], cwd=BASE)
            root.destroy()
        return True

    def refresh(select=None):
        tree.delete(*tree.get_children())
        st['rows'], st['infos'], st['same'], st['kinds'] = {}, {}, [], {}
        auto = []
        hidden_unrelated, hidden_same, main_err = 0, 0, None
        if P():
            files = [(p, P().name, '') for p in list_candidates(P(), BASE, st['main'])]
        else:
            files = [(p, st['force'][p], '') if p in st['force'] else (p, k, why) for p, k, why in list_auto(BASE)]
            files.sort(key=lambda x: ORDER.index(x[1]) if x[1] else len(ORDER))
        mains = {}   # 種類 → (items, ctx_base, existing)

        def main_of(k):
            nonlocal main_err
            if k not in mains:
                data, items, err = load_main(main_path(PROFILES[k]))
                if err:
                    main_err = main_err or '%s：%s' % (PROFILES[k].main_name, err)
                items = items or []
                mains[k] = (items, PROFILES[k].make_ctx(items, data) if data is not None else {}, {PROFILES[k].key(x): x for x in items if isinstance(x, dict)})
            return mains[k]
        if P():
            main_of(P().name)   # 沒有副檔時，主檔有問題也要顯示
        for n, (p, k, why) in enumerate(files):
            iid = str(n)
            if not k:   # 自動判斷不出來
                if not why:
                    hidden_unrelated += 1
                    continue
                st['infos'][p] = {'path': p, 'name': os.path.basename(p), 'fatal': why, 'entries': []}
                st['rows'][iid] = p
                tree.insert('', 'end', iid=iid, values=(os.path.basename(p), '？ 請自己指定', '？ %s → 選取後按「指定種類…」' % why))
                continue
            p_ = PROFILES[k]
            items, ctx_base, existing = main_of(k)
            info = analyze(p_, p, ctx_base, items)
            st['infos'][p], st['kinds'][p] = info, k
            fatal_ = info['fatal'] or ''
            unrelated = fatal_.startswith('不是題庫資料') or fatal_ == '檔案內沒有任何題目'
            if unrelated and P() and not show_hidden_var.get():
                hidden_unrelated += 1
                continue
            if info['fatal']:
                content, status = '', '✖ ' + info['fatal']
            else:
                ents = info['entries']
                labs = [p_.label_of(e) for e, _, _ in ents]
                content = (labs[0] + ' ' + p_.describe(ents[0][0])) if len(labs) == 1 else \
                    '%d 筆：%s' % (len(labs), '、'.join(labs[:4]) + ('…' if len(labs) > 4 else ''))
                bad = sum(1 for _, er, _ in ents if er)
                warn = sum(1 for _, er, wa in ents if wa and not er)
                ok_e = [e for e, er, _ in ents if not er]
                same = sum(1 for e in ok_e if p_.key(e) in existing and p_.same_content(existing[p_.key(e)], e))
                over = sum(1 for e in ok_e if p_.key(e) in existing) - same
                new = len(ok_e) - same - over
                if bad == len(ents):
                    status = '✖ 資料有誤：' + ents[0][1][0]
                elif ok_e and same == len(ok_e) and not bad:
                    status = '＝ 內容與主檔相同，不需合併'
                    if not why:   # 種類不確定的不列入「內容相同可刪除」
                        st['same'].append(p)
                        if not show_hidden_var.get():
                            hidden_same += 1
                            continue
                else:
                    parts = ['✔ 可合併' if not bad else '✔ 部分可合併（%d 筆有誤）' % bad]
                    if new:
                        parts.append('新增 %d 筆' % new)
                    if over:
                        parts.append('將更新既有 %d 筆' % over)
                    if same:
                        parts.append('%d 筆相同略過' % same)
                    if warn:
                        parts.append('⚠ 有提醒')
                    status = '，'.join(parts)
            if why:
                status = '？ %s，沒有自動勾選。%s' % (why, status)
            st['rows'][iid] = p
            tree.insert('', 'end', iid=iid, values=(os.path.basename(p), content if P() else '【%s】%s' % (p_.title, content), status))
            good = not info['fatal'] and any(
                not er and not (p_.key(e) in existing and p_.same_content(existing[p_.key(e)], e))
                for e, er, _ in info['entries'])
            sure = p_.is_auto(os.path.basename(p)) if P() else not why
            if good and (sure or (select and p in select)):
                auto.append(iid)
        if auto:
            tree.selection_set(auto)
        on_select()
        if main_err and (st['main'] or not P()):
            set_detail('主檔讀取失敗：%s' % main_err)
        elif not st['rows']:
            hid = []
            if hidden_unrelated:
                hid.append('%d 個%s' % (hidden_unrelated, '不是此題庫的 json' if P() else '不是副檔的 json'))
            if hidden_same:
                hid.append('%d 個內容與主檔相同的副檔' % hidden_same)
            if not P() and not hidden_same:
                b = bank_try(False)
                set_detail('沒有等待合併的副檔。\n請把 AI 回傳的 JSON 放在這個資料夾，再按「重新掃描」。' + ('\n\n' + b + '\n要現在寫入，請直接按「合併」。' if '：新增' in b else '\n\n' + b if b else ''))
            elif hid:
                set_detail('沒有需要合併的副檔。\n（已隱藏：%s；勾選上方「顯示不相關／內容相同的檔案」可顯示）' % '、'.join(hid))
            else:
                set_detail(P().empty_hint)

    def on_select(_=None):
        lines = []
        for iid in tree.selection():
            info = st['infos'].get(st['rows'].get(iid))
            if not info:
                continue
            p_ = PROFILES.get(st['kinds'].get(info['path']))
            lines.append('【%s】%s' % (info['name'], '' if P() or not p_ else p_.title))
            if info['fatal']:
                lines.append('  ✖ ' + info['fatal'])
            for e, er, wa in info['entries']:
                lines.append('  %s  %s' % (p_.label_of(e), str(e.get('tag', '')) if isinstance(e, dict) else ''))
                lines += p_.extra_detail(e)
                lines += ['     ✖ ' + m for m in er] + ['     ⚠ ' + m for m in wa]
                if not er and not wa:
                    lines.append('     ✔ 檢查通過')
            lines.append('')
        if lines:
            set_detail('\n'.join(lines))

    tree.bind('<<TreeviewSelect>>', on_select)

    def delete_same(ask=True):
        """刪除「內容與主檔相同、不需合併」的副檔（只刪目前清單裡標示 ＝ 的檔案）。"""
        files = [p for p in st['same'] if os.path.isfile(p)]
        if not files:
            messagebox.showinfo('沒有可刪除的檔案', '目前沒有「內容與主檔相同」的副檔。', parent=root)
            return
        if ask and not messagebox.askyesno('刪除內容相同的副檔', '以下 %d 個副檔內容與主檔完全相同，不需合併：\n\n%s\n\n要刪除它們嗎？（無法復原）' % (
                len(files), '\n'.join('• ' + os.path.basename(f) for f in files[:15]) + ('\n…' if len(files) > 15 else '')), parent=root):
            return
        ok, size, bad = delete_files(files)
        refresh()
        messagebox.showinfo('已刪除', '已刪除 %d 個內容相同的副檔（%s）。' % (ok, fmt_size(size)) + ('\n\n刪不掉：\n' + '\n'.join(bad) if bad else ''), parent=root)

    def open_cleanup():
        """刪除 backup／merged 資料夾裡的 json（backup 可保留最新 N 份）。"""
        tg = cleanup_targets(st['main'])
        files = {sub: [f for d in tg[sub] for f in folder_jsons(d)] for sub in tg}
        win = tk.Toplevel(root)
        win.title('清理 backup／merged')
        win.transient(root)
        win.resizable(False, False)
        frm = ttk.Frame(win, padding=16)
        frm.pack(fill='both', expand=True)
        ttk.Label(frm, text='刪除資料夾裡的 json（只刪 .json，不動子資料夾；刪除後無法復原）', font=(None, 10, 'bold')).pack(anchor='w')
        v_bak, v_mer, v_keep = tk.BooleanVar(value=True), tk.BooleanVar(value=True), tk.IntVar(value=1)
        total = lambda fs: fmt_size(sum(os.path.getsize(f) for f in fs if os.path.isfile(f)))
        ttk.Checkbutton(frm, text='backup：%d 個（%s）— 合併前自動備份的主檔' % (len(files['backup']), total(files['backup'])), variable=v_bak).pack(anchor='w', pady=(10, 0))
        kr = ttk.Frame(frm)
        kr.pack(anchor='w', padx=(24, 0))
        ttk.Label(kr, text='每個題庫保留最新').pack(side='left')
        ttk.Spinbox(kr, from_=0, to=99, width=4, textvariable=v_keep).pack(side='left', padx=4)
        ttk.Label(kr, text='份備份（0＝全部刪除）').pack(side='left')
        ttk.Checkbutton(frm, text='merged：%d 個（%s）— 已合併完、移過去的副檔' % (len(files['merged']), total(files['merged'])), variable=v_mer).pack(anchor='w', pady=(10, 0))
        for sub in ('backup', 'merged'):
            ttk.Label(frm, text='%s 位置：%s' % (sub, '；'.join(tg[sub]) or '（找不到這個資料夾）'), foreground='#666').pack(anchor='w', pady=(6, 0))

        def go():
            try:
                keep_n = max(0, int(v_keep.get()))
            except (tk.TclError, ValueError):
                keep_n = 1
            todo = []
            if v_bak.get():
                by = {}   # 依檔名前綴（daily_、quiz_…）分組，每組保留最新 keep_n 份
                for f in files['backup']:
                    by.setdefault(re.sub(r'_\d{8}_\d{6}.*$', '', os.path.basename(f)), []).append(f)
                for fs in by.values():
                    todo += sorted(fs, key=lambda q: (os.path.getmtime(q), q), reverse=True)[keep_n:]
            if v_mer.get():
                todo += files['merged']
            if not todo:
                messagebox.showinfo('沒有要刪的檔案', '勾選的項目裡沒有可刪除的 json。', parent=win)
                return
            if not messagebox.askyesno('確認刪除', '即將刪除 %d 個 json（%s），無法復原。\n\n確定嗎？' % (len(todo), total(todo)), parent=win):
                return
            ok, size, bad = delete_files(todo)
            win.destroy()
            messagebox.showinfo('已清理', '已刪除 %d 個 json，釋出 %s。' % (ok, fmt_size(size)) + ('\n\n刪不掉：\n' + '\n'.join(bad[:10]) if bad else ''), parent=root)

        bt = ttk.Frame(frm)
        bt.pack(fill='x', pady=(16, 0))
        ttk.Button(bt, text='刪除', command=go).pack(side='right')
        ttk.Button(bt, text='取消', command=win.destroy).pack(side='right', padx=(0, 8))
        win.grab_set()

    def picked():
        """選取的檔案依題庫分組：[(題庫, [路徑…])]（依 ORDER，詳解先合併）；沒有可用的就提示並回傳 []。"""
        if P() and not st['main']:
            messagebox.showwarning('尚未選擇主檔', '請把 %s 放在程式所在資料夾，再點一次上方的題庫。' % P().main_name, parent=root)
            return []
        by, unknown = {}, []
        for i in tree.selection():
            p = st['rows'].get(i)
            if p in st['kinds']:
                by.setdefault(st['kinds'][p], []).append(p)
            elif p:
                unknown.append(os.path.basename(p))
        if unknown:
            messagebox.showinfo('還不知道種類', '這些檔案要先指定種類（選取後按「指定種類…」）：\n\n' + '\n'.join(unknown), parent=root)
            return []
        if not by:
            messagebox.showinfo('沒有選取檔案', '請先在清單中選取副檔。', parent=root)
        return [(PROFILES[k], by[k]) for k in ORDER if k in by]

    def do_preview():
        if outdated():
            return
        secs, notes, audio, skipped, titles = [], [], [], [], []
        groups = picked()
        for p_, paths in groups:
            main = main_path(p_)
            data, items, err = load_main(main)
            if err:
                messagebox.showerror('主檔無法使用', '%s：%s' % (p_.main_name, err), parent=root)
                return
            try:
                plan = plan_merge(p_, paths, items, data)
                s, n = preview_changes(p_, data, items, plan['batch'])
                audio += p_.confirm_notes({k: copy.deepcopy(v[0]) for k, v in plan['batch'].items()}, plan['existing'], proj_root(main))
            except Exception:
                messagebox.showerror('模擬失敗', '沒有寫入任何檔案。\n\n' + traceback.format_exc()[-1500:], parent=root)
                return
            titles.append(p_.title)
            secs += s
            notes += n + ['%s 的問句與既有題目雷同，合併時會逐題問你要不要收。' % p_.fmt_key(k) for k in plan['dups']]
            skipped += plan['skipped']
            if plan['same']:
                skipped.append(('、'.join(p_.fmt_key(k) for k in plan['same']), '內容與主檔相同'))
        if groups:
            open_preview(root, '、'.join(titles), secs, notes, audio, skipped, do_merge)

    def do_merge():
        """每種題庫各確認一次、依序合併；中途取消就停在那裡，前面已合併的會照實回報。"""
        if outdated():
            return
        if not st['rows'] and bank_try(False):   # 沒有副檔，但有已經寫好詳解的入庫：也用「合併」寫進題庫
            messagebox.showinfo('合併完成', bank_try(), parent=root)
            refresh()
            return
        groups, done = picked(), []
        for n, (p_, paths) in enumerate(groups, 1):
            step = '（%d／%d）%s' % (n, len(groups), p_.title) if len(groups) > 1 else ''
            msg = merge_one(p_, paths, step)
            if msg is None:
                if done:
                    done.append('【%s】起已取消，沒有合併。' % p_.title)
                break
            if msg:
                done.append(('【%s】' % p_.title if len(groups) > 1 else '') + msg)
        if done:
            b = bank_try()
            if b:
                done.append(b)
            st['force'].clear()   # 檔名會重複使用（w0d1_extra.json），指定的種類不留到下一次
            refresh()
            messagebox.showinfo('合併完成', '\n\n'.join(done), parent=root)

    def merge_one(p_, paths, step=''):
        """合併一種題庫的副檔。回傳完成訊息；''＝沒有東西可合併（已提示）；None＝使用者取消或寫入失敗。"""
        main = main_path(p_)
        data, items, err = load_main(main)
        if err:
            messagebox.showerror('主檔無法使用', '%s：%s' % (p_.main_name, err), parent=root)
            return None

        plan = plan_merge(p_, paths, items, data)
        fmt = lambda ks: '、'.join(p_.fmt_key(k) for k in ks)

        # ① 問句雷同 → 逐題讓使用者決定（part2）
        if plan['dups']:
            rejected = []
            for k in sorted(plan['dups'], key=p_.key_sort):
                e = plan['batch'][k][0]
                msg = '新題 %s 的問句：\n    %s\n\n與已有題目雷同：\n%s\n\n「是」＝仍然合併　「否」＝拒絕這題　「取消」＝中止全部' % (
                    p_.fmt_key(k), p_.describe(e), '\n'.join('  • %s：%s' % (i, t) for i, t in plan['dups'][k][:4]))
                ans = ask_text(root, '問句重複 %s' % p_.fmt_key(k), msg, 'yesnocancel', enter=False)
                if ans is None:
                    return None
                if ans is False:
                    rejected.append(k)
            drop_keys(plan, rejected, '問句與既有題目雷同，已拒絕')

        total = len(plan['add']) + len(plan['replace'])
        if not total:
            msg = '選取的檔案中沒有可以合併的題目。'
            if plan['same']:
                msg += '\n\n內容與主檔相同（略過）：' + fmt(plan['same'])
            if plan['skipped']:
                msg += '\n\n' + '\n'.join('• %s：%s' % s for s in plan['skipped'])
            if plan['same'] and not plan['skipped']:
                same_sel = [p for p in paths if p in st['same'] and os.path.isfile(p)]
                if same_sel and messagebox.askyesno('不需更新', msg + '\n\n這 %d 個副檔內容與主檔完全相同，要刪除它們嗎？（無法復原）' % len(same_sel), default='no', parent=root):   # 刪除無法復原：連按 Enter 不會刪
                    ok_, size_, bad_ = delete_files(same_sel)
                    refresh()
                    messagebox.showinfo('已刪除', '已刪除 %d 個內容相同的副檔（%s）。' % (ok_, fmt_size(size_)), parent=root)
                elif not same_sel:
                    messagebox.showinfo('不需更新', msg, parent=root)
            else:
                messagebox.showwarning('無法合併' + step, msg, parent=root)
            return ''

        chg, risky = [], False
        if plan['replace']:
            root.config(cursor='watch')
            root.update_idletasks()
            try:
                chg, risky = change_summary(p_, data, items, plan['batch'])
            except Exception:   # 算不出差異：不擋合併，但一律當成會修改來警告
                traceback.print_exc()
                chg, risky = ['%s　⚠ 算不出詳細差異，內容可能會被修改' % fmt(plan['replace'])], True
            finally:
                root.config(cursor='')
        lines = ['即將合併到 %s：' % os.path.basename(main), '']
        if plan['add']:
            lines.append('＋ 新增 %d 筆：%s' % (len(plan['add']), fmt(plan['add'])))
        if plan['replace']:
            lines += ([''] if plan['add'] else []) + chg
            lines += ['', '⚠ 會改到主檔原有的內容，請確認上面標示 ⚠ 的項目。沒有列出的內容不變。' if risky else '只會新增上面這些，其他內容不變。']
        if plan['same']:
            lines.append('內容與主檔相同（略過）：' + fmt(plan['same']))
        if plan['warned']:
            lines.append('（其中 %d 筆有提醒，可在詳細結果查看）' % plan['warned'])
        if plan['skipped']:
            lines += ['', '略過：'] + ['• %s：%s' % s for s in plan['skipped']]
        lines += p_.confirm_notes({k: v[0] for k, v in plan['batch'].items()}, plan['existing'], proj_root(main))
        lines += ['', '寫入前會自動備份到 backup 資料夾。']

        if plan['replace']:
            no = '不%s %s' % ('改' if risky else '加進', fmt(plan['replace']) if len(plan['replace']) <= 5 else '這 %d 筆' % len(plan['replace']))
            lines += ['', '「是」＝%s　「否」＝%s%s　「取消」＝中止' % ('照上面更新' if risky else '加入', no, '（只新增全新的那幾筆）' if plan['add'] else '')]
            ans = ask_text(root, '確認合併' + step, '\n'.join(lines), 'yesnocancel')
            if ans is None:
                return None
            if ans is False:
                drop_keys(plan, list(plan['replace']), '保留主檔舊的')
                if not plan['batch']:
                    messagebox.showinfo('沒有變更', '沒有要新增的題目，未做任何修改。', parent=root)
                    return ''
        elif not ask_text(root, '確認合併' + step, '\n'.join(lines), 'okcancel'):
            return None

        keep = dict(plan['batch'])
        try:
            bak = apply_merge(p_, main, data, items, keep)
        except Exception as ex:
            messagebox.showerror('寫入失敗', '主檔沒有被修改。\n\n%s' % ex, parent=root)
            return None

        rp_collect([p for p, ok in plan['file_ok'].items() if ok])   # 要在搬走副檔之前讀
        moved, removed = [], []
        same_set = set(st['same'])
        for p, ok in plan['file_ok'].items():
            if not ok:
                continue
            try:
                if del_same_var.get() and p in same_set:   # 內容與主檔相同、不需合併 → 直接刪除（不留在 merged）
                    os.remove(p)
                    removed.append(os.path.basename(p))
                elif move_var.get():
                    move_to_merged(p)
                    moved.append(os.path.basename(p))
            except Exception:
                pass
        msg = '完成！已合併 %d 筆（新增 %d、更新 %d）。\n備份：%s' % (
            len(keep), len([k for k in keep if k in plan['add']]), len([k for k in keep if k in plan['replace']]),
            os.path.relpath(bak, BASE))
        if moved:
            msg += '\n已移到 merged：' + '、'.join(moved)
        if removed:
            msg += '\n內容相同、已刪除：' + '、'.join(removed)
        msg += '\n\n' + p_.done_note
        if LAST_MERGE_INFO:
            msg += '\n\n' + '\n'.join('• ' + n for n in LAST_MERGE_INFO)
        if LAST_MERGE_NOTES:
            msg += '\n\n【同一個字只留一份詳解】\n' + '\n'.join('• ' + n for n in LAST_MERGE_NOTES)
        st['merged'].setdefault(p_.name, set()).update(scope_names(p_.name, keep.keys()))
        return msg

    bind_enter(root, do_merge)
    open_default_main()
    refresh()
    tree.focus_set()
    root.mainloop()


def main():
    start = 'auto'
    if len(sys.argv) > 1:
        a = sys.argv[1].lower().replace('.json', '').replace('_merge', '').replace('_jsonmerge', '')
        if a in PROFILES or a == 'auto':
            start = a
        else:
            print('用法：python json_merge_合併JSON.py [auto|daily|photo|part2|part3|part4|part5|part6|part7|quiz|explain|vtags|deep|reports|unify]', file=sys.stderr)
    try:
        run_gui(start)
    except Exception:
        tb = traceback.format_exc()
        try:
            import tkinter as tk
            from tkinter import messagebox
            r = tk.Tk()
            r.withdraw()
            messagebox.showerror('發生錯誤', tb)
        except Exception:
            print(tb, file=sys.stderr)
            input('按 Enter 結束…')


if __name__ == '__main__':
    main()
