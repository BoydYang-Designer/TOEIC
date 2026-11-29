#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""patch_notes_collocations.py —— 把 notes.js 的「常用搭配」AI 提示詞規則升級（雙擊執行）
改兩處：dnPrompt 裡的 collocations 規則、DNF.col。執行前自動備份成 notes.js.bak-日期時間。
可重複執行：已經改過會告知並跳過。"""
import sys
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent

OLD1 = "- 常用搭配 collocations（單字）：列出多益常見的搭配（通常 2–5 個；搭配本身若只是單字，要加 ipa），每個搭配都要有自己的例句 example，例句必須真的用到該搭配，且不要與 examples 重複（網頁會把這些例句放進「例句」區並標上「常用搭配」）。"
NEW1 = "- 常用搭配 collocations（單字）：列出母語人士在日常、職場、商業溝通中真正會用的搭配，依序涵蓋 ① 常見搭配（Adj+N、V+Adv、N+V、介系詞+字等）② 非直覺搭配（字面推不出真正意思，如 fast asleep、pull a fast one）③ 慣用語與固定片語；通常 5–12 個，優先選自然、常用的，不要為了湊數列罕見或不自然的搭配。每一筆都要有 phrase、zh、example（en + zh：8–15 字、必須真的用到該搭配、不要與 examples 重複；網頁會把這些例句放進「例句」區並標上「常用搭配」）；搭配本身若只是單字（沒有空格）要加 ipa。zh 的寫法：先寫中文意思，後面加【語域】，語域從【正式】【口語】【非正式】【商業】擇一或並列；字面推不出來的再加【非直覺】並用一句話說明字面與實際意思的差別，例如「熟睡【口語・非直覺：fast 在此是「牢固」，不是「快」】」。慣用語的 zh 要寫真正含義，不是字面翻譯。不要新增 collocations 以外的欄位（不要加 register、group 等），語域與非直覺說明一律寫在 zh 裡。"

OLD2 = "補上 collocations（常用搭配＋每個搭配的例句；搭配若只是單字，要加 ipa）；若現有詳解有舊的 col 字串，把裡面的搭配轉成 collocations 後刪掉 col"
NEW2 = "補上 collocations（常用搭配＋每個搭配的例句；搭配若只是單字，要加 ipa；內容與 zh 的寫法依上面「常用搭配 collocations」規則，含【語域】與【非直覺】標示）；現有的搭配一律保留在原位置、原樣抄回（只補缺的例句），新增的搭配接在陣列最後面；若現有詳解有舊的 col 字串，把裡面的搭配轉成 collocations 後刪掉 col"

MARK = "依序涵蓋 ① 常見搭配"


def find_file():
    for d in (HERE, HERE.parent, Path.cwd()):
        p = d / "notes.js"
        if p.exists():
            return p
    return None


def main():
    p = find_file()
    if not p:
        print("找不到 notes.js。請把本檔案放在 notes.js 所在的資料夾。")
        return
    with open(p, encoding="utf-8", newline="") as f:   # newline="" 保留原本的換行格式
        src = f.read()
    print(f"檔案：{p}")
    if MARK in src:
        print("✔ 這個 notes.js 已經是新規則，不需要再改。")
        return
    n1, n2 = src.count(OLD1), src.count(OLD2)
    print(f"dnPrompt 的 collocations 規則：找到 {n1} 處（需要 1）")
    print(f"DNF.col：找到 {n2} 處（需要 1）")
    if n1 != 1 or n2 != 1:
        print("✗ 沒有寫入任何東西。notes.js 的這兩行可能已被改過，請把這份輸出貼給我。")
        return
    bak = p.with_name(f"notes.js.bak-{datetime.now():%Y%m%d-%H%M}")
    bak.write_bytes(p.read_bytes())
    out = src.replace(OLD1, NEW1).replace(OLD2, NEW2)
    with open(p, "w", encoding="utf-8", newline="") as f:
        f.write(out)
    print(f"✔ 已更新。備份：{bak.name}")
    print("網頁請按 Ctrl+F5 重新整理。")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print(f"✗ 發生錯誤：{type(e).__name__} {e}")
    if sys.stdin and sys.stdin.isatty():
        input("\n按 Enter 結束…")
