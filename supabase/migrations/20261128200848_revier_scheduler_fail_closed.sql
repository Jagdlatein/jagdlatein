-- Managed pg_net objects can retain PUBLIC ACLs when postgres lacks grant
-- options on supabase_admin-owned objects. A successful REVOKE is not proof.
-- Never resolve the Vault bearer or enqueue HTTP unless effective ACLs pass.
BEGIN;
SET LOCAL search_path=pg_catalog,public,pg_temp;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';
DO $guard$
DECLARE
  target regprocedure := 'revier_private.request_worker(text)'::regprocedure;
  definition text := pg_get_functiondef(target);
  marker text := '  IF (SELECT count(*) FROM vault.secrets';
  guard_sql text := $body$
  IF to_regnamespace('net') IS NULL OR to_regclass('net.http_request_queue') IS NULL OR
     to_regclass('net._http_response') IS NULL OR to_regclass('net.http_request_queue_id_seq') IS NULL OR
     to_regprocedure('net.http_get(text,jsonb,jsonb,integer)') IS NULL THEN
    RAISE EXCEPTION 'JL_REVIER_SCHEDULER_NETWORK_UNAVAILABLE';
  END IF;
  IF EXISTS(SELECT 1 FROM unnest(ARRAY['anon','authenticated','service_role']) AS client_role
    WHERE has_schema_privilege(client_role,'net','USAGE') OR
      has_table_privilege(client_role,'net.http_request_queue','SELECT') OR
      has_any_column_privilege(client_role,'net.http_request_queue','SELECT') OR
      has_table_privilege(client_role,'net._http_response','SELECT') OR
      has_any_column_privilege(client_role,'net._http_response','SELECT') OR
      has_sequence_privilege(client_role,'net.http_request_queue_id_seq','USAGE,SELECT,UPDATE') OR
      has_function_privilege(client_role,'net.http_get(text,jsonb,jsonb,integer)','EXECUTE')) THEN
    RAISE EXCEPTION 'JL_REVIER_SCHEDULER_NETWORK_NOT_PRIVATE';
  END IF;
$body$;
BEGIN
  IF position('JL_REVIER_SCHEDULER_NETWORK_NOT_PRIVATE' IN definition)=0 THEN
    IF (length(definition)-length(replace(definition,marker,'')))/length(marker)<>1 THEN
      RAISE EXCEPTION 'JL_REVIER_SCHEDULER_UNEXPECTED_WRAPPER';
    END IF;
    EXECUTE replace(definition,marker,guard_sql||marker);
  END IF;
END $guard$;
UPDATE public.revier_worker_settings SET enabled=false WHERE singleton;
DO $disable$
DECLARE job record;
BEGIN
  FOR job IN SELECT jobid,command,username FROM cron.job WHERE jobname='jagdlatein-revier-worker-v1' LOOP
    IF job.command IS DISTINCT FROM 'SELECT revier_private.revier_tick();' OR job.username IS DISTINCT FROM 'postgres' THEN
      RAISE EXCEPTION 'JL_REVIER_SCHEDULER_JOB_COLLISION';
    END IF;
    PERFORM cron.alter_job(job.jobid,active:=false);
  END LOOP;
END $disable$;
COMMIT;
