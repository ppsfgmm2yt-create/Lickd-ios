-- Message rate limit (10/min per recipient) and block blocked users

create or replace function public.send_message(p_receiver_id uuid, p_text text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_count int;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;
  if p_receiver_id = auth.uid() then
    return jsonb_build_object('ok', false, 'error', 'Cannot message self');
  end if;
  if p_text is null or char_length(trim(p_text)) = 0 or char_length(p_text) > 2000 then
    return jsonb_build_object('ok', false, 'error', 'Invalid message');
  end if;

  -- Blocked check: cannot message if either has blocked the other
  if exists (
    select 1 from friends f
    where ((f.user_id = auth.uid() and f.friend_id = p_receiver_id) or (f.user_id = p_receiver_id and f.friend_id = auth.uid()))
      and f.status = 'blocked'
  ) then
    return jsonb_build_object('ok', false, 'error', 'Cannot send message');
  end if;

  -- Rate limit: max 10 messages to same recipient in last 60 seconds
  select count(*) into v_count from messages
  where sender_id = auth.uid() and receiver_id = p_receiver_id
    and created_at > now() - interval '60 seconds';
  if v_count >= 10 then
    return jsonb_build_object('ok', false, 'error', 'Rate limit exceeded. Try again shortly.');
  end if;

  insert into messages (sender_id, receiver_id, text)
  values (auth.uid(), p_receiver_id, trim(p_text))
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;
