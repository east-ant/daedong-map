create or replace function public.submit_feedback(
  p_marker_id uuid,
  p_voter_key text,
  p_feedback_exists boolean,
  p_is_member boolean,
  p_distance_m real,
  p_accuracy_m real,
  p_ip_hash text default null
)
returns table (
  marker_status public.marker_status,
  yes_count integer,
  no_count integer,
  changed boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_marker public.markers%rowtype;
  v_previous_status public.marker_status;
  v_min_feedback integer := (select value::integer from public.app_settings where key = 'MIN_FEEDBACK');
  v_confirm_ratio numeric := (select value::numeric from public.app_settings where key = 'CONFIRM_RATIO');
  v_remove_ratio numeric := (select value::numeric from public.app_settings where key = 'REMOVE_RATIO');
  v_recent_window integer := (select value::integer from public.app_settings where key = 'RECENT_WINDOW');
  v_revote_days integer := (select value::integer from public.app_settings where key = 'REVOTE_DAYS');
  v_total integer;
  v_yes integer;
  v_recent_total integer;
  v_recent_yes integer;
  v_recent_ratio numeric;
  v_new_status public.marker_status;
begin
  if p_distance_m < 0 or p_accuracy_m < 0 then
    raise exception using errcode = '22023', message = 'INVALID_DISTANCE';
  end if;

  select * into v_marker
  from public.markers
  where id = p_marker_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'MARKER_NOT_FOUND';
  end if;

  if v_marker.status = 'removed' then
    raise exception using errcode = 'P0001', message = 'MARKER_REMOVED';
  end if;

  if p_voter_key = 'u:' || v_marker.created_by::text then
    raise exception using errcode = 'P0001', message = 'OWN_MARKER';
  end if;

  if exists (
    select 1
    from public.feedbacks
    where marker_id = p_marker_id
      and voter_key = p_voter_key
      and created_at >= now() - make_interval(days => v_revote_days)
      and is_valid
  ) then
    raise exception using errcode = 'P0001', message = 'ALREADY_VOTED';
  end if;

  insert into public.feedbacks (
    marker_id,
    voter_key,
    is_member,
    exists,
    distance_m,
    accuracy_m,
    ip_hash
  ) values (
    p_marker_id,
    p_voter_key,
    p_is_member,
    p_feedback_exists,
    p_distance_m,
    p_accuracy_m,
    p_ip_hash
  );

  select count(*)::integer, count(*) filter (where exists)::integer
  into v_total, v_yes
  from public.feedbacks
  where marker_id = p_marker_id and is_valid;

  v_previous_status := v_marker.status;
  v_new_status := v_marker.status;

  if v_marker.status = 'pending' and v_total >= v_min_feedback then
    if v_yes::numeric / v_total >= v_confirm_ratio then
      v_new_status := 'confirmed';
    else
      v_new_status := 'removed';
    end if;
  elsif v_marker.status = 'confirmed' then
    select count(*)::integer, count(*) filter (where exists)::integer
    into v_recent_total, v_recent_yes
    from (
      select exists
      from public.feedbacks
      where marker_id = p_marker_id and is_valid
      order by created_at desc
      limit v_recent_window
    ) recent;

    if v_recent_total >= v_recent_window then
      v_recent_ratio := v_recent_yes::numeric / v_recent_total;
      if v_recent_ratio < v_remove_ratio then
        v_new_status := 'removed';
      end if;
    end if;
  end if;

  update public.markers
  set status = v_new_status,
      yes_count = v_yes,
      no_count = v_total - v_yes,
      recent_yes_ratio = case
        when v_marker.status = 'confirmed' and v_recent_total >= v_recent_window
          then v_recent_yes::numeric / v_recent_total
        else recent_yes_ratio
      end,
      last_feedback_at = now(),
      confirmed_at = case when v_new_status = 'confirmed' and confirmed_at is null then now() else confirmed_at end,
      removed_at = case when v_new_status = 'removed' and removed_at is null then now() else removed_at end,
      removed_reason = case when v_new_status = 'removed' then 'ratio'::public.marker_removed_reason else removed_reason end,
      updated_at = now()
  where id = p_marker_id;

  if v_new_status <> v_previous_status then
    insert into public.marker_status_logs (
      marker_id, from_status, to_status, reason, yes_count, no_count
    ) values (
      p_marker_id,
      v_previous_status,
      v_new_status,
      case when v_new_status = 'confirmed' then 'confirm_ratio' else 'remove_ratio' end,
      v_yes,
      v_total - v_yes
    );
  end if;

  return query select v_new_status, v_yes, v_total - v_yes, v_new_status <> v_previous_status;
end;
$$;

create or replace function public.expire_pending_markers()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pending_ttl integer := (select value::integer from public.app_settings where key = 'PENDING_TTL');
  v_min_feedback integer := (select value::integer from public.app_settings where key = 'MIN_FEEDBACK');
  v_marker public.markers%rowtype;
  v_total integer;
  v_expired integer := 0;
begin
  for v_marker in
    select *
    from public.markers
    where status = 'pending'
      and created_at < now() - make_interval(days => v_pending_ttl)
    for update
  loop
    select count(*)::integer into v_total
    from public.feedbacks
    where marker_id = v_marker.id and is_valid;

    if v_total < v_min_feedback then
      update public.markers
      set status = 'removed',
          removed_at = now(),
          removed_reason = 'expired',
          updated_at = now()
      where id = v_marker.id;

      insert into public.marker_status_logs (
        marker_id, from_status, to_status, reason, yes_count, no_count
      ) values (
        v_marker.id,
        'pending',
        'removed',
        'expired',
        v_marker.yes_count,
        v_marker.no_count
      );

      v_expired := v_expired + 1;
    end if;
  end loop;

  return v_expired;
end;
$$;

revoke all on function public.submit_feedback(uuid, text, boolean, boolean, real, real, text) from public;
revoke all on function public.expire_pending_markers() from public;
