# 產品研發資料庫

吃茶三千 / 喫茶小舖 產品研發資料庫。Next.js (App Router) + Supabase (PostgreSQL / Auth / Storage)，部署在 Vercel。

## 資料結構

```
品牌 brands ─┬─ 分區 sections (三千共用 / 北美 / 亞太 / 台灣 / 喫茶小舖；小舖不依通路分區)
             │     └─ 系列 series (緣由、共通注意事項、theme_tag 串跨市場同主題)
             │           └─ 品項 drinks (介紹、話術、圖片)
             │                 ├─ 劑量表 recipes (杯型 STD/M/L × 冰熱 × 版本，含淬茶參數)
             │                 │     └─ 劑量明細 recipe_items → 原料 ingredients + 單位 units
             │                 ├─ 上市紀錄 launches (× 市場，上市或出口)
             │                 │     └─ 銷量 sales_stats (30 / 60 天)
             │                 └─ 素材 assets (照片存 Storage、影片存連結)
             └─ 市場 markets (上市地 / 通路：台灣、北美、亞太、台灣直營、台灣加盟)
原料庫 ingredients / ingredient_categories / units  ← 全公司共用 chip library
profiles (角色 viewer / editor / admin)、change_log (自動修改紀錄)
```

- 杯型：品牌的 `brands.cup_sizes` 決定可用杯型 (吃茶三千 `{STD}`、喫茶小舖 `{M,L}`)，`save_recipe` 會檢查。
- 劑量表版本：同一品項 × 杯型 × 冰熱只有一版 `is_current`，改版時舊版保留。
- 主要原物料 (欄位 6)：view `drink_main_ingredients` 由現行劑量表勾「主要」的原料自動列出。
- 上市排程：view `launch_schedule` 給列表、數字卡和月份 bar chart 用。

## 權限

| 角色 | 可以做什麼 |
| --- | --- |
| viewer 瀏覽者 | 登入後看全部內容 (預設) |
| editor 編輯者 | 新增 / 編輯 / 刪除 系列、品項、劑量表、原料、上市、銷量、素材、上傳圖片 |
| admin 管理員 | editor 全部 + 改品牌 / 分區 / 市場 + 設定其他人角色 |

角色存在 `profiles.role` (不用 user_metadata，因為使用者自己能改 metadata)。
權限由資料庫 RLS 強制，server action 只是先檢查以回傳友善訊息。非 admin 改 role 會被 trigger 擋下。

## 第一次設定

1. 在 [supabase.com](https://supabase.com) 建一個專案 (區域選 Tokyo / Singapore)。
2. 套用 schema 與初始資料：
   ```bash
   npm install
   npx supabase login
   npx supabase link --project-ref <專案 ref>
   npm run db:push                       # 套用 supabase/migrations
   # 初始資料：在 Dashboard → SQL Editor 貼上 supabase/seed.sql 執行
   ```
3. Dashboard → Authentication → Providers → Email：關閉「Allow new users to sign up」(只能由管理員邀請)。
4. Dashboard → Authentication → URL Configuration：Site URL 填網站網址，Redirect URLs 加 `<網址>/auth/callback**` (結尾兩個星號，讓 `?next=` 參數通過；本機測試另加 `http://localhost:3000/auth/callback**`)。
   - 忘記密碼：登入頁「忘記密碼？」→ 輸入 email → Supabase 寄信 → 點連結回 `/auth/callback` → `/auth/update-password` 設新密碼。不用另外設定，但 Supabase 內建寄信有每小時上限，人多時請到 Authentication → Emails → SMTP Settings 接公司信箱。
   - Google 登入：見下方「開啟 Google 登入」。
5. 邀請帳號：Authentication → Users → Invite user。對方點信中連結 → 設定密碼。
6. 指定第一個管理員 (SQL Editor)：
   ```sql
   update public.profiles set role = 'admin' where email = 'you@example.com';
   ```
   之後的角色可由 admin 透過 `setUserRole` 設定。
7. 複製 `.env.example` 為 `.env.local` 填入 URL 與 anon key，`npm run dev`。
8. Vercel：匯入 repo，設定同樣三個環境變數即可。

## 開啟 Google 登入

程式已經有「用 Google 帳號登入」按鈕，不需要加環境變數；Google 的金鑰只存在 Supabase。

1. [Google Cloud Console](https://console.cloud.google.com/) → 選或建一個專案。
2. APIs & Services → OAuth consent screen (Google Auth Platform)：
   - 公司是 Google Workspace → User type 選 **Internal**，只有公司帳號能登入。
   - 不是 → 選 External，填 App 名稱、支援信箱，Scopes 只要 `email`、`profile`、`openid`，然後發布 (Publish app)。
3. APIs & Services → Credentials → Create credentials → **OAuth client ID**：
   - Application type：Web application
   - Authorized JavaScript origins：網站網址 (例如 `https://xxx.vercel.app`)
   - Authorized redirect URIs：`https://<Supabase 專案 ref>.supabase.co/auth/v1/callback`
     (Supabase → Authentication → Sign In / Providers → Google 頁面上有這串可以直接複製)
4. 複製 Client ID 和 Client secret → Supabase → Authentication → Sign In / Providers → **Google** → 打開、貼上 → Save。
5. 確認第 3 步「Allow new users to sign up」維持**關閉**：這樣只有管理員邀請過的 email 能用 Google 登入，
   沒被邀請的人會看到「這個 Google 帳號還沒開通」。已邀請的人用同一個 email 的 Google 帳號登入，
   Supabase 會自動連到原本的帳號 (角色不變)。

## 程式結構

```
supabase/migrations/   schema、RLS、Storage bucket、views、save_recipe RPC
supabase/seed.sql      品牌、分區、市場、單位、原料分類、2027 OKR 系列
src/middleware.ts      刷新 session；未登入導去 /login
src/lib/supabase/      server / browser / middleware client
src/lib/auth.ts        getCurrentProfile / requireUser / requireEditorPage / canEdit
src/lib/validation.ts  zod schema (所有寫入的欄位規則)
src/lib/actions/       server actions (寫入)
  products.ts          saveSeries / deleteSeries / saveDrink / deleteDrink / saveRecipe / restoreRecipeVersion
  ingredients.ts       saveIngredient / archiveIngredient
  launches.ts          saveLaunch / deleteLaunch / saveSales (30/60 天)
  assets.ts            createAsset / setAssetMarketing / deleteAsset
  users.ts             setUserRole (admin)
src/lib/queries/       讀取 (server components 用)
src/lib/storage*.ts    圖片：瀏覽器直傳 Storage (uploadMedia)、server 端 signed URL
src/app/               頁面骨架：/login、/[brand] 產品瀏覽、/[brand]/launches、/drinks/[id]、/ingredients
```

前端頁面目前是能動的骨架，正式視覺依 v3 mockup 另外實作。

## 改 schema 之後

新增 migration 到 `supabase/migrations/`，`npm run db:push`，再 `npm run db:types` 重新產生 `src/lib/database.types.ts`。
