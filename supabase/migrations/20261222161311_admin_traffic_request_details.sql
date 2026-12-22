-- Administrative traffic drilldown contains no participant or contact fields.
create function public.admin_traffic_request_details(p_days integer, p_kind text, p_offset integer default 0)
returns table (request_id uuid, school_name text, class_title text, created_at timestamptz,
  status text, preferred_date text, preferred_time text)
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
  if p_days is null or p_days not in (1, 7, 30) or p_kind is null
    or p_kind not in ('trial', 'enrollment') or p_offset is null or p_offset < 0 or p_offset > 100000 then
    raise exception 'Invalid parameters' using errcode = '22023';
  end if;
  period_start := (((now() at time zone 'Europe/Athens')::date - (p_days - 1))::timestamp at time zone 'Europe/Athens');
  return query
    select b.id, coalesce(s.name::text, chr(8212)), coalesce(c.title::text, chr(8212)),
      b.created_at, b.status::text, b.preferred_date::text, b.preferred_time::text
    from public.bookings b
    left join public.classes c on c.id = b.class_id
    left join public.stores s on s.id = coalesce(b.store_id, c.store_id)
    where b.kind::text = p_kind and b.created_at >= period_start
      and b.created_at < (((now() at time zone 'Europe/Athens')::date + 1)::timestamp at time zone 'Europe/Athens')
    order by b.created_at desc, b.id
    limit 25 offset p_offset;
end;
$$;
revoke all on function public.admin_traffic_request_details(integer, text, integer) from public, anon, authenticated;
grant execute on function public.admin_traffic_request_details(integer, text, integer) to authenticated;
