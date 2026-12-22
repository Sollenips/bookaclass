-- Daily aggregate counters only. No IP addresses, emails or visitor identifiers.
create table public.site_daily_metrics (
  metric_day date not null,
  metric text not null check (metric in ('page_view', 'session', 'analytics_accepted', 'analytics_declined')),
  total bigint not null default 0 check (total >= 0),
  primary key (metric_day, metric)
);

alter table public.site_daily_metrics enable row level security;
revoke all on public.site_daily_metrics from public, anon, authenticated;
grant select on public.site_daily_metrics to authenticated;
grant all on public.site_daily_metrics to service_role;
create policy admin_read_site_metrics on public.site_daily_metrics
  for select to authenticated using ((select public.is_admin()));

-- Clients may increment only the current day's predefined aggregate counters.
create function public.record_site_metric(p_metric text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_metric is null or p_metric not in ('page_view', 'session', 'analytics_accepted', 'analytics_declined') then
    raise exception 'Invalid metric' using errcode = '22023';
  end if;
  insert into public.site_daily_metrics (metric_day, metric, total)
  values ((now() at time zone 'Europe/Athens')::date, p_metric, 1)
  on conflict (metric_day, metric)
  do update set total = public.site_daily_metrics.total + 1;
end;
$$;
revoke all on function public.record_site_metric(text) from public;
grant execute on function public.record_site_metric(text) to anon, authenticated;

-- Operational counts use existing records and are available only to admins.
create function public.admin_traffic_conversions(p_days integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  period_start timestamptz;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'Forbidden' using errcode = '42501';
  end if;
  if p_days is null or p_days not in (1, 7, 30) then
    raise exception 'Invalid period' using errcode = '22023';
  end if;
  period_start := (((now() at time zone 'Europe/Athens')::date - (p_days - 1))::timestamp at time zone 'Europe/Athens');
  return jsonb_build_object(
    'members', (select count(*) from auth.users u
      where u.created_at >= period_start and u.deleted_at is null and not coalesce(u.is_anonymous, false)
      and not exists (select 1 from public.app_admins a where a.user_id = u.id)
      and not exists (select 1 from public.store_owners o where o.user_id = u.id)),
    'trials', (select count(*) from public.bookings b where b.created_at >= period_start and b.kind = 'trial'),
    'enrollments', (select count(*) from public.bookings b where b.created_at >= period_start and b.kind = 'enrollment')
  );
end;
$$;
revoke all on function public.admin_traffic_conversions(integer) from public, anon, authenticated;
grant execute on function public.admin_traffic_conversions(integer) to authenticated;
