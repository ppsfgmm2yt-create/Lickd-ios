-- Auth: auto-create public.users on signup, get_my_profile RPC

-- Trigger: create public.users row when new auth user signs up
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_username text;
begin
  v_username := coalesce(
    nullif(trim(new.raw_user_meta_data->>'username'), ''),
    split_part(new.email, '@', 1),
    'user_' || substr(new.id::text, 1, 8)
  );
  if length(v_username) < 2 then
    v_username := 'user_' || substr(new.id::text, 1, 8);
  end if;
  insert into public.users (id, username)
  values (new.id, v_username)
  on conflict (id) do update set username = excluded.username;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Get full profile: user + holdings (for hydration after sign-in)
create or replace function public.get_my_profile()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user_id uuid;
  v_u record;
  v_holds jsonb;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;

  select * into v_u from users where id = v_user_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'User not found');
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object('albumId', asset_id, 'licks', licks, 'totalCost', licks * avg_entry_price)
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

-- Update username (for profile edit)
create or replace function public.update_my_username(p_username text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;
  if p_username is null or length(trim(p_username)) < 2 then
    return jsonb_build_object('ok', false, 'error', 'Username must be at least 2 characters');
  end if;
  update users set username = trim(p_username), updated_at = now() where id = auth.uid();
  if not found then return jsonb_build_object('ok', false, 'error', 'Failed'); end if;
  return jsonb_build_object('ok', true, 'username', trim(p_username));
exception
  when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'Username already taken');
end;
$$;

grant execute on function public.get_my_profile() to authenticated;
grant execute on function public.update_my_username(text) to authenticated;
