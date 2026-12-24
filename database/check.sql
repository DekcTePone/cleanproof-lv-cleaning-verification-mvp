-- Checks the CleanProof database. It only reads settings: no request is shown or changed.
-- Run it after setup.sql, and again whenever something was changed. Every line must say OK.
-- "relation cron.job does not exist" means that setup.sql has not been run.
with things as (
  select to_regnamespace('cleanproof')::oid as area,
         to_regclass('cleanproof.requests')::oid as requests,
         to_regprocedure('public.save_demo_request(uuid,text,text,text,text,text,text)')::oid as save,
         to_regprocedure('cleanproof.delete_old_requests()')::oid as clean
), keys as (
  -- What the public key and the website's secret key turn into. Rights given to everyone count as theirs.
  select rolname::name as role, rolname = 'service_role' as website
    from pg_roles where rolname in ('anon', 'authenticated', 'service_role')
), job as (
  select j.* from cron.job j where j.jobname = 'cleanproof-delete-old-requests'
), last_run as (
  select d.status from cron.job_run_details d join job using (jobid)
   where d.status in ('succeeded', 'failed') order by d.runid desc limit 1
), checks (place, name, fine) as (
  select 1, 'Table for requests exists', requests is not null from things
  union all
  select 2, 'No key can open the private area',
         (select count(*) = 3 and not bool_or(has_schema_privilege(role, area, 'usage, create')) from keys) from things
  union all
  select 3, 'No key can read, change or delete requests',
         (select count(*) = 3 and not bool_or(
            has_table_privilege(role, requests, 'select, insert, update, delete, truncate, references, trigger')
            or has_any_column_privilege(role, requests, 'select, insert, update, references')) from keys) from things
  union all
  select 4, 'Row protection is on, without exceptions',
         (select c.relrowsecurity from pg_class c where c.oid = requests)
         and not exists (select from pg_policy p where p.polrelid = requests) from things
  union all
  select 5, 'The website key can add a request',
         (select bool_and(has_function_privilege(role, save, 'execute')) from keys where website) from things
  union all
  select 6, 'The public key cannot add a request',
         (select not bool_or(has_function_privilege(role, save, 'execute')) from keys where not website) from things
  union all
  select 7, 'Saving works with fixed names and the owner''s rights',
         (select p.prosecdef and p.proconfig = array['search_path=""'] from pg_proc p where p.oid = save) from things
  union all
  select 8, 'No key can start the deletion',
         (select not bool_or(has_function_privilege(role, clean, 'execute')) from keys) from things
  union all
  select 9, 'Old requests are deleted every night',
         (select count(*) = 1 and bool_and(active and schedule = '17 3 * * *' and database = current_database()
            and username = current_user and command = 'select cleanproof.delete_old_requests()') from job)
  union all
  select 10, 'The last deletion worked, or none has run yet',
         coalesce((select status = 'succeeded' from last_run), true)
)
select name as "Check", case when fine then 'OK' else 'PROBLEM' end as "Result"
  from checks
 order by place;
