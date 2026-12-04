#!/usr/bin/env python3
"""新品填表 Excel → Supabase 匯入 SQL

用法：
    python3 excel_to_sql.py 填好的範本.xlsx            # 產生 填好的範本.sql (放在 Excel 旁邊)
    python3 excel_to_sql.py 填好的範本.xlsx 輸出.sql

只需要 openpyxl (pip install openpyxl)。
程式會先檢查 Excel，有錯就列出「哪個分頁、第幾列、哪一欄」並且不產生 SQL。
產生的 SQL 整段是一個交易，貼到 Supabase SQL Editor 執行；原料庫找不到的原料會一次全部列出來，什麼都不會寫進去。
可以重複執行：同研發編號的品項會更新；劑量表覆寫同杯型 / 冰熱 / 區域的現行版。
"""
import datetime as dt
import json
import re
import sys
from pathlib import Path

try:
    import openpyxl
except ImportError:  # pragma: no cover
    sys.exit("需要先安裝 openpyxl：pip install openpyxl")

# ---------------------------------------------------------------------------
# 欄位定義 (範本產生程式 make_template.py 也用這份)
# (key, 表頭, 必填, 說明)
# ---------------------------------------------------------------------------
SHEET_DRINKS = "品項基本資料"
SHEET_RECIPES = "劑量表"
SHEET_ITEMS = "原料配方"
SHEET_LAUNCHES = "上市區域"
SHEET_NEW_ING = "新原料"
SHEET_ALIAS = "原料對照"
SHEET_LISTS = "清單"

DRINK_COLS = [
    ("code", "研發編號", False, "例如 RD-261201-B-0001。有編號就用編號對應網站上的品項；還沒有編號可以先空白，用品名對應。"),
    ("name", "品名", True, "網站上顯示的品項名稱。"),
    ("name_en", "英文名", False, None),
    ("section", "分區", True, "從下拉選單選。"),
    ("series", "系列", True, "網站上已有的系列名稱；沒有的話會自動新增這個系列。"),
    ("okr_year", "OKR年度", False, "新系列才會用到，例如 2027。"),
    ("status", "狀態", False, "空白 = 研發中。"),
    ("flavor", "風味", False, None),
    ("mouthfeel", "口感", False, None),
    ("visual", "視覺", False, None),
    ("prep_notes", "製作注意事項", False, "品項個別的製作注意事項，例如「固定冰量」。"),
    ("pitch", "銷售話術", False, "30 秒銷售話術。"),
    ("pitch_en", "英文銷售話術", False, None),
]

RECIPE_COLS = [
    ("code", "研發編號", False, "研發編號或品名擇一填，要和「品項基本資料」一樣。"),
    ("name", "品名", False, None),
    ("cup", "杯型", False, "吃茶三千空白 = 標準杯；喫茶小舖填 M 或 L。"),
    ("temp", "冰熱", True, "冰 / 熱 / 不分。冰、熱作法不同就各填一列。"),
    ("market", "區域調整", False, "空白 = 標準版。某個區域劑量不一樣時，另外加一列並選區域 (原料沒列就沿用標準版)。"),
    ("cup_ml", "杯量(ml)", False, "和品牌標準杯量不同時才填，例如北美 270cc 版填 270。"),
    ("tea", "茶葉", False, "原料庫裡的茶葉名稱。"),
    ("tea_g", "茶葉(g)", False, None),
    ("sugar", "糖", False, "空白 = 果糖。用蜂蜜水、蜂蜜等就填原料名稱。"),
    ("sugar_unit", "糖單位", False, "空白 = g。"),
    # 甜度欄位 (每個甜度一組) 由品牌設定產生，見 BRANDS[...]["sweet_cols"]
    ("topping_note", "加料說明", False, "例如「加料秤 125g：珍珠 / 椰果」。有加料版才填。"),
    ("brew", "萃茶說明", False, "萃茶鍵 / 萃茶機按法 / 茶冰量參考，一行一項 (Alt+Enter 換行)。"),
    ("notes", "作法", False, "製作步驟，照原本劑量表的寫法貼上即可，一行一步 (Alt+Enter 換行)。"),
]
SLOTS = 8  # 劑量表同一列最多幾個原料 (範本欄數；程式讀到幾組就收幾組)
SLOT_HINT = {
    "原料": "原料庫名稱；用平常的寫法 (例如「鮮奶」) 也可以，在「原料對照」分頁對應一次就好。",
    "份量": "數字，例如 34 或 150ml。「加滿」這類文字也可以，會存成備註。",
    "單位": "空白 = 份量後面寫的單位，都沒寫就是 g。",
    "加料份量": "加料版份量；加料時份量不同才填。",
}
SLOT_RE = re.compile(r"^(原料|份量|單位|加料版?份量)(\d+)$")

ITEM_COLS = [
    ("code", "研發編號", False, "研發編號或品名擇一填。"),
    ("name", "品名", False, None),
    ("cup", "杯型", False, "空白 = 這個品項所有杯型都用這一列。"),
    ("temp", "冰熱", False, "空白 = 冰熱都用這一列 (冰、熱份量不同時才分開填)。"),
    ("market", "區域調整", False, "空白 = 標準版。"),
    ("ing", "原料", True, "原料庫名稱；用平常的寫法 (例如「鮮奶」) 也可以，在「原料對照」分頁對應一次就好。"),
    ("amount", "份量", False, "數字。沒有固定份量 (例如「加滿」) 就空白，寫在備註。"),
    ("t_amount", "加料版份量", False, "加料時份量不同才填。"),
    ("unit", "單位", True, "從下拉選單選。"),
    ("step", "步驟", False, "加入順序，例如「搖杯前」。"),
    ("main", "主要原料", False, "空白 = 是 (冰塊、熱水、RO水 除外)。填「否」就不會列在主要原物料。"),
    ("note", "備註", False, None),
]

LAUNCH_COLS = [
    ("code", "研發編號", False, "研發編號或品名擇一填。"),
    ("name", "品名", False, None),
    ("market", "上市區域", True, "從下拉選單選。同時也會把這個區域加到系列的上市區域。"),
    ("kind", "類型", False, "空白 = 上市。亞太先出口再上市就各填一列。"),
    ("start", "上市日", False, "日期，例如 2027/1/20。還沒定可以空白。"),
    ("end", "下架日", False, "空白 = 常態 / 未定。"),
    ("campaign", "檔期名稱", False, None),
    ("price", "售價", False, None),
    ("currency", "幣別", False, "空白 = 台灣 TWD，其他區域請填 USD、SGD…"),
    ("stores", "上市門市", False, None),
    ("note", "備註", False, None),
]

NEW_ING_COLS = [
    ("name", "原料名稱", True, "原料庫還沒有的原料。原料庫已經有同名的就不會動它。"),
    ("category", "分類", True, "從下拉選單選。"),
    ("unit", "預設單位", False, None),
    ("is_prep", "門店半成品", False, "是 / 否。門店自己做的 (例如慕思、芋泥) 填「是」。"),
    ("shared", "兩品牌共用", False, "是 / 否。空白 = 只給這個品牌。"),
    ("ing_code", "原料編號", False, "還沒有編號可以空白，之後在網站原料庫補。"),
    ("status", "原料狀態", False, "空白 = 研發候選。"),
    ("storage", "保存方式", False, None),
]

ALIAS_COLS = [
    ("from", "劑量表寫法", True, "劑量表上平常的寫法，例如「鮮奶」。"),
    ("to", "原料庫名稱", True, "原料庫裡的正式名稱，例如「A2β酪蛋白鮮乳」。"),
]

STATUS = {"草稿": "draft", "研發中": "developing", "待上市": "ready", "已上市": "live", "已下架": "archived"}
TEMPS = {"冰": "ice", "熱": "hot", "不分": "any", "冰熱": "any"}
CUPS = {"標準杯": "STD", "STD": "STD", "M": "M", "L": "L", "M杯": "M", "L杯": "L"}
KINDS = {"上市": "launch", "出口": "export"}
UNITS = {
    "g": "g", "克": "g", "ml": "ml", "cc": "ml", "毫升": "ml", "oz": "oz", "顆": "pcs", "pcs": "pcs",
    "片": "slice", "slice": "slice", "匙": "scoop", "scoop": "scoop", "壓": "pump", "pump": "pump",
    "杯": "cup", "cup": "cup", "份": "portion", "portion": "portion", "%": "pct", "pct": "pct",
}
UNIT_CHOICES = ["g", "ml", "oz", "顆", "片", "匙", "壓", "杯", "份", "%"]
ING_STATUS = ["研發候選", "正式物料", "待確認"]
CATEGORIES = ["茶葉", "茶湯", "乳製品", "糖 / 糖漿", "水果 / 果醬", "配料", "粉類", "冰 / 水", "其他"]
NOT_MAIN = {"冰塊", "熱水", "RO水", "冰水", "水"}
YES = {"是", "y", "yes", "v", "o", "true", "1", "✓", "Y", "V", "O"}
NO = {"否", "n", "no", "x", "false", "0", "N", "X"}

# 品牌設定：分區 / 上市區域 / 甜度 (照網站 2026-12-03 的資料；網站上新增分區或區域時，這裡也要加)
BRANDS = {
    "sanqian": {
        "name": "吃茶三千",
        "cups": ["標準杯"],
        "sections": [("三千共用", "shared"), ("北美三千", "na"), ("亞太三千", "apac"), ("台灣三千", "tw")],
        "markets": [
            ("台灣 (區塊)", "TW"), ("台灣", "TW-ALL"),
            ("北美 (區塊)", "NA"), ("美國", "US"), ("加拿大", "CA"),
            ("亞太 (區塊)", "APAC"), ("新加坡", "SG"), ("香港", "HK"), ("泰國", "TH"),
            ("東南亞", "SEA"), ("馬來西亞", "MY"), ("菲律賓", "PH"), ("印尼", "ID"),
            ("其他", "APAC-OTHER"), ("澳洲", "AU"), ("俄羅斯", "RU"), ("澳門", "MO"),
            ("阿拉伯聯合大公國", "AE"), ("中國", "CN"),
        ],
        "levels": ["完美", "輕盈"],
        "sweet_cols": ["糖量", "加料糖量"],
        "aliases": [
            ("鮮奶", "A2β酪蛋白鮮乳"), ("牛奶", "A2β酪蛋白鮮乳"), ("奶精", "皇家厚奶"), ("粉粿", "茶金粉粿"),
            ("珍珠", "國王珍珠"), ("纖果", "纖玉菓子"), ("黑糖", "古法黑糖"), ("蜂蜜水", "蜜香百花"),
            ("迷迭香", "迷迭香草"),
        ],
    },
    "xiaopu": {
        "name": "喫茶小舖",
        "cups": ["M", "L"],
        "sections": [("喫茶小舖", "main")],
        "markets": [("直營店", "TW-DIRECT"), ("加盟店", "TW-FRANCHISE")],
        "levels": ["全糖", "7分", "5分", "3分", "1分"],
        "sweet_cols": ["按鍵", "糖量"],
        "aliases": [],
    },
}
SWEET_HINT = {
    "糖量": "這個甜度的糖量 (數字)。不加糖填 0；空白 = 不提供這個甜度。",
    "加料糖量": "加料版的糖量；空白 = 跟不加料一樣。",
    "按鍵": "果糖機按鍵，照機器上的寫法，例如 0.7+0.2、1-1+。不用換算成重量。",
}
SWEET_RE = re.compile(r"^(.+?)(加料版?糖量|糖量|按鍵)$")


# ---------------------------------------------------------------------------
class Errors(list):
    def add(self, sheet, row, col, msg):
        where = f"「{sheet}」第 {row} 列" + (f"「{col}」" if col else "")
        self.append(f"{where}：{msg}")


def norm_header(v):
    return re.sub(r"[\s*＊]", "", str(v or "")).replace("（", "(").replace("）", ")")


def text(v):
    if v is None:
        return None
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    if isinstance(v, (dt.datetime, dt.date)):
        return v.strftime("%Y-%m-%d")
    s = str(v).replace("\r\n", "\n").replace("\r", "\n").replace("　", " ").strip()
    return s or None


def read_sheet(wb, title, cols, errors, dynamic=None):
    """回傳 [(列號, {key: 值})]；dynamic(header) → key 或 None 用來接甜度欄"""
    if title not in wb.sheetnames:
        return []
    ws = wb[title]
    by_header = {norm_header(h): k for k, h, *_ in cols}
    keys = {}
    for c in ws[1]:
        h = norm_header(c.value)
        if not h:
            continue
        if h in by_header:
            keys[c.column] = by_header[h]
        elif dynamic and dynamic(h):
            keys[c.column] = dynamic(h)
    rows = []
    for r in ws.iter_rows(min_row=2):
        vals = {}
        for c in r:
            k = keys.get(c.column)
            if k is not None and c.value is not None:
                vals[k] = c.value
        if any(text(v) for v in vals.values()):
            rows.append((r[0].row, vals))
    for k, h, req, _ in cols:
        if req and k not in keys.values() and rows:
            errors.add(title, 1, h, "找不到這一欄 (表頭名稱不要改)")
    return rows


def number(v, sheet, row, col, errors):
    if v is None or text(v) is None:
        return None
    if isinstance(v, (int, float)):
        return float(v)
    m = re.fullmatch(r"\s*([\d.]+)\s*(g|ml|cc|克|毫升|oz)?\s*", str(v))
    if not m:
        errors.add(sheet, row, col, f"「{v}」不是數字 (文字說明請寫到備註)")
        return None
    return float(m.group(1))


def pick(v, table, sheet, row, col, errors, default=None):
    t = text(v)
    if t is None:
        return default
    if t in table:
        return table[t]
    low = {k.lower(): x for k, x in table.items()}
    if t.lower() in low:
        return low[t.lower()]
    errors.add(sheet, row, col, f"「{t}」不在選項裡 ({' / '.join(dict.fromkeys(table))})")
    return default


def yesno(v, sheet, row, col, errors, default):
    t = text(v)
    if t is None:
        return default
    if t in YES or t.lower() in YES:
        return True
    if t in NO or t.lower() in NO:
        return False
    errors.add(sheet, row, col, f"請填「是」或「否」，現在是「{t}」")
    return default


def date(v, sheet, row, col, errors):
    if v is None or text(v) is None:
        return None
    if isinstance(v, (dt.datetime, dt.date)):
        return v.strftime("%Y-%m-%d")
    m = re.fullmatch(r"\s*(\d{4})[/.\-年](\d{1,2})[/.\-月](\d{1,2})日?\s*", str(v))
    if not m:
        errors.add(sheet, row, col, f"「{v}」不是日期，請寫成 2027/1/20")
        return None
    try:
        return dt.date(*map(int, m.groups())).isoformat()
    except ValueError:
        errors.add(sheet, row, col, f"「{v}」不是正確的日期")
        return None


def amount_with_unit(v):
    """份量格：34、150ml、加滿 都可以；不是數字的整段當備註 → (量, 單位, 備註)"""
    t = text(v)
    if t is None:
        return None, None, None
    if isinstance(v, (int, float)):
        return float(v), None, None
    m = re.fullmatch(r"([\d.]+)\s*(g|ml|cc|克|毫升|oz|顆|片|匙|壓|杯|份|%)?", t, re.I)
    if m:
        try:
            return float(m.group(1)), (UNITS.get(m.group(2).lower()) or UNITS.get(m.group(2))) if m.group(2) else None, None
        except ValueError:
            pass
    return None, None, t


def market_code(v, brand, sheet, row, col, errors):
    t = text(v)
    if t is None:
        return None
    m = re.search(r"\(([A-Z0-9_-]+)\)\s*$", t)
    if m:
        return m.group(1)
    names = {}
    for n, c in BRANDS[brand]["markets"]:
        names.setdefault(n, c)
        names.setdefault(c, c)
    if t in names:
        return names[t]
    if re.fullmatch(r"[A-Z0-9_-]+", t):
        return t  # 網站上新加的區域代碼，SQL 會再檢查
    errors.add(sheet, row, col, f"找不到上市區域「{t}」，請從下拉選單選")
    return None


# ---------------------------------------------------------------------------
def parse(path):
    wb = openpyxl.load_workbook(path, data_only=True)
    errors = Errors()
    warnings = []

    brand = None
    if SHEET_LISTS in wb.sheetnames:
        brand = text(wb[SHEET_LISTS]["B1"].value)
    if brand not in BRANDS:
        sys.exit(f"讀不到品牌：「{SHEET_LISTS}」分頁的 B1 要是 sanqian 或 xiaopu (請用範本檔填寫)")
    B = BRANDS[brand]
    sections = dict(B["sections"])
    sections.update({slug: slug for _, slug in B["sections"]})

    # 原料對照
    alias = {}
    for row, v in read_sheet(wb, SHEET_ALIAS, ALIAS_COLS, errors):
        f, t = text(v.get("from")), text(v.get("to"))
        if not f or not t:
            errors.add(SHEET_ALIAS, row, None, "兩欄都要填")
            continue
        alias[f] = t
    A = lambda n: alias.get(n, n) if n else n

    # 品項
    drinks, by_code, by_name = [], {}, {}
    for row, v in read_sheet(wb, SHEET_DRINKS, DRINK_COLS, errors):
        S = SHEET_DRINKS
        d = {k: text(v.get(k)) for k, *_ in DRINK_COLS}
        d["row"] = row
        for k, h, req, _ in DRINK_COLS:
            if req and not d[k]:
                errors.add(S, row, h, "必填")
        d["section"] = pick(d["section"], sections, S, row, "分區", errors) if d["section"] else None
        d["status_given"] = bool(d["status"])
        d["status"] = pick(d["status"], STATUS, S, row, "狀態", errors, "developing")
        y = number(v.get("okr_year"), S, row, "OKR年度", errors)
        d["okr_year"] = int(y) if y else None
        if d["okr_year"] and not 2020 <= d["okr_year"] <= 2100:
            errors.add(S, row, "OKR年度", "要是 2020 ~ 2100 的年份")
        if d["code"]:
            if d["code"] in by_code:
                errors.add(S, row, "研發編號", f"和第 {by_code[d['code']]['row']} 列重複")
            by_code[d["code"]] = d
        if d["name"]:
            if d["name"] in by_name:
                warnings.append(f"「{S}」第 {row} 列：品名「{d['name']}」和第 {by_name[d['name']]['row']} 列一樣，其他分頁請用研發編號對應")
                by_name[d["name"]] = None
            else:
                by_name[d["name"]] = d
        d["recipes"] = []
        d["launches"] = []
        drinks.append(d)

    def find_drink(sheet, row, v):
        code, name = text(v.get("code")), text(v.get("name"))
        if code:
            d = by_code.get(code)
            if d is None:
                errors.add(sheet, row, "研發編號", f"「{code}」不在「{SHEET_DRINKS}」分頁")
            return d
        if name:
            d = by_name.get(name)
            if d is None:
                errors.add(sheet, row, "品名", f"「{name}」不在「{SHEET_DRINKS}」分頁 (或品名重複，請改用研發編號)")
            return d
        errors.add(sheet, row, None, "研發編號、品名至少要填一個")
        return None

    # 劑量表
    def sweet_key(h):
        sm = SLOT_RE.match(h)
        if sm:
            return ("slot", int(sm.group(2)), "加料份量" if sm.group(1).startswith("加料") else sm.group(1))
        m = SWEET_RE.match(h)
        if not m:
            return None
        kind = "加料糖量" if m.group(2).startswith("加料") else m.group(2)
        return ("sweet", m.group(1), kind)

    default_cup = "STD" if B["cups"] == ["標準杯"] else None
    recipes = {}
    for row, v in read_sheet(wb, SHEET_RECIPES, RECIPE_COLS, errors, dynamic=sweet_key):
        S = SHEET_RECIPES
        d = find_drink(S, row, v)
        cup = pick(v.get("cup"), CUPS, S, row, "杯型", errors, default_cup)
        if cup is None:
            errors.add(S, row, "杯型", f"必填 ({' / '.join(B['cups'])})")
        elif CUPS.get(B["cups"][0]) and cup not in [CUPS[c] for c in B["cups"]]:
            errors.add(S, row, "杯型", f"{B['name']}只有 {' / '.join(B['cups'])}")
        temp = pick(v.get("temp"), TEMPS, S, row, "冰熱", errors)
        if temp is None and text(v.get("temp")) is None:
            errors.add(S, row, "冰熱", "必填")
        market = market_code(v.get("market"), brand, S, row, "區域調整", errors)
        sweet = {}
        slots = {}
        for k, val in v.items():
            if isinstance(k, tuple) and k[0] == "slot":
                slots.setdefault(k[1], {})[k[2]] = val
        row_items = []
        for n in sorted(slots):
            o = slots[n]
            ing = A(text(o.get("原料")))
            if not ing:
                if text(o.get("份量")) or text(o.get("加料份量")):
                    errors.add(S, row, f"原料{n}", f"有填份量{n}，但沒有填原料{n}")
                continue
            amt, aunit, anote = amount_with_unit(o.get("份量"))
            unit = pick(o.get("單位"), UNITS, S, row, f"單位{n}", errors) or aunit or "g"
            row_items.append({"name": ing, "amount": amt,
                              "topping_amount": number(o.get("加料份量"), S, row, f"加料份量{n}", errors),
                              "unit": unit, "step": None, "is_main": ing not in NOT_MAIN, "note": anote})
        for k, val in v.items():
            if isinstance(k, tuple) and k[0] == "sweet":
                _, lv, kind = k
                if lv not in B["levels"]:
                    errors.add(S, 1, f"{lv}{kind}", f"甜度「{lv}」不是{B['name']}的甜度 ({' / '.join(B['levels'])})")
                    continue
                s = sweet.setdefault(lv, {"amount": None, "topping_amount": None, "sugar_key": None})
                if kind == "按鍵":
                    s["sugar_key"] = text(val)
                elif kind == "加料糖量":
                    s["topping_amount"] = number(val, S, row, f"{lv}{kind}", errors)
                else:
                    s["amount"] = number(val, S, row, f"{lv}{kind}", errors)
        for lv, s in list(sweet.items()):
            if s["amount"] is None and not s["sugar_key"]:
                if s["topping_amount"] is not None:
                    errors.add(S, row, f"{lv}加料糖量", "有加料版糖量，但沒有填一般糖量")
                del sweet[lv]
        sugar_unit = pick(v.get("sugar_unit"), UNITS, S, row, "糖單位", errors)
        header = {
            "tea": A(text(v.get("tea"))),
            "tea_grams": number(v.get("tea_g"), S, row, "茶葉(g)", errors),
            "cup_volume_ml": number(v.get("cup_ml"), S, row, "杯量(ml)", errors),
            "brew_notes": text(v.get("brew")),
            "notes": text(v.get("notes")),
            "topping_note": text(v.get("topping_note")),
            "sugar": A(text(v.get("sugar"))),
            "sugar_unit": sugar_unit,
            "sweetness": sweet,
        }
        if header["cup_volume_ml"] is not None:
            header["cup_volume_ml"] = int(header["cup_volume_ml"])
        if d is None or cup is None or temp is None:
            continue
        key = (id(d), cup, temp, market)
        if key in recipes:
            errors.add(S, row, None, f"同一個品項、杯型、冰熱、區域重複了 (第 {recipes[key]['row']} 列)")
            continue
        r = {"row": row, "cup": cup, "temp": temp, "market": market, "header": header, "items": row_items}
        recipes[key] = r
        d["recipes"].append(r)

    # 原料配方
    for row, v in read_sheet(wb, SHEET_ITEMS, ITEM_COLS, errors):
        S = SHEET_ITEMS
        d = find_drink(S, row, v)
        cup = pick(v.get("cup"), CUPS, S, row, "杯型", errors)
        temp = pick(v.get("temp"), TEMPS, S, row, "冰熱", errors)
        market = market_code(v.get("market"), brand, S, row, "區域調整", errors)
        name = A(text(v.get("ing")))
        if not name:
            errors.add(S, row, "原料", "必填")
        unit = pick(v.get("unit"), UNITS, S, row, "單位", errors)
        if unit is None and text(v.get("unit")) is None:
            errors.add(S, row, "單位", "必填")
        item = {
            "name": name,
            "amount": number(v.get("amount"), S, row, "份量", errors),
            "topping_amount": number(v.get("t_amount"), S, row, "加料版份量", errors),
            "unit": unit,
            "step": text(v.get("step")),
            "is_main": yesno(v.get("main"), S, row, "主要原料", errors, name not in NOT_MAIN),
            "note": text(v.get("note")),
        }
        if d is None:
            continue
        targets = [r for r in d["recipes"]
                   if (cup is None or r["cup"] == cup) and (temp is None or r["temp"] == temp) and r["market"] == market]
        if not targets:
            want = " ".join(x for x in [{"STD": "標準杯"}.get(cup, cup), {"ice": "冰", "hot": "熱", "any": "不分"}.get(temp), market] if x)
            errors.add(S, row, None, f"「{SHEET_RECIPES}」分頁沒有「{d['name']}」{want or ''}這一列，請先在劑量表加上")
        for r in targets:
            r["items"].append(item)

    # 區域版空白的欄位 / 沒列原料 → 沿用標準版
    for d in drinks:
        for r in d["recipes"]:
            base = next((x for x in d["recipes"] if x["market"] is None and x["cup"] == r["cup"] and x["temp"] == r["temp"]), None)
            if r["market"] and base:
                if not r["items"]:
                    r["items"] = list(base["items"])
                for k, val in base["header"].items():
                    if r["header"][k] in (None, {}):
                        r["header"][k] = val
        for r in d["recipes"]:
            h = r["header"]
            if h["sweetness"] and not h["sugar"]:
                h["sugar"] = A("果糖")
            h["sugar_unit"] = h["sugar_unit"] or "g"
        if not d["recipes"]:
            warnings.append(f"「{d['name']}」沒有劑量表，只會建立品項基本資料")
        for r in d["recipes"]:
            if not r["items"] and not r["header"]["tea"]:
                warnings.append(f"「{SHEET_RECIPES}」第 {r['row']} 列「{d['name']}」沒有任何原料")

    # 上市區域
    for row, v in read_sheet(wb, SHEET_LAUNCHES, LAUNCH_COLS, errors):
        S = SHEET_LAUNCHES
        d = find_drink(S, row, v)
        m = market_code(v.get("market"), brand, S, row, "上市區域", errors)
        if m is None and text(v.get("market")) is None:
            errors.add(S, row, "上市區域", "必填")
        start, end = date(v.get("start"), S, row, "上市日", errors), date(v.get("end"), S, row, "下架日", errors)
        if start and end and end < start:
            errors.add(S, row, "下架日", "比上市日早")
        l = {
            "market": m,
            "kind": pick(v.get("kind"), KINDS, S, row, "類型", errors, "launch"),
            "launch_date": start, "end_date": end,
            "campaign": text(v.get("campaign")),
            "price": number(v.get("price"), S, row, "售價", errors),
            "currency": (text(v.get("currency")) or "").upper() or None,
            "stores_note": text(v.get("stores")),
            "note": text(v.get("note")),
        }
        if d is not None and m:
            d["launches"].append(l)

    # 新原料
    new_ings = []
    for row, v in read_sheet(wb, SHEET_NEW_ING, NEW_ING_COLS, errors):
        S = SHEET_NEW_ING
        n = {
            "name": text(v.get("name")),
            "category": text(v.get("category")),
            "unit": pick(v.get("unit"), UNITS, S, row, "預設單位", errors),
            "is_prep": yesno(v.get("is_prep"), S, row, "門店半成品", errors, False),
            "shared": yesno(v.get("shared"), S, row, "兩品牌共用", errors, False),
            "code": text(v.get("ing_code")),
            "status": text(v.get("status")) or "研發候選",
            "storage": text(v.get("storage")),
        }
        if not n["name"]:
            errors.add(S, row, "原料名稱", "必填")
        if not n["category"]:
            errors.add(S, row, "分類", "必填")
        elif n["category"] not in CATEGORIES:
            errors.add(S, row, "分類", f"「{n['category']}」不在選項裡")
        if n["status"] not in ING_STATUS:
            errors.add(S, row, "原料狀態", f"要是 {' / '.join(ING_STATUS)}")
        new_ings.append(n)

    return {"brand": brand, "drinks": drinks, "new_ings": new_ings, "alias": alias}, errors, warnings


# ---------------------------------------------------------------------------
def q(s):
    return "null" if s is None else "'" + str(s).replace("'", "''") + "'"


def j(o):
    return q(json.dumps(o, ensure_ascii=False)) + "::jsonb"


HELPERS = r"""
-- 找原料：先找這個品牌的，沒有再找兩品牌共用的
create or replace function pg_temp.ing(p_name text, p_brand text)
returns uuid language sql stable as $$
  select i.id from public.ingredients i
  left join public.brands b on b.id = i.brand_id
  where lower(i.name) = lower(btrim(p_name)) and (b.slug = p_brand or i.brand_id is null)
  order by i.brand_id nulls last
  limit 1
$$;

create or replace function pg_temp.market(p_brand text, p_code text)
returns uuid language plpgsql stable as $$
declare v uuid;
begin
  if p_code is null then return null; end if;
  select m.id into v from public.markets m join public.brands b on b.id = m.brand_id
  where b.slug = p_brand and m.code = p_code;
  if v is null then raise exception '網站上找不到上市區域代碼 %', p_code; end if;
  return v;
end;
$$;

-- 找系列，沒有就新增
create or replace function pg_temp.series(p_brand text, p_section text, p_name text, p_year int)
returns uuid language plpgsql as $$
declare v_section uuid; v_series uuid;
begin
  select sec.id into v_section from public.sections sec
  join public.brands b on b.id = sec.brand_id
  where b.slug = p_brand and sec.slug = p_section;
  if v_section is null then raise exception '網站上找不到分區 % / %', p_brand, p_section; end if;

  select id into v_series from public.series
  where section_id = v_section and name = p_name order by created_at limit 1;
  if v_series is null then
    insert into public.series (section_id, name, okr_year, status, sort_order, created_by, updated_by)
    select v_section, p_name, p_year, 'developing', coalesce(max(sort_order), 0) + 1, null, null
    from public.series where section_id = v_section
    returning id into v_series;
  end if;
  return v_series;
end;
$$;

-- 品項：有研發編號用編號對；沒有就用「系列 + 品名」對 (網站上還沒編號的)
-- Excel 空白的欄位不會蓋掉網站上已經填的內容
create or replace function pg_temp.drink(p_brand text, d jsonb)
returns uuid language plpgsql as $$
declare
  v_series uuid := pg_temp.series(p_brand, d ->> 'section', d ->> 'series', (d ->> 'okr_year')::int);
  v_drink uuid;
begin
  if d ->> 'code' is not null then
    select id into v_drink from public.drinks where code = d ->> 'code';
  end if;
  if v_drink is null then
    select id into v_drink from public.drinks
    where series_id = v_series and name = d ->> 'name' and code is null
    order by created_at limit 1;
  end if;

  if v_drink is null then
    insert into public.drinks (series_id, code, name, name_en, flavor, mouthfeel, visual, prep_notes, pitch, pitch_en,
                               status, sort_order, created_by, updated_by)
    select v_series, d ->> 'code', d ->> 'name', d ->> 'name_en', d ->> 'flavor', d ->> 'mouthfeel', d ->> 'visual',
           d ->> 'prep_notes', d ->> 'pitch', d ->> 'pitch_en', (d ->> 'status')::public.product_status,
           coalesce(max(sort_order), 0) + 1, null, null
    from public.drinks where series_id = v_series
    returning id into v_drink;
    insert into _import_log values ('新增品項', coalesce(d ->> 'code', '') || ' ' || (d ->> 'name'));
  else
    update public.drinks set
      series_id  = v_series,
      code       = coalesce(d ->> 'code', code),
      name       = d ->> 'name',
      name_en    = coalesce(d ->> 'name_en', name_en),
      flavor     = coalesce(d ->> 'flavor', flavor),
      mouthfeel  = coalesce(d ->> 'mouthfeel', mouthfeel),
      visual     = coalesce(d ->> 'visual', visual),
      prep_notes = coalesce(d ->> 'prep_notes', prep_notes),
      pitch      = coalesce(d ->> 'pitch', pitch),
      pitch_en   = coalesce(d ->> 'pitch_en', pitch_en),
      status     = case when d ? 'status_given' then (d ->> 'status')::public.product_status else status end
    where id = v_drink;
    insert into _import_log values ('更新品項', coalesce(d ->> 'code', '') || ' ' || (d ->> 'name'));
  end if;
  return v_drink;
end;
$$;

-- 劑量表：覆寫同杯型 / 冰熱 / 區域的現行版 (沒有就新增)
create or replace function pg_temp.put_recipe(p_brand text, p_drink uuid, p_cup text, p_temp text, p_market text,
                                              h jsonb, p_items jsonb)
returns void language plpgsql as $$
declare
  v_recipe uuid;
  v_cup public.cup_size := p_cup::public.cup_size;
  v_temp public.serve_temp := p_temp::public.serve_temp;
  v_market uuid := pg_temp.market(p_brand, p_market);
begin
  if not exists (select 1 from public.brands where slug = p_brand and v_cup = any (cup_sizes)) then
    raise exception '% 沒有 % 杯型', p_brand, p_cup;
  end if;

  select id into v_recipe from public.recipes
  where drink_id = p_drink and cup_size = v_cup and temp = v_temp
    and market_id is not distinct from v_market and is_current;
  if v_recipe is null then
    insert into public.recipes (drink_id, cup_size, temp, market_id, version, is_current, created_by, updated_by)
    select p_drink, v_cup, v_temp, v_market, coalesce(max(version), 0) + 1, true, null, null
    from public.recipes
    where drink_id = p_drink and cup_size = v_cup and temp = v_temp and market_id is not distinct from v_market
    returning id into v_recipe;
  end if;

  update public.recipes set
    tea_ingredient_id   = pg_temp.ing(h ->> 'tea', p_brand),
    tea_grams           = (h ->> 'tea_grams')::numeric,
    brew_notes          = h ->> 'brew_notes',
    notes               = h ->> 'notes',
    topping_note        = h ->> 'topping_note',
    cup_volume_ml       = (h ->> 'cup_volume_ml')::int,
    sugar_ingredient_id = pg_temp.ing(h ->> 'sugar', p_brand),
    sugar_unit          = coalesce(h ->> 'sugar_unit', 'g')
  where id = v_recipe;

  delete from public.recipe_sweetness where recipe_id = v_recipe;
  insert into public.recipe_sweetness (recipe_id, level_id, amount, topping_amount, sugar_key)
  select v_recipe, l.id, (sw.value ->> 'amount')::numeric, (sw.value ->> 'topping_amount')::numeric, sw.value ->> 'sugar_key'
  from jsonb_each(coalesce(h -> 'sweetness', '{}'::jsonb)) sw
  join public.sweetness_levels l on l.name = sw.key
  join public.brands b on b.id = l.brand_id and b.slug = p_brand;

  delete from public.recipe_items where recipe_id = v_recipe;
  insert into public.recipe_items (recipe_id, ingredient_id, amount, topping_amount, unit, step, is_main, note, sort_order)
  select v_recipe, pg_temp.ing(it ->> 'name', p_brand), (it ->> 'amount')::numeric, (it ->> 'topping_amount')::numeric,
         it ->> 'unit', it ->> 'step', coalesce((it ->> 'is_main')::boolean, false), it ->> 'note', (ord - 1)::int
  from jsonb_array_elements(p_items) with ordinality as t(it, ord);
end;
$$;

-- 上市紀錄：同品項 + 區域 + 類型 已經有就更新，沒有就新增；區域也加到系列的上市區域
create or replace function pg_temp.put_launch(p_brand text, p_drink uuid, l jsonb)
returns void language plpgsql as $$
declare
  v_market uuid := pg_temp.market(p_brand, l ->> 'market');
  v_kind public.launch_kind := (l ->> 'kind')::public.launch_kind;
  v_id uuid;
begin
  select id into v_id from public.launches
  where drink_id = p_drink and market_id = v_market and kind = v_kind
  order by created_at limit 1;
  if v_id is null then
    insert into public.launches (drink_id, market_id, kind, status, currency, created_by, updated_by)
    values (p_drink, v_market, v_kind, 'planning', 'TWD', null, null)
    returning id into v_id;
  end if;
  update public.launches set
    launch_date = coalesce((l ->> 'launch_date')::date, launch_date),
    end_date    = coalesce((l ->> 'end_date')::date, end_date),
    campaign    = coalesce(l ->> 'campaign', campaign),
    price       = coalesce((l ->> 'price')::numeric, price),
    currency    = coalesce(l ->> 'currency', currency),
    stores_note = coalesce(l ->> 'stores_note', stores_note),
    note        = coalesce(l ->> 'note', note)
  where id = v_id;

  insert into public.series_markets (series_id, market_id)
  select d.series_id, v_market from public.drinks d where d.id = p_drink
  on conflict do nothing;
end;
$$;
"""


def build_sql(data, source_name):
    brand = data["brand"]
    B = BRANDS[brand]
    out = []
    w = out.append
    today = dt.date.today().isoformat()
    w(f"""-- =============================================================================
-- 新品匯入：{B['name']}
--   來源：{source_name}
--   產生時間：{today}
--   內容：{len(data['new_ings'])} 個新原料、{len(data['drinks'])} 個品項、{sum(len(d['recipes']) for d in data['drinks'])} 張劑量表、{sum(len(d['launches']) for d in data['drinks'])} 筆上市紀錄
--
-- 用法：Supabase → SQL Editor → New query，整段貼上後按 Run。
-- 整段是一個交易：中間任何一步出錯 (例如原料庫找不到某個原料)，全部都不會寫進去。
-- 可以重複執行：同研發編號的品項會更新；劑量表覆寫同杯型 / 冰熱 / 區域的現行版。
-- Excel 空白的品項欄位不會蓋掉網站上已經填的內容。
-- =============================================================================

begin;

create temp table _import_log (動作 text, 內容 text) on commit preserve rows;
{HELPERS}""")

    # 1. 新原料
    if data["new_ings"]:
        rows = [
            f"  ({q(None if n['shared'] else brand)}, {q(n['category'])}, {q(n['name'])}, {q(n['unit'])}, "
            f"{str(n['is_prep']).lower()}, {q(n['code'])}, {q(n['status'])}, {q(n['storage'])})"
            for n in data["new_ings"]
        ]
        w("-- 1. 新原料 (原料庫已經有同名的就跳過，不會改動)")
        w("insert into _import_log\nselect '新增原料', v.name from (values\n" + ",\n".join(rows) +
          "\n) as v(brand_slug, category, name, unit, is_prep, code, status, storage)\n"
          "where pg_temp.ing(v.name, coalesce(v.brand_slug, " + q(brand) + ")) is null;")
        w("insert into public.ingredients (brand_id, category_id, name, default_unit, is_prep, code, status, storage_note)\n"
          "select b.id, c.id, v.name, v.unit, v.is_prep, v.code, v.status, v.storage\nfrom (values\n" + ",\n".join(rows) +
          "\n) as v(brand_slug, category, name, unit, is_prep, code, status, storage)\n"
          "left join public.brands b on b.slug = v.brand_slug\n"
          "left join public.ingredient_categories c on c.name = v.category\n"
          "where pg_temp.ing(v.name, coalesce(v.brand_slug, " + q(brand) + ")) is null;\n")

    # 2. 檢查原料 / 甜度
    names = []
    for d in data["drinks"]:
        for r in d["recipes"]:
            for n in [r["header"]["tea"], r["header"]["sugar"]] + [i["name"] for i in r["items"]]:
                if n and n not in names:
                    names.append(n)
    levels = sorted({lv for d in data["drinks"] for r in d["recipes"] for lv in r["header"]["sweetness"]})
    w("-- 2. 先檢查：原料庫找不到的原料一次全部列出來")
    w("do $$\ndeclare v_missing text;\nbegin")
    if names:
        w("  select string_agg(n, '、') into v_missing from unnest(array[" + ", ".join(q(n) for n in names) +
          f"]) n\n  where pg_temp.ing(n, {q(brand)}) is null;")
        w("  if v_missing is not null then\n"
          "    raise exception '原料庫找不到這些原料：%。請在 Excel「新原料」分頁加上，或在「原料對照」對應到原料庫的名稱。', v_missing;\n"
          "  end if;")
    if levels:
        w("  select string_agg(n, '、') into v_missing from unnest(array[" + ", ".join(q(n) for n in levels) + "]) n\n"
          f"  where not exists (select 1 from public.sweetness_levels l join public.brands b on b.id = l.brand_id\n"
          f"                    where b.slug = {q(brand)} and l.name = n);")
        w("  if v_missing is not null then raise exception '網站上沒有這些甜度：%', v_missing; end if;")
    w("end $$;\n")

    # 3. 品項 + 劑量表 + 上市
    w("-- 3. 品項、劑量表、上市區域")
    w("do $$\ndeclare v uuid;\nbegin")
    for d in data["drinks"]:
        dj = {k: d[k] for k in ("code", "name", "name_en", "section", "series", "okr_year", "status", "flavor",
                                "mouthfeel", "visual", "prep_notes", "pitch", "pitch_en") if d[k] is not None}
        if d["status_given"]:
            dj["status_given"] = True
        w(f"\n  -- {d['code'] or '(無編號)'} {d['name']}")
        w(f"  v := pg_temp.drink({q(brand)}, {j(dj)});")
        for r in d["recipes"]:
            w(f"  perform pg_temp.put_recipe({q(brand)}, v, {q(r['cup'])}, {q(r['temp'])}, {q(r['market'])},\n"
              f"    {j(r['header'])},\n    {j(r['items'])});")
            label = " ".join(x for x in [d["name"], {"STD": "標準杯"}.get(r["cup"], r["cup"]),
                                         {"ice": "冰", "hot": "熱", "any": "不分"}[r["temp"]], r["market"]] if x)
            w(f"  insert into _import_log values ('劑量表', {q(label)});")
        for l in d["launches"]:
            w(f"  perform pg_temp.put_launch({q(brand)}, v, {j({k: x for k, x in l.items() if x is not None})});")
            w(f"  insert into _import_log values ('上市紀錄', {q(d['name'] + ' ' + l['market'])});")
    w("end $$;\n")

    w("commit;\n\nnotify pgrst, 'reload schema';\n\n-- 匯入結果\nselect * from _import_log;")
    return "\n".join(out) + "\n"


def main(argv):
    if len(argv) < 2:
        print(__doc__)
        return 2
    src = Path(argv[1])
    dst = Path(argv[2]) if len(argv) > 2 else src.with_suffix(".sql")
    data, errors, warnings = parse(src)
    if not errors and not data["drinks"] and not data["new_ings"]:
        print("Excel 裡沒有任何品項或新原料，沒有產生 SQL。")
        return 1
    for w_ in warnings:
        print("提醒：" + w_)
    if errors:
        print(f"\nExcel 有 {len(errors)} 個地方要修正，還沒有產生 SQL：")
        for e in errors:
            print("  ・" + e)
        return 1
    dst.write_text(build_sql(data, src.name), encoding="utf-8")
    n_rec = sum(len(d["recipes"]) for d in data["drinks"])
    print(f"完成：{len(data['drinks'])} 個品項、{n_rec} 張劑量表、{len(data['new_ings'])} 個新原料 → {dst}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
