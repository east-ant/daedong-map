create table public.titles (
  id uuid primary key default gen_random_uuid(),
  category_code text not null,
  required_confirmed_count integer not null check (required_confirmed_count in (1, 5, 10)),
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (category_code, required_confirmed_count)
);

create table public.user_titles (
  user_id uuid not null references public.users(id) on delete cascade,
  title_id uuid not null references public.titles(id) on delete cascade,
  acquired_at timestamptz not null default now(),
  primary key (user_id, title_id)
);

alter table public.users add column if not exists selected_title_id uuid references public.titles(id) on delete set null;

insert into public.titles (category_code, required_confirmed_count, name)
values
  ('smoking', 1, '불좀빌려주세요'), ('smoking', 5, '파이리'), ('smoking', 10, '인간 가습기'),
  ('toilet', 1, '사람 있어요'), ('toilet', 5, '대변인'), ('toilet', 10, '왕좌의 게임'),
  ('water', 1, '물은 셀프'), ('water', 5, '물 소믈리에'), ('water', 10, '물먹는 하마'),
  ('bike_rack', 1, '보조바퀴'), ('bike_rack', 5, '엄복동'), ('bike_rack', 10, '분노의 질주'),
  ('dog_waste_bag', 1, '우리 개는 안 물어요'), ('dog_waste_bag', 5, '세상에 나쁜 개는 없다'), ('dog_waste_bag', 10, '강형욱'),
  ('trash', 1, 'CCTV 촬영 중'), ('trash', 5, '월-E'), ('trash', 10, '환경부 장관')
on conflict (category_code, required_confirmed_count) do update set name = excluded.name, is_active = true;

create or replace function public.grant_titles_for_confirmed_marker()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_category_code text;
  v_count integer;
begin
  if new.status <> 'confirmed' or old.status = 'confirmed' then return new; end if;
  select code into v_category_code from public.categories where id = new.category_id;
  select count(*)::integer into v_count
  from public.markers
  where created_by = new.created_by and category_id = new.category_id and status = 'confirmed';

  insert into public.user_titles (user_id, title_id)
  select new.created_by, t.id
  from public.titles t
  where t.category_code = v_category_code
    and t.is_active
    and t.required_confirmed_count <= v_count
  on conflict (user_id, title_id) do nothing;
  return new;
end;
$$;

drop trigger if exists markers_grant_titles_trigger on public.markers;
create trigger markers_grant_titles_trigger
after update of status on public.markers
for each row execute function public.grant_titles_for_confirmed_marker();
