-- Sets up the CleanProof database for demo requests. Run the whole file once, in a new project.
-- If it was run before, it stops at the first line and changes nothing.
-- Afterwards run check.sql: every line must say OK.
--
-- Who can do what:
--   The website's secret key can only add a request, through save_demo_request. It cannot read, change or delete one.
--   The public key can do nothing. Reading and changing is for the project's owner, in the dashboard.

-- 1. A private area, which the public interface does not show.
create schema cleanproof;

create table cleanproof.requests (
  id           uuid primary key,
  received_at  timestamptz not null default now(),
  company      text not null check (char_length(company) between 1 and 150),
  email        text not null check (char_length(email) <= 254 and email like '%_@_%'),
  interest     text check (interest in ('demo', 'test', 'buy')),
  locations    text check (locations in ('5', '25', '75', 'more')),
  country      text check (country in ('lv', 'lt', 'ee', 'other')),
  message      text check (char_length(message) between 1 and 1000),
  -- For the owner. A mistyped year would keep a request for too long, so future dates are refused.
  status       text not null default 'new' check (status in ('new', 'answered', 'closed')),
  last_contact date check (last_contact <= current_date + 1), -- One day more, because Riga is ahead of the database clock.
  notes        text
);
create index requests_received_at on cleanproof.requests (received_at);

alter table cleanproof.requests enable row level security;
revoke all on schema cleanproof from public, anon, authenticated, service_role;
revoke all on cleanproof.requests from public, anon, authenticated, service_role;

-- 2. The only way in. It answers 'saved', 'already-saved', 'id-used', 'limit' or 'invalid'.
create function public.save_demo_request(
  id uuid, company text, email text, interest text, locations text, country text, message text
) returns text
language plpgsql
security definer      -- Works with the owner's rights, because the key itself has none on the table.
set search_path = ''  -- Every name below is written in full, so nothing else can take its place.
as $$
declare
  sent record;
  earlier record;
begin
  select save_demo_request.company, save_demo_request.email, nullif(save_demo_request.interest, '') as interest,
         nullif(save_demo_request.locations, '') as locations, nullif(save_demo_request.country, '') as country,
         nullif(save_demo_request.message, '') as message
    into sent;

  -- One at a time, so that two requests at the same moment cannot pass the limit or be saved twice.
  perform pg_advisory_xact_lock(hashtext('cleanproof.requests'));

  select r.company, r.email, r.interest, r.locations, r.country, r.message
    into earlier
    from cleanproof.requests r
   where r.id = save_demo_request.id;
  if found then
    return case when earlier is not distinct from sent then 'already-saved' else 'id-used' end;
  end if;

  -- At most 20 an hour for the whole site.
  if (select count(*) from cleanproof.requests r where r.received_at > now() - interval '1 hour') >= 20 then
    return 'limit';
  end if;

  insert into cleanproof.requests (id, company, email, interest, locations, country, message)
  values (save_demo_request.id, sent.company, sent.email, sent.interest, sent.locations, sent.country, sent.message);
  return 'saved';
exception
  -- Without this, the database would write the refused answers into its log.
  when check_violation or not_null_violation then
    return 'invalid';
end
$$;

-- New functions are open to everyone until that is taken away.
revoke all on function public.save_demo_request(uuid, text, text, text, text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.save_demo_request(uuid, text, text, text, text, text, text) to service_role;

-- 3. Deletes requests six months after the last contact, or after the request if that is later.
create function cleanproof.delete_old_requests() returns bigint
language sql
set search_path = ''
as $$
  with deleted as (
    delete from cleanproof.requests r
     where greatest((r.received_at at time zone 'Europe/Riga')::date, r.last_contact) + interval '6 months'
           <= (now() at time zone 'Europe/Riga')::date
    returning 1
  )
  select count(*) from deleted
$$;
revoke all on function cleanproof.delete_old_requests() from public, anon, authenticated, service_role;

-- 4. Runs the deletion every night at 03:17 UTC.
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;
select cron.schedule('cleanproof-delete-old-requests', '17 3 * * *', 'select cleanproof.delete_old_requests()');

-- 5. Tells the public interface about the new function.
notify pgrst, 'reload schema';
