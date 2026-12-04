-- The ask gate, take two: limits per browser and per network, not per IP alone.
-- An office shares one IP, so limiting by IP let a few coworkers lock out everyone there. Each browser
-- now has its own random id (kept in its localStorage), and the network gets a looser limit of its
-- own so clearing that id doesn't buy unlimited questions.

alter table public.ask_attempts add column if not exists network text;
create index if not exists ask_attempts_network_at on public.ask_attempts (network, at desc);

-- 'ok' (and the attempt is recorded), 'visitor', 'network' or 'everyone' (which limit was hit)
create or replace function public.ask_gate_v2(
  p_visitor text,
  p_network text,
  visitor_hour int default 12,
  visitor_day int default 40,
  network_hour int default 40,
  network_day int default 120,
  all_day int default 400
) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  vh int;
  vd int;
  nh int;
  nd int;
  a int;
begin
  perform pg_advisory_xact_lock(hashtext(p_network));

  select count(*) filter (where at > now() - interval '1 hour'), count(*)
    into vh, vd
    from ask_attempts
    where visitor = p_visitor and at > now() - interval '1 day';
  if vh >= visitor_hour or vd >= visitor_day then
    return 'visitor';
  end if;

  select count(*) filter (where at > now() - interval '1 hour'), count(*)
    into nh, nd
    from ask_attempts
    where network = p_network and at > now() - interval '1 day';
  if nh >= network_hour or nd >= network_day then
    return 'network';
  end if;

  select count(*) into a from ask_attempts where at > now() - interval '1 day';
  if a >= all_day then
    return 'everyone';
  end if;

  insert into ask_attempts (visitor, network) values (p_visitor, p_network);
  delete from ask_attempts where at < now() - interval '2 days';
  return 'ok';
end;
$$;

revoke execute on function public.ask_gate_v2(text, text, int, int, int, int, int) from public, anon, authenticated;
grant execute on function public.ask_gate_v2(text, text, int, int, int, int, int) to service_role;

-- the old one-key gate is no longer called
drop function if exists public.ask_gate(text, int, int, int);
