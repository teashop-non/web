# 新品填表範本

- `make_template.py`：產生 `public/templates/` 的空白範本與範例 (`python3 make_template.py out` 後改檔名放進去)。
  分區 / 上市區域 / 甜度的下拉選項寫在 `excel_to_sql.py` 的 `BRANDS`，網站上新增時要跟著改。
- `excel_to_sql.py`：離線版，把填好的 Excel 轉成 SQL 貼到 Supabase SQL Editor。平常用網站「⇪ 上傳 Excel」就好
  (網站版的規則在 `src/lib/import/new-products.ts` + `public.import_new_products`，兩邊要一致)。
