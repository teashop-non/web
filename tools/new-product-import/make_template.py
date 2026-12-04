#!/usr/bin/env python3
"""產生新品填表範本 (空白範本 + 範例)。用法：python3 make_template.py <輸出資料夾>"""
import re
import sys
from pathlib import Path

import openpyxl
from openpyxl.comments import Comment
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

sys.path.insert(0, str(Path(__file__).parent))
import excel_to_sql as X  # noqa: E402

ROWS = 300
REQ_FILL = PatternFill("solid", fgColor="F4CCA8")
OPT_FILL = PatternFill("solid", fgColor="E8EBD9")
SWEET_FILL = PatternFill("solid", fgColor="DCE7F2")
SLOT_FILL = PatternFill("solid", fgColor="F6E7B8")
HEAD_FONT = Font(bold=True, color="333333")
THIN = Side(style="thin", color="BBBBBB")
WRAP = Alignment(wrap_text=True, vertical="top")

WIDTH = {"研發編號": 18, "品名": 18, "系列": 14, "作法": 46, "萃茶說明": 34, "加料說明": 26, "製作注意事項": 28,
         "銷售話術": 30, "英文銷售話術": 30, "風味": 18, "口感": 18, "視覺": 18, "原料": 16, "備註": 24,
         "上市區域": 18, "區域調整": 16, "原料名稱": 18, "保存方式": 24, "劑量表寫法": 16, "原料庫名稱": 20,
         "檔期名稱": 16, "上市門市": 18}
TEXT_COLS = {"研發編號", "原料編號"}
WRAP_COLS = {"作法", "萃茶說明", "製作注意事項", "銷售話術", "英文銷售話術", "風味", "口感", "視覺", "備註", "加料說明"}


def lists_sheet(wb, brand):
    B = X.BRANDS[brand]
    ws = wb.create_sheet(X.SHEET_LISTS)
    ws["A1"], ws["B1"], ws["C1"] = "品牌代碼", brand, "← 程式用這格判斷品牌，請不要改"
    ws["A1"].font = HEAD_FONT
    cols = {
        "分區": [n for n, _ in B["sections"]],
        "上市區域": [f"{n} ({c})" for n, c in B["markets"]],
        "狀態": list(X.STATUS),
        "冰熱": ["冰", "熱", "不分"],
        "杯型": B["cups"],
        "單位": X.UNIT_CHOICES,
        "類型": list(X.KINDS),
        "是否": ["是", "否"],
        "分類": X.CATEGORIES,
        "原料狀態": X.ING_STATUS,
    }
    ranges = {}
    for i, (title, vals) in enumerate(cols.items()):
        col = get_column_letter(i + 1)
        ws[f"{col}3"] = title
        ws[f"{col}3"].font = HEAD_FONT
        for r, v in enumerate(vals, start=4):
            ws[f"{col}{r}"] = v
        ws.column_dimensions[col].width = 16
        ranges[title] = f"{X.SHEET_LISTS}!${col}$4:${col}${3 + len(vals)}"
    ws.sheet_state = "visible"
    return ranges


def data_sheet(wb, title, cols, dropdowns, ranges, rows=(), sweet=None, tab_color=None, slots=None):
    """cols: [(key, 表頭, 必填, 說明)]；sweet: 插在「糖單位」後面的甜度欄；slots: 插在「茶葉(g)」後面的原料欄"""
    ws = wb.create_sheet(title)
    if tab_color:
        ws.sheet_properties.tabColor = tab_color
    heads = []
    for k, h, req, hint in cols:
        heads.append((h, req, hint, False))
        if sweet and k == "sugar_unit":
            heads += sweet
        if slots and k == "tea_g":
            heads += slots
    for i, (h, req, hint, is_sweet) in enumerate(heads, start=1):
        c = ws.cell(row=1, column=i, value=h + (" *" if req else ""))
        c.font = HEAD_FONT
        c.fill = {True: SWEET_FILL, "slot": SLOT_FILL}.get(is_sweet) or (REQ_FILL if req else OPT_FILL)
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        c.border = Border(bottom=THIN)
        if hint:
            c.comment = Comment(hint, "範本")
            c.comment.width, c.comment.height = 260, 110
        col = get_column_letter(i)
        ws.column_dimensions[col].width = WIDTH.get(h, {True: 11, "slot": 14 if h.startswith("原料") else 9}.get(is_sweet, 12))
        slot_dd = re.sub(r"\d+$", "", h) if is_sweet == "slot" else None
        if slot_dd == "單位":
            dropdowns = {**dropdowns, h: "單位"}
        if h in dropdowns:
            dv = DataValidation(type="list", formula1=f"={ranges[dropdowns[h]]}", allow_blank=True,
                                showErrorMessage=h not in ("系列", "原料", "糖", "茶葉"))
            dv.error, dv.errorTitle = "請從下拉選單選", h
            ws.add_data_validation(dv)
            dv.add(f"{col}2:{col}{ROWS}")
        if h in TEXT_COLS or h.endswith("按鍵"):
            for r in range(2, ROWS + 1):
                ws.cell(row=r, column=i).number_format = "@"
        if h in WRAP_COLS:
            for r in range(2, ROWS + 1):
                ws.cell(row=r, column=i).alignment = WRAP
        if h in ("上市日", "下架日"):
            for r in range(2, ROWS + 1):
                ws.cell(row=r, column=i).number_format = "yyyy/m/d"
    ws.row_dimensions[1].height = 34
    ws.freeze_panes = "C2" if heads[0][0] == "研發編號" else "B2"
    names = [h for h, *_ in heads]
    for r, row in enumerate(rows, start=2):
        for h, v in row.items():
            ws.cell(row=r, column=names.index(h) + 1, value=v)
    return ws


def guide_sheet(wb, brand):
    B = X.BRANDS[brand]
    ws = wb.active
    ws.title = "說明"
    ws.sheet_properties.tabColor = "888888"
    ws.column_dimensions["A"].width = 4
    ws.column_dimensions["B"].width = 110
    lines = [
        (f"{B['name']} 新品填表範本", Font(bold=True, size=16)),
        ("填完存檔 → 到網站右上角「⇪ 上傳 Excel」上傳 → 確認內容後按「確認匯入」→ 網站自動顯示。", None),
        ("", None),
        ("要填的分頁 (由左到右)", Font(bold=True, size=12)),
        (f"1. {X.SHEET_DRINKS}：一個品項一列。研發編號、品名、分區、系列是基本必填；系列網站上沒有會自動新增。", None),
        (f"2. {X.SHEET_RECIPES}：一杯一列 (同一個品項冰、熱作法不同就填兩列)。一列裡面依序填茶葉、"
         "這杯用到的原料 (原料1、份量1、單位1、原料2…，黃色表頭)、糖和每個甜度的糖量 (藍色表頭)、萃茶說明、作法。", None),
        (f"3. {X.SHEET_LAUNCHES} (選填)：上市日 / 下架日 / 售價。區域也會加到系列的上市區域。", None),
        (f"4. {X.SHEET_NEW_ING} (選填)：劑量表用到、原料庫還沒有的原料。", None),
        (f"5. {X.SHEET_ALIAS} (選填)：平常寫「鮮奶」、原料庫叫「A2β酪蛋白鮮乳」這種，對應一次之後就能照習慣寫。", None),
        ("", None),
        ("填寫規則", Font(bold=True, size=12)),
        ("・橘色表頭 = 必填；綠色 = 選填；滑鼠移到表頭可以看說明。表頭文字不要改，欄位順序可以調。", None),
        ("・分頁之間用「研發編號」對應；還沒有編號的品項可以只填品名 (品名不能重複)。", None),
        ("・份量可以寫 34 或 150ml；單位空白 = g。「加滿」這類文字也可以，會存成那個原料的備註。糖量只填數字。", None),
        ("・原料超過 8 個：在表頭後面自己加「原料9、份量9、單位9」即可。", None),
        ("・區域劑量不同 (例如新民權、北美)：劑量表多加一列並選「區域調整」，只要填不一樣的欄位，空白的沿用標準版。", None),
        ("・加料版：填「加料說明」、每個甜度的「加料糖量」和原料的「加料份量」。", None),
        ("・喫茶小舖用果糖機的品項，甜度填「按鍵」(例如 0.7+0.2)，照機器寫法、不用換算。", None),
        ("", None),
        ("重複匯入", Font(bold=True, size=12)),
        ("・同研發編號的品項會更新，劑量表覆寫同杯型 / 冰熱 / 區域的現行版。Excel 空白的品項欄位不會蓋掉網站上已經填的內容。", None),
        ("・填錯或原料庫找不到的原料，上傳時會一次全部列出來，整份都不會寫進去，修好 Excel 再上傳一次就好。", None),
        ("", None),
        (f"「{X.SHEET_LISTS}」分頁是下拉選單的選項，網站上新增分區或區域時要在這裡也加上。", Font(color="888888")),
    ]
    for i, (t, f) in enumerate(lines, start=1):
        c = ws.cell(row=i + 1, column=2, value=t)
        c.alignment = Alignment(wrap_text=True, vertical="top")
        if f:
            c.font = f


def build(brand, rows=None):
    rows = rows or {}
    B = X.BRANDS[brand]
    wb = openpyxl.Workbook()
    guide_sheet(wb, brand)
    ranges = lists_sheet(wb, brand)

    sweet = []
    for lv in B["levels"]:
        for kind in B["sweet_cols"]:
            sweet.append((f"{lv}{kind}", False, X.SWEET_HINT[kind], True))

    data_sheet(wb, X.SHEET_DRINKS, X.DRINK_COLS, {"分區": "分區", "狀態": "狀態"}, ranges,
               rows.get(X.SHEET_DRINKS, ()), tab_color="C0504D")
    slot_kinds = ["原料", "份量", "單位"] + (["加料份量"] if "加料糖量" in B["sweet_cols"] else [])
    slots = [(f"{k}{n}", False, X.SLOT_HINT[k] if n == 1 else None, "slot")
             for n in range(1, X.SLOTS + 1) for k in slot_kinds]
    data_sheet(wb, X.SHEET_RECIPES, X.RECIPE_COLS,
               {"杯型": "杯型", "冰熱": "冰熱", "區域調整": "上市區域", "糖單位": "單位"}, ranges,
               rows.get(X.SHEET_RECIPES, ()), sweet=sweet, tab_color="4F81BD", slots=slots)
    data_sheet(wb, X.SHEET_LAUNCHES, X.LAUNCH_COLS, {"上市區域": "上市區域", "類型": "類型"}, ranges,
               rows.get(X.SHEET_LAUNCHES, ()))
    data_sheet(wb, X.SHEET_NEW_ING, X.NEW_ING_COLS,
               {"分類": "分類", "預設單位": "單位", "門店半成品": "是否", "兩品牌共用": "是否", "原料狀態": "原料狀態"},
               ranges, rows.get(X.SHEET_NEW_ING, ()))
    alias_rows = rows.get(X.SHEET_ALIAS) or [{"劑量表寫法": a, "原料庫名稱": b} for a, b in B["aliases"]]
    data_sheet(wb, X.SHEET_ALIAS, X.ALIAS_COLS, {}, ranges, alias_rows)
    wb.move_sheet(X.SHEET_LISTS, offset=len(wb.sheetnames))
    return wb


# ---------------------------------------------------------------------------
# 範例：網站上已經有的品項 (重複匯入只會覆寫成一樣的內容)
SANQIAN_EXAMPLE = {
    X.SHEET_DRINKS: [
        {"研發編號": "RD-260901-B-0002", "品名": "凝蜜韻紅厚奶", "分區": "三千共用", "系列": "凝蜜韻紅茶", "OKR年度": 2026,
         "製作注意事項": "加料秤 125g：茶金碎粿"},
        {"研發編號": "RD-260901-B-0005", "品名": "青檸蜜韻紅茶", "分區": "三千共用", "系列": "凝蜜韻紅茶", "OKR年度": 2026},
    ],
    X.SHEET_RECIPES: [
        {"研發編號": "RD-260901-B-0002", "品名": "凝蜜韻紅厚奶", "冰熱": "冰", "茶葉": "蜜韻紅茶", "茶葉(g)": 12, "原料1": "奶精", "份量1": 34, "加料份量1": 28,
         "萃茶說明": "萃茶鍵：鳳眉\n萃茶機按法：茶種+厚奶+(正/少/去冰)+(不加料/加料)\n茶冰量參考：厚奶、厚奶加料",
         "完美糖量": 8, "完美加料糖量": 6, "輕盈糖量": 6, "輕盈加料糖量": 4, "加料說明": "加料秤 125g：茶金碎粿",
         "作法": "1.秤茶葉→按萃茶鍵。\n2.雪克杯→奶精→茶→上蓋→第一次上攪→糖→冰塊→上蓋→第二次上攪→裝杯。\n#去冰作法相同，不須濾冰。"},
        {"研發編號": "RD-260901-B-0002", "品名": "凝蜜韻紅厚奶", "冰熱": "熱", "茶葉": "蜜韻紅茶", "茶葉(g)": 12, "原料1": "奶精", "份量1": 40, "加料份量1": 34,
         "萃茶說明": "萃茶鍵：鳳眉\n萃茶機按法：茶種+厚奶+熱+(不加料/加料)",
         "完美糖量": 8, "完美加料糖量": 6, "輕盈糖量": 6, "輕盈加料糖量": 4, "加料說明": "加料秤 125g：茶金碎粿",
         "作法": "1.秤茶葉→按萃茶鍵。\n2.熱杯（製作於杯內）→糖→奶精→茶→攪勻。"},
        {"研發編號": "RD-260901-B-0005", "品名": "青檸蜜韻紅茶", "冰熱": "冰", "茶葉": "蜜韻紅茶", "茶葉(g)": 6, "原料1": "檸檬汁", "份量1": 10, "加料份量1": 8,
         "萃茶說明": "萃茶鍵：鳳眉\n萃茶機按法：茶種+純蜜+(正常/少冰/去冰)+(不加料/加料)\n茶冰量參考：調味茶、調味茶加料。",
         "糖": "蜂蜜水", "完美糖量": 65, "完美加料糖量": 50, "輕盈糖量": 50, "輕盈加料糖量": 40,
         "加料說明": "加料秤 125g：珍珠 / 椰果 / 纖果 / 仙草凍 / 芋圓 / 黑糖粉粿",
         "作法": "1.秤茶葉→按萃茶鍵。\n2.雪克杯→蜂蜜水→檸檬汁→冰塊→倒入萃茶→上蓋→手搖→裝杯。\n\n#製作去冰時須將冰塊濾掉。\n#不加料去冰蜂蜜水加5g。\n\n甜度用蜂蜜水"},
    ],
}

XIAOPU_EXAMPLE = {
    X.SHEET_DRINKS: [
        {"研發編號": "RD-261127-A-0004", "品名": "蘋果青茶", "分區": "喫茶小舖", "系列": "蘋果青", "OKR年度": 2027},
        {"研發編號": "RD-261127-A-0005", "品名": "蜂蜜蘋果青", "分區": "喫茶小舖", "系列": "蘋果青", "OKR年度": 2027},
    ],
    X.SHEET_RECIPES: [
        {"研發編號": "RD-261127-A-0004", "品名": "蘋果青茶", "杯型": "L", "冰熱": "冰", "茶葉": "文山青茶（4號）",
         "原料1": "蘋果醬", "份量1": 40, "原料2": "蘋果丁", "份量2": 50,
         "全糖按鍵": "0.7+0.2", "7分按鍵": "0.7", "5分按鍵": "0.5", "3分按鍵": "0.3", "1分按鍵": "0.1",
         "作法": "攪拌杯：下果漿→果丁→下糖→下冰→下茶→攪拌\n冰線：L杯"},
        {"研發編號": "RD-261127-A-0004", "品名": "蘋果青茶", "杯型": "L", "冰熱": "冰", "區域調整": "直營店 (TW-DIRECT)",
         "茶葉": "文山青茶（4號）",
         "全糖按鍵": "1-1+", "7分按鍵": "1-1", "5分按鍵": "1-2", "3分按鍵": "1-3", "1分按鍵": "1-4",
         "作法": "攪拌杯：下果漿→果丁→下糖→下冰→下茶→攪拌\n冰線：L杯"},
        {"研發編號": "RD-261127-A-0005", "品名": "蜂蜜蘋果青", "杯型": "L", "冰熱": "冰", "茶葉": "文山青茶（4號）",
         "原料1": "蘋果醬", "份量1": 30, "原料2": "蘋果丁", "份量2": 50,
         "糖": "蜂蜜", "糖單位": "ml", "全糖糖量": 70, "7分糖量": 60, "5分糖量": 50, "3分糖量": 40,
         "作法": "攪拌杯：下蜂蜜→下果漿→果丁→下冰→下茶→攪拌→倒入杯→封杯\n冰線：L杯\n\n甜度用蜂蜜 (ml)；原表 1分糖為 x (不提供)"},
    ],
}

if __name__ == "__main__":
    out = Path(sys.argv[1] if len(sys.argv) > 1 else ".")
    out.mkdir(parents=True, exist_ok=True)
    for brand, ex in (("sanqian", SANQIAN_EXAMPLE), ("xiaopu", XIAOPU_EXAMPLE)):
        name = X.BRANDS[brand]["name"]
        build(brand).save(out / f"新品填表範本_{name}.xlsx")
        build(brand, ex).save(out / f"範例_{name}.xlsx")
    print("ok", out)
