import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { AppRole } from "@/lib/domain";
import { summarizeFinancialsByCurrency, type CurrencyFinancialSummary } from "@/lib/financial-calculations";

import { getRoleHelper } from "@/lib/authorization";
import {
  assertProgressApprovalAccess,
  assertProjectAccess,
  canReadFinancials,
  canSubmitProgressUpdate,
  canWriteFinancials,
  getInitialProgressReviewStatus,
  PROJECT_COLUMNS,
  shouldSyncOfficialProjectProgress,
} from "@/lib/access-control";

async function getTenderNotes(supabase: Parameters<typeof getRoleHelper>[0], role: AppRole, ids: string[]) {
  if (!canReadFinancials(role) || ids.length === 0) return new Map<string, string | null>();
  const { data, error } = await supabase.from("project_financial_notes").select("project_id, tenders_notes").in("project_id", ids);
  if (error) throw new Error(error.message);
  return new Map((data ?? []).map((note) => [note.project_id, note.tenders_notes]));
}

export const getDashboardOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { role, assignedProjectIds } = await getRoleHelper(supabase, userId);
    assertProjectAccess(role);

    const [
      { data: projects, error: projErr },
      { data: milestones },
      { data: updates },
      { data: issues },
      { data: assignments },
      { data: pendingUpdates },
    ] = await Promise.all([
      supabase.from("projects").select(PROJECT_COLUMNS).order("code", { ascending: true, nullsFirst: false }),
      supabase.from("project_milestones").select("*").order("planned_end", { ascending: true, nullsFirst: false }),
      supabase.from("progress_updates").select("*").order("update_date", { ascending: false }).order("created_at", { ascending: false }).limit(30),
      supabase.from("project_issues").select("*").order("created_at", { ascending: false }),
      supabase.from("project_assignments").select("project_id, user_id, is_primary"),
      role === "management"
        ? supabase.from("progress_updates").select("*").eq("review_status", "pending").order("created_at", { ascending: false }).limit(50)
        : Promise.resolve({ data: [] as never[] }),
    ]);

    if (projErr) throw new Error(projErr.message);
    const notes = await getTenderNotes(supabase, role, (projects ?? []).map((p) => p.id));

    let financialSummary: CurrencyFinancialSummary[] | null = null;
    if (canReadFinancials(role)) {
      const [{ data: quotes }, { data: commitments }, { data: payments }, { data: forecasts }] = await Promise.all([
        supabase.from("supplier_quotations").select("id, project_id, amount, currency, status"),
        supabase.from("financial_commitments").select("id, project_id, amount, invoiced_amount, currency, status"),
        supabase.from("financial_payments").select("id, project_id, commitment_id, amount, currency"),
        supabase.from("financial_forecasts").select("id, project_id, estimated_remaining_amount, currency, as_of_date, created_at"),
      ]);
      financialSummary = summarizeFinancialsByCurrency({
        quotations: quotes ?? [],
        commitments: commitments ?? [],
        payments: payments ?? [],
        forecasts: forecasts ?? [],
      });
    }

    return {
      role,
      assignedProjectIds,
      projects: (projects ?? []).map((p) => ({ ...p, tenders_notes: notes.get(p.id) ?? null })),
      milestones: milestones ?? [],
      recentUpdates: updates ?? [],
      pendingUpdates: pendingUpdates ?? [],
      issues: issues ?? [],
      assignments: assignments ?? [],
      financialSummary,
      canManageFinancials: canWriteFinancials(role),
    };
  });

export const listProjects = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { role, assignedProjectIds } = await getRoleHelper(supabase, userId);
    assertProjectAccess(role);

    const [{ data: projects, error }, { data: milestones }, { data: issues }, { data: assignments }] = await Promise.all([
      supabase.from("projects").select(PROJECT_COLUMNS).order("code", { ascending: true, nullsFirst: false }),
      supabase.from("project_milestones").select("id, project_id, status, planned_end, actual_end"),
      supabase.from("project_issues").select("id, project_id, resolution_status, severity, requires_management_decision"),
      supabase.from("project_assignments").select("project_id, user_id, profiles(full_name, email)"),
    ]);
    if (error) throw new Error(error.message);
    const notes = await getTenderNotes(supabase, role, (projects ?? []).map((p) => p.id));

    return {
      role,
      assignedProjectIds,
      projects: (projects ?? []).map((p) => ({ ...p, tenders_notes: notes.get(p.id) ?? null })),
      milestones: milestones ?? [],
      issues: issues ?? [],
      assignments: assignments ?? [],
    };
  });

export const getProjectDetail = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { projectId: string }) => z.object({ projectId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { role, assignedProjectIds } = await getRoleHelper(supabase, userId);

    assertProjectAccess(role);
    const { data: row, error: projErr } = await supabase
      .from("projects")
      .select(PROJECT_COLUMNS)
      .eq("id", data.projectId)
      .maybeSingle();

    if (projErr) throw new Error(projErr.message);
    if (!row) throw new Error("المشروع غير موجود");
    const notes = await getTenderNotes(supabase, role, [data.projectId]);
    const project = { ...row, tenders_notes: notes.get(data.projectId) ?? null };

    const isAssigned = assignedProjectIds.includes(data.projectId);
    const canEditEngineering = role === "management" || (role === "engineer" && isAssigned);
    const canSubmitProgress = canSubmitProgressUpdate(role);
    const canApproveProgress = role === "management";
    const canViewDetails = true;

    const [
      { data: milestones },
      { data: updates },
      { data: issues },
      { data: comments },
      { data: attachments },
      { data: auditLogs },
      { data: assignments },
    ] = canViewDetails
      ? await Promise.all([
          supabase
            .from("project_milestones")
            .select("*")
            .eq("project_id", data.projectId)
            .order("sort_order", { ascending: true })
            .order("created_at", { ascending: true }),
          supabase
            .from("progress_updates")
            .select("*")
            .eq("project_id", data.projectId)
            .order("update_date", { ascending: false })
            .order("created_at", { ascending: false }),
          supabase
            .from("project_issues")
            .select("*")
            .eq("project_id", data.projectId)
            .order("created_at", { ascending: false }),
          supabase
            .from("project_comments")
            .select("*")
            .eq("project_id", data.projectId)
            .order("created_at", { ascending: false }),
          supabase
            .from("project_attachments")
            .select("*")
            .eq("project_id", data.projectId)
            .order("created_at", { ascending: false }),
          supabase
            .from("audit_logs")
            .select("*")
            .eq("project_id", data.projectId)
            .order("created_at", { ascending: false })
            .limit(100),
          supabase
            .from("project_assignments")
            .select("id, user_id, is_primary, profiles(id, full_name, email, job_title)")
            .eq("project_id", data.projectId),
        ])
      : [
          { data: [] },
          { data: [] },
          { data: [] },
          { data: [] },
          { data: [] },
          { data: [] },
          { data: [] },
        ];

    return {
      role,
      isAssigned,
      canEditEngineering,
      canSubmitProgress,
      canApproveProgress,
      canViewDetails,
      canAccessFinancials: canReadFinancials(role),
      canManageFinancials: canWriteFinancials(role),
      project,
      milestones: milestones ?? [],
      updates: updates ?? [],
      issues: issues ?? [],
      comments: comments ?? [],
      attachments: attachments ?? [],
      auditLogs: auditLogs ?? [],
      assignments: assignments ?? [],
    };
  });

const projectMutationSchema = z.object({
  id: z.string().uuid().optional(),
  code: z.string().trim().max(30).nullable().optional(),
  name_ar: z.string().trim().min(2, "يرجى إدخال اسم المشروع").max(160),
  name_en: z.string().trim().max(160).nullable().optional(),
  project_type: z.enum(["construction", "renovation", "infrastructure"]),
  location: z.string().trim().max(160).nullable().optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  responsible_engineer_name: z.string().trim().max(120).nullable().optional(),
  target_completion_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  target_completion_precision: z.enum(["day", "month"]).default("month"),
  status: z.enum(["active", "not_started", "in_progress", "delayed", "on_hold", "completed", "archived"]),
  progress_percent: z.number().int().min(0).max(100).nullable().optional(),
  current_activities: z.string().trim().max(2000).nullable().optional(),
  next_stages: z.string().trim().max(2000).nullable().optional(),
  tenders_notes: z.string().trim().max(2000).nullable().optional(),
  is_archived: z.boolean().optional(),
});

export const saveProject = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.infer<typeof projectMutationSchema>) => projectMutationSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { role, actorName, assignedProjectIds } = await getRoleHelper(supabase, userId);

    if (!data.id) {
      if (role !== "management") throw new Error("Forbidden: فقط الإدارة يمكنها إنشاء مشاريع جديدة");
      const { data: created, error } = await supabase
        .from("projects")
        .insert({
          code: data.code || null,
          name_ar: data.name_ar,
          name_en: data.name_en || null,
          project_type: data.project_type,
          location: data.location || null,
          description: data.description || null,
          responsible_engineer_name: data.responsible_engineer_name || null,
          target_completion_date: data.target_completion_date || null,
          target_completion_precision: data.target_completion_precision,
          status: data.status,
          progress_percent: data.progress_percent ?? null,
          current_activities: data.current_activities || null,
          next_stages: data.next_stages || null,
          is_archived: false,
          created_by: userId,
          updated_by: userId,
        })
        .select(PROJECT_COLUMNS)
        .single();
      if (error) throw new Error(error.message);

      await supabase.from("audit_logs").insert({
        project_id: created.id,
        entity_type: "project",
        entity_id: created.id,
        action: "created",
        is_financial: false,
        summary_ar: `تم إنشاء مشروع جديد: ${created.name_ar}`,
        details: { status: created.status, location: created.location },
        actor_id: userId,
        actor_name: actorName,
      });
      if (data.tenders_notes !== undefined) {
        const { error: noteError } = await supabase.from("project_financial_notes").upsert({ project_id: created.id, tenders_notes: data.tenders_notes ?? null });
        if (noteError) throw new Error(noteError.message);
      }
      return { ...created, tenders_notes: data.tenders_notes ?? null };
    }

    const canEdit = role === "management" || (role === "engineer" && assignedProjectIds.includes(data.id));
    if (!canEdit) throw new Error("Forbidden: ليس لديك صلاحية تعديل هذا المشروع");

    const updatePayload =
      role === "management"
        ? {
            code: data.code ?? null,
            name_ar: data.name_ar,
            name_en: data.name_en ?? null,
            project_type: data.project_type,
            location: data.location ?? null,
            description: data.description ?? null,
            responsible_engineer_name: data.responsible_engineer_name ?? null,
            target_completion_date: data.target_completion_date ?? null,
            target_completion_precision: data.target_completion_precision,
            status: data.status,
            progress_percent: data.progress_percent ?? null,
            current_activities: data.current_activities ?? null,
            next_stages: data.next_stages ?? null,
            is_archived: data.is_archived ?? false,
            updated_by: userId,
          }
        : {
            // Assigned engineer updates site status & activities only; official progress_percent requires management approval
            status: data.status === "archived" ? "in_progress" : data.status,
            current_activities: data.current_activities ?? null,
            next_stages: data.next_stages ?? null,
            updated_by: userId,
          };

    const { data: updated, error } = await supabase
      .from("projects")
      .update(updatePayload)
      .eq("id", data.id)
      .select(PROJECT_COLUMNS)
      .single();
    if (error) throw new Error(error.message);

    await supabase.from("audit_logs").insert({
      project_id: updated.id,
      entity_type: "project",
      entity_id: updated.id,
      action: updated.is_archived ? "archived" : "updated",
      is_financial: false,
      summary_ar: updated.is_archived
        ? `تم أرشفة المشروع: ${updated.name_ar}`
        : `تم تحديث بيانات المشروع: ${updated.name_ar} (الإنجاز: ${updated.progress_percent ?? "لم يُحدد"}%)`,
      details: { status: updated.status, progress_percent: updated.progress_percent },
      actor_id: userId,
      actor_name: actorName,
    });
    if (role === "management" && data.tenders_notes !== undefined) {
      const { error: noteError } = await supabase.from("project_financial_notes").upsert({ project_id: updated.id, tenders_notes: data.tenders_notes ?? null });
      if (noteError) throw new Error(noteError.message);
    }
    return { ...updated, tenders_notes: role === "management" ? data.tenders_notes ?? null : null };
  });

const milestoneSchema = z.object({
  id: z.string().uuid().optional(),
  project_id: z.string().uuid(),
  title: z.string().trim().min(2, "يرجى إدخال اسم المرحلة").max(200),
  description: z.string().trim().max(1000).nullable().optional(),
  owner_name: z.string().trim().max(120).nullable().optional(),
  planned_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  planned_end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  actual_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  actual_end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  status: z.enum(["not_started", "in_progress", "delayed", "completed", "on_hold"]),
  completion_percent: z.number().int().min(0).max(100).nullable().optional(),
});

export const saveMilestone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.infer<typeof milestoneSchema>) => milestoneSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { role, actorName, assignedProjectIds } = await getRoleHelper(supabase, userId);
    if (role !== "management" && !(role === "engineer" && assignedProjectIds.includes(data.project_id))) {
      throw new Error("Forbidden: ليس لديك صلاحية تعديل مراحل هذا المشروع");
    }
    if (data.planned_start && data.planned_end && data.planned_end < data.planned_start) {
      throw new Error("تاريخ النهاية المخطط يجب أن يكون بعد تاريخ البداية المخطط");
    }
    if (data.actual_start && data.actual_end && data.actual_end < data.actual_start) {
      throw new Error("تاريخ النهاية الفعلي يجب أن يكون بعد تاريخ البداية الفعلي");
    }

    const payload = {
      project_id: data.project_id,
      title: data.title,
      description: data.description || null,
      owner_name: data.owner_name || null,
      planned_start: data.planned_start || null,
      planned_end: data.planned_end || null,
      actual_start: data.actual_start || null,
      actual_end: data.actual_end || null,
      status: data.status,
      completion_percent: data.completion_percent ?? null,
      updated_by: userId,
    };

    const res = data.id
      ? await supabase.from("project_milestones").update(payload).eq("id", data.id).eq("project_id", data.project_id).select("*").single()
      : await supabase.from("project_milestones").insert({ ...payload, created_by: userId }).select("*").single();

    if (res.error) throw new Error(res.error.message);

    await supabase.from("audit_logs").insert({
      project_id: data.project_id,
      entity_type: "milestone",
      entity_id: res.data.id,
      action: data.id ? "updated" : "created",
      is_financial: false,
      summary_ar: `${data.id ? "تحديث" : "إضافة"} مرحلة عمل: ${data.title}`,
      details: { status: data.status, completion_percent: data.completion_percent ?? null },
      actor_id: userId,
      actor_name: actorName,
    });
    return res.data;
  });

export const deleteMilestone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string; project_id: string }) =>
    z.object({ id: z.string().uuid(), project_id: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { role, actorName, assignedProjectIds } = await getRoleHelper(supabase, userId);
    if (role !== "management" && !(role === "engineer" && assignedProjectIds.includes(data.project_id))) {
      throw new Error("Forbidden");
    }
    const { error } = await supabase.from("project_milestones").delete().eq("id", data.id).eq("project_id", data.project_id);
    if (error) throw new Error(error.message);
    await supabase.from("audit_logs").insert({
      project_id: data.project_id,
      entity_type: "milestone",
      entity_id: data.id,
      action: "deleted",
      is_financial: false,
      summary_ar: "تم حذف مرحلة عمل",
      actor_id: userId,
      actor_name: actorName,
    });
    return { ok: true };
  });

const progressUpdateSchema = z.object({
  project_id: z.string().uuid(),
  milestone_id: z.string().uuid().nullable().optional(),
  update_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  period_type: z.enum(["weekly", "monthly", "ad_hoc"]),
  progress_percent: z.number().int().min(0).max(100).nullable().optional(),
  description: z.string().trim().min(3, "يرجى كتابة وصف التحديث").max(3000),
  next_planned_activity: z.string().trim().max(1500).nullable().optional(),
  blockers_or_delays: z.string().trim().max(1500).nullable().optional(),
  delay_reason: z.string().trim().max(1500).nullable().optional(),
  source: z.enum(["site_visit", "phone", "report", "photo", "other"]).default("site_visit"),
  source_details: z.string().trim().max(300).nullable().optional(),
  sync_project_progress: z.boolean().optional(),
});

export const createProgressUpdate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof progressUpdateSchema>) => progressUpdateSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { role, actorName } = await getRoleHelper(supabase, userId);
    if (!canSubmitProgressUpdate(role)) {
      throw new Error("Forbidden: تقديم تحديثات الإنجاز مقصور على المهندسين والإدارة العليا");
    }

    const reviewStatus = getInitialProgressReviewStatus(role);
    const isManagement = role === "management";

    const { data: created, error } = await supabase
      .from("progress_updates")
      .insert({
        project_id: data.project_id,
        milestone_id: data.milestone_id || null,
        update_date: data.update_date,
        period_type: data.period_type,
        progress_percent: data.progress_percent ?? null,
        description: data.description,
        next_planned_activity: data.next_planned_activity || null,
        blockers_or_delays: data.blockers_or_delays || null,
        delay_reason: data.delay_reason || null,
        source: data.source,
        source_details: data.source_details || null,
        review_status: reviewStatus,
        reviewed_by: isManagement ? userId : null,
        reviewed_at: isManagement ? new Date().toISOString() : null,
        created_by: userId,
        created_by_name: actorName,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);

    if (shouldSyncOfficialProjectProgress(role, Boolean(data.sync_project_progress)) && data.progress_percent !== null && data.progress_percent !== undefined) {
      await supabase
        .from("projects")
        .update({ progress_percent: data.progress_percent, updated_by: userId })
        .eq("id", data.project_id);
    }

    await supabase.from("audit_logs").insert({
      project_id: data.project_id,
      entity_type: "progress_update",
      entity_id: created.id,
      action: "created",
      is_financial: false,
      summary_ar: `${isManagement ? "اعتماد وإضافة" : "تقديم"} تحديث إنجاز (${data.period_type === "weekly" ? "أسبوعي" : data.period_type === "monthly" ? "شهري" : "ميداني"})${data.progress_percent != null ? ` — ${data.progress_percent}%` : ""}${isManagement ? "" : " (بانتظار اعتماد الإدارة)"}`,
      details: { update_date: data.update_date, progress_percent: data.progress_percent ?? null, source: data.source, review_status: reviewStatus },
      actor_id: userId,
      actor_name: actorName,
    });

    return created;
  });

const reviewProgressSchema = z.object({
  id: z.string().uuid(),
  decision: z.enum(["approved", "rejected"]),
  review_notes: z.string().trim().max(1000).nullable().optional(),
  apply_progress_percent: z.boolean().default(true),
});

export const reviewProgressUpdate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof reviewProgressSchema>) => reviewProgressSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { role, actorName } = await getRoleHelper(supabase, userId);
    assertProgressApprovalAccess(role);

    const { data: updated, error } = await supabase
      .from("progress_updates")
      .update({
        review_status: data.decision,
        reviewed_by: userId,
        reviewed_at: new Date().toISOString(),
        review_notes: data.review_notes || null,
      })
      .eq("id", data.id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);

    if (data.decision === "approved" && data.apply_progress_percent && updated.progress_percent !== null) {
      const { error: projErr } = await supabase
        .from("projects")
        .update({ progress_percent: updated.progress_percent, updated_by: userId })
        .eq("id", updated.project_id);
      if (projErr) throw new Error(projErr.message);
    }

    await supabase.from("audit_logs").insert({
      project_id: updated.project_id,
      entity_type: "progress_update",
      entity_id: updated.id,
      action: data.decision,
      is_financial: false,
      summary_ar:
        data.decision === "approved"
          ? `اعتماد تحديث الإنجاز${updated.progress_percent != null ? ` وتحديث النسبة الرسمية إلى ${updated.progress_percent}%` : ""}`
          : `رفض تحديث الإنجاز المقترح${data.review_notes ? `: ${data.review_notes}` : ""}`,
      details: { decision: data.decision, progress_percent: updated.progress_percent, review_notes: data.review_notes ?? null },
      actor_id: userId,
      actor_name: actorName,
    });

    return updated;
  });

const issueSchema = z.object({
  id: z.string().uuid().optional(),
  project_id: z.string().uuid(),
  title: z.string().trim().min(2, "يرجى إدخال عنوان المشكلة أو المخاطرة").max(200),
  description: z.string().trim().max(2000).nullable().optional(),
  kind: z.enum(["issue", "risk", "decision"]),
  severity: z.enum(["low", "medium", "high", "critical"]),
  owner_name: z.string().trim().max(120).nullable().optional(),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  requires_management_decision: z.boolean().default(false),
  resolution_status: z.enum(["open", "in_progress", "resolved", "closed"]),
  resolution_notes: z.string().trim().max(1500).nullable().optional(),
});

export const saveProjectIssue = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.infer<typeof issueSchema>) => issueSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { role, actorName, assignedProjectIds } = await getRoleHelper(supabase, userId);
    if (role !== "management" && !(role === "engineer" && assignedProjectIds.includes(data.project_id))) {
      throw new Error("Forbidden: ليس لديك صلاحية تسجيل قضايا لهذا المشروع");
    }

    const payload = {
      project_id: data.project_id,
      title: data.title,
      description: data.description || null,
      kind: data.kind,
      severity: data.severity,
      owner_name: data.owner_name || null,
      due_date: data.due_date || null,
      requires_management_decision: data.requires_management_decision,
      resolution_status: data.resolution_status,
      resolution_notes: data.resolution_notes || null,
      updated_by: userId,
    };

    const res = data.id
      ? await supabase.from("project_issues").update(payload).eq("id", data.id).eq("project_id", data.project_id).select("*").single()
      : await supabase.from("project_issues").insert({ ...payload, created_by: userId }).select("*").single();
    if (res.error) throw new Error(res.error.message);

    await supabase.from("audit_logs").insert({
      project_id: data.project_id,
      entity_type: "issue",
      entity_id: res.data.id,
      action: data.id ? "updated" : "created",
      is_financial: false,
      summary_ar: `${data.id ? "تحديث" : "تسجيل"} قضية/مخاطرة: ${data.title}`,
      details: { severity: data.severity, status: data.resolution_status },
      actor_id: userId,
      actor_name: actorName,
    });
    return res.data;
  });

export const addProjectComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { project_id: string; body: string }) =>
    z.object({ project_id: z.string().uuid(), body: z.string().trim().min(1).max(2000) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { role, actorName, assignedProjectIds } = await getRoleHelper(supabase, userId);
    if (role !== "management" && !(role === "engineer" && assignedProjectIds.includes(data.project_id))) {
      throw new Error("Forbidden");
    }
    const { data: created, error } = await supabase
      .from("project_comments")
      .insert({
        project_id: data.project_id,
        body: data.body,
        author_id: userId,
        author_name: actorName,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return created;
  });

const attachmentSchema = z.object({
  project_id: z.string().uuid(),
  update_id: z.string().uuid().nullable().optional(),
  milestone_id: z.string().uuid().nullable().optional(),
  file_name: z.string().min(1).max(255),
  file_path: z.string().min(1).max(500),
  mime_type: z.string().max(120).nullable().optional(),
  file_size: z.number().int().nonnegative().nullable().optional(),
  category: z.enum(["site_photo", "engineering_doc", "drawing", "other"]).default("site_photo"),
  caption: z.string().trim().max(300).nullable().optional(),
});

export const registerProjectAttachment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.infer<typeof attachmentSchema>) => attachmentSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { role, actorName } = await getRoleHelper(supabase, userId);
    if (role !== "management" && role !== "engineer") {
      throw new Error("Forbidden");
    }
    if (!data.file_path.startsWith(`${data.project_id}/`)) throw new Error("Forbidden: Invalid project attachment path");
    const { data: created, error } = await supabase
      .from("project_attachments")
      .insert({
        project_id: data.project_id,
        update_id: data.update_id || null,
        milestone_id: data.milestone_id || null,
        file_name: data.file_name,
        file_path: data.file_path,
        mime_type: data.mime_type || null,
        file_size: data.file_size ?? null,
        category: data.category,
        caption: data.caption || null,
        uploaded_by: userId,
        uploaded_by_name: actorName,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);

    await supabase.from("audit_logs").insert({
      project_id: data.project_id,
      entity_type: "attachment",
      entity_id: created.id,
      action: "created",
      is_financial: false,
      summary_ar: `تم رفع مرفق هندسي: ${data.file_name}`,
      actor_id: userId,
      actor_name: actorName,
    });
    return created;
  });

export const deleteProjectAttachment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string; project_id: string; file_path: string }) =>
    z.object({ id: z.string().uuid(), project_id: z.string().uuid(), file_path: z.string().min(1) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { role, actorName, assignedProjectIds } = await getRoleHelper(supabase, userId);
    if (role !== "management" && !(role === "engineer" && assignedProjectIds.includes(data.project_id))) {
      throw new Error("Forbidden");
    }
    const { data: attachment, error: lookupError } = await supabase.from("project_attachments").select("file_path").eq("id", data.id).eq("project_id", data.project_id).single();
    if (lookupError || !attachment) throw new Error("Forbidden");
    const { error: storageError } = await supabase.storage.from("project-files").remove([attachment.file_path]);
    if (storageError) throw new Error(storageError.message);
    const { error } = await supabase.from("project_attachments").delete().eq("id", data.id).eq("project_id", data.project_id);
    if (error) throw new Error(error.message);

    await supabase.from("audit_logs").insert({
      project_id: data.project_id,
      entity_type: "attachment",
      entity_id: data.id,
      action: "deleted",
      is_financial: false,
      summary_ar: "تم حذف مرفق هندسي",
      actor_id: userId,
      actor_name: actorName,
    });
    return { ok: true };
  });