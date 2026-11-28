-- Provider authentication and an internal worker lease, not a delivery test.
-- No scheduler, secret, enabled flag or notification is activated here.
BEGIN;
SET LOCAL search_path=pg_catalog,public,pg_temp;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';
ALTER TABLE public.revier_worker_settings ADD COLUMN IF NOT EXISTS provider_checked_at timestamptz;
ALTER TABLE public.revier_worker_settings ADD COLUMN IF NOT EXISTS last_monitor_at timestamptz;
CREATE TABLE IF NOT EXISTS public.revier_worker_control (
  singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
  cron_key_sha256 text CHECK(cron_key_sha256 ~ '^[a-f0-9]{64}$'),
  run_token uuid,
  run_until timestamptz,
  run_mode text CHECK(run_mode IN ('probe','monitor','drain')),
  run_email_ready boolean NOT NULL DEFAULT false,
  run_push_ready boolean NOT NULL DEFAULT false,
  monitor_started_at timestamptz,
  drain_started_at timestamptz,
  probe_started_at timestamptz
);
INSERT INTO public.revier_worker_control(singleton) VALUES(true) ON CONFLICT DO NOTHING;
ALTER TABLE public.revier_worker_control ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.revier_worker_control FROM PUBLIC,anon,authenticated,service_role;
DO $$ DECLARE role_name text; BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
    IF has_table_privilege(role_name,'public.revier_worker_control','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR
      has_any_column_privilege(role_name,'public.revier_worker_control','SELECT,INSERT,UPDATE,REFERENCES') THEN
      RAISE EXCEPTION 'JL_REVIER_WORKER_SETUP: inherited private table privilege';
    END IF;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.authorize_revier_worker(p_sha256 text)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
  SELECT coalesce(p_sha256 ~ '^[a-f0-9]{64}$' AND
    (SELECT cron_key_sha256=p_sha256 FROM public.revier_worker_control WHERE singleton),false)
$$;
CREATE OR REPLACE FUNCTION public.begin_revier_worker_run(p_mode text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE r public.revier_worker_control%rowtype; t timestamptz:=clock_timestamp(); lease uuid:=gen_random_uuid();
BEGIN
  IF p_mode IS NULL OR p_mode NOT IN ('probe','monitor','drain') THEN RAISE EXCEPTION 'JL_REVIER_WORKER_MODE'; END IF;
  SELECT * INTO r FROM public.revier_worker_control WHERE singleton FOR UPDATE;
  IF NOT FOUND OR r.cron_key_sha256 IS NULL OR r.run_until>t OR
    (p_mode<>'probe' AND NOT coalesce((SELECT enabled FROM public.revier_worker_settings WHERE singleton),false)) OR
    (p_mode='monitor' AND r.monitor_started_at>t-interval '10 minutes') OR
    (p_mode='drain' AND r.drain_started_at>t-interval '45 seconds') OR
    (p_mode='probe' AND r.probe_started_at>t-interval '10 seconds') THEN RETURN null; END IF;
  UPDATE public.revier_worker_control SET run_token=lease,run_until=t+interval '55 seconds',run_mode=p_mode,
    run_email_ready=false,run_push_ready=false,
    monitor_started_at=CASE WHEN p_mode='monitor' THEN t ELSE monitor_started_at END,
    drain_started_at=CASE WHEN p_mode='drain' THEN t ELSE drain_started_at END,
    probe_started_at=CASE WHEN p_mode='probe' THEN t ELSE probe_started_at END WHERE singleton;
  RETURN jsonb_build_object('runToken',lease,'mode',p_mode);
END $$;
CREATE OR REPLACE FUNCTION public.revier_worker_run_current(p_run_token uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
  SELECT coalesce((SELECT run_token=p_run_token AND run_until>clock_timestamp() AND
    (run_mode='probe' OR (SELECT enabled FROM public.revier_worker_settings WHERE singleton))
    FROM public.revier_worker_control WHERE singleton),false)
$$;
CREATE OR REPLACE FUNCTION public.set_revier_worker_provider_status(p_run_token uuid,p_email_ready boolean,p_push_ready boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN
  PERFORM 1 FROM public.revier_worker_control WHERE singleton AND run_token=p_run_token AND run_until>clock_timestamp() FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE public.revier_worker_control SET run_email_ready=coalesce(p_email_ready,false),run_push_ready=coalesce(p_push_ready,false) WHERE singleton;
  UPDATE public.revier_worker_settings SET email_ready=coalesce(p_email_ready,false),push_ready=coalesce(p_push_ready,false),provider_checked_at=clock_timestamp() WHERE singleton;
  RETURN true;
END $$;
CREATE OR REPLACE FUNCTION public.record_revier_worker_source(p_run_token uuid,p_source_id text,p_country text,p_region text,p_fingerprint text,p_event_key text,p_checked_at timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN
  PERFORM 1 FROM public.revier_worker_control WHERE singleton AND run_token=p_run_token AND run_mode='monitor' AND run_until>clock_timestamp() FOR SHARE;
  IF NOT FOUND OR NOT public.revier_worker_run_current(p_run_token) THEN RAISE EXCEPTION 'JL_REVIER_WORKER_LEASE'; END IF;
  RETURN public.record_revier_source_change(p_source_id,p_country,p_region,p_fingerprint,p_event_key,p_checked_at);
END $$;
CREATE OR REPLACE FUNCTION public.claim_revier_worker_notifications(p_run_token uuid,p_limit integer,p_channels text[])
RETURNS SETOF public.revier_notification_outbox LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE r public.revier_worker_control%rowtype; channels text[];
BEGIN
  SELECT * INTO r FROM public.revier_worker_control WHERE singleton AND run_token=p_run_token AND run_mode='drain' AND run_until>clock_timestamp() FOR SHARE;
  IF NOT FOUND OR NOT public.revier_worker_run_current(p_run_token) OR p_channels IS NULL OR
    cardinality(p_channels) NOT BETWEEN 1 AND 2 OR EXISTS(SELECT 1 FROM unnest(p_channels)c WHERE c IS NULL OR c NOT IN ('email','push')) THEN RETURN; END IF;
  SELECT array_agg(c) INTO channels FROM unnest(p_channels)c WHERE (c='email' AND r.run_email_ready) OR (c='push' AND r.run_push_ready);
  IF channels IS NULL THEN RETURN; END IF;
  RETURN QUERY SELECT * FROM public.claim_revier_notification(p_limit,channels);
END $$;
CREATE OR REPLACE FUNCTION public.validate_revier_worker_notice(p_run_token uuid,p_id uuid,p_lease_token uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
  SELECT public.revier_worker_run_current(p_run_token) AND coalesce((
    SELECT c.run_mode='drain' AND CASE WHEN o.channel='email' THEN c.run_email_ready WHEN o.channel='push' THEN c.run_push_ready ELSE false END
    FROM public.revier_worker_control c CROSS JOIN public.revier_notification_outbox o WHERE c.singleton AND c.run_token=p_run_token AND o.id=p_id
  ),false) AND public.validate_revier_notification(p_id,p_lease_token)
$$;
CREATE OR REPLACE FUNCTION public.finish_revier_worker_run(p_run_token uuid,p_completed boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE mode text;
BEGIN
  SELECT run_mode INTO mode FROM public.revier_worker_control WHERE singleton AND run_token=p_run_token AND run_until>clock_timestamp() FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF p_completed AND mode<>'probe' THEN
    UPDATE public.revier_worker_settings SET last_run_at=clock_timestamp(),last_monitor_at=CASE WHEN mode='monitor' THEN clock_timestamp() ELSE last_monitor_at END WHERE singleton;
  END IF;
  UPDATE public.revier_worker_control SET run_token=null,run_until=null,run_mode=null,run_email_ready=false,run_push_ready=false WHERE singleton;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.authorize_revier_worker(text),public.begin_revier_worker_run(text),public.revier_worker_run_current(uuid),
  public.set_revier_worker_provider_status(uuid,boolean,boolean),public.record_revier_worker_source(uuid,text,text,text,text,text,timestamptz),
  public.claim_revier_worker_notifications(uuid,integer,text[]),public.validate_revier_worker_notice(uuid,uuid,uuid),public.finish_revier_worker_run(uuid,boolean)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.authorize_revier_worker(text),public.begin_revier_worker_run(text),public.revier_worker_run_current(uuid),
  public.set_revier_worker_provider_status(uuid,boolean,boolean),public.record_revier_worker_source(uuid,text,text,text,text,text,timestamptz),
  public.claim_revier_worker_notifications(uuid,integer,text[]),public.validate_revier_worker_notice(uuid,uuid,uuid),public.finish_revier_worker_run(uuid,boolean)
  TO service_role;
COMMIT;
