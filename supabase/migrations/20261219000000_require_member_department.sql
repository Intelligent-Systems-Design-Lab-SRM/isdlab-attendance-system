update public.members
set department = 'Unassigned'
where department is null
   or btrim(department) = '';

alter table public.members
  alter column department set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.members'::regclass
      and conname = 'members_department_not_blank'
  ) then
    alter table public.members
      add constraint members_department_not_blank
      check (btrim(department) <> '');
  end if;
end
$$;
