begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c');

select public.create_room('00000000-0000-0000-0000-00000000000a', 'Ash', 'TESTAA', false);
select public.join_room('00000000-0000-0000-0000-00000000000b', 'TESTAA', 'Mira');

select ok(public.commit_game(id, null, 1, '{"rng": 42}', '[{"seat": 0}, {"seat": 1}]', false), 'start stores state and views')
  from public.rooms where code = 'TESTAA';
select is((select count(*)::int from public.player_views), 2, 'one view per seat');
select ok(not public.commit_game(id, 0, 2, '{}', '[{}, {}]', false), 'a stale version is rejected')
  from public.rooms where code = 'TESTAA';
select is((select version from public.game_states), 1, 'a rejected commit changes nothing');
select throws_ok($$ select public.join_room('00000000-0000-0000-0000-00000000000c', 'TESTAA', 'Late') $$,
  'P0001', 'That game has already started', 'no joining mid-game');
select throws_ok($$ select public.join_room('00000000-0000-0000-0000-00000000000c', 'NOROOM', 'x') $$,
  'P0001', 'No room has that code', 'unknown code');

-- Act as Mira.
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000b", "role": "authenticated"}';
select is((select count(*)::int from public.player_views), 1, 'a player sees one view');
select is((select view ->> 'seat' from public.player_views), '1', 'and it is their own');
select is((select count(*)::int from public.seats), 2, 'members see who is seated');
select throws_ok($$ select * from public.game_states $$, '42501', null, 'the full state is unreadable');
select throws_ok($$ update public.player_views set view = '{}' $$, '42501', null, 'views are read-only');
select throws_ok($$ insert into public.seats values (gen_random_uuid(), 2, auth.uid(), 'x') $$, '42501', null, 'seats cannot be written');
select throws_ok($$ select public.commit_game(gen_random_uuid(), 1, 2, '{}', '[]', false) $$, '42501', null, 'commit is server only');
select throws_ok($$ select public.join_room(auth.uid(), 'TESTAA', 'x') $$, '42501', null, 'join is server only');

-- An outsider sees nothing.
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000c", "role": "authenticated"}';
select is((select count(*)::int from public.rooms), 0, 'outsiders see no rooms');
select is((select count(*)::int from public.seats) + (select count(*)::int from public.player_views), 0, 'outsiders see no seats or views');

reset role;
set local role anon;
select throws_ok($$ select * from public.player_views $$, '42501', null, 'signed-out visitors have no access');

select * from finish();
rollback;
