create table if not exists public.annotations (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id text not null,
  source_hash text not null,
  quote text not null check (length(quote) > 0),
  prefix text not null default '',
  suffix text not null default '',
  section text not null,
  start_offset integer not null check (start_offset >= 0),
  end_offset integer not null check (end_offset > start_offset),
  color text not null check (color in ('yellow', 'green', 'blue', 'pink', 'orange')),
  note text not null default '',
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  unique (user_id, document_id, id)
);

create index if not exists annotations_owner_document_idx
  on public.annotations (user_id, document_id, updated_at desc);

alter table public.annotations enable row level security;

create policy "Users read their own annotations"
  on public.annotations for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Users insert their own annotations"
  on public.annotations for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Users update their own annotations"
  on public.annotations for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "Users delete their own annotations"
  on public.annotations for delete to authenticated
  using (user_id = (select auth.uid()));

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.annotations to authenticated;

create table if not exists public.reading_state (
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id text not null,
  last_section text,
  scroll_y integer not null default 0 check (scroll_y >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, document_id)
);

alter table public.reading_state enable row level security;
create policy "Users read their own reading state"
  on public.reading_state for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Users insert their own reading state"
  on public.reading_state for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Users update their own reading state"
  on public.reading_state for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "Users delete their own reading state"
  on public.reading_state for delete to authenticated
  using (user_id = (select auth.uid()));

grant select, insert, update, delete on public.reading_state to authenticated;
