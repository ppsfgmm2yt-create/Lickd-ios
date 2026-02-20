-- Price model: performance + scarcity + momentum + snapshots
-- Run after 003_daily_drop_lifecycle.sql

-- Add popularity snapshot for performance component
alter table public.assets add column if not exists popularity_snapshot numeric default 50;
alter table public.assets add column if not exists price_at_day_start numeric;

-- Update price_snapshots: add price column (full formula output), ensure single price
alter table public.price_snapshots add column if not exists price numeric;
update public.price_snapshots set price = display_price where price is null and display_price is not null;
alter table public.price_snapshots alter column price set default null;

-- Full server price formula: basePrice × performance × scarcity × momentum
-- Clamp daily movement ±15%
create or replace function public.compute_full_price(
  p_asset_id text,
  p_price_1h_ago numeric default null
) returns numeric language plpgsql stable as $$
declare
  v_asset record;
  v_base numeric;
  v_perf_ratio numeric;
  v_perf_mult numeric;
  v_scarcity numeric;
  v_momentum numeric := 0;
  v_momentum_mult numeric := 1;
  v_price numeric;
  v_day_start numeric;
begin
  select * into v_asset from assets where id = p_asset_id;
  if not found then return null; end if;

  v_base := coalesce(v_asset.base_price, 1);
  v_day_start := coalesce(v_asset.price_at_day_start, v_base);

  -- 1. Performance: performanceRatio = currentPopularity / initialPopularity, clamp 0.5..2
  v_perf_ratio := least(2, greatest(0.5,
    (coalesce(v_asset.popularity, 50)::numeric / nullif(coalesce(v_asset.popularity_snapshot, 50), 0))
  ));
  v_perf_mult := 1 + (v_perf_ratio - 1) * 1.2;

  -- 2. Scarcity (existing)
  v_scarcity := public.compute_scarcity_price(
    v_base, v_asset.expectation_score, v_asset.licks_sold, v_asset.total_licks
  ) / v_base;

  -- 3. Momentum: (priceNow - price1h) / price1h, mult = 1 + clamp(momentum*0.5, -0.2, 0.2)
  if p_price_1h_ago is not null and p_price_1h_ago > 0 then
    v_price := v_base * v_perf_mult * v_scarcity;
    v_momentum := (v_price - p_price_1h_ago) / p_price_1h_ago;
    v_momentum_mult := 1 + least(0.2, greatest(-0.2, v_momentum * 0.5));
  end if;

  v_price := v_base * v_perf_mult * v_scarcity * v_momentum_mult;

  -- Clamp daily movement ±15%
  v_price := least(v_day_start * 1.15, greatest(v_day_start * 0.85, v_price));

  return round(greatest(0.5, v_price)::numeric, 4);
end;
$$;

-- Get price 1h ago for momentum
create or replace function public.get_price_1h_ago(p_asset_id text)
returns numeric language sql stable as $$
  select price from price_snapshots
  where asset_id = p_asset_id and ts <= now() - interval '1 hour'
  order by ts desc limit 1;
$$;

-- Replace get_asset_price to use full formula
create or replace function public.get_asset_price(p_asset_id text)
returns numeric language plpgsql stable as $$
declare
  v_price_1h numeric;
begin
  select get_price_1h_ago(p_asset_id) into v_price_1h;
  return compute_full_price(p_asset_id, v_price_1h);
end;
$$;

-- Insert price snapshot helper (call from buy/sell and ticker)
create or replace function public.insert_price_snapshot(p_asset_id text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_price numeric;
  v_base numeric;
  v_display numeric;
begin
  select base_price into v_base from assets where id = p_asset_id;
  if not found then return; end if;
  v_price := get_asset_price(p_asset_id);
  if v_price is null then return; end if;
  insert into price_snapshots (asset_id, base_price, display_price, price)
  values (p_asset_id, v_base, v_price, v_price);
end;
$$;

-- Update buy_licks to insert snapshot after trade
create or replace function public.buy_licks(
  p_asset_id text,
  p_licks_to_buy int
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user_id uuid;
  v_asset record;
  v_holding record;
  v_price numeric;
  v_price_1h numeric;
  v_total_cost numeric;
  v_ownership_cap int;
  v_new_licks int;
  v_old_licks int;
  v_old_avg numeric;
  v_new_avg numeric;
  v_daily_reset date;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;

  if p_licks_to_buy is null or p_licks_to_buy < 1 then
    return jsonb_build_object('ok', false, 'error', 'Invalid amount');
  end if;

  select * into v_asset from assets where id = p_asset_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Asset not found');
  end if;

  if (v_asset.licks_sold + p_licks_to_buy) > v_asset.total_licks then
    return jsonb_build_object('ok', false, 'error', 'Not enough supply');
  end if;

  select get_price_1h_ago(p_asset_id) into v_price_1h;
  v_price := compute_full_price(p_asset_id, v_price_1h);
  if v_price is null then v_price := compute_scarcity_price(v_asset.base_price, v_asset.expectation_score, v_asset.licks_sold, v_asset.total_licks); end if;
  v_total_cost := round((p_licks_to_buy * v_price)::numeric, 4);

  perform 1 from users where id = v_user_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'User not found');
  end if;

  select daily_spend_reset_at into v_daily_reset from users where id = v_user_id;
  if v_daily_reset is null or v_daily_reset < current_date then
    update users set daily_spend_remaining = 50000, daily_spend_reset_at = current_date where id = v_user_id;
  end if;

  if (select points from users where id = v_user_id) < v_total_cost then
    return jsonb_build_object('ok', false, 'error', 'Not enough points');
  end if;

  if (select daily_spend_remaining from users where id = v_user_id) < v_total_cost then
    return jsonb_build_object('ok', false, 'error', 'Daily spend limit reached');
  end if;

  v_ownership_cap := greatest(1, (v_asset.total_licks * 75) / 100);
  select licks, avg_entry_price into v_holding from holdings where user_id = v_user_id and asset_id = p_asset_id for update;
  v_old_licks := coalesce(v_holding.licks, 0);
  v_old_avg := coalesce(v_holding.avg_entry_price, 0);
  v_new_licks := v_old_licks + p_licks_to_buy;
  if v_new_licks > v_ownership_cap then
    return jsonb_build_object('ok', false, 'error', 'Ownership cap exceeded (max 75%)');
  end if;

  update assets set licks_sold = licks_sold + p_licks_to_buy where id = p_asset_id;
  update users set points = points - v_total_cost, daily_spend_remaining = daily_spend_remaining - v_total_cost where id = v_user_id;

  v_new_avg := case when v_old_licks = 0 then v_price
    else ((v_old_licks * v_old_avg) + (p_licks_to_buy * v_price)) / v_new_licks
  end;
  insert into holdings (user_id, asset_id, licks, avg_entry_price)
  values (v_user_id, p_asset_id, v_new_licks, v_new_avg)
  on conflict (user_id, asset_id) do update set
    licks = v_new_licks,
    avg_entry_price = v_new_avg;

  insert into feed_events (type, payload) values ('LICKS_BOUGHT', jsonb_build_object(
    'user_id', v_user_id, 'asset_id', p_asset_id, 'amount', p_licks_to_buy, 'price', v_price
  ));

  perform insert_price_snapshot(p_asset_id);

  return jsonb_build_object(
    'ok', true,
    'price', v_price,
    'totalCost', v_total_cost,
    'newBalance', (select points from users where id = v_user_id),
    'licksOwned', v_new_licks
  );
end;
$$;

-- Update sell_licks to insert snapshot after trade
create or replace function public.sell_licks(
  p_asset_id text,
  p_licks_to_sell int
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user_id uuid;
  v_asset record;
  v_holding record;
  v_price numeric;
  v_price_1h numeric;
  v_proceeds numeric;
  v_new_licks int;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;

  if p_licks_to_sell is null or p_licks_to_sell < 1 then
    return jsonb_build_object('ok', false, 'error', 'Invalid amount');
  end if;

  select * into v_holding from holdings where user_id = v_user_id and asset_id = p_asset_id for update;
  if not found or v_holding.licks < p_licks_to_sell then
    return jsonb_build_object('ok', false, 'error', 'Insufficient holdings');
  end if;

  select * into v_asset from assets where id = p_asset_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Asset not found');
  end if;

  select get_price_1h_ago(p_asset_id) into v_price_1h;
  v_price := compute_full_price(p_asset_id, v_price_1h);
  if v_price is null then v_price := compute_scarcity_price(v_asset.base_price, v_asset.expectation_score, v_asset.licks_sold, v_asset.total_licks); end if;
  v_proceeds := round((p_licks_to_sell * v_price)::numeric, 4);
  v_new_licks := v_holding.licks - p_licks_to_sell;

  update assets set licks_sold = licks_sold - p_licks_to_sell where id = p_asset_id;
  update users set points = points + v_proceeds where id = v_user_id;

  if v_new_licks <= 0 then
    delete from holdings where user_id = v_user_id and asset_id = p_asset_id;
  else
    update holdings set licks = v_new_licks where user_id = v_user_id and asset_id = p_asset_id;
  end if;

  insert into feed_events (type, payload) values ('LICKS_SOLD', jsonb_build_object(
    'user_id', v_user_id, 'asset_id', p_asset_id, 'amount', p_licks_to_sell, 'price', v_price
  ));

  perform insert_price_snapshot(p_asset_id);

  return jsonb_build_object(
    'ok', true,
    'price', v_price,
    'proceeds', v_proceeds,
    'newBalance', (select points from users where id = v_user_id),
    'licksOwned', greatest(0, v_new_licks)
  );
end;
$$;

-- Reset price_at_day_start at midnight (run via cron or on first snapshot of day)
create or replace function public.reset_daily_price_baseline()
returns void language plpgsql security definer set search_path = public as $$
begin
  update assets a set price_at_day_start = (
    select coalesce(price, display_price, base_price) from price_snapshots ps
    where ps.asset_id = a.id and ps.ts >= current_date - interval '1 day'
    order by ps.ts desc limit 1
  )
  where price_at_day_start is null or price_at_day_start = 0;
  update assets set price_at_day_start = base_price where price_at_day_start is null;
end;
$$;

grant execute on function public.insert_price_snapshot(text) to service_role;
