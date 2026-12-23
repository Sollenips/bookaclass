-- Plans are assigned by trusted server code. No payment or upgrade is enabled here.
create table public.member_plan_entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null check (plan in ('free','premium','platinum')),
  updated_at timestamptz not null default now()
);
alter table public.member_plan_entitlements enable row level security;
revoke all on public.member_plan_entitlements from public, anon, authenticated;
grant select, insert, update, delete on public.member_plan_entitlements to service_role;

create function public.my_member_plan() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.plan from public.member_plan_entitlements p
    where p.user_id = (select auth.uid())), 'free');
$$;
revoke all on function public.my_member_plan() from public, anon;
grant execute on function public.my_member_plan() to authenticated;

create function public.enforce_member_trial_school_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid;
  v_plan text;
  v_limit integer;
  v_count integer;
begin
  if new.kind <> 'trial' or new.status not in ('approved','confirmed')
    or new.member_id is null then return new; end if;
  if tg_op = 'UPDATE' then
    if old.kind = new.kind and old.status = new.status
      and old.member_id is not distinct from new.member_id
      and old.class_id = new.class_id then return new; end if;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('member-trial:' || new.member_id::text, 0));
  select coalesce(s.parent_store_id, s.id) into v_school
    from public.classes c join public.stores s on s.id = c.store_id where c.id = new.class_id;
  select coalesce((select p.plan from public.member_plan_entitlements p where p.user_id = new.member_id), 'free')
    into v_plan;
  v_limit := case v_plan when 'premium' then 5 when 'platinum' then null else 2 end;
  if v_limit is null or v_school is null then return new; end if;
  if exists (
    select 1 from public.bookings b join public.classes c on c.id = b.class_id
      join public.stores s on s.id = c.store_id
    where b.member_id = new.member_id and b.id <> new.id and b.kind = 'trial'
      and b.status in ('approved','confirmed') and coalesce(s.parent_store_id, s.id) = v_school
  ) then return new; end if;
  select count(distinct coalesce(s.parent_store_id, s.id)) into v_count
    from public.bookings b join public.classes c on c.id = b.class_id
      join public.stores s on s.id = c.store_id
    where b.member_id = new.member_id and b.id <> new.id and b.kind = 'trial'
      and b.status in ('approved','confirmed');
  if v_count >= v_limit then raise exception 'trial_school_limit'; end if;
  return new;
end $$;
revoke all on function public.enforce_member_trial_school_limit() from public, anon, authenticated;
create trigger member_trial_school_limit before insert or update of status, member_id, class_id, kind
  on public.bookings for each row execute function public.enforce_member_trial_school_limit();
