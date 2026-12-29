#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
auto_speech_產生語音mp3.py  ——  補錄音檔（Part 1～Part 7、Daily 共用）：勾選要補錄的項目，產生缺少的 mp3

用法：把這支檔案放在「有 part1.json…part7.json、daily.json 的資料夾」（或 audio 資料夾裡），直接雙擊執行。
  ・雙擊：直接進 Daily；要做 Part 1～7 按「切換題庫」（沒有 daily.json 時才先跳出選擇視窗）
  ・指定題庫：python auto_speech_產生語音mp3.py part3        （也可寫 3、p3、photo、daily）
  ・json_merge_合併JSON.py 合併完成後，會自動用這個方式啟動對應的題庫

  1. 讀題庫 json，檢查 audio/ 底下對應的 mp3 是否存在（存在且大於 1000 bytes 才算有）
  2. 視窗列出有缺的項目，勾選這次要做的（可一次勾前 N 題、依前綴勾 d1 / d2-001、依難度勾 -e / -m / -h）
  3. 按「開始產生」，用 Azure Speech（REST + SSML）錄製並存到正確位置
  4. 做完清單會自動更新，下次再勾下一批；全部做完可執行 scan_audio_更新音檔索引.py 更新 index.json

各題庫的檔名規則（必須和網頁與 scan_audio_更新音檔索引.py 一致，所以只在 CFG／各 plan_* 函式裡維護一份）：
  part1  exam/audio/p1/{id}-sNN.mp3（pool 順序）＋ exam/audio/A.mp3…E.mp3
  part2  exam/audio/p2/{id}-q.mp3、{id}-sNN.mp3 ＋ exam/audio/A.mp3…E.mp3
  part3  exam/audio/p3/{id}-sNN.mp3（每句對話一檔）
  part4  exam/audio/p4/{id}.mp3（整段獨白一檔）
  part5  exam/audio/p5/{id}.mp3（朗讀答案填入的完整句）
  part6  exam/audio/p6/{id}.mp3（朗讀答案填入的整篇）
  part7  exam/audio/p7/{id}-d{k}.mp3（每份需朗讀的文件一檔）
  daily  audio/daily/w1d1.mp3 ＋ audio/daily/vocab/（詳解項目；做完會重建 vocab/index.json）
         詳解項目的檔名（不含文章 id，詳解搬到別篇或文章被刪都不會變孤兒；舊的 {文章id}-… 檔名請先用 migrate_vocab_names.py 轉換）：
          ★ 2026-12-26 起「新錄的句子」一律用新檔名：{重點字}-{12碼識別碼}.mp3（見下方 new_name；去除哪些字由「檔名去除字表.txt」決定）。
            識別碼由完整原句算出，網頁和工具只認識別碼；同一句只有一個檔。單字、英文解說（_en／_pe／_se）、同字不同音（_hp／_hs／_hf）的檔名不變。
            已經有的舊檔名（下面兩種）不改名、不重錄，照樣使用；句子改過要重錄時才會改用新檔名。
          ‧ 跟著單字：{單字slug}{後綴}.mp3；‧ 跟著句子內容：入庫的整句與「所在句」＝{句子slug}.mp3（無後綴，同一句只錄一次）
          詳解項目的檔名後綴：（無）整句或所在句、_e 例句、_cp／_c 搭配與其例句、_f 屈折變化的字、_fx 屈折變化的例句、_m／_mx 相關字與例句、_cf 易混淆例句（易混淆的字本身走共用庫 words/）、
          _sm／_sx 近義片語與例句、_en／_en2 英文解說、_pr 句子的同義改寫、_kw 句中值得注意的字、_d 衍生字、_pw／_p 多詞性的單字與例句、_hp／_hs／_hf 同字不同音（名詞／動詞念法不同；多詞性／多義／屈折變化）的專屬發音、_sw／_s 多義的單字與例句、_pe 多詞性每個詞性的英文解說、_se 多義每個意思的英文解說
         網頁「＋」追加的例句：用法底下的 extra_examples 檔名是「原例句後綴＋x＋第幾句」，例如 surcharge_p1x2.mp3（多詞性第 1 筆的第 2 句追加句）、
         _c{k}x{j} 搭配、_fx{k}x{j} 屈折變化、_mx{k}x{j} 相關字、_sx{k}x{j} 近義、_cf{k}x{j} 易混淆、_s{k}x{j} 多義；examples／paraphrase 直接接在陣列後面，沿用 _e{k}／_pr{k}
         ※ 單字類（單字本身、原形、屈折變化、同字族、相關字、搭配片語、多詞性／多義的單字）改放共用庫
           audio/daily/words/{單字}.mp3，同一個字只錄一次；例句與句子放 vocab/（檔名不含文章 id）

聲音：美式四個（Ava／Andrew／Emma／Brian）和字母、詳解用 Azure DragonHD（HD）聲音；英式、澳式維持標準 Neural（TOEIC 聽力有多種口音）。
  ※ 音質分三級（程式會「由高到低依序嘗試」，前一級被拒絕或這個區域沒有，才退到下一級）：
       高：① Dragon HD Omni（最新、預覽版；TRY_OMNI 控制要不要先試）→ ② Dragon HD（DragonHDLatest）
       中：③ Multilingual Neural
       低：④ 標準 Neural
     每個檔的記錄行尾會標〔高·Omni〕〔高·HD〕〔中〕〔低〕；整批跑完會印「本次語音版本」報告：每一級用了幾段、哪些降級、
     哪個版本被這個區域拒絕。沒有降級＝全部都是你設定的等級或更好。voices-log.json 會同時記「想用」與「實際用」的聲音。
     --no-omni 這次不試 Omni；--omni 強制試 Omni。HD_FALLBACK = False 則「不准降到比設定差」，不能用就直接報錯。
  ※ HD 聲音不支援 <prosody>，所以 HD 聲音不套用語速設定（rate／VOCAB_RATE／PASSAGE_RATE 只對標準聲音有效）。
  ※ HD 每百萬字元價格約為標準的兩倍，估算費用已分開計算（PRICE_HD_USD_PER_M_CHARS）。
  ※ 換聲音後想把舊檔換成新聲音：加 --redo（聲音不同的檔）或 --redo-all（連沒有紀錄的舊檔）。edge-tts 不支援 HD 名稱。

引擎切換：預設用 DEFAULT_ENGINE；命令列加 --azure／--edge／--kokoro 可臨時改；視窗模式的「引擎」下拉選單也能切換。
  azure＝Azure Speech（動用 $200 點數）；edge-tts＝微軟 Edge 免費語音（2026-10-10 起因微軟改版常回 403，修好前請用 azure）；
  kokoro＝本機離線免費語音（Kokoro-82M，不用網路、不用金鑰、沒有額度；音質接近 HD，但沒有澳式口音，澳式聲音改用英式聲音代替）。
  Kokoro 試用：python auto_speech_產生語音mp3.py --check-kokoro   （安裝套件並把每個聲音念一句，存到 kokoro-test/ 試聽，不會動到正式音檔）
  Kokoro 套用：python auto_speech_產生語音mp3.py part3 --kokoro　或　在視窗的「引擎」下拉選單選 Kokoro（只補缺檔；要把舊檔換成 Kokoro 才加 --redo）
  Kokoro 選聲音：視窗模式切到 Kokoro 後會出現「🎙 Kokoro 聲音：試聽／選擇／輪流…」按鈕——可逐一試聽 28 個英文聲音，
    勾「輪流」讓多個聲音交錯使用（女聲、男聲各自輪流），字母 A～E 和 Daily 詳解單字各自單選一個；選擇存在 kokoro-voices.json，
    文字模式也會沿用。（設定區的 KOKORO_VOICE_MAP 只是「還沒選過」時的預設對應。）
  --usage 顯示 Azure 點數到期日與本腳本累計用量（記在 azure-usage.json，只是估算，實際以入口網站為準）。

Azure 設定：金鑰與區域只從 Windows 環境變數讀取（絕不寫進程式或專案資料夾）：
  setx SPEECH_KEY "你的金鑰"      setx SPEECH_REGION "eastasia"（小寫、無空格），設定後重開終端機／重新登入
  python auto_speech_產生語音mp3.py --check-azure   檢查金鑰、區域，並逐一測試每個聲音的 高→低 各級是否可用（只合成幾個字元），告訴你實際會用到哪一級

參數：--cli 強制使用文字模式（沒有 tkinter 時會自動使用）；--dry 只列清單不產生；--manifest 只重建 daily 的 vocab/index.json；
  --clean-orphans（舊名 --clean-deep）把 vocab/ 裡現在沒有任何詳解用到的孤兒 mp3 移到 audio-backup/orphans/（視窗按鈕「清理孤兒音檔」）。

文字紀錄：voices-log.json 也記每個 mp3 念的文字與檔案大小。文稿改過的檔會自動列入補錄清單（↻）；手動覆蓋的檔下次執行時自動更新紀錄。
  舊檔沒有文字紀錄：確定現有 mp3 都正確時執行一次 python auto_speech_產生語音mp3.py daily --stamp --dry 建立基準（要在下一次 json_merge_合併JSON.py 之前）。
標記重錄：網頁詳解圈選後按「🚩 標記」，再到「🔧 音檔修復」下載 audio-redo.json 放到 daily.json 旁邊；
  視窗按「🚩 重錄已標記」，或執行 python auto_speech_產生語音mp3.py --marked。
版本紀錄：每個產生成功的 mp3 會記到 voices-log.json（放在題庫 json 同一層：聲音、語速、引擎、日期）。
  --redo      除了缺檔，也把「紀錄的聲音／語速和目前設定不同」的檔列入重錄
  --redo-all  再加上「沒有紀錄的舊檔」（這支程式加入紀錄功能之前做的檔）
  視窗模式裡也有「重錄範圍」下拉選單；列表中 ↻ 代表重錄（檔案已存在，會被新版覆蓋）。
"""
import asyncio
import importlib
import importlib.util
import json
import math
import os
import queue
import random
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
import zlib
from xml.sax.saxutils import escape as xml_escape
from datetime import datetime
from pathlib import Path

# ============================== 設定區（只要改這裡）==============================
CONCURRENCY = 4               # 同時產生幾個檔案（S0 可放心；若資源是 F0 免費層，請改 1～2，並留意 429 限流）
# 順序必須「女、男、女、男…」交替（偶數位＝女聲、奇數位＝男聲）
VOICES = [
    "en-US-Ava:DragonHDLatestNeural",      # 女（美）HD
    "en-US-Andrew:DragonHDLatestNeural",   # 男（美）HD
    "en-US-Emma:DragonHDLatestNeural",     # 女（美）HD
    "en-US-Brian:DragonHDLatestNeural",    # 男（美）HD
    "en-GB-SoniaNeural",                # 女（英）
    "en-GB-RyanNeural",                 # 男（英）
    "en-AU-NatashaNeural",              # 女（澳）
    "en-AU-WilliamNeural",              # 男（澳）
]
LETTER_VOICE = "en-US-Ava:DragonHDLatestNeural"
LETTERS = "ABCDE"             # 選項字母檔：audio/A.mp3 ~ audio/E.mp3（缺才補；Part 1／2 共用）
MAKE_LETTERS = True
AZURE_ENABLED = False         # Azure 功能開關：False＝停用（選單不顯示、--azure 無效）；要恢復改成 True
DEFAULT_ENGINE = "kokoro"     # 預設引擎："kokoro"（本機離線免費）、"edge-tts" 或 "azure"（需 AZURE_ENABLED = True）
AZURE_CREDIT_USD = 200.0      # 免費帳戶點數總額
AZURE_CREDIT_END = "2026-11-09"   # 點數到期日 "YYYY-MM-DD"（入口網站：成本管理 + 帳單 → 點數 可查；通常是註冊日 + 30 天）
USAGE_NAME = "azure-usage.json"   # 本腳本累計的 Azure 字元用量（放在題庫 json 同一層，不含金鑰）
ENGINE = DEFAULT_ENGINE       # 版本紀錄用：換引擎時改這個名字，舊檔就會被視為「舊版」可重錄（edge-tts 舊檔用 --redo 可重錄）
AZURE_FORMAT = "audio-24khz-48kbitrate-mono-mp3"   # 輸出格式（和原本 edge-tts 的 24kHz/48kbps 相同）
AZURE_RETRIES = 5             # 每個檔最多嘗試幾次（429／5xx／網路錯誤才重試）
PAUSE_MS = 300                # Part 7 多人聊天：不同人說話之間停幾毫秒
PRICE_USD_PER_M_CHARS = 15.0  # 只用來「估算」費用（標準 Neural 每百萬字元）；請對照 Azure 定價頁自行修改
PRICE_HD_USD_PER_M_CHARS = 30.0   # HD（DragonHD／Omni）聲音每百萬字元的估算價（第三方資料；Omni 價格未確認，暫用同價，請對照 Azure 定價頁自行修改）
HD_MARK = ":DragonHD"         # 聲音名稱含這串就視為 HD 聲音
HD_FALLBACK = True         # HD 聲音被拒絕（例如這個區域沒有 HD）時，依序降級：Multilingual（中）→ 標準 Neural（低），不讓整批失敗。False＝不准降到比設定差
TRY_OMNI = True            # 設定是 DragonHD 的聲音，先試更新的 Dragon HD Omni（預覽版）；這個區域不支援就自動退回 DragonHD（被拒絕 2 次且從未成功就不再試）
HD_PARAMS = "temperature=0.7" # HD 聲音的隨機度（0～1，越低越穩定、每次念法越一致；預設 1.0）。設成 "" 就不加
# 發音字典：專有名詞（地名、人名、公司名）TTS 唸錯時，改成「聽起來對的拼法」。
# 也可放 pronounce.json（和 daily.json 同資料夾，格式 {"Kaohsiung": "Gow-shee-ong"}），會和這裡合併。
# 只在合成時替換，不影響網頁顯示、檔名與版本紀錄。區分大小寫、整字比對。
PRONOUNCE = {
    # "Kaohsiung": "Gow-shee-ong",
    # "Nguyen": "Win",
}
PRON_FILE = "pronounce.json"
PRON = dict(map={}, re=None)
# --- Kokoro（本機離線免費）---
KOKORO_REPO = "hexgrad/Kokoro-82M"
KOKORO_SR = 24000             # Kokoro 固定輸出 24kHz
KOKORO_BITRATE = 64           # mp3 位元率（kbps）；原本 Azure 是 48，Kokoro 預設給高一點
KOKORO_USE_RATE = True        # True＝套用各題庫的語速（-5%／-10% 換成 speed 0.95／0.90）；Kokoro 沒有 HD 不支援語速的限制
# Azure 聲音（只看人名）→ Kokoro 聲音。美式 af_／am_，英式 bf_／bm_；沒列到的聲音依 VOICES 奇偶用 _F／_M。
KOKORO_VOICE_MAP = {
    "en-US-Ava": "af_heart",       # 女（美）
    "en-US-Andrew": "am_michael",  # 男（美）
    "en-US-Emma": "af_bella",      # 女（美）
    "en-US-Brian": "am_adam",      # 男（美）
    "en-GB-Sonia": "bf_emma",      # 女（英）
    "en-GB-Ryan": "bm_george",     # 男（英）
    "en-AU-Natasha": "bf_isabella",  # 女（澳）← Kokoro 沒有澳式，借用英式
    "en-AU-William": "bm_lewis",     # 男（澳）← 同上
    "_F": "af_heart",
    "_M": "am_michael",
}
MARK_GLOB = "audio-redo*.json"  # 網頁「🚩 標記」下載的重錄清單（和 daily.json 放同一層；下載多次的 audio-redo (1).json 也會一起讀）
MARK_SWAP_VOICE = True        # 標記重錄的檔換一個聲音（Kokoro 同聲音同文字會念得一模一樣）；False＝維持原聲音
LOG_NAME = "voices-log.json"  # 版本紀錄檔（和題庫 json 放同一層）：記每個 mp3 用過的聲音／語速／日期

# 各題庫：file＝題庫 json；sub＝audio 底下的資料夾；rate＝語速（"-10%" 更慢、"+0%" 正常）；
#        timeout＝單一檔案最久等幾秒（None＝不限）；secs＝每個檔約幾秒（只用來估算時間）
CFG = {
    "part1": dict(file="part1.json", sub="p1", rate="-5%", timeout=30, secs=1.5, name="{id}-s{n:02d}.mp3"),
    "part2": dict(file="part2.json", sub="p2", rate="-5%", timeout=30, secs=1.5,
                  name_q="{id}-q.mp3", name="{id}-s{n:02d}.mp3"),
    "part3": dict(file="part3.json", sub="p3", rate="+0%", timeout=30, secs=1.5, name="{id}-s{n:02d}.mp3"),
    "part4": dict(file="part4.json", sub="p4", rate="+0%", timeout=90, secs=8, name="{id}.mp3"),
    "part5": dict(file="part5.json", sub="p5", rate="+0%", timeout=30, secs=1.5, name="{id}.mp3", blank="_____"),
    "part6": dict(file="part6.json", sub="p6", rate="+0%", timeout=90, secs=6, name="{id}.mp3"),
    "part7": dict(file="part7.json", sub="p7", rate="+0%", timeout=90, secs=6, name="{key}.mp3",
                  noaud=("form", "invoice", "schedule", "table")),   # noaud：這些類型不朗讀（與 part7.js 相同）
    "daily": dict(file="daily.json", sub="daily", rate=None, timeout=None, secs=1.5),
}

# Daily 專用
MAKE_DEEP = True              # 深入詳解（word_deep.json）：單字（共用庫）＋ 詳解裡沒有的例句／短文（vocab/{句子slug}.mp3）
MAKE_PASSAGE = True           # 文章整篇 audio/daily/{id}.mp3
MAKE_VOCAB = True             # 詳解項目本身（單字／片語／句子）
MAKE_CTX = True               # 含該字的那一句
USE_CLIPS = True              # 句子就是文章裡的一句、而且能直接播文章 mp3 的，不另外錄（判斷在 clips_文章片段清單.py）；改成 False＝全部都錄
MAKE_EXAMPLES = True          # 詳解頁的例句
MAKE_COLLOC = True            # 常用搭配的片語與例句（collocations[].phrase／example）
MAKE_FORMS = True             # 屈折變化的字（forms[].w，共用庫）＋ 它的例句（forms[].example.en）_fx{k}.mp3（逐篇存放）
MAKE_FAMILY = True            # 相關字（family[].w）與它的例句
MAKE_DERIVED = True           # 衍生字（derived[].w）＋ 它的例句（derived[].example.en）_dx{k}.mp3
MAKE_CONFUSABLE = True        # 易混淆的例句（confusable[].example.en）_cf{k}.mp3
MAKE_SIMILAR = True           # 近義片語（similar）：片語／單字本身發音（共用庫）＋ 例句 _sx{k}.mp3
MAKE_EN = True                # 英文解說（en）整句 _en.mp3（逐篇存放）
MAKE_PARA = True              # 句子的同義改寫（paraphrase[].en）_pr{k}.mp3（逐篇存放）
MAKE_KEYWORDS = True          # 句子詳解的「句中值得注意的字」（key_words[].w），走共用庫
MAKE_POS = True               # 多詞性（pos_uses）：每個詞性的單字發音 _pw{k}.mp3 ＋ 例句 _p{k}.mp3 ＋ 英文解說 _pe{k}.mp3
MAKE_PHRASES = True           # 簡報常用句型（presentation_phrases[].phrase）整句 {句型slug}.mp3（放 vocab/，與網頁 speakPhrase 一致；省略號不念）
MAKE_SENSE = True             # 多義（senses）：每個意思的單字發音 _sw{k}.mp3 ＋ 例句 _s{k}.mp3 ＋ 英文解說 _se{k}.mp3
MAKE_HET = True               # 同字不同音（record 名詞／動詞念法不同）：pos_uses／senses／forms 裡同一個字有 2 種以上不同音標（只差字尾不算）時，每個項目另錄專屬音檔 _hp{k}／_hs{k}／_hf{k}.mp3（念「帶詞性的小片語」：the record／to record／very alternate；屈折形動詞第三人稱念 she records）；規則與網頁 hetero.js 一致
MAKE_SAY = True               # 網頁「＋」自訂發音（says[].say）：共用發音庫 words/{文字slug}.mp3
MAKE_EXTRA_EX = True          # 網頁「＋」追加的例句（各用法底下的 extra_examples）：_p{k}x{j}／_s{k}x{j}／_c{k}x{j}／_fx{k}x{j}／_mx{k}x{j}／_sx{k}x{j}／_cf{k}x{j}.mp3
PASSAGE_RATE = "-5%"          # 文章語速
VOCAB_RATE = "-10%"           # 單字／句子語速（單字慢一點比較聽得清楚）
PASSAGE_VOICES = VOICES       # 文章：依 id 固定挑一個聲音
VOCAB_VOICE = "en-US-Ava:DragonHDLatestNeural"   # 詳解項目固定同一個聲音
# ================================================================================

HERE = Path(__file__).resolve().parent
VOCAB_SUB = Path("audio") / "daily" / "vocab"
WORDS_SUB = Path("audio") / "daily" / "words"   # 共用單字發音庫：{單字}.mp3，同一個字只錄一次（單字類；例句與句子在 vocab/，檔名不含文章 id）


# ------------------------------- 共用小工具 -------------------------------
def ok_file(p: Path) -> bool:
    return p.exists() and p.stat().st_size > 1000


def load_pron(root):
    d = dict(PRONOUNCE)
    try:
        j = json.loads((Path(root) / PRON_FILE).read_text(encoding="utf-8-sig"))
        if isinstance(j, dict):
            d.update({str(k): str(v) for k, v in j.items() if not str(k).startswith("_") and str(k).strip()})
    except (OSError, ValueError):
        pass
    keys = sorted((k for k in d if k.strip()), key=len, reverse=True)
    PRON["map"] = d
    PRON["re"] = re.compile(r"(?<![A-Za-z])(" + "|".join(re.escape(k) for k in keys) + r")(?![A-Za-z])") if keys else None


def apply_pron(t):
    return PRON["re"].sub(lambda m: PRON["map"][m.group(1)], t) if PRON["re"] else t


# ------------------------------- 版本紀錄（voices-log.json） -------------------------------
# STATE["redo"]：0＝只補缺的檔；1＝再加上「紀錄的聲音／語速／引擎和目前設定不同」的檔；2＝再加上「沒有紀錄的舊檔」
STATE = dict(root=None, log={}, redo=0, dirty=0, stamp=False)


def log_path(root) -> Path:
    return Path(root) / LOG_NAME


def begin(root):
    """讀取版本紀錄（每個 plan_* 開頭呼叫）。"""
    root = Path(root)
    STATE["root"] = root
    load_pron(root)
    try:
        j = json.loads(log_path(root).read_text(encoding="utf-8-sig"))
        STATE["log"] = j.get("files") or {} if isinstance(j, dict) else {}
    except (OSError, ValueError):
        STATE["log"] = {}
    STATE["dirty"] = 0
    STATE["marks"] = load_marks(root)


def load_marks(root):
    """→ {相對路徑: 標記時間(ms)}；多個檔合併，同一路徑取最新。"""
    out = {}
    for f in sorted(Path(root).glob(MARK_GLOB)):
        try:
            for k, t in json.loads(f.read_text(encoding="utf-8-sig"))["files"].items():
                out[k] = max(out.get(k, 0), int(t))
        except (OSError, ValueError, KeyError, TypeError, AttributeError) as ex:
            print(f"⚠ {f.name} 讀取失敗，略過：{ex}")
    return out


def clear_done_marks(root, log):
    """清單裡的檔全部重錄完才刪掉那份 audio-redo*.json；還有沒做完的就保留。"""
    for f in sorted(Path(root).glob(MARK_GLOB)):
        try:
            files = json.loads(f.read_text(encoding="utf-8-sig"))["files"]
            left = sum(1 for k, t in files.items() if ((STATE["log"].get(k) or {}).get("mark") or 0) < int(t))
            if left:
                log(f"{f.name} 還有 {left} 個未重錄，先保留。")
            elif save_uk(root, log):   # 清單帶的英式標籤先存好，才能刪清單
                f.unlink()
                log(f"標記的檔都重錄完了，已刪除 {f.name}")
        except (OSError, ValueError, KeyError, TypeError, AttributeError) as ex:
            log(f"⚠ 無法處理 {f.name}：{ex}")


def is_marked(path):
    """網頁標記過、而且標記之後還沒重錄。"""
    key = rel_key(path)
    t = STATE.get("marks", {}).get(key, 0)
    return t > ((STATE["log"].get(key) or {}).get("mark") or 0)


def swap_voice(job):
    """同性別、同口音換下一個 Kokoro 聲音（優先用你勾選過的聲音）。"""
    rec = STATE["log"].get(rel_key(job["path"])) or {}
    now = kokoro_voice(rec.get("voice") or job["voice"])[0]
    if rel_key(job["path"]).startswith("audio/daily/") and KSEL:   # Daily：只在你勾選的聲音裡換下一個，不分男女
        art = Path(job["path"]).parent.name == "daily"
        mine = KSEL["daily_f"] + KSEL["daily_m"] if art else KSEL["daily"][daily_cat(job["path"], job.get("text", ""))]
        mine = accent_pool(mine, not art and norm(speak_text(job.get("text", ""))) in STATE.get("uk", ()))
        if [n for n in mine if n != now]:
            return mine[(mine.index(now) + 1 if now in mine else 0) % len(mine)]
    mine = [n for k in ("pool_f", "pool_m", "daily_f", "daily_m") for n in KSEL.get(k) or []]
    mine += [n for vs in KSEL.get("daily", {}).values() for n in vs]
    pool = [n for n in dict.fromkeys(mine) if n[:2] == now[:2]]
    if not [n for n in pool if n != now]:
        pool = [n for n, _, _ in KOKORO_ALL if n[:2] == now[:2]]
    return pool[(pool.index(now) + 1 if now in pool else 0) % len(pool)]


def rel_key(path):
    try:
        k = Path(path).relative_to(STATE["root"]).as_posix()
        return k[5:] if k.startswith("exam/audio/") else k   # 紀錄鍵維持舊格式（不含 exam/），搬進 exam/ 後舊紀錄仍對得上
    except (ValueError, TypeError):
        return Path(path).as_posix()


def text_key(t):
    """比對「念的文字有沒有改」用：忽略大小寫與標點。要和 notes.js 的 dnAuKey 一致。"""
    return re.sub(r"[^a-z0-9$%\u00c0-\u024f\u4e00-\u9fff]+", " ", str(t or "").lower()).strip()


def job_text(job):
    return " ".join(t for t, _ in job["parts"]) if job.get("parts") else job.get("text", "")


def check_text(path, text):
    """已存在的 mp3：回傳 True＝文稿改過、mp3 還是舊的。
    檔案大小和紀錄不同＝使用者手動覆蓋過 → 把紀錄更新成現在的文字（不列入重錄）。
    --stamp：沒有文字紀錄的舊檔，把現在的文字記下來當基準。"""
    key, size = rel_key(path), Path(path).stat().st_size
    rec = STATE["log"].get(key)
    if not rec or not rec.get("text"):
        if STATE["stamp"]:
            STATE["log"][key] = dict(rec or {}, text=text, size=size)
            STATE["dirty"] += 1
        return False
    if rec.get("size") and rec["size"] != size:
        STATE["log"][key] = dict(text=text, size=size, engine="manual", **({"mark": rec["mark"]} if rec.get("mark") else {}),
                                 date=datetime.fromtimestamp(Path(path).stat().st_mtime).strftime("%Y-%m-%d %H:%M"))
        STATE["dirty"] += 1
        return False
    return text_key(rec["text"]) != text_key(text)


def need(path, sig, rate, text=None):
    """回傳 None＝不用做；"new"＝缺檔；"redo"＝檔案在，但版本和目前設定不同（依 STATE["redo"] 決定要不要列入）。
    sig＝聲音（Part 7 多人聊天為各段聲音用 | 相連）。"""
    if STATE.get("wanted") is not None:   # --clean-orphans（舊名 --clean-deep）：記下目前所有用得到的檔
        STATE["wanted"].add(Path(path))
    if not ok_file(path):
        return "new"
    if is_marked(path):
        return "redo"
    if text is not None and check_text(path, text):
        return "redo"
    if STATE["redo"] <= 0:
        return None
    rec = STATE["log"].get(rel_key(path))
    if rec is None or "voice" not in rec:   # 只有 --stamp 補的文字紀錄＝仍視為沒有版本紀錄
        return "redo" if STATE["redo"] >= 2 else None
    # 想用的聲音（want）要和現在設定相同；實際用的聲音只要「同一個人、等級不比設定差」就算新（Omni 成功＝比設定好，不重錄；降到中／低＝重錄）
    want = rec.get("want", rec.get("voice"))
    same = (rec.get("engine") == ENGINE and want == sig and (rec.get("mark") or sig_ok(rec.get("voice") or "", sig))
            and (rec.get("rate") or "") == (rate or ""))
    return None if same else "redo"


def load_clips(root, items):
    """plan_daily 開始時呼叫：每一句文章原句能不能直接播文章 mp3 → STATE["clips"]＝{識別碼: clip／wait／rec}。算不出來就照舊全部列入。"""
    STATE.update(clips={}, clip_skip=set(), clip_wait=set())
    f = Path(root) / "clips_文章片段清單.py"
    if not USE_CLIPS:
        return
    try:
        spec = importlib.util.spec_from_file_location("clips_mod", f)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        STATE["clips"] = mod.build(root, items)[1]
    except Exception as ex:
        print(f"⚠ 無法判斷哪些句子能播文章 mp3，這次照舊全部列入：{ex}")


def need_sent(path, sig, rate, text):
    """句子 mp3 用：能直接播文章 mp3 的不用錄；文章還沒對時的先不錄（對時後才知道要不要錄）。其餘同 need()。
    清理孤兒檔時（STATE["wanted"]）不套用，所以現有的句子 mp3 不會被當成孤兒。"""
    st = None if STATE.get("wanted") is not None or OLD_KEEP.search(Path(path).name) else (STATE.get("clips") or {}).get(sent_id(text))
    if st == "clip":
        STATE["clip_skip"].add(sent_id(text))
        return None
    r = need(path, sig, rate, text)
    if r == "new" and st == "wait":
        STATE["clip_wait"].add(sent_id(text))
        return None
    return r


def clip_note():
    """清單下方的說明：有幾句先不錄。沒有就回傳空字串。"""
    w = len(STATE.get("clip_wait") or ())
    return f"有 {w} 句文章原句先不錄：文章還沒有 mp3 或還沒對時。請先對時（daily_timestamps_文章對時.py），再回來按「重新掃描」；能播文章 mp3 的就不用錄。" if w else ""


def record(path, sig, rate, want=None, text=""):
    """sig＝實際用的聲音；want＝設定想用的聲音（沒傳＝同 sig）。"""
    key = rel_key(path)
    mark = STATE.get("marks", {}).get(key) or (STATE["log"].get(key) or {}).get("mark")
    STATE["log"][key] = dict(voice=sig, want=want or sig, **({"mark": mark} if mark else {}), rate=rate or "", engine=ENGINE,
                                       date=datetime.now().strftime("%Y-%m-%d %H:%M"),
                                       text=text, size=Path(path).stat().st_size)
    STATE["dirty"] += 1


def save_log(root=None):
    root = Path(root or STATE["root"])
    tmp = root / (LOG_NAME + ".tmp")
    data = dict(v=1, files=dict(sorted(STATE["log"].items())))
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(log_path(root))
    STATE["dirty"] = 0


def is_hd(v):
    return HD_MARK in v


def is_omni(v):
    return ":DragonHDOmni" in v


def short(v):
    if is_omni(v):
        return v.split("-")[-1].split(":")[0] + " Omni"
    if is_hd(v):
        return v.split("-")[-1].split(":")[0] + " HD"
    return v.split("-")[-1].replace("Neural", "")


# ------------------------------- 音質等級（高／中／低）-------------------------------
TIER_TAG = {0: "高·Omni", 1: "高·HD", 2: "中", 3: "低"}
TIER_NAME = {0: ("高", "Dragon HD Omni"), 1: ("高", "Dragon HD"), 2: ("中", "Multilingual Neural"), 3: ("低", "標準 Neural")}


def tier_of(v):
    """回傳 0＝Omni／1＝Dragon HD／2＝Multilingual／3＝標準 Neural（數字越小音質越高）。"""
    if is_omni(v):
        return 0
    if is_hd(v):
        return 1
    if "Multilingual" in v:
        return 2
    return 3


def speaker_of(v):
    """en-US-Ava:DragonHDLatestNeural／en-US-AvaMultilingualNeural／en-US-AvaNeural → en-US-Ava"""
    b = v.split(":")[0]
    for suf in ("MultilingualNeural", "Neural"):
        if b.endswith(suf):
            return b[: -len(suf)]
    return b


def sig_ok(actual, wanted):
    """actual／wanted＝聲音簽名（多人用 | 相連）：同一個人、且實際等級不比想用的差。"""
    a, w = actual.split("|"), wanted.split("|")
    return len(a) == len(w) and all(speaker_of(x) == speaker_of(y) and tier_of(x) <= tier_of(y) for x, y in zip(a, w))


def voice_chain(v):
    """這個聲音「由高到低」的嘗試順序。標準 Neural（英式、澳式）沒有更高版本，就只有它自己。"""
    if not is_hd(v):
        return [v]
    base = v.split(":")[0]
    omni, hd = base + ":DragonHDOmniLatestNeural", base + ":DragonHDLatestNeural"
    ch = [omni] if (TRY_OMNI and not is_omni(v)) else []
    ch.append(v)
    if is_omni(v) and HD_FALLBACK:
        ch.append(hd)
    if HD_FALLBACK:
        ch += [base + "MultilingualNeural", base + "Neural"]
    return list(dict.fromkeys(ch))


# 本次執行的統計（generate() 開始時清空）：VSTAT＝每個聲音版本在這個區域成功／被拒絕幾次；STATS＝實際使用（實際聲音, 想用的聲音）→ 段數
VSTAT, STATS = {}, {}


def match_key(key, p):
    """前綴比對（d1 / d2-001）；以 - 開頭則比對結尾（-e / -m / -h 依難度）。"""
    key, p = key.lower(), p.lower()
    return key.endswith(p) if p.startswith("-") else key.startswith(p)


def select_by_words(groups, text):
    """依單字／片語（或缺檔的檔名 xxx.mp3）勾選詳解：text 可用逗號、分號分隔多個。每個字先比「完全相同」（比 text 或原形 lemma，不分大小寫）；
    完全相同找不到，才退一步找「包含」（例：輸入 submit 也會找到 submitted、submit to）。只看詳解項目，不含文章。"""
    chosen = set()
    for tok in re.split(r"[,，;；\s]+" if ".mp3" in str(text).lower() else r"[,，;；]+", str(text)):
        q = re.sub(r"\s+", " ", tok).strip().lower()
        if not q:
            continue
        if q.endswith(".mp3"):   # 直接貼檔名（網頁「🔧 音檔修復」每列的 📋）：選出「含這個缺檔」的那一組；共用庫 words/ 的檔也找得到
            q = q.replace("\\", "/").split("/")[-1]
            chosen.update(i for i, g in enumerate(groups) if any(j["name"].lower() == q for j in g["jobs"]))
            continue
        pool = [(i, g) for i, g in enumerate(groups) if g.get("word")]
        hit = [i for i, g in pool if q in (g["word"].lower(), g.get("lemma", "").lower())]
        if not hit:
            hit = [i for i, g in pool if q in g["word"].lower() or q in g.get("lemma", "").lower()]
        chosen.update(hit)
    return sorted(chosen)


def bank_path(root, fname) -> Path:
    """題庫位置：先找根目錄，沒有再找 exam/（多益考題區 part1～7.json 收在那裡）。"""
    p, q = Path(root) / fname, Path(root) / "exam" / fname
    return q if not p.exists() and q.exists() else p


def part_audio(root) -> Path:
    """Part 1～7 與字母 A～E 的音檔資料夾：exam/audio；還沒搬時沿用 audio。"""
    p = Path(root) / "exam" / "audio"
    return p if p.is_dir() else Path(root) / "audio"


def load_items(root: Path, fname):
    data = json.loads(bank_path(root, fname).read_text(encoding="utf-8-sig"))
    return data["items"] if isinstance(data, dict) else data


def gender_voice(iid, g):
    """依性別（F／M）挑女聲／男聲，同一個 id 固定同一個。"""
    pool = VOICES[1::2] if g == "M" else VOICES[0::2]
    return pool[zlib.crc32(iid.encode("utf-8")) % len(pool)]


def letters_group(audio: Path, rate):
    if not MAKE_LETTERS:
        return None
    jobs = []
    for ch in LETTERS:
        path = audio / f"{ch}.mp3"
        r = need(path, LETTER_VOICE, rate)
        if r:
            jobs.append(dict(item="letters", name=f"{ch}.mp3", text=f"{ch}.", voice=LETTER_VOICE, rate=rate,
                             path=path, redo=(r == "redo")))
    if jobs:
        return dict(key="letters", total=len(LETTERS), voice=LETTER_VOICE, jobs=jobs)
    return None


def clip(text, n=70):
    return text if len(text) <= n else text[:n] + "…"


# =============================== Part 1：照片描述 ===============================
def plan_part1(root: Path):
    """一題的 pool 句子用同一個聲音（依題目 id 固定挑一個），模擬 TOEIC 多種口音。"""
    C = CFG["part1"]
    begin(root)
    items = load_items(root, C["file"])
    audio = part_audio(root)
    groups = []
    for it in items:
        if it.get("skip") or not it.get("pool"):
            continue
        iid = it["id"]
        voice = VOICES[zlib.crc32(iid.encode("utf-8")) % len(VOICES)]
        jobs = []
        for i, p in enumerate(it["pool"], 1):
            name = C["name"].format(id=iid, n=i)
            path = audio / C["sub"] / name
            r = need(path, voice, C["rate"])
            if r:
                jobs.append(dict(item=iid, name=name, text=p["t"], voice=voice, path=path, redo=(r == "redo")))
        if jobs:
            groups.append(dict(key=iid, total=len(it["pool"]), voice=voice, jobs=jobs))
    g = letters_group(audio, C["rate"])
    if g:
        groups.append(g)
    return groups


# =============================== Part 2：應答問題 ===============================
def pick_voices_p2(iid):
    """回傳 (問句聲音, 回答聲音)：性別相反，依題目 id 固定。"""
    h = zlib.crc32(iid.encode("utf-8"))
    qi = h % len(VOICES)
    others = [i for i in range(len(VOICES)) if i % 2 != qi % 2]
    return VOICES[qi], VOICES[others[(h >> 8) % len(others)]]


def plan_part2(root: Path):
    C = CFG["part2"]
    begin(root)
    items = load_items(root, C["file"])
    audio = part_audio(root)
    groups = []
    for it in items:
        if it.get("skip") or not it.get("pool") or not (it.get("q") or {}).get("t"):
            continue
        iid = it["id"]
        qv, av = pick_voices_p2(iid)
        jobs = []
        name = C["name_q"].format(id=iid)
        path = audio / C["sub"] / name
        r = need(path, qv, C["rate"])
        if r:
            jobs.append(dict(item=iid, name=name, text=it["q"]["t"], voice=qv, path=path, redo=(r == "redo")))
        for i, p in enumerate(it["pool"], 1):
            name = C["name"].format(id=iid, n=i)
            path = audio / C["sub"] / name
            r = need(path, av, C["rate"])
            if r:
                jobs.append(dict(item=iid, name=name, text=p["t"], voice=av, path=path, redo=(r == "redo")))
        if jobs:
            groups.append(dict(key=iid, total=len(it["pool"]) + 1, voice=f"問 {short(qv)} / 答 {short(av)}", jobs=jobs))
    g = letters_group(audio, C["rate"])
    if g:
        groups.append(g)
    return groups


# =============================== Part 3：簡短對話 ===============================
def pick_voices_p3(it):
    """回傳 {說話者 id: 聲音}。依性別分女聲／男聲，同性別的多位說話者用不同聲音；依題目 id 固定。"""
    h = zlib.crc32(it["id"].encode("utf-8"))
    fem, mal = VOICES[0::2], VOICES[1::2]
    used = {"F": 0, "M": 0}
    out = {}
    for s in it.get("speakers") or []:
        g = "M" if s.get("gender") == "M" else "F"
        pool = mal if g == "M" else fem
        out[s["id"]] = pool[(h + (h >> 8 if g == "M" else 0) + used[g]) % len(pool)]
        used[g] += 1
    return out


def plan_part3(root: Path):
    C = CFG["part3"]
    begin(root)
    items = load_items(root, C["file"])
    audio = part_audio(root)
    groups = []
    for it in items:
        if not isinstance(it, dict) or it.get("skip") or not it.get("id") or not it.get("dialogue"):
            continue
        iid = it["id"]
        vmap = pick_voices_p3(it)
        fallback = VOICES[0]
        jobs = []
        for i, line in enumerate(it["dialogue"], 1):
            name = C["name"].format(id=iid, n=i)
            path = audio / C["sub"] / name
            v = vmap.get(line.get("sp"), fallback)
            r = need(path, v, C["rate"])
            if r:
                jobs.append(dict(item=iid, name=name, text=line["t"], voice=v,
                                 path=path, sp=line.get("sp", "?"), redo=(r == "redo")))
        if jobs:
            vtxt = " / ".join(f"{sp} {short(v)}" for sp, v in vmap.items())
            groups.append(dict(key=iid, total=len(it["dialogue"]), voice=vtxt, jobs=jobs))
    return groups


# =============================== Part 4：簡短獨白 ===============================
def say_text_p4(it):
    """整段獨白：每句英文以空白相連（與 part4.js 的複製錄音稿相同）。"""
    return " ".join(l["t"].strip() for l in it["script"] if l.get("t"))


def plan_part4(root: Path):
    C = CFG["part4"]
    begin(root)
    items = load_items(root, C["file"])
    audio = part_audio(root)
    groups = []
    for it in items:
        if (not isinstance(it, dict) or it.get("skip") or not it.get("id")
                or not isinstance(it.get("script"), list) or not it["script"]):
            continue
        iid = it["id"]
        sp = (it.get("speakers") or [{}])[0]          # 依 speakers[0].gender（F／M）選女聲／男聲
        g = "M" if sp.get("gender") == "M" else "F"
        v = gender_voice(iid, g)
        name = C["name"].format(id=iid)
        path = audio / C["sub"] / name
        r = need(path, v, C["rate"])
        if r:
            text = say_text_p4(it)
            job = dict(item=iid, name=name, text=text, voice=v, path=path, sp=g, redo=(r == "redo"))
            groups.append(dict(key=iid, total=1, voice=f"{g} {short(v)}", jobs=[job],
                               sample=f"（{len(it['script'])} 句，{len(text)} 字）{clip(text)}"))
    return groups


# =============================== Part 5：句子填空 ===============================
def say_text_p5(it):
    """與 part5.js 的 sayText 一致：有 say 念 say，否則念答案填入的完整句。"""
    if it.get("say"):
        return it["say"]
    return it["sentence"]["t"].replace(CFG["part5"]["blank"], it["answer"]["t"])


def plan_part5(root: Path):
    C = CFG["part5"]
    BLANK = C["blank"]
    begin(root)
    items = load_items(root, C["file"])
    audio = part_audio(root)
    groups = []
    for it in items:
        if (not isinstance(it, dict) or it.get("skip") or not it.get("id")
                or not isinstance(it.get("sentence"), dict) or not (it.get("answer") or {}).get("t")
                or str(it["sentence"].get("t", "")).count(BLANK) != 1):
            continue
        iid = it["id"]
        g = "M" if it.get("voice") == "M" else "F"     # 依題目 voice 欄位（F／M）
        v = gender_voice(iid, g)
        name = C["name"].format(id=iid)
        path = audio / C["sub"] / name
        r = need(path, v, C["rate"])
        if r:
            job = dict(item=iid, name=name, text=say_text_p5(it), voice=v, path=path, sp=g, redo=(r == "redo"))
            groups.append(dict(key=iid, total=1, voice=f"{g} {short(v)}", jobs=[job]))
    return groups


# =============================== Part 6：段落填空 ===============================
def say_text_p6(it):
    """與 part6.js 的 sayText 一致：有 say 念 say，否則念標頭＋各段落（空格填入正解）。"""
    if it.get("say"):
        return str(it["say"])
    ans = {q.get("n"): (q.get("answer") or {}).get("t", "") for q in it.get("questions") or []}
    head = [h for h in (it.get("head") or []) if h]
    parts = [". ".join(head) + "."] if head else []
    parts += [re.sub(r"\[\[(\d)\]\]", lambda m: ans.get(int(m.group(1)), ""), p) for p in it["body"] if isinstance(p, str)]
    return " ".join(parts)


def plan_part6(root: Path):
    C = CFG["part6"]
    begin(root)
    items = load_items(root, C["file"])
    audio = part_audio(root)
    groups = []
    for it in items:
        if not isinstance(it, dict) or it.get("skip") or not it.get("id") or not isinstance(it.get("body"), list) or not it["body"]:
            continue
        iid = it["id"]
        g = "M" if it.get("voice") == "M" else "F"     # 依文章 voice 欄位（F／M）
        v = gender_voice(iid, g)
        name = C["name"].format(id=iid)
        path = audio / C["sub"] / name
        r = need(path, v, C["rate"])
        if r:
            text = say_text_p6(it)
            job = dict(item=iid, name=name, text=text, voice=v, path=path, sp=g, redo=(r == "redo"))
            groups.append(dict(key=iid, total=1, voice=f"{g} {short(v)}", jobs=[job],
                               sample=f"（{len(text.split())} 字）{clip(text)}"))
    return groups


# =============================== Part 7：閱讀理解 ===============================
def strip_marks(t):
    """插入題的 [1]–[4] 標記不念（與 part7.js 的 strip 相同）。"""
    return re.sub(r"\s+", " ", re.sub(r"\s*\[[1-4]\]\s*", " ", str(t))).strip()


def voice_of(gender, key, used=0):
    """依性別（F／M）與 key 固定挑一個聲音；used＝同性別已用過幾個（讓同性別的人聲音不同）。"""
    pool = VOICES[1::2] if gender == "M" else VOICES[0::2]
    h = zlib.crc32(key.encode("utf-8"))
    return pool[((h >> 8 if gender == "M" else h) + used) % len(pool)]


def punct(t):
    """片段結尾若不是標點就補句點，串在一起時才會有停頓。"""
    return t if not t or t[-1] in ".,!?:;)\"'" else t + "."


def doc_parts(d, key):
    """回傳 ([(文字, 聲音), ...], 聲音說明)。chat 每則訊息一段，其餘整份一段。"""
    g = "M" if d.get("voice") == "M" else "F"
    if d.get("say") and d.get("kind") != "chat":
        v = voice_of(g, key)
        return [(strip_marks(d["say"]), v)], f"{g} {short(v)}"
    if d.get("kind") == "chat":
        vmap, used, desc = {}, {"F": 0, "M": 0}, []
        for who, gen in (d.get("speakers") or {}).items():
            gg = "M" if gen == "M" else "F"
            vmap[who] = voice_of(gg, key, used[gg])
            used[gg] += 1
            desc.append(f"{who.split()[0]} {short(vmap[who])}")
        dv = voice_of(g, key)
        parts = [(m["t"].strip(), vmap.get(m.get("who"), dv)) for m in d.get("messages") or [] if m.get("t")]
        return parts, " / ".join(desc)
    v = voice_of(g, key)
    lines = [punct(strip_marks(t)) for t in (d.get("head") or []) + (d.get("body") or []) if isinstance(t, str)]
    return [(" ".join(x for x in lines if x), v)], f"{g} {short(v)}"


def plan_part7(root: Path):
    C = CFG["part7"]
    begin(root)
    items = load_items(root, C["file"])
    audio = part_audio(root)
    groups = []
    for it in items:
        if not isinstance(it, dict) or it.get("skip") or not it.get("id") or not isinstance(it.get("docs"), list):
            continue
        iid = it["id"]
        jobs, total, vdesc = [], 0, []
        for k, d in enumerate(it["docs"], 1):
            if not isinstance(d, dict) or d.get("read") is False or d.get("kind") in C["noaud"]:
                continue
            total += 1
            key = f"{iid}-d{k}"
            name = C["name"].format(key=key)
            path = audio / C["sub"] / name
            parts, vd = doc_parts(d, key)
            if not parts or not any(t for t, _ in parts):
                continue
            r = need(path, "|".join(v for _, v in parts), C["rate"])
            if not r:
                continue
            text = " ".join(t for t, _ in parts)
            jobs.append(dict(item=iid, name=name, text=text, voice=parts[0][1], parts=parts, path=path,
                             sp=d.get("kind", ""), redo=(r == "redo")))
            vdesc.append(f"d{k} {vd}")
        if jobs:
            groups.append(dict(key=iid, total=total, voice=" | ".join(vdesc), jobs=jobs,
                               sample=f"[{jobs[0]['sp']}] {clip(jobs[0]['text'])}"))
    return groups


# =============================== Daily：每日文章＋詳解 ===============================
def norm(s):
    return re.sub(r"\s+", " ", str(s or "").strip().lower())


def fnv6(s):
    h = 0x811C9DC5
    for b in s.encode("utf-8"):
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return f"{h:08x}"[:6]


def slug(text):
    """檔名規則：必須與網頁 notes.js 的 dnSlug 完全一致，不要改。"""
    k = norm(text)
    s = re.sub(r"[^a-z0-9]+", "-", k).strip("-")
    if s and len(s) <= 40:
        return s
    return s[:40].rstrip("-") + ("-" if s else "") + fnv6(k)


# ------------------------------- 句子音檔的新檔名（2026-12-26 起） -------------------------------
# 檔名＝{重點字}-{識別碼}.mp3。識別碼 sent_id 必須與 notes.js 的 dnSentId、practice.html、json_merge 完全一致，不要改；
# 前面的英文只給人看，規則寫在「檔名去除字表.txt」，可以隨時修改，只影響之後新錄的檔。
NAME_MAX = 60                                   # 重點字部分最多幾個字元（不含識別碼）
NAME_RULES = "檔名去除字表.txt"
SENT_FILE = re.compile(r"-([0-9a-f]{12})\.mp3$")
OLD_KEEP = re.compile(r"_(?:en|en2|(?:pe|se|hp|hs|hf)\d+)\.mp3$")   # 英文解說、同字不同音：維持原檔名


def sent_id(text):
    """完整原句 → 12 碼識別碼（FNV-1a 64 位元；忽略大小寫、多餘空白與彎引號的差別）。"""
    k = norm(text).replace("\u2019", "'").replace("\u2018", "'").replace("\u201c", '"').replace("\u201d", '"')
    h = 0xCBF29CE484222325
    for b in k.encode("utf-8"):
        h = ((h ^ b) * 0x100000001B3) & 0xFFFFFFFFFFFFFFFF
    return f"{h:016x}"[:12]


def load_name_rules(root):
    """讀「檔名去除字表.txt」→ dict(groups=[set…], keep=set, rank={字: 名次})。讀不到就只在太長時從後面截斷。"""
    out = dict(groups=[], keep={"not", "no", "never", "without", "before", "after"}, rank={})
    try:
        lines = (Path(root) / NAME_RULES).read_text(encoding="utf-8-sig").splitlines()
    except (OSError, UnicodeDecodeError) as ex:
        print(f"⚠ 讀不到 {NAME_RULES}，新檔名暫時不去除小字（不影響播放）：{ex}")
        return out
    words, ranking = lambda s: [w for w in re.split(r"[\s,，、]+", s.lower().replace("\u2019", "'")) if w], False
    for line in lines:
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("[常用字排名]"):
            ranking = True
            continue
        if ranking:
            for w in words(line):
                out["rank"].setdefault(w, len(out["rank"]))
            continue
        head, sep, body = line.replace("：", ":").partition(":")
        if sep and head.strip() == "永遠保留":
            out["keep"] |= set(words(body))
        elif sep and re.match(r"\d", head.strip()):
            out["groups"].append(set(words(body)))
    return out


def new_name(text, keep=()):
    """句子 → 新檔名。60 個字元以內整句保留；太長才照字表一組一組去除，再從最普通的字去除。keep＝產生這一句的單字（永遠保留）。"""
    R = STATE.get("names") or dict(groups=[], keep=set(), rank={})
    toks = []   # [原字（小寫，含撇號）, 放進檔名的寫法]
    for w in re.findall(r"[a-z0-9]+(?:'[a-z]+)*", norm(text).replace("\u2019", "'").replace("\u2018", "'")):
        s = w[:-2] if w.endswith("'s") and w[:-2] not in ("it", "he", "she", "that", "there", "let", "what", "who", "here") else w
        toks.append((s, s.replace("'", "")))
    locked = set()
    for k in keep:
        ks = re.findall(r"[a-z0-9]+", norm(k))
        if len(ks) > 1:   # 片語：整段照原樣保留；句子裡找不到整段時，只保留片語裡的重點字
            hit = [i for i in range(len(toks) - len(ks) + 1) if [x[1] for x in toks[i:i + len(ks)]] == ks]
            if hit:
                locked |= {i + j for i in hit for j in range(len(ks))}
                continue
            ks = [w for w in ks if not any(w in g for g in R["groups"])]
        for w in ks:
            stem = w[:-1] if len(w) > 4 and w[-1] in "ey" else w
            locked |= {i for i, (_, s) in enumerate(toks) if s == w or (len(stem) >= 4 and s.startswith(stem) and len(s) - len(stem) <= 4)}
    locked |= {i for i, (w, _) in enumerate(toks) if w in R["keep"] or w == "cannot" or w.endswith("n't")}
    left = list(range(len(toks)))
    size = lambda: len("-".join(toks[i][1] for i in left))
    for g in R["groups"]:
        if size() <= NAME_MAX:
            break
        left = [i for i in left if i in locked or toks[i][0] not in g]
    while size() > NAME_MAX:   # 還是太長：從最普通的字開始去除；只剩一定要保留的字時才從後面截斷
        free = [i for i in left if i not in locked]
        if not free:
            left.pop()
            continue
        far = len(R["rank"])
        worst = toks[min(free, key=lambda i: (R["rank"].get(toks[i][0], far), -i))][0]
        left = [i for i in left if i in locked or toks[i][0] != worst]
    return ("-".join(toks[i][1] for i in left) or "s") + "-" + sent_id(text) + ".mp3"


def scan_sents(root: Path):
    """plan_daily 開始時呼叫：讀字表，列出 vocab/ 現有的檔，建立「識別碼 → 檔名」。"""
    vdir = root / VOCAB_SUB
    have = set()
    if vdir.is_dir():
        with os.scandir(vdir) as it:
            have = {f.name for f in it if f.name.endswith(".mp3") and f.stat().st_size > 1000}
    ids, said = {}, {}
    for n in sorted(have):   # 兩台電腦各錄一次時可能有兩個檔：固定用排在最前面的（網頁相同）
        m = SENT_FILE.search(n)
        if m and m.group(1) not in ids:
            ids[m.group(1)] = n
            rec = STATE["log"].get(rel_key(vdir / n)) or {}
            if rec.get("text"):
                said[m.group(1)] = text_key(rec["text"])
    STATE.update(names=load_name_rules(root), have=have, ids=ids, said=said)


def sent_path(vdir: Path, old, text, keep=()):
    """這一句要用哪個檔：① 已有新檔名的檔 ② 內容相符的舊檔名 ③ 都沒有（或舊檔念的是改過之前的句子）→ 新檔名。
    old＝舊規則的檔名。回傳 Path；撞號（不同句子算出同一個識別碼）回傳 None。"""
    legacy = vdir / old
    if OLD_KEEP.search(old):
        return legacy
    sid, key = sent_id(text), text_key(text)
    if STATE["said"].setdefault(sid, key) != key:
        print(f"⚠ 識別碼相同但句子不同，這一句先不錄（請改一個字後再執行）：{text}")
        return None
    good = old in STATE["have"] and not check_text(legacy, text)
    if good and STATE.get("wanted") is not None:
        STATE["wanted"].add(legacy)   # 清理孤兒檔時：內容相符的舊檔一律不動
    name = STATE["ids"].get(sid)
    if good and name not in STATE["have"]:
        return legacy
    if STATE.get("wanted") is None and is_marked(legacy):   # 舊檔被標記重錄，但這一句會改用新檔名：舊標記到此為止
        k = rel_key(legacy)
        STATE["log"].setdefault(k, {})["mark"] = STATE["marks"][k]
        STATE["dirty"] += 1
    if not name:
        name = STATE["ids"][sid] = new_name(text, keep)
    return vdir / name


# 切句（與 speak.js 的 splitSent 相同）
ABBR = re.compile(r"\b(Mr|Mrs|Ms|Dr|Prof|Inc|Ltd|Co|Corp|St|No|vs|etc)\.$")
SENT_END = re.compile(r"[.!?]+[\"')\]]*\s+(?=[\"'(\[]?[A-Z0-9])")


def split_sent(p):
    out = []
    for m in re.finditer(r"[^\n]+", p):
        line, base = m.group(0), m.start()

        def push(s, e):
            while s < e and line[s].isspace():
                s += 1
            while e > s and line[e - 1].isspace():
                e -= 1
            if e > s:
                out.append((base + s, base + e))

        st = 0
        for k in SENT_END.finditer(line):
            if ABBR.search(line[st:k.start() + 1]):
                continue
            push(st, k.end())
            st = k.end()
        push(st, len(line))
    return out


def sentence_of(passage, text):
    i = passage.lower().find(str(text).lower())
    if i < 0:
        return None
    for a, b in split_sent(passage):
        if a <= i < b:
            return passage[a:b].strip()
    return None


# ---- 同字不同音（heteronym）：與網頁 hetero.js 的 htHet／htSay 規則完全一致，不要單獨改 ----
HET_CARRIER = {"n": "the ", "v": "to ", "adj": "very "}   # 詞性 → 念的小片語前綴（讓 TTS 依上下文念出正確的那一種；其他詞性只念單字）


def ipa_norm(s):
    s = re.sub(r"[/\s]", "", str(s or "").lower())
    s = re.sub(r"[ːˌ]", "", s)
    return re.sub(r"[ɪəɚʌᵻ]", "ə", s)   # 弱母音視為同一個：/ˈestəmət/ 與 /ˈestɪmət/ 是同一種念法


def het_say(w, pos, label=None):
    m = re.search(r"[a-z]+", str(pos or "").lower())
    k = m.group(0) if m else ""
    if k == "v" and label:   # forms：動詞第三人稱用 she presents；過去式等不會撞音，不加前綴（與 hetero.js 的 htSay 一致）
        return ("she " if "第三人稱" in str(label) else "") + w
    return HET_CARRIER.get(k, "") + w


def ipa_sfx(a, b):
    """只差字尾（revise /rɪˈvaɪz/ 與 revised /rɪˈvaɪzd/）：是不同拼法的字，不算同字不同音；與 hetero.js 的 htSfx 一致。"""
    return a != b and ((b.startswith(a) and len(b) - len(a) <= 3) or (a.startswith(b) and len(a) - len(b) <= 3))


HET_BLOCKS = (("pos_uses", "hp"), ("senses", "hs"), ("forms", "hf"))   # 區塊 → 檔名後綴（hetero.js：_hp／_hs／_hf）


def het_items(e):
    """→ {("pos_uses"|"senses"|"forms", 0起算的序號): 要念的小片語}；沒有同字不同音 → {}。規則與網頁 hetero.js 的 htHet 一致（改一邊要改另一邊）。"""
    out, grp = {}, {}
    if e.get("type") not in (None, "", "word"):
        return out
    base = str(e.get("lemma") or e.get("text") or "").strip()
    for blk, _ in HET_BLOCKS:
        for i, o in enumerate(e.get(blk) or []):
            if not isinstance(o, dict) or not o.get("ipa"):
                continue
            w = str(o.get("w") or base).strip()
            if w:
                grp.setdefault(w.lower(), []).append((blk, i, w, o))
    for lst in grp.values():
        vs = list(dict.fromkeys(ipa_norm(o["ipa"]) for _, _, _, o in lst))
        if not any(not ipa_sfx(a, b) for n, a in enumerate(vs) for b in vs[n + 1:]):
            continue   # 沒有真正不同的念法（含只差字尾）
        for blk, i, w, o in lst:
            out[(blk, i)] = het_say(w, o.get("pos"), o.get("label"))
    return out



def speak_text(t):
    return re.sub(r"\.{2,}|…", " ", str(t)).strip()


def art_id(x):
    """文章 id，與網頁 / json_merge.did() 一致：day>=8 是 D8 專案 → w1d8-1、w1d8-2…；其他天 w1d3。"""
    w, d = int(x["week"]), int(x["day"])
    return f"w{w}d8-{d - 7}" if d >= 8 else f"w{w}d{d}"


def load_daily_items(root):
    data = json.loads((root / CFG["daily"]["file"]).read_text(encoding="utf-8-sig"))
    items = data["items"] if isinstance(data, dict) else data
    return [x for x in items if isinstance(x, dict) and "week" in x and "day" in x]


def collect_entries(root, items):
    """詳解項目：extra_vocab ＋ daily-marks*.json。回傳 list of dict(qid, text, type, ctx, examples)"""
    arts = {art_id(x): x for x in items}
    ents = {}
    for qid, x in arts.items():
        for v in x.get("extra_vocab") or []:
            if not isinstance(v, dict):
                continue
            t = str(v.get("text") or v.get("word") or "").strip()
            if t:
                typ = v.get("type") or ("phrase" if re.search(r"\s", t) else "word")
                ents[(qid, norm(t))] = dict(qid=qid, text=t, type=typ, proper=bool(v.get("proper")), ctx=None, examples=v.get("examples") or [],
                                            collocations=v.get("collocations") or [], forms=v.get("forms") or [],
                                            family=v.get("family") or [], derived=v.get("derived") or [],
                                            confusable=v.get("confusable") or [], similar=v.get("similar") or [],
                                            en=str(v.get("en") or "").strip(), en2=str(v.get("en2") or "").strip(), key_words=v.get("key_words") or [], paraphrase=v.get("paraphrase") or [],
                                            pos_uses=v.get("pos_uses") or [], senses=v.get("senses") or [],
                                            lemma=str(v.get("lemma") or "").strip(),
                                              says=v.get("says") or [],
                                            usage_ctx=[str(u.get("ctx") or "").strip() for u in (v.get("usages") or []) if isinstance(u, dict) and str(u.get("ctx") or "").strip()])
    for f in sorted(root.glob("daily-marks*.json")):
        try:
            j = json.loads(f.read_text(encoding="utf-8-sig"))
        except Exception:
            continue
        for m in (j if isinstance(j, list) else (j.get("marks") or [])):
            if not isinstance(m, dict) or m.get("qid") not in arts or not str(m.get("text") or "").strip():
                continue
            t = str(m["text"]).strip()
            k = (m["qid"], norm(t))
            e = ents.setdefault(k, dict(qid=m["qid"], text=t, type=m.get("type") or "word", ctx=None, examples=[],
                                        collocations=[], forms=[], family=[], derived=[], confusable=[], pos_uses=[], senses=[], lemma="", en="", key_words=[], paraphrase=[]))
            if m.get("ctx") and m.get("src") != "detail" and norm(m["ctx"]) != norm(t):   # 從詳解頁入庫的字，ctx 只是字本身或別處的例句，不是文章裡的句子：不要拿來錄「所在句」
                e["ctx"] = str(m["ctx"]).strip()
    out = []
    for e in ents.values():
        if e["type"] != "sentence" and not e["ctx"]:
            e["ctx"] = sentence_of(str(arts[e["qid"]].get("passage") or ""), e["text"])
        out.append(e)
    out.sort(key=lambda e: (e["qid"], norm(e["text"])))
    return out


DAILY_CATS = ("單字", "解釋", "例句", "片語", "其他")   # Daily 詳解分類，Kokoro 每類可選一個以上的聲音輪流（不限人數、不分男女）


def daily_cat(path, text):
    """依檔案位置與檔名後綴分類。words/＝單字（含空格的是片語）；vocab/ 沒有後綴的整句、所在句與同義改寫 _pr＝其他。"""
    p = Path(path)
    if SENT_FILE.search(p.name):   # 新檔名看不出種類（只有標記重錄會走到這裡）
        return "例句"
    if p.parent.name == "words":
        return "片語" if " " in str(text).strip() else "單字"
    m = re.search(r"_(pw|sw|hp|hs|hf|pe|se|en|pr|cf|fx|mx|dx|sx|e|c|p|s)\d*(?:x\d+)?$", p.stem)
    k = m.group(1) if m else ""
    if k in ("pw", "sw", "hp", "hs", "hf"):
        return "單字"
    if k in ("pe", "se", "en"):
        return "解釋"
    return "例句" if k and k != "pr" else "其他"


# ---- 英式用法：只有你標成英式、或詳解明確標示「英式」的字和它的例句，才用你勾選的英國聲音（bf_／bm_）；看不出來的一律美式 ----
UK_BLOCKS = ("pos_uses", "senses", "forms", "collocations", "similar", "confusable", "family", "derived")
UK_OWN = UK_BLOCKS[:4]   # 整個單字都是英式（例 lorry）時，這幾區是它自己的用法，一起算英式；近義、易混淆等是別的字，各看各的標示


def is_uk(o, w=""):
    """這一筆詳解有沒有明確標成英式。① 中文／標籤寫「英式」且沒提到美式；② 說明寫「{這個字} 是英式…」或一開頭就說是英式用法。"""
    for f in ("zh", "label"):
        s = str(o.get(f) or "")
        if "英式" in s and "美式" not in s and not re.search(r"英式[^，。；】）]*說\s*[A-Za-z]", s):   # 「英式常說 fill in」講的是別的字
            return True
    own = (r"(?<![A-Za-z])(?<![A-Za-z] )" + re.escape(w) + r"[」”\"']?\s*(?:是|為|屬於|多用於|主要用於|偏|多見於)\s*(?:偏)?英式(?![^，。；]*(?:較常見|(?:和|與|、|也|都)美式))") if w else None
    for f in ("note", "diff", "usage", "distinguish", "grammar_note", "link"):
        s = str(o.get(f) or "")
        if "英式" not in s:   # 先擋掉絕大多數，不然每個字都要編一次比對式，很慢
            continue
        if own and re.search(own, s, re.I):
            return True
        if re.match(r"(?:偏|多用於|主要用於|多見於)英式|英式(?:英語|英文)?(?:常用|較常用|用法|說法|拼法|口語)(?=[，。；、（]|$)", s):
            return True
    return False


def uk_key(s):
    return re.sub(r"\s+", " ", str(s or "").strip().lower())


def uk_over(root):
    """你在網頁加、合併進 vocab_tags.json 的英式標籤 → {單字: True／False／[英式的意思…]}。讀不到就當作沒有。"""
    try:
        data = json.loads((Path(root) / "vocab_tags.json").read_text(encoding="utf-8-sig"))
        out = {uk_key(x["word"]): x["uk"] for x in data.get("items") or [] if isinstance(x, dict) and x.get("word") and x.get("uk") is not None}
    except (OSError, ValueError, AttributeError):
        out = {}
    for k, v in redo_uk(root).items():   # 重錄清單帶來的比較新
        out[k] = v
    return {k: v for k, v in out.items() if v is not None}


def redo_uk(root):
    """audio-redo*.json 帶的英式標籤（網頁上改過、還沒寫進 vocab_tags.json 的）→ {單字: True／False／[意思…]／None＝恢復自動判斷}；多份時取最新。"""
    got = {}
    for f in Path(root).glob(MARK_GLOB):
        try:
            for k, r in (json.loads(f.read_text(encoding="utf-8-sig")).get("uk") or {}).items():
                v, t = r["v"], int(r.get("t") or 0)
                if (v is None or isinstance(v, bool) or isinstance(v, list) and v and all(isinstance(s, str) for s in v)) and t >= got.get(uk_key(k), (0, 0))[1]:
                    got[uk_key(k)] = (v, t)
        except (OSError, ValueError, KeyError, TypeError, AttributeError):
            continue
    return {k: v for k, (v, _) in got.items()}


def save_uk(root, log):
    """把重錄清單帶的英式標籤寫進 vocab_tags.json（先備份到 backup/），網頁和語音工具才會一致。回傳 False＝沒寫成功，清單先保留。"""
    new, path = redo_uk(root), Path(root) / "vocab_tags.json"
    if not new:
        return True
    try:
        data = json.loads(path.read_text(encoding="utf-8-sig"))
        have = {uk_key(x["word"]): x for x in data["items"] if isinstance(x, dict) and x.get("word")}
        done = [k for k in new if k in have and have[k].get("uk") != new[k]]
        miss = [k for k in new if k not in have and new[k] is not None]
        for k in done:
            if new[k] is None:
                have[k].pop("uk", None)
            else:
                have[k]["uk"] = new[k]
        if done:
            bak = Path(root) / "backup"
            bak.mkdir(exist_ok=True)
            shutil.copy2(path, bak / f"vtags_{datetime.now():%Y%m%d_%H%M%S}.json")
            tmp = path.with_name(path.name + ".tmp")
            tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")   # 排版和 json_merge 寫的相同
            tmp.replace(path)
            log(f"英式標籤已寫進 vocab_tags.json：{'、'.join(done)}")
        if miss:
            log(f"⚠ 這些字還沒分類，英式標籤沒有寫入（網頁上仍有效）：{'、'.join(miss)}")
        return True
    except (OSError, ValueError, KeyError, TypeError) as ex:
        log(f"⚠ 英式標籤沒有寫進 vocab_tags.json，重錄清單先保留：{ex}")
        return False


def uk_row(o, w, block, whole, v, over):
    """詳解某一區塊裡的這一筆是不是英式（和網頁 uktags.js 的 ukRow 同一套，改一邊要改兩邊）。v＝這個字自己的標籤。"""
    if block in ("pos_uses", "senses") and v is not None and v is not True:   # 你指定了哪幾個意思（或「不是英式」）→ 以你的為準
        z = lambda s: re.sub(r"\s+", "", re.sub(r"[（(]英式[）)]", "", str(s or "")))
        return isinstance(v, list) and z(o.get("zh")) in [z(s) for s in v]
    return is_uk(o, w) or (whole and block in UK_OWN) or (block not in UK_OWN and bool(w) and over.get(uk_key(w)) is True)


def uk_texts(items, over=None):
    """→ 要用英國聲音念的文字（單字、片語、例句、英文解說）。同一個字另有一般意思的詳解（lift、flat、boot）時，單字本身維持美式，只有英式那個意思的例句和解說用英國聲音。over＝uk_over() 讀到的標籤，優先於詳解的文字。"""
    over = over or {}
    words, sents, plain = set(), set(), set()

    def add(o):
        exs = [o.get("example")] + list(o.get("examples") or []) + list(o.get("extra_examples") or [])
        for s in [x.get("en") if isinstance(x, dict) else x for x in exs] + [o.get("en"), o.get("en2")]:
            if isinstance(s, str) and s.strip():
                sents.add(norm(speak_text(s)))

    for x in items:
        for e in x.get("extra_vocab") or []:
            if not isinstance(e, dict):
                continue
            t = str(e.get("text") or e.get("word") or "").strip()
            v = over.get(uk_key(t))
            whole = v is True or v is None and is_uk(e, t) and len({str(o.get("pos") or "") for o in e.get("pos_uses") or [] if isinstance(o, dict)}) < 2   # 有好幾種詞性時（transport 只有名詞偏英式），不整個算英式
            if t:
                (words if whole else plain).add(norm(speak_text(t)))
            if whole:
                add(e)
            for b in UK_BLOCKS:
                for o in e.get(b) or []:
                    if not isinstance(o, dict):
                        continue
                    w = o.get("w") or o.get("word") or o.get("phrase") or o.get("p") or ""
                    w = w.strip() if isinstance(w, str) else ""
                    if uk_row(o, w, b, whole, v, over):
                        add(o)
                        if w:
                            words.add(norm(speak_text(w)))
    return sents | (words - plain)


def accent_pool(pool, uk=False):
    """從勾選的聲音挑出英國（bf_／bm_）或美國的；那一種一個都沒勾，就用原本勾選的全部。"""
    return [n for n in pool if (n[0] == "b") == uk] or list(pool)


def daily_voice(path, text, cat=None):
    """Kokoro：依分類的輪流清單，按檔名固定挑一個（重跑結果相同），英式用法才用英國聲音；其他引擎：固定用 VOCAB_VOICE。"""
    if ENGINE != "kokoro" or not KSEL:
        return VOCAB_VOICE
    pool = accent_pool(KSEL["daily"][cat or daily_cat(path, text)], norm(speak_text(text)) in STATE.get("uk", ()))
    return pool[zlib.crc32(Path(path).name.encode("utf-8")) % len(pool)]


def deep_jobs(root: Path, items, vdir, wdir, seen):
    """深入詳解（word_deep.json）缺的音檔：單字 → words/{單字slug}.mp3；例句與短文 → vocab/{句子slug}.mp3（與網頁 deep.js 一致）。
    詳解裡本來就有的句子不重錄（網頁會直接播原本的檔）；標 ok:false 的錯誤示範不錄。"""
    f = root / "word_deep.json"
    if not f.is_file():
        return []
    try:
        rows = [r for r in json.loads(f.read_text(encoding="utf-8-sig")).get("items") or [] if isinstance(r, dict)]
    except (ValueError, AttributeError) as ex:
        print(f"⚠ word_deep.json 讀取失敗，略過深入詳解：{ex}")
        return []
    key = lambda t: re.sub(r"^[\"']+|[.!?。\"']+$", "", norm(t).replace("’", "'"))

    def sentences(o):
        if isinstance(o, dict):
            for k, v in o.items():
                if k == "en" and isinstance(v, str):
                    yield key(v)
                else:
                    yield from sentences(v)
        elif isinstance(o, list):
            for v in o:
                yield from sentences(v)

    have = {}   # 單字 → 它的詳解裡已有的句子
    for x in items:
        for e in x.get("extra_vocab") or []:
            if isinstance(e, dict) and e.get("text"):
                have.setdefault(norm(e["text"]), set()).update(sentences(e))
    gone = {i for r in rows for i in r.get("replaces") or []}
    made = load_deep_record(root)   # 為深入詳解錄的句子（清理舊檔時只看這些）
    before = json.dumps(made, sort_keys=True)
    groups = []
    for r in rows:
        if r.get("id") in gone:
            continue
        words = [str(w).strip() for w in (r.get("words") or [r.get("word")]) if str(w or "").strip()]
        terms = list(words)
        inline = []   # 說明文字裡一行「English sentence.（中文）」的英文句（和 examples 同一句就是同一個 mp3，不會重錄）
        for line in str(r.get("text") or "").split("\n"):   # 「- exhibit：…」冒號前的英文
            m = re.match(r"(?:-|\d+\.)\s+([^：]{1,30})：", line.strip())
            if m and re.fullmatch(r"[A-Za-z][A-Za-z' -]*", m.group(1).strip()):
                terms.append(m.group(1).strip())
            g = re.match(r"([A-Za-z][\x20-\x7E’‘“”]*?[.!?])（", line.strip())
            if g:
                inline.append(g.group(1).strip())
            cm = re.match(r"-\s+[A-Za-z][A-Za-z' -]*：(.+)$", line.strip())   # 「- 單字：phrase（中文）、phrase（中文）」搭配字塊：和詳解的搭配片語一樣放共用庫 words/，已經有的不重錄
            if cm and re.fullmatch(r"(?:[A-Za-z][\x20-\x7E’‘“”]*?（[^）]*）[、，,\s。]*)+", cm.group(1)):
                terms += [x.strip() for x in re.findall(r"([A-Za-z][\x20-\x7E’‘“”]*?)（[^）]*）", cm.group(1))]
        sents = [str(x.get("en") or "").strip() for x in r.get("examples") or [] if isinstance(x, dict) and x.get("ok") is not False]
        sents += inline
        sents.append(str(r.get("en") or "").strip())
        found = [have[norm(w)] for w in words if norm(w) in have]
        want = [(wdir / f"{slug(t)}.mp3", speak_text(t)) for t in terms]
        olds = {}   # 實際檔案 → 舊規則檔名（挑聲音用）
        for t in sents:
            if t and not (found and all(key(t) in s for s in found)):
                p = sent_path(vdir, f"{slug(t)}.mp3", t, words)
                if p:
                    olds.setdefault(p, vdir / f"{slug(t)}.mp3")
                    want.append((p, t))
        want = list(dict(want).items())   # 同一個檔只算一次（說明裡的例句與 examples 相同時）
        for p, t in want:
            if p.parent == vdir:
                made[p.name] = dict(text=t, words=words)
        jobs = []
        for p, t in want:
            voice = daily_voice(olds.get(p, p), t, "例句" if p.parent == vdir else None)
            state = (need_sent if p.parent == vdir else need)(p, voice, VOCAB_RATE, t)
            if not state or p in seen:
                continue
            seen.add(p)
            jobs.append(dict(name=p.name, text=t, voice=voice, rate=VOCAB_RATE, path=p, redo=(state == "redo")))
        if jobs:
            word = str(r.get("word") or words[0])
            groups.append(dict(key=f"深入詳解:{word}:{r.get('id')}", kind="深入", total=len(want), voice=VOCAB_VOICE, jobs=jobs, word=word, lemma=""))
    if json.dumps(made, sort_keys=True) != before:
        save_deep_record(root, made)
    return groups


DEEP_REC = "deep-audio.json"


def load_deep_record(root: Path):
    try:
        return dict(json.loads((root / DEEP_REC).read_text(encoding="utf-8-sig")).get("files") or {})
    except (OSError, ValueError, AttributeError):
        return {}


def save_deep_record(root: Path, files):
    (root / DEEP_REC).write_text(json.dumps(dict(files=files), ensure_ascii=False, indent=1), encoding="utf-8")


MAKE_ALL_NAMES = ("MAKE_DEEP", "MAKE_CTX", "MAKE_VOCAB", "MAKE_PHRASES", "MAKE_EXAMPLES", "MAKE_COLLOC", "MAKE_FORMS", "MAKE_FAMILY",
                  "MAKE_DERIVED", "MAKE_CONFUSABLE", "MAKE_SIMILAR", "MAKE_EN", "MAKE_PARA", "MAKE_KEYWORDS", "MAKE_POS", "MAKE_SENSE",
                  "MAKE_HET", "MAKE_EXTRA_EX")


def clean_orphans(root: Path, confirm, log=print):
    """清理孤兒音檔：audio/daily/vocab/ 裡「現在 daily.json／daily-marks／word_deep.json 沒有任何地方用到」的 mp3，
    移到 audio-backup/orphans/（不直接刪除，放錯了可以搬回來）。包含深入詳解、單字詳解（例如改成同音後不再用的 detail_hp1.mp3）等所有詳解項目。
    不動的檔：words/（共用單字庫，其他頁面可能也在用）、舊檔名 w1d1-…（請先跑 migrate_vocab_names.py）。
    判斷方式：跑一次 plan_daily，記下它「需要」的每個檔名（need() 會登記），不在清單裡的就是孤兒。"""
    off = [n for n in MAKE_ALL_NAMES if not globals().get(n)]
    if off:
        log(f"{'、'.join(off)} 有關閉，無法確認哪些檔還在用，為了安全不清理。")
        return
    try:
        load_daily_items(root)
    except (OSError, ValueError, KeyError, TypeError) as ex:
        log(f"讀不到 {CFG['daily']['file']}，為了安全不清理：{ex}")
        return
    f = root / "word_deep.json"
    if f.is_file():
        try:
            json.loads(f.read_text(encoding="utf-8-sig"))["items"]
        except (OSError, ValueError, KeyError, TypeError) as ex:
            log(f"讀不到 word_deep.json，為了安全不清理：{ex}")
            return
    STATE["wanted"] = set()
    try:
        plan_daily(root)
        used = {p.name for p in STATE["wanted"] if p.parent.name == "vocab"}
    finally:
        STATE["wanted"] = None
    vdir = root / VOCAB_SUB
    if not used or not vdir.is_dir():
        log("算不出任何還在用的詳解音檔（資料可能是空的），為了安全不清理。")
        return
    allf = sorted(p.name for p in vdir.glob("*.mp3"))
    legacy = [n for n in allf if re.match(r"w\d+d\d+-", n)]
    old = [n for n in allf if n not in used and n not in legacy]
    if legacy:
        log(f"略過 {len(legacy)} 個舊檔名（{legacy[0]} …），請先執行 migrate_vocab_names.py。")
    if not old:
        log("沒有孤兒音檔。")
        return
    made = load_deep_record(root)

    def what(n):
        rec = STATE["log"].get(rel_key(vdir / n)) or {}
        return str(rec.get("text") or (made.get(n) or {}).get("text") or "")[:60]

    listing = "\n".join(f"{n}　{what(n)}" for n in old)
    log(listing)
    warn = "\n⚠ 超過一半的檔都被判成孤兒，請先確認 daily.json 是不是最新、完整的。\n" if len(old) > max(20, len(allf) // 2) else ""
    try:
        (root / "orphans-list.txt").write_text(listing, encoding="utf-8")   # 完整清單另存，確認視窗只放前幾個（清單太長會把按鈕擠出螢幕）
    except OSError:
        pass
    lines = listing.split("\n")
    head = "\n".join(lines[:12]) + (f"\n…（還有 {len(lines) - 12} 個，完整清單在記錄區與 orphans-list.txt）" if len(lines) > 12 else "")
    if not confirm(f"找到 {len(old)} 個孤兒音檔（vocab/ 共 {len(allf)} 個）：\n{warn}\n{head}\n\n移到 audio-backup/orphans/ 嗎？"):
        log("沒有移動任何檔案。")
        return
    dest = root / "audio-backup" / "orphans"
    dest.mkdir(parents=True, exist_ok=True)
    for n in old:
        target = dest / n
        if target.exists():   # 備份裡已有同名檔：加時間戳，不覆蓋
            target = dest / f"{Path(n).stem}-{int(time.time())}.mp3"
        (vdir / n).replace(target)
        made.pop(n, None)
        if STATE["log"].pop(rel_key(vdir / n), None) is not None:
            STATE["dirty"] += 1
    save_deep_record(root, made)
    if STATE["dirty"]:
        save_log(root)
    write_manifest(root, log)
    log(f"已移動 {len(old)} 個檔到 {dest}")


clean_deep = clean_orphans   # 舊名稱（--clean-deep、舊版視窗按鈕）沿用


def plan_daily(root: Path):
    """回傳 groups：list of dict(key, kind, total, voice, jobs[])，只包含有缺檔的項目。"""
    begin(root)
    items = load_daily_items(root)
    STATE["uk"] = uk_texts(items, uk_over(root))
    audio = root / "audio"
    groups = []
    if MAKE_PASSAGE:
        for x in items:
            qid = art_id(x)
            p = str(x.get("passage") or "").strip()
            if not p or x.get("library"):   # library＝TSL 字庫虛擬項目：沒有文章，不產整篇 mp3
                continue
            path = (root / x["audio"]) if x.get("audio") else audio / "daily" / f"{qid}.mp3"
            voice = PASSAGE_VOICES[zlib.crc32(qid.encode("utf-8")) % len(PASSAGE_VOICES)]
            r = need(path, voice, PASSAGE_RATE, p)
            if r:
                groups.append(dict(key=qid, kind="文章", total=1, voice=voice, jobs=[
                    dict(name=path.name, text=p, voice=voice, rate=PASSAGE_RATE, path=path, redo=(r == "redo"))]))
    if MAKE_VOCAB or MAKE_CTX or MAKE_EXAMPLES or MAKE_COLLOC or MAKE_FORMS or MAKE_FAMILY or MAKE_DERIVED or MAKE_CONFUSABLE or MAKE_SIMILAR or MAKE_EN or MAKE_PARA or MAKE_KEYWORDS or MAKE_POS or MAKE_SENSE or MAKE_PHRASES or MAKE_EXTRA_EX or MAKE_HET or MAKE_SAY:
        vdir = root / VOCAB_SUB
        wdir = root / WORDS_SUB
        seen = set()   # 這次已排進清單的檔（共用單字檔、vocab/ 檔），同一個檔不重複排
        legacy = [f.name for f in vdir.glob("*.mp3") if re.match(r"w\d+d\d+-", f.name)] if vdir.is_dir() else []
        if legacy:
            print(f"⚠ vocab/ 還有 {len(legacy)} 個舊檔名（{legacy[0]} …）。請先執行 migrate_vocab_names.py，否則下面會把它們當成「缺檔」重錄一次。")
        scan_sents(root)
        load_clips(root, items)
        shared = lambda t: f"@{slug(t)}.mp3"   # 「@」開頭＝共用發音庫 words/ 的檔
        for e in collect_entries(root, items):
            own = [e["text"], e.get("lemma") or ""] + [f["w"] for f in e.get("forms") or [] if isinstance(f, dict) and isinstance(f.get("w"), str)]   # 新檔名永遠保留的字：主單字與它的變化形（want 第三欄＝這一筆自己的字，也保留）
            base = slug(e["text"])   # 不含文章 id：例句等跟著單字；整句與所在句另用「句子本身」的 slug（見下）
            want = []
            if MAKE_VOCAB:
                want.append((f"{base}.mp3" if e["type"] == "sentence" else shared(e["text"]), speak_text(e["text"])))
            if MAKE_SAY:
                for o in e.get("says") or []:
                    say = o.get("say") if isinstance(o, dict) else None
                    if isinstance(say, str) and say.strip():
                        want.append((shared(say), speak_text(say)))
            if MAKE_VOCAB and e.get("lemma") and norm(e["lemma"]) != norm(e["text"]):
                want.append((shared(e["lemma"]), speak_text(e["lemma"])))  # 原形的發音
            if MAKE_CTX and e["type"] != "sentence" and e["ctx"]:
                want.append((f"{slug(e['ctx'])}.mp3", e["ctx"]))   # 所在句：依句子內容命名（與入庫的整句共用同一檔）
            if MAKE_CTX and e["type"] != "sentence":
                for uc in e.get("usage_ctx") or []:   # 別篇的所在句（usages[].ctx）：詳解頁「在文章裡」接續顯示，🔊 播的是同一種檔名
                    want.append((f"{slug(uc)}.mp3", uc))
            if MAKE_EXAMPLES:
                for k, ex in enumerate(e["examples"], 1):
                    en = ex if isinstance(ex, str) else (ex or {}).get("en")
                    if en and str(en).strip():
                        want.append((f"{base}_e{k}.mp3", str(en).strip()))
            if MAKE_COLLOC:
                for k, c in enumerate(e["collocations"], 1):
                    ph = c if isinstance(c, str) else ((c or {}).get("phrase") or (c or {}).get("p"))
                    if isinstance(ph, str) and ph.strip():
                        want.append((shared(ph), speak_text(ph)))
                    en = ((c or {}).get("example") or {}).get("en") if isinstance(c, dict) else None
                    if isinstance(en, str) and en.strip():
                        want.append((f"{base}_c{k}.mp3", en.strip()))
            if MAKE_FORMS:
                for k, f in enumerate(e["forms"], 1):
                    w = f.get("w") if isinstance(f, dict) else None
                    if isinstance(w, str) and w.strip():
                        want.append((shared(w), speak_text(w)))
                    en = (f.get("example") or {}).get("en") if isinstance(f, dict) and isinstance(f.get("example"), dict) else None
                    if isinstance(en, str) and en.strip():   # 屈折變化的例句：檔名 _fx{k}，與 notes.js 詳解頁的 🔊 一致
                        want.append((f"{base}_fx{k}.mp3", en.strip()))
            if MAKE_FAMILY:
                for k, g in enumerate(e["family"], 1):
                    if not isinstance(g, dict):
                        continue
                    if isinstance(g.get("w"), str) and g["w"].strip():
                        want.append((shared(g["w"]), speak_text(g["w"])))
                    en = (g.get("example") or {}).get("en") if isinstance(g.get("example"), dict) else None
                    if isinstance(en, str) and en.strip():
                        want.append((f"{base}_mx{k}.mp3", en.strip(), g.get("w")))
            if MAKE_DERIVED:
                for k, d in enumerate(e["derived"], 1):
                    w = d.get("w") if isinstance(d, dict) else None
                    if isinstance(w, str) and w.strip():
                        want.append((shared(w), speak_text(w)))
            if MAKE_DERIVED:   # 同字族（derived）每個字的例句：檔名 _dx{k}，與 notes.js 詳解頁的 🔊 一致
                for k, d in enumerate(e["derived"], 1):
                    en = (d.get("example") or {}).get("en") if isinstance(d, dict) and isinstance(d.get("example"), dict) else None
                    if isinstance(en, str) and en.strip():
                        want.append((f"{base}_dx{k}.mp3", en.strip(), d.get("w")))
            if MAKE_CONFUSABLE:
                for k, c in enumerate(e.get("confusable") or [], 1):  # 易混淆：該字／片語本身發音（共用庫）＋ 例句 _cf{k}，與 notes.js 的 🔊 一致
                    cw = (c.get("word") or c.get("phrase")) if isinstance(c, dict) else None
                    if isinstance(cw, str) and cw.strip():
                        want.append((shared(cw), speak_text(cw)))
                    en = (c.get("example") or {}).get("en") if isinstance(c, dict) and isinstance(c.get("example"), dict) else None
                    if isinstance(en, str) and en.strip():
                        want.append((f"{base}_cf{k}.mp3", en.strip(), cw))
            if MAKE_EN and e.get("en"):   # 英文解說整句：逐篇存放，檔名 _en，與 notes.js 的 🔊 一致
                want.append((f"{base}_en.mp3", str(e["en"]).strip()))
            if MAKE_EN and e.get("en2"):  # 英文解說的第二句（第二個意思）：檔名 _en2，與 notes.js 的 🔊 一致
                want.append((f"{base}_en2.mp3", str(e["en2"]).strip()))
            if MAKE_PARA:                 # 句子的同義改寫：逐篇存放，檔名 _pr{k}，與 notes.js 的 🔊 一致
                for k, o in enumerate(e.get("paraphrase") or [], 1):
                    en = o.get("en") if isinstance(o, dict) else (o if isinstance(o, str) else None)
                    if isinstance(en, str) and en.strip():
                        want.append((f"{base}_pr{k}.mp3", en.strip()))
            if MAKE_KEYWORDS:             # 句中值得注意的字：單字走共用庫
                for k, o in enumerate(e.get("key_words") or [], 1):
                    kw = o.get("w") if isinstance(o, dict) else None
                    if isinstance(kw, str) and kw.strip():
                        want.append((shared(kw), speak_text(kw)))
            if MAKE_SIMILAR:
                for k, c in enumerate(e.get("similar") or [], 1):  # 近義片語：本身發音（共用庫）＋ 例句 _sx{k}，與 notes.js 的 🔊 一致
                    if not isinstance(c, dict):
                        continue
                    sw = c.get("phrase") or c.get("word")
                    if isinstance(sw, str) and sw.strip():
                        want.append((shared(sw), speak_text(sw)))
                    en = (c.get("example") or {}).get("en") if isinstance(c.get("example"), dict) else None
                    if isinstance(en, str) and en.strip():
                        want.append((f"{base}_sx{k}.mp3", en.strip(), sw))
            for on, key, wsuf, esuf in ((MAKE_POS, "pos_uses", "pw", "p"), (MAKE_SENSE, "senses", "sw", "s")):
                if not on:
                    continue
                for k, o in enumerate(e[key], 1):  # 每一筆：單字發音（_pw／_sw）＋ 例句（_p／_s）；網頁 notes.js 的 🔊 用同一套檔名
                    if not isinstance(o, dict):
                        continue
                    ww = o.get("w") or e.get("lemma") or e["text"]
                    want.append((shared(ww), speak_text(ww)))  # 變化形（billed）的詳解以原形（bill）為準
                    en = (o.get("example") or {}).get("en") if isinstance(o.get("example"), dict) else None
                    if isinstance(en, str) and en.strip():
                        want.append((f"{base}_{esuf}{k}.mp3", en.strip()))
                    if isinstance(o.get("en"), str) and o["en"].strip():   # 每個詞性／意思的英文解說：檔名 _pe{k}／_se{k}，與 notes.js 詳解頁意思卡、詞性區、多義區的 🔊 一致
                        want.append((f"{base}_{'pe' if key == 'pos_uses' else 'se'}{k}.mp3", o["en"].strip()))
            if MAKE_HET and e["type"] == "word":   # 同字不同音：每個詞性／意思／屈折形各錄一個「帶詞性的小片語」，檔名 {字}_hp{k}（pos_uses 第 k 筆）／{字}_hs{k}（senses）／{字}_hf{k}（forms），與網頁 hetero.js 的 🔊 一致
                hsuf = dict(HET_BLOCKS)
                for (hk, hi), say in het_items(e).items():
                    want.append((f"{base}_{hsuf[hk]}{hi + 1}.mp3", say))
            if MAKE_EXTRA_EX:   # 網頁「＋」追加的例句：每個用法底下的 extra_examples，檔名 {字}_{原例句後綴}{第幾筆}x{第幾句}.mp3（只會接在最後面，既有編號不位移）
                for fld, esuf in (("collocations", "c"), ("forms", "fx"), ("family", "mx"), ("similar", "sx"), ("confusable", "cf"), ("derived", "dx"), ("pos_uses", "p"), ("senses", "s")):
                    for k, o in enumerate(e.get(fld) or [], 1):
                        if not isinstance(o, dict):
                            continue
                        for j, x in enumerate(o.get("extra_examples") or [], 1):
                            en = x.get("en") if isinstance(x, dict) else (x if isinstance(x, str) else None)
                            if isinstance(en, str) and en.strip():
                                want.append((f"{base}_{esuf}{k}x{j}.mp3", en.strip(), (o.get("w") or o.get("word") or o.get("phrase")) if fld != "collocations" else None))
            jobs = []
            for n, t, *own1 in want:
                if n.startswith("@"):   # 單字類：共用庫；已存在、或這次已排進別的項目就不重複
                    p = wdir / n[1:]
                    voice = daily_voice(p, t)
                    r = need(p, voice, VOCAB_RATE, t)
                    if not r or p in seen:
                        continue
                    seen.add(p)
                else:                   # 例句、所在句、句子：放 vocab/；同一句（所在句／整句／兩個字同一句）只排一次
                    p = sent_path(vdir, n, t, own + [w for w in own1 if isinstance(w, str)])
                    if not p:
                        continue
                    voice = daily_voice(vdir / n, t)   # 聲音照舊規則的檔名挑（類別與輪流方式不變）
                    r = need_sent(p, voice, VOCAB_RATE, t)
                    if not r or p in seen:
                        continue
                    seen.add(p)
                jobs.append(dict(name=p.name, text=t, voice=voice, rate=VOCAB_RATE, path=p, redo=(r == "redo")))
            if jobs:
                kind = "專名" if e.get("proper") else {"word": "單字", "phrase": "片語", "sentence": "句子"}.get(e["type"], "單字")
                groups.append(dict(key=f"{e['qid']}:{e['text']}", kind=kind, total=len(want), voice=VOCAB_VOICE, jobs=jobs,
                                   word=str(e["text"]), lemma=str(e.get("lemma") or "")))   # word／lemma：給「依單字勾選」比對用
        if MAKE_CTX:   # 核心單字（vocab）在「該篇文章」裡的所在句：詳解沿用他篇時，網頁仍會播本篇那一句，所以要另外補錄
            for x in items:
                p_ = str(x.get("passage") or "").strip()
                if not p_ or x.get("library"):
                    continue
                jobs = []
                for v in x.get("vocab") or []:
                    w = str((v or {}).get("word") or "").strip() if isinstance(v, dict) else ""
                    s = sentence_of(p_, w) if w else None
                    if not s:
                        continue
                    p = sent_path(vdir, f"{slug(s)}.mp3", s, [w])
                    if not p:
                        continue
                    voice = daily_voice(vdir / f"{slug(s)}.mp3", s, "其他")
                    r = need_sent(p, voice, VOCAB_RATE, s)
                    if not r or p in seen:
                        continue
                    seen.add(p)
                    jobs.append(dict(name=p.name, text=s, voice=voice, rate=VOCAB_RATE, path=p, redo=(r == "redo")))
                if jobs:
                    groups.append(dict(key=f"{art_id(x)}:核心單字所在句", kind="句子", total=len(jobs), voice=VOCAB_VOICE, jobs=jobs))
        if MAKE_PHRASES:   # 簡報常用句型：每篇一組，整句 mp3 放 vocab/，檔名＝句型內容的 slug（同一句只錄一次）
            for x in items:
                pps = [p.get("phrase") for p in (x.get("presentation_phrases") or []) if isinstance(p, dict)]
                jobs = []
                for ph in pps:
                    if not (isinstance(ph, str) and ph.strip()):
                        continue
                    t = speak_text(ph)
                    t = re.sub(r"\s+", " ", t)
                    p = sent_path(vdir, f"{slug(t)}.mp3", t)
                    if not p:
                        continue
                    voice = daily_voice(vdir / f"{slug(t)}.mp3", t, "片語")
                    r = need_sent(p, voice, VOCAB_RATE, t)
                    if not r or p in seen:
                        continue
                    seen.add(p)
                    jobs.append(dict(name=p.name, text=t, voice=voice, rate=VOCAB_RATE, path=p, redo=(r == "redo")))
                if jobs:
                    groups.append(dict(key=f"{art_id(x)}:簡報句型", kind="句型", total=len(pps), voice=VOCAB_VOICE, jobs=jobs))
        if MAKE_DEEP:   # 深入詳解的單字與例句
            groups += deep_jobs(root, items, vdir, wdir, seen)
    for g in groups:     # 清單上顯示這一組實際會用的聲音
        g["voice"] = " / ".join(dict.fromkeys(j["voice"] for j in g["jobs"]))
    queued = {j["path"] for g in groups for j in g["jobs"]}
    for key in STATE.get("marks", {}):   # 標記的檔不在上面的清單（例如待補詳解的字）：照版本紀錄的文字重錄
        p = root / key
        if p in queued or p.parent not in (root / VOCAB_SUB, root / WORDS_SUB) or not is_marked(p):
            continue
        t = (STATE["log"].get(key) or {}).get("text")
        if not t and p.parent == root / WORDS_SUB and len(p.stem) < 40:
            t = p.stem.replace("-", " ")
        if not t:
            print(f"⚠ 標記的 {key} 沒有文字紀錄，無法重錄")
            continue
        voice = daily_voice(p, t)
        groups.append(dict(key=f"標記:{p.name}", kind="標記", total=1, voice=voice, word=t, lemma="",
                           jobs=[dict(name=p.name, text=t, voice=voice, rate=VOCAB_RATE, path=p, redo=True)]))
    for g in groups:
        for j in g["jobs"]:
            j["marked"] = is_marked(j["path"])
    if STATE["dirty"]:   # 手動覆蓋的檔、--stamp 的基準：寫回 voices-log.json
        save_log()
    return groups


def write_manifest(root: Path, log=print):
    """重建 audio/daily/vocab/index.json（網頁靠它知道哪些詳解 mp3 存在，沒有的就用語音合成）。"""
    d = root / VOCAB_SUB
    d.mkdir(parents=True, exist_ok=True)
    files = sorted(f.name for f in d.glob("*.mp3") if ok_file(f))
    (d / "index.json").write_text(json.dumps(dict(v=int(time.time()), files=files), ensure_ascii=False, indent=1), encoding="utf-8")
    log(f"已更新 {d / 'index.json'}（{len(files)} 個檔）")
    w = root / WORDS_SUB
    w.mkdir(parents=True, exist_ok=True)
    wfiles = sorted(f.name for f in w.glob("*.mp3") if ok_file(f))
    (w / "index.json").write_text(json.dumps(dict(v=int(time.time()), files=wfiles), ensure_ascii=False, indent=1), encoding="utf-8")
    log(f"已更新 {w / 'index.json'}（共用單字發音 {len(wfiles)} 個檔）")


# =============================== 題庫表（介面文字與行為差異） ===============================
class Spec:
    def __init__(self, key, title, plan, unit="題", id_hdr="題目", sample_hdr="第一句", voice_w=160, sample_w=520,
                 letters=False, log_style="plain", detail_sp=False, cli_vw=20, prefix_hint="d1 / d2-001 / -e 初級 / -m 中級 / -h 高級",
                 cli_prefix="前綴：d1 或 d2-001　難度：-e / -m / -h", daily=False):
        self.key, self.title, self.plan, self.unit = key, title, plan, unit
        self.id_hdr, self.sample_hdr, self.voice_w, self.sample_w = id_hdr, sample_hdr, voice_w, sample_w
        self.letters, self.log_style, self.detail_sp = letters, log_style, detail_sp
        self.cli_vw, self.prefix_hint, self.cli_prefix, self.daily = cli_vw, prefix_hint, cli_prefix, daily
        self.cfg = CFG[key]

    @property
    def file(self):
        return self.cfg["file"]

    @property
    def sub(self):
        return self.cfg["sub"]

    def est_minutes(self, n_files):
        return max(1, round(n_files * self.cfg["secs"] / CONCURRENCY / 60))

    def log_text(self, job):
        """產生成功時的記錄行文字。"""
        if self.log_style == "sp":
            return f"{job['sp']}: {job['text']}"
        if self.log_style == "cut60…":
            return job["text"][:60] + "…"
        if self.log_style == "cut60":
            return job["text"][:60]
        return job["text"]

    def folder_note(self, root):
        if self.daily:
            return f"專案：{root}　　文章：{root / 'audio' / 'daily'}　　詳解：{root / VOCAB_SUB}"
        if self.letters:
            return f"專案：{root}　　句子存放：{part_audio(root) / self.sub}　　字母存放：{part_audio(root)}"
        return f"專案：{root}　　句子存放：{part_audio(root) / self.sub}"


SPECS = {
    "part1": Spec("part1", "Part 1 照片描述", plan_part1, letters=True,
                  prefix_hint="d1 / d2-001 / -e 初級 / letters", cli_prefix="前綴：d1 或 d2-001　難度：-e / -m / -h　letters"),
    "part2": Spec("part2", "Part 2 應答問題", plan_part2, letters=True, sample_hdr="第一個檔的文字",
                  prefix_hint="d1 / d2-001 / -e 初級 / letters", cli_prefix="前綴：d1 或 d2-001　難度：-e / -m / -h　letters"),
    "part3": Spec("part3", "Part 3 簡短對話", plan_part3, unit="組", id_hdr="題組", sample_hdr="第一個缺檔的文字",
                  voice_w=220, sample_w=460, log_style="sp", detail_sp=True, cli_vw=28),
    "part4": Spec("part4", "Part 4 簡短獨白", plan_part4, sample_hdr="獨白內容", voice_w=220, sample_w=460,
                  log_style="cut60…", cli_vw=12),
    "part5": Spec("part5", "Part 5 句子填空", plan_part5, sample_hdr="朗讀的句子（答案已填入）", voice_w=220, sample_w=460,
                  log_style="sp", detail_sp=True, cli_vw=12),
    "part6": Spec("part6", "Part 6 段落填空", plan_part6, sample_hdr="朗讀內容（答案已填入）", voice_w=220, sample_w=460,
                  log_style="cut60…", cli_vw=12),
    "part7": Spec("part7", "Part 7 閱讀理解", plan_part7, unit="組", sample_hdr="第一份缺檔文件", voice_w=220, sample_w=460,
                  log_style="cut60…", cli_vw=40),
    "daily": Spec("daily", "Daily 每日文章", plan_daily, unit="項", id_hdr="項目", log_style="cut60", daily=True,
                  prefix_hint="w1d1", cli_prefix="前綴：w1d1"),
}
ORDER = ("part1", "part2", "part3", "part4", "part5", "part6", "part7", "daily")
ALIASES = {"photo": "part1", "p1": "part1", "1": "part1", "p2": "part2", "2": "part2", "p3": "part3", "3": "part3",
           "p4": "part4", "4": "part4", "p5": "part5", "5": "part5", "p6": "part6", "6": "part6", "p7": "part7", "7": "part7",
           "d": "daily"}


def resolve_part(name):
    n = str(name).lower().replace(".py", "").replace("-auto-speech", "").strip()
    n = ALIASES.get(n, n)
    return n if n in SPECS else None


def build_plan(part, root: Path):
    """給 json_merge_合併JSON.py 的手動錄製清單使用：part 可以是 part1…part7、daily（photo 也行）。"""
    sync_voices(Path(root))   # 被 json_merge_合併JSON.py 匯入使用時，也要套用 Kokoro 的聲音選擇
    return SPECS[resolve_part(part)].plan(Path(root))


def find_root(spec=None):
    files = [spec.file] if spec else [s.file for s in SPECS.values()]
    for d in (HERE, HERE.parent, Path.cwd()):
        if any(bank_path(d, f).exists() for f in files):
            return d
    return None


# ------------------------------- Azure 點數用量（估算） -------------------------------
USAGE = dict(session=0, usd=0.0)


def usage_path(root) -> Path:
    return Path(root) / USAGE_NAME


def load_usage(root):
    try:
        j = json.loads(usage_path(root).read_text(encoding="utf-8-sig"))
        return j if isinstance(j, dict) else {}
    except (OSError, ValueError):
        return {}


def save_usage(root):
    if not USAGE["session"]:
        return
    j = load_usage(root)
    if "usd" not in j:                                   # 舊版紀錄只有字元數，先用標準價換算
        j["usd"] = int(j.get("chars", 0)) / 1e6 * PRICE_USD_PER_M_CHARS
    j["usd"] = round(float(j["usd"]) + USAGE["usd"], 4)
    j["chars"] = int(j.get("chars", 0)) + USAGE["session"]
    j["updated"] = datetime.now().strftime("%Y-%m-%d %H:%M")
    usage_path(root).write_text(json.dumps(j, ensure_ascii=False, indent=1), encoding="utf-8")
    USAGE["session"] = 0
    USAGE["usd"] = 0.0


def credit_line(root):
    uj = load_usage(root)
    chars = int(uj.get("chars", 0))
    used = float(uj["usd"]) if "usd" in uj else chars / 1e6 * PRICE_USD_PER_M_CHARS
    when = "點數到期日未設定（請填 AZURE_CREDIT_END）"
    if AZURE_CREDIT_END:
        try:
            left = (datetime.strptime(AZURE_CREDIT_END, "%Y-%m-%d").date() - datetime.now().date()).days
            when = f"點數到期 {AZURE_CREDIT_END}（" + (f"還剩 {left} 天" if left >= 0 else f"已過期 {-left} 天，Azure 可能已停用") + "）"
        except ValueError:
            when = "AZURE_CREDIT_END 格式應為 YYYY-MM-DD"
    return (f"Azure：{when}；本腳本累計約 {chars:,} 字元 ≈ US${used:.2f} ／ US${AZURE_CREDIT_USD:.0f}"
            f"（{used / AZURE_CREDIT_USD * 100:.1f}%，僅估算，實際請看入口網站「成本管理」）")


# ------------------------------- edge-tts（微軟免費語音；2026-10-10 起常回 403） -------------------------------
def have_edge_tts():
    try:
        importlib.invalidate_caches()
        importlib.import_module("edge_tts")
        return True
    except ImportError:
        return False


async def synth_edge(job, spec, sem, st, log, edge_tts):
    async with sem:
        if st["stop"].is_set():
            st["skipped"] += 1
            return
        job["path"].parent.mkdir(parents=True, exist_ok=True)
        tmp = job["path"].with_suffix(".tmp")
        parts = job.get("parts") or [(job["text"], job["voice"])]
        rate = job.get("rate") or spec.cfg["rate"]
        sig = "|".join(v for _, v in parts)
        timeout = spec.cfg["timeout"]
        err = None
        for _ in range(3):
            tmps = []
            try:
                if len(parts) == 1:
                    await asyncio.wait_for(edge_tts.Communicate(parts[0][0], parts[0][1], rate=rate).save(str(tmp)), timeout)
                else:
                    for n, (text, voice) in enumerate(parts):
                        pt = job["path"].with_suffix(f".p{n}.tmp")
                        tmps.append(pt)
                        await asyncio.wait_for(edge_tts.Communicate(text, voice, rate=rate).save(str(pt)), timeout)
                        if not (pt.exists() and pt.stat().st_size > 1000):
                            raise RuntimeError("產生的檔案太小")
                    with open(tmp, "wb") as out:
                        for pt in tmps:
                            out.write(pt.read_bytes())
                if tmp.exists() and tmp.stat().st_size > 1000:
                    tmp.replace(job["path"])
                    st["ok"] += 1
                    record(job["path"], sig, rate, text=job_text(job))
                    if STATE["dirty"] >= 20:
                        save_log()
                    log(f"{'↻' if job.get('redo') else '✓'} {job['name']}  {spec.log_text(job)}")
                    return
            except Exception as e:
                err = f"{type(e).__name__} {e}".strip()
            finally:
                for pt in tmps:
                    try:
                        pt.unlink()
                    except OSError:
                        pass
            await asyncio.sleep(1.5)
        st["bad"] += 1
        log(f"✗ 失敗 {job['name']}  ({err})")
        try:
            tmp.unlink()
        except OSError:
            pass


# ------------------------------- Kokoro（本機離線、完全免費） -------------------------------
# 把設定區的「Azure 聲音」依「人名」對應到 Kokoro 聲音（程式其他地方完全不用改）。
# Kokoro 只有美式（a）和英式（b）；澳式沒有，借用英式裡另外兩個聲音，這樣八個聲音仍然各不相同。
_KOKORO_LOCK = threading.Lock()     # 同一時間只讓一個檔案在做運算（PyTorch 本身已多執行緒，並行反而更慢）
_KPIPES = {}


def have_kokoro():
    try:
        importlib.invalidate_caches()
        importlib.import_module("kokoro")
        importlib.import_module("numpy")
        return True
    except ImportError:
        return False


def have_mp3_encoder():
    try:
        importlib.invalidate_caches()
        importlib.import_module("lameenc")
        return True
    except ImportError:
        return False


def ensure_kokoro(log):
    """缺套件就試著用 pip 安裝；成功回傳 True。第一次安裝會下載 PyTorch，可能要幾分鐘、數 GB。"""
    if not have_kokoro() and not ((3, 10) <= sys.version_info[:2] <= (3, 12)):
        v = f"{sys.version_info[0]}.{sys.version_info[1]}"
        log(f"✗ 目前的 Python 是 {v}，Kokoro 只支援 Python 3.10～3.12，無法安裝。")
        log("  請另外安裝 Python 3.12，建立專用環境後，用那個環境的 python 執行本程式：")
        log("    winget install Python.Python.3.12")
        log("    py -3.12 -m venv kokoro-env")
        log("    kokoro-env\\Scripts\\python -m pip install \"kokoro>=0.9.4\" soundfile \"misaki[en]\" lameenc")
        log("    kokoro-env\\Scripts\\python auto_speech_產生語音mp3.py --kokoro")
        return False
    if not have_kokoro():
        log("正在安裝 Kokoro（含 PyTorch，第一次要下載較久，請耐心等）…")
        r = subprocess.run([sys.executable, "-m", "pip", "install", "kokoro>=0.9.4", "soundfile", "misaki[en]"],
                           capture_output=True, text=True)
        if r.returncode != 0 or not have_kokoro():
            log("✗ 安裝 Kokoro 失敗。請手動執行：pip install \"kokoro>=0.9.4\" soundfile \"misaki[en]\"")
            log("  （Kokoro 需要 Python 3.10～3.12；若你的 Python 是 3.13 以上，請另裝 3.12 再執行。）")
            tail = [x for x in (r.stderr or "").strip().splitlines() if x.startswith("ERROR")][-3:]
            if tail:
                log("  pip 訊息：" + " ／ ".join(tail))
            return False
    if not have_mp3_encoder():
        log("正在安裝 MP3 編碼器 lameenc …")
        subprocess.run([sys.executable, "-m", "pip", "install", "lameenc"], capture_output=True, text=True)
        if not have_mp3_encoder():
            log("  （lameenc 裝不起來，改用 soundfile 的 MP3 輸出；若之後出錯請執行 pip install lameenc）")
    return True


def kokoro_voice(v):
    """設定區的聲音名稱 → (Kokoro 聲音, lang_code)。已經是 Kokoro 名稱（例如 af_heart）就直接用。"""
    if re.fullmatch(r"[ab][fm]_\w+", v):
        return v, v[0]
    kv = KOKORO_VOICE_MAP.get(speaker_of(v))
    if not kv:                                   # 沒列在對應表：用 VOICES 的奇偶（偶數＝女、奇數＝男）猜性別
        try:
            female = VOICES.index(v) % 2 == 0
        except ValueError:
            female = True
        kv = KOKORO_VOICE_MAP["_F"] if female else KOKORO_VOICE_MAP["_M"]
    return kv, kv[0]


def rate_to_speed(rate):
    """"-10%" → 0.90；"+0%"／None → 1.0。只在 KOKORO_USE_RATE 為 True 時才套用。"""
    if not KOKORO_USE_RATE:
        return 1.0
    m = re.fullmatch(r"\s*([+-]?\d+(?:\.\d+)?)\s*%\s*", rate or "")
    return max(0.5, min(1.5, 1 + float(m.group(1)) / 100)) if m else 1.0


def plain_text(t):
    """Kokoro 吃純文字（不能像 SSML 那樣做 XML 跳脫）。"""
    t = apply_pron(t)
    t = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", t)
    return re.sub(r"\s+", " ", t).strip()


def _kpipe(lang_code):
    p = _KPIPES.get(lang_code)
    if p is None:
        from kokoro import KPipeline
        p = KPipeline(lang_code=lang_code, repo_id=KOKORO_REPO)
        _KPIPES[lang_code] = p
    return p


def _to_mp3(samples):
    """float32 單聲道 24kHz → mp3 bytes。"""
    import numpy as np
    samples = np.clip(samples, -1.0, 1.0)
    if have_mp3_encoder():
        import lameenc
        enc = lameenc.Encoder()
        enc.set_bit_rate(KOKORO_BITRATE)
        enc.set_in_sample_rate(KOKORO_SR)
        enc.set_channels(1)
        enc.set_quality(2)
        return bytes(enc.encode((samples * 32767).astype("<i2").tobytes())) + bytes(enc.flush())
    import io
    import soundfile as sf
    buf = io.BytesIO()
    sf.write(buf, samples, KOKORO_SR, format="MP3")
    return buf.getvalue()


def kokoro_samples(parts, rate):
    """parts＝[(文字, 聲音), ...] → float32 單聲道 24kHz 波形。多段（Part 7 多人聊天）中間插入 PAUSE_MS 的靜音。"""
    import numpy as np
    speed = rate_to_speed(rate)
    gap = np.zeros(int(KOKORO_SR * PAUSE_MS / 1000), dtype="float32")
    chunks = []
    with _KOKORO_LOCK:
        for i, (text, voice) in enumerate(parts):
            t = plain_text(text)
            if not t:
                raise ValueError("文字是空的")
            kv, lc = kokoro_voice(voice)
            got = False
            for _g, _p, audio in _kpipe(lc)(t, voice=kv, speed=speed):
                if audio is None:
                    continue
                a = audio.detach().cpu().numpy() if hasattr(audio, "detach") else np.asarray(audio)
                chunks.append(a.astype("float32").reshape(-1))
                got = True
            if not got:
                raise RuntimeError("Kokoro 沒有產生任何聲音")
            if i < len(parts) - 1:
                chunks.append(gap)
    return np.concatenate(chunks)


def kokoro_render(parts, rate):
    """parts＝[(文字, 聲音), ...] → mp3 bytes。"""
    return _to_mp3(kokoro_samples(parts, rate))


async def synth_kokoro(job, spec, sem, st, log):
    async with sem:
        if st["stop"].is_set():
            st["skipped"] += 1
            return
        job["path"].parent.mkdir(parents=True, exist_ok=True)
        tmp = job["path"].with_suffix(".tmp")
        parts = job.get("parts") or [(job["text"], job["voice"])]
        rate = job.get("rate") or spec.cfg["rate"]
        sig = "|".join(v for _, v in parts)          # 版本紀錄沿用「設定區的聲音名稱」，和 need() 一致
        err = None
        for _ in range(2):
            try:
                data = await asyncio.to_thread(kokoro_render, parts, rate)
                if len(data) <= 1000:
                    raise RuntimeError("產生的檔案太小")
                tmp.write_bytes(data)
                tmp.replace(job["path"])
                st["ok"] += 1
                record(job["path"], sig, rate, job.get("want"), text=job_text(job))
                if STATE["dirty"] >= 20:
                    save_log()
                kvs = "+".join(dict.fromkeys(kokoro_voice(v)[0] for _, v in parts))
                log(f"{'↻' if job.get('redo') else '✓'} {job['name']}  {spec.log_text(job)}  〔Kokoro·{kvs}〕")
                return
            except ValueError as e:                  # 文字有問題，重試沒有用
                err = f"{type(e).__name__} {e}".strip()
                break
            except Exception as e:
                err = f"{type(e).__name__} {e}".strip()
                await asyncio.sleep(1)
            finally:
                try:
                    tmp.unlink()
                except OSError:
                    pass
        st["bad"] += 1
        log(f"✗ 失敗 {job['name']}  ({err})")


def check_kokoro():
    """--check-kokoro：確認 Kokoro 裝好了，並把每個聲音各念一句，存到 kokoro-test/ 讓你試聽（不會動到正式的音檔）。"""
    if not ensure_kokoro(print):
        return 1
    root = find_root() or HERE
    out = Path(root) / "kokoro-test"
    out.mkdir(exist_ok=True)
    text = "Good morning. The meeting has been rescheduled to Thursday afternoon at three o'clock."
    print(f"試聽檔會存到：{out}\n（第一次執行會從 Hugging Face 下載模型與聲音，約 300MB，需要網路）")
    bad = 0
    for v in dict.fromkeys(VOICES + PASSAGE_VOICES + [LETTER_VOICE] + [n for vs in KSEL.get("daily", {}).values() for n in vs]):
        kv, _ = kokoro_voice(v)
        try:
            t0 = time.time()
            data = kokoro_render([(text, v)], PASSAGE_RATE)
            (out / f"{speaker_of(v)}_{kv}.mp3").write_bytes(data)
            print(f"  ✓ {speaker_of(v):<14}→ {kv:<12} {len(data):>7,} bytes　{time.time() - t0:.1f} 秒")
        except Exception as e:
            bad += 1
            print(f"  ✗ {speaker_of(v):<14}→ {kv:<12} {type(e).__name__} {e}")
    print("\n全部可用，請到 kokoro-test 資料夾試聽。" if not bad else f"\n有 {bad} 個聲音失敗。")
    return 1 if bad else 0


# ------------------------------- Kokoro 聲音選擇（試聽、複選輪流） -------------------------------
# 做法：切到 Kokoro 時，把全域的 VOICES（題庫用的聲音池）換成「你勾選的 Kokoro 聲音」，女聲／男聲各自輪流；
#       LETTER_VOICE（字母 A～E）和 VOCAB_VOICE（詳解單字）各單選一個。其他地方的程式完全不用改。
#       切回 Azure／edge-tts 時會還原成設定區原本的 VOICES。選擇存在題庫資料夾的 kokoro-voices.json。
KSEL_NAME = "kokoro-voices.json"
KOKORO_PREVIEW_TEXT = "Good morning. The meeting has been moved to Thursday at three o'clock, so please update your calendar."
# (名稱, 性別, 口音)　Kokoro v1.0 的英文聲音
KOKORO_ALL = (
    [(n, "F", "美") for n in ("af_alloy", "af_aoede", "af_bella", "af_heart", "af_jessica", "af_kore",
                              "af_nicole", "af_nova", "af_river", "af_sarah", "af_sky")]
    + [(n, "M", "美") for n in ("am_adam", "am_echo", "am_eric", "am_fenrir", "am_liam", "am_michael",
                                "am_onyx", "am_puck", "am_santa")]
    + [(n, "F", "英") for n in ("bf_alice", "bf_emma", "bf_isabella", "bf_lily")]
    + [(n, "M", "英") for n in ("bm_daniel", "bm_fable", "bm_george", "bm_lewis")]
)
KSEL = {}                                   # 目前的選擇：pool_f／pool_m／letter／vocab／text
_AZ_VOICES = list(VOICES)                   # 設定區原本的（Azure）聲音，切回 Azure 時還原
_AZ_LETTER, _AZ_VOCAB = LETTER_VOICE, VOCAB_VOICE
_PREV_DIR = None


def kokoro_defaults():
    m = KOKORO_VOICE_MAP
    return dict(pool_f=[m[k] for k in ("en-US-Ava", "en-US-Emma", "en-GB-Sonia", "en-AU-Natasha")],
                pool_m=[m[k] for k in ("en-US-Andrew", "en-US-Brian", "en-GB-Ryan", "en-AU-William")],
                letter=m["en-US-Ava"], vocab=m["en-US-Ava"], text=KOKORO_PREVIEW_TEXT,
                daily_f=None, daily_m=None, daily={})      # None／空＝沿用舊設定（load_ksel 補上）


def load_ksel(root):
    """讀 kokoro-voices.json（沒有或壞掉就用預設＝和先前八個聲音相同的對應）。"""
    d = kokoro_defaults()
    try:
        j = json.loads((Path(root) / KSEL_NAME).read_text(encoding="utf-8-sig"))
        valid = {n for n, _, _ in KOKORO_ALL}
        f = [n for n in j.get("pool_f", []) if n in valid and n[1] == "f"]
        m = [n for n in j.get("pool_m", []) if n in valid and n[1] == "m"]
        if f:
            d["pool_f"] = f
        if m:
            d["pool_m"] = m
        for k in ("letter", "vocab"):
            if j.get(k) in valid:
                d[k] = j[k]
        for key, g in (("daily_f", "f"), ("daily_m", "m")):
            if isinstance(j.get(key), list):   # 有存過就照存的（可以只有女聲或只有男聲）
                d[key] = [n for n in j[key] if n in valid and n[1] == g]
        for c, v in (j.get("daily") or {}).items():
            vs = [n for n in ([v] if isinstance(v, str) else v) if n in valid]   # 舊格式是單一字串
            if c in DAILY_CATS and vs:
                d["daily"][c] = vs
        if isinstance(j.get("text"), str) and j["text"].strip():
            d["text"] = j["text"]
    except (OSError, ValueError, AttributeError, TypeError):
        pass
    if not (d["daily_f"] or d["daily_m"]):   # 舊的設定檔沒有 Daily 欄位：沿用原本的
        d["daily_f"], d["daily_m"] = list(d["pool_f"]), list(d["pool_m"])
    d["daily_f"], d["daily_m"] = d["daily_f"] or [], d["daily_m"] or []
    d["daily"] = {c: d["daily"].get(c) or [d["vocab"]] for c in DAILY_CATS}
    KSEL.clear()
    KSEL.update(d)
    return KSEL


def save_ksel(root):
    (Path(root) / KSEL_NAME).write_text(json.dumps(KSEL, ensure_ascii=False, indent=1), encoding="utf-8")


def build_voices(f, m):
    """女聲 f、男聲 m 交錯成 VOICES（偶數位＝女、奇數位＝男）。兩邊數量不同時補到最小公倍數，每個聲音被挑到的機會才會一樣。"""
    n = math.lcm(len(f), len(m))
    out = []
    for i in range(n):
        out += [f[i % len(f)], m[i % len(m)]]
    return out


def sync_voices(root=None):
    """依目前的 ENGINE 設定全域聲音：kokoro＝用 kokoro-voices.json 的選擇；其他＝還原設定區原本的聲音。"""
    global LETTER_VOICE, VOCAB_VOICE, PASSAGE_VOICES
    if ENGINE == "kokoro":
        sel = load_ksel(root or find_root() or HERE)
        VOICES[:] = build_voices(sel["pool_f"], sel["pool_m"])   # 就地修改：PASSAGE_VOICES 和 VOICES 是同一個 list
        PASSAGE_VOICES = accent_pool(sel["daily_f"] + sel["daily_m"])   # Daily 文章自己的輪流清單：每個人機會一樣，不分男女；整篇文章用美國聲音
        LETTER_VOICE, VOCAB_VOICE = sel["letter"], sel["daily"]["單字"][0]
    else:
        VOICES[:] = _AZ_VOICES
        LETTER_VOICE, VOCAB_VOICE = _AZ_LETTER, _AZ_VOCAB
        PASSAGE_VOICES = VOICES


def preview_wav(voice, text, rate):
    """產生試聽用的 wav（存在暫存資料夾，同一個聲音＋句子只算一次）。"""
    import hashlib
    import tempfile
    import wave
    import numpy as np
    global _PREV_DIR
    if _PREV_DIR is None:
        _PREV_DIR = Path(tempfile.mkdtemp(prefix="kokoro-prev-"))
    key = hashlib.md5(f"{voice}|{rate}|{text}".encode("utf-8")).hexdigest()[:12]
    p = _PREV_DIR / f"{voice}_{key}.wav"
    if not p.exists():
        a = kokoro_samples([(text, voice)], rate)
        pcm = (np.clip(a, -1.0, 1.0) * 32767).astype("<i2")
        with wave.open(str(p), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(KOKORO_SR)
            w.writeframes(pcm.tobytes())
    return p


def play_wav(p):
    try:
        import winsound
        winsound.PlaySound(str(p), winsound.SND_FILENAME | winsound.SND_ASYNC)
    except ImportError:                          # 非 Windows：盡力而為
        try:
            subprocess.Popen(["afplay" if sys.platform == "darwin" else "aplay", str(p)],
                             stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except OSError:
            pass


def stop_wav():
    try:
        import winsound
        winsound.PlaySound(None, winsound.SND_PURGE)
    except ImportError:
        pass


def open_kokoro_dialog(parent, root, on_done, daily=False):
    """Kokoro 聲音設定視窗：▶ 試聽每個聲音；「輪流」複選（女聲、男聲各自輪流）；字母／詳解各單選。按「套用」才生效並存檔。"""
    import tkinter as tk
    from tkinter import ttk, messagebox

    dlg = tk.Toplevel(parent)
    dlg.title("Kokoro 聲音：" + ("Daily" if daily else "Part 1～7"))
    dlg.geometry("780x700")
    dlg.transient(parent)
    sel = load_ksel(root)
    pq = queue.Queue()
    busy = dict(v=False)

    help_text = ("Daily 專用設定。每一欄都可以勾任意多個聲音輪流念（至少一個，不分男女、不限人數）。"
                 "口音「英」的聲音只用在有「英式」標籤的字和例句；文章和其他內容用「美」的聲音。"
                 "其他＝所在句、整句、同義改寫。" if daily else
                 "Part 1～7 專用設定。「輪流」可複選（至少一女一男），同一題固定同一個聲音；選項字母 A～E 單選一個。")
    ttk.Label(dlg, justify="left", foreground="#555", wraplength=740,
              text="▶ 試聽　｜　" + help_text + "按「套用並儲存」才會生效。").pack(anchor="w", padx=10, pady=(8, 4))
    fkey, mkey = ("daily_f", "daily_m") if daily else ("pool_f", "pool_m")
    singles = DAILY_CATS if daily else ("字母 A～E",)

    top = ttk.Frame(dlg)
    top.pack(fill="x", padx=10)
    ttk.Label(top, text="試聽句子：").pack(side="left")
    text_var = tk.StringVar(value=sel.get("text") or KOKORO_PREVIEW_TEXT)
    ttk.Entry(top, textvariable=text_var).pack(side="left", fill="x", expand=True)
    ttk.Button(top, text="■ 停止播放", command=stop_wav).pack(side="left", padx=(6, 0))

    status = tk.StringVar(value="按 ▶ 試聽。每個聲音第一次聽要先下載（約 0.5MB），之後立刻播放。")
    ttk.Label(dlg, textvariable=status, foreground="#0645ad").pack(anchor="w", padx=10, pady=4)

    body = ttk.Frame(dlg)
    body.pack(fill="both", expand=True, padx=10)
    cv = tk.Canvas(body, highlightthickness=0)
    sb = ttk.Scrollbar(body, orient="vertical", command=cv.yview)
    inner = ttk.Frame(cv)
    inner.bind("<Configure>", lambda e: cv.configure(scrollregion=cv.bbox("all")))
    cv.create_window((0, 0), window=inner, anchor="nw")
    cv.configure(yscrollcommand=sb.set)
    cv.pack(side="left", fill="both", expand=True)
    sb.pack(side="right", fill="y")
    cv.bind("<Enter>", lambda e: cv.bind_all("<MouseWheel>", lambda ev: cv.yview_scroll(int(-ev.delta / 120), "units")))
    cv.bind("<Leave>", lambda e: cv.unbind_all("<MouseWheel>"))

    chosen = set(sel[fkey]) | set(sel[mkey])
    pool = {n: tk.BooleanVar(value=n in chosen) for n, _, _ in KOKORO_ALL}
    letter_var = tk.StringVar(value=sel["letter"])
    picks = {c: {n: tk.BooleanVar(value=n in sel["daily"][c]) for n, _, _ in KOKORO_ALL}
             for c in DAILY_CATS} if daily else {}
    count = tk.StringVar()

    def update_count(*_):
        nf = sum(1 for n, g, _ in KOKORO_ALL if g == "F" and pool[n].get())
        nm = sum(1 for n, g, _ in KOKORO_ALL if g == "M" and pool[n].get())
        warn = ""
        if daily:
            count.set(f"文章輪流：女聲 {nf} 個、男聲 {nm} 個" + ("" if nf or nm else "　⚠ 至少要選一個"))
            return
        if not nf or not nm:
            warn = "　⚠ 女聲、男聲各至少要選一個"
        elif nf == 1 or nm == 1:
            warn = "　（只選 1 個時，同性別的多位說話者會用同一個聲音）"
        count.set(f"輪流：女聲 {nf} 個、男聲 {nm} 個{warn}")

    for c, h in enumerate(("試聽", "聲音", "性別", "口音", "文章輪流" if daily else "輪流") + singles):
        ttk.Label(inner, text=h, font=("TkDefaultFont", 9, "bold")).grid(row=0, column=c, padx=8, pady=(2, 4), sticky="w")
    for r, (n, g, acc) in enumerate(KOKORO_ALL, 1):
        ttk.Button(inner, text="▶", width=3, command=lambda n=n: preview(n)).grid(row=r, column=0, padx=8, pady=1)
        ttk.Label(inner, text=n).grid(row=r, column=1, padx=8, sticky="w")
        ttk.Label(inner, text="女" if g == "F" else "男").grid(row=r, column=2, padx=8)
        ttk.Label(inner, text=acc).grid(row=r, column=3, padx=8)
        ttk.Checkbutton(inner, variable=pool[n]).grid(row=r, column=4, padx=8)
        for c, name in enumerate(singles, 5):
            if daily:
                ttk.Checkbutton(inner, variable=picks[name][n]).grid(row=r, column=c, padx=8)
            else:
                ttk.Radiobutton(inner, variable=letter_var, value=n).grid(row=r, column=c, padx=8)
    for v in pool.values():
        v.trace_add("write", update_count)
    update_count()

    ttk.Label(dlg, textvariable=count).pack(anchor="w", padx=10, pady=(6, 0))

    def preview(name):
        if busy["v"]:
            return
        if not have_kokoro():
            messagebox.showerror("沒有安裝 Kokoro", "目前這個 Python 沒有安裝 Kokoro，無法試聽。\n"
                                 "請改用 Kokoro 專用環境的 python 啟動本程式（例如 D:\\kokoro-env\\Scripts\\python auto_speech_產生語音mp3.py --kokoro）。",
                                 parent=dlg)
            return
        busy["v"] = True
        status.set(f"正在產生 {name} …（第一次要載入模型，請稍等）")
        t = text_var.get().strip() or KOKORO_PREVIEW_TEXT

        def work():
            try:
                pq.put(("ok", name, preview_wav(name, t, PASSAGE_RATE)))
            except Exception as e:
                pq.put(("err", name, f"{type(e).__name__} {e}"))

        threading.Thread(target=work, daemon=True).start()

    def poll():
        try:
            while True:
                kind, name, val = pq.get_nowait()
                busy["v"] = False
                if kind == "ok":
                    play_wav(val)
                    status.set(f"▶ 播放：{name}")
                else:
                    status.set(f"✗ {name} 失敗：{val}")
        except queue.Empty:
            pass
        dlg.after(150, poll)

    def close():
        stop_wav()
        dlg.destroy()

    def apply():
        def keep(gg, key):   # 原本已選的維持原順序、新勾的排後面，避免什麼都沒改卻打亂分配
            old = [n for n in sel[key] if pool[n].get()]
            return old + [n for n, g, _ in KOKORO_ALL if g == gg and pool[n].get() and n not in old]

        f, m = keep("F", fkey), keep("M", mkey)
        if not (f or m) if daily else not (f and m):
            messagebox.showwarning("還不能套用", "「文章輪流」至少要勾選一個聲音。" if daily else "女聲、男聲各至少要勾選一個「輪流」。", parent=dlg)
            return
        chosen_by_cat = {}
        for c, vs in picks.items():
            old = [n for n in sel["daily"][c] if vs[n].get()]
            chosen_by_cat[c] = old + [n for n, v in vs.items() if v.get() and n not in old]
            if not chosen_by_cat[c]:
                messagebox.showwarning("還不能套用", f"「{c}」至少要選一個聲音。", parent=dlg)
                return
        KSEL.update({fkey: f, mkey: m}, text=text_var.get().strip() or KOKORO_PREVIEW_TEXT)
        if daily:
            KSEL["daily"] = chosen_by_cat
            KSEL["vocab"] = chosen_by_cat["單字"][0]
        else:
            KSEL["letter"] = letter_var.get()
        try:
            save_ksel(root)
        except OSError as e:
            messagebox.showwarning("無法儲存", f"{KSEL_NAME} 寫入失敗：{e}\n（這次仍會套用，但下次開啟會恢復預設）", parent=dlg)
        stop_wav()
        dlg.destroy()
        sync_voices(root)
        on_done()

    btns = ttk.Frame(dlg)
    btns.pack(fill="x", padx=10, pady=8)
    ttk.Button(btns, text="套用並儲存", command=apply).pack(side="right")
    ttk.Button(btns, text="取消", command=close).pack(side="right", padx=6)
    def reset():
        base = kokoro_defaults()
        on = set(base["pool_f"] + base["pool_m"])
        for n in pool:
            pool[n].set(n in on)
        letter_var.set(base["letter"])
        for vs in picks.values():
            for n, v in vs.items():
                v.set(n == base["vocab"])

    ttk.Button(btns, text="恢復預設", command=reset).pack(side="left")
    dlg.protocol("WM_DELETE_WINDOW", close)
    poll()


# ------------------------------- 語音產生（Azure Speech REST + SSML） -------------------------------
class AzureFatal(Exception):
    """金鑰／區域／聲音設定錯誤：重試沒有用，整批停止。"""


def azure_conf():
    """從環境變數讀金鑰與區域。回傳 (key, region, 錯誤訊息或 None)。不會把金鑰印出來。"""
    key = os.environ.get("SPEECH_KEY", "").strip()
    region = os.environ.get("SPEECH_REGION", "").strip().lower().replace(" ", "")
    miss = [n for n, v in (("SPEECH_KEY", key), ("SPEECH_REGION", region)) if not v]
    if miss:
        return key, region, ("找不到環境變數 " + "、".join(miss) + "。請在命令提示字元執行：setx SPEECH_KEY \"金鑰\" 和 "
                             "setx SPEECH_REGION \"區域\"，然後關掉所有終端機／編輯器重開（雙擊執行則請登出再登入）。")
    if not re.fullmatch(r"[a-z0-9]+", region):
        return key, region, "SPEECH_REGION 格式不對，應為小寫英數字（例如 eastasia、japaneast），不是「East Asia」。"
    return key, region, None


def tts_url(region):
    return f"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1"


def prosody_open(rate):
    r = (rate or "").strip()
    return (f'<prosody rate="{xml_escape(r)}">', "</prosody>") if r and r not in ("+0%", "0%") else ("", "")


def clean_text(t):
    t = apply_pron(t)
    t = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", t)   # XML 不允許的控制字元
    return xml_escape(re.sub(r"\s+", " ", t).strip())


def build_ssml(parts, rate):
    """parts＝[(文字, 聲音), ...]。多段用同一份 SSML 的多個 <voice>，一次請求就得到接好的 mp3。"""
    po, pc = prosody_open(rate)
    brk = f'<break time="{PAUSE_MS}ms"/>' if len(parts) > 1 else ""
    body = []
    for i, (text, voice) in enumerate(parts):
        t = clean_text(text)
        if not t:
            raise ValueError("文字是空的")
        hd = is_hd(voice)
        # DragonHD 不支援 <prosody>（語速），所以 HD 聲音不加語速；改用 parameters 控制穩定度
        p1, p2 = ("", "") if hd else (po, pc)
        attr = f' parameters="{xml_escape(HD_PARAMS)}"' if hd and HD_PARAMS else ""
        body.append(f'<voice name="{xml_escape(voice)}"{attr}>{p1}{t}{p2}{brk if i < len(parts) - 1 else ""}</voice>')
    return "<speak version='1.0' xml:lang='en-US'>" + "".join(body) + "</speak>"


def job_chars(job):
    parts = job.get("parts") or [(job["text"], job["voice"])]
    return sum(len(clean_text(t)) for t, _ in parts)


def job_cost(job, parts=None):
    """估算單一檔的費用（USD）：HD 聲音和標準聲音分開計價。parts＝實際使用的聲音（降級後和原本不同時傳入）。"""
    parts = parts or job.get("parts") or [(job["text"], job["voice"])]
    return sum(len(clean_text(t)) * (PRICE_HD_USD_PER_M_CHARS if is_hd(v) else PRICE_USD_PER_M_CHARS) for t, v in parts) / 1e6


def azure_request(key, region, ssml, timeout):
    """同步呼叫一次；成功回傳 mp3 bytes；失敗丟 urllib.error.HTTPError／URLError。"""
    req = urllib.request.Request(
        tts_url(region), data=ssml.encode("utf-8"), method="POST",
        headers={"Ocp-Apim-Subscription-Key": key, "Content-Type": "application/ssml+xml",
                 "X-Microsoft-OutputFormat": AZURE_FORMAT, "User-Agent": "toeic-auto-speech"})
    with urllib.request.urlopen(req, timeout=timeout or 60) as r:
        return r.read()


def voice_dead(v):
    """這一次執行裡，這個聲音版本被拒絕 2 次以上、而且從未成功 → 不再浪費請求去試。"""
    st = VSTAT.get(v)
    return bool(st and st["bad"] >= 2 and st["ok"] == 0)


def vmark(vs, key, err=""):
    for v in set(vs):
        st = VSTAT.setdefault(v, dict(ok=0, bad=0, err=""))
        st[key] += 1
        if err and key == "bad":
            st["err"] = err


async def azure_synth(parts, rate, timeout, conf):
    """回傳 (mp3 bytes, 實際使用的 parts)。依 voice_chain 由高到低逐級嘗試：某一級被拒絕（HTTP 400）才退到下一級。
    多人聊天（Part 7）一次請求含多個聲音，整份一起降級，這樣同一份檔的音質一致。"""
    chains = [voice_chain(v) for _, v in parts]
    attempts = []
    for k in range(max(len(c) for c in chains)):
        vs = [c[min(k, len(c) - 1)] for c in chains]
        if vs not in attempts:
            attempts.append(vs)
    failed, last = [], None
    for idx, vs in enumerate(attempts):
        if idx < len(attempts) - 1 and any(voice_dead(v) for v in vs):
            continue                                   # 已知這個區域不支援，直接跳下一級
        used = [(t, v) for (t, _), v in zip(parts, vs)]
        try:
            data = await azure_synth1(used, rate, timeout, conf)
        except ValueError as e:
            last = e
            failed.append((vs, str(e)))
            continue
        vmark(vs, "ok")
        for fvs, msg in failed:                        # 較高一級失敗、較低一級成功＝是聲音版本的問題（不是文字的問題），才算它被拒絕
            vmark([v for v in fvs if v not in vs], "bad", msg[:160])
        return data, used
    raise last if last else ValueError("沒有可用的聲音")


async def azure_synth1(parts, rate, timeout, conf):
    """含重試／限流（429 依 Retry-After 等待、5xx 與網路錯誤指數退避）。401／403／404／400 不重試。"""
    key, region = conf
    ssml = build_ssml(parts, rate)
    last = None
    for attempt in range(AZURE_RETRIES):
        try:
            return await asyncio.to_thread(azure_request, key, region, ssml, timeout)
        except urllib.error.HTTPError as e:
            code = e.code
            detail = ""
            try:
                detail = e.read().decode("utf-8", "replace")[:300]
            except Exception:
                pass
            if code in (401, 403):
                raise AzureFatal(f"HTTP {code}：金鑰無效、區域和金鑰不符，或此訂用帳戶已停用／額度用完。{detail}")
            if code == 404:
                raise AzureFatal("HTTP 404：端點不存在，請確認 SPEECH_REGION 和資源所在區域一致。")
            if code in (400, 415):
                raise ValueError(f"HTTP {code}：請求被拒絕（SSML 或聲音名稱有問題）{detail}")
            if code == 429 or code >= 500:
                wait = 0.0
                try:
                    wait = float(e.headers.get("Retry-After") or 0)
                except (TypeError, ValueError):
                    pass
                wait = max(wait, min(2 ** attempt, 30)) + random.uniform(0, 1)
                last = f"HTTP {code}"
                await asyncio.sleep(wait)
                continue
            raise RuntimeError(f"HTTP {code} {detail}")
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError) as e:
            last = f"{type(e).__name__} {e}".strip()
            await asyncio.sleep(min(2 ** attempt, 30) + random.uniform(0, 1))
    raise RuntimeError(f"重試 {AZURE_RETRIES} 次仍失敗（{last}）")


async def synth(job, spec, sem, st, log, conf):
    async with sem:
        if st["stop"].is_set():
            st["skipped"] += 1
            return
        job["path"].parent.mkdir(parents=True, exist_ok=True)
        tmp = job["path"].with_suffix(".tmp")
        parts = job.get("parts") or [(job["text"], job["voice"])]   # [(文字, 聲音), ...]；多段在同一份 SSML 內依序朗讀
        rate = job.get("rate") or spec.cfg["rate"]
        sig = "|".join(v for _, v in parts)             # 想用的聲音簽名（和 plan 裡的 need() 一致）
        want = sig
        timeout = spec.cfg["timeout"]
        try:
            data, used = await azure_synth(parts, rate, timeout, conf)
            sig = "|".join(v for _, v in used)           # 實際用的聲音
            worst = max(tier_of(v) for _, v in used)
            for (_, w), (_, a) in zip(parts, used):
                STATS[(a, w)] = STATS.get((a, w), 0) + 1
            drop = [(w, a) for (_, w), (_, a) in zip(parts, used) if tier_of(a) > tier_of(w)]
            if len(data) <= 1000:
                raise RuntimeError("產生的檔案太小")
            tmp.write_bytes(data)
            tmp.replace(job["path"])
            st["ok"] += 1
            USAGE["session"] += job_chars(job)
            USAGE["usd"] += job_cost(job, used)
            record(job["path"], sig, rate, want, text=job_text(job))
            if STATE["dirty"] >= 20:                     # 每 20 筆存一次，中途當掉也不會全部遺失
                save_log()
            log(f"{'↻' if job.get('redo') else '✓'} {job['name']}  {spec.log_text(job)}  〔{TIER_TAG[worst]}〕")
            if drop:
                st["drop_n"] = st.get("drop_n", 0) + 1
                if st["drop_n"] <= 5:
                    w0, a0 = drop[0]
                    log(f"   ⚠ 降級：想用 {short(w0)}（{TIER_NAME[tier_of(w0)][0]}）→ 實際用 {short(a0)}（{TIER_NAME[tier_of(a0)][0]}）"
                        + ("　（之後的降級只列在最後的報告）" if st["drop_n"] == 5 else ""))
        except AzureFatal as e:
            st["bad"] += 1
            log(f"✗ 失敗 {job['name']}  ({e})")
            if not st.get("fatal"):
                st["fatal"] = True
                log("✗ 這類錯誤重試沒有用，已停止其餘檔案。請修正設定後再執行（可先跑 --check-azure）。")
                st["stop"].set()
        except Exception as e:
            st["bad"] += 1
            log(f"✗ 失敗 {job['name']}  ({type(e).__name__} {e})".strip())
        finally:
            try:
                tmp.unlink()
            except OSError:
                pass


def voice_report(region):
    """整批跑完的「本次語音版本」報告：每一級用了幾段、哪些降級、哪個版本被這個區域拒絕。"""
    tot = sum(STATS.values())
    if not tot:
        return ""
    by_tier = {0: 0, 1: 0, 2: 0, 3: 0}
    drop = {0: 0, 1: 0, 2: 0, 3: 0}
    std_orig = 0
    by_voice = {}
    for (a, w), n in STATS.items():
        t = tier_of(a)
        by_tier[t] += n
        by_voice[a] = by_voice.get(a, 0) + n
        if t > tier_of(w):
            drop[t] += n
        elif t == 3 and tier_of(w) == 3:
            std_orig += n
    L = [f"━━━━━━━━ 本次語音版本（Azure　區域 {region}）━━━━━━━━", f"共 {tot} 段聲音（Part 7 多人聊天每個人算一段）"]
    for t in (0, 1, 2, 3):
        lv, nm = TIER_NAME[t]
        extra = []
        if drop[t]:
            extra.append(f"⚠ 其中 {drop[t]} 段是降級")
        if t == 3 and std_orig:
            extra.append(f"{std_orig} 段是原定的標準聲音（英式／澳式，不算降級）")
        L.append(f"  {lv}　{by_tier[t]:>4} 段　{nm}" + ("　" + "；".join(extra) if extra else ""))
    L.append("聲音明細：")
    for a, n in sorted(by_voice.items(), key=lambda kv: (tier_of(kv[0]), -kv[1])):
        L.append(f"  〔{TIER_TAG[tier_of(a)]}〕 {a}　{n} 段")
    skipped = [(v, st) for v, st in VSTAT.items() if st["bad"]]
    if skipped:
        L.append("被拒絕的版本（已自動改用下一級）：")
        for v, st in sorted(skipped):
            L.append(f"  ✗ {v}　被拒絕 {st['bad']} 次、成功 {st['ok']} 次" + ("（之後不再嘗試）" if voice_dead(v) else "")
                     + (f"\n      原因：{st['err']}" if st["err"] else ""))
        omni_dead = any(is_omni(v) and voice_dead(v) for v, _ in skipped)
        hd_dead = any(is_hd(v) and not is_omni(v) and voice_dead(v) for v, _ in skipped)
        if omni_dead and not hd_dead:
            L.append(f"  → {region} 可能還沒有 Dragon HD Omni（預覽版只在部分區域），所以目前實際最高等級是 Dragon HD。")
        elif hd_dead:
            L.append(f"  → {region} 連 Dragon HD 都被拒絕：可能這個區域不支援 HD，或名稱／參數有問題。請執行 --check-azure；必要時改用 eastus／westeurope／southeastasia 的 Speech 資源。")
    nd = sum(drop.values())
    best_t = min(t for t, n in by_tier.items() if n)
    top = max((t for t in (0, 1, 2) if by_tier[t]), key=lambda t: by_tier[t], default=None)
    if nd:
        L.append(f"結論：⚠ 有 {nd} 段比你設定的等級差。可先執行 --check-azure 看哪一級在 {region} 可用；修好後用 --redo 重錄這些檔。")
    else:
        L.append("結論：✔ 沒有降級，全部都是設定的等級或更好。")
    if top is not None:
        L.append(f"本次最主要使用：{TIER_NAME[top][0]}（{TIER_NAME[top][1]}）；最高到：{TIER_NAME[best_t][0]}（{TIER_NAME[best_t][1]}）。")
    return "\n".join(L)


def generate(jobs, spec, log, progress, stop, root=None):
    """同步執行（給文字模式或背景執行緒呼叫）。回傳 (成功, 失敗, 略過)"""
    if root is not None:
        STATE["root"] = Path(root)
    st = dict(ok=0, bad=0, skipped=0, stop=stop)
    total = len(jobs)

    def lg(m):
        log(m)
        progress(st["ok"] + st["bad"], total)

    if ENGINE == "azure" and not AZURE_ENABLED:
        log("✗ Azure 功能目前停用（AZURE_ENABLED = False）。")
        return 0, len(jobs), 0
    region = ""
    VSTAT.clear()
    STATS.clear()
    if ENGINE == "azure":
        key, region, err = azure_conf()
        if err:
            log("✗ " + err)
            return 0, len(jobs), 0
        chars = sum(job_chars(j) for j in jobs)
        cost = sum(job_cost(j) for j in jobs)
        USAGE["session"] = 0
        USAGE["usd"] = 0.0
        log(f"引擎：Azure Speech　區域 {region}；本次 {total} 個檔、約 {chars:,} 字元"
            f"（估算約 US${cost:.3f}）")
        log(credit_line(STATE["root"]))

        async def go():
            sem = asyncio.Semaphore(CONCURRENCY)
            await asyncio.gather(*(synth(j, spec, sem, st, lg, (key, region)) for j in jobs))
    elif ENGINE == "kokoro":
        if not ensure_kokoro(log):
            return 0, len(jobs), 0
        if MARK_SWAP_VOICE:
            for j in jobs:
                if j.get("marked") and not j.get("parts"):
                    j["want"] = j.get("want") or j["voice"]
                    j["voice"] = swap_voice(j)
        chars = sum(len(plain_text(t)) for j in jobs for t, _ in (j.get("parts") or [(j["text"], j["voice"])]))
        log(f"引擎：Kokoro（本機離線、免費）。本次 {total} 個檔、約 {chars:,} 字元。第一次使用會先下載模型，之後不用網路。")

        async def go():
            sem = asyncio.Semaphore(CONCURRENCY)
            await asyncio.gather(*(synth_kokoro(j, spec, sem, st, lg) for j in jobs))
    else:
        if not have_edge_tts():
            log("正在安裝 edge-tts …")
            r = subprocess.run([sys.executable, "-m", "pip", "install", "edge-tts"], capture_output=True, text=True)
            if r.returncode != 0 or not have_edge_tts():
                log("✗ 安裝 edge-tts 失敗，請手動執行：pip install edge-tts")
                return 0, len(jobs), 0
        import edge_tts
        log("引擎：edge-tts（免費）。注意：2026-10-10 起微軟改版，常見 HTTP 403 失敗，與本程式無關。")

        async def go():
            sem = asyncio.Semaphore(CONCURRENCY)
            await asyncio.gather(*(synth_edge(j, spec, sem, st, lg, edge_tts) for j in jobs))

    try:
        asyncio.run(go())
    finally:
        if STATE["dirty"] and STATE["root"]:
            try:
                save_log()
            except OSError as e:
                log(f"✗ 無法寫入版本紀錄 {LOG_NAME}：{e}")
        if STATE["root"] and not STATE["dirty"]:   # 版本紀錄有存成功才清清單
            clear_done_marks(STATE["root"], log)
        if ENGINE == "azure" and STATE["root"]:
            try:
                save_usage(STATE["root"])
                log(credit_line(STATE["root"]))
            except OSError as e:
                log(f"✗ 無法寫入用量紀錄 {USAGE_NAME}：{e}")
        if ENGINE == "azure":
            rpt = voice_report(region)
            if rpt:
                log(rpt)
    return st["ok"], st["bad"], st["skipped"]


def check_azure():
    """--check-azure：驗證金鑰／區域，逐一測試每個聲音由高到低各級是否可用，並說明實際會用哪一級。"""
    key, region, err = azure_conf()
    if err:
        print("✗", err)
        return 1
    print(f"區域：{region}　金鑰：已讀到（長度 {len(key)}，不顯示內容）")
    try:
        req = urllib.request.Request(f"https://{region}.tts.speech.microsoft.com/cognitiveservices/voices/list",
                                     headers={"Ocp-Apim-Subscription-Key": key})
        with urllib.request.urlopen(req, timeout=30) as r:
            have = {v["ShortName"] for v in json.loads(r.read().decode("utf-8"))}
    except urllib.error.HTTPError as e:
        print(f"✗ 讀取聲音清單失敗：HTTP {e.code}（401／403＝金鑰或區域不對；404＝區域名稱錯）")
        return 1
    except Exception as e:
        print(f"✗ 連線失敗：{type(e).__name__} {e}")
        return 1
    def probe(v):
        global HD_PARAMS
        """→ (可用?, 備註)。標準聲音看清單；HD／Omni 清單常不列，直接合成一次確認。"""
        if v in have and not is_hd(v):
            return True, ""
        try:
            azure_request(key, region, build_ssml([("Hi.", v)], "-5%"), 30)
            return True, ""
        except Exception as e1:
            if is_hd(v) and HD_PARAMS:
                saved = HD_PARAMS
                HD_PARAMS = ""
                try:
                    azure_request(key, region, build_ssml([("Hi.", v)], "-5%"), 30)
                    return True, "（可用，但 HD_PARAMS 被拒絕，請把 HD_PARAMS 設成 \"\"）"
                except Exception:
                    pass
                finally:
                    HD_PARAMS = saved
            return False, f"（{type(e1).__name__}）"

    bad = 0
    print(f"Omni 先試：{'是（TRY_OMNI）' if TRY_OMNI else '否'}　降級：{'允許（HD_FALLBACK）' if HD_FALLBACK else '不允許，不能用就報錯'}")
    for v in dict.fromkeys(VOICES + [LETTER_VOICE, VOCAB_VOICE]):
        chain = voice_chain(v)
        print(f"\n● 設定：{v}　（設定等級：{TIER_NAME[tier_of(v)][0]}）")
        eff = None
        for c in chain:
            ok, note = probe(c)
            tag = f"{TIER_NAME[tier_of(c)][0]}·{TIER_NAME[tier_of(c)][1]}"
            print(f"    {'✓' if ok else '✗'} {tag:<30}{c}{note}")
            if ok and eff is None:
                eff = c
        if eff is None:
            bad += 1
            print("    → 這個聲音所有等級都不能用！")
        else:
            drop = tier_of(eff) > tier_of(v)
            bad += drop
            print(f"    → 實際會用：{short(eff)}（{TIER_NAME[tier_of(eff)][0]}）" + ("　⚠ 比設定差" if drop else "　✔" + ("（比設定更好）" if tier_of(eff) < tier_of(v) else "")))
    try:
        data = azure_request(key, region, build_ssml([("Hello.", VOICES[-1])], "-5%"), 30)   # 用標準聲音測金鑰／區域
        print(f"✓ 合成測試成功（{len(data):,} bytes，約 6 個字元）")
    except Exception as e:
        print(f"✗ 合成測試失敗：{type(e).__name__} {e}")
        return 1
    print(credit_line(find_root() or HERE))
    print("\n全部都能用到設定的等級或更好。" if not bad else f"\n有 {bad} 個聲音在 {region} 用不到設定的等級，請改用別的聲音／區域（例如 eastus／westeurope／southeastasia 的 Speech 資源）。")
    return 1 if bad else 0


def run_scan(root: Path, log):
    scan = root / "scan_audio_更新音檔索引.py"
    if not scan.exists():
        log("（找不到 scan_audio_更新音檔索引.py，請自行更新 index.json）")
        return False
    r = subprocess.run([sys.executable, str(scan)], cwd=str(scan.parent), capture_output=True, text=True, input="\n",
                       encoding="utf-8", errors="replace", env=dict(os.environ, PYTHONIOENCODING="utf-8"))
    log((r.stdout or "") + (r.stderr or "") or "scan_audio_更新音檔索引.py 已執行。")
    return r.returncode == 0


def update_lists(root: Path, log):
    """Daily 的「更新音檔清單」：一次更新 ① 單字與句子（vocab、words 的 index.json）② 文章整篇 mp3（執行 scan_audio）。一份失敗不影響另一份。"""
    res = []
    try:
        write_manifest(root, log)
        res.append("✓ 單字與句子的清單已更新")
    except Exception as ex:
        res.append(f"✗ 單字與句子的清單更新失敗：{ex}")
    try:
        ok = run_scan(root, log)
        res.append("✓ 文章音檔的清單已更新" if ok else "✗ 文章音檔的清單更新失敗，原因見上面的訊息")
    except Exception as ex:
        res.append(f"✗ 文章音檔的清單更新失敗：{ex}")
    log("—— 更新音檔清單 ——\n" + "\n".join(res) + "\n網頁按 Ctrl+F5 重新整理。")


# ------------------------------- 視窗模式 -------------------------------
def run_gui(root: Path, spec: Spec):
    """回傳 "switch"（按了「切換題庫」）或 None。"""
    import tkinter as tk
    from tkinter import ttk, messagebox

    win = tk.Tk()
    win.title(f"{spec.title} 補錄音檔")
    win.geometry("1000x720")
    S = dict(groups=[], checked=set(), running=False, stop=threading.Event(), result=None)
    q = queue.Queue()
    unit = spec.unit
    mark_btn = []
    kind_btns = {}   # Daily 的「文章／詳解」切換鈕：{True: 文章鈕, False: 詳解鈕}

    ttk.Label(win, text=spec.folder_note(root), foreground="#555").pack(anchor="w", padx=10, pady=(8, 2))

    bar = ttk.Frame(win)
    bar.pack(fill="x", padx=10, pady=4)
    bar2 = ttk.Frame(win)
    bar2.pack(fill="x", padx=10, pady=(0, 4))
    bar3 = ttk.Frame(win)
    if spec.daily:
        bar3.pack(fill="x", padx=10, pady=(0, 4))
    n_var, pre_var, word_var = tk.StringVar(value="10"), tk.StringVar(), tk.StringVar()

    tree_f = ttk.Frame(win)
    tree_f.pack(fill="both", expand=True, padx=10)
    if spec.daily:
        cols = ("chk", "key", "kind", "miss", "sample")
        heads, widths = ("勾", spec.id_hdr, "類型", "缺/總", "內容"), (40, 200, 60, 90, 560)
        centered = ("chk", "kind", "miss")
    else:
        cols = ("chk", "id", "miss", "voice", "sample")
        heads, widths = ("勾", spec.id_hdr, "缺/總", "聲音", spec.sample_hdr), (40, 110, 90, spec.voice_w, spec.sample_w)
        centered = ("chk", "miss")
    tree = ttk.Treeview(tree_f, columns=cols, show="headings", selectmode="browse", height=12)
    for c, t, w in zip(cols, heads, widths):
        tree.heading(c, text=t)
        tree.column(c, width=w, anchor="center" if c in centered else "w", stretch=(c == "sample"))
    sb = ttk.Scrollbar(tree_f, orient="vertical", command=tree.yview)
    tree.configure(yscrollcommand=sb.set)
    tree.pack(side="left", fill="both", expand=True)
    sb.pack(side="right", fill="y")

    summary = ttk.Label(win, font=("", 11, "bold"))
    summary.pack(anchor="w", padx=10, pady=(6, 0))
    detail = tk.Text(win, height=7, wrap="none", background="#f7f7f7")
    detail.pack(fill="x", padx=10, pady=4)

    act = ttk.Frame(win)
    act.pack(fill="x", padx=10)
    prog = ttk.Progressbar(win, mode="determinate")
    prog.pack(fill="x", padx=10, pady=4)
    logbox = tk.Text(win, height=8, wrap="none", background="#101418", foreground="#d6e2ee")
    logbox.pack(fill="both", padx=10, pady=(0, 10))

    def log(m):
        logbox.insert("end", m + "\n")
        logbox.see("end")

    def sample_of(g):
        if spec.daily:
            return g["jobs"][0]["text"][:80].replace("\n", " ")
        return g.get("sample") or g["jobs"][0]["text"]

    def update_summary():
        g = [S["groups"][int(i)] for i in S["checked"]]
        n = sum(len(x["jobs"]) for x in g)
        total = sum(len(x["jobs"]) for x in S["groups"])
        rn = sum(1 for x in g for j in x["jobs"] if j.get("redo"))
        rt = sum(1 for x in S["groups"] for j in x["jobs"] if j.get("redo"))
        summary.config(text=f"已勾選 {len(g)} {unit}，共 {n} 個檔" + (f"（其中 {rn} 個重錄）" if rn else "")
                       + f"，預估約 {spec.est_minutes(n) if n else 0} 分鐘　（全部 {total} 個檔" + (f"，含重錄 {rt} 個" if rt else "") + "）")
        start_btn.config(state="normal" if (n and not S["running"]) else "disabled")
        if mark_btn:
            m = sum(1 for x in S["groups"] for j in x["jobs"] if j.get("marked"))
            mark_btn[0].config(text=f"🚩 重錄已標記（{m} 個檔）", state="normal" if (m and not S["running"]) else "disabled")
        refresh_kind_btns()

    def row_values(i, g):
        chk = "☑" if str(i) in S["checked"] else "☐"
        rn = sum(1 for j in g["jobs"] if j.get("redo"))
        miss = f"{len(g['jobs'])}/{g['total']}" + (f" ↻{rn}" if rn else "")
        if spec.daily:
            return (chk, g["key"], g["kind"], miss, sample_of(g))
        return (chk, g["key"], miss, g["voice"], sample_of(g))

    def repaint():
        tree.delete(*tree.get_children())
        for i, g in enumerate(S["groups"]):
            tree.insert("", "end", iid=str(i), values=row_values(i, g))
        update_summary()

    def reload_plan():
        S["groups"] = spec.plan(root)
        if spec.daily and clip_note():
            log("※ " + clip_note())
        S["checked"] = set()
        if spec.daily:
            files = [f.name for f in sorted(root.glob(MARK_GLOB))]
            todo = sum(1 for g in S["groups"] for j in g["jobs"] if j.get("marked"))
            log(f"標記清單：{'、'.join(files)}，共 {len(STATE['marks'])} 筆，待重錄 {todo} 個" if files
                else f"標記清單：在 {root} 找不到 audio-redo.json")
        repaint()
        detail.delete("1.0", "end")

    def set_checked(ids):
        S["checked"] = set(map(str, ids))
        repaint()

    def toggle(iid):
        S["checked"].symmetric_difference_update({iid})
        tree.set(iid, "chk", "☑" if iid in S["checked"] else "☐")
        update_summary()

    def on_click(e):
        if tree.identify_region(e.x, e.y) == "cell" and tree.identify_column(e.x) == "#1":
            iid = tree.identify_row(e.y)
            if iid:
                toggle(iid)
                return "break"

    def on_select(_e=None):
        sel = tree.selection()
        if not sel:
            return
        g = S["groups"][int(sel[0])]
        detail.delete("1.0", "end")
        if spec.daily:
            detail.insert("end", f"{g['key']}　聲音 {g['voice']}\n")
            for j in g["jobs"]:
                detail.insert("end", f" {'↻' if j.get('redo') else ' '}{j['name']:<34} {j['text'][:70].replace(chr(10), ' ')}\n")
            return
        folder = part_audio(root) if g["key"] == "letters" else (part_audio(root) / spec.sub)
        detail.insert("end", f"{g['key']}　聲音 {g['voice']}　存到 {folder}\n")
        for j in g["jobs"]:
            body = f"{j['sp']}: {j['text']}" if (spec.detail_sp and "sp" in j) else j["text"]
            detail.insert("end", f" {'↻' if j.get('redo') else ' '}{j['name']:<22} {body}\n")

    def space(_e):
        sel = tree.selection()
        if sel:
            toggle(sel[0])

    tree.bind("<Button-1>", on_click)
    tree.bind("<<TreeviewSelect>>", on_select)
    tree.bind("<space>", space)

    def first_n():
        try:
            n = max(0, int(n_var.get()))
        except ValueError:
            return
        set_checked(range(min(n, len(S["groups"]))))

    def by_prefix():
        p = pre_var.get().strip().lower()
        if p:
            set_checked(i for i, g in enumerate(S["groups"]) if match_key(g["key"], p))

    def by_word(go=False):
        w = word_var.get().strip()
        if not w:
            return
        ids = select_by_words(S["groups"], w)
        if not ids:
            log(f"找不到「{w}」缺的詳解音檔（可能音檔都已齊全，或這個字還沒有詳解）。")
            set_checked([])
            return
        set_checked(ids)
        log(f"已勾選「{w}」：{len(ids)} 筆詳解、{sum(len(S['groups'][i]['jobs']) for i in ids)} 個缺檔。")
        if go and not S["running"]:
            start()

    def kind_ids(passage):
        return {str(i) for i, g in enumerate(S["groups"]) if (g["kind"] == "文章") == passage}

    def toggle_kind(passage):
        """該類（文章／詳解）已經全勾 → 全部取消；否則 → 全部勾選。不影響另一類的勾選狀態。"""
        ids = kind_ids(passage)
        if not ids:
            return
        if ids <= S["checked"]:
            S["checked"] -= ids
        else:
            S["checked"] |= ids
        repaint()

    def refresh_kind_btns():
        for passage, btn in kind_btns.items():
            ids = kind_ids(passage)
            name = "文章" if passage else "詳解"
            on = bool(ids) and ids <= S["checked"]
            btn.config(text=(f"☑ 取消全部{name}" if on else f"☐ 勾選全部{name}"),
                       state="normal" if ids else "disabled")

    ttk.Button(bar, text="全選", command=lambda: set_checked(range(len(S["groups"])))).pack(side="left")
    ttk.Button(bar, text="全不選", command=lambda: set_checked([])).pack(side="left", padx=4)
    if spec.daily:
        kind_btns[True] = ttk.Button(bar, text="☐ 勾選全部文章", command=lambda: toggle_kind(True))
        kind_btns[True].pack(side="left")
        kind_btns[False] = ttk.Button(bar, text="☐ 勾選全部詳解", command=lambda: toggle_kind(False))
        kind_btns[False].pack(side="left", padx=4)
    else:
        ttk.Button(bar, text="反選", command=lambda: set_checked(i for i in range(len(S["groups"])) if str(i) not in S["checked"])).pack(side="left")
    ttk.Separator(bar, orient="vertical").pack(side="left", fill="y", padx=10)
    ttk.Label(bar, text="只勾前").pack(side="left")
    ttk.Entry(bar, textvariable=n_var, width=4).pack(side="left", padx=2)
    if spec.daily:
        ttk.Button(bar, text=unit, command=first_n).pack(side="left", padx=2)
    else:
        ttk.Label(bar, text=unit).pack(side="left")
        ttk.Button(bar, text="勾選", command=first_n).pack(side="left", padx=4)
    ttk.Separator(bar, orient="vertical").pack(side="left", fill="y", padx=10)
    ttk.Label(bar, text=f"依前綴勾選（{spec.prefix_hint}）" if not spec.daily else f"依前綴（{spec.prefix_hint}）").pack(side="left")
    ttk.Entry(bar, textvariable=pre_var, width=10).pack(side="left", padx=4)
    ttk.Button(bar, text="勾選", command=by_prefix).pack(side="left")
    if spec.daily:   # 只補某個單字的詳解：輸入字（可多個，用逗號分隔）→ 勾選；或直接「勾選並開始」
        ttk.Label(bar3, text="只補單字詳解：").pack(side="left")
        word_ent = ttk.Entry(bar3, textvariable=word_var, width=26)
        word_ent.pack(side="left", padx=4)
        word_ent.bind("<Return>", lambda _e: by_word(False))
        ttk.Button(bar3, text="勾選", command=lambda: by_word(False)).pack(side="left")
        ttk.Button(bar3, text="勾選並開始", command=lambda: by_word(True)).pack(side="left", padx=4)
        ttk.Label(bar3, text="例：submit　或　submit, invoice　或貼檔名 surcharge_p1.mp3, bill.mp3（只會列出「缺檔」的詳解；完全相同優先，找不到才找包含）", foreground="#555").pack(side="left", padx=6)

    def start(marked=False):
        if S["running"]:
            return
        if marked:
            jobs = [j for g in S["groups"] for j in g["jobs"] if j.get("marked")]
        else:
            jobs = [j for i in sorted(S["checked"], key=int) for j in S["groups"][int(i)]["jobs"]]
        if not jobs:
            return
        S["running"] = True
        S["stop"].clear()
        start_btn.config(state="disabled")
        if mark_btn:
            mark_btn[0].config(state="disabled")
        stop_btn.config(state="normal")
        switch_btn.config(state="disabled")
        redo_cb.config(state="disabled")
        eng_cb.config(state="disabled")
        prog.config(maximum=len(jobs), value=0)
        log(f"—— 開始產生 {len(jobs)} 個檔案（需要網路）——")

        def work():
            try:
                res = generate(jobs, spec, lambda m: q.put(("log", m)), lambda d, t: q.put(("prog", d)), S["stop"], root)
            except Exception as e:
                q.put(("log", f"✗ 發生錯誤：{e}"))
                res = (0, len(jobs), 0)
            q.put(("done", res))

        threading.Thread(target=work, daemon=True).start()

    def finish(res):
        ok, bad, skipped = res
        S["running"] = False
        stop_btn.config(state="disabled")
        switch_btn.config(state="normal")
        redo_cb.config(state="readonly")
        eng_cb.config(state="readonly")
        log(f"—— 完成：成功 {ok}，失敗 {bad}" + (f"，已取消 {skipped}" if skipped else "") + " ——")
        if spec.daily:
            write_manifest(root, log)
        reload_plan()
        if ok and (root / "scan_audio_更新音檔索引.py").exists():
            tip = ("要順便執行 scan_audio_更新音檔索引.py 更新 audio/index.json 嗎？\n（文章整篇 mp3 有新增時才需要；網頁之後按 Ctrl+F5 重新整理）"
                   if spec.daily else "要順便執行 scan_audio_更新音檔索引.py 更新 index.json 嗎？\n（網頁之後按 Ctrl+F5 重新整理）")
            if messagebox.askyesno("更新 index.json", tip):
                run_scan(root, log)

    def poll():
        try:
            while True:
                k, v = q.get_nowait()
                if k == "log":
                    log(v)
                elif k == "prog":
                    prog.config(value=v)
                elif k == "done":
                    finish(v)
        except queue.Empty:
            pass
        S["poll_id"] = win.after(100, poll)

    def go_switch():
        if S["running"]:
            return
        S["result"] = "switch"
        if S.get("poll_id"):
            win.after_cancel(S["poll_id"])
        win.destroy()

    start_btn = ttk.Button(act, text="▶ 開始產生勾選的", command=start, state="disabled")
    start_btn.pack(side="left")
    if spec.daily:
        mark_btn.append(ttk.Button(act, text="🚩 重錄已標記", command=lambda: start(True), state="disabled"))
        mark_btn[0].pack(side="left", padx=(6, 0))
    stop_btn = ttk.Button(act, text="■ 停止（做完手上的就停）", command=lambda: (S["stop"].set(), log("要求停止…")), state="disabled")
    stop_btn.pack(side="left", padx=6)
    ttk.Button(act, text="重新掃描", command=lambda: None if S["running"] else reload_plan()).pack(side="left")
    switch_btn = ttk.Button(act, text="切換題庫", command=go_switch)
    switch_btn.pack(side="left", padx=6)
    if not spec.daily:
        ttk.Button(act, text="執行 scan_audio_更新音檔索引.py", command=lambda: run_scan(root, log)).pack(side="right")
    else:
        ttk.Button(act, text="更新音檔清單", command=lambda: log("執行中，請等這一輪做完再更新。") if S["running"] else update_lists(root, log)).pack(side="right", padx=4)
        ttk.Button(act, text="清理孤兒音檔", command=lambda: log("執行中，請等這一輪做完再清理。") if S["running"] else clean_orphans(root, lambda m: messagebox.askyesno("清理孤兒音檔", m), log)).pack(side="right", padx=4)

    REDO_CHOICES = ["只補缺的檔", "補缺 ＋ 聲音／語速和目前設定不同的檔", "補缺 ＋ 不同的檔 ＋ 沒有紀錄的舊檔"]
    redo_var = tk.StringVar(value=REDO_CHOICES[STATE["redo"]])
    ttk.Label(bar2, text="重錄範圍：").pack(side="left")
    redo_cb = ttk.Combobox(bar2, textvariable=redo_var, values=REDO_CHOICES, state="readonly", width=40)
    redo_cb.pack(side="left")
    ttk.Label(bar2, text=f"　版本紀錄：{LOG_NAME}（↻＝檔案已存在，會被新版覆蓋）", foreground="#555").pack(side="left")

    def on_redo(_e=None):
        if S["running"]:
            redo_var.set(REDO_CHOICES[STATE["redo"]])
            return
        STATE["redo"] = REDO_CHOICES.index(redo_var.get())
        reload_plan()

    redo_cb.bind("<<ComboboxSelected>>", on_redo)

    # Kokoro 聲音設定列：只有引擎是 Kokoro 時才顯示
    bar_k = ttk.Frame(win)
    k_info = tk.StringVar()

    def refresh_kbar():
        if ENGINE == "kokoro":
            if not KSEL:
                load_ksel(root)
            if spec.daily:
                k_info.set(f"文章輪流 {len(KSEL['daily_f'])} 女 {len(KSEL['daily_m'])} 男　"
                           + "　".join(f"{c}：{'+'.join(KSEL['daily'][c])}" for c in DAILY_CATS))
            else:
                k_info.set(f"輪流 {len(KSEL['pool_f'])} 女 {len(KSEL['pool_m'])} 男　字母：{KSEL['letter']}")
            bar_k.pack(fill="x", padx=10, pady=(0, 4), after=bar2)
        else:
            bar_k.pack_forget()

    def kokoro_changed():
        refresh_kbar()
        log("Kokoro 聲音已更新：" + k_info.get() + "　（已存到 " + KSEL_NAME + "；要把已有的檔換成新聲音，請把「重錄範圍」改成第 2 或 3 項）")
        reload_plan()

    def open_k():
        if S["running"]:
            messagebox.showinfo("正在產生中", "產生中不能改聲音，請等這一批做完或先按停止。")
            return
        open_kokoro_dialog(win, root, kokoro_changed, daily=spec.daily)

    ttk.Button(bar_k, text="🎙 Kokoro 聲音：試聽／選擇／輪流…", command=open_k).pack(side="left")
    ttk.Label(bar_k, textvariable=k_info, foreground="#555").pack(side="left", padx=8)

    ENG_CHOICES = ["Azure Speech（動用點數）", "edge-tts（免費，目前常 403）", "Kokoro（本機離線免費）"]
    ENG_KEYS = ["azure", "edge-tts", "kokoro"]
    if not AZURE_ENABLED:
        del ENG_CHOICES[0], ENG_KEYS[0]
    eng_var = tk.StringVar(value=ENG_CHOICES[ENG_KEYS.index(ENGINE)])
    ttk.Label(bar2, text="　引擎：").pack(side="left")
    eng_cb = ttk.Combobox(bar2, textvariable=eng_var, values=ENG_CHOICES, state="readonly", width=30)
    eng_cb.pack(side="left")

    def on_eng(_e=None):
        global ENGINE
        if S["running"]:
            eng_var.set(ENG_CHOICES[ENG_KEYS.index(ENGINE)])
            return
        ENGINE = ENG_KEYS[ENG_CHOICES.index(eng_var.get())]
        sync_voices(root)
        refresh_kbar()
        log(f"引擎改為：{ENGINE}" + ("　" + credit_line(root) if ENGINE == "azure" else ""))
        reload_plan()

    eng_cb.bind("<<ComboboxSelected>>", on_eng)

    refresh_kbar()
    reload_plan()
    log(f"目前引擎：{ENGINE}" + ("　" + credit_line(root) if ENGINE == "azure" else ""))
    if not S["groups"]:
        log("✔ 所有音檔都齊了，沒有需要產生的檔案。")
    poll()
    win.mainloop()
    return S["result"]


def part_status(root: Path, spec: Spec):
    """題庫選擇用：回傳 (可用?, 說明文字)。"""
    if not bank_path(root, spec.file).exists():
        return False, f"（找不到 {spec.file}）"
    try:
        n = sum(len(g["jobs"]) for g in spec.plan(root))
    except Exception as e:
        return False, f"（讀取失敗：{type(e).__name__}）"
    return True, (f"缺 {n} 個檔" if n else "✔ 音檔都齊了")


def pick_part_gui(root: Path):
    import tkinter as tk
    from tkinter import ttk

    win = tk.Tk()
    win.title("補錄音檔：選擇題庫")
    win.geometry("520x470")
    ttk.Label(win, text=f"專案：{root}", foreground="#555").pack(anchor="w", padx=12, pady=(10, 6))
    ttk.Label(win, text="要補錄哪個題庫的音檔？", font=("", 11, "bold")).pack(anchor="w", padx=12)
    choice = {"v": None}
    box = ttk.Frame(win)
    box.pack(fill="both", expand=True, padx=12, pady=8)
    for key in ORDER:
        sp = SPECS[key]
        ok, note = part_status(root, sp)
        row = ttk.Frame(box)
        row.pack(fill="x", pady=2)

        def pick(k=key):
            choice["v"] = k
            win.destroy()

        ttk.Button(row, text=sp.title, width=22, command=pick, state="normal" if ok else "disabled").pack(side="left")
        ttk.Label(row, text=note, foreground="#555" if ok else "#a33").pack(side="left", padx=10)
    ttk.Button(win, text="離開", command=win.destroy).pack(pady=(0, 10))
    win.mainloop()
    return SPECS[choice["v"]] if choice["v"] else None


# ------------------------------- 文字模式 -------------------------------
def parse_selection(ans, groups):
    ans = ans.strip().lower()
    if ans in ("all", "y", "全部"):
        return list(range(len(groups)))
    m = re.fullmatch(r"(?:前|first)\s*(\d+)", ans)
    if m:
        return list(range(min(int(m.group(1)), len(groups))))
    chosen = []
    for tok in re.split(r"[,\s，]+", ans):
        if not tok:
            continue
        m = re.fullmatch(r"(\d+)-(\d+)", tok)
        if m:
            chosen += [i for i in range(int(m.group(1)) - 1, int(m.group(2))) if 0 <= i < len(groups)]
        elif tok.isdigit():
            if 0 <= int(tok) - 1 < len(groups):
                chosen.append(int(tok) - 1)
        elif tok.startswith(("w:", "字:")):   # w:submit　要含空格的片語用底線：w:no_later_than
            arg = tok.split(":", 1)[1]
            chosen += select_by_words(groups, arg if arg.lower().endswith(".mp3") else arg.replace("_", " "))   # 檔名（含底線）不能把底線換成空格
        else:
            chosen += [i for i, g in enumerate(groups) if match_key(g["key"], tok)]
    return sorted(set(chosen))


def run_cli(root: Path, spec: Spec, dry: bool):
    groups = spec.plan(root)
    if spec.daily and clip_note():
        print("※ " + clip_note())
    if "--marked" in sys.argv:   # 只做網頁標記的檔
        groups = [dict(g, jobs=[j for j in g["jobs"] if j.get("marked")]) for g in groups]
        groups = [g for g in groups if g["jobs"]]
    if not groups:
        print("✔ 所有音檔都齊了，沒有需要產生的檔案。")
        if spec.daily:
            write_manifest(root)
        return
    total = sum(len(g["jobs"]) for g in groups)
    unit = spec.unit
    all_chars = sum(job_chars(j) for g in groups for j in g["jobs"])
    all_cost = sum(job_cost(j) for g in groups for j in g["jobs"])
    print("=" * 78)
    print(f"題庫       : {spec.title}")
    print(f"專案資料夾 : {root}")
    print(f"引擎       : {ENGINE}" + ("　" + credit_line(root) if ENGINE == "azure" else ""))
    print(f"版本紀錄   : {log_path(root)}　重錄範圍 {STATE['redo']}（0＝只補缺／1＝含版本不同／2＝再含無紀錄舊檔），"
          f"其中重錄 {sum(1 for g in groups for j in g['jobs'] if j.get('redo'))} 個")
    if spec.daily:
        print(f"文章存放   : {root / 'audio' / 'daily'}\n詳解存放   : {root / VOCAB_SUB}\n缺 {total} 個檔")
    else:
        print(f"句子存放   : {part_audio(root) / spec.sub}")
        if spec.letters:
            print(f"字母存放   : {part_audio(root)}")
        print(f"語速 {spec.cfg['rate']}　缺 {total} 個檔")
    if ENGINE == "azure":
        print(f"字元估算   : 全部缺的檔共約 {all_chars:,} 字元（約 US${all_cost:.3f}，HD 聲音以 US${PRICE_HD_USD_PER_M_CHARS:.0f}/百萬字元估算，僅供參考）")
    else:
        print(f"字元估算   : 全部缺的檔共約 {all_chars:,} 字元（{ENGINE} 免費，不計費）")
    print("=" * 78)
    for n, g in enumerate(groups, 1):
        if spec.daily:
            print(f"{n:>3}. [{g['kind']}] {g['key']:<28} 缺 {len(g['jobs']):>2}/{g['total']:<2} {g['jobs'][0]['text'][:40]!r}")
        else:
            smp = g.get("sample") or g["jobs"][0]["text"]
            print(f"{n:>3}. {g['key']:<12} 缺 {len(g['jobs']):>2}/{g['total']:<2} {g['voice']:<{spec.cli_vw}} {smp}")
    if dry:
        print("\n（--dry 模式：只列清單）")
        return
    print("\n請選擇這次要做哪些（可混用，用逗號分隔）：")
    print(f"  全部：all　　前 N {unit}：前10　　編號：1,3,5-8　　{spec.cli_prefix}　　直接 Enter：取消")
    if spec.daily:
        print("  只補某個單字的詳解：w:submit（可多個：w:submit,w:invoice；片語用底線：w:no_later_than；也可用缺檔名：w:surcharge_p1.mp3）")
    sel = parse_selection(input("> "), groups)
    if not sel:
        print(f"沒有選任何{unit}，已取消。")
        return
    jobs = [j for i in sel for j in groups[i]["jobs"]]
    print(f"\n將產生 {len(sel)} {unit}、{len(jobs)} 個檔（約 {spec.est_minutes(len(jobs))} 分鐘）。")
    if not spec.daily:
        for i in sel:
            for j in groups[i]["jobs"]:
                if spec.log_style == "cut60…":
                    body = j["text"][:70] + "…"
                elif spec.detail_sp and "sp" in j:
                    body = f"{j['sp']}: {j['text']}"
                else:
                    body = j["text"]
                print(f"   {j['path']}   {body}")
    if input("確定開始？(Y/n) ").strip().lower() in ("n", "no"):
        return
    ok, bad, _ = generate(jobs, spec, print, lambda d, t: None, threading.Event(), root)
    print(f"\n完成：成功 {ok}，失敗 {bad}。")
    if spec.daily:
        write_manifest(root)
    if ok and (root / "scan_audio_更新音檔索引.py").exists():
        tip = "要順便執行 scan_audio_更新音檔索引.py 更新 audio/index.json 嗎？(Y/n) " if spec.daily else "要順便執行 scan_audio_更新音檔索引.py 更新 index.json 嗎？(Y/n) "
        if input(tip).strip().lower() not in ("n", "no"):
            run_scan(root, print)
    print("網頁請按 Ctrl+F5 重新整理。再次執行本程式可以做下一批。")


def pick_part_cli(root: Path):
    print("要補錄哪個題庫的音檔？")
    for n, key in enumerate(ORDER, 1):
        sp = SPECS[key]
        print(f"  {n}. {sp.title:<16} {part_status(root, sp)[1]}")
    ans = input("輸入編號（直接 Enter 離開）> ").strip()
    if ans.isdigit() and 1 <= int(ans) <= len(ORDER):
        return SPECS[ORDER[int(ans) - 1]]
    return resolve_part(ans) and SPECS[resolve_part(ans)]


def main():
    args = sys.argv[1:]
    flags = {a for a in args if a.startswith("--")}
    global ENGINE, TRY_OMNI
    if "--no-omni" in flags:
        TRY_OMNI = False
    elif "--omni" in flags:
        TRY_OMNI = True
    if "--edge" in flags:
        ENGINE = "edge-tts"
    elif "--kokoro" in flags:
        ENGINE = "kokoro"
    elif "--azure" in flags and AZURE_ENABLED:
        ENGINE = "azure"
    if not AZURE_ENABLED and flags & {"--azure", "--check-azure", "--usage"}:
        print("Azure 功能目前停用（AZURE_ENABLED = False）。")
        if flags & {"--check-azure", "--usage"}:
            return
    sync_voices()                        # Kokoro：套用 kokoro-voices.json 的聲音選擇；其他引擎：還原設定區的聲音
    if "--check-kokoro" in flags:
        sys.exit(check_kokoro())
    if "--check-azure" in flags:
        sys.exit(check_azure())
    if "--usage" in flags:
        print(credit_line(find_root() or HERE))
        return
    pos = [a for a in args if not a.startswith("--")]
    if "--stamp" in flags:
        STATE["stamp"] = True
    if "--redo-all" in flags:
        STATE["redo"] = 2
    elif "--redo" in flags:
        STATE["redo"] = 1
    spec = None
    if pos:
        key = resolve_part(pos[0])
        if not key:
            print("用法：python auto_speech_產生語音mp3.py [part1|part2|part3|part4|part5|part6|part7|daily] [--cli] [--dry] [--manifest] [--azure|--edge|--kokoro]")
            return
        spec = SPECS[key]
    elif "--manifest" in flags or "--clean-orphans" in flags or "--clean-deep" in flags:
        spec = SPECS["daily"]

    root = find_root(spec)
    if not root:
        names = spec.file if spec else "part1.json、part2.json、…、daily.json"
        print(f"找不到 {names}。請把本檔案放在題庫 json 所在的資料夾（或 audio 資料夾內）。")
        input("\n按 Enter 結束…")
        return
    if "--manifest" in flags:
        write_manifest(root)
        return
    if "--clean-orphans" in flags or "--clean-deep" in flags:
        clean_orphans(root, lambda m: input(m + " (y/N) ").strip().lower() == "y")
        return

    want_cli = bool(flags & {"--cli", "--dry", "--marked"})
    if "--marked" in flags:
        spec = SPECS["daily"]
    if not want_cli:
        try:
            import tkinter  # noqa: F401
        except ImportError:
            print("這台電腦的 Python 沒有 tkinter，改用文字模式。")
            want_cli = True

    if want_cli:
        spec = spec or pick_part_cli(root)
        if not spec:
            return
        run_cli(find_root(spec) or root, spec, "--dry" in flags)
        if "--dry" not in flags:
            try:
                input("\n按 Enter 結束…")
            except EOFError:
                pass
        return

    if not spec and find_root(SPECS["daily"]):   # 沒指定題庫：直接進 Daily；要做 Part 1～7 按「切換題庫」
        spec = SPECS["daily"]
    while True:
        spec = spec or pick_part_gui(root)
        if not spec:
            return
        sroot = find_root(spec)
        if not sroot:
            print(f"找不到 {spec.file}。")
            input("\n按 Enter 結束…")
            return
        if run_gui(sroot, spec) != "switch":
            return
        spec = None


if __name__ == "__main__":
    main()
