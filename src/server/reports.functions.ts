import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { AppRole } from "@/lib/domain";
import { summarizeFinancialsByCurrency, type CurrencyFinancialSummary } from "@/lib/financial-calculations";

const reportInputSchema = z.object({
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  projectId: z.string().uuid().optional(),
});

export const generatePeriodReport = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.infer<typeof reportInputSchema>) => reportInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const [{ data: profile }, { data: roles }, { data: assignments }] = await Promise.all([
      supabase.from("profiles").select("is_active").eq("id", userId).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", userId),
      supabase.from("project_assignments").select("project_id").eq("user_id", userId),
    ]);
    if (profile && profile.is_active === false) throw new Error("Forbidden");
    const roleList = (roles ?? []).map((r) => r.role as AppRole);
    const role: AppRole | null = roleList.includes("management")
      ? "management"
      : roleList.includes("finance")
        ? "finance"
        : roleList.includes("engineer")
          ? "engineer"
          : null;
    if (!role) throw new Error("Forbidden");

    const assignedIds = (assignments ?? []).map((a) => a.project_id);

    const qProjects = supabase.from("projects").select("*").eq("is_archived", false).order("code");
    const qMilestones = supabase.from("project_milestones").select("*");
    const qUpdates = supabase
      .from("progress_updates")
      .select("*")
      .gte("update_date", data.fromDate)
      .lte("update_date", data.toDate)
      .order("update_date", { ascending: false });
    const qIssues = supabase.from("project_issues").select("*").order("created_at", { ascending: false });

    if (data.projectId) {
      qProjects.eq("id", data.projectId);
      qMilestones.eq("project_id", data.projectId);
      qUpdates.eq("project_id", data.projectId);
      qIssues.eq("project_id", data.projectId);
    }

    const [{ data: projects }, { data: milestones }, { data: updates }, { data: issues }] = await Promise.all([
      qProjects,
      qMilestones,
      qUpdates,
      qIssues,
    ]);

    const filteredProjects =
      role === "engineer"
        ? (projects ?? []).filter((p) => assignedIds.includes(p.id))
        : (projects ?? []);

    // Strictly omit ALL financial data for Engineers
    let financialPeriod: {
      overall: CurrencyFinancialSummary[];
      periodPayments: {
        id: string;
        project_id: string;
        supplier_name: string;
        payment_reference: string;
        payment_date: string;
        amount: number;
        currency: string;
      }[];
      periodCommitments: {
        id: string;
        project_id: string;
        supplier_name: string;
        approval_reference: string;
        approval_date: string;
        amount: number;
        currency: string;
        status: string;
      }[];
    } | null = null;

    if (role === "management" || role === "finance") {
      const qQ = supabase.from("supplier_quotations").select("id, project_id, amount, currency, status");
      const qC = supabase.from("financial_commitments").select("id, project_id, supplier_name, approval_reference, approval_date, amount, invoiced_amount, currency, status");
      const qP = supabase.from("financial_payments").select("id, project_id, commitment_id, supplier_name, payment_reference, payment_date, amount, currency");
      const qF = supabase.from("financial_forecasts").select("id, project_id, estimated_remaining_amount, currency, as_of_date, created_at");

      if (data.projectId) {
        qQ.eq("project_id", data.projectId);
        qC.eq("project_id", data.projectId);
        qP.eq("project_id", data.projectId);
        qF.eq("project_id", data.projectId);
      }
      const [{ data: qs }, { data: cs }, { data: ps }, { data: fs }] = await Promise.all([qQ, qC, qP, qF]);
      financialPeriod = {
        overall: summarizeFinancialsByCurrency({
          quotations: qs ?? [],
          commitments: cs ?? [],
          payments: ps ?? [],
          forecasts: fs ?? [],
        }),
        periodPayments: (ps ?? [])
          .filter((p) => p.payment_date >= data.fromDate && p.payment_date <= data.toDate)
          .map((p) => ({
            id: p.id,
            project_id: p.project_id,
            supplier_name: p.supplier_name,
            payment_reference: p.payment_reference,
            payment_date: p.payment_date,
            amount: Number(p.amount),
            currency: p.currency,
          })),
        periodCommitments: (cs ?? [])
          .filter((c) => c.approval_date >= data.fromDate && c.approval_date <= data.toDate)
          .map((c) => ({
            id: c.id,
            project_id: c.project_id,
            supplier_name: c.supplier_name,
            approval_reference: c.approval_reference,
            approval_date: c.approval_date,
            amount: Number(c.amount),
            currency: c.currency,
            status: c.status,
          })),
      };
    }

    return {
      role,
      fromDate: data.fromDate,
      toDate: data.toDate,
      projects: filteredProjects,
      milestones: milestones ?? [],
      updates: updates ?? [],
      issues: issues ?? [],
      financialPeriod,
    };
  });