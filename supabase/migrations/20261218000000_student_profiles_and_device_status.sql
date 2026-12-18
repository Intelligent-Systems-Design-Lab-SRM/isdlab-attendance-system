do $$
declare
  role_check record;
begin
  for role_check in
    select conname
    from pg_constraint
    where conrelid = 'public.members'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%role%'
  loop
    execute format('alter table public.members drop constraint %I', role_check.conname);
  end loop;
end
$$;

alter table public.members
  add column if not exists section text,
  add column if not exists department text;

update public.members
set role = 'student'
where role = 'member';

alter table public.members
  alter column role set default 'student';

alter table public.members
  add constraint members_role_check
  check (role in ('student', 'faculty', 'admin'));

create table if not exists public.device_update_commands (
  id uuid primary key default gen_random_uuid(),
  command_type text not null default 'update_software',
  status text not null default 'requested'
    check (status in ('requested', 'running', 'succeeded', 'failed')),
  requested_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  message text
);

alter table public.device_update_commands
  add column if not exists command_type text not null default 'update_software';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.device_update_commands'::regclass
      and conname = 'device_update_commands_command_type_check'
  ) then
    alter table public.device_update_commands
      add constraint device_update_commands_command_type_check
      check (command_type in ('update_software', 'sync_time'));
  end if;
end
$$;

create unique index if not exists one_active_device_update
  on public.device_update_commands ((true))
  where status in ('requested', 'running');

alter table public.device_update_commands enable row level security;

create table if not exists public.device_status (
  id text primary key check (id = 'attendance-pi'),
  last_seen_at timestamptz not null default now(),
  device_clock_at timestamptz,
  software_version text,
  commit_hash text,
  commit_message text
);

alter table public.device_status enable row level security;

create or replace function public.touch_device_status_heartbeat()
returns trigger
language plpgsql
as $$
begin
  new.last_seen_at = now();
  return new;
end;
$$;

drop trigger if exists device_status_heartbeat_updated on public.device_status;
create trigger device_status_heartbeat_updated
before insert or update on public.device_status
for each row execute function public.touch_device_status_heartbeat();

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'device_update_commands'
  ) then
    execute 'alter publication supabase_realtime add table public.device_update_commands';
  end if;
end
$$;
