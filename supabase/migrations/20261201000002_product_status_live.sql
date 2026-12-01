-- 系列 / 品項狀態加「已上市」(2026-12-01 Non 要求)
-- 原本「已上市」只能從品項的上市紀錄算出來，編輯系列頁選不到
alter type public.product_status add value if not exists 'live' after 'ready';
