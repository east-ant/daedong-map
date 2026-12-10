update public.app_settings
set value = '50', updated_at = now()
where key = 'VISIT_RADIUS';
