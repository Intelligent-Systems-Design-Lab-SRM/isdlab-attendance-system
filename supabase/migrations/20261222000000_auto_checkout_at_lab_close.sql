create extension if not exists pg_cron;

create or replace function public.auto_checkout_open_attendance()
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  ist_today date;
  checkout_at timestamptz;
  day_start timestamptz;
begin
  ist_today := (now() at time zone 'Asia/Kolkata')::date;
  checkout_at := (ist_today + time '17:00') at time zone 'Asia/Kolkata';
  day_start := ist_today::timestamp at time zone 'Asia/Kolkata';

  with latest_today_log as (
    select distinct on (attendance.member_id)
      attendance.member_id,
      attendance.rfid_uid,
      attendance.direction
    from public.attendance_logs as attendance
    where attendance.scanned_at >= day_start
      and attendance.scanned_at <= checkout_at
    order by attendance.member_id, attendance.scanned_at desc, attendance.event_id desc
  )
  insert into public.attendance_logs (event_id, member_id, rfid_uid, direction, scanned_at)
  select gen_random_uuid(), member_id, rfid_uid, 'OUT', checkout_at
  from latest_today_log
  where direction = 'IN';
end;
$$;

revoke all on function public.auto_checkout_open_attendance() from public;
revoke all on function public.auto_checkout_open_attendance() from anon, authenticated;

do $$
declare
  existing_job record;
begin
  for existing_job in
    select jobid
    from cron.job
    where jobname = 'auto-checkout-open-attendance-5pm-ist'
  loop
    perform cron.unschedule(existing_job.jobid);
  end loop;

  perform cron.schedule(
    'auto-checkout-open-attendance-5pm-ist',
    '30 11 * * *',
    'select public.auto_checkout_open_attendance();'
  );
end;
$$;
