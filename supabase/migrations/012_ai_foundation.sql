-- 012: AI foundation. Settings, a usage log (no message content is ever stored), and quota helpers.
-- The AI key lives only in the Edge Function. The browser never sees it and never talks to the AI provider.

create table ai_settings (
  school_id uuid primary key references schools(id) on delete cascade,
  enabled boolean not null default false,                 -- master switch: AI is OFF until the administrator turns it on
  teacher_features boolean not null default true,
  student_features boolean not null default false,        -- student-facing AI stays off unless explicitly enabled
  daily_limit_teacher int not null default 30 check (daily_limit_teacher between 1 and 500),
  daily_limit_student int not null default 20 check (daily_limit_student between 1 and 200),
  monthly_token_budget bigint not null default 2000000 check (monthly_token_budget >= 10000),
  model text not null default 'claude-sonnet-5-5' check (model in ('claude-sonnet-5-5', 'claude-haiku-5-5')),
  updated_by uuid references profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
create trigger ai_settings_updated before update on ai_settings for each row execute function set_updated_at();

create table ai_usage (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  role user_role not null,
  feature text not null,
  model text not null,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  status text not null check (status in ('ok', 'error')),
  error_code text,
  latency_ms int,
  created_at timestamptz not null default now()
);
create index ai_usage_school_time_idx on ai_usage (school_id, created_at desc);
create index ai_usage_user_time_idx on ai_usage (user_id, created_at desc);

alter table ai_settings enable row level security;
alter table ai_usage enable row level security;

create policy ai_settings_admin on ai_settings for all to authenticated
  using (is_admin() and school_id = current_school_id())
  with check (is_admin() and school_id = current_school_id());
-- Only administrators can read the usage log. The Edge Function writes it with the service role.
create policy ai_usage_admin_read on ai_usage for select to authenticated
  using (is_admin() and school_id = current_school_id());

-- What can I use today? (used to show or hide AI buttons)
create or replace function ai_my_status() returns table (enabled boolean, remaining int, daily_limit int)
language plpgsql stable security definer set search_path = public as $$
declare s ai_settings%rowtype; r user_role := app_role(); lim int; used int;
begin
  select * into s from ai_settings where school_id = current_school_id();
  if not found or not s.enabled or r is null
     or (r = 'teacher' and not s.teacher_features)
     or (r = 'student' and not s.student_features) then
    return query select false, 0, 0; return;
  end if;
  lim := case r when 'teacher' then s.daily_limit_teacher when 'student' then s.daily_limit_student else 100 end;
  select count(*)::int into used from ai_usage
    where user_id = auth.uid() and created_at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';
  return query select true, greatest(lim - used, 0), lim;
end $$;

-- Tokens used by a school this month (called only by the Edge Function).
create or replace function ai_month_tokens(p_school uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(input_tokens + output_tokens), 0)::bigint from ai_usage
  where school_id = p_school and created_at >= date_trunc('month', now() at time zone 'UTC') at time zone 'UTC'
$$;

revoke all on ai_settings, ai_usage from anon;
revoke all on function ai_my_status(), ai_month_tokens(uuid) from public, anon, authenticated;
grant execute on function ai_my_status() to authenticated;
grant execute on function ai_month_tokens(uuid) to service_role;
