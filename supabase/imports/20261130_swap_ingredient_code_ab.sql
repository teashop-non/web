-- 原料編碼 A / B 對調 (2026-11-30)
--   舊：A = 吃茶三千、B = 喫茶小舖
--   新：A = 喫茶小舖、B = 吃茶三千
-- 貼到 Supabase → SQL Editor → New query，整段貼上後按 Run。
-- 只改原料庫的「編號分類」(ingredients.code)。品項研發編號 (RD-…) 不動。
-- 分三步 (A→T 暫存，B→A，T→B)，避免編號撞號；任何一步失敗會全部還原。
-- 不小心多跑一次也沒關係：吃茶三千的原料已經是 B 開頭就會跳過，不會再換回來。

do $$
begin
  if not exists (
    select 1 from public.ingredients i
    join public.brands b on b.id = i.brand_id
    where b.slug = 'sanqian' and i.code like 'A-%'
  ) then
    raise notice '已經是新編碼 (B = 吃茶三千)，這次沒有改任何資料。';
    return;
  end if;

  -- 1. A 開頭先暫時改成 T 開頭
  update public.ingredients set code = 'T' || substr(code, 2) where code like 'A-%';
  -- 2. B 開頭改成 A 開頭
  update public.ingredients set code = 'A' || substr(code, 2) where code like 'B-%';
  -- 3. 暫存的 T 開頭改成 B 開頭
  update public.ingredients set code = 'B' || substr(code, 2) where code like 'T-%';
end;
$$;

-- 檢查：應該看到 B-O-T-0001 果糖 … B-I-E-0003 茶金粉粿，共 25 筆
select i.code as 編號, coalesce(b.name, '兩品牌共用') as 品牌, i.name as 原料
from public.ingredients i
left join public.brands b on b.id = i.brand_id
where i.code is not null
order by i.code;
