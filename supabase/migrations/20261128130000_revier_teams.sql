-- Private Revier groups. No mail, message, discount, subscription or access grant
-- is activated by this migration. Invite links are explicitly shared by owners.
BEGIN;
SET LOCAL search_path = pg_catalog, public;
DO $$ BEGIN
  IF to_regclass('public.revier_preferences') IS NULL OR to_regprocedure('public.require_current_request_actor()') IS NULL OR
    to_regprocedure('public.require_complete_account_deletion_dependencies()') IS NULL THEN RAISE EXCEPTION 'JL_TEAM_SETUP'; END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.revier_teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_generation uuid NOT NULL REFERENCES public.userprofile(account_generation) ON DELETE CASCADE,
  name text NOT NULL CHECK(char_length(name) BETWEEN 1 AND 80 AND name=btrim(name) AND name !~ '[[:cntrl:]]'),
  settings jsonb NOT NULL CHECK(jsonb_typeof(settings)='object' AND octet_length(settings::text)<=2097152),
  revision integer NOT NULL DEFAULT 1 CHECK(revision BETWEEN 1 AND 999999999),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE IF NOT EXISTS public.revier_team_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.revier_teams(id) ON DELETE CASCADE,
  account_generation uuid NOT NULL REFERENCES public.userprofile(account_generation) ON DELETE CASCADE,
  display_name text NOT NULL CHECK(char_length(display_name) BETWEEN 1 AND 60 AND display_name=btrim(display_name) AND display_name !~ '[[:cntrl:]]'),
  role text NOT NULL CHECK(role IN ('owner','editor','viewer')),
  joined_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(team_id,account_generation)
);
CREATE UNIQUE INDEX IF NOT EXISTS revier_team_one_owner ON public.revier_team_members(team_id) WHERE role='owner';
CREATE INDEX IF NOT EXISTS revier_team_member_accounts ON public.revier_team_members(account_generation);
CREATE TABLE IF NOT EXISTS public.revier_team_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.revier_teams(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE CHECK(token_hash ~ '^[a-f0-9]{64}$'),
  role text NOT NULL CHECK(role IN ('editor','viewer')),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  used_at timestamptz,
  revoked_at timestamptz,
  CHECK(expires_at>created_at AND expires_at<=created_at+interval '8 days')
);
ALTER TABLE public.revier_teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.revier_team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.revier_team_invites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.revier_teams,public.revier_team_members,public.revier_team_invites FROM PUBLIC,anon,authenticated,service_role;

-- Private helper; it has no browser/service EXECUTE grant. Only the checked RPC
-- calls it after locking the current account and the relevant group.
CREATE OR REPLACE FUNCTION public.jagdlatein_revier_team_result(p_team uuid,p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE t public.revier_teams%ROWTYPE; actor_role text; roster jsonb; invitations jsonb;
BEGIN
  SELECT m.role INTO actor_role FROM public.revier_team_members m WHERE m.team_id=p_team AND m.account_generation=p_actor;
  IF NOT FOUND THEN RAISE EXCEPTION 'JL_TEAM_NOT_FOUND'; END IF;
  SELECT * INTO t FROM public.revier_teams WHERE id=p_team;
  IF NOT FOUND THEN RAISE EXCEPTION 'JL_TEAM_NOT_FOUND'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',m.id,'displayName',m.display_name,'role',m.role,'isSelf',m.account_generation=p_actor)
    ORDER BY m.joined_at,m.id),'[]'::jsonb) INTO roster FROM public.revier_team_members m WHERE m.team_id=p_team;
  invitations:='[]'::jsonb;
  IF actor_role='owner' THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object('id',i.id,'role',i.role,'expiresAt',i.expires_at,'status',
      CASE WHEN i.used_at IS NOT NULL THEN 'used' WHEN i.revoked_at IS NOT NULL THEN 'revoked' WHEN i.expires_at<=clock_timestamp() THEN 'expired' ELSE 'open' END)
      ORDER BY i.created_at DESC,i.id),'[]'::jsonb) INTO invitations FROM (
        SELECT * FROM public.revier_team_invites WHERE team_id=p_team ORDER BY created_at DESC,id LIMIT 20
      ) i;
  END IF;
  RETURN jsonb_build_object('team',jsonb_build_object('id',t.id,'name',t.name,'role',actor_role,'revision',t.revision,
    'memberCount',jsonb_array_length(roster),'settings',t.settings,'members',roster,'invites',invitations));
END $$;
REVOKE ALL ON FUNCTION public.jagdlatein_revier_team_result(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.revier_team_action(p_email text,p_account_generation uuid,p_action text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
#variable_conflict use_variable
DECLARE h jsonb:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
  team_id uuid; target_member uuid; invite_id uuid; actor_role text; current_revision integer; owner_id uuid;
  invitation public.revier_team_invites%ROWTYPE; result jsonb; settings_value jsonb; territory jsonb; expected_keys text[];
BEGIN
  IF p_email IS NULL OR p_email<>lower(btrim(p_email)) OR p_account_generation IS NULL OR
    h->>'x-jagdlatein-account-email' IS DISTINCT FROM p_email OR
    h->>'x-jagdlatein-account-generation' IS DISTINCT FROM p_account_generation::text THEN RAISE EXCEPTION 'JL_TEAM_IDENTITY'; END IF;
  PERFORM public.require_current_request_actor();
  -- Serializes mutation/account-deletion and per-account membership limits.
  PERFORM 1 FROM public.userprofile WHERE lower(btrim(email))=p_email AND account_generation=p_account_generation FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'JL_TEAM_IDENTITY'; END IF;
  IF p_payload IS NULL OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR octet_length(p_payload::text)>2097152 OR
    p_action IS NULL OR p_action NOT IN ('list','get','create','join','invite','revoke_invite','remove_member','set_role','rename','save_settings','delete','leave') THEN RAISE EXCEPTION 'JL_TEAM_INVALID'; END IF;
  expected_keys:=CASE p_action
    WHEN 'list' THEN ARRAY[]::text[] WHEN 'get' THEN ARRAY['teamId'] WHEN 'create' THEN ARRAY['name']
    WHEN 'join' THEN ARRAY['tokenHash','displayName'] WHEN 'invite' THEN ARRAY['teamId','revision','role','tokenHash']
    WHEN 'revoke_invite' THEN ARRAY['teamId','revision','inviteId'] WHEN 'remove_member' THEN ARRAY['teamId','revision','memberId']
    WHEN 'set_role' THEN ARRAY['teamId','revision','memberId','role'] WHEN 'rename' THEN ARRAY['teamId','revision','name']
    WHEN 'save_settings' THEN ARRAY['teamId','revision','settings'] ELSE ARRAY['teamId','revision'] END;
  IF NOT(p_payload ?& expected_keys) OR (SELECT count(*) FROM jsonb_object_keys(p_payload))<>cardinality(expected_keys) THEN RAISE EXCEPTION 'JL_TEAM_INVALID'; END IF;
  IF p_action='list' THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'role',m.role,'revision',t.revision,'memberCount',
      (SELECT count(*) FROM public.revier_team_members n WHERE n.team_id=t.id)) ORDER BY t.name,t.id),'[]'::jsonb) INTO result
      FROM public.revier_team_members m JOIN public.revier_teams t ON t.id=m.team_id WHERE m.account_generation=p_account_generation;
    RETURN jsonb_build_object('teams',result);
  END IF;
  IF p_action IN ('create','rename') AND (jsonb_typeof(p_payload->'name') IS DISTINCT FROM 'string' OR
    char_length(btrim(p_payload->>'name')) NOT BETWEEN 1 AND 80 OR p_payload->>'name' ~ '[[:cntrl:]]') THEN RAISE EXCEPTION 'JL_TEAM_INVALID'; END IF;
  IF p_action='create' THEN
    IF (SELECT count(*) FROM public.revier_teams WHERE owner_generation=p_account_generation)>=5 OR
      (SELECT count(*) FROM public.revier_team_members WHERE account_generation=p_account_generation)>=20 THEN RAISE EXCEPTION 'JL_TEAM_LIMIT'; END IF;
    INSERT INTO public.revier_teams(owner_generation,name,settings) VALUES(p_account_generation,btrim(p_payload->>'name'),
      jsonb_build_object('version',1,'territories','[]'::jsonb,'activeId',null,'channels',jsonb_build_object('email',false,'push',false))) RETURNING id INTO team_id;
    INSERT INTO public.revier_team_members(team_id,account_generation,display_name,role) VALUES(team_id,p_account_generation,'Revierleitung','owner');
    RETURN public.jagdlatein_revier_team_result(team_id,p_account_generation);
  END IF;
  IF p_action='join' THEN
    IF jsonb_typeof(p_payload->'tokenHash') IS DISTINCT FROM 'string' OR p_payload->>'tokenHash' !~ '^[a-f0-9]{64}$' OR
      jsonb_typeof(p_payload->'displayName') IS DISTINCT FROM 'string' OR char_length(btrim(p_payload->>'displayName')) NOT BETWEEN 1 AND 60 OR
      p_payload->>'displayName' ~ '[[:cntrl:]]' THEN RAISE EXCEPTION 'JL_TEAM_INVITE'; END IF;
    -- Read the group ID without locking the invitation, then always lock group
    -- before invitation. Owner revocation/deletion uses that same lock order.
    SELECT i.team_id INTO team_id FROM public.revier_team_invites i WHERE i.token_hash=p_payload->>'tokenHash';
    IF NOT FOUND THEN RAISE EXCEPTION 'JL_TEAM_INVITE'; END IF;
    SELECT t.revision INTO current_revision FROM public.revier_teams t WHERE t.id=team_id FOR UPDATE;
    IF NOT FOUND OR current_revision>=999999999 THEN RAISE EXCEPTION 'JL_TEAM_INVITE'; END IF;
    SELECT * INTO invitation FROM public.revier_team_invites i WHERE i.team_id=team_id AND i.token_hash=p_payload->>'tokenHash' FOR UPDATE;
    IF NOT FOUND OR invitation.used_at IS NOT NULL OR invitation.revoked_at IS NOT NULL OR invitation.expires_at<=clock_timestamp() OR
      EXISTS(SELECT 1 FROM public.revier_team_members m WHERE m.team_id=team_id AND m.account_generation=p_account_generation) THEN RAISE EXCEPTION 'JL_TEAM_INVITE'; END IF;
    IF (SELECT count(*) FROM public.revier_team_members m WHERE m.team_id=team_id)>=50 OR
      (SELECT count(*) FROM public.revier_team_members m WHERE m.account_generation=p_account_generation)>=20 THEN RAISE EXCEPTION 'JL_TEAM_LIMIT'; END IF;
    INSERT INTO public.revier_team_members(team_id,account_generation,display_name,role) VALUES(team_id,p_account_generation,btrim(p_payload->>'displayName'),invitation.role);
    UPDATE public.revier_team_invites SET used_at=clock_timestamp() WHERE id=invitation.id AND used_at IS NULL AND revoked_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'JL_TEAM_INVITE'; END IF;
    UPDATE public.revier_teams SET revision=revision+1,changed_at=clock_timestamp() WHERE id=team_id;
    RETURN public.jagdlatein_revier_team_result(team_id,p_account_generation);
  END IF;
  IF jsonb_typeof(p_payload->'teamId') IS DISTINCT FROM 'string' OR
    p_payload->>'teamId' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN RAISE EXCEPTION 'JL_TEAM_INVALID'; END IF;
  team_id:=(p_payload->>'teamId')::uuid;
  SELECT t.owner_generation,t.revision INTO owner_id,current_revision FROM public.revier_teams t WHERE t.id=team_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'JL_TEAM_NOT_FOUND'; END IF;
  SELECT m.role INTO actor_role FROM public.revier_team_members m WHERE m.team_id=team_id AND m.account_generation=p_account_generation;
  IF NOT FOUND OR (actor_role='owner' AND owner_id<>p_account_generation) THEN RAISE EXCEPTION 'JL_TEAM_NOT_FOUND'; END IF;
  IF p_action='get' THEN RETURN public.jagdlatein_revier_team_result(team_id,p_account_generation); END IF;
  IF jsonb_typeof(p_payload->'revision') IS DISTINCT FROM 'number' OR p_payload->>'revision' !~ '^[1-9][0-9]{0,8}$' OR
    (p_payload->>'revision')::integer<>current_revision OR current_revision>=999999999 THEN RAISE EXCEPTION 'JL_TEAM_REVISION'; END IF;
  IF p_action='save_settings' THEN
    IF actor_role NOT IN ('owner','editor') THEN RAISE EXCEPTION 'JL_TEAM_FORBIDDEN'; END IF;
    settings_value:=p_payload->'settings';
    IF settings_value IS NULL OR jsonb_typeof(settings_value) IS DISTINCT FROM 'object' OR octet_length(settings_value::text)>2097152 OR
      NOT(settings_value ?& ARRAY['version','territories','activeId','channels']) OR (SELECT count(*) FROM jsonb_object_keys(settings_value))<>4 OR
      settings_value->'version' IS DISTINCT FROM '1'::jsonb OR jsonb_typeof(settings_value->'territories') IS DISTINCT FROM 'array' OR
      jsonb_array_length(settings_value->'territories')>10 OR settings_value->'channels' IS DISTINCT FROM '{"email":false,"push":false}'::jsonb THEN RAISE EXCEPTION 'JL_TEAM_INVALID'; END IF;
    FOR territory IN SELECT value FROM jsonb_array_elements(settings_value->'territories') LOOP
      IF jsonb_typeof(territory) IS DISTINCT FROM 'object' OR NOT(territory ?& ARRAY['id','name','country','region','boundary','facilities','observations']) OR
        (SELECT count(*) FROM jsonb_object_keys(territory))<>(CASE WHEN territory ? 'plans' THEN 8 ELSE 7 END) OR
        EXISTS(SELECT 1 FROM jsonb_object_keys(territory) AS k(key) WHERE k.key NOT IN ('id','name','country','region','boundary','facilities','observations','plans')) OR
        (territory ? 'plans' AND (jsonb_typeof(territory->'plans') IS DISTINCT FROM 'array' OR jsonb_array_length(territory->'plans')>10)) OR
        jsonb_typeof(territory->'facilities') IS DISTINCT FROM 'array' OR jsonb_array_length(territory->'facilities')>50 OR
        jsonb_typeof(territory->'observations') IS DISTINCT FROM 'array' OR jsonb_array_length(territory->'observations')>100 THEN RAISE EXCEPTION 'JL_TEAM_INVALID'; END IF;
    END LOOP;
    UPDATE public.revier_teams SET settings=settings_value,revision=revision+1,changed_at=clock_timestamp() WHERE id=team_id;
    RETURN public.jagdlatein_revier_team_result(team_id,p_account_generation);
  END IF;
  IF p_action='leave' THEN
    IF actor_role='owner' THEN RAISE EXCEPTION 'JL_TEAM_FORBIDDEN'; END IF;
    DELETE FROM public.revier_team_members m WHERE m.team_id=team_id AND m.account_generation=p_account_generation;
    UPDATE public.revier_teams SET revision=revision+1,changed_at=clock_timestamp() WHERE id=team_id;
    RETURN jsonb_build_object('removed',true);
  END IF;
  IF actor_role<>'owner' OR owner_id<>p_account_generation THEN RAISE EXCEPTION 'JL_TEAM_FORBIDDEN'; END IF;
  IF p_action='delete' THEN
    DELETE FROM public.revier_teams WHERE id=team_id AND owner_generation=p_account_generation;
    IF NOT FOUND THEN RAISE EXCEPTION 'JL_TEAM_NOT_FOUND'; END IF;
    RETURN jsonb_build_object('removed',true);
  ELSIF p_action='rename' THEN
    UPDATE public.revier_teams SET name=btrim(p_payload->>'name') WHERE id=team_id;
  ELSIF p_action='invite' THEN
    IF p_payload->>'role' NOT IN ('editor','viewer') OR p_payload->>'tokenHash' !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'JL_TEAM_INVALID'; END IF;
    IF (SELECT count(*) FROM public.revier_team_invites i WHERE i.team_id=team_id AND i.used_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>clock_timestamp())>=10 OR
      (SELECT count(*) FROM public.revier_team_members m WHERE m.team_id=team_id)>=50 THEN RAISE EXCEPTION 'JL_TEAM_LIMIT'; END IF;
    INSERT INTO public.revier_team_invites(team_id,token_hash,role,expires_at) VALUES(team_id,p_payload->>'tokenHash',p_payload->>'role',clock_timestamp()+interval '7 days');
  ELSIF p_action='revoke_invite' THEN
    IF p_payload->>'inviteId' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN RAISE EXCEPTION 'JL_TEAM_INVALID'; END IF;
    invite_id:=(p_payload->>'inviteId')::uuid;
    UPDATE public.revier_team_invites i SET revoked_at=clock_timestamp() WHERE i.id=invite_id AND i.team_id=team_id AND i.used_at IS NULL AND i.revoked_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'JL_TEAM_INVITE'; END IF;
  ELSIF p_action IN ('remove_member','set_role') THEN
    IF p_payload->>'memberId' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN RAISE EXCEPTION 'JL_TEAM_INVALID'; END IF;
    target_member:=(p_payload->>'memberId')::uuid;
    IF NOT EXISTS(SELECT 1 FROM public.revier_team_members m WHERE m.id=target_member AND m.team_id=team_id AND m.role<>'owner') THEN RAISE EXCEPTION 'JL_TEAM_NOT_FOUND'; END IF;
    IF p_action='remove_member' THEN DELETE FROM public.revier_team_members m WHERE m.id=target_member AND m.team_id=team_id AND m.role<>'owner';
    ELSE
      IF p_payload->>'role' NOT IN ('editor','viewer') THEN RAISE EXCEPTION 'JL_TEAM_INVALID'; END IF;
      UPDATE public.revier_team_members m SET role=p_payload->>'role' WHERE m.id=target_member AND m.team_id=team_id AND m.role<>'owner';
    END IF;
  ELSE RAISE EXCEPTION 'JL_TEAM_INVALID'; END IF;
  UPDATE public.revier_teams SET revision=revision+1,changed_at=clock_timestamp() WHERE id=team_id;
  RETURN public.jagdlatein_revier_team_result(team_id,p_account_generation);
END $$;
REVOKE ALL ON FUNCTION public.revier_team_action(text,uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.revier_team_action(text,uuid,text,jsonb) TO service_role;

-- Notification scopes are a union of personal territories and current group
-- memberships. Consent remains exclusively the member's personal preference;
-- group creation/join/role changes never enable a notification channel.
CREATE OR REPLACE FUNCTION public.revier_notice_region(p_generation uuid,p_settings jsonb,p_country text,p_region text)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog,public AS $$
  SELECT p_generation IS NOT NULL AND (
    CASE WHEN jsonb_typeof(p_settings->'territories')='array' THEN EXISTS(
      SELECT 1 FROM jsonb_array_elements(p_settings->'territories') t WHERE t->>'country'=p_country AND t->>'region'=p_region
    ) ELSE false END
    OR EXISTS(
      SELECT 1 FROM public.revier_team_members m JOIN public.revier_teams g ON g.id=m.team_id
      WHERE m.account_generation=p_generation AND CASE WHEN jsonb_typeof(g.settings->'territories')='array' THEN EXISTS(
        SELECT 1 FROM jsonb_array_elements(g.settings->'territories') t WHERE t->>'country'=p_country AND t->>'region'=p_region
      ) ELSE false END
    )
  )
$$;
REVOKE ALL ON FUNCTION public.revier_notice_region(uuid,jsonb,text,text) FROM PUBLIC,anon,authenticated,service_role;

-- The full existing account-deletion checker is preserved below and extended
-- only for the four generation/group cascades introduced by this migration.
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
      to_regclass('public.account_access_grants'),to_regclass('public.revier_preferences'),to_regclass('public.revier_notification_outbox'),to_regclass('public.revier_teams'),to_regclass('public.revier_team_members'),to_regclass('public.revier_team_invites')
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
        ('userprofile','revier_teams',ARRAY['account_generation'],ARRAY['owner_generation']),
        ('userprofile','revier_team_members',ARRAY['account_generation'],ARRAY['account_generation']),
        ('revier_teams','revier_team_members',ARRAY['id'],ARRAY['team_id']),
        ('revier_teams','revier_team_invites',ARRAY['id'],ARRAY['team_id']),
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
