-- Card order is shared by all schedule variants of a lesson.
alter table public.classes add column card_sort_order integer
  check (card_sort_order is null or card_sort_order >= 0);

create function public.owner_save_lesson_card_order(p_store_id uuid, p_groups jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  group_data jsonb;
  group_ids uuid[];
  all_ids uuid[] := '{}';
  item_id uuid;
  group_index integer := 0;
  actual_count integer;
begin
  if auth.uid() is null or not coalesce(public.is_store_owner(p_store_id), false) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if p_groups is null or jsonb_typeof(p_groups) <> 'array' then
    raise exception 'Invalid card order' using errcode = '22023';
  end if;
  if jsonb_array_length(p_groups) not between 1 and 500 then
    raise exception 'Invalid card order' using errcode = '22023';
  end if;
  perform 1 from public.stores where id = p_store_id for update;
  if not found then raise exception 'School not found'; end if;
  perform 1 from public.classes where store_id = p_store_id and archived_at is null for update;
  for group_data in select value from jsonb_array_elements(p_groups) loop
    if jsonb_typeof(group_data) <> 'array' or jsonb_array_length(group_data) = 0 then
      raise exception 'Invalid card order' using errcode = '22023';
    end if;
    for item_id in select value::uuid from jsonb_array_elements_text(group_data) loop
      if item_id is null or item_id = any(all_ids) then
        raise exception 'Duplicate or invalid class' using errcode = '22023';
      end if;
      all_ids := array_append(all_ids, item_id);
      if cardinality(all_ids) > 500 then raise exception 'Too many classes'; end if;
    end loop;
  end loop;
  select count(*) into actual_count from public.classes
    where store_id = p_store_id and archived_at is null and id = any(all_ids);
  if actual_count <> cardinality(all_ids) or actual_count <> (
    select count(*) from public.classes where store_id = p_store_id and archived_at is null
  ) then
    raise exception 'Class list changed or access denied' using errcode = '42501';
  end if;
  for group_data in select value from jsonb_array_elements(p_groups) loop
    select array_agg(value::uuid) into group_ids from jsonb_array_elements_text(group_data);
    update public.classes set card_sort_order = group_index
      where store_id = p_store_id and id = any(group_ids) and archived_at is null;
    group_index := group_index + 1;
  end loop;
  return true;
end $$;
revoke all on function public.owner_save_lesson_card_order(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.owner_save_lesson_card_order(uuid, jsonb) to authenticated;
