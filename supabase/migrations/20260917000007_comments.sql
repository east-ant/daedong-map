create table public.marker_comments (
  id uuid primary key default gen_random_uuid(),
  marker_id uuid not null references public.markers(id) on delete cascade,
  author_id uuid not null references public.users(id),
  body varchar(500) not null check (char_length(trim(body)) > 0),
  created_at timestamptz not null default now()
);

create index marker_comments_marker_created_idx on public.marker_comments (marker_id, created_at desc);
