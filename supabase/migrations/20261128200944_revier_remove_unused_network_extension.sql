-- Compensate only for this task's previously absent, still-unused pg_net.
-- No CASCADE, role escalation, Supabase internal-trigger edits or data reads.
BEGIN;
SET LOCAL search_path=pg_catalog,public,pg_temp;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';
DO $cleanup$
BEGIN
  IF NOT EXISTS(SELECT 1 FROM pg_extension WHERE extname='pg_net') THEN RETURN; END IF;
  IF (SELECT extversion FROM pg_extension WHERE extname='pg_net') IS DISTINCT FROM '0.19.5' OR
     EXISTS(SELECT 1 FROM public.revier_worker_settings WHERE singleton AND enabled) OR
     EXISTS(SELECT 1 FROM cron.job WHERE jobname='jagdlatein-revier-worker-v1' AND active) THEN
    RAISE EXCEPTION 'JL_REVIER_UNUSED_NETWORK_PRECONDITION';
  END IF;
  LOCK TABLE net.http_request_queue,net._http_response IN ACCESS EXCLUSIVE MODE;
  IF EXISTS(SELECT 1 FROM net.http_request_queue) OR EXISTS(SELECT 1 FROM net._http_response) OR
     EXISTS(SELECT 1 FROM cron.job WHERE command ~* 'net[[:space:]]*\.') OR
     EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
       WHERE n.nspname NOT IN('pg_catalog','information_schema','net')
       AND p.oid NOT IN('revier_private.request_worker(text)'::regprocedure,'revier_private.revier_tick()'::regprocedure,'extensions.grant_pg_net_access()'::regprocedure)
       AND p.prosrc ~* 'net[[:space:]]*\.') OR
     EXISTS(SELECT 1 FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid JOIN pg_namespace n ON n.oid=p.pronamespace
       WHERE NOT t.tgisinternal AND (n.nspname='net' OR p.prosrc ~* 'net[[:space:]]*\.')) THEN
    RAISE EXCEPTION 'JL_REVIER_NETWORK_ALREADY_USED';
  END IF;
  DROP EXTENSION pg_net RESTRICT;
END $cleanup$;
COMMIT;
