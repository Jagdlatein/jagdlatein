-- Existing Supabase services only. The new schedule starts INACTIVE.
-- Raw credentials are generated inside Postgres and remain in encrypted Vault.
BEGIN;
SET LOCAL search_path=pg_catalog,public,pg_temp;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
CREATE SCHEMA IF NOT EXISTS revier_private AUTHORIZATION postgres;
REVOKE ALL ON SCHEMA revier_private FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON SCHEMA net FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA net FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA net FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON SCHEMA cron FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA net,cron TO postgres;
GRANT ALL ON ALL TABLES IN SCHEMA net TO postgres;
GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA net TO postgres;
GRANT EXECUTE ON FUNCTION net.http_get(text,jsonb,jsonb,integer) TO postgres;
DO $setup$
DECLARE token text; secret_count integer; known_hash text; client_role text;
BEGIN
  FOREACH client_role IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF has_table_privilege(client_role,'vault.decrypted_secrets','SELECT') OR
       has_any_column_privilege(client_role,'vault.decrypted_secrets','SELECT') OR
       has_table_privilege(client_role,'vault.secrets','SELECT') OR
       has_any_column_privilege(client_role,'vault.secrets','SELECT') THEN
      RAISE EXCEPTION 'JL_REVIER_SCHEDULER_VAULT_CLIENT_ACCESS';
    END IF;
  END LOOP;
  SELECT count(*) INTO secret_count FROM vault.secrets WHERE name='jagdlatein_revier_worker_bearer_v1';
  SELECT cron_key_sha256 INTO known_hash FROM public.revier_worker_control WHERE singleton FOR UPDATE;
  IF secret_count=0 AND known_hash IS NULL THEN
    token:=rtrim(translate(encode(extensions.gen_random_bytes(32),'base64'),'+/','-_'),'=');
    PERFORM vault.create_secret(token,'jagdlatein_revier_worker_bearer_v1','Jagdlatein internal Revier worker; never display or return');
    UPDATE public.revier_worker_control SET cron_key_sha256=encode(extensions.digest(token,'sha256'),'hex') WHERE singleton;
  ELSIF secret_count=1 AND known_hash IS NOT NULL THEN
    IF NOT EXISTS(SELECT 1 FROM vault.decrypted_secrets WHERE name='jagdlatein_revier_worker_bearer_v1'
      AND encode(extensions.digest(decrypted_secret,'sha256'),'hex')=known_hash) THEN
      RAISE EXCEPTION 'JL_REVIER_SCHEDULER_SECRET_MISMATCH';
    END IF;
  ELSE RAISE EXCEPTION 'JL_REVIER_SCHEDULER_UNEXPECTED_SECRET_STATE'; END IF;
END $setup$;
CREATE OR REPLACE FUNCTION revier_private.request_worker(p_mode text)
RETURNS bigint LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,pg_temp AS $request$
DECLARE token text; request_id bigint;
BEGIN
  IF p_mode IS NULL OR p_mode NOT IN ('probe','monitor','drain') THEN RAISE EXCEPTION 'JL_REVIER_WORKER_MODE'; END IF;
  IF p_mode<>'probe' AND NOT coalesce((SELECT enabled FROM public.revier_worker_settings WHERE singleton),false) THEN RETURN null; END IF;
  IF (SELECT count(*) FROM vault.secrets WHERE name='jagdlatein_revier_worker_bearer_v1')<>1 THEN
    RAISE EXCEPTION 'JL_REVIER_SCHEDULER_SECRET_UNAVAILABLE';
  END IF;
  SELECT decrypted_secret INTO token FROM vault.decrypted_secrets WHERE name='jagdlatein_revier_worker_bearer_v1';
  IF token IS NULL OR token !~ '^[A-Za-z0-9_-]{43}$' OR NOT coalesce((SELECT cron_key_sha256=encode(extensions.digest(token,'sha256'),'hex') FROM public.revier_worker_control WHERE singleton),false) THEN
    RAISE EXCEPTION 'JL_REVIER_SCHEDULER_SECRET_MISMATCH';
  END IF;
  SELECT net.http_get(
    url:='https://jagdlatein.de/api/internal/revier-notifications',
    params:=jsonb_build_object('mode',p_mode),
    headers:=jsonb_build_object('Authorization','Bearer '||token,'Accept','application/json'),
    timeout_milliseconds:=55000
  ) INTO request_id;
  RETURN request_id;
END $request$;
CREATE OR REPLACE FUNCTION revier_private.revier_tick()
RETURNS bigint LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,pg_temp AS $tick$
DECLARE mode text;
BEGIN
  SELECT CASE WHEN (last_monitor_at IS NULL OR last_monitor_at<=clock_timestamp()-interval '15 minutes') AND
    NOT EXISTS(SELECT 1 FROM public.revier_worker_control WHERE singleton AND monitor_started_at>clock_timestamp()-interval '10 minutes')
    THEN 'monitor' ELSE 'drain' END
    INTO mode FROM public.revier_worker_settings WHERE singleton AND enabled;
  IF mode IS NULL THEN RETURN null; END IF;
  RETURN revier_private.request_worker(mode);
END $tick$;
REVOKE ALL ON FUNCTION revier_private.request_worker(text),revier_private.revier_tick() FROM PUBLIC,anon,authenticated,service_role;
DO $schedule$
DECLARE existing record; new_id bigint;
BEGIN
  SELECT * INTO existing FROM cron.job WHERE jobname='jagdlatein-revier-worker-v1';
  IF FOUND THEN
    IF existing.command IS DISTINCT FROM 'SELECT revier_private.revier_tick();' OR existing.schedule IS DISTINCT FROM '* * * * *' OR existing.username IS DISTINCT FROM 'postgres' THEN
      RAISE EXCEPTION 'JL_REVIER_SCHEDULER_JOB_COLLISION';
    END IF;
  ELSE
    SELECT cron.schedule('jagdlatein-revier-worker-v1','* * * * *','SELECT revier_private.revier_tick();') INTO new_id;
    PERFORM cron.alter_job(new_id,active:=false);
  END IF;
END $schedule$;
COMMIT;
