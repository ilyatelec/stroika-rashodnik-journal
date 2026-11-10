CREATE TABLE public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.projects TO authenticated;
GRANT ALL ON public.projects TO service_role;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads projects" ON public.projects FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Owner inserts projects" ON public.projects FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Owner updates projects" ON public.projects FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Owner deletes projects" ON public.projects FOR DELETE TO authenticated USING (user_id = auth.uid());
CREATE INDEX projects_user_idx ON public.projects(user_id);

CREATE TABLE public.stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, project_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.stages TO authenticated;
GRANT ALL ON public.stages TO service_role;
ALTER TABLE public.stages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads stages" ON public.stages FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Owner inserts stages" ON public.stages FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid()));
CREATE POLICY "Owner updates stages" ON public.stages FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid()));
CREATE POLICY "Owner deletes stages" ON public.stages FOR DELETE TO authenticated USING (user_id = auth.uid());
CREATE INDEX stages_project_idx ON public.stages(project_id);

CREATE TABLE public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  stage_id uuid NOT NULL,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  spent_on date NOT NULL DEFAULT current_date,
  title text NOT NULL CHECK (length(btrim(title)) > 0),
  note text,
  amount_kopecks bigint NOT NULL CHECK (amount_kopecks >= 0),
  quantity numeric(14,3) CHECK (quantity IS NULL OR quantity > 0),
  unit text,
  unit_price_kopecks bigint CHECK (unit_price_kopecks IS NULL OR unit_price_kopecks >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (stage_id, project_id) REFERENCES public.stages(id, project_id) ON DELETE RESTRICT
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.expenses TO authenticated;
GRANT ALL ON public.expenses TO service_role;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads expenses" ON public.expenses FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Owner inserts expenses" ON public.expenses FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid()));
CREATE POLICY "Owner updates expenses" ON public.expenses FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid()));
CREATE POLICY "Owner deletes expenses" ON public.expenses FOR DELETE TO authenticated USING (user_id = auth.uid());
CREATE INDEX expenses_project_idx ON public.expenses(project_id, spent_on DESC, created_at DESC);
CREATE INDEX expenses_stage_idx ON public.expenses(stage_id);

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;
CREATE TRIGGER expenses_touch BEFORE UPDATE ON public.expenses
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.create_project(_name text, _stages text[])
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  new_id uuid;
  i integer;
BEGIN
  INSERT INTO public.projects(name) VALUES (btrim(_name)) RETURNING id INTO new_id;
  IF _stages IS NOT NULL THEN
    FOR i IN 1 .. coalesce(array_length(_stages, 1), 0) LOOP
      IF length(btrim(_stages[i])) > 0 THEN
        INSERT INTO public.stages(project_id, name, position) VALUES (new_id, btrim(_stages[i]), i);
      END IF;
    END LOOP;
  END IF;
  RETURN new_id;
END;
$$;
REVOKE ALL ON FUNCTION public.create_project(text, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_project(text, text[]) TO authenticated;