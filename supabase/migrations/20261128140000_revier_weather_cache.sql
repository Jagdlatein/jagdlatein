-- Coarse public model forecasts only: no account, email, territory or GPS record.
begin;
create table if not exists public.revier_weather_cache (
  point_key text primary key,
  lat numeric(4,2) not null check (lat between 45 and 56),
  lon numeric(4,2) not null check (lon between 5 and 18),
  payload jsonb check (payload is null or (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 65536)),
  fetched_at timestamptz,
  checked_at timestamptz,
  next_fetch_at timestamptz not null default '-infinity',
  last_modified text check (last_modified is null or (length(last_modified) <= 128 and last_modified !~ E'[\\r\\n]')),
  lease uuid,
  lease_until timestamptz,
  response_metadata_pending boolean not null default false,
  accessed_at timestamptz not null default clock_timestamp(),
  check (point_key = to_char(lat, 'FM00.00') || ',' || to_char(lon, 'FM00.00'))
);
create table if not exists public.revier_weather_gate (id boolean primary key default true check (id), next_request_at timestamptz not null default '-infinity');
-- A rotating server-computed daily hash only; no account or point association.
create table if not exists public.revier_weather_usage (
  actor_key text primary key check (actor_key ~ '^[a-f0-9]{64}$'),
  requests integer not null default 0 check (requests between 0 and 120),
  new_points integer not null default 0 check (new_points between 0 and 12),
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists revier_weather_active_lease on public.revier_weather_cache(lease_until) where lease is not null;
insert into public.revier_weather_gate(id) values(true) on conflict do nothing;
alter table public.revier_weather_cache enable row level security;
alter table public.revier_weather_gate enable row level security;
alter table public.revier_weather_usage enable row level security;
revoke all on public.revier_weather_cache, public.revier_weather_gate, public.revier_weather_usage from public, anon, authenticated, service_role;

create or replace function public.claim_revier_weather(p_lat numeric, p_lon numeric,p_actor text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare v_now timestamptz; v_key text; v_row public.revier_weather_cache%rowtype; v_gate timestamptz; v_lease uuid; v_exists boolean; v_usage public.revier_weather_usage%rowtype;
begin
  if p_lat is null or p_lon is null or p_lat != round(p_lat,2) or p_lon != round(p_lon,2) or p_lat not between 45 and 56 or p_lon not between 5 and 18 then raise exception 'JL_WEATHER_POINT'; end if;
  if p_actor is null or p_actor !~ '^[a-f0-9]{64}$' then raise exception 'JL_WEATHER_ACTOR'; end if;
  v_key := to_char(p_lat,'FM00.00') || ',' || to_char(p_lon,'FM00.00');
  select next_request_at into v_gate from public.revier_weather_gate where id=true for update;
  if not found then raise exception 'JL_WEATHER_GATE'; end if;
  delete from public.revier_weather_usage where actor_key in (select actor_key from public.revier_weather_usage where created_at < clock_timestamp()-interval '48 hours' limit 100);
  insert into public.revier_weather_usage(actor_key) values(p_actor) on conflict do nothing;
  select * into v_usage from public.revier_weather_usage where actor_key=p_actor for update;
  if v_usage.requests >= 120 then return jsonb_build_object('state','limited'); end if;
  update public.revier_weather_usage set requests=requests+1 where actor_key=p_actor;
  delete from public.revier_weather_cache where point_key in (select point_key from public.revier_weather_cache where accessed_at < clock_timestamp() - interval '7 days' and next_fetch_at < clock_timestamp() and coalesce(lease_until,'-infinity') < clock_timestamp() limit 100);
  select * into v_row from public.revier_weather_cache where point_key=v_key for update;
  v_exists := found;
  v_now := clock_timestamp();
  if v_exists then
    update public.revier_weather_cache set accessed_at=v_now where point_key=v_key;
    if v_row.response_metadata_pending then
      if v_row.payload is not null then return jsonb_build_object('state','cached','payload',v_row.payload,'checkedAt',v_row.checked_at,'nextFetchAt',v_row.next_fetch_at); end if;
      if v_row.lease_until > v_now then return jsonb_build_object('state','waiting'); end if;
      return jsonb_build_object('state','unavailable');
    end if;
    if v_row.next_fetch_at > v_now then
      if v_row.payload is not null then return jsonb_build_object('state','cached','payload',v_row.payload,'checkedAt',v_row.checked_at,'nextFetchAt',v_row.next_fetch_at); end if;
      return jsonb_build_object('state','waiting','nextFetchAt',v_row.next_fetch_at);
    end if;
    if v_row.lease_until > v_now then return jsonb_build_object('state','waiting'); end if;
  end if;
  -- One upstream job at a time also bounds delayed request starts and the
  -- at-most-three HTTP hops of an allowed same-provider redirect chain.
  if exists(select 1 from public.revier_weather_cache where lease is not null and lease_until>v_now) then return jsonb_build_object('state','waiting'); end if;
  v_now := clock_timestamp();
  if v_gate > v_now then return jsonb_build_object('state','waiting'); end if;
  -- A paused or already occupied provider job must not allocate new point rows.
  if not v_exists then
    if v_usage.new_points >= 12 then return jsonb_build_object('state','limited'); end if;
    if (select count(*) from public.revier_weather_cache) >= 10000 then return jsonb_build_object('state','unavailable'); end if;
    insert into public.revier_weather_cache(point_key,lat,lon) values(v_key,p_lat,p_lon);
    update public.revier_weather_usage set new_points=new_points+1 where actor_key=p_actor;
    select * into v_row from public.revier_weather_cache where point_key=v_key;
  end if;
  update public.revier_weather_gate set next_request_at=v_now+interval '200 milliseconds' where id=true;
  v_lease := gen_random_uuid();
  -- Reserve the full minimum interval before HTTP, including crashes/failures.
  update public.revier_weather_cache set lease=v_lease, lease_until=v_now+interval '30 seconds', next_fetch_at=v_now+interval '3 hours',response_metadata_pending=true where point_key=v_key;
  return jsonb_build_object('state','fetch','key',v_key,'lease',v_lease,'leaseUntil',v_now+interval '30 seconds','payload',v_row.payload,'lastModified',v_row.last_modified);
end $$;

create or replace function public.begin_revier_weather_response(p_key text,p_lease uuid)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  update public.revier_weather_cache set response_metadata_pending=true
    where point_key=p_key and lease=p_lease and p_lease is not null and lease_until>clock_timestamp();
  if not found then raise exception 'JL_WEATHER_LEASE'; end if;
end $$;

create or replace function public.reserve_revier_weather_expiry(p_key text,p_lease uuid,p_expires timestamptz)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  update public.revier_weather_cache set next_fetch_at=greatest(next_fetch_at,clock_timestamp()+interval '3 hours',coalesce(p_expires,clock_timestamp())),response_metadata_pending=false
    where point_key=p_key and lease=p_lease and p_lease is not null and lease_until>clock_timestamp();
  if not found then raise exception 'JL_WEATHER_LEASE'; end if;
end $$;

create or replace function public.finish_revier_weather(p_key text,p_lease uuid,p_payload jsonb,p_expires timestamptz,p_last_modified text,p_not_modified boolean)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare v_now timestamptz := clock_timestamp(); v_row public.revier_weather_cache%rowtype;
begin
  select * into v_row from public.revier_weather_cache where point_key=p_key for update;
  if not found or p_lease is null or v_row.lease is null or v_row.lease_until is null or v_row.lease is distinct from p_lease or v_row.lease_until < v_now then raise exception 'JL_WEATHER_LEASE'; end if;
  if p_not_modified is null or (p_not_modified and v_row.payload is null) or (not p_not_modified and (p_payload is null or jsonb_typeof(p_payload)!='object' or octet_length(p_payload::text)>65536)) or
    (p_last_modified is not null and (length(p_last_modified)>128 or p_last_modified ~ E'[\\r\\n]')) then raise exception 'JL_WEATHER_PAYLOAD'; end if;
  update public.revier_weather_cache set
    payload=case when p_not_modified then v_row.payload else p_payload end,
    fetched_at=case when p_not_modified then v_row.fetched_at else v_now end,
    checked_at=v_now,next_fetch_at=greatest(v_row.next_fetch_at,v_now+interval '3 hours',coalesce(p_expires,v_now)),
    last_modified=case when p_not_modified then coalesce(p_last_modified,v_row.last_modified) else p_last_modified end,lease=null,lease_until=null,response_metadata_pending=false
    where point_key=p_key returning * into v_row;
  return jsonb_build_object('payload',v_row.payload,'checkedAt',v_row.checked_at,'nextFetchAt',v_row.next_fetch_at);
end $$;
create or replace function public.pause_revier_weather(p_until timestamptz)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  update public.revier_weather_gate set next_request_at=greatest(next_request_at,clock_timestamp()+interval '1 hour',coalesce(p_until,clock_timestamp())) where id=true;
end $$;
revoke all on function public.claim_revier_weather(numeric,numeric,text), public.begin_revier_weather_response(text,uuid), public.reserve_revier_weather_expiry(text,uuid,timestamptz), public.finish_revier_weather(text,uuid,jsonb,timestamptz,text,boolean), public.pause_revier_weather(timestamptz) from public, anon, authenticated;
grant execute on function public.claim_revier_weather(numeric,numeric,text), public.begin_revier_weather_response(text,uuid), public.reserve_revier_weather_expiry(text,uuid,timestamptz), public.finish_revier_weather(text,uuid,jsonb,timestamptz,text,boolean), public.pause_revier_weather(timestamptz) to service_role;
commit;
