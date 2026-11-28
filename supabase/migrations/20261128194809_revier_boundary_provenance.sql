-- Allow the optional, server-normalized source record in shared territories.
-- Existing actions, ownership checks, revisions and grants remain unchanged.
BEGIN;
SET LOCAL search_path=pg_catalog,public,pg_temp;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';
DO $migration$
DECLARE
  target regprocedure := 'public.revier_team_action(text,uuid,text,jsonb)'::regprocedure;
  definition text := pg_get_functiondef(target);
  old_count text := '(SELECT count(*) FROM jsonb_object_keys(territory))<>(CASE WHEN territory ? ''plans'' THEN 8 ELSE 7 END)';
  new_count text := '(SELECT count(*) FROM jsonb_object_keys(territory))<>(7 + CASE WHEN territory ? ''plans'' THEN 1 ELSE 0 END + CASE WHEN territory ? ''boundarySource'' THEN 1 ELSE 0 END)';
  old_keys text := 'k.key NOT IN (''id'',''name'',''country'',''region'',''boundary'',''facilities'',''observations'',''plans'')';
  new_keys text := 'k.key NOT IN (''id'',''name'',''country'',''region'',''boundary'',''facilities'',''observations'',''plans'',''boundarySource'')';
BEGIN
  IF position(new_count IN definition)>0 AND position(new_keys IN definition)>0 THEN RETURN; END IF;
  IF (length(definition)-length(replace(definition,old_count,'')))/length(old_count)<>1 OR
     (length(definition)-length(replace(definition,old_keys,'')))/length(old_keys)<>1 THEN
    RAISE EXCEPTION 'JL_REVIER_PROVENANCE_UNEXPECTED_DEFINITION';
  END IF;
  EXECUTE replace(replace(definition,old_count,new_count),old_keys,new_keys);
END $migration$;
COMMIT;
