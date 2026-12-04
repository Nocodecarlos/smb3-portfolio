-- The second lock on the ask box (the first is the monthly spend limit in the Anthropic Console).
-- Every question is let in or turned away here, in the database, before Claude is ever called:
-- each attempt is recorded first, so a burst of simultaneous questions can't slip past the count.

create table if not exists public.ask_attempts (
  id bigint generated always as identity primary key,
  visitor text not null, -- the same one-way hash as questions.visitor
  at timestamptz not null default now()
);

alter table public.ask_attempts enable row level security;
revoke all on public.ask_attempts from anon, authenticated;
grant all on public.ask_attempts to service_role;
grant usage, select on all sequences in schema public to service_role;

create index if not exists ask_attempts_visitor_at on public.ask_attempts (visitor, at desc);
create index if not exists ask_attempts_at on public.ask_attempts (at);

-- 'ok' (and the attempt is recorded), 'visitor' (this visitor hit a limit) or 'everyone' (the daily cap for all)
create or replace function public.ask_gate(
  p_visitor text,
  per_hour int default 8,
  per_day int default 25,
  all_day int default 300
) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  h int;
  d int;
  a int;
begin
  -- one visitor's questions are checked one at a time
  perform pg_advisory_xact_lock(hashtext(p_visitor));

  select count(*) filter (where at > now() - interval '1 hour'), count(*)
    into h, d
    from ask_attempts
    where visitor = p_visitor and at > now() - interval '1 day';
  if h >= per_hour or d >= per_day then
    return 'visitor';
  end if;

  select count(*) into a from ask_attempts where at > now() - interval '1 day';
  if a >= all_day then
    return 'everyone';
  end if;

  insert into ask_attempts (visitor) values (p_visitor);
  -- attempts older than two days no longer count toward anything
  delete from ask_attempts where at < now() - interval '2 days';
  return 'ok';
end;
$$;

revoke execute on function public.ask_gate(text, int, int, int) from public, anon, authenticated;
grant execute on function public.ask_gate(text, int, int, int) to service_role;
