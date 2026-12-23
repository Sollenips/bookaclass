-- Sandbox only. Legacy test payments have no student or school identity.
alter table public.stripe_test_payments
  add column student_email text,
  add column school_id uuid references public.stores(id),
  add column first_enrollment boolean,
  add column test_plan text check (test_plan in ('free','premium','platinum'));

create unique index stripe_test_one_pending_enrollment
  on public.stripe_test_payments (student_email, school_id)
  where student_email is not null and school_id is not null and status in ('created','open');

create function public.stripe_test_enrollment_quote(p_email text, p_school_id uuid, p_plan text)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_email text := lower(btrim(p_email));
  v_school uuid;
  v_first boolean;
  v_discount boolean;
  v_count integer;
  v_limit integer;
begin
  if p_plan is null or p_plan not in ('free','premium','platinum') then raise exception 'invalid_test_plan'; end if;
  if v_email is null or length(v_email) > 254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    raise exception 'invalid_test_email';
  end if;
  select coalesce(s.parent_store_id, s.id) into v_school
    from public.stores s where s.id = p_school_id and s.published_at is not null;
  if v_school is null then raise exception 'invalid_test_school'; end if;
  select not exists (
    select 1 from public.stripe_test_payments p
    where p.student_email = v_email and p.school_id = v_school and p.status = 'paid'
  ) into v_first;
  select count(distinct p.school_id) into v_count from public.stripe_test_payments p
    where p.student_email = v_email and p.status in ('paid','created','open') and p.school_id is not null;
  v_limit := case p_plan when 'free' then 2 when 'premium' then 5 else null end;
  v_discount := v_first and (v_limit is null or v_count < v_limit);
  return jsonb_build_object('school_id', v_school, 'first_enrollment', v_first,
    'discount_eligible', v_discount, 'price_cents', 5000, 'discount_cents', case when v_discount then 250 else 0 end,
    'amount_cents', case when v_discount then 4750 else 5000 end,
    'fee_cents', case when v_discount then 500 else 750 end, 'school_cents', 4250);
end $$;

create function public.reserve_stripe_test_enrollment(
  p_admin_id uuid, p_email text, p_school_id uuid, p_connected_account text, p_plan text
) returns jsonb language plpgsql set search_path = '' as $$
declare
  v_email text := lower(btrim(p_email));
  v_quote jsonb;
  v_school uuid;
  v_id uuid := gen_random_uuid();
begin
  perform pg_advisory_xact_lock(hashtextextended(v_email, 0));
  v_quote := public.stripe_test_enrollment_quote(v_email, p_school_id, p_plan);
  v_school := (v_quote->>'school_id')::uuid;
  if exists (select 1 from public.stripe_test_payments p
    where p.student_email = v_email and p.school_id = v_school and p.status in ('created','open')) then
    raise exception 'test_checkout_pending';
  end if;
  insert into public.stripe_test_payments
    (id, admin_id, student_email, school_id, first_enrollment, amount_cents, fee_cents, connected_account, test_plan)
  values (v_id, p_admin_id, v_email, v_school, (v_quote->>'first_enrollment')::boolean,
    (v_quote->>'amount_cents')::integer, (v_quote->>'fee_cents')::integer, p_connected_account, p_plan);
  return v_quote || jsonb_build_object('id', v_id);
end $$;

revoke all on function public.stripe_test_enrollment_quote(text, uuid, text),
  public.reserve_stripe_test_enrollment(uuid, text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.stripe_test_enrollment_quote(text, uuid, text),
  public.reserve_stripe_test_enrollment(uuid, text, uuid, text, text) to service_role;
