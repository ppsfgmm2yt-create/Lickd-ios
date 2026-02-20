-- Ensure friends API functions exist (fixes "function not found in schema cache" if migration 012 was applied before tables existed)
create or replace function public.send_friend_request(p_username text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_target_id uuid;
  v_existing text;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;
  if p_username is null or length(trim(p_username)) < 2 then
    return jsonb_build_object('ok', false, 'error', 'Invalid username');
  end if;

  select id into v_target_id from users where lower(username) = lower(trim(p_username));
  if not found then
    return jsonb_build_object('ok', false, 'error', 'User not found');
  end if;
  if v_target_id = auth.uid() then
    return jsonb_build_object('ok', false, 'error', 'Cannot add yourself');
  end if;

  select status into v_existing from friends
  where user_id = auth.uid() and friend_id = v_target_id;
  if found then
    if v_existing = 'accepted' then
      return jsonb_build_object('ok', false, 'error', 'Already friends');
    end if;
    if v_existing = 'pending' then
      return jsonb_build_object('ok', false, 'error', 'Request already sent');
    end if;
    if v_existing = 'blocked' then
      return jsonb_build_object('ok', false, 'error', 'Cannot add this user');
    end if;
  end if;

  if exists (select 1 from friends where user_id = v_target_id and friend_id = auth.uid() and status = 'blocked') then
    return jsonb_build_object('ok', false, 'error', 'User not found');
  end if;

  insert into friends (user_id, friend_id, status)
  values (auth.uid(), v_target_id, 'pending')
  on conflict (user_id, friend_id) do update set status = 'pending';

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.send_friend_request(text) to authenticated;
