-- =============================================================================
-- 系列: 銷售話術 (Sales script) + 門市資訊 (Store kit)
-- 多筆的欄位 (Q&A、外送平台建檔、優惠券) 跟系列一起存，用 jsonb 陣列，整張表單一次儲存
-- 可重複執行
-- =============================================================================

alter table public.series
  -- 銷售話術
  add column if not exists sales_pitch       text,                               -- 30 秒銷售話術
  add column if not exists sales_qa          jsonb  not null default '[]'::jsonb, -- [{ q, a }]
  -- 門市資訊
  add column if not exists store_types       text[] not null default '{}',        -- 適用店別
  add column if not exists sales_channels    text[] not null default '{}',        -- 販售通路
  add column if not exists delivery_listings jsonb  not null default '[]'::jsonb, -- [{ platform, name, price, description }]
  add column if not exists store_events      text,                               -- 門市活動
  add column if not exists coupons           jsonb  not null default '[]'::jsonb, -- [{ name, offer, starts_on, ends_on }]
  add column if not exists serving_mode      text,                               -- 奉飲: store = 由門市端決定 / hq = 品牌總部建議
  add column if not exists serving_options   text;                               -- 奉飲建議選項

alter table public.series drop constraint if exists series_store_types_check;
alter table public.series add constraint series_store_types_check
  check (store_types <@ array['direct', 'franchise', 'department', 'transit']);

alter table public.series drop constraint if exists series_sales_channels_check;
alter table public.series add constraint series_sales_channels_check
  check (sales_channels <@ array['dine_in', 'takeaway', 'online_pickup', 'uber_eats', 'foodpanda', 'corporate']);

alter table public.series drop constraint if exists series_serving_mode_check;
alter table public.series add constraint series_serving_mode_check
  check (serving_mode is null or serving_mode in ('store', 'hq'));

alter table public.series drop constraint if exists series_store_kit_arrays_check;
alter table public.series add constraint series_store_kit_arrays_check
  check (
    jsonb_typeof(sales_qa) = 'array'
    and jsonb_typeof(delivery_listings) = 'array'
    and jsonb_typeof(coupons) = 'array'
  );

-- 讓 API 馬上看到新欄位
notify pgrst, 'reload schema';
