-- Comments on posts: short replies under a meal.
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.entries (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);

create index if not exists comments_entry_idx
  on public.comments (entry_id, created_at);

-- New tables aren't auto-exposed to the Data API, so grant explicitly.
grant select, insert, delete on public.comments to authenticated;

alter table public.comments enable row level security;

-- Same model as entries: both of you can read everything, write only your own.
create policy "comments readable by authenticated"
  on public.comments for select to authenticated using (true);
create policy "users add own comments"
  on public.comments for insert to authenticated
  with check (auth.uid() = user_id);
create policy "users delete own comments"
  on public.comments for delete to authenticated
  using (auth.uid() = user_id);

-- Stream new/deleted comments to the open app (Supabase Realtime).
do $$ begin
  alter publication supabase_realtime add table public.comments;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;
