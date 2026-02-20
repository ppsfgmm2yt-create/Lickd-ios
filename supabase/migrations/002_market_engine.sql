-- Market engine: scarcity pricing, buy/sell RPCs, daily spend
-- Run after 001_schema.sql

-- Add columns for daily spend and resolved flag
alter table public.users add column if not exists daily_spend_remaining numeric default 50000;
alter table public.users add column if not exists daily_spend_reset_at date default current_date;
alter table public.featured_drop add column if not exists resolved boolean default false;

-- Scarcity price (matches client formula, fixed-point safe)
-- exponent = lerp(1.3, 2.2, expectationScore/100)
-- scarcityMultiplier = 1 + 2.5 * pow(soldRatio, exponent)
-- clamp(scarcityMultiplier, 1, 3.5)
-- finalPrice = basePrice * scarcityMultiplier
create or replace function public.compute_scarcity_price(
  p_base_price numeric,
  p_expectation_score numeric,
  p_licks_sold int,
  p_total_licks int
) returns numeric language plpgsql immutable as $$
declare
  sold_ratio numeric;
  exp_val numeric;
  mult numeric;
begin
  if p_total_licks is null or p_total_licks <= 0 then
    return greatest(0.5, p_base_price);
  end if;
  sold_ratio := least(1, greatest(0, p_licks_sold::numeric / p_total_licks));
  -- exponent = 1.3 + (2.2 - 1.3) * clamp(expectationScore/100, 0, 1)
  -- Support both 0-100 and 0-1 scale
  exp_val := 1.3 + 0.9 * least(1, greatest(0, case when coalesce(p_expectation_score, 50) <= 1 then p_expectation_score else coalesce(p_expectation_score, 50) / 100 end));
  mult := 1 + 2.5 * power(sold_ratio, exp_val);
  mult := least(3.5, greatest(1, mult));
  return round((p_base_price * mult)::numeric, 4);
end;
$$;

-- Buy licks: transactional, with FOR UPDATE
create or replace function public.buy_licks(
  p_asset_id text,
  p_licks_to_buy int
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user_id uuid;
  v_asset record;
  v_holding record;
  v_price numeric;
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

  -- Lock asset
  select * into v_asset from assets where id = p_asset_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Asset not found');
  end if;

  if (v_asset.licks_sold + p_licks_to_buy) > v_asset.total_licks then
    return jsonb_build_object('ok', false, 'error', 'Not enough supply');
  end if;

  v_price := compute_scarcity_price(
    v_asset.base_price, v_asset.expectation_score,
    v_asset.licks_sold, v_asset.total_licks
  );
  v_total_cost := round((p_licks_to_buy * v_price)::numeric, 4);

  -- Lock user
  perform 1 from users where id = v_user_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'User not found');
  end if;

  -- Reset daily spend if new day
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

  -- Ownership cap: 75% of supply
  v_ownership_cap := greatest(1, (v_asset.total_licks * 75) / 100);
  select licks, avg_entry_price into v_holding from holdings where user_id = v_user_id and asset_id = p_asset_id for update;
  v_old_licks := coalesce(v_holding.licks, 0);
  v_old_avg := coalesce(v_holding.avg_entry_price, 0);
  v_new_licks := v_old_licks + p_licks_to_buy;
  if v_new_licks > v_ownership_cap then
    return jsonb_build_object('ok', false, 'error', 'Ownership cap exceeded (max 75%)');
  end if;

  -- Execute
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

  return jsonb_build_object(
    'ok', true,
    'price', v_price,
    'totalCost', v_total_cost,
    'newBalance', (select points from users where id = v_user_id),
    'licksOwned', v_new_licks
  );
end;
$$;

-- Sell licks: transactional
create or replace function public.sell_licks(
  p_asset_id text,
  p_licks_to_sell int
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user_id uuid;
  v_asset record;
  v_holding record;
  v_price numeric;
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

  v_price := compute_scarcity_price(
    v_asset.base_price, v_asset.expectation_score,
    v_asset.licks_sold, v_asset.total_licks
  );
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

  return jsonb_build_object(
    'ok', true,
    'price', v_price,
    'proceeds', v_proceeds,
    'newBalance', (select points from users where id = v_user_id),
    'licksOwned', greatest(0, v_new_licks)
  );
end;
$$;

-- Get current price (no lock, for display)
create or replace function public.get_asset_price(p_asset_id text)
returns numeric language sql stable as $$
  select compute_scarcity_price(
    a.base_price, a.expectation_score, a.licks_sold, a.total_licks
  )
  from assets a where a.id = p_asset_id;
$$;
