-- Point ledger: log buy/sell in buy_licks and sell_licks
-- Gift Box: rare point-minting drop (only point source besides admin)

-- Override buy_licks to log point_ledger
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

  insert into point_ledger (user_id, amount, reason, ref_id)
  values (v_user_id, -v_total_cost, 'BUY_LICKS', p_asset_id);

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

-- Override sell_licks to log point_ledger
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

  insert into point_ledger (user_id, amount, reason, ref_id)
  values (v_user_id, v_proceeds, 'SELL_LICKS', p_asset_id);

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

-- Add GIFT_BOX (points) to rare_box - extremely rare, grants fixed points
-- Only source of new points in the economy
update public.boxes set drop_table = '[
  {"kind":"XP","amount":500,"weight":25},
  {"kind":"RP_BOOST","multiplier":1.15,"uses":2,"weight":20},
  {"kind":"EARLY_MULTIPLIER","multiplier":1.25,"uses":1,"weight":15},
  {"kind":"FADE_SHIELD","uses":3,"weight":15},
  {"kind":"COSMETIC","cosmeticId":"glow_rare","weight":15},
  {"kind":"BADGE","badgeId":"box_master","weight":9},
  {"kind":"GIFT_BOX","amount":500,"weight":1}
]'::jsonb where id = 'rare_box';

-- Extend open_box to handle GIFT_BOX
create or replace function public.open_box(p_box_type text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user_id uuid;
  v_box_id text;
  v_amount int;
  v_drop_table jsonb;
  v_total numeric := 0;
  v_r numeric;
  v_item jsonb;
  v_kind text;
  v_xp int;
  v_mult numeric;
  v_uses int;
  v_cosmetic text;
  v_badge text;
  v_idx int;
  v_points int;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;

  v_box_id := case when p_box_type = 'RARE' then 'rare_box' else 'common_box' end;

  select amount into v_amount from user_boxes where user_id = v_user_id and box_id = v_box_id for update;
  if not found or coalesce(v_amount, 0) < 1 then
    return jsonb_build_object('ok', false, 'error', 'No boxes');
  end if;

  select drop_table into v_drop_table from boxes where id = v_box_id;
  if v_drop_table is null or jsonb_array_length(v_drop_table) = 0 then
    return jsonb_build_object('ok', false, 'error', 'Box not configured');
  end if;

  select sum((elem->>'weight')::numeric) into v_total from jsonb_array_elements(v_drop_table) elem;
  v_r := random() * coalesce(v_total, 1);
  for v_idx in 0..jsonb_array_length(v_drop_table)-1 loop
    v_item := v_drop_table->v_idx;
    v_r := v_r - coalesce((v_item->>'weight')::numeric, 0);
    if v_r <= 0 then
      exit;
    end if;
  end loop;
  v_item := coalesce(v_item, v_drop_table->0);
  v_kind := v_item->>'kind';

  update user_boxes set amount = amount - 1 where user_id = v_user_id and box_id = v_box_id;

  case v_kind
    when 'XP' then
      v_xp := coalesce((v_item->>'amount')::int, 0);
      update users set xp = xp + v_xp, updated_at = now() where id = v_user_id;
      return jsonb_build_object('ok', true, 'drop', jsonb_build_object('kind', 'XP', 'amount', v_xp));

    when 'RP_BOOST' then
      v_mult := coalesce((v_item->>'multiplier')::numeric, 1.05);
      v_uses := coalesce((v_item->>'uses')::int, 2);
      insert into user_inventory (user_id, boosts) values (v_user_id, jsonb_build_object('rp_boost', jsonb_build_object('uses', v_uses, 'multiplier', v_mult)))
      on conflict (user_id) do update set
        boosts = user_inventory.boosts || jsonb_build_object('rp_boost', jsonb_build_object(
          'uses', coalesce((user_inventory.boosts->'rp_boost'->>'uses')::int, 0) + v_uses,
          'multiplier', coalesce((user_inventory.boosts->'rp_boost'->>'multiplier')::numeric, v_mult)
        )),
        updated_at = now();
      return jsonb_build_object('ok', true, 'drop', jsonb_build_object('kind', 'RP_BOOST', 'multiplier', v_mult, 'uses', v_uses));

    when 'FADE_SHIELD' then
      v_uses := coalesce((v_item->>'uses')::int, 1);
      insert into user_inventory (user_id, boosts) values (v_user_id, jsonb_build_object('fade_shield', jsonb_build_object('uses', v_uses)))
      on conflict (user_id) do update set
        boosts = user_inventory.boosts || jsonb_build_object('fade_shield', jsonb_build_object(
          'uses', coalesce((user_inventory.boosts->'fade_shield'->>'uses')::int, 0) + v_uses
        )),
        updated_at = now();
      return jsonb_build_object('ok', true, 'drop', jsonb_build_object('kind', 'FADE_SHIELD', 'uses', v_uses));

    when 'EARLY_MULTIPLIER' then
      v_mult := coalesce((v_item->>'multiplier')::numeric, 1.1);
      v_uses := coalesce((v_item->>'uses')::int, 1);
      insert into user_inventory (user_id, boosts) values (v_user_id, jsonb_build_object('early_mult', jsonb_build_object('uses', v_uses, 'multiplier', v_mult)))
      on conflict (user_id) do update set
        boosts = user_inventory.boosts || jsonb_build_object('early_mult', jsonb_build_object(
          'uses', coalesce((user_inventory.boosts->'early_mult'->>'uses')::int, 0) + v_uses,
          'multiplier', coalesce((user_inventory.boosts->'early_mult'->>'multiplier')::numeric, v_mult)
        )),
        updated_at = now();
      return jsonb_build_object('ok', true, 'drop', jsonb_build_object('kind', 'EARLY_MULTIPLIER', 'multiplier', v_mult, 'uses', v_uses));

    when 'COSMETIC' then
      v_cosmetic := coalesce(v_item->>'cosmeticId', 'glow_sm');
      insert into user_inventory (user_id, cosmetics) values (v_user_id, jsonb_build_array(v_cosmetic))
      on conflict (user_id) do update set
        cosmetics = case when user_inventory.cosmetics @> jsonb_build_array(v_cosmetic) then user_inventory.cosmetics
          else user_inventory.cosmetics || jsonb_build_array(v_cosmetic) end,
        updated_at = now();
      return jsonb_build_object('ok', true, 'drop', jsonb_build_object('kind', 'COSMETIC', 'cosmeticId', v_cosmetic));

    when 'BADGE' then
      v_badge := coalesce(v_item->>'badgeId', 'box_master');
      insert into user_badges (user_id, badge_id) values (v_user_id, v_badge)
      on conflict (user_id, badge_id) do nothing;
      return jsonb_build_object('ok', true, 'drop', jsonb_build_object('kind', 'BADGE', 'badgeId', v_badge));

    when 'GIFT_BOX' then
      v_points := coalesce((v_item->>'amount')::int, 500);
      update users set points = points + v_points, updated_at = now() where id = v_user_id;
      insert into point_ledger (user_id, amount, reason, ref_id) values (v_user_id, v_points, 'GIFT_BOX', v_box_id);
      return jsonb_build_object('ok', true, 'drop', jsonb_build_object('kind', 'GIFT_BOX', 'amount', v_points));

    else
      update user_boxes set amount = amount + 1 where user_id = v_user_id and box_id = v_box_id;
      return jsonb_build_object('ok', false, 'error', 'Unknown drop kind');
  end case;
end;
$$;
