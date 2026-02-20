-- MusicInvestor full schema (Real-style daily music prediction app)
-- Run in Supabase SQL Editor or via supabase db push

-- Users (extends auth.users)
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  rp int default 0,
  xp int default 0,
  level int default 1,
  points int default 10000,
  streak_daily int default 0,
  streak_correct int default 0,
  last_call_date date,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Assets (albums/tracks available for trading)
create table if not exists public.assets (
  id text primary key,
  type text not null check (type in ('album','track')),
  title text not null,
  artist text not null,
  cover_url text,
  release_date text,
  expectation_score numeric default 50,
  total_licks int not null default 10000,
  licks_sold int not null default 0,
  base_price numeric not null default 1,
  popularity numeric default 50,
  created_at timestamptz default now()
);

-- Featured drop per day
create table if not exists public.featured_drop (
  date date primary key,
  asset_id text not null references public.assets(id),
  type text not null,
  call_window_ends_at timestamptz not null,
  reveal_at timestamptz not null,
  expectation_score numeric default 50,
  base_price_snapshot numeric not null default 1
);

-- User calls (HIT/MISS on daily drop)
create table if not exists public.calls (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  featured_date date not null,
  asset_id text not null,
  call text not null check (call in ('HIT','MISS')),
  placed_at timestamptz default now(),
  resolved boolean default false,
  outcome text check (outcome in ('WIN','LOSS')),
  rp_delta int,
  xp_delta int,
  unique(user_id, featured_date)
);

-- Holdings (licks owned per user per asset)
create table if not exists public.holdings (
  user_id uuid not null references public.users(id) on delete cascade,
  asset_id text not null references public.assets(id),
  licks int not null default 0,
  avg_entry_price numeric not null default 0,
  primary key (user_id, asset_id)
);

-- Price snapshots for charts
create table if not exists public.price_snapshots (
  asset_id text not null references public.assets(id),
  ts timestamptz not null default now(),
  base_price numeric not null,
  display_price numeric not null,
  primary key (asset_id, ts)
);

-- Friends
create table if not exists public.friends (
  user_id uuid not null references public.users(id) on delete cascade,
  friend_id uuid not null references public.users(id) on delete cascade,
  status text not null default 'accepted' check (status in ('pending','accepted','blocked')),
  created_at timestamptz default now(),
  primary key (user_id, friend_id),
  check (user_id != friend_id)
);

-- Trade offers
create table if not exists public.trade_offers (
  id uuid default gen_random_uuid() primary key,
  from_user_id uuid not null references public.users(id) on delete cascade,
  to_user_id uuid not null references public.users(id) on delete cascade,
  offered_items jsonb not null default '[]',
  requested_items jsonb not null default '[]',
  expires_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending','accepted','declined','expired')),
  created_at timestamptz default now()
);

-- Boosts (tradeable effects)
create table if not exists public.boosts (
  id text primary key,
  name text not null,
  effect jsonb default '{}'
);

-- User boosts inventory
create table if not exists public.user_boosts (
  user_id uuid not null references public.users(id) on delete cascade,
  boost_id text not null references public.boosts(id),
  amount int not null default 0,
  primary key (user_id, boost_id)
);

-- Badges (achievements)
create table if not exists public.badges (
  id text primary key,
  name text not null,
  criteria jsonb default '{}'
);

-- User badges earned
create table if not exists public.user_badges (
  user_id uuid not null references public.users(id) on delete cascade,
  badge_id text not null references public.badges(id),
  earned_at timestamptz default now(),
  primary key (user_id, badge_id)
);

-- Boxes (loot drop containers)
create table if not exists public.boxes (
  id text primary key,
  name text not null,
  drop_table jsonb default '[]'
);

-- User boxes inventory
create table if not exists public.user_boxes (
  user_id uuid not null references public.users(id) on delete cascade,
  box_id text not null references public.boxes(id),
  amount int not null default 0,
  primary key (user_id, box_id)
);

-- Feed events
create table if not exists public.feed_events (
  id uuid default gen_random_uuid() primary key,
  ts timestamptz default now(),
  type text not null,
  payload jsonb default '{}'
);

-- Indexes
create index if not exists idx_calls_user_date on public.calls(user_id, featured_date);
create index if not exists idx_feed_ts on public.feed_events(ts desc);
create index if not exists idx_holdings_user on public.holdings(user_id);
create index if not exists idx_price_snapshots_asset on public.price_snapshots(asset_id, ts desc);

-- RLS
alter table public.users enable row level security;
alter table public.assets enable row level security;
alter table public.featured_drop enable row level security;
alter table public.calls enable row level security;
alter table public.holdings enable row level security;
alter table public.price_snapshots enable row level security;
alter table public.friends enable row level security;
alter table public.trade_offers enable row level security;
alter table public.boosts enable row level security;
alter table public.user_boosts enable row level security;
alter table public.badges enable row level security;
alter table public.user_badges enable row level security;
alter table public.boxes enable row level security;
alter table public.user_boxes enable row level security;
alter table public.feed_events enable row level security;

-- Policies: assets and featured_drop are public read
create policy "Assets public read" on public.assets for select using (true);
create policy "Featured drop public read" on public.featured_drop for select using (true);
create policy "Price snapshots public read" on public.price_snapshots for select using (true);
create policy "Boosts public read" on public.boosts for select using (true);
create policy "Badges public read" on public.badges for select using (true);
create policy "Boxes public read" on public.boxes for select using (true);

-- Users: read own, update own
create policy "Users select own" on public.users for select using (auth.uid() = id);
create policy "Users update own" on public.users for update using (auth.uid() = id);
create policy "Users insert own" on public.users for insert with check (auth.uid() = id);

-- Users: read friends for leaderboard
create policy "Users select friends" on public.users for select using (
  exists (select 1 from public.friends f where (f.user_id = auth.uid() and f.friend_id = users.id and f.status = 'accepted')
    or (f.friend_id = auth.uid() and f.user_id = users.id and f.status = 'accepted'))
);

-- Calls: CRUD own
create policy "Calls select own" on public.calls for select using (auth.uid() = user_id);
create policy "Calls insert own" on public.calls for insert with check (auth.uid() = user_id);

-- Holdings: CRUD own
create policy "Holdings all own" on public.holdings for all using (auth.uid() = user_id);

-- Friends: CRUD own
create policy "Friends all own" on public.friends for all using (auth.uid() = user_id or auth.uid() = friend_id);

-- Trade offers: see own, create, update
create policy "Trade offers own" on public.trade_offers for all using (auth.uid() = from_user_id or auth.uid() = to_user_id);

-- User boosts, badges, boxes: own
create policy "User boosts own" on public.user_boosts for all using (auth.uid() = user_id);
create policy "User badges own" on public.user_badges for all using (auth.uid() = user_id);
create policy "User boxes own" on public.user_boxes for all using (auth.uid() = user_id);

-- Feed: read recent (public for now, can scope to friends later)
create policy "Feed read" on public.feed_events for select using (true);

-- Service role can insert assets, featured_drop, feed (for cron/edge functions)
create policy "Assets service insert" on public.assets for insert with check (true);
create policy "Assets service update" on public.assets for update using (true);
create policy "Featured drop service insert" on public.featured_drop for insert with check (true);
create policy "Feed insert" on public.feed_events for insert with check (true);
create policy "Price snapshots insert" on public.price_snapshots for insert with check (true);

-- Trigger: create user profile on signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.users (id, username)
  values (new.id, coalesce(new.raw_user_meta_data->>'username', 'user_' || substr(new.id::text, 1, 8)));
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Seed boosts, badges, boxes
insert into public.boosts (id, name, effect) values
  ('double_xp', 'Double XP', '{"xpMultiplier": 2}'),
  ('rp_boost', 'RP Boost', '{"rpMultiplier": 1.5}')
on conflict (id) do nothing;

insert into public.badges (id, name, criteria) values
  ('early_spotter', 'Early Spotter', '{"type": "first_call"}'),
  ('fade_god', 'Fade God', '{"type": "correct_miss_streak"}'),
  ('breakout_hunter', 'Breakout Hunter', '{"type": "hit_streak"}')
on conflict (id) do nothing;

insert into public.boxes (id, name, drop_table) values
  ('common_box', 'Common Box', '[{"boost_id":"double_xp","weight":1}]'),
  ('rare_box', 'Rare Box', '[{"boost_id":"rp_boost","weight":1}]')
on conflict (id) do nothing;
