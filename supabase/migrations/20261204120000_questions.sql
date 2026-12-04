-- "Ask what this candidate can do for you": every question asked on /work, and the answer it got.
-- Only the ask Edge Function (service role) touches this table. Visitors' browsers never do:
-- RLS is on with no policies, and the public roles get no grants.

create table if not exists public.questions (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  question text not null check (char_length(question) between 3 and 600),
  answer text,
  -- the conversation so far, when it was a follow-up (the earlier turns, as sent)
  history jsonb,
  page text,
  -- a one-way hash of the visitor's IP: enough to rate-limit, not enough to identify anyone
  visitor text not null,
  model text,
  stop_reason text,
  input_tokens int,
  cache_read_tokens int,
  output_tokens int,
  error text,
  -- Carlos's own answer, written later in the Table Editor. Rows with approved = true are given
  -- to the bot as examples of how he answers.
  approved_answer text,
  approved boolean not null default false
);

alter table public.questions enable row level security;

revoke all on public.questions from anon, authenticated;
grant all on public.questions to service_role;
grant usage, select on all sequences in schema public to service_role;

-- rate limits look up a visitor's recent questions
create index if not exists questions_visitor_recent on public.questions (visitor, created_at desc);
create index if not exists questions_approved on public.questions (id) where approved;
