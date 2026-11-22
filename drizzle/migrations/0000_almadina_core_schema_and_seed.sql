-- 1. Role enum
CREATE TYPE public.app_role AS ENUM ('management', 'finance', 'engineer');

-- 2. Utility functions
CREATE OR REPLACE FUNCTION public.try_parse_uuid(val text)
RETURNS uuid
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  IF val IS NULL OR btrim(val) = '' THEN
    RETURN NULL;
  END IF;
  RETURN val::uuid;
EXCEPTION WHEN invalid_text_representation THEN
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 3. Profiles table
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text NOT NULL DEFAULT '',
  job_title text,
  phone text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. User roles table (strictly separate from profiles)
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  assigned_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- 5. Security-definer role helper functions (prevent RLS recursion)
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.user_id = _user_id
      AND ur.role = _role
      AND p.is_active = true
  )
$$;

CREATE OR REPLACE FUNCTION public.is_internal_user(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.user_id = _user_id
      AND p.is_active = true
  )
$$;

CREATE OR REPLACE FUNCTION public.can_access_financials(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.user_id = _user_id
      AND ur.role IN ('management', 'finance')
      AND p.is_active = true
  )
$$;

-- RLS policies for profiles & user_roles
CREATE POLICY "Users can read own profile"
  ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_internal_user(auth.uid()));

CREATE POLICY "Users can update own basic profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid() AND is_active = (SELECT p.is_active FROM public.profiles p WHERE p.id = auth.uid()));

CREATE POLICY "Management can update any profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'management'))
  WITH CHECK (public.has_role(auth.uid(), 'management'));

CREATE POLICY "Users can read own role or management reads all"
  ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'management'));

CREATE POLICY "Management can manage user roles"
  ON public.user_roles FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'management'));

CREATE POLICY "Management can update user roles"
  ON public.user_roles FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'management'))
  WITH CHECK (public.has_role(auth.uid(), 'management'));

CREATE POLICY "Management can delete user roles"
  ON public.user_roles FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'management'));

-- 6. User invitations table
CREATE TABLE public.user_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  full_name text,
  role public.app_role NOT NULL,
  assigned_project_ids uuid[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked')),
  notes text,
  invited_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz
);
CREATE UNIQUE INDEX idx_user_invitations_pending_email
  ON public.user_invitations (lower(btrim(email)))
  WHERE status = 'pending';

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_invitations TO authenticated;
GRANT ALL ON public.user_invitations TO service_role;
ALTER TABLE public.user_invitations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Management can manage invitations"
  ON public.user_invitations FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'management'))
  WITH CHECK (public.has_role(auth.uid(), 'management'));

-- 7. Projects table
CREATE TABLE public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE,
  name_ar text NOT NULL,
  name_en text,
  project_type text NOT NULL DEFAULT 'construction' CHECK (project_type IN ('construction', 'renovation', 'infrastructure')),
  location text,
  description text,
  responsible_engineer_name text,
  responsible_engineer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  target_completion_date date,
  target_completion_precision text NOT NULL DEFAULT 'day' CHECK (target_completion_precision IN ('day', 'month')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'not_started', 'in_progress', 'delayed', 'on_hold', 'completed', 'archived')),
  progress_percent integer CHECK (progress_percent IS NULL OR (progress_percent >= 0 AND progress_percent <= 100)),
  current_activities text,
  next_stages text,
  tenders_notes text,
  is_archived boolean NOT NULL DEFAULT false,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.projects TO authenticated;
GRANT ALL ON public.projects TO service_role;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER trg_projects_updated_at
  BEFORE UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 8. Project assignments table
CREATE TABLE public.project_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  is_primary boolean NOT NULL DEFAULT true,
  assigned_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_assignments TO authenticated;
GRANT ALL ON public.project_assignments TO service_role;
ALTER TABLE public.project_assignments ENABLE ROW LEVEL SECURITY;

-- Engineer assignment helpers
CREATE OR REPLACE FUNCTION public.is_assigned_engineer(_user_id uuid, _project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.profiles p ON p.id = ur.user_id
    JOIN public.project_assignments pa ON pa.user_id = ur.user_id
    WHERE ur.user_id = _user_id
      AND ur.role = 'engineer'
      AND p.is_active = true
      AND pa.project_id = _project_id
  )
$$;

CREATE OR REPLACE FUNCTION public.can_edit_engineering(_user_id uuid, _project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(_user_id, 'management')
      OR public.is_assigned_engineer(_user_id, _project_id)
$$;

CREATE OR REPLACE FUNCTION public.can_view_engineering_details(_user_id uuid, _project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(_user_id, 'management')
      OR public.has_role(_user_id, 'finance')
      OR public.is_assigned_engineer(_user_id, _project_id)
$$;

-- Projects RLS
CREATE POLICY "Internal users can view projects"
  ON public.projects FOR SELECT TO authenticated
  USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Management can insert projects"
  ON public.projects FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'management'));

CREATE POLICY "Management or assigned engineer can update projects"
  ON public.projects FOR UPDATE TO authenticated
  USING (public.can_edit_engineering(auth.uid(), id))
  WITH CHECK (public.can_edit_engineering(auth.uid(), id));

CREATE POLICY "Management can delete projects"
  ON public.projects FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'management'));

-- Project assignments RLS
CREATE POLICY "Internal users can read project assignments"
  ON public.project_assignments FOR SELECT TO authenticated
  USING (public.is_internal_user(auth.uid()));

CREATE POLICY "Management can manage project assignments"
  ON public.project_assignments FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'management'));

CREATE POLICY "Management can update project assignments"
  ON public.project_assignments FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'management'))
  WITH CHECK (public.has_role(auth.uid(), 'management'));

CREATE POLICY "Management can delete project assignments"
  ON public.project_assignments FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'management'));

-- 9. Milestones / work packages
CREATE TABLE public.project_milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  owner_name text,
  planned_start date,
  planned_end date,
  actual_start date,
  actual_end date,
  status text NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'in_progress', 'delayed', 'completed', 'on_hold')),
  completion_percent integer CHECK (completion_percent IS NULL OR (completion_percent >= 0 AND completion_percent <= 100)),
  sort_order integer NOT NULL DEFAULT 0,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_milestones TO authenticated;
GRANT ALL ON public.project_milestones TO service_role;
ALTER TABLE public.project_milestones ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER trg_milestones_updated_at
  BEFORE UPDATE ON public.project_milestones
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY "Authorized users can view milestones"
  ON public.project_milestones FOR SELECT TO authenticated
  USING (public.can_view_engineering_details(auth.uid(), project_id));

CREATE POLICY "Management or assigned engineer can insert milestones"
  ON public.project_milestones FOR INSERT TO authenticated
  WITH CHECK (public.can_edit_engineering(auth.uid(), project_id));

CREATE POLICY "Management or assigned engineer can update milestones"
  ON public.project_milestones FOR UPDATE TO authenticated
  USING (public.can_edit_engineering(auth.uid(), project_id))
  WITH CHECK (public.can_edit_engineering(auth.uid(), project_id));

CREATE POLICY "Management or assigned engineer can delete milestones"
  ON public.project_milestones FOR DELETE TO authenticated
  USING (public.can_edit_engineering(auth.uid(), project_id));

-- 10. Progress updates
CREATE TABLE public.progress_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  milestone_id uuid REFERENCES public.project_milestones(id) ON DELETE SET NULL,
  update_date date NOT NULL DEFAULT current_date,
  period_type text NOT NULL DEFAULT 'weekly' CHECK (period_type IN ('weekly', 'monthly', 'ad_hoc')),
  progress_percent integer CHECK (progress_percent IS NULL OR (progress_percent >= 0 AND progress_percent <= 100)),
  description text NOT NULL,
  next_planned_activity text,
  blockers_or_delays text,
  delay_reason text,
  created_by uuid,
  created_by_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.progress_updates TO authenticated;
GRANT ALL ON public.progress_updates TO service_role;
ALTER TABLE public.progress_updates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authorized users can view progress updates"
  ON public.progress_updates FOR SELECT TO authenticated
  USING (public.can_view_engineering_details(auth.uid(), project_id));

CREATE POLICY "Management or assigned engineer can insert progress updates"
  ON public.progress_updates FOR INSERT TO authenticated
  WITH CHECK (public.can_edit_engineering(auth.uid(), project_id));

CREATE POLICY "Management or assigned engineer can update progress updates"
  ON public.progress_updates FOR UPDATE TO authenticated
  USING (public.can_edit_engineering(auth.uid(), project_id))
  WITH CHECK (public.can_edit_engineering(auth.uid(), project_id));

CREATE POLICY "Management can delete progress updates"
  ON public.progress_updates FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'management'));

-- 11. Issues / Risks register
CREATE TABLE public.project_issues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  kind text NOT NULL DEFAULT 'issue' CHECK (kind IN ('issue', 'risk', 'decision')),
  severity text NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  owner_name text,
  due_date date,
  requires_management_decision boolean NOT NULL DEFAULT false,
  resolution_status text NOT NULL DEFAULT 'open' CHECK (resolution_status IN ('open', 'in_progress', 'resolved', 'closed')),
  resolution_notes text,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_issues TO authenticated;
GRANT ALL ON public.project_issues TO service_role;
ALTER TABLE public.project_issues ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER trg_issues_updated_at
  BEFORE UPDATE ON public.project_issues
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY "Authorized users can view issues"
  ON public.project_issues FOR SELECT TO authenticated
  USING (public.can_view_engineering_details(auth.uid(), project_id));

CREATE POLICY "Management or assigned engineer can insert issues"
  ON public.project_issues FOR INSERT TO authenticated
  WITH CHECK (public.can_edit_engineering(auth.uid(), project_id));

CREATE POLICY "Management or assigned engineer can update issues"
  ON public.project_issues FOR UPDATE TO authenticated
  USING (public.can_edit_engineering(auth.uid(), project_id))
  WITH CHECK (public.can_edit_engineering(auth.uid(), project_id));

CREATE POLICY "Management can delete issues"
  ON public.project_issues FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'management'));

-- 12. Engineering comments
CREATE TABLE public.project_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  body text NOT NULL,
  author_id uuid,
  author_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.project_comments TO authenticated;
GRANT ALL ON public.project_comments TO service_role;
ALTER TABLE public.project_comments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authorized users can view project comments"
  ON public.project_comments FOR SELECT TO authenticated
  USING (public.can_view_engineering_details(auth.uid(), project_id));

CREATE POLICY "Management or assigned engineer can add comments"
  ON public.project_comments FOR INSERT TO authenticated
  WITH CHECK (public.can_edit_engineering(auth.uid(), project_id));

CREATE POLICY "Management can delete comments"
  ON public.project_comments FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'management'));

-- 13. Engineering attachments (site photos & engineering docs ONLY)
CREATE TABLE public.project_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  update_id uuid REFERENCES public.progress_updates(id) ON DELETE SET NULL,
  milestone_id uuid REFERENCES public.project_milestones(id) ON DELETE SET NULL,
  file_name text NOT NULL,
  file_path text NOT NULL,
  mime_type text,
  file_size bigint,
  category text NOT NULL DEFAULT 'site_photo' CHECK (category IN ('site_photo', 'engineering_doc', 'drawing', 'other')),
  caption text,
  uploaded_by uuid,
  uploaded_by_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.project_attachments TO authenticated;
GRANT ALL ON public.project_attachments TO service_role;
ALTER TABLE public.project_attachments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authorized users can view engineering attachments"
  ON public.project_attachments FOR SELECT TO authenticated
  USING (public.can_view_engineering_details(auth.uid(), project_id));

CREATE POLICY "Management or assigned engineer can upload attachments"
  ON public.project_attachments FOR INSERT TO authenticated
  WITH CHECK (public.can_edit_engineering(auth.uid(), project_id));

CREATE POLICY "Management or assigned engineer can delete attachments"
  ON public.project_attachments FOR DELETE TO authenticated
  USING (public.can_edit_engineering(auth.uid(), project_id));

-- 14. FINANCIAL TABLES (Strictly Management & Finance ONLY — ZERO Engineer access)
CREATE TABLE public.supplier_quotations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  supplier_name text NOT NULL,
  reference_number text NOT NULL,
  quotation_date date NOT NULL,
  amount numeric(15, 2) NOT NULL CHECK (amount > 0),
  currency text NOT NULL DEFAULT 'LYD' CHECK (currency IN ('LYD', 'USD', 'EUR', 'TND', 'TRY', 'EGP')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'under_review', 'accepted_externally', 'superseded', 'rejected')),
  notes text,
  attachment_path text,
  attachment_name text,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.supplier_quotations TO authenticated;
GRANT ALL ON public.supplier_quotations TO service_role;
ALTER TABLE public.supplier_quotations ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER trg_quotations_updated_at
  BEFORE UPDATE ON public.supplier_quotations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY "Only management and finance can access quotations"
  ON public.supplier_quotations FOR ALL TO authenticated
  USING (public.can_access_financials(auth.uid()))
  WITH CHECK (public.can_access_financials(auth.uid()));

CREATE TABLE public.financial_commitments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  quotation_id uuid REFERENCES public.supplier_quotations(id) ON DELETE SET NULL,
  supplier_name text NOT NULL,
  approval_reference text NOT NULL,
  approval_date date NOT NULL,
  description text NOT NULL,
  amount numeric(15, 2) NOT NULL CHECK (amount > 0),
  currency text NOT NULL DEFAULT 'LYD' CHECK (currency IN ('LYD', 'USD', 'EUR', 'TND', 'TRY', 'EGP')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'partially_paid', 'fully_paid', 'cancelled')),
  invoiced_amount numeric(15, 2) NOT NULL DEFAULT 0 CHECK (invoiced_amount >= 0),
  notes text,
  attachment_path text,
  attachment_name text,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, approval_reference)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.financial_commitments TO authenticated;
GRANT ALL ON public.financial_commitments TO service_role;
ALTER TABLE public.financial_commitments ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER trg_commitments_updated_at
  BEFORE UPDATE ON public.financial_commitments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY "Only management and finance can access commitments"
  ON public.financial_commitments FOR ALL TO authenticated
  USING (public.can_access_financials(auth.uid()))
  WITH CHECK (public.can_access_financials(auth.uid()));

CREATE TABLE public.financial_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  commitment_id uuid REFERENCES public.financial_commitments(id) ON DELETE SET NULL,
  supplier_name text NOT NULL,
  payment_reference text NOT NULL UNIQUE,
  payment_date date NOT NULL,
  amount numeric(15, 2) NOT NULL CHECK (amount > 0),
  currency text NOT NULL DEFAULT 'LYD' CHECK (currency IN ('LYD', 'USD', 'EUR', 'TND', 'TRY', 'EGP')),
  invoice_reference text,
  description text,
  attachment_path text,
  attachment_name text,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.financial_payments TO authenticated;
GRANT ALL ON public.financial_payments TO service_role;
ALTER TABLE public.financial_payments ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER trg_payments_updated_at
  BEFORE UPDATE ON public.financial_payments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY "Only management and finance can access payments"
  ON public.financial_payments FOR ALL TO authenticated
  USING (public.can_access_financials(auth.uid()))
  WITH CHECK (public.can_access_financials(auth.uid()));

CREATE TABLE public.financial_forecasts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  estimated_remaining_amount numeric(15, 2) NOT NULL CHECK (estimated_remaining_amount >= 0),
  currency text NOT NULL DEFAULT 'LYD' CHECK (currency IN ('LYD', 'USD', 'EUR', 'TND', 'TRY', 'EGP')),
  as_of_date date NOT NULL DEFAULT current_date,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.financial_forecasts TO authenticated;
GRANT ALL ON public.financial_forecasts TO service_role;
ALTER TABLE public.financial_forecasts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Only management and finance can access forecasts"
  ON public.financial_forecasts FOR ALL TO authenticated
  USING (public.can_access_financials(auth.uid()))
  WITH CHECK (public.can_access_financials(auth.uid()));

-- 15. Audit logs table (financial audit rows strictly hidden from Engineers)
CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
  entity_type text NOT NULL,
  entity_id uuid,
  action text NOT NULL,
  is_financial boolean NOT NULL DEFAULT false,
  summary_ar text NOT NULL,
  details jsonb,
  actor_id uuid,
  actor_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.audit_logs TO authenticated;
GRANT ALL ON public.audit_logs TO service_role;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authorized users can read permitted audit logs"
  ON public.audit_logs FOR SELECT TO authenticated
  USING (
    (is_financial = true AND public.can_access_financials(auth.uid()))
    OR (
      is_financial = false
      AND (
        public.has_role(auth.uid(), 'management')
        OR public.has_role(auth.uid(), 'finance')
        OR (project_id IS NOT NULL AND public.is_assigned_engineer(auth.uid(), project_id))
      )
    )
  );

CREATE POLICY "Internal users can append permitted audit logs"
  ON public.audit_logs FOR INSERT TO authenticated
  WITH CHECK (
    public.is_internal_user(auth.uid())
    AND (is_financial = false OR public.can_access_financials(auth.uid()))
  );

-- 16. Storage RLS policies
CREATE POLICY "Internal authorized users can view project files"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'project-files'
    AND public.can_view_engineering_details(auth.uid(), public.try_parse_uuid((storage.foldername(name))[1]))
  );

CREATE POLICY "Management or assigned engineer can upload project files"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'project-files'
    AND public.can_edit_engineering(auth.uid(), public.try_parse_uuid((storage.foldername(name))[1]))
  );

CREATE POLICY "Management or assigned engineer can delete project files"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'project-files'
    AND public.can_edit_engineering(auth.uid(), public.try_parse_uuid((storage.foldername(name))[1]))
  );

CREATE POLICY "Only management and finance can view financial files"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'financial-files'
    AND public.can_access_financials(auth.uid())
  );

CREATE POLICY "Only management and finance can upload financial files"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'financial-files'
    AND public.can_access_financials(auth.uid())
  );

CREATE POLICY "Only management and finance can delete financial files"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'financial-files'
    AND public.can_access_financials(auth.uid())
  );

-- 17. Auth lifecycle triggers: auto-create profile and apply matching invitation upon email confirmation
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name text;
BEGIN
  v_name := COALESCE(
    NULLIF(btrim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    split_part(COALESCE(NEW.email, ''), '@', 1)
  );
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (NEW.id, lower(btrim(COALESCE(NEW.email, ''))), v_name)
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = CASE WHEN btrim(public.profiles.full_name) = '' THEN EXCLUDED.full_name ELSE public.profiles.full_name END;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

CREATE OR REPLACE FUNCTION public.apply_invitation_on_confirm()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inv record;
  v_pid uuid;
BEGIN
  IF NEW.email_confirmed_at IS NULL OR NEW.email IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_inv
  FROM public.user_invitations
  WHERE lower(btrim(email)) = lower(btrim(NEW.email))
    AND status = 'pending'
  ORDER BY created_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  -- Update profile name if invitation provided one and profile still has default
  IF v_inv.full_name IS NOT NULL AND btrim(v_inv.full_name) <> '' THEN
    UPDATE public.profiles
    SET full_name = v_inv.full_name
    WHERE id = NEW.id AND (full_name = '' OR full_name = split_part(lower(btrim(NEW.email)), '@', 1));
  END IF;

  INSERT INTO public.user_roles (user_id, role, assigned_by)
  VALUES (NEW.id, v_inv.role, v_inv.invited_by)
  ON CONFLICT (user_id, role) DO NOTHING;

  IF v_inv.assigned_project_ids IS NOT NULL THEN
    FOREACH v_pid IN ARRAY v_inv.assigned_project_ids LOOP
      INSERT INTO public.project_assignments (project_id, user_id, assigned_by)
      VALUES (v_pid, NEW.id, v_inv.invited_by)
      ON CONFLICT (project_id, user_id) DO NOTHING;
    END LOOP;
  END IF;

  UPDATE public.user_invitations
  SET status = 'accepted', accepted_at = now()
  WHERE id = v_inv.id;

  INSERT INTO public.audit_logs (entity_type, entity_id, action, is_financial, summary_ar, details, actor_id, actor_name)
  VALUES (
    'invitation',
    v_inv.id,
    'accepted',
    false,
    'تم قبول الدعوة وتفعيل صلاحية المستخدم: ' || lower(btrim(NEW.email)),
    jsonb_build_object('role', v_inv.role, 'email', lower(btrim(NEW.email))),
    NEW.id,
    COALESCE(v_inv.full_name, lower(btrim(NEW.email)))
  );

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_confirmed_apply_invite
  AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.apply_invitation_on_confirm();

-- 18. Seed the 6 Almadina projects (strictly stated facts only; unknown fields stay NULL)
INSERT INTO public.projects (
  id, code, name_ar, name_en, project_type, location, description,
  responsible_engineer_name, target_completion_date, target_completion_precision,
  status, progress_percent, current_activities, next_stages, tenders_notes
) VALUES
(
  '10000000-0000-4000-8000-000000000001',
  'ALM-01',
  'شركة المدائن',
  'Almadain Company',
  'construction',
  'طريق الحامية',
  NULL,
  'م. عبدالحميد شرفي',
  '2027-07-01',
  'month',
  'active',
  NULL,
  NULL,
  NULL,
  NULL
),
(
  '10000000-0000-4000-8000-000000000002',
  'ALM-02',
  'شركة الإسمنتيات',
  'Al-Ismentiyat Company',
  'construction',
  'طريق الحامية',
  NULL,
  'م. عبدالحميد شرفي',
  '2028-01-01',
  'month',
  'active',
  NULL,
  NULL,
  NULL,
  NULL
),
(
  '10000000-0000-4000-8000-000000000003',
  'ALM-03',
  'عمارة اقزير',
  'Aqzeer Building',
  'construction',
  'مزدوج اقزير',
  NULL,
  'م. محمود حامد',
  '2027-05-01',
  'month',
  'in_progress',
  NULL,
  'تركيب ألواح الجبس بورد وتركيب السيراميك',
  NULL,
  NULL
),
(
  '10000000-0000-4000-8000-000000000004',
  'ALM-04',
  'المطعم',
  'Restaurant',
  'construction',
  'المقر الرئيسي',
  NULL,
  'م. عبدالحميد شرفي',
  '2027-02-01',
  'month',
  'in_progress',
  NULL,
  'أعمال الطلاء جارية حالياً',
  'تجهيز وتركيب المعدات، طلب أثاث المطعم، الديكور الداخلي لغرفة كبار الشخصيات (VIP)',
  'بانتظار عروض أسعار معدات المطبخ من شركتي المحيط والنجمة'
),
(
  '10000000-0000-4000-8000-000000000005',
  'ALM-05',
  'البنية التحتية',
  'Infrastructure',
  'infrastructure',
  'المقر الرئيسي',
  NULL,
  'م. عبدالحميد شرفي',
  NULL,
  'month',
  'active',
  NULL,
  NULL,
  NULL,
  NULL
),
(
  '10000000-0000-4000-8000-000000000006',
  'ALM-06',
  'عمارة العمال',
  'Workers Building',
  'renovation',
  'المقر الرئيسي',
  'مشروع ترميم وتأهيل وليس إنشاءً جديداً — لم تبدأ الأعمال بعد',
  'م. عبدالحميد شرفي',
  NULL,
  'month',
  'not_started',
  NULL,
  NULL,
  NULL,
  NULL
);

-- Seed only explicitly named activities/stages as milestones (with NULL dates & NULL completion — never invented)
INSERT INTO public.project_milestones (
  project_id, title, description, owner_name, planned_start, planned_end, actual_start, actual_end, status, completion_percent, sort_order
) VALUES
(
  '10000000-0000-4000-8000-000000000003',
  'تركيب ألواح الجبس بورد',
  'Gypsum board installation',
  'م. محمود حامد',
  NULL, NULL, NULL, NULL,
  'in_progress', NULL, 1
),
(
  '10000000-0000-4000-8000-000000000003',
  'تركيب السيراميك',
  'Ceramic installation',
  'م. محمود حامد',
  NULL, NULL, NULL, NULL,
  'in_progress', NULL, 2
),
(
  '10000000-0000-4000-8000-000000000004',
  'أعمال الطلاء',
  'Painting in progress',
  'م. عبدالحميد شرفي',
  NULL, NULL, NULL, NULL,
  'in_progress', NULL, 1
),
(
  '10000000-0000-4000-8000-000000000004',
  'تجهيز وتركيب معدات المطبخ',
  'بانتظار عروض الأسعار من شركتي المحيط والنجمة (Kitchen equipment tenders awaited)',
  'م. عبدالحميد شرفي',
  NULL, NULL, NULL, NULL,
  'not_started', NULL, 2
),
(
  '10000000-0000-4000-8000-000000000004',
  'طلب وتوريد أثاث المطعم',
  'Ordering restaurant furniture',
  'م. عبدالحميد شرفي',
  NULL, NULL, NULL, NULL,
  'not_started', NULL, 3
),
(
  '10000000-0000-4000-8000-000000000004',
  'الديكور الداخلي لغرفة كبار الشخصيات (VIP)',
  'Internal decoration of VIP room',
  'م. عبدالحميد شرفي',
  NULL, NULL, NULL, NULL,
  'not_started', NULL, 4
);

-- Indexes for fast filtering & reporting
CREATE INDEX idx_milestones_project ON public.project_milestones (project_id);
CREATE INDEX idx_updates_project_date ON public.progress_updates (project_id, update_date DESC);
CREATE INDEX idx_issues_project_status ON public.project_issues (project_id, resolution_status);
CREATE INDEX idx_quotations_project ON public.supplier_quotations (project_id);
CREATE INDEX idx_commitments_project ON public.financial_commitments (project_id);
CREATE INDEX idx_payments_project_date ON public.financial_payments (project_id, payment_date DESC);
CREATE INDEX idx_audit_logs_project_date ON public.audit_logs (project_id, created_at DESC);
