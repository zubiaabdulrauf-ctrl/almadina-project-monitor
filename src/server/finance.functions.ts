import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { AppRole } from "@/lib/domain";
import { calculateCommitmentBalances, summarizeFinancialsByCurrency } from "@/lib/financial-calculations";

async function assertFinanceAccess(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  userId: string,
): Promise<{ role: "management" | "finance"; actorName: string }> {
  const [{ data: profile }, { data: roles }] = await Promise.all([
    supabase.from("profiles").select("full_name, email, is_active").eq("id", userId).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", userId),
  ]);
  if (profile && profile.is_active === false) {
    throw new Error("Forbidden: الحساب غير نشط");
  }
  const list = ((roles ?? []) as { role: AppRole }[]).map((r) => r.role);
  if (list.includes("management")) {
    return { role: "management", actorName: profile?.full_name || profile?.email || "الإدارة" };
  }
  if (list.includes("finance")) {
    return { role: "finance", actorName: profile?.full_name || profile?.email || "المالية" };
  }
  throw new Error("Forbidden: الوصول للبيانات المالية مقصور على الإدارة والمالية فقط");
}

const currencyEnum = z.enum(["LYD", "USD", "EUR", "TND", "TRY", "EGP"]);

export const getFinanceDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input?: { projectId?: string }) =>
    z.object({ projectId: z.string().uuid().optional() }).optional().parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertFinanceAccess(supabase, userId);

    const pid = data?.projectId;
    const qProjects = supabase.from("projects").select("id, code, name_ar, name_en, location, status, is_archived").order("code");
    const qQuotes = supabase.from("supplier_quotations").select("*").order("quotation_date", { ascending: false });
    const qCommitments = supabase.from("financial_commitments").select("*").order("approval_date", { ascending: false });
    const qPayments = supabase.from("financial_payments").select("*").order("payment_date", { ascending: false });
    const qForecasts = supabase.from("financial_forecasts").select("*").order("as_of_date", { ascending: false });

    if (pid) {
      qQuotes.eq("project_id", pid);
      qCommitments.eq("project_id", pid);
      qPayments.eq("project_id", pid);
      qForecasts.eq("project_id", pid);
    }

    const [
      { data: projects, error: pErr },
      { data: quotations, error: qErr },
      { data: commitments, error: cErr },
      { data: payments, error: payErr },
      { data: forecasts, error: fErr },
    ] = await Promise.all([qProjects, qQuotes, qCommitments, qPayments, qForecasts]);

    if (pErr || qErr || cErr || payErr || fErr) {
      throw new Error(pErr?.message || qErr?.message || cErr?.message || payErr?.message || fErr?.message);
    }

    const safeQuotes = quotations ?? [];
    const safeCommitments = commitments ?? [];
    const safePayments = payments ?? [];
    const safeForecasts = forecasts ?? [];

    const overallSummary = summarizeFinancialsByCurrency({
      quotations: safeQuotes,
      commitments: safeCommitments,
      payments: safePayments,
      forecasts: safeForecasts,
    });

    const commitmentBalances = Object.fromEntries(
      calculateCommitmentBalances(safeCommitments, safePayments).entries(),
    );

    const projectSummaries = (projects ?? []).map((proj) => ({
      project: proj,
      byCurrency: summarizeFinancialsByCurrency({
        quotations: safeQuotes.filter((q) => q.project_id === proj.id),
        commitments: safeCommitments.filter((c) => c.project_id === proj.id),
        payments: safePayments.filter((p) => p.project_id === proj.id),
        forecasts: safeForecasts.filter((f) => f.project_id === proj.id),
      }),
    }));

    return {
      projects: projects ?? [],
      quotations: safeQuotes,
      commitments: safeCommitments,
      payments: safePayments,
      forecasts: safeForecasts,
      commitmentBalances,
      overallSummary,
      projectSummaries,
    };
  });

const quotationSchema = z.object({
  id: z.string().uuid().optional(),
  project_id: z.string().uuid(),
  supplier_name: z.string().trim().min(2, "يرجى إدخال اسم المورد").max(160),
  reference_number: z.string().trim().min(1, "يرجى إدخال رقم المرجع").max(80),
  quotation_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  amount: z.number().positive("المبلغ يجب أن يكون أكبر من صفر"),
  currency: currencyEnum.default("LYD"),
  status: z.enum(["pending", "under_review", "accepted_externally", "superseded", "rejected"]).default("pending"),
  notes: z.string().trim().max(1500).nullable().optional(),
  attachment_path: z.string().max(500).nullable().optional(),
  attachment_name: z.string().max(255).nullable().optional(),
});

export const saveQuotation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.infer<typeof quotationSchema>) => quotationSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { actorName } = await assertFinanceAccess(supabase, userId);

    const payload = {
      project_id: data.project_id,
      supplier_name: data.supplier_name,
      reference_number: data.reference_number,
      quotation_date: data.quotation_date,
      amount: data.amount,
      currency: data.currency,
      status: data.status,
      notes: data.notes || null,
      attachment_path: data.attachment_path || null,
      attachment_name: data.attachment_name || null,
      updated_by: userId,
    };

    const res = data.id
      ? await supabase.from("supplier_quotations").update(payload).eq("id", data.id).select("*").single()
      : await supabase.from("supplier_quotations").insert({ ...payload, created_by: userId }).select("*").single();
    if (res.error) throw new Error(res.error.message);

    await supabase.from("audit_logs").insert({
      project_id: data.project_id,
      entity_type: "quotation",
      entity_id: res.data.id,
      action: data.id ? "updated" : "created",
      is_financial: true,
      summary_ar: `${data.id ? "تحديث" : "تسجيل"} عرض سعر من ${data.supplier_name} (${data.amount} ${data.currency})`,
      details: { reference: data.reference_number, amount: data.amount, currency: data.currency, status: data.status },
      actor_id: userId,
      actor_name: actorName,
    });
    return res.data;
  });

const commitmentSchema = z.object({
  id: z.string().uuid().optional(),
  project_id: z.string().uuid(),
  quotation_id: z.string().uuid().nullable().optional(),
  supplier_name: z.string().trim().min(2, "يرجى إدخال اسم المورد").max(160),
  approval_reference: z.string().trim().min(1, "يرجى إدخال مرجع الاعتماد").max(80),
  approval_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  description: z.string().trim().min(3, "يرجى إدخال وصف الالتزام").max(1000),
  amount: z.number().positive("المبلغ يجب أن يكون أكبر من صفر"),
  invoiced_amount: z.number().min(0, "قيمة الفواتير لا يمكن أن تكون سالبة").default(0),
  currency: currencyEnum.default("LYD"),
  status: z.enum(["active", "partially_paid", "fully_paid", "cancelled"]).default("active"),
  notes: z.string().trim().max(1500).nullable().optional(),
  attachment_path: z.string().max(500).nullable().optional(),
  attachment_name: z.string().max(255).nullable().optional(),
});

export const saveCommitment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.infer<typeof commitmentSchema>) => commitmentSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { actorName } = await assertFinanceAccess(supabase, userId);

    const payload = {
      project_id: data.project_id,
      quotation_id: data.quotation_id || null,
      supplier_name: data.supplier_name,
      approval_reference: data.approval_reference,
      approval_date: data.approval_date,
      description: data.description,
      amount: data.amount,
      invoiced_amount: data.invoiced_amount,
      currency: data.currency,
      status: data.status,
      notes: data.notes || null,
      attachment_path: data.attachment_path || null,
      attachment_name: data.attachment_name || null,
      updated_by: userId,
    };

    const res = data.id
      ? await supabase.from("financial_commitments").update(payload).eq("id", data.id).select("*").single()
      : await supabase.from("financial_commitments").insert({ ...payload, created_by: userId }).select("*").single();

    if (res.error) {
      if (res.error.code === "23505") {
        throw new Error("مرجع الاعتماد / أمر الشراء مسجل مسبقاً لهذا المشروع.");
      }
      throw new Error(res.error.message);
    }

    // If linked to a pending quotation, mark quotation as accepted_externally to prevent double counting
    if (data.quotation_id) {
      await supabase
        .from("supplier_quotations")
        .update({ status: "accepted_externally", updated_by: userId })
        .eq("id", data.quotation_id)
        .in("status", ["pending", "under_review"]);
    }

    await supabase.from("audit_logs").insert({
      project_id: data.project_id,
      entity_type: "commitment",
      entity_id: res.data.id,
      action: data.id ? "updated" : "created",
      is_financial: true,
      summary_ar: `${data.id ? "تحديث" : "تسجيل"} التزام مالي معتمد — ${data.supplier_name} (${data.amount} ${data.currency})`,
      details: { approval_reference: data.approval_reference, amount: data.amount, currency: data.currency },
      actor_id: userId,
      actor_name: actorName,
    });
    return res.data;
  });

const paymentSchema = z.object({
  id: z.string().uuid().optional(),
  project_id: z.string().uuid(),
  commitment_id: z.string().uuid().nullable().optional(),
  supplier_name: z.string().trim().min(2, "يرجى إدخال اسم المورد").max(160),
  payment_reference: z.string().trim().min(1, "يرجى إدخال مرجع الدفعة").max(80),
  payment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  amount: z.number().positive("قيمة الدفعة يجب أن تكون أكبر من صفر"),
  currency: currencyEnum.default("LYD"),
  invoice_reference: z.string().trim().max(80).nullable().optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  attachment_path: z.string().max(500).nullable().optional(),
  attachment_name: z.string().max(255).nullable().optional(),
});

export const savePayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.infer<typeof paymentSchema>) => paymentSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { actorName } = await assertFinanceAccess(supabase, userId);

    // Check currency match if linked to a commitment
    if (data.commitment_id) {
      const { data: comm } = await supabase
        .from("financial_commitments")
        .select("id, currency, amount, status")
        .eq("id", data.commitment_id)
        .maybeSingle();
      if (!comm) throw new Error("الالتزام المرتبط غير موجود");
      if (comm.currency !== data.currency) {
        throw new Error(`عملة الدفعة (${data.currency}) يجب أن تطابق عملة الالتزام المرتبط (${comm.currency})`);
      }
    }

    const payload = {
      project_id: data.project_id,
      commitment_id: data.commitment_id || null,
      supplier_name: data.supplier_name,
      payment_reference: data.payment_reference.trim(),
      payment_date: data.payment_date,
      amount: data.amount,
      currency: data.currency,
      invoice_reference: data.invoice_reference || null,
      description: data.description || null,
      attachment_path: data.attachment_path || null,
      attachment_name: data.attachment_name || null,
      updated_by: userId,
    };

    const res = data.id
      ? await supabase.from("financial_payments").update(payload).eq("id", data.id).select("*").single()
      : await supabase.from("financial_payments").insert({ ...payload, created_by: userId }).select("*").single();

    if (res.error) {
      if (res.error.code === "23505") {
        throw new Error("مرجع الدفعة مكرر! هذا الرقم مسجل بالفعل في النظام.");
      }
      throw new Error(res.error.message);
    }

    // Auto-update linked commitment status (partially_paid / fully_paid)
    if (data.commitment_id) {
      const [{ data: comm }, { data: linkedPays }] = await Promise.all([
        supabase.from("financial_commitments").select("amount, status").eq("id", data.commitment_id).single(),
        supabase.from("financial_payments").select("amount").eq("commitment_id", data.commitment_id),
      ]);
      if (comm && comm.status !== "cancelled") {
        const totalPaid = (linkedPays ?? []).reduce((acc, p) => acc + Number(p.amount), 0);
        const nextStatus =
          totalPaid >= Number(comm.amount)
            ? "fully_paid"
            : totalPaid > 0
              ? "partially_paid"
              : "active";
        await supabase
          .from("financial_commitments")
          .update({ status: nextStatus, updated_by: userId })
          .eq("id", data.commitment_id);
      }
    }

    await supabase.from("audit_logs").insert({
      project_id: data.project_id,
      entity_type: "payment",
      entity_id: res.data.id,
      action: data.id ? "updated" : "created",
      is_financial: true,
      summary_ar: `${data.id ? "تحديث" : "تسجيل"} دفعة مالية (${data.payment_reference}) — ${data.amount} ${data.currency}`,
      details: { supplier: data.supplier_name, amount: data.amount, currency: data.currency, reference: data.payment_reference },
      actor_id: userId,
      actor_name: actorName,
    });
    return res.data;
  });

const forecastSchema = z.object({
  project_id: z.string().uuid(),
  estimated_remaining_amount: z.number().min(0, "القيمة التقديرية لا يمكن أن تكون سالبة"),
  currency: currencyEnum.default("LYD"),
  as_of_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export const saveForecast = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.infer<typeof forecastSchema>) => forecastSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { actorName } = await assertFinanceAccess(supabase, userId);

    const { data: created, error } = await supabase
      .from("financial_forecasts")
      .insert({
        project_id: data.project_id,
        estimated_remaining_amount: data.estimated_remaining_amount,
        currency: data.currency,
        as_of_date: data.as_of_date,
        notes: data.notes || null,
        created_by: userId,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);

    await supabase.from("audit_logs").insert({
      project_id: data.project_id,
      entity_type: "forecast",
      entity_id: created.id,
      action: "created",
      is_financial: true,
      summary_ar: `تسجيل تقدير اختياري للمتبقي حتى الإنجاز (${data.estimated_remaining_amount} ${data.currency})`,
      actor_id: userId,
      actor_name: actorName,
    });
    return created;
  });