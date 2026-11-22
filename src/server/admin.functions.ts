import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertManagement(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  userId: string,
): Promise<{ actorName: string }> {
  const [{ data: profile }, { data: isMgmt }] = await Promise.all([
    supabase.from("profiles").select("full_name, email, is_active").eq("id", userId).maybeSingle(),
    supabase.rpc("has_role", { _user_id: userId, _role: "management" }),
  ]);
  if (!isMgmt || profile?.is_active === false) {
    throw new Error("Forbidden: هذه الصفحة مخصصة للإدارة العليا فقط");
  }
  return { actorName: profile?.full_name || profile?.email || "الإدارة" };
}

export const getAdminUsersData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await assertManagement(supabase, userId);

    const [
      { data: profiles, error: pErr },
      { data: roles, error: rErr },
      { data: assignments, error: aErr },
      { data: invitations, error: iErr },
      { data: projects, error: prErr },
    ] = await Promise.all([
      supabase.from("profiles").select("*").order("created_at", { ascending: false }),
      supabase.from("user_roles").select("*"),
      supabase.from("project_assignments").select("*"),
      supabase.from("user_invitations").select("*").order("created_at", { ascending: false }),
      supabase.from("projects").select("id, code, name_ar, responsible_engineer_name, is_archived").order("code"),
    ]);

    if (pErr || rErr || aErr || iErr || prErr) {
      throw new Error(pErr?.message || rErr?.message || aErr?.message || iErr?.message || prErr?.message);
    }

    return {
      profiles: profiles ?? [],
      roles: roles ?? [],
      assignments: assignments ?? [],
      invitations: invitations ?? [],
      projects: projects ?? [],
    };
  });

const updateUserAccessSchema = z.object({
  targetUserId: z.string().uuid(),
  role: z.enum(["management", "finance", "engineer"]).nullable(),
  isActive: z.boolean(),
  fullName: z.string().trim().min(1).max(120).optional(),
  jobTitle: z.string().trim().max(120).nullable().optional(),
  assignedProjectIds: z.array(z.string().uuid()),
});

export const updateUserAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.infer<typeof updateUserAccessSchema>) => updateUserAccessSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { actorName } = await assertManagement(supabase, userId);

    // Prevent management from accidentally locking out the last management admin
    if (data.targetUserId === userId && (data.role !== "management" || !data.isActive)) {
      const { count } = await supabase
        .from("user_roles")
        .select("id", { count: "exact", head: true })
        .eq("role", "management");
      if ((count ?? 0) <= 1) {
        throw new Error("لا يمكن إزالة صلاحية الإدارة العليا من آخر مسؤول نشط في النظام.");
      }
    }

    const profilePatch: {
      is_active: boolean;
      full_name?: string;
      job_title?: string | null;
    } = {
      is_active: data.isActive,
      ...(data.fullName ? { full_name: data.fullName } : {}),
      ...(data.jobTitle !== undefined ? { job_title: data.jobTitle || null } : {}),
    };

    const { error: profErr } = await supabase
      .from("profiles")
      .update(profilePatch)
      .eq("id", data.targetUserId);
    if (profErr) throw new Error(profErr.message);

    // Replace user's role cleanly
    await supabase.from("user_roles").delete().eq("user_id", data.targetUserId);
    if (data.role) {
      const { error: roleErr } = await supabase.from("user_roles").insert({
        user_id: data.targetUserId,
        role: data.role,
        assigned_by: userId,
      });
      if (roleErr) throw new Error(roleErr.message);
    }

    // Replace project assignments
    await supabase.from("project_assignments").delete().eq("user_id", data.targetUserId);
    if (data.assignedProjectIds.length > 0) {
      const rows = data.assignedProjectIds.map((project_id) => ({
        project_id,
        user_id: data.targetUserId,
        assigned_by: userId,
      }));
      const { error: assignErr } = await supabase.from("project_assignments").insert(rows);
      if (assignErr) throw new Error(assignErr.message);
    }

    await supabase.from("audit_logs").insert({
      entity_type: "user_role",
      entity_id: data.targetUserId,
      action: "role_changed",
      is_financial: false,
      summary_ar: `تم تحديث صلاحيات المستخدم (${data.fullName ?? data.targetUserId}) إلى: ${data.role ?? "بدون صلاحية"} (${data.assignedProjectIds.length} مشاريع مسندة)`,
      details: { role: data.role, is_active: data.isActive, assigned_count: data.assignedProjectIds.length },
      actor_id: userId,
      actor_name: actorName,
    });

    return { ok: true };
  });

const invitationSchema = z.object({
  email: z.string().trim().email("يرجى إدخال بريد إلكتروني صحيح"),
  full_name: z.string().trim().min(2, "يرجى إدخال الاسم الكامل").max(120),
  role: z.enum(["management", "finance", "engineer"]),
  assigned_project_ids: z.array(z.string().uuid()).default([]),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const createInvitation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.infer<typeof invitationSchema>) => invitationSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { actorName } = await assertManagement(supabase, userId);

    const normalizedEmail = data.email.trim().toLowerCase();
    const { data: created, error } = await supabase
      .from("user_invitations")
      .insert({
        email: normalizedEmail,
        full_name: data.full_name,
        role: data.role,
        assigned_project_ids: data.role === "engineer" ? data.assigned_project_ids : [],
        notes: data.notes || null,
        invited_by: userId,
      })
      .select("*")
      .single();

    if (error) {
      if (error.code === "23505") {
        throw new Error("توجد دعوة نشطة مسبقاً لهذا البريد الإلكتروني.");
      }
      throw new Error(error.message);
    }

    await supabase.from("audit_logs").insert({
      entity_type: "invitation",
      entity_id: created.id,
      action: "created",
      is_financial: false,
      summary_ar: `تم إنشاء دعوة للمستخدم ${data.full_name} (${normalizedEmail}) بصلاحية ${data.role}`,
      actor_id: userId,
      actor_name: actorName,
    });
    return created;
  });

export const revokeInvitation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { actorName } = await assertManagement(supabase, userId);

    const { error } = await supabase
      .from("user_invitations")
      .update({ status: "revoked" })
      .eq("id", data.id);
    if (error) throw new Error(error.message);

    await supabase.from("audit_logs").insert({
      entity_type: "invitation",
      entity_id: data.id,
      action: "updated",
      is_financial: false,
      summary_ar: "تم إلغاء دعوة مستخدم",
      actor_id: userId,
      actor_name: actorName,
    });
    return { ok: true };
  });