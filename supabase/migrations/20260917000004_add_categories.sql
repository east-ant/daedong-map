insert into public.categories (code, name, color, icon, sort_order)
values
  ('dog_waste_bag', '배변 봉투함', '#A16207', 'dog_waste_bag', 5),
  ('bike_rack', '자전거 거치대', '#0F766E', 'bike_rack', 6)
on conflict (code) do update set
  name = excluded.name,
  color = excluded.color,
  icon = excluded.icon,
  sort_order = excluded.sort_order,
  is_active = true;
