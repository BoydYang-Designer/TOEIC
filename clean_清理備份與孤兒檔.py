# -*- coding: utf-8 -*-
"""clean_清理備份與孤兒檔.py — 一鍵清理備份、孤兒音檔與暫存檔（雙擊執行；放在專案根目錄，與 daily.json 同一層）

打開後先列出每一類有幾個檔、多大；按「一鍵清理」並確認後才刪除，檔案會進「資源回收筒」，誤刪可以還原。
只碰下面 targets() 列出的位置。不碰 audio/、exam/、my voice/、archive/、無用py/、題庫主檔與程式。
不處理的兩個地方：
  · _trash/：刪除的文章，請用 daily_trash.bat 管理（網頁的 Trash 清單要一起更新）。
  · backup/asr_cache/：文章對時的語音辨識快取，刪掉會讓對時重新聽一次。
"""
import json
import os
import re
import sys
import traceback

BASE = os.path.dirname(os.path.abspath(__file__))
MAINS = ('daily.json', 'quiz_items.json', 'vocab_tags.json', 'word_deep.json')
STAMP = re.compile(r'_\d{8}_\d{6}.*\.json$', re.I)   # 自動備份的檔名：daily_20261225_161500.json
WIN = os.name == 'nt'


def p(*a):
    return os.path.join(BASE, *a)


def is_link(path):
    """捷徑資料夾（symlink／junction）不進去，避免刪到專案外面的檔案。"""
    return os.path.islink(path) or os.path.normcase(os.path.realpath(path)) != os.path.normcase(
        os.path.join(os.path.realpath(os.path.dirname(path)), os.path.basename(path)))


def walk(folder):
    """資料夾內所有檔案（含子資料夾）。"""
    out = []
    if not os.path.isdir(folder) or is_link(folder):
        return out
    for d, subs, names in os.walk(folder):
        subs[:] = [s for s in subs if not is_link(os.path.join(d, s))]
        out += [os.path.join(d, n) for n in names]
    return out


def flat(folder, ok):
    if not os.path.isdir(folder) or is_link(folder):
        return []
    return [f for f in (os.path.join(folder, n) for n in os.listdir(folder)) if os.path.isfile(f) and ok(os.path.basename(f))]


def backups(keep):
    """backup/ 裡的自動備份；依種類（daily、quiz、deep…）分組，每種保留最新 keep 份。"""
    by = {}
    for f in flat(p('backup'), STAMP.search):
        by.setdefault(STAMP.sub('', os.path.basename(f)).lower(), []).append(f)
    out = []
    for fs in by.values():
        out += sorted(fs, key=lambda q: (os.path.getmtime(q), q), reverse=True)[keep:]
    return out


def extra_mp3():
    d = p('backup')
    if not os.path.isdir(d) or is_link(d):
        return []
    return [f for n in os.listdir(d) if n.startswith('extra_mp3_') for f in walk(os.path.join(d, n))]


def targets(keep):
    """(代號, 名稱, 說明, 預設勾選, 檔案清單, 清完可移除空資料夾的位置)"""
    exist = lambda *ns: [p(n) for n in ns if os.path.isfile(p(n))]
    return [
        ('backup', '題庫備份', 'backup：合併或刪除前自動備份的 JSON', True, backups(keep), []),
        ('merged', '已合併的副檔', 'merged：內容已經合併進題庫的 JSON', True, flat(p('merged'), lambda n: n.lower().endswith('.json')), []),
        ('orphans', '孤兒音檔', 'audio-backup/orphans、orphan_pool：沒有詳解在用的 mp3', True,
         walk(p('audio-backup', 'orphans')) + walk(p('orphan_pool')) + exist('orphans-list.txt'), [p('audio-backup', 'orphans'), p('orphan_pool')]),
        ('extra', '移走的多餘音檔', 'backup/extra_mp3_…：工作台移過去的 mp3', True, extra_mp3(), [p('backup')]),
        ('report', '檢查與掃描報告', 'scan_output、project_summary.txt、code_deps_report.txt：需要時可重新產生', True,
         walk(p('scan_output')) + exist('project_summary.txt', 'code_deps_report.txt'), [p('scan_output')]),
        ('cache', 'Python 暫存', '__pycache__：會自動重新產生', True, walk(p('__pycache__')), [p('__pycache__')]),
        ('kokoro', 'Kokoro 試聽檔', 'kokoro-test：每個聲音的試聽 mp3', False, walk(p('kokoro-test')), [p('kokoro-test')]),
    ]


def size_of(fs):
    n = 0
    for f in fs:
        try:
            n += os.path.getsize(f)
        except OSError:
            pass
    return n


def fmt(n):
    return '%.1f GB' % (n / 1024 ** 3) if n >= 1024 ** 3 else '%.1f MB' % (n / 1024 ** 2) if n >= 1024 ** 2 else '%d KB' % ((n + 1023) // 1024)


def broken_mains():
    """刪備份前先確認題庫主檔讀得到；壞掉的時候備份是唯一的救援，不能刪。"""
    bad = []
    for n in MAINS:
        try:
            with open(p(n), encoding='utf-8-sig') as f:
                if not json.load(f):
                    bad.append(n + '（沒有內容）')
        except (OSError, ValueError) as ex:
            bad.append('%s（%s）' % (n, ex))
    return bad


def recycle(files):
    """移到資源回收筒；回傳沒有刪掉的檔案。"""
    if WIN:
        import ctypes
        from ctypes import wintypes as w

        class OP(ctypes.Structure):
            _fields_ = [('hwnd', w.HWND), ('wFunc', w.UINT), ('pFrom', ctypes.c_void_p), ('pTo', ctypes.c_void_p), ('fFlags', w.WORD),
                        ('fAnyOperationsAborted', w.BOOL), ('hNameMappings', ctypes.c_void_p), ('lpszProgressTitle', w.LPCWSTR)]
        fn = ctypes.windll.shell32.SHFileOperationW
        fn.argtypes, fn.restype = [ctypes.POINTER(OP)], ctypes.c_int
        for i in range(0, len(files), 200):
            buf = ctypes.create_unicode_buffer('\0'.join(files[i:i + 200]) + '\0')   # 結尾需要兩個 \0（create_unicode_buffer 會再補一個）
            op = OP()
            op.wFunc = 3                                    # FO_DELETE
            op.pFrom = ctypes.addressof(buf)
            op.fFlags = 0x40 | 0x10 | 0x400 | 0x4 | 0x4000  # 進回收筒、不逐一詢問、不跳錯誤視窗、不顯示進度；放不進回收筒時才警告
            fn(ctypes.byref(op))
    else:   # 非 Windows：直接刪除（確認視窗會寫明無法復原）
        for f in files:
            try:
                os.remove(f)
            except OSError:
                pass
    return [f for f in files if os.path.exists(f)]


def drop_empty(folders):
    """清完後移除空的子資料夾（rmdir 只刪得掉空資料夾）；最上層資料夾保留。"""
    for top in folders:
        if not os.path.isdir(top) or is_link(top):
            continue
        for d, _, _ in os.walk(top, topdown=False):
            if d != top:
                try:
                    os.rmdir(d)
                except OSError:
                    pass


def clean(rows):
    """rows＝要清的類別（targets 的項目）。回傳 (刪除數, 釋出大小, 刪不掉的檔案)。"""
    files = list(dict.fromkeys(f for r in rows for f in r[4]))
    sizes = {f: size_of([f]) for f in files}
    bad = recycle(files)
    drop_empty([d for r in rows for d in r[5]])
    left = set(bad)
    return len(files) - len(bad), sum(s for f, s in sizes.items() if f not in left), bad


def main():
    import tkinter as tk
    from tkinter import messagebox, ttk
    root = tk.Tk()
    root.title('清理備份與孤兒檔')
    root.resizable(False, False)
    if not os.path.isfile(p('daily.json')):
        root.withdraw()
        messagebox.showerror('位置不對', '這個程式要放在專案根目錄（和 daily.json 同一層）。')
        return
    frm = ttk.Frame(root, padding=18)
    frm.pack()
    ttk.Label(frm, text='勾選要清理的項目', font=(None, 13, 'bold')).grid(row=0, column=0, sticky='w')
    keep = tk.IntVar(value=1)
    st = {'rows': []}
    ui = {}
    for i, (k, name, note, on, _, _) in enumerate(targets(1)):
        v = tk.BooleanVar(value=on)
        ttk.Checkbutton(frm, text=name, variable=v, command=lambda: total()).grid(row=1 + i * 2, column=0, sticky='w', pady=(10, 0))
        num = ttk.Label(frm)
        num.grid(row=1 + i * 2, column=1, sticky='e', padx=(30, 0), pady=(10, 0))
        ttk.Label(frm, text=note, foreground='#666').grid(row=2 + i * 2, column=0, columnspan=2, sticky='w', padx=(22, 0))
        ui[k] = (v, num)
    kr = ttk.Frame(frm)
    kr.grid(row=40, column=0, columnspan=2, sticky='w', pady=(16, 0))
    ttk.Label(kr, text='題庫備份每種保留最新').pack(side='left')
    ttk.Spinbox(kr, from_=0, to=20, width=4, textvariable=keep, state='readonly', command=lambda: scan()).pack(side='left', padx=5)
    ttk.Label(kr, text='份（0＝全部刪除）').pack(side='left')
    tot = ttk.Label(frm, font=(None, 11, 'bold'))
    tot.grid(row=41, column=0, columnspan=2, sticky='w', pady=(14, 0))
    bt = ttk.Frame(frm)
    bt.grid(row=42, column=0, columnspan=2, sticky='e', pady=(14, 0))

    def chosen():
        return [r for r in st['rows'] if ui[r[0]][0].get() and r[4]]

    def total():
        fs = [f for r in chosen() for f in r[4]]
        tot.config(text='共 %d 個檔案，%s' % (len(fs), fmt(size_of(fs))) if fs else '沒有需要清理的檔案')
        go_b.config(state='normal' if fs else 'disabled')

    def scan():
        st['rows'] = targets(keep.get())
        for r in st['rows']:
            ui[r[0]][1].config(text='%d 個，%s' % (len(r[4]), fmt(size_of(r[4]))) if r[4] else '沒有檔案')
        total()

    def go():
        scan()   # 以按下當時的檔案為準
        rows = chosen()
        if not rows:
            return
        if any(r[0] == 'backup' for r in rows):
            bad = broken_mains()
            if bad:
                messagebox.showerror('先不要刪備份', '題庫主檔有問題，備份可能還用得到，這次沒有刪除任何檔案：\n\n' + '\n'.join(bad), parent=root)
                return
        fs = [f for r in rows for f in r[4]]
        msg = '\n'.join('・%s：%d 個，%s' % (r[1], len(r[4]), fmt(size_of(r[4]))) for r in rows)
        if not messagebox.askyesno('確認清理', '要刪除這 %d 個檔案（%s）嗎？\n\n%s\n\n%s' % (
                len(fs), fmt(size_of(fs)), msg, '檔案會移到資源回收筒，可以還原。' if WIN else '這台不是 Windows，會直接刪除，無法復原。'), parent=root):
            return
        go_b.config(state='disabled')
        tot.config(text='清理中…')
        root.update()
        n, size, bad = clean(rows)
        scan()
        messagebox.showinfo('清理完成', '已刪除 %d 個檔案，共 %s。' % (n, fmt(size)) + (
            '\n要真正空出硬碟空間，請再清空資源回收筒。' if WIN and n else '') + (
            '\n\n有 %d 個沒有刪除（可能正在使用中）：\n%s' % (len(bad), '\n'.join(os.path.relpath(f, BASE) for f in bad[:10])) if bad else ''), parent=root)

    go_b = ttk.Button(bt, text='一鍵清理', command=go)
    go_b.pack(side='right')
    ttk.Button(bt, text='重新掃描', command=scan).pack(side='right', padx=8)
    scan()
    root.mainloop()


if __name__ == '__main__':
    try:
        main()
    except Exception:
        traceback.print_exc()
        input('\n發生錯誤，請把上面的訊息截圖給 AI。按 Enter 關閉…')
        sys.exit(1)
