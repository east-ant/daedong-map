alter table public.users add column if not exists avatar_path text;

create unique index if not exists users_nickname_unique_idx
  on public.users (lower(nickname))
  where nickname is not null;
