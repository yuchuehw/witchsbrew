-- Witch's Brew online play.
-- Rule: clients never write. All changes go through the "game" Edge Function (service role),
-- and a player can only read their own redacted view.

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  host uuid not null references auth.users (id) on delete cascade,
  variant boolean not null default false,
  status text not null default 'lobby' check (status in ('lobby', 'playing', 'finished')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.seats (
  room_id uuid not null references public.rooms (id) on delete cascade,
  seat smallint not null check (seat between 0 and 4),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 16),
  primary key (room_id, seat),
  unique (room_id, user_id)
);

-- Holds the seed, every hand and the spell order. No client access at all.
create table public.game_states (
  room_id uuid primary key references public.rooms (id) on delete cascade,
  version integer not null,
  state jsonb not null
);

create table public.player_views (
  room_id uuid not null,
  seat smallint not null,
  user_id uuid not null,
  version integer not null,
  view jsonb not null,
  primary key (room_id, seat),
  foreign key (room_id, seat) references public.seats (room_id, seat) on delete cascade
);

alter table public.rooms enable row level security;
alter table public.seats enable row level security;
alter table public.game_states enable row level security;
alter table public.player_views enable row level security;

revoke all on public.rooms, public.seats, public.game_states, public.player_views from anon, authenticated;
grant select on public.rooms, public.seats, public.player_views to authenticated;
grant all on public.rooms, public.seats, public.game_states, public.player_views to service_role;

-- security definer avoids recursive policies on seats.
create function public.is_member(p_room uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.seats where room_id = p_room and user_id = (select auth.uid()));
$$;
revoke all on function public.is_member(uuid) from public, anon;
grant execute on function public.is_member(uuid) to authenticated, service_role;

create policy "members read their room" on public.rooms for select to authenticated using (public.is_member(id));
create policy "members read seats" on public.seats for select to authenticated using (public.is_member(room_id));
create policy "players read only their own view" on public.player_views for select to authenticated using (user_id = (select auth.uid()));

create function public.create_room(p_user uuid, p_name text, p_code text, p_variant boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_room uuid;
begin
  -- Basic abuse limit for anonymous users.
  if (select count(*) from public.rooms where host = p_user and status <> 'finished' and created_at > now() - interval '1 day') >= 5 then
    raise exception 'You have too many open rooms' using errcode = 'P0001';
  end if;
  insert into public.rooms (code, host, variant) values (p_code, p_user, p_variant) returning id into v_room;
  insert into public.seats (room_id, seat, user_id, name) values (v_room, 0, p_user, p_name);
  return v_room;
end $$;

create function public.join_room(p_user uuid, p_code text, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_room public.rooms;
  v_count integer;
begin
  -- The row lock makes simultaneous joins take turns.
  select * into v_room from public.rooms where code = p_code for update;
  if not found then raise exception 'No room has that code' using errcode = 'P0001'; end if;
  if exists (select 1 from public.seats where room_id = v_room.id and user_id = p_user) then return v_room.id; end if;
  if v_room.status <> 'lobby' then raise exception 'That game has already started' using errcode = 'P0001'; end if;
  select count(*) into v_count from public.seats where room_id = v_room.id;
  if v_count >= 5 then raise exception 'That room is full' using errcode = 'P0001'; end if;
  insert into public.seats (room_id, seat, user_id, name) values (v_room.id, v_count, p_user, p_name);
  return v_room.id;
end $$;

/*
  Atomically stores a new state and every player's view.
  p_expected is null when the game starts. Returns false if someone else moved first.
*/
create function public.commit_game(p_room uuid, p_expected integer, p_version integer, p_state jsonb, p_views jsonb, p_finished boolean)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_status text;
  v_rows integer;
begin
  select status into v_status from public.rooms where id = p_room for update;
  if p_expected is null then
    -- Nobody may join between reading the seats and dealing them in.
    if v_status <> 'lobby' or jsonb_array_length(p_views) <> (select count(*) from public.seats where room_id = p_room) then
      return false;
    end if;
    insert into public.game_states (room_id, version, state) values (p_room, p_version, p_state);
  else
    update public.game_states set version = p_version, state = p_state where room_id = p_room and version = p_expected;
    get diagnostics v_rows = row_count;
    if v_rows = 0 then return false; end if;
  end if;

  insert into public.player_views (room_id, seat, user_id, version, view)
  select p_room, s.seat, s.user_id, p_version, v.value
  from jsonb_array_elements(p_views) with ordinality as v(value, n)
  join public.seats s on s.room_id = p_room and s.seat = v.n - 1
  on conflict (room_id, seat) do update set version = excluded.version, view = excluded.view;

  update public.rooms set status = case when p_finished then 'finished' else 'playing' end, updated_at = now() where id = p_room;
  return true;
end $$;

revoke all on function public.create_room(uuid, text, text, boolean) from public, anon, authenticated;
revoke all on function public.join_room(uuid, text, text) from public, anon, authenticated;
revoke all on function public.commit_game(uuid, integer, integer, jsonb, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.create_room(uuid, text, text, boolean), public.join_room(uuid, text, text),
  public.commit_game(uuid, integer, integer, jsonb, jsonb, boolean) to service_role;

-- Live updates; Realtime applies the select policies above to each subscriber.
alter publication supabase_realtime add table public.rooms, public.seats, public.player_views;
