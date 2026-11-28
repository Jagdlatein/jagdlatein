-- Personal territories and an INACTIVE, generation-bound change-notice queue.
-- Applying this migration does not start a scheduler or send any message.
BEGIN;
SET LOCAL search_path = pg_catalog, public;
DO $$ BEGIN
  IF to_regclass('public.userprofile') IS NULL OR
    to_regprocedure('public.require_current_request_actor()') IS NULL OR
    to_regprocedure('public.require_complete_account_deletion_dependencies()') IS NULL THEN
    RAISE EXCEPTION 'JL_REVIER_SETUP: current generation-aware account setup required';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.revier_preferences (
  account_generation uuid PRIMARY KEY REFERENCES public.userprofile(account_generation) ON DELETE CASCADE,
  account_email text NOT NULL CHECK(account_email=lower(btrim(account_email))),
  settings jsonb NOT NULL CHECK(jsonb_typeof(settings)='object' AND octet_length(settings::text)<=2097152),
  revision integer NOT NULL CHECK(revision BETWEEN 1 AND 999999999),
  changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE IF NOT EXISTS public.revier_worker_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
  enabled boolean NOT NULL DEFAULT false,
  last_run_at timestamptz,
  email_ready boolean NOT NULL DEFAULT false,
  push_ready boolean NOT NULL DEFAULT false
);
INSERT INTO public.revier_worker_settings(singleton) VALUES(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS public.revier_source_snapshots (
  source_id text PRIMARY KEY CHECK(source_id ~ '^[a-z0-9-]{1,80}$'),
  fingerprint text NOT NULL CHECK(fingerprint ~ '^[a-f0-9]{64}$'),
  checked_at timestamptz NOT NULL,
  changed_at timestamptz
);
CREATE TABLE IF NOT EXISTS public.revier_notification_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key text NOT NULL CHECK(event_key ~ '^[a-f0-9]{64}$'),
  account_generation uuid NOT NULL REFERENCES public.userprofile(account_generation) ON DELETE CASCADE,
  account_email text NOT NULL CHECK(account_email=lower(btrim(account_email))),
  preference_revision integer NOT NULL,
  source_id text NOT NULL,
  source_country text NOT NULL CHECK(source_country IN ('CH','AT','DE')),
  source_region text NOT NULL CHECK(source_region ~ '^[A-Z]{1,3}$'),
  channel text NOT NULL CHECK(channel IN ('email','push')),
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sending','sent','cancelled','uncertain')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  lease_token uuid,
  claimed_at timestamptz,
  completed_at timestamptz,
  UNIQUE(event_key,account_generation,channel)
);
CREATE INDEX IF NOT EXISTS revier_outbox_pending ON public.revier_notification_outbox(created_at) WHERE status='pending';
ALTER TABLE public.revier_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.revier_worker_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.revier_source_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.revier_notification_outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.revier_preferences,public.revier_worker_settings,public.revier_source_snapshots,public.revier_notification_outbox FROM PUBLIC,anon,authenticated,service_role;
DO $$
DECLARE target text; role_name text;
BEGIN
  FOREACH target IN ARRAY ARRAY['revier_preferences','revier_worker_settings','revier_source_snapshots','revier_notification_outbox'] LOOP
    FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
      IF has_table_privilege(role_name,'public.'||target,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR
        has_any_column_privilege(role_name,'public.'||target,'SELECT,INSERT,UPDATE,REFERENCES') THEN
        RAISE EXCEPTION 'JL_REVIER_SETUP: unreviewed inherited table privilege';
      END IF;
    END LOOP;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.get_account_revier(p_email text,p_account_generation uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE h jsonb:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb; result jsonb;
BEGIN
  IF p_email IS NULL OR p_email<>lower(btrim(p_email)) OR p_account_generation IS NULL OR
    h->>'x-jagdlatein-account-email' IS DISTINCT FROM p_email OR
    h->>'x-jagdlatein-account-generation' IS DISTINCT FROM p_account_generation::text THEN RAISE EXCEPTION 'JL_REVIER_IDENTITY'; END IF;
  PERFORM public.require_current_request_actor();
  PERFORM 1 FROM public.userprofile WHERE lower(btrim(email))=p_email AND account_generation=p_account_generation FOR KEY SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'JL_REVIER_IDENTITY'; END IF;
  SELECT jsonb_build_object('settings',settings,'revision',revision) INTO result
    FROM public.revier_preferences WHERE account_generation=p_account_generation AND account_email=p_email;
  result:=coalesce(result,jsonb_build_object('settings',jsonb_build_object('version',1,'territories','[]'::jsonb,'activeId',null,'channels',jsonb_build_object('email',false,'push',false)),'revision',0));
  RETURN result || jsonb_build_object('worker',(SELECT to_jsonb(w) - 'singleton' FROM public.revier_worker_settings w WHERE singleton));
END $$;

CREATE OR REPLACE FUNCTION public.set_account_revier(p_email text,p_account_generation uuid,p_settings jsonb,p_expected_revision integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE current_revision integer; t jsonb; seen text[]:='{}';
BEGIN
  -- Reading first enforces the same signed actor headers and locks the account.
  PERFORM public.get_account_revier(p_email,p_account_generation);
  PERFORM 1 FROM public.userprofile WHERE lower(btrim(email))=p_email AND account_generation=p_account_generation FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'JL_REVIER_IDENTITY'; END IF;
  IF p_expected_revision IS NULL OR p_expected_revision NOT BETWEEN 0 AND 999999998 THEN RAISE EXCEPTION 'JL_REVIER_REVISION'; END IF;
  SELECT revision INTO current_revision FROM public.revier_preferences WHERE account_generation=p_account_generation;
  IF coalesce(current_revision,0)<>p_expected_revision THEN RAISE EXCEPTION 'JL_REVIER_REVISION'; END IF;
  IF p_settings IS NULL OR jsonb_typeof(p_settings) IS DISTINCT FROM 'object' OR octet_length(p_settings::text)>2097152 OR
    NOT(p_settings ?& ARRAY['version','territories','activeId','channels']) OR
    p_settings->>'version' IS DISTINCT FROM '1' OR jsonb_typeof(p_settings->'territories') IS DISTINCT FROM 'array' OR
    jsonb_array_length(p_settings->'territories')>10 OR jsonb_typeof(p_settings->'channels') IS DISTINCT FROM 'object' OR
    jsonb_typeof(p_settings->'channels'->'email') IS DISTINCT FROM 'boolean' OR jsonb_typeof(p_settings->'channels'->'push') IS DISTINCT FROM 'boolean' OR
    (SELECT count(*) FROM jsonb_object_keys(p_settings))<>4 OR (SELECT count(*) FROM jsonb_object_keys(p_settings->'channels'))<>2 THEN RAISE EXCEPTION 'JL_REVIER_INVALID'; END IF;
  FOR t IN SELECT value FROM jsonb_array_elements(p_settings->'territories') LOOP
    IF jsonb_typeof(t) IS DISTINCT FROM 'object' OR jsonb_typeof(t->'id') IS DISTINCT FROM 'string' OR
      char_length(t->>'id') NOT BETWEEN 1 AND 80 OR t->>'id'=ANY(seen) OR
      jsonb_typeof(t->'name') IS DISTINCT FROM 'string' OR char_length(t->>'name') NOT BETWEEN 1 AND 80 OR
      NOT coalesce(((t->>'country'='CH' AND t->>'region' IN ('ZH','BE','LU','UR','SZ','OW','NW','GL','ZG','FR','SO','BS','BL','SH','AR','AI','SG','GR','AG','TG','TI','VD','VS','NE','GE','JU')) OR
           (t->>'country'='AT' AND t->>'region' IN ('B','K','NOE','OOE','S','ST','T','V','W')) OR
           (t->>'country'='DE' AND t->>'region' IN ('BW','BY','BE','BB','HB','HH','HE','MV','NI','NW','RP','SL','SN','ST','SH','TH'))),false) THEN RAISE EXCEPTION 'JL_REVIER_INVALID'; END IF;
    seen:=array_append(seen,t->>'id');
  END LOOP;
  IF jsonb_typeof(p_settings->'activeId') NOT IN ('string','null') OR
    (p_settings->'activeId'<>'null'::jsonb AND NOT coalesce(p_settings->>'activeId'=ANY(seen),false)) THEN RAISE EXCEPTION 'JL_REVIER_INVALID'; END IF;
  INSERT INTO public.revier_preferences(account_generation,account_email,settings,revision)
    VALUES(p_account_generation,p_email,p_settings,p_expected_revision+1)
    ON CONFLICT(account_generation) DO UPDATE SET settings=excluded.settings,revision=excluded.revision,changed_at=clock_timestamp()
      WHERE revier_preferences.account_email=p_email;
  IF NOT FOUND THEN RAISE EXCEPTION 'JL_REVIER_IDENTITY'; END IF;
  -- Preferences changed or opt-out: stale queued deliveries must never reactivate.
  UPDATE public.revier_notification_outbox SET status='cancelled',completed_at=clock_timestamp()
    WHERE account_generation=p_account_generation AND status='pending';
  RETURN public.get_account_revier(p_email,p_account_generation);
END $$;

CREATE OR REPLACE FUNCTION public.revier_worker_status()
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  SELECT to_jsonb(w)-'singleton' FROM public.revier_worker_settings w WHERE singleton
$$;
-- Owner-internal eligibility helper. A later group migration adds current
-- membership scopes without adopting a group's notification preferences.
CREATE OR REPLACE FUNCTION public.revier_notice_region(p_generation uuid,p_settings jsonb,p_country text,p_region text)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog,public AS $$
  SELECT p_generation IS NOT NULL AND CASE WHEN jsonb_typeof(p_settings->'territories')='array' THEN EXISTS(
    SELECT 1 FROM jsonb_array_elements(p_settings->'territories') t WHERE t->>'country'=p_country AND t->>'region'=p_region
  ) ELSE false END
$$;
REVOKE ALL ON FUNCTION public.revier_notice_region(uuid,jsonb,text,text) FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.record_revier_source_change(p_source_id text,p_country text,p_region text,p_fingerprint text,p_event_key text,p_checked_at timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE old_fingerprint text; old_checked_at timestamptz; queued integer:=0;
BEGIN
  IF p_source_id IS NULL OR p_source_id !~ '^[a-z0-9-]{1,80}$' OR p_fingerprint IS NULL OR p_fingerprint !~ '^[a-f0-9]{64}$' OR
    p_event_key IS NULL OR p_event_key !~ '^[a-f0-9]{64}$' OR p_country IS NULL OR p_country NOT IN ('CH','AT','DE') OR p_region IS NULL OR
    p_checked_at IS NULL OR p_checked_at>clock_timestamp()+interval '1 minute' OR p_checked_at<clock_timestamp()-interval '1 hour' THEN RAISE EXCEPTION 'JL_REVIER_SOURCE'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('jagdlatein-revier-source:'||p_source_id,0));
  SELECT fingerprint,checked_at INTO old_fingerprint,old_checked_at FROM public.revier_source_snapshots WHERE source_id=p_source_id FOR UPDATE;
  IF old_fingerprint IS NULL THEN
    INSERT INTO public.revier_source_snapshots VALUES(p_source_id,p_fingerprint,p_checked_at,null);
    RETURN jsonb_build_object('baseline',true,'changed',false,'queued',0);
  END IF;
  IF p_checked_at<=old_checked_at THEN RETURN jsonb_build_object('baseline',false,'changed',false,'queued',0); END IF;
  UPDATE public.revier_source_snapshots SET fingerprint=p_fingerprint,checked_at=p_checked_at,
    changed_at=CASE WHEN old_fingerprint<>p_fingerprint THEN p_checked_at ELSE changed_at END WHERE source_id=p_source_id;
  IF old_fingerprint=p_fingerprint THEN RETURN jsonb_build_object('baseline',false,'changed',false,'queued',0); END IF;
  IF (SELECT enabled FROM public.revier_worker_settings WHERE singleton) THEN
    INSERT INTO public.revier_notification_outbox(event_key,account_generation,account_email,preference_revision,source_id,source_country,source_region,channel)
      SELECT p_event_key,p.account_generation,p.account_email,p.revision,p_source_id,p_country,p_region,c.channel
      FROM public.revier_preferences p JOIN public.userprofile u ON u.account_generation=p.account_generation AND lower(btrim(u.email))=p.account_email
      CROSS JOIN (VALUES('email'),('push')) c(channel)
      WHERE p.settings->'channels'->c.channel='true'::jsonb AND public.revier_notice_region(p.account_generation,p.settings,p_country,p_region)
      ON CONFLICT(event_key,account_generation,channel) DO NOTHING;
    GET DIAGNOSTICS queued=ROW_COUNT;
  END IF;
  RETURN jsonb_build_object('baseline',false,'changed',true,'queued',queued);
END $$;

CREATE OR REPLACE FUNCTION public.claim_revier_notification(p_limit integer,p_channels text[] DEFAULT ARRAY['email','push'])
RETURNS SETOF public.revier_notification_outbox LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF p_limit NOT BETWEEN 1 AND 10 OR p_limit IS NULL OR p_channels IS NULL OR cardinality(p_channels) NOT BETWEEN 1 AND 2 OR
    EXISTS(SELECT 1 FROM unnest(p_channels) c WHERE c IS NULL OR c NOT IN ('email','push')) OR
    NOT coalesce((SELECT enabled FROM public.revier_worker_settings WHERE singleton),false) THEN RETURN; END IF;
  -- A crashed sender may have crossed the provider boundary. Never auto-retry
  -- those rows: an operator must reconcile them to avoid duplicate messages.
  UPDATE public.revier_notification_outbox SET status='uncertain' WHERE status='sending' AND claimed_at<clock_timestamp()-interval '10 minutes';
  UPDATE public.revier_notification_outbox o SET status='cancelled',completed_at=clock_timestamp()
    WHERE o.status='pending' AND (o.created_at<clock_timestamp()-interval '48 hours' OR NOT EXISTS(
      SELECT 1 FROM public.revier_preferences p JOIN public.userprofile u ON u.account_generation=p.account_generation AND lower(btrim(u.email))=p.account_email
      WHERE p.account_generation=o.account_generation AND p.account_email=o.account_email AND p.revision=o.preference_revision AND p.settings->'channels'->o.channel='true'::jsonb
        AND public.revier_notice_region(o.account_generation,p.settings,o.source_country,o.source_region)));
  RETURN QUERY WITH selected AS (
    SELECT id FROM public.revier_notification_outbox WHERE status='pending' AND channel=ANY(p_channels) ORDER BY created_at,id FOR UPDATE SKIP LOCKED LIMIT p_limit
  ) UPDATE public.revier_notification_outbox o SET status='sending',lease_token=gen_random_uuid(),claimed_at=clock_timestamp()
    FROM selected s WHERE o.id=s.id RETURNING o.*;
END $$;
CREATE OR REPLACE FUNCTION public.validate_revier_notification(p_id uuid,p_lease_token uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  SELECT coalesce((SELECT w.enabled AND o.status='sending' AND o.lease_token=p_lease_token AND o.claimed_at>clock_timestamp()-interval '5 minutes' AND
    p.revision=o.preference_revision AND p.settings->'channels'->o.channel='true'::jsonb AND
    public.revier_notice_region(o.account_generation,p.settings,o.source_country,o.source_region)
    FROM public.revier_notification_outbox o JOIN public.revier_preferences p ON p.account_generation=o.account_generation AND p.account_email=o.account_email
    JOIN public.userprofile u ON u.account_generation=o.account_generation AND lower(btrim(u.email))=o.account_email
    CROSS JOIN public.revier_worker_settings w WHERE o.id=p_id AND w.singleton),false)
$$;
CREATE OR REPLACE FUNCTION public.finish_revier_notification(p_id uuid,p_lease_token uuid,p_status text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF p_status NOT IN ('sent','cancelled','uncertain') OR p_status IS NULL THEN RAISE EXCEPTION 'JL_REVIER_DELIVERY'; END IF;
  UPDATE public.revier_notification_outbox SET status=p_status,completed_at=clock_timestamp()
    WHERE id=p_id AND status='sending' AND lease_token=p_lease_token;
  RETURN FOUND;
END $$;
CREATE OR REPLACE FUNCTION public.complete_revier_worker_run(p_email_ready boolean,p_push_ready boolean)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  UPDATE public.revier_worker_settings SET last_run_at=clock_timestamp(),email_ready=coalesce(p_email_ready,false),push_ready=coalesce(p_push_ready,false) WHERE singleton
$$;

REVOKE ALL ON FUNCTION public.get_account_revier(text,uuid),public.set_account_revier(text,uuid,jsonb,integer),public.revier_worker_status(),
  public.record_revier_source_change(text,text,text,text,text,timestamptz),public.claim_revier_notification(integer,text[]),public.validate_revier_notification(uuid,uuid),
  public.finish_revier_notification(uuid,uuid,text),public.complete_revier_worker_run(boolean,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_account_revier(text,uuid),public.set_account_revier(text,uuid,jsonb,integer),public.revier_worker_status(),
  public.record_revier_source_change(text,text,text,text,text,timestamptz),public.claim_revier_notification(integer,text[]),public.validate_revier_notification(uuid,uuid),
  public.finish_revier_notification(uuid,uuid,text),public.complete_revier_worker_run(boolean,boolean) TO service_role;

-- The existing account deletion dependency checker is extended below with only
-- the two new generation-key cascade dependencies. No old entry is removed.
CREATE OR REPLACE FUNCTION public.require_complete_account_deletion_dependencies()
RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint fk WHERE fk.contype='f' AND fk.confrelid IN (
      to_regclass('public.userprofile'),to_regclass('public.login_codes'),to_regclass('public.push_tokens'),
      to_regclass('public.course_progress'),to_regclass('public.activity_results'),
      to_regclass('public.ranked_quiz_rounds'),to_regclass('public.verified_quiz_scores'),
      to_regclass('public.quiz_identities'),to_regclass('public.community_profiles'),
      to_regclass('public.community_reports'),to_regclass('public.community_events'),to_regclass('public.community_blocks'),
      to_regclass('public.account_registration_codes'),to_regclass('public.paypal_subscriptions'),
      to_regclass('public.paypal_subscription_payments'),to_regclass('public.paypal_checkout_requests'),
      to_regclass('public.apple_account_tokens'),to_regclass('public.apple_subscriptions'),
      to_regclass('public.apple_subscription_transactions'),to_regclass('public.apple_subscription_notifications'),
      to_regclass('public.apple_review_login_limits'),to_regclass('public.operator_trial_notification_outbox'),
      to_regclass('public.account_access_grants'),to_regclass('public.revier_preferences'),to_regclass('public.revier_notification_outbox')
    ) AND NOT EXISTS (
      SELECT 1 FROM (VALUES
        ('quiz_identities','ranked_quiz_rounds',ARRAY['account_email'],ARRAY['account_email']),
        ('quiz_identities','verified_quiz_scores',ARRAY['account_email'],ARRAY['account_email']),
        ('community_profiles','community_posts',ARRAY['account_email'],ARRAY['account_email']),
        ('community_profiles','community_reports',ARRAY['account_email'],ARRAY['reporter_email']),
        ('community_profiles','community_events',ARRAY['account_email'],ARRAY['account_email']),
        ('userprofile','paypal_subscriptions',ARRAY['account_generation'],ARRAY['account_generation']),
        ('userprofile','paypal_checkout_requests',ARRAY['account_generation'],ARRAY['account_generation']),
        ('userprofile','operator_trial_notification_outbox',ARRAY['account_generation'],ARRAY['account_generation']),
        ('userprofile','account_access_grants',ARRAY['account_generation'],ARRAY['account_generation']),
        ('userprofile','revier_preferences',ARRAY['account_generation'],ARRAY['account_generation']),
        ('userprofile','revier_notification_outbox',ARRAY['account_generation'],ARRAY['account_generation']),
        ('paypal_subscriptions','paypal_subscription_payments',ARRAY['subscription_id'],ARRAY['subscription_id']),
        ('apple_account_tokens','apple_subscriptions',ARRAY['app_account_token'],ARRAY['app_account_token']),
        ('apple_account_tokens','apple_subscription_transactions',ARRAY['app_account_token'],ARRAY['app_account_token']),
        ('apple_subscriptions','apple_subscription_transactions',ARRAY['environment','original_transaction_id'],ARRAY['environment','original_transaction_id']),
        ('apple_subscriptions','apple_subscription_notifications',ARRAY['environment','original_transaction_id'],ARRAY['environment','original_transaction_id'])
      ) AS known(parent_table,child_table,parent_columns,child_columns)
      WHERE fk.confrelid=to_regclass(format('public.%I',known.parent_table))
        AND fk.conrelid=to_regclass(format('public.%I',known.child_table))
        AND fk.conkey=ARRAY(SELECT attribute.attnum FROM unnest(known.child_columns) WITH ORDINALITY AS column_name(name,ordinal)
          JOIN pg_attribute attribute ON attribute.attrelid=fk.conrelid AND attribute.attname=column_name.name
            AND NOT attribute.attisdropped ORDER BY column_name.ordinal)
        AND fk.confkey=ARRAY(SELECT attribute.attnum FROM unnest(known.parent_columns) WITH ORDINALITY AS column_name(name,ordinal)
          JOIN pg_attribute attribute ON attribute.attrelid=fk.confrelid AND attribute.attname=column_name.name
            AND NOT attribute.attisdropped ORDER BY column_name.ordinal)
    )
  ) THEN RAISE EXCEPTION 'JL_DELETE_SETUP: unreviewed account dependency'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.require_complete_account_deletion_dependencies() FROM PUBLIC,anon,authenticated,service_role;

SELECT public.require_complete_account_deletion_dependencies();
NOTIFY pgrst,'reload schema';
COMMIT;
