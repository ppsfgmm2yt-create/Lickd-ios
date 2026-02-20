-- Daily drop lifecycle: place call, resolve (server-driven)
-- Run after 002_market_engine.sql

-- Place daily call (during call window only)
create or replace function public.place_daily_call(p_call text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user_id uuid;
  v_drop record;
  v_now timestamptz;
  v_date date;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;

  if p_call not in ('HIT', 'MISS') then
    return jsonb_build_object('ok', false, 'error', 'Invalid call');
  end if;

  v_now := now();
  v_date := (v_now at time zone 'utc')::date;

  select * into v_drop from featured_drop where date = v_date;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'No daily drop for today');
  end if;

  if v_now >= v_drop.call_window_ends_at then
    return jsonb_build_object('ok', false, 'error', 'Call window closed');
  end if;

  if exists (select 1 from calls where user_id = v_user_id and featured_date = v_date) then
    return jsonb_build_object('ok', false, 'error', 'Already called');
  end if;

  insert into calls (user_id, featured_date, asset_id, call)
  values (v_user_id, v_date, v_drop.asset_id, p_call);

  -- Update user streak
  update users set
    last_call_date = v_date,
    streak_daily = case
      when last_call_date is null then 1
      when last_call_date = v_date - interval '1 day' then streak_daily + 1
      else 1
    end,
    updated_at = now()
  where id = v_user_id;

  insert into feed_events (type, payload) values ('YOU_CALLED', jsonb_build_object(
    'user_id', v_user_id, 'asset_id', v_drop.asset_id, 'call', p_call
  ));

  return jsonb_build_object('ok', true);
exception
  when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'Already called');
end;
$$;

-- Resolve daily drop (run when now >= reveal_at, idempotent)
create or replace function public.resolve_daily_drop(p_date date default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_date date;
  v_drop record;
  v_asset record;
  v_outcome text;
  v_cur record;
  v_base_rp int := 25;
  v_early_mult numeric := 1;
  v_contrarian_mult numeric := 1;
  v_rp_delta int;
  v_xp_delta int;
  v_win boolean;
begin
  v_date := coalesce(p_date, (now() at time zone 'utc')::date);

  select * into v_drop from featured_drop where date = v_date for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'No daily drop');
  end if;

  if v_drop.resolved then
    return jsonb_build_object('ok', true, 'resolved', true, 'skipped', true);
  end if;

  if now() < v_drop.reveal_at then
    return jsonb_build_object('ok', false, 'error', 'Reveal not yet');
  end if;

  select * into v_asset from assets where id = v_drop.asset_id;
  -- Outcome: compare current base/popularity vs snapshot
  -- If performance > expectation -> HIT, else MISS
  if v_asset.popularity > (v_drop.base_price_snapshot * 10) or v_asset.base_price > v_drop.base_price_snapshot then
    v_outcome := 'HIT';
  else
    v_outcome := 'MISS';
  end if;

  update featured_drop set resolved = true where date = v_date;

  for v_cur in select * from calls where featured_date = v_date
  loop
    v_win := (v_cur.call = 'HIT' and v_outcome = 'HIT') or (v_cur.call = 'MISS' and v_outcome = 'MISS');
    v_rp_delta := case when v_win then v_base_rp * v_early_mult * v_contrarian_mult else -10 end;
    v_xp_delta := case when v_win then 15 else 5 end;

    update calls set resolved = true, outcome = case when v_win then 'WIN' else 'LOSS' end,
      rp_delta = v_rp_delta, xp_delta = v_xp_delta
    where user_id = v_cur.user_id and featured_date = v_date;

    update users set
      rp = rp + v_rp_delta,
      xp = xp + v_xp_delta,
      streak_correct = case when v_win then coalesce(streak_correct, 0) + 1 else 0 end,
      updated_at = now()
    where id = v_cur.user_id;

    insert into feed_events (type, payload) values ('REVEAL_READY', jsonb_build_object(
      'user_id', v_cur.user_id, 'asset_id', v_drop.asset_id, 'outcome', case when v_win then 'WIN' else 'LOSS' end,
      'rp_delta', v_rp_delta, 'xp_delta', v_xp_delta
    ));
  end loop;

  return jsonb_build_object('ok', true, 'resolved', true, 'outcome', v_outcome);
end;
$$;

-- Grant execute to authenticated users
grant execute on function public.buy_licks(text, int) to authenticated;
grant execute on function public.sell_licks(text, int) to authenticated;
grant execute on function public.place_daily_call(text) to authenticated;
grant execute on function public.get_asset_price(text) to authenticated;
grant execute on function public.get_asset_price(text) to anon;

-- Service role can resolve (for cron/Edge Function)
grant execute on function public.resolve_daily_drop(date) to service_role;
