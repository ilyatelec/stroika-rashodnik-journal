CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE TABLE public.telegram_links (
  user_id uuid PRIMARY KEY,
  telegram_user_id bigint NOT NULL UNIQUE,
  chat_id bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.telegram_links TO authenticated;
GRANT ALL ON public.telegram_links TO service_role;
ALTER TABLE public.telegram_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads telegram link" ON public.telegram_links FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.telegram_link_codes (
  code_hash text PRIMARY KEY,
  user_id uuid NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX telegram_link_codes_user_idx ON public.telegram_link_codes (user_id);
GRANT ALL ON public.telegram_link_codes TO service_role;
ALTER TABLE public.telegram_link_codes ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.telegram_sessions (
  telegram_user_id bigint PRIMARY KEY,
  user_id uuid NOT NULL,
  step text NOT NULL DEFAULT 'idle',
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  draft_id uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX telegram_sessions_user_idx ON public.telegram_sessions (user_id);
GRANT ALL ON public.telegram_sessions TO service_role;
ALTER TABLE public.telegram_sessions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.telegram_updates (
  update_id bigint PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.telegram_updates TO service_role;
ALTER TABLE public.telegram_updates ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.expenses ADD COLUMN source_draft_id uuid UNIQUE;

-- Signed-in user: create a fresh one-time code (revokes previous ones). Returns plaintext code once.
CREATE OR REPLACE FUNCTION public.create_telegram_link_code()
RETURNS TABLE(code text, expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE _uid uuid := auth.uid(); _code text; _exp timestamptz := now() + interval '10 minutes';
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  UPDATE telegram_link_codes c SET revoked_at = now() WHERE c.user_id = _uid AND c.used_at IS NULL AND c.revoked_at IS NULL;
  _code := translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
  INSERT INTO telegram_link_codes(code_hash, user_id, expires_at)
    VALUES (encode(extensions.digest(_code, 'sha256'), 'hex'), _uid, _exp);
  RETURN QUERY SELECT _code, _exp;
END $$;

CREATE OR REPLACE FUNCTION public.unlink_telegram()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  PERFORM 1 FROM telegram_links WHERE user_id = _uid FOR UPDATE;
  DELETE FROM telegram_sessions WHERE user_id = _uid;
  UPDATE telegram_link_codes SET revoked_at = now() WHERE user_id = _uid AND used_at IS NULL AND revoked_at IS NULL;
  DELETE FROM telegram_links WHERE user_id = _uid;
END $$;

REVOKE EXECUTE ON FUNCTION public.create_telegram_link_code() FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.unlink_telegram() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_telegram_link_code() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.unlink_telegram() TO authenticated, service_role;

-- Server only: redeem code and create link atomically.
CREATE OR REPLACE FUNCTION public.tg_redeem_code(_code text, _tg_user bigint, _chat bigint)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE r telegram_link_codes%ROWTYPE;
BEGIN
  SELECT * INTO r FROM telegram_link_codes WHERE code_hash = encode(extensions.digest(_code, 'sha256'), 'hex') FOR UPDATE;
  IF NOT FOUND OR r.revoked_at IS NOT NULL THEN RETURN 'invalid'; END IF;
  IF r.used_at IS NOT NULL THEN RETURN 'used'; END IF;
  IF r.expires_at < now() THEN RETURN 'expired'; END IF;
  IF EXISTS (SELECT 1 FROM telegram_links WHERE user_id = r.user_id) THEN RETURN 'account_linked'; END IF;
  IF EXISTS (SELECT 1 FROM telegram_links WHERE telegram_user_id = _tg_user) THEN RETURN 'telegram_linked'; END IF;
  INSERT INTO telegram_links(user_id, telegram_user_id, chat_id) VALUES (r.user_id, _tg_user, _chat);
  UPDATE telegram_link_codes SET used_at = now() WHERE code_hash = r.code_hash;
  RETURN 'ok';
EXCEPTION WHEN unique_violation THEN RETURN 'telegram_linked';
END $$;

-- Server only: save a bot expense consistently with unlink.
CREATE OR REPLACE FUNCTION public.tg_save_expense(_tg_user bigint, _draft_id uuid, _project uuid, _stage uuid, _title text, _amount bigint, _spent_on date)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid; _n int;
BEGIN
  SELECT user_id INTO _uid FROM telegram_links WHERE telegram_user_id = _tg_user FOR SHARE;
  IF _uid IS NULL THEN RETURN 'unlinked'; END IF;
  IF NOT EXISTS (SELECT 1 FROM projects WHERE id = _project AND user_id = _uid) THEN RETURN 'project_missing'; END IF;
  IF NOT EXISTS (SELECT 1 FROM stages WHERE id = _stage AND project_id = _project AND user_id = _uid) THEN RETURN 'stage_missing'; END IF;
  IF _amount <= 0 OR length(trim(_title)) = 0 THEN RETURN 'invalid'; END IF;
  INSERT INTO expenses(project_id, stage_id, user_id, spent_on, title, amount_kopecks, source_draft_id)
    VALUES (_project, _stage, _uid, _spent_on, trim(_title), _amount, _draft_id)
    ON CONFLICT (source_draft_id) DO NOTHING;
  GET DIAGNOSTICS _n = ROW_COUNT;
  RETURN CASE WHEN _n = 1 THEN 'ok' ELSE 'duplicate' END;
END $$;

REVOKE EXECUTE ON FUNCTION public.tg_redeem_code(text, bigint, bigint) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.tg_save_expense(bigint, uuid, uuid, uuid, text, bigint, date) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tg_redeem_code(text, bigint, bigint) TO service_role;
GRANT EXECUTE ON FUNCTION public.tg_save_expense(bigint, uuid, uuid, uuid, text, bigint, date) TO service_role;