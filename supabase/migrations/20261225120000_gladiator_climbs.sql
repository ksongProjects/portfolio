-- Gladiator leaderboard. Only the mini games server writes and reads it, over its own database connection.
create table if not exists public.gladiator_climbs (
  id uuid primary key,
  player text not null, -- fingerprint of a random key kept in the browser
  name text not null,
  floor integer not null check (floor > 0), -- floors cleared
  ticks integer not null check (ticks > 0), -- 60ths of a second spent fighting
  weapon text not null,
  version integer not null, -- of the game rules
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists gladiator_climbs_best on public.gladiator_climbs (player, floor desc, ticks, updated_at);

-- No policies: the public Supabase API can neither read nor write scores.
alter table public.gladiator_climbs enable row level security;
