-- Zero-sum Daily Drop with staking
-- Point ledger for audit
-- Album-for-album trades
-- Messages

-- Point ledger: every point movement logged
create table if not exists public.point_ledger (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  amount numeric not null,
  reason text not null check (reason in ('DROP_STAKE', 'DROP_PAYOUT', 'GIFT_BOX', 'BUY_LICKS', 'SELL_LICKS', 'TRADE')),
  ref_id text,
  created_at timestamptz default now()
);
create index if not exists idx_point_ledger_user on public.point_ledger(user_id, created_at desc);

-- Daily drops (pooled market, zero-sum)
create table if not exists public.daily_drops (
  id uuid default gen_random_uuid() primary key,
  featured_date date not null unique,
  asset_id text not null references public.assets(id),
  status text not null default 'OPEN' check (status in ('OPEN', 'LOCKED', 'RESOLVED')),
  close_time timestamptz not null,
  result text check (result in ('HIT', 'MISS')),
  total_hit_stake numeric not null default 0,
  total_miss_stake numeric not null default 0,
  created_at timestamptz default now()
);

-- Drop predictions (one per user per drop)
create table if not exists public.drop_predictions (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  drop_id uuid not null references public.daily_drops(id) on delete cascade,
  side text not null check (side in ('HIT', 'MISS')),
  stake_amount numeric not null check (stake_amount > 0),
  created_at timestamptz default now(),
  unique(user_id, drop_id)
);
create index if not exists idx_drop_predictions_drop on public.drop_predictions(drop_id);

-- Messages (1-to-1)
create table if not exists public.messages (
  id uuid default gen_random_uuid() primary key,
  sender_id uuid not null references public.users(id) on delete cascade,
  receiver_id uuid not null references public.users(id) on delete cascade,
  text text not null check (char_length(text) <= 2000),
  created_at timestamptz default now(),
  read_at timestamptz,
  check (sender_id != receiver_id)
);
create index if not exists idx_messages_conversation on public.messages(sender_id, receiver_id, created_at desc);
create index if not exists idx_messages_receiver on public.messages(receiver_id, created_at desc);

-- Trade requests (album-for-album)
create table if not exists public.trade_requests (
  id uuid default gen_random_uuid() primary key,
  from_user_id uuid not null references public.users(id) on delete cascade,
  to_user_id uuid not null references public.users(id) on delete cascade,
  offered_album_id text not null references public.assets(id),
  offered_licks int not null check (offered_licks > 0),
  requested_album_id text not null references public.assets(id),
  requested_licks int not null check (requested_licks > 0),
  status text not null default 'PENDING' check (status in ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED')),
  created_at timestamptz default now(),
  resolved_at timestamptz,
  expires_at timestamptz not null default (now() + interval '48 hours'),
  check (from_user_id != to_user_id)
);
create index if not exists idx_trade_requests_to on public.trade_requests(to_user_id, status);
create index if not exists idx_trade_requests_from on public.trade_requests(from_user_id);

-- Add profile_picture for Top Owners
alter table public.users add column if not exists profile_picture text;

-- RLS
alter table public.point_ledger enable row level security;
alter table public.daily_drops enable row level security;
alter table public.drop_predictions enable row level security;
alter table public.messages enable row level security;
alter table public.trade_requests enable row level security;

create policy "Point ledger own" on public.point_ledger for select using (auth.uid() = user_id);
create policy "Daily drops read" on public.daily_drops for select using (true);
create policy "Drop predictions own" on public.drop_predictions for all using (auth.uid() = user_id);
create policy "Messages own" on public.messages for all using (auth.uid() = sender_id or auth.uid() = receiver_id);
create policy "Trade requests own" on public.trade_requests for all using (auth.uid() = from_user_id or auth.uid() = to_user_id);

-- Ownership ledger for trade audit
create table if not exists public.ownership_ledger (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  asset_id text not null references public.assets(id),
  amount int not null,
  reason text not null check (reason in ('BUY', 'SELL', 'TRADE_SEND', 'TRADE_RECEIVE')),
  ref_id text,
  created_at timestamptz default now()
);
create index if not exists idx_ownership_ledger_user on public.ownership_ledger(user_id, created_at desc);
alter table public.ownership_ledger enable row level security;
create policy "Ownership ledger own" on public.ownership_ledger for select using (auth.uid() = user_id);

-- Sync daily_drops from featured_drop (ensure row exists for today)
create or replace function public.ensure_daily_drop(p_date date)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_drop record;
begin
  select id into v_id from daily_drops where featured_date = p_date;
  if v_id is not null then return v_id; end if;

  select * into v_drop from featured_drop where date = p_date;
  if not found then
    return null;
  end if;

  insert into daily_drops (featured_date, asset_id, status, close_time)
  values (p_date, v_drop.asset_id, 'OPEN', v_drop.call_window_ends_at)
  returning id into v_id;
  return v_id;
end;
$$;

-- Place stake: validate, deduct, insert prediction
create or replace function public.place_drop_stake(p_side text, p_stake_amount numeric)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user_id uuid;
  v_date date;
  v_drop_id uuid;
  v_drop record;
  v_balance numeric;
  v_max_stake numeric := 10000;
  v_max_pool_pct numeric := 0.20;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;

  if p_side not in ('HIT', 'MISS') or p_stake_amount is null or p_stake_amount <= 0 then
    return jsonb_build_object('ok', false, 'error', 'Invalid side or stake');
  end if;

  v_date := (now() at time zone 'utc')::date;
  v_drop_id := ensure_daily_drop(v_date);
  if v_drop_id is null then
    return jsonb_build_object('ok', false, 'error', 'No daily drop');
  end if;

  select * into v_drop from daily_drops where id = v_drop_id for update;
  if v_drop.status != 'OPEN' then
    return jsonb_build_object('ok', false, 'error', 'Drop not open');
  end if;

  if now() >= v_drop.close_time then
    update daily_drops set status = 'LOCKED' where id = v_drop_id;
    return jsonb_build_object('ok', false, 'error', 'Call window closed');
  end if;

  if exists (select 1 from drop_predictions where user_id = v_user_id and drop_id = v_drop_id) then
    return jsonb_build_object('ok', false, 'error', 'Already staked');
  end if;

  select points into v_balance from users where id = v_user_id for update;
  if v_balance < p_stake_amount then
    return jsonb_build_object('ok', false, 'error', 'Insufficient balance');
  end if;

  -- Anti-whale: max 20% of pool
  if v_drop.total_hit_stake + v_drop.total_miss_stake > 0 then
    if p_stake_amount > (v_drop.total_hit_stake + v_drop.total_miss_stake) * v_max_pool_pct then
      return jsonb_build_object('ok', false, 'error', 'Stake exceeds 20% of pool');
    end if;
  end if;

  if p_stake_amount > v_max_stake then
    return jsonb_build_object('ok', false, 'error', 'Max stake 10,000');
  end if;

  -- Deduct
  update users set points = points - p_stake_amount, updated_at = now() where id = v_user_id;
  insert into point_ledger (user_id, amount, reason, ref_id) values (v_user_id, -p_stake_amount, 'DROP_STAKE', v_drop_id::text);

  -- Insert prediction
  insert into drop_predictions (user_id, drop_id, side, stake_amount) values (v_user_id, v_drop_id, p_side, p_stake_amount);

  -- Update pool
  if p_side = 'HIT' then
    update daily_drops set total_hit_stake = total_hit_stake + p_stake_amount where id = v_drop_id;
  else
    update daily_drops set total_miss_stake = total_miss_stake + p_stake_amount where id = v_drop_id;
  end if;

  return jsonb_build_object('ok', true, 'dropId', v_drop_id, 'side', p_side, 'stake', p_stake_amount, 'newBalance', (select points from users where id = v_user_id));
exception
  when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'Already staked');
end;
$$;

-- Resolve drop: zero-sum redistribution
create or replace function public.resolve_drop_zero_sum(p_date date default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_date date;
  v_drop record;
  v_asset record;
  v_featured record;
  v_result text;
  v_win_pool numeric;
  v_lose_pool numeric;
  v_pred record;
  v_share numeric;
  v_payout numeric;
  v_remainder numeric := 0;
  v_total_payout numeric := 0;
begin
  v_date := coalesce(p_date, (now() at time zone 'utc')::date);

  select * into v_drop from daily_drops where featured_date = v_date for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'No drop');
  end if;

  if v_drop.status = 'RESOLVED' then
    return jsonb_build_object('ok', true, 'resolved', true, 'skipped', true);
  end if;

  select * into v_featured from featured_drop where date = v_date;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'No featured drop');
  end if;
  if now() < v_featured.reveal_at then
    return jsonb_build_object('ok', false, 'error', 'Reveal not yet');
  end if;

  -- Lock
  update daily_drops set status = 'LOCKED' where id = v_drop.id;

  -- Determine outcome: same logic as resolve_daily_drop (compare to snapshot)
  select * into v_asset from assets where id = v_drop.asset_id;
  if v_asset.popularity > (v_featured.base_price_snapshot * 10) or coalesce(v_asset.base_price, 1) > v_featured.base_price_snapshot then
    v_result := 'HIT';
  else
    v_result := 'MISS';
  end if;

  if v_result = 'HIT' then
    v_win_pool := v_drop.total_hit_stake;
    v_lose_pool := v_drop.total_miss_stake;
  else
    v_win_pool := v_drop.total_miss_stake;
    v_lose_pool := v_drop.total_hit_stake;
  end if;

  -- If one side has zero: refund everyone
  if v_win_pool = 0 or v_lose_pool = 0 then
    for v_pred in select * from drop_predictions where drop_id = v_drop.id
    loop
      update users set points = points + v_pred.stake_amount, updated_at = now() where id = v_pred.user_id;
      insert into point_ledger (user_id, amount, reason, ref_id) values (v_pred.user_id, v_pred.stake_amount, 'DROP_PAYOUT', v_drop.id::text);
    end loop;
    update daily_drops set status = 'RESOLVED', result = v_result where id = v_drop.id;
    update featured_drop set resolved = true where date = v_date;
    return jsonb_build_object('ok', true, 'resolved', true, 'result', v_result, 'refunded', true);
  end if;

  -- Zero-sum: winners get stake + share of losing pool
  for v_pred in select * from drop_predictions where drop_id = v_drop.id and side = v_result
  loop
    v_share := v_pred.stake_amount / v_win_pool;
    v_payout := v_pred.stake_amount + round((v_share * v_lose_pool)::numeric, 2);
    v_remainder := v_remainder + ((v_share * v_lose_pool) - round((v_share * v_lose_pool)::numeric, 2));
    update users set points = points + v_payout, updated_at = now() where id = v_pred.user_id;
    insert into point_ledger (user_id, amount, reason, ref_id) values (v_pred.user_id, v_payout, 'DROP_PAYOUT', v_drop.id::text);
    v_total_payout := v_total_payout + v_payout;
  end loop;

  -- Assign remainder to first winner
  if v_remainder > 0 then
    for v_pred in select * from drop_predictions where drop_id = v_drop.id and side = v_result limit 1
    loop
      update users set points = points + v_remainder, updated_at = now() where id = v_pred.user_id;
      insert into point_ledger (user_id, amount, reason, ref_id) values (v_pred.user_id, v_remainder, 'DROP_PAYOUT', v_drop.id::text);
      exit;
    end loop;
  end if;

  update daily_drops set status = 'RESOLVED', result = v_result where id = v_drop.id;
  update featured_drop set resolved = true where date = v_date;
  return jsonb_build_object('ok', true, 'resolved', true, 'result', v_result);
end;
$$;

-- Get drop state for UI
create or replace function public.get_daily_drop_state(p_date date default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_date date;
  v_drop record;
  v_pred record;
  v_user_id uuid;
begin
  v_user_id := auth.uid();
  v_date := coalesce(p_date, (now() at time zone 'utc')::date);

  perform ensure_daily_drop(v_date);

  select * into v_drop from daily_drops where featured_date = v_date;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'No drop');
  end if;

  select * into v_pred from drop_predictions where drop_id = v_drop.id and user_id = v_user_id;

  return jsonb_build_object(
    'ok', true,
    'dropId', v_drop.id,
    'status', v_drop.status,
    'closeTime', v_drop.close_time,
    'result', v_drop.result,
    'totalHitStake', v_drop.total_hit_stake,
    'totalMissStake', v_drop.total_miss_stake,
    'mySide', v_pred.side,
    'myStake', v_pred.stake_amount,
    'hitPct', case when (v_drop.total_hit_stake + v_drop.total_miss_stake) > 0
      then round((v_drop.total_hit_stake / (v_drop.total_hit_stake + v_drop.total_miss_stake) * 100)::numeric, 1)
      else 50 end
  );
end;
$$;

-- Top 3 owners per asset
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
        'licksOwned', h.licks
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

-- Messaging: send, list conversations, get messages (rate limit via app layer)
create or replace function public.send_message(p_receiver_id uuid, p_text text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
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
  insert into messages (sender_id, receiver_id, text)
  values (auth.uid(), p_receiver_id, trim(p_text))
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

create or replace function public.get_conversations()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;
  return (
    select jsonb_build_object('ok', true, 'conversations', coalesce(jsonb_agg(c), '[]'::jsonb))
    from (
      select jsonb_build_object(
        'userId', u.id,
        'username', u.username,
        'profilePicture', u.profile_picture,
        'lastMessage', m.text,
        'lastAt', m.created_at
      ) as c
      from (
        select distinct case when sender_id = auth.uid() then receiver_id else sender_id end as other_id
        from messages
        where sender_id = auth.uid() or receiver_id = auth.uid()
      ) sub
      join users u on u.id = sub.other_id
      left join lateral (
        select text, created_at from messages
        where (sender_id = auth.uid() and receiver_id = u.id) or (sender_id = u.id and receiver_id = auth.uid())
        order by created_at desc limit 1
      ) m on true
      order by m.created_at desc nulls last
    ) conv
  );
end;
$$;

create or replace function public.get_messages(p_other_id uuid, p_limit int default 50)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;
  return (
    select jsonb_build_object('ok', true, 'messages', coalesce(jsonb_agg(m), '[]'::jsonb))
    from (
      select jsonb_build_object(
        'id', id,
        'senderId', sender_id,
        'text', text,
        'createdAt', created_at
      ) as m
      from messages
      where (sender_id = auth.uid() and receiver_id = p_other_id)
         or (sender_id = p_other_id and receiver_id = auth.uid())
      order by created_at desc
      limit least(coalesce(p_limit, 50), 100)
    ) sub
  );
end;
$$;

-- Trade: create, list, accept, decline
create or replace function public.create_trade_request(
  p_to_user_id uuid,
  p_offered_album_id text,
  p_offered_licks int,
  p_requested_album_id text,
  p_requested_licks int
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_from_licks int;
  v_to_licks int;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;
  if auth.uid() = p_to_user_id then
    return jsonb_build_object('ok', false, 'error', 'Cannot trade with self');
  end if;
  if p_offered_licks < 1 or p_requested_licks < 1 then
    return jsonb_build_object('ok', false, 'error', 'Invalid amounts');
  end if;

  select licks into v_from_licks from holdings where user_id = auth.uid() and asset_id = p_offered_album_id;
  if v_from_licks is null or v_from_licks < p_offered_licks then
    return jsonb_build_object('ok', false, 'error', 'Insufficient offered licks');
  end if;

  select licks into v_to_licks from holdings where user_id = p_to_user_id and asset_id = p_requested_album_id;
  if v_to_licks is null or v_to_licks < p_requested_licks then
    return jsonb_build_object('ok', false, 'error', 'Receiver does not have enough requested licks');
  end if;

  insert into trade_requests (from_user_id, to_user_id, offered_album_id, offered_licks, requested_album_id, requested_licks)
  values (auth.uid(), p_to_user_id, p_offered_album_id, p_offered_licks, p_requested_album_id, p_requested_licks)
  returning id into v_id;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

create or replace function public.list_trade_requests(p_filter text default 'all')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;
  return (
    select jsonb_build_object('ok', true, 'trades', coalesce(jsonb_agg(t), '[]'::jsonb))
    from (
      select jsonb_build_object(
        'id', tr.id,
        'fromUserId', tr.from_user_id,
        'toUserId', tr.to_user_id,
        'fromUsername', fu.username,
        'offeredAlbumId', tr.offered_album_id,
        'offeredLicks', tr.offered_licks,
        'requestedAlbumId', tr.requested_album_id,
        'requestedLicks', tr.requested_licks,
        'status', tr.status,
        'createdAt', tr.created_at
      ) as t
      from trade_requests tr
      join users fu on fu.id = tr.from_user_id
      where (p_filter = 'incoming' and tr.to_user_id = v_user)
         or (p_filter = 'outgoing' and tr.from_user_id = v_user)
         or (p_filter = 'all' and (tr.from_user_id = v_user or tr.to_user_id = v_user))
      order by tr.created_at desc
    ) sub
  );
end;
$$;

create or replace function public.accept_trade_request(p_trade_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_tr record;
  v_from_licks int;
  v_to_licks int;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;

  select * into v_tr from trade_requests where id = p_trade_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Trade not found');
  end if;
  if v_tr.to_user_id != auth.uid() then
    return jsonb_build_object('ok', false, 'error', 'Not your trade');
  end if;
  if v_tr.status != 'PENDING' then
    return jsonb_build_object('ok', false, 'error', 'Trade already resolved');
  end if;
  if now() > v_tr.expires_at then
    update trade_requests set status = 'CANCELLED', resolved_at = now() where id = p_trade_id;
    return jsonb_build_object('ok', false, 'error', 'Trade expired');
  end if;

  select licks into v_from_licks from holdings where user_id = v_tr.from_user_id and asset_id = v_tr.offered_album_id for update;
  select licks into v_to_licks from holdings where user_id = v_tr.to_user_id and asset_id = v_tr.requested_album_id for update;
  if v_from_licks is null or v_from_licks < v_tr.offered_licks then
    update trade_requests set status = 'CANCELLED', resolved_at = now() where id = p_trade_id;
    return jsonb_build_object('ok', false, 'error', 'Sender no longer has offered licks');
  end if;
  if v_to_licks is null or v_to_licks < v_tr.requested_licks then
    update trade_requests set status = 'CANCELLED', resolved_at = now() where id = p_trade_id;
    return jsonb_build_object('ok', false, 'error', 'You no longer have requested licks');
  end if;

  -- Atomic transfer
  update holdings set licks = licks - v_tr.offered_licks where user_id = v_tr.from_user_id and asset_id = v_tr.offered_album_id;
  delete from holdings where user_id = v_tr.from_user_id and asset_id = v_tr.offered_album_id and licks <= 0;

  update holdings set licks = licks - v_tr.requested_licks where user_id = v_tr.to_user_id and asset_id = v_tr.requested_album_id;
  delete from holdings where user_id = v_tr.to_user_id and asset_id = v_tr.requested_album_id and licks <= 0;

  insert into holdings (user_id, asset_id, licks, avg_entry_price)
  values (v_tr.to_user_id, v_tr.offered_album_id, v_tr.offered_licks, 0)
  on conflict (user_id, asset_id) do update set licks = holdings.licks + v_tr.offered_licks;

  insert into holdings (user_id, asset_id, licks, avg_entry_price)
  values (v_tr.from_user_id, v_tr.requested_album_id, v_tr.requested_licks, 0)
  on conflict (user_id, asset_id) do update set licks = holdings.licks + v_tr.requested_licks;

  -- Ledger
  insert into ownership_ledger (user_id, asset_id, amount, reason, ref_id) values
    (v_tr.from_user_id, v_tr.offered_album_id, -v_tr.offered_licks, 'TRADE_SEND', p_trade_id::text),
    (v_tr.to_user_id, v_tr.offered_album_id, v_tr.offered_licks, 'TRADE_RECEIVE', p_trade_id::text),
    (v_tr.to_user_id, v_tr.requested_album_id, -v_tr.requested_licks, 'TRADE_SEND', p_trade_id::text),
    (v_tr.from_user_id, v_tr.requested_album_id, v_tr.requested_licks, 'TRADE_RECEIVE', p_trade_id::text);

  update trade_requests set status = 'ACCEPTED', resolved_at = now() where id = p_trade_id;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.decline_trade_request(p_trade_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;
  update trade_requests set status = 'DECLINED', resolved_at = now()
  where id = p_trade_id and to_user_id = auth.uid() and status = 'PENDING';
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Trade not found or already resolved');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.ensure_daily_drop(date) to authenticated;
grant execute on function public.place_drop_stake(text, numeric) to authenticated;
grant execute on function public.get_daily_drop_state(date) to authenticated;
grant execute on function public.get_top_owners(text) to authenticated;
grant execute on function public.resolve_drop_zero_sum(date) to service_role;
grant execute on function public.resolve_drop_zero_sum(date) to authenticated;
grant execute on function public.send_message(uuid, text) to authenticated;
grant execute on function public.get_conversations() to authenticated;
grant execute on function public.get_messages(uuid, int) to authenticated;
grant execute on function public.create_trade_request(uuid, text, int, text, int) to authenticated;
grant execute on function public.list_trade_requests(text) to authenticated;
grant execute on function public.accept_trade_request(uuid) to authenticated;
grant execute on function public.decline_trade_request(uuid) to authenticated;

-- Get current user points (for refresh after stake/resolve)
create or replace function public.get_my_points()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'Not authenticated');
  end if;
  return (
    select jsonb_build_object('ok', true, 'points', coalesce(points, 0))
    from users where id = auth.uid()
  );
end;
$$;
grant execute on function public.get_my_points() to authenticated;
