-- Friends API: send request, list, accept, decline, remove

-- Search users by username (for adding friends). Returns id, username. Excludes self and blocked.
create or replace function public.search_users_by_username(p_query text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;
  if p_query is null or length(trim(p_query)) < 2 then
    return jsonb_build_object('ok', false, 'error', 'Query too short');
  end if;
  return (
    select jsonb_build_object('ok', true, 'users', coalesce(jsonb_agg(u), '[]'::jsonb))
    from (
      select jsonb_build_object('id', id, 'username', username, 'rp', coalesce(rp, 0), 'streak_daily', coalesce(streak_daily, 0)) as u
      from users
      where id != auth.uid()
        and lower(username) like lower(trim(p_query) || '%')
        and not exists (
          select 1 from friends f
          where ((f.user_id = auth.uid() and f.friend_id = users.id) or (f.friend_id = auth.uid() and f.user_id = users.id))
            and f.status = 'blocked'
        )
      limit 20
    ) sub
  );
end;
$$;

-- Send friend request (by username). Creates (requester, requested, 'pending').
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

  -- Check reverse (they blocked us)
  if exists (select 1 from friends where user_id = v_target_id and friend_id = auth.uid() and status = 'blocked') then
    return jsonb_build_object('ok', false, 'error', 'User not found');
  end if;

  insert into friends (user_id, friend_id, status)
  values (auth.uid(), v_target_id, 'pending')
  on conflict (user_id, friend_id) do update set status = 'pending';

  return jsonb_build_object('ok', true);
end;
$$;

-- List accepted friends with username, rp, streak
create or replace function public.list_friends()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;
  return (
    select jsonb_build_object('ok', true, 'friends', coalesce(jsonb_agg(fr), '[]'::jsonb))
    from (
      select jsonb_build_object(
        'userId', u.id,
        'username', u.username,
        'rp', coalesce(u.rp, 0),
        'streak', coalesce(u.streak_daily, 0)
      ) as fr
      from friends f
      join users u on u.id = case when f.user_id = auth.uid() then f.friend_id else f.user_id end
      where (f.user_id = auth.uid() or f.friend_id = auth.uid())
        and f.status = 'accepted'
      order by u.rp desc
    ) sub
  );
end;
$$;

-- List pending friend requests
create or replace function public.list_friend_requests(p_direction text default 'incoming')
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;
  if p_direction not in ('incoming', 'outgoing') then
    return jsonb_build_object('ok', false, 'error', 'Invalid direction');
  end if;
  return (
    select jsonb_build_object('ok', true, 'requests', coalesce(jsonb_agg(rq), '[]'::jsonb))
    from (
      select jsonb_build_object(
        'userId', u.id,
        'username', u.username,
        'rp', coalesce(u.rp, 0),
        'streak', coalesce(u.streak_daily, 0),
        'direction', p_direction
      ) as rq
      from friends f
      join users u on u.id = case when p_direction = 'incoming' then f.user_id else f.friend_id end
      where f.status = 'pending'
        and (p_direction = 'incoming' and f.friend_id = auth.uid())
        or (p_direction = 'outgoing' and f.user_id = auth.uid())
      order by f.created_at desc
    ) sub
  );
end;
$$;

-- Accept friend request (from_user_id sent request to me)
create or replace function public.accept_friend_request(p_from_user_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;
  if p_from_user_id = auth.uid() then
    return jsonb_build_object('ok', false, 'error', 'Invalid');
  end if;

  update friends set status = 'accepted'
  where user_id = p_from_user_id and friend_id = auth.uid() and status = 'pending';
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Request not found or already resolved');
  end if;

  insert into friends (user_id, friend_id, status)
  values (auth.uid(), p_from_user_id, 'accepted')
  on conflict (user_id, friend_id) do update set status = 'accepted';

  return jsonb_build_object('ok', true);
end;
$$;

-- Decline friend request
create or replace function public.decline_friend_request(p_from_user_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;

  delete from friends
  where user_id = p_from_user_id and friend_id = auth.uid() and status = 'pending';

  return jsonb_build_object('ok', true);
end;
$$;

-- Remove friend (mutual unfriend)
create or replace function public.remove_friend(p_friend_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;

  delete from friends
  where status = 'accepted'
    and ((user_id = auth.uid() and friend_id = p_friend_id) or (user_id = p_friend_id and friend_id = auth.uid()));

  return jsonb_build_object('ok', true);
end;
$$;

-- Block user
create or replace function public.block_user(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;
  if p_user_id = auth.uid() then
    return jsonb_build_object('ok', false, 'error', 'Cannot block yourself');
  end if;

  delete from friends
  where (user_id = auth.uid() and friend_id = p_user_id) or (user_id = p_user_id and friend_id = auth.uid());

  insert into friends (user_id, friend_id, status)
  values (auth.uid(), p_user_id, 'blocked')
  on conflict (user_id, friend_id) do update set status = 'blocked';

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.search_users_by_username(text) to authenticated;
grant execute on function public.send_friend_request(text) to authenticated;
grant execute on function public.list_friends() to authenticated;
grant execute on function public.list_friend_requests(text) to authenticated;
grant execute on function public.accept_friend_request(uuid) to authenticated;
grant execute on function public.decline_friend_request(uuid) to authenticated;
grant execute on function public.remove_friend(uuid) to authenticated;
grant execute on function public.block_user(uuid) to authenticated;
