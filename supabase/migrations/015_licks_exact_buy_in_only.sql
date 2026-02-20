-- Ensure licks shown are exactly what users bought (no default/automatic allocation).
-- get_top_owners: return integer licks only from holdings (actual amount owned).
-- get_my_profile: return integer licks and totalCost from holdings (exact buy-in amounts).

create or replace function public.get_top_owners(p_asset_id text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  return coalesce(
    (select jsonb_agg(row)
    from (
      select jsonb_build_object(
        'userId', u.id,
        'username', u.username,
        'profilePicture', u.profile_picture,
        'licksOwned', (h.licks)::int
      ) as row
      from holdings h
      join users u on u.id = h.user_id
      where h.asset_id = p_asset_id and h.licks > 0
      order by h.licks desc
      limit 3
    ) sub
    ),
    '[]'::jsonb
  );
end;
$$;

create or replace function public.get_my_profile()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user_id uuid;
  v_u record;
  v_holds jsonb;
  v_username text;
  v_email text;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;

  select * into v_u from public.users where id = v_user_id;
  if not found then
    select email, coalesce(nullif(trim(raw_user_meta_data->>'username'), ''), split_part(email, '@', 1), 'user_' || substr(id::text, 1, 8))
      into v_email, v_username
      from auth.users where id = v_user_id;
    if found then
      if length(v_username) < 2 then
        v_username := 'user_' || substr(v_user_id::text, 1, 8);
      end if;
      insert into public.users (id, username)
      values (v_user_id, v_username)
      on conflict (id) do update set username = excluded.username;
      select * into v_u from public.users where id = v_user_id;
    end if;
  end if;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'User not found');
  end if;

  -- Positions: exact licks and totalCost from holdings (set only by buy_licks / accept_trade)
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'albumId', asset_id,
      'licks', (licks)::int,
      'totalCost', round((licks * avg_entry_price)::numeric, 2)
    )
  ), '[]'::jsonb) into v_holds
  from holdings
  where user_id = v_user_id and licks > 0;

  return jsonb_build_object(
    'ok', true,
    'user', jsonb_build_object(
      'id', v_u.id,
      'username', v_u.username,
      'points', coalesce(v_u.points, 10000),
      'rp', coalesce(v_u.rp, 0),
      'xp', coalesce(v_u.xp, 0),
      'level', coalesce(v_u.level, 1),
      'streak_daily', coalesce(v_u.streak_daily, 0),
      'streak_correct', coalesce(v_u.streak_correct, 0),
      'last_call_date', v_u.last_call_date
    ),
    'positions', coalesce(v_holds, '[]'::jsonb)
  );
end;
$$;

grant execute on function public.get_top_owners(text) to authenticated;
grant execute on function public.get_my_profile() to authenticated;
