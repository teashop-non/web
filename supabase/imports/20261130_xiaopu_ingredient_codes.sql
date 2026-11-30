-- 喫茶小舖原料編號匯入 (2026-11-30)：A = 喫茶小舖
-- 來源：1126v1 原料庫 2026 EXCEL「B小舖-原料庫」，檔案裡的 B 開頭已全部改成 A 開頭。
-- 果糖 (兩品牌共用) 已經有 B-O-T-0001，這裡不動。
-- 貼到 Supabase → SQL Editor → New query，整段貼上後按 Run。可重複執行。
-- 小舖原料已經在資料庫的 (同名) 只會補上編號；沒有的會新增。

insert into public.ingredients (code, brand_id, category_id, name, flavor_source, status, flavor)
select v.code, b.id, c.id, v.name, v.flavor_source, v.status, v.flavor
from (values
  ('A-O-T-0002', '茶葉', '22分鐘紅茶', null, '正式物料', '使用者註：濃烏瓦紅茶'),
  ('A-O-T-0003', '茶葉', '咖啡紅茶', null, '正式物料', null),
  ('A-O-T-0004', '茶葉', '文山青茶', null, '正式物料', null),
  ('A-O-T-0005', '茶葉', '桂花烏龍', null, '正式物料', null),
  ('A-O-T-0006', '茶葉', '烏瓦紅茶', null, '正式物料', null),
  ('A-O-T-0007', '茶葉', '茉莉綠茶', null, '正式物料', null),
  ('A-O-T-0008', '茶葉', '馥桂烏龍', null, '正式物料', '使用者註：濃烏龍茶'),
  ('A-O-T-0009', '茶葉', '復刻冬瓜茶', null, '正式物料', null),
  ('A-O-T-0010', '茶葉', '黃金美穀茶', null, '正式物料', null),
  ('A-O-T-0011', '茶葉', '黑糖薑茶', null, '正式物料', null),
  ('A-O-T-0012', '茶葉', '仙草甘茶', null, '正式物料', null),
  ('A-F-F-0001', '水果 / 果醬', '柳橙汁', null, '正式物料', null),
  ('A-F-F-0002', '水果 / 果醬', '檸檬汁', null, '正式物料', null),
  ('A-F-F-0003', '水果 / 果醬', '百香果果露', null, '正式物料', null),
  ('A-F-F-0004', '水果 / 果醬', '芒果果露', null, '正式物料', null),
  ('A-F-F-0005', '水果 / 果醬', '芭樂果醬', null, '正式物料', null),
  ('A-F-F-0006', '水果 / 果醬', '草莓果醬', '門店自製', '研發候選', '草莓主體；待實測確認果香、果酸、甜感、熟煮香、顆粒度與茶底搭配。'),
  ('A-F-F-0007', '水果 / 果醬', '蜜桃果露', null, '正式物料', null),
  ('A-F-F-0008', '水果 / 果醬', '青梅醬', null, '正式物料', null),
  ('A-F-S-0001', '糖 / 糖漿', '蜂蜜', null, '正式物料', '蜂蜜水（使用者已確認）。'),
  ('A-F-M-0001', '乳製品', '養樂多', null, '正式物料', null),
  ('A-F-M-0002', '乳製品', '鮮奶', null, '正式物料', null),
  ('A-F-M-0003', '乳製品', '奶精', null, '正式物料', null),
  ('A-I-E-0001', '配料', '仙草凍', null, '正式物料', null),
  ('A-I-E-0002', '配料', '大珍珠', null, '正式物料', null),
  ('A-I-E-0003', '配料', '小珍珠', null, '正式物料', null),
  ('A-I-E-0004', '配料', '黃金琥珀Q凍', null, '正式物料', null)
) as v(code, category, name, flavor_source, status, flavor)
join public.brands b on b.slug = 'xiaopu'
left join public.ingredient_categories c on c.name = v.category
on conflict (coalesce(brand_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name)) do update set
  code = excluded.code;

-- 檢查：應該看到 27 筆 A 開頭的喫茶小舖原料
select i.code as 編號, b.name as 品牌, i.name as 原料, i.status as 狀態
from public.ingredients i
join public.brands b on b.id = i.brand_id
where b.slug = 'xiaopu'
order by i.code nulls last, i.name;
