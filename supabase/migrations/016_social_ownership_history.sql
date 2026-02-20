-- Social ownership history: friends-only first buy-in on album detail
-- Privacy: show_drop_history_to_friends toggle; only friends with visibility ON are included

alter table public.users add column if not exists show_drop_history_to_friends boolean not null default true;

-- Fast first-buy lookup: point_ledger BUY_LICKS by asset (ref_id) and user
create index if not exists idx_point_ledger_buy_licks_asset_user_ts
  on public.point_ledger (ref_id, user_id, created_at)
  where reason = 'BUY_LICKS';

-- Returns up to 3 friends (earliest first buy) who have ever bought this asset. Excludes blocked and opted-out.
create or replace function public.get_friend_drop_history_for_asset(p_asset_id text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_me uuid;
begin
  v_me := auth.uid();
  if v_me is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;
  if p_asset_id is null or length(trim(p_asset_id)) = 0 then
    return jsonb_build_object('ok', true, 'friends', '[]'::jsonb);
  end if;

  return (
    select jsonb_build_object(
      'ok', true,
      'friends', coalesce(jsonb_agg(sub.fr order by sub.first_buy_at asc), '[]'::jsonb)
    )
    from (
      select
        jsonb_build_object(
          'userId', u.id,
          'username', u.username,
          'firstBuyAt', fb.first_buy_at
        ) as fr,
        fb.first_buy_at
      from (
        select pl.user_id, min(pl.created_at) as first_buy_at
        from point_ledger pl
        where pl.reason = 'BUY_LICKS'
          and pl.ref_id = p_asset_id
          and exists (
            select 1 from friends f
            where ((f.user_id = v_me and f.friend_id = pl.user_id) or (f.friend_id = v_me and f.user_id = pl.user_id))
              and f.status = 'accepted'
          )
          and not exists (
            select 1 from friends f where f.user_id = pl.user_id and f.friend_id = v_me and f.status = 'blocked'
          )
          and not exists (
            select 1 from friends f where f.friend_id = pl.user_id and f.user_id = v_me and f.status = 'blocked'
          )
        group by pl.user_id
      ) fb
      join users u on u.id = fb.user_id and coalesce(u.show_drop_history_to_friends, true) = true
      order by fb.first_buy_at asc
      limit 3
    ) sub
  );
end;
$$;

-- Toggle "Show my drop history to friends"
create or replace function public.update_my_drop_history_visibility(p_visible boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;
  update users set show_drop_history_to_friends = coalesce(p_visible, true) where id = auth.uid();
  return jsonb_build_object('ok', true);
end;
$$;

-- Include in get_my_profile so client can show/sync the toggle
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
      'last_call_date', v_u.last_call_date,
      'show_drop_history_to_friends', coalesce(v_u.show_drop_history_to_friends, true)
    ),
    'positions', coalesce(v_holds, '[]'::jsonb)
  );
end;
$$;

grant execute on function public.get_friend_drop_history_for_asset(text) to authenticated;
grant execute on function public.update_my_drop_history_visibility(boolean) to authenticated;
