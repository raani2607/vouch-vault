-- Atomic fixed-window limiter called only by the server's service-role client.
create table public.growth_auth_rate_limits (
  rate_key text primary key check (rate_key ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null,
  hit_count integer not null check (hit_count > 0)
);
alter table public.growth_auth_rate_limits enable row level security;
revoke all on public.growth_auth_rate_limits from anon, authenticated;
grant all on public.growth_auth_rate_limits to service_role;

create or replace function public.consume_growth_rate_limit(
  p_rate_key text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_hits integer;
  v_now timestamptz := pg_catalog.clock_timestamp();
begin
  if p_rate_key !~ '^[0-9a-f]{64}$' or p_limit < 1 or p_limit > 100
     or p_window_seconds < 1 or p_window_seconds > 3600 then
    raise exception 'invalid rate limit parameters' using errcode = '22023';
  end if;

  insert into public.growth_auth_rate_limits as current_limit
    (rate_key, window_started_at, hit_count)
  values (p_rate_key, v_now, 1)
  on conflict (rate_key) do update
    set window_started_at = case
          when current_limit.window_started_at + (p_window_seconds * interval '1 second') <= v_now then v_now
          else current_limit.window_started_at
        end,
        hit_count = case
          when current_limit.window_started_at + (p_window_seconds * interval '1 second') <= v_now then 1
          else current_limit.hit_count + 1
        end
  returning hit_count into v_hits;

  return v_hits <= p_limit;
end;
$$;
revoke all on function public.consume_growth_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_growth_rate_limit(text, integer, integer) to service_role;
