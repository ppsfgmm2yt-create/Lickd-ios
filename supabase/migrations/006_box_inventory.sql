-- Box inventory & open flow
-- Uses user_boxes for box counts; adds user_inventory for boosts/cosmetics

-- User inventory: boosts (uses-based), cosmetics
create table if not exists public.user_inventory (
  user_id uuid primary key references public.users(id) on delete cascade,
  boosts jsonb not null default '{}',
  cosmetics jsonb not null default '[]',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Drop tables (weighted, server-side RNG for fairness)
update public.boxes set drop_table = '[
  {"kind":"XP","amount":100,"weight":40},
  {"kind":"XP","amount":200,"weight":20},
  {"kind":"RP_BOOST","multiplier":1.05,"uses":2,"weight":15},
  {"kind":"FADE_SHIELD","uses":1,"weight":10},
  {"kind":"COSMETIC","cosmeticId":"glow_sm","weight":10},
  {"kind":"EARLY_MULTIPLIER","multiplier":1.1,"uses":1,"weight":5}
]'::jsonb where id = 'common_box';

update public.boxes set drop_table = '[
  {"kind":"XP","amount":500,"weight":25},
  {"kind":"RP_BOOST","multiplier":1.15,"uses":2,"weight":20},
  {"kind":"EARLY_MULTIPLIER","multiplier":1.25,"uses":1,"weight":15},
  {"kind":"FADE_SHIELD","uses":3,"weight":15},
  {"kind":"COSMETIC","cosmeticId":"glow_rare","weight":15},
  {"kind":"BADGE","badgeId":"box_master","weight":10}
]'::jsonb where id = 'rare_box';

alter table public.user_inventory enable row level security;
create policy "User inventory own" on public.user_inventory for all using (auth.uid() = user_id);

-- Open box: decrement user_boxes, run server-side weighted drop, award item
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
  v_drop_result jsonb;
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

  -- Weighted random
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
  v_drop_result := v_item;

  -- Decrement box
  update user_boxes set amount = amount - 1 where user_id = v_user_id and box_id = v_box_id;

  -- Award item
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

    else
      -- Rollback box decrement on unknown kind
      update user_boxes set amount = amount + 1 where user_id = v_user_id and box_id = v_box_id;
      return jsonb_build_object('ok', false, 'error', 'Unknown drop kind');
  end case;
end;
$$;

-- Award box: add box to user (called when earn conditions met)
create or replace function public.award_box(p_user_id uuid, p_box_type text, p_count int default 1)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_box_id text;
begin
  if p_user_id != auth.uid() then
    return jsonb_build_object('ok', false, 'error', 'Can only award to self');
  end if;
  v_box_id := case when p_box_type = 'RARE' then 'rare_box' else 'common_box' end;

  insert into user_boxes (user_id, box_id, amount) values (p_user_id, v_box_id, p_count)
  on conflict (user_id, box_id) do update set amount = user_boxes.amount + p_count;

  return jsonb_build_object('ok', true, 'boxType', p_box_type, 'count', p_count);
end;
$$;

-- Award box to self (convenience)
create or replace function public.award_box_self(p_box_type text, p_count int default 1)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  return public.award_box(auth.uid(), p_box_type, p_count);
end;
$$;

-- Get inventory (boxes + boosts + cosmetics)
create or replace function public.get_inventory()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user_id uuid;
  v_common int;
  v_rare int;
  v_boosts jsonb;
  v_cosmetics jsonb;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;

  select coalesce(amount, 0) into v_common from user_boxes where user_id = v_user_id and box_id = 'common_box';
  select coalesce(amount, 0) into v_rare from user_boxes where user_id = v_user_id and box_id = 'rare_box';
  select coalesce(boosts, '{}'::jsonb) into v_boosts from user_inventory where user_id = v_user_id;
  select coalesce(cosmetics, '[]'::jsonb) into v_cosmetics from user_inventory where user_id = v_user_id;

  return jsonb_build_object(
    'ok', true,
    'commonBoxes', coalesce(v_common, 0),
    'rareBoxes', coalesce(v_rare, 0),
    'boosts', coalesce(v_boosts, '{}'::jsonb),
    'cosmetics', coalesce(v_cosmetics, '[]'::jsonb)
  );
end;
$$;

grant execute on function public.open_box(text) to authenticated;
grant execute on function public.award_box(uuid, text, int) to authenticated;
grant execute on function public.award_box(uuid, text, int) to service_role;
grant execute on function public.award_box_self(text, int) to authenticated;
grant execute on function public.get_inventory() to authenticated;
