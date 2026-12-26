# -*- coding: utf-8 -*-
"""rename_audio_句子檔名改新.py — 把舊檔名的句子 mp3 分批改成新檔名 {重點字}-{識別碼}.mp3（放在專案根目錄，雙擊執行）

‧ 選字母（A–Z）一批一批往下，或直接填單字 → 預覽「舊檔名 → 新檔名」→ 勾選 → 改名。隨時可以停，沒改到的照樣能播。
‧ 只改檔名，不重錄、不改聲音。改名紀錄存在 audio-renames.json，可以把上一批整批還原。
‧ 檔名規則完全沿用 auto_speech_產生語音mp3.py（sent_id、new_name、檔名去除字表.txt），這裡不另外寫一份。
‧ 只有「錄音時的原文」和現在的句子相同才會直接改；沒有原文紀錄或檔案被手動換過的，要自己聽過再按確認。
‧ 同步更新：voices-log.json、deep-audio.json、audio-redo*.json、audio/daily/vocab/index.json。
參數：--list 單字   只在文字視窗列出，不改任何東西
"""
import importlib.util
import json
import os
import sys
import time
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
REC = "audio-renames.json"
OK, ASK, OLD, DUP, MIX, DONE = "可以改", "要先聽過", "句子改過", "已有新檔", "同名不同句", "已改名"
LETTERS = ["全部"] + [chr(c) for c in range(65, 91)] + ["其他"]
PLACE = Path.home() / ".toeic_rename_place.json"   # 記住上次看到哪裡（只在這台電腦，不進專案）
REL = "audio/daily/vocab/"


def load_speech(root: Path):
    f = root / "auto_speech_產生語音mp3.py"
    spec = importlib.util.spec_from_file_location("auto_speech_mod", f)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    if not hasattr(m, "sent_path"):
        raise RuntimeError("auto_speech_產生語音mp3.py 是舊版，請先 Pull 最新版。")
    return m


def read_json(p: Path, default):
    if not p.is_file():
        return default
    return json.loads(p.read_text(encoding="utf-8-sig"))   # 檔案壞掉就讓它報錯，不要當成空的而蓋掉


def write_json(p: Path, data):
    tmp = p.with_name(p.name + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(p)


def scan(root: Path):
    """→ list of dict(old, new, text, word, state, note)：所有還在用舊檔名的句子 mp3。只讀取，不改任何檔案。"""
    m = load_speech(root)
    if not (root / "voices-log.json").is_file():
        raise RuntimeError("找不到 voices-log.json，無法核對原文。")
    read_json(root / "voices-log.json", {})
    rows = {}
    m.save_log = m.save_deep_record = lambda *a, **k: None   # 掃描時不寫任何檔
    m.need = lambda *a, **k: None

    def collect(vdir, old, text, keep=()):
        if not m.OLD_KEEP.search(old):
            rows.setdefault(old, []).append((text, [k for k in keep if k]))
        return vdir / old
    m.sent_path = collect
    m.plan_daily(root)
    have, ids, log, out = m.STATE["have"], m.STATE["ids"], m.STATE["log"], []
    vdir = root / m.VOCAB_SUB
    done = {i["old"] for b in read_json(root / REC, {}).get("batches") or [] if b["state"] == "done" for i in b["items"]}
    for old, uses in rows.items():
        if old in done and old not in have:   # 已經用這個工具改過：只用來算進度
            out.append(dict(old=old, new="", text=uses[0][0], word=(uses[0][1] or [""])[0], state=DONE, note=""))
            continue
        if old not in have or m.SENT_FILE.search(old):
            continue
        text, keep = uses[0]
        rec = log.get(REL + old) or {}
        sid = m.sent_id(text)
        new = ids.get(sid) or m.new_name(text, keep)
        if len({m.sent_id(t) for t, _ in uses}) > 1:
            state, note = MIX, "兩個地方共用這個舊檔名，但句子不同"
        elif sid in ids:
            state, note = DUP, "同一句已經有新檔名的 mp3，這個舊檔不動"
        elif rec.get("text") and m.text_key(rec["text"]) != m.text_key(text):
            state, note = OLD, "錄音時的原文：" + str(rec["text"])
        elif not rec.get("text"):
            state, note = ASK, "沒有錄音原文的紀錄"
        elif rec.get("size") and rec["size"] != (vdir / old).stat().st_size:
            state, note = ASK, "檔案被手動換過，無法確認念的內容"
        else:
            state, note = OK, ""
        out.append(dict(old=old, new=new, text=text, word=keep[0] if keep else "", state=state, note=note))
    return out


def pick(rows, words, limit):
    """依單字（有填就只看這些字）與數量挑出這一批。數量只限制可以處理的檔，其餘狀態照列。"""
    ws = {" ".join(w.lower().split()) for w in words if w.strip()}
    sel = [r for r in rows if r["state"] != DONE and (not ws or " ".join(r["word"].lower().split()) in ws)]
    out, n = [], {OK: 0, ASK: 0}
    for r in sel:
        if r["state"] in n:
            if n[r["state"]] >= limit:
                continue
            n[r["state"]] += 1
        out.append(r)
    return sel, out


def letter_of(r):
    c = r["word"].strip()[:1].upper()
    return c if "A" <= c <= "Z" and len(c) == 1 else "其他"


def place_of(r):
    """排序用：照單字 A→Z；沒有單字的句型排在最後，用句子排。"""
    w = " ".join(r["word"].lower().split())
    return (1 if letter_of(r) == "其他" else 0, w or r["text"].lower())


def batch(rows, letter, start, limit, only_ok=False):
    """某個字母從 start（place_of）開始的一批：照單字順序，湊滿 limit 個就停，同一個單字不拆開。→ (這一批, 下一批的 start 或 None)"""
    can = (OK,) if only_ok else (OK, ASK)
    words = {}
    for r in rows:
        if r["state"] != DONE and letter in ("全部", letter_of(r)) and (start is None or place_of(r) >= start):
            words.setdefault(place_of(r), []).append(r)
    out, n = [], 0
    for k in sorted(words):
        c = sum(r["state"] in can for r in words[k])
        if not c:
            continue
        if n and n + c > limit:
            return out, k
        out += [r for r in words[k] if not only_ok or r["state"] == OK]
        n += c
    return out, None


def progress(rows):
    """→ {字母: (已改, 剩餘)}"""
    p = {k: [0, 0] for k in LETTERS}
    for r in rows:
        if r["state"] in (DONE, OK, ASK):
            for k in ("全部", letter_of(r)):
                p[k][r["state"] != DONE] += 1
    return p


def move_keys(root: Path, m, pairs):
    """檔案已經改名後，把所有引用一起換過去。pairs＝[(原檔名, 現在檔名, 要補的原文或 None, 要放回原本紀錄的項目或 None)]。重複執行結果相同。"""
    m.begin(root)
    log = m.STATE["log"]
    for a, b, add, drop in pairs:
        if REL + a in log:
            log[REL + b] = log.pop(REL + a)
        if add:
            rec = log.setdefault(REL + b, {})
            rec.update(text=add, size=(root / REL / b).stat().st_size)
        elif drop and REL + b in log:
            if drop["was"] is None:
                log.pop(REL + b)
            else:
                rec = log[REL + b]
                for k in ("text", "size"):
                    rec.pop(k, None)
                rec.update(drop["was"])
    m.save_log(root)
    names = {a: b for a, b, _, _ in pairs}
    f = root / m.DEEP_REC
    if f.is_file():
        d = read_json(f, {})
        fs = d.get("files") or {}
        if any(k in names for k in fs):
            d["files"] = {names.get(k, k): v for k, v in fs.items()}
            write_json(f, d)
    for f in root.glob(m.MARK_GLOB):   # 已下載、還沒重錄的標記
        d = read_json(f, {})
        fs = d.get("files") or {}
        if any(k.startswith(REL) and k[len(REL):] in names for k in fs):
            d["files"] = {(REL + names[k[len(REL):]] if k.startswith(REL) and k[len(REL):] in names else k): v for k, v in fs.items()}
            write_json(f, d)
    m.write_manifest(root, lambda *_: None)


def finish(root: Path, m, book, b):
    """依照磁碟上的實際檔名把這一批收尾（中途當機後再開也走這裡）。"""
    v, pairs, undo = root / REL, [], b["state"] == "undoing"
    for i in b["items"]:
        moved = (v / i["new"]).is_file() and not (v / i["old"]).is_file()
        i["done"] = moved
        if undo and not moved and (v / i["old"]).is_file():
            pairs.append((i["new"], i["old"], None, i if i.get("heard") else None))
        elif not undo and moved:
            pairs.append((i["old"], i["new"], i["text"] if i.get("heard") else None, None))
    move_keys(root, m, pairs)
    if undo:
        b["undone"] = b.get("undone", []) + [dict(old=i["old"], new=i["new"]) for i in b["items"] if not i["done"]]
        b["items"] = [i for i in b["items"] if i["done"]]   # 還原不了的留著，下次可再試
    else:
        b["items"] = [i for i in b["items"] if i["done"]]
    b["state"] = "done" if b["items"] else "undone" if undo else "empty"
    book["batches"] = [x for x in book["batches"] if x["state"] != "empty"]
    write_json(root / REC, book)
    return len(pairs)


def move_files(root: Path, items, back=False):
    bad = []
    for i in items:
        a, b = (i["new"], i["old"]) if back else (i["old"], i["new"])
        pa, pb = root / REL / a, root / REL / b
        try:
            if not pa.is_file():
                raise OSError("找不到檔案")
            if pb.exists():
                raise OSError("目標檔名已經存在")
            os.rename(pa, pb)
        except OSError as ex:
            bad.append(f"{a}：{ex}")
    return bad


def was(rec):
    """聽過才改的檔：記下原本的原文與大小，還原時放回去。None＝原本沒有紀錄。"""
    return None if rec is None else {k: rec[k] for k in ("text", "size") if k in rec}


def apply(root: Path, rows):
    """把 rows 改名。→ (改了幾個, 失敗清單)"""
    m, book = load_speech(root), read_json(root / REC, dict(v=1, batches=[]))
    log = read_json(root / "voices-log.json", {}).get("files") or {}   # 壞掉就在改名之前停下
    seen, use, same = set(), [], []
    for r in rows:   # 兩個舊檔念同一句：只改第一個，另一個留著（網頁兩處都會播新檔名那一個）
        k = r["new"][-16:]
        if r["state"] not in (OK, ASK):
            continue
        (same if k in seen else use).append(r)
        seen.add(k)
    rows = use
    items = [dict(old=r["old"], new=r["new"], text=r["text"], **(dict(heard=1, was=was(log.get(REL + r["old"]))) if r["state"] == ASK else {})) for r in rows]
    b = dict(id=int(time.time() * 1000), time=time.strftime("%Y-%m-%d %H:%M"), state="doing", items=items)
    book["batches"].append(b)
    write_json(root / REC, book)   # 先記下來再動檔案
    bad = move_files(root, items)
    return finish(root, m, book, b), bad + [f"{r['old']}：同一句已改了另一個檔，這個舊檔留著" for r in same]


def last_batch(root: Path):
    bs = [b for b in read_json(root / REC, {}).get("batches") or [] if b["state"] == "done"]
    return bs[-1] if bs else None


def undo(root: Path):
    m, book = load_speech(root), read_json(root / REC, dict(v=1, batches=[]))
    bs = [b for b in book["batches"] if b["state"] == "done"]
    if not bs:
        return 0, []
    read_json(root / "voices-log.json", {})
    b = bs[-1]
    b["state"] = "undoing"
    write_json(root / REC, book)
    bad = move_files(root, b["items"], back=True)
    return finish(root, m, book, b), bad


def recover(root: Path):
    """上次改到一半被中斷：依實際檔名收尾。"""
    book = read_json(root / REC, dict(v=1, batches=[]))
    bs = [b for b in book["batches"] if b["state"] in ("doing", "undoing")]
    if bs:
        m = load_speech(root)
        for b in bs:
            finish(root, m, book, b)
    return len(bs)


def counts(rows):
    return {s: sum(r["state"] == s for r in rows) for s in (OK, ASK, OLD, DUP, MIX)}


# ------------------------------- 視窗 -------------------------------
def gui(root: Path):
    import tkinter as tk
    from tkinter import messagebox, ttk
    W = tk.Tk()
    W.title("句子 mp3：舊檔名改成新檔名")
    W.geometry("1200x760")
    S = dict(rows=[], show=[], on=set(), letter="A", start=None, next=None, back=[])
    try:
        d = json.loads(PLACE.read_text(encoding="utf-8"))
        if d["letter"] in LETTERS:
            S.update(letter=d["letter"], start=tuple(d["start"]) if d.get("start") else None)
    except (OSError, ValueError, KeyError, TypeError):
        pass
    az = ttk.Frame(W, padding=(8, 8, 8, 0))
    az.pack(fill="x")
    ttk.Style(W).configure("AZ.TButton", padding=1, anchor="center", justify="center")
    ttk.Style(W).configure("AZon.TButton", padding=1, anchor="center", justify="center", foreground="#1d4ed8", font=("TkDefaultFont", 10, "bold"))
    lb = {}
    for n, k in enumerate(LETTERS):
        lb[k] = ttk.Button(az, text=k, width=5, style="AZ.TButton", command=lambda k=k: go_letter(k))
        lb[k].grid(row=n // 14, column=n % 14, sticky="ew", padx=1, pady=1)
        az.columnconfigure(n % 14, weight=1)
    top = ttk.Frame(W, padding=8)
    top.pack(fill="x")
    ttk.Label(top, text="或直接找單字（可用逗號分隔）").pack(side="left")
    v_word = tk.StringVar()
    e = ttk.Entry(top, textvariable=v_word, width=30)
    e.pack(side="left", padx=4)
    ttk.Label(top, text="每批約").pack(side="left", padx=(10, 2))
    v_n = tk.StringVar(value="50")
    ttk.Spinbox(top, from_=1, to=2000, increment=50, textvariable=v_n, width=6).pack(side="left")
    ttk.Label(top, text="個檔").pack(side="left", padx=2)
    v_only = tk.BooleanVar(value=False)
    ttk.Checkbutton(top, text="只列可以直接改的", variable=v_only, command=lambda: preview()).pack(side="left", padx=10)
    head = ttk.Label(W, padding=(8, 0), foreground="#333", wraplength=1150, justify="left")
    head.pack(fill="x")
    box = ttk.Frame(W, padding=8)
    box.pack(fill="both", expand=True)
    cols = (("on", "改", 36), ("state", "狀態", 90), ("old", "舊檔名", 190), ("new", "新檔名", 440), ("text", "句子", 390))
    tv = ttk.Treeview(box, columns=[c[0] for c in cols], show="headings", selectmode="extended")
    for k, t, w in cols:
        tv.heading(k, text=t)
        tv.column(k, width=w, stretch=k in ("new", "text"), anchor="center" if k == "on" else "w")
    sb = ttk.Scrollbar(box, command=tv.yview)
    tv.configure(yscrollcommand=sb.set)
    sb.pack(side="right", fill="y")
    tv.pack(side="left", fill="both", expand=True)
    for s, c in ((ASK, "#b45309"), (OLD, "#be123c"), (MIX, "#be123c"), (DUP, "#888")):
        tv.tag_configure(s, foreground=c)
    note = ttk.Label(W, padding=(8, 0), foreground="#b45309")
    note.pack(fill="x")
    bar = ttk.Frame(W, padding=8)
    bar.pack(fill="x")

    def rescan():
        head.config(text="掃描中，約需幾秒到半分鐘…")
        W.update()
        try:
            S["rows"] = scan(root)
        except Exception as ex:
            S["rows"] = []
            messagebox.showerror("無法掃描", str(ex))
        preview()

    def preview(_e=None):
        try:
            n = max(1, int(v_n.get()))
        except ValueError:
            n = 50
            v_n.set("50")
        words = [w for w in v_word.get().replace("，", ",").replace("、", ",").split(",") if w.strip()]
        a, p = counts(S["rows"]), progress(S["rows"])
        for k, b in lb.items():
            b.config(text=f"{k}\n{p[k][1] or ('✓' if p[k][0] else '－')}", style="AZon.TButton" if k == S["letter"] and not words else "AZ.TButton")
        if words:
            sel, S["show"] = pick(S["rows"], words, n)
            if v_only.get():
                S["show"] = [r for r in S["show"] if r["state"] == OK]
            S["next"], c = None, counts(sel)
            where = f"單字 {', '.join(w.strip() for w in words)}：可以改 {c[OK]}、要先聽過 {c[ASK]}"
            miss = "" if sel else "找不到這個單字的舊檔名句子（可能都改好了，或字打錯）。"
        else:
            k = S["letter"]
            S["show"], S["next"] = batch(S["rows"], k, S["start"], n, v_only.get())
            if not S["show"] and S["start"]:   # 後面都改完了：回到這個字母的開頭，看還有沒有跳過的
                S["start"], S["back"] = None, []
                S["show"], S["next"] = batch(S["rows"], k, None, n, v_only.get())
            ws = list(dict.fromkeys(r["word"] or r["text"] for r in S["show"]))
            where = f"{k}：已改 {p[k][0]}、剩 {p[k][1]}" + (f"　　這一批：{ws[0]}" + (f" → {ws[-1]}（{len(ws)} 個單字）" if len(ws) > 1 else "") if ws else "")
            miss = "" if ws else f"{k} 沒有可以改的檔了。" if S["rows"] else ""
            if S["rows"]:
                try:
                    PLACE.write_text(json.dumps(dict(letter=k, start=S["start"])), encoding="utf-8")
                except OSError:
                    pass
        S["on"] = {i for i, r in enumerate(S["show"]) if r["state"] == OK}
        note.config(text=miss)
        head.config(text=f"全部剩下：可以改 {a[OK]}、要先聽過 {a[ASK]}、句子改過 {a[OLD]}、已有新檔 {a[DUP]}、同名不同句 {a[MIX]}\n"
                         f"{where}\n點「改」欄可勾選／取消；點兩下其他欄可播放。「下一批」只換清單，不會改名。")
        nx, pv = not words and (S["next"] or after(p)), not words and S["back"]
        next_b.config(text="下一批 ▶" if words or S["next"] or not nx else f"下一個字母 {nx} ▶", state="normal" if nx else "disabled")
        prev_b.config(state="normal" if pv else "disabled")
        paint()

    def after(p):   # 這個字母看完後，下一個還有剩的字母
        if S["letter"] == "全部":
            return None
        return next((k for k in LETTERS[LETTERS.index(S["letter"]) + 1:] if p[k][1]), None)

    def go_letter(k):
        v_word.set("")
        S.update(letter=k, start=None, back=[])
        preview()

    def step(d):   # 只換清單，不改名
        if d < 0:
            S["letter"], S["start"] = S["back"].pop()
        else:
            S["back"].append((S["letter"], S["start"]))
            if S["next"]:
                S["start"] = S["next"]
            else:
                S["letter"], S["start"] = after(progress(S["rows"])), None
        preview()

    def paint():
        keep = set(tv.selection())
        tv.delete(*tv.get_children())
        for i, r in enumerate(S["show"]):
            mark = "☑" if i in S["on"] else "☐" if r["state"] in (OK, ASK) else "－"
            tv.insert("", "end", iid=str(i), values=(mark, r["state"], r["old"], r["new"], r["text"]), tags=(r["state"],))
        tv.selection_set([k for k in keep if tv.exists(k)])
        go.config(text=f"改名（{len(S['on'])} 個）", state="normal" if S["on"] else "disabled")
        can = able()
        allb.config(text="全部取消" if can and S["on"] >= can else f"全選（{len(can)} 個）", state="normal" if can else "disabled")
        b = last_batch(root)
        back.config(text=f"還原上一批（{b['time']}，{len(b['items'])} 個）" if b else "還原上一批", state="normal" if b else "disabled")

    def click(ev):
        if tv.identify_region(ev.x, ev.y) == "cell" and tv.identify_column(ev.x) == "#1":
            i = int(tv.identify_row(ev.y))
            r = S["show"][i]
            if i in S["on"]:
                S["on"].discard(i)
            elif r["state"] == OK:
                S["on"].add(i)
            elif r["state"] == ASK:
                note.config(text="這個檔要先聽過：點兩下播放，內容正確再選取它，按「我聽過，內容正確」。")
            paint()

    def show_note(_e=None):
        k = tv.selection()
        if k:
            r = S["show"][int(k[0])]
            note.config(text=f"{r['old']}：{r['note']}" if r["note"] else "")

    def play(ev=None):
        if ev is not None and tv.identify_column(ev.x) == "#1":
            return
        k = tv.selection()
        if k:
            f = root / REL / S["show"][int(k[0])]["old"]
            try:
                os.startfile(f)
            except (AttributeError, OSError) as ex:
                messagebox.showinfo("無法播放", f"{f}\n{ex}")

    def heard():
        ks = [int(k) for k in tv.selection() if S["show"][int(k)]["state"] == ASK]
        if not ks:
            note.config(text="請先選取狀態是「要先聽過」的列（可按 Ctrl 或 Shift 多選）。")
            return
        S["on"] |= set(ks)
        paint()

    def able():
        return {i for i, r in enumerate(S["show"]) if r["state"] in (OK, ASK)}

    def pick_all():   # 全選＝目前清單上所有能改的檔（含「要先聽過」）；已經全選時再按一次＝全部取消
        S["on"] = set() if S["on"] >= able() else able()
        n = sum(S["show"][i]["state"] == ASK for i in S["on"])
        note.config(text=f"已全選，其中 {n} 個是「要先聽過」的，請確認聽過沒問題再改名。" if n else "")
        paint()

    def run():
        rows = [S["show"][i] for i in sorted(S["on"])]
        ask = [r for r in rows if r["state"] == ASK]
        nw = len({r["word"].lower() for r in ask})
        warn = f"⚠ 其中 {len(ask)} 個（{nw} 個單字）沒有錄音原文可以核對，按「是」表示你已聽過、內容正確。\n\n" if ask else ""
        if not messagebox.askyesno("改名", f"把 {len(rows)} 個 mp3 改成新檔名？\n\n{warn}請先關掉語音工具（auto_speech），並確認 GitHub Desktop 沒有還沒 commit 的變更。\n改完可以按「還原上一批」。"):
            return
        try:
            n, bad = apply(root, rows)
        except Exception as ex:
            messagebox.showerror("改名中斷", f"{ex}\n\n關掉再重新開啟這個工具，會自動把做到一半的部分收尾。")
            return
        messagebox.showinfo("完成", f"已改名 {n} 個。" + ("\n\n沒有改的：\n" + "\n".join(bad[:10]) if bad else "") + "\n\n網頁按 Ctrl+F5 後播播看，正常再 commit、push。")
        rescan()

    def revert():
        b = last_batch(root)
        if not b or not messagebox.askyesno("還原", f"把 {b['time']} 那一批的 {len(b['items'])} 個檔改回舊檔名？\n\n請先關掉語音工具（auto_speech）。"):
            return
        try:
            n, bad = undo(root)
        except Exception as ex:
            messagebox.showerror("還原中斷", f"{ex}\n\n關掉再重新開啟這個工具，會自動收尾。")
            return
        messagebox.showinfo("完成", f"已還原 {n} 個。" + ("\n\n沒有還原的：\n" + "\n".join(bad[:10]) if bad else ""))
        rescan()

    ttk.Button(top, text="預覽", command=preview).pack(side="left", padx=8)
    next_b = ttk.Button(bar, text="下一批 ▶", command=lambda: step(1), state="disabled")
    prev_b = ttk.Button(bar, text="◀ 上一批", command=lambda: step(-1), state="disabled")
    ttk.Button(top, text="重新掃描", command=rescan).pack(side="right")
    ttk.Button(bar, text="▶ 播放選取的", command=play).pack(side="left")
    ttk.Button(bar, text="我聽過，內容正確（勾選）", command=heard).pack(side="left", padx=6)
    allb = ttk.Button(bar, text="全選", command=pick_all)
    allb.pack(side="left")
    go = ttk.Button(bar, text="改名", command=run)
    go.pack(side="right")
    back = ttk.Button(bar, text="還原上一批", command=revert)
    back.pack(side="right", padx=6)
    next_b.pack(side="right", padx=(6, 24))
    prev_b.pack(side="right")
    e.bind("<Return>", preview)
    tv.bind("<ButtonRelease-1>", click)
    tv.bind("<Double-1>", play)
    tv.bind("<<TreeviewSelect>>", show_note)

    def start():
        try:
            if recover(root):
                messagebox.showinfo("已收尾", "上次改名中途中斷，已依實際檔名整理好紀錄。")
        except Exception as ex:
            messagebox.showerror("上次的改名還沒收尾", str(ex))
        rescan()
    W.after(100, start)
    W.mainloop()


def main():
    if "--list" in sys.argv:
        ws = sys.argv[sys.argv.index("--list") + 1:]
        rows = scan(HERE)
        print(counts(rows))
        for r in pick(rows, ws, 50)[1]:
            print(f"[{r['state']}] {r['old']} → {r['new']}　{r['note']}")
        return
    gui(HERE)


if __name__ == "__main__":
    main()
