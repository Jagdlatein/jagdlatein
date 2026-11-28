-- Narrow hardening of four existing INVOKER functions and three Revier FKs.
-- Original function bodies, ownership and EXECUTE grants remain unchanged.
-- pg_temp is explicit and last: omitting it would leave temporary relations
-- ahead of public for the legacy unqualified posts reference.
BEGIN;
SET LOCAL search_path = pg_catalog, public, pg_temp;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

DO $$
DECLARE expected record; actual record; role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
    IF has_schema_privilege(role_name,'public','CREATE') THEN
      RAISE EXCEPTION 'JL_SCHEMA_HARDENING_DRIFT: public schema is writable by %',role_name;
    END IF;
  END LOOP;
  FOR expected IN SELECT * FROM (VALUES
    ('public.add_comment(text,jsonb)','post_slug text, new_comment jsonb','void','266835dd46fa1ee2d1b31f6467cacd9d'),
    ('public.get_server_time()','','timestamp with time zone','b55058b147039dc74834aac9b6d04553'),
    ('public.increment_likes(integer)','post_id integer','void','7402dc0d4cf03b5644442b3232f4636f'),
    ('public.set_updated_at()','','trigger','87807d1fea78a778b13c706920cebcc4')
  ) f(signature,arguments,result_type,body_md5) LOOP
    SELECT p.*,r.rolname AS owner_name,l.lanname AS language_name INTO actual
      FROM pg_proc p JOIN pg_roles r ON r.oid=p.proowner JOIN pg_language l ON l.oid=p.prolang
      WHERE p.oid=to_regprocedure(expected.signature);
    IF NOT FOUND THEN RAISE EXCEPTION 'JL_SCHEMA_HARDENING_DRIFT: missing %',expected.signature; END IF;
    IF actual.owner_name<>'postgres' OR actual.language_name<>'plpgsql' OR actual.prosecdef OR
      actual.provolatile<>'v' OR actual.proisstrict OR actual.proparallel<>'u' OR actual.proleakproof OR actual.proretset OR
      md5(actual.prosrc)<>expected.body_md5 OR pg_get_function_identity_arguments(actual.oid)<>expected.arguments OR
      pg_get_function_result(actual.oid)<>expected.result_type OR
      actual.proacl::text IS DISTINCT FROM '{=X/postgres,postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}' OR
      (actual.proconfig IS NOT NULL AND actual.proconfig IS DISTINCT FROM ARRAY['search_path=pg_catalog, public, pg_temp']) THEN
      RAISE EXCEPTION 'JL_SCHEMA_HARDENING_DRIFT: changed %',expected.signature;
    END IF;
  END LOOP;
  -- These are precisely the three new, already reviewed CASCADE references.
  FOR expected IN SELECT * FROM (VALUES
    ('revier_notification_outbox','account_generation','userprofile','account_generation'),
    ('revier_team_invites','team_id','revier_teams','id'),
    ('revier_teams','owner_generation','userprofile','account_generation')
  ) f(table_name,column_name,parent_table,parent_column) LOOP
    IF NOT EXISTS(
      SELECT 1 FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attname=expected.column_name AND NOT a.attisdropped
      JOIN pg_attribute b ON b.attrelid=c.confrelid AND b.attname=expected.parent_column AND NOT b.attisdropped
      WHERE c.contype='f' AND c.conrelid=to_regclass('public.'||expected.table_name) AND
        c.confrelid=to_regclass('public.'||expected.parent_table) AND c.conkey=ARRAY[a.attnum] AND
        c.confkey=ARRAY[b.attnum] AND c.confdeltype='c' AND c.convalidated
    ) THEN RAISE EXCEPTION 'JL_SCHEMA_HARDENING_DRIFT: changed FK %.%',expected.table_name,expected.column_name; END IF;
  END LOOP;
END $$;

ALTER FUNCTION public.add_comment(text,jsonb) SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.get_server_time() SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.increment_likes(integer) SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.set_updated_at() SET search_path = pg_catalog, public, pg_temp;

CREATE INDEX IF NOT EXISTS revier_outbox_account_generation_idx ON public.revier_notification_outbox(account_generation);
CREATE INDEX IF NOT EXISTS revier_team_invites_team_id_idx ON public.revier_team_invites(team_id);
CREATE INDEX IF NOT EXISTS revier_teams_owner_generation_idx ON public.revier_teams(owner_generation);

-- IF NOT EXISTS must not silently accept an unrelated same-name object/index.
-- A failed check rolls back this entire transaction, including all four SETs.
DO $$
DECLARE expected record;
BEGIN
  FOR expected IN SELECT * FROM (VALUES
    ('revier_outbox_account_generation_idx','revier_notification_outbox','account_generation'),
    ('revier_team_invites_team_id_idx','revier_team_invites','team_id'),
    ('revier_teams_owner_generation_idx','revier_teams','owner_generation')
  ) f(index_name,table_name,column_name) LOOP
    IF NOT EXISTS(
      SELECT 1 FROM pg_index i JOIN pg_class c ON c.oid=i.indexrelid JOIN pg_am am ON am.oid=c.relam
      JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attname=expected.column_name AND NOT a.attisdropped
      JOIN pg_opclass op ON op.oid=i.indclass[0] JOIN pg_namespace ns ON ns.oid=op.opcnamespace
      WHERE i.indexrelid=to_regclass('public.'||expected.index_name) AND i.indrelid=to_regclass('public.'||expected.table_name) AND
        am.amname='btree' AND i.indnkeyatts=1 AND i.indnatts=1 AND i.indkey[0]=a.attnum AND i.indoption[0]=0 AND
        op.opcname='uuid_ops' AND ns.nspname='pg_catalog' AND i.indisvalid AND i.indisready AND
        NOT i.indisunique AND NOT i.indisprimary AND i.indpred IS NULL AND i.indexprs IS NULL
    ) THEN RAISE EXCEPTION 'JL_SCHEMA_HARDENING_DRIFT: changed index %',expected.index_name; END IF;
  END LOOP;
END $$;
COMMIT;
