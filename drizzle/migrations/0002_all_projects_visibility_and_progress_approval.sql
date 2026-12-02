CREATE OR REPLACE FUNCTION public.can_read_financials(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(_user_id, 'management')
      OR public.has_role(_user_id, 'finance')
      OR public.has_role(_user_id, 'engineer')
$$;

CREATE OR REPLACE FUNCTION public.can_write_financials(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(_user_id, 'management')
      OR public.has_role(_user_id, 'finance')
$$;

REVOKE EXECUTE ON FUNCTION public.can_read_financials(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_read_financials(uuid) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.can_write_financials(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_write_financials(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.can_access_financials(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.can_write_financials(_user_id)
$$;

CREATE OR REPLACE FUNCTION public.can_view_engineering_details(_user_id uuid, _project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_internal_user(_user_id)
$$;

-- Prevent non-management users from modifying official project progress_percent directly
CREATE OR REPLACE FUNCTION public.guard_project_engineer_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL
     AND NOT public.has_role(auth.uid(), 'management')
     AND (to_jsonb(NEW) - ARRAY['status', 'current_activities', 'next_stages', 'updated_by', 'updated_at'])
         IS DISTINCT FROM
         (to_jsonb(OLD) - ARRAY['status', 'current_activities', 'next_stages', 'updated_by', 'updated_at'])
  THEN
    RAISE EXCEPTION 'Forbidden: only management may change official project progress or metadata'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;

-- Project assignments: readable by all internal users, writable only by management
DROP POLICY IF EXISTS "Management finance or own engineer assignments" ON public.project_assignments;
DROP POLICY IF EXISTS "Assignment writes require management" ON public.project_assignments;

CREATE POLICY "Internal users can read project assignments"
  ON public.project_assignments FOR SELECT TO authenticated
  USING (public.is_internal_user((select auth.uid())));

CREATE POLICY "Assignment writes require management"
  ON public.project_assignments AS RESTRICTIVE FOR ALL TO authenticated
  USING (public.is_internal_user((select auth.uid())))
  WITH CHECK (public.has_role((select auth.uid()), 'management'));

-- Financial tables: all active internal users can read; only management and finance can write
DROP POLICY IF EXISTS "Only management and finance can access quotations" ON public.supplier_quotations;
DROP POLICY IF EXISTS "Finance access cannot be widened" ON public.supplier_quotations;
DROP POLICY IF EXISTS "Only management and finance can access commitments" ON public.financial_commitments;
DROP POLICY IF EXISTS "Finance access cannot be widened" ON public.financial_commitments;
DROP POLICY IF EXISTS "Only management and finance can access payments" ON public.financial_payments;
DROP POLICY IF EXISTS "Finance access cannot be widened" ON public.financial_payments;
DROP POLICY IF EXISTS "Only management and finance can access forecasts" ON public.financial_forecasts;
DROP POLICY IF EXISTS "Finance access cannot be widened" ON public.financial_forecasts;
DROP POLICY IF EXISTS "Only management and finance can access tender notes" ON public.project_financial_notes;
DROP POLICY IF EXISTS "Tender note access cannot be widened" ON public.project_financial_notes;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'supplier_quotations',
    'financial_commitments',
    'financial_payments',
    'financial_forecasts',
    'project_financial_notes'
  ]
  LOOP
    EXECUTE format(
      'CREATE POLICY "Internal users can view financial records" ON public.%I FOR SELECT TO authenticated USING (public.can_read_financials((select auth.uid())))',
      t
    );
    EXECUTE format(
      'CREATE POLICY "Management and finance can insert financial records" ON public.%I FOR INSERT TO authenticated WITH CHECK (public.can_write_financials((select auth.uid())))',
      t
    );
    EXECUTE format(
      'CREATE POLICY "Management and finance can update financial records" ON public.%I FOR UPDATE TO authenticated USING (public.can_write_financials((select auth.uid()))) WITH CHECK (public.can_write_financials((select auth.uid())))',
      t
    );
    EXECUTE format(
      'CREATE POLICY "Management and finance can delete financial records" ON public.%I FOR DELETE TO authenticated USING (public.can_write_financials((select auth.uid())))',
      t
    );
  END LOOP;
END
$$;

-- Progress updates: add review workflow & multi-source columns (backfill before constraints)
ALTER TABLE public.progress_updates
  ADD COLUMN IF NOT EXISTS review_status text,
  ADD COLUMN IF NOT EXISTS reviewed_by uuid,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS review_notes text,
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'site_visit',
  ADD COLUMN IF NOT EXISTS source_details text;

UPDATE public.progress_updates
SET review_status = 'approved'
WHERE review_status IS NULL;

ALTER TABLE public.progress_updates
  ALTER COLUMN review_status SET DEFAULT 'pending',
  ALTER COLUMN review_status SET NOT NULL;

ALTER TABLE public.progress_updates
  DROP CONSTRAINT IF EXISTS progress_updates_review_status_check,
  ADD CONSTRAINT progress_updates_review_status_check CHECK (review_status IN ('pending', 'approved', 'rejected'));

ALTER TABLE public.progress_updates
  DROP CONSTRAINT IF EXISTS progress_updates_source_check,
  ADD CONSTRAINT progress_updates_source_check CHECK (source IN ('site_visit', 'phone', 'report', 'photo', 'other'));

CREATE INDEX IF NOT EXISTS idx_progress_updates_review_status
  ON public.progress_updates (review_status, update_date DESC);

CREATE INDEX IF NOT EXISTS idx_progress_updates_created_by
  ON public.progress_updates (created_by);

CREATE OR REPLACE FUNCTION public.guard_progress_update_review()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'management') THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.review_status IS DISTINCT FROM 'pending'
         OR NEW.reviewed_by IS NOT NULL
         OR NEW.reviewed_at IS NOT NULL
         OR NEW.review_notes IS NOT NULL
      THEN
        RAISE EXCEPTION 'Forbidden: engineer progress submissions must be pending management approval'
          USING ERRCODE = '42501';
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      RAISE EXCEPTION 'Forbidden: only management may review or update progress submissions'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS guard_progress_update_review ON public.progress_updates;
CREATE TRIGGER guard_progress_update_review
  BEFORE INSERT OR UPDATE ON public.progress_updates
  FOR EACH ROW EXECUTE FUNCTION public.guard_progress_update_review();

DROP POLICY IF EXISTS "Authorized users can view progress updates" ON public.progress_updates;
DROP POLICY IF EXISTS "Management or assigned engineer can insert progress updates" ON public.progress_updates;
DROP POLICY IF EXISTS "Management or assigned engineer can update progress updates" ON public.progress_updates;
DROP POLICY IF EXISTS "Engineering project scope cannot be widened" ON public.progress_updates;

CREATE POLICY "Internal users view approved or own progress updates"
  ON public.progress_updates FOR SELECT TO authenticated
  USING (
    public.has_role((select auth.uid()), 'management')
    OR (
      public.is_internal_user((select auth.uid()))
      AND (review_status = 'approved' OR created_by = (select auth.uid()))
    )
  );

CREATE POLICY "Management or engineers can submit progress updates"
  ON public.progress_updates FOR INSERT TO authenticated
  WITH CHECK (
    public.has_role((select auth.uid()), 'management')
    OR (
      public.has_role((select auth.uid()), 'engineer')
      AND created_by = (select auth.uid())
      AND review_status = 'pending'
      AND reviewed_by IS NULL
      AND reviewed_at IS NULL
    )
  );

CREATE POLICY "Only management can review progress updates"
  ON public.progress_updates FOR UPDATE TO authenticated
  USING (public.has_role((select auth.uid()), 'management'))
  WITH CHECK (public.has_role((select auth.uid()), 'management'));

-- Project attachments: any engineer can attach photos/docs with their submission; all internal users can view
DROP POLICY IF EXISTS "Management or assigned engineer can upload attachments" ON public.project_attachments;
DROP POLICY IF EXISTS "Engineering project scope cannot be widened" ON public.project_attachments;
DROP POLICY IF EXISTS "Engineering attachment metadata excludes financial files" ON public.project_attachments;

CREATE POLICY "Management or engineers can upload project attachments"
  ON public.project_attachments FOR INSERT TO authenticated
  WITH CHECK (
    (public.has_role((select auth.uid()), 'management') OR public.has_role((select auth.uid()), 'engineer'))
    AND NOT public.is_financial_attachment_path(file_path)
  );

-- Storage objects: align with all-internal read on financial-files and multi-source engineer upload on project-files
DROP POLICY IF EXISTS "Only management and finance can view financial files" ON storage.objects;
DROP POLICY IF EXISTS "Only management and finance can upload financial files" ON storage.objects;
DROP POLICY IF EXISTS "Only management and finance can delete financial files" ON storage.objects;
DROP POLICY IF EXISTS "Management or assigned engineer can upload project files" ON storage.objects;
DROP POLICY IF EXISTS "Private file authorization cannot be widened" ON storage.objects;

CREATE POLICY "Internal users can view financial files"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'financial-files' AND public.can_read_financials((select auth.uid())));

CREATE POLICY "Management and finance can upload financial files"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'financial-files' AND public.can_write_financials((select auth.uid())));

CREATE POLICY "Management and finance can update financial files"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'financial-files' AND public.can_write_financials((select auth.uid())))
  WITH CHECK (bucket_id = 'financial-files' AND public.can_write_financials((select auth.uid())));

CREATE POLICY "Management and finance can delete financial files"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'financial-files' AND public.can_write_financials((select auth.uid())));

CREATE POLICY "Management or engineers can upload project files"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'project-files'
    AND (public.has_role((select auth.uid()), 'management') OR public.has_role((select auth.uid()), 'engineer'))
    AND NOT public.is_financial_attachment_path(name)
  );

-- Audit logs: readable by all internal users; inserts scoped by role & actor
DROP POLICY IF EXISTS "Authorized users can read permitted audit logs" ON public.audit_logs;
DROP POLICY IF EXISTS "Internal users can append permitted audit logs" ON public.audit_logs;
DROP POLICY IF EXISTS "Audit visibility cannot expose financial or unassigned data" ON public.audit_logs;
DROP POLICY IF EXISTS "Audit authors and project scope are enforced" ON public.audit_logs;

CREATE POLICY "Internal users can read audit logs"
  ON public.audit_logs FOR SELECT TO authenticated
  USING (public.is_internal_user((select auth.uid())));

CREATE POLICY "Internal users can append own permitted audit logs"
  ON public.audit_logs FOR INSERT TO authenticated
  WITH CHECK (
    actor_id = (select auth.uid())
    AND CASE
      WHEN is_financial OR entity_type IN ('quotation', 'commitment', 'payment', 'forecast', 'financial_note')
        THEN public.can_write_financials((select auth.uid()))
      ELSE public.has_role((select auth.uid()), 'management')
        OR public.has_role((select auth.uid()), 'engineer')
    END
  );