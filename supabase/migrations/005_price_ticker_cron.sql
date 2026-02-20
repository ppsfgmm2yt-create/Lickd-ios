-- Price ticker cron: snapshot all asset prices every minute
-- Requires pg_cron extension (enable in Dashboard → Database → Extensions)

create or replace function public.run_price_ticker()
returns void language plpgsql security definer set search_path = public as $$
declare
  r record;
begin
  for r in select id from assets
  loop
    perform insert_price_snapshot(r.id);
  end loop;
end;
$$;

-- Schedule every minute (only if pg_cron is enabled)
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('price-ticker', '* * * * *', 'select public.run_price_ticker()');
  end if;
exception
  when others then null; -- pg_cron not available, skip
end;
$$;
