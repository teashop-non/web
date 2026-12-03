-- =============================================================================
-- 系列在各上市區域的檔期 (2026-12-03，Non 要求)
--   series_markets 加上「這個系列在這個區域什麼時候賣」：
--     start_date  開始日 (空 = 未定 / 之前就在賣)
--     end_date    結束日 (空 = 未定 / 常態)
--     note        備註，例如「迷迭香 / 薄荷 / 果粒茶」
--   上市排程頁的「各區域系列上市時程」依這些欄位畫出來，網站上可以直接改。
--   set_series_market_windows: 一次換掉系列的上市區域 + 檔期 (同一個 transaction)。
-- 可重複執行。
-- =============================================================================

alter table public.series_markets
  add column if not exists start_date date,
  add column if not exists end_date   date,
  add column if not exists note       text;

alter table public.series_markets drop constraint if exists series_markets_window_check;
alter table public.series_markets add constraint series_markets_window_check
  check (end_date is null or start_date is null or end_date >= start_date);

create index if not exists series_markets_window_idx on public.series_markets (start_date, end_date);

drop policy if exists "series_markets: editor update" on public.series_markets;
create policy "series_markets: editor update" on public.series_markets for update to authenticated
  using (public.is_editor()) with check (public.is_editor());
grant update on public.series_markets to authenticated;

-- p_rows: [{ "market_id": uuid, "start_date": "2027-01-01" | null, "end_date": ... | null, "note": text | null }]
create or replace function public.set_series_market_windows(p_series_id uuid, p_rows jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not public.is_editor() then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(coalesce(p_rows, '[]')) as r(v)
    left join public.markets m on m.id = nullif(r.v ->> 'market_id', '')::uuid
    left join public.series s on s.id = p_series_id
    left join public.sections sec on sec.id = s.section_id
    where m.id is null or m.brand_id is distinct from sec.brand_id
  ) then
    raise exception '上市區域要是這個品牌的' using errcode = '22023';
  end if;

  delete from public.series_markets sm
  where sm.series_id = p_series_id
    and not exists (
      select 1 from jsonb_array_elements(coalesce(p_rows, '[]')) as r(v)
      where (r.v ->> 'market_id')::uuid = sm.market_id
    );

  insert into public.series_markets (series_id, market_id, start_date, end_date, note)
  select distinct on ((r.v ->> 'market_id')::uuid)
    p_series_id,
    (r.v ->> 'market_id')::uuid,
    nullif(r.v ->> 'start_date', '')::date,
    nullif(r.v ->> 'end_date', '')::date,
    nullif(btrim(r.v ->> 'note'), '')
  from jsonb_array_elements(coalesce(p_rows, '[]')) as r(v)
  on conflict (series_id, market_id) do update set
    start_date = excluded.start_date,
    end_date   = excluded.end_date,
    note       = excluded.note;
end;
$$;
revoke execute on function public.set_series_market_windows(uuid, jsonb) from public, anon;
grant execute on function public.set_series_market_windows(uuid, jsonb) to authenticated;
