import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { AppRole } from "@/lib/domain";

export interface UserContextPayload {
  userId: string;
  email: string;
  fullName: string;
  jobTitle: string | null;
  isActive: boolean;
  role: AppRole | null;
  assignedProjectIds: string[];
  hasManagementAdmin: boolean;
  hasSetupKeyConfigured: boolean;
}

function pickHighestRole(roles: AppRole[]): AppRole | null {
  if (roles.includes("management")) return "management";
  if (roles.includes("finance")) return "finance";
  if (roles.includes("engineer")) return "engineer";
  return null;
}

export const getCurrentUserContext = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<UserContextPayload> => {
    const { supabase, userId, claims } = context;

    const [{ data: profile }, { data: roleRows }, { data: assignmentRows }] = await Promise.all([
      supabase.from("profiles").select("id, email, full_name, job_title, is_active").eq("id", userId).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", userId),
      supabase.from("project_assignments").select("project_id").eq("user_id", userId),
    ]);

    const roles = (roleRows ?? []).map((r) => r.role as AppRole);
    const role = pickHighestRole(roles);
    const assignedProjectIds = (assignmentRows ?? []).map((a) => a.project_id);

    let hasManagementAdmin = role === "management";
    if (!hasManagementAdmin) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { count } = await supabaseAdmin
        .from("user_roles")
        .select("id", { count: "exact", head: true })
        .eq("role", "management");
      hasManagementAdmin = (count ?? 0) > 0;
    }

    const setupKey = process.env["ALMADINA_ADMIN_SETUP_KEY"];
    const emailClaim = typeof claims["email"] === "string" ? claims["email"] : "";

    return {
      userId,
      email: profile?.email ?? emailClaim,
      fullName: profile?.full_name ?? emailClaim,
      jobTitle: profile?.job_title ?? null,
      isActive: profile?.is_active ?? true,
      role,
      assignedProjectIds,
      hasManagementAdmin,
      hasSetupKeyConfigured: Boolean(setupKey && setupKey.trim().length >= 8),
    };
  });

const activateAdminSchema = z.object({
  setupKey: z.string().trim().min(8, "مفتاح التفعيل قصير جداً"),
  fullName: z.string().trim().min(2, "يرجى إدخال الاسم الكامل").max(120),
  jobTitle: z.string().trim().max(120).optional(),
});

function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ba = enc.encode(a);
  const bb = enc.encode(b);
  if (ba.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ba.length; i++) {
    diff |= (ba[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

export const activateInitialAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.infer<typeof activateAdminSchema>) => activateAdminSchema.parse(input))
  .handler(async ({ data, context }) => {
    const expectedKey = process.env["ALMADINA_ADMIN_SETUP_KEY"]?.trim();
    if (!expectedKey || expectedKey.length < 8) {
      throw new Error(
        "مفتاح الإعداد الأولي غير مُعرَّف في إعدادات المشروع (ALMADINA_ADMIN_SETUP_KEY). يرجى إضافته في إعدادات المشروع ثم المحاولة مجدداً.",
      );
    }

    if (!constantTimeEqual(data.setupKey, expectedKey)) {
      throw new Error("مفتاح التفعيل غير صحيح.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { count } = await supabaseAdmin
      .from("user_roles")
      .select("id", { count: "exact", head: true })
      .eq("role", "management");

    if ((count ?? 0) > 0) {
      throw new Error("تم تفعيل مدير النظام الأول مسبقاً. يرجى التواصل مع الإدارة لمنح الصلاحية.");
    }

    const emailClaim = typeof context.claims["email"] === "string" ? context.claims["email"] : "";
    await supabaseAdmin.from("profiles").upsert({
      id: context.userId,
      email: emailClaim.toLowerCase(),
      full_name: data.fullName,
      job_title: data.jobTitle?.trim() || "مدير النظام — الإدارة العليا",
      is_active: true,
    });

    const { error: roleErr } = await supabaseAdmin.from("user_roles").insert({
      user_id: context.userId,
      role: "management",
      assigned_by: context.userId,
    });
    if (roleErr) throw new Error(roleErr.message);

    await supabaseAdmin.from("audit_logs").insert({
      entity_type: "user_role",
      entity_id: context.userId,
      action: "role_changed",
      is_financial: false,
      summary_ar: `تم تفعيل أول مسؤول إدارة عليا للنظام: ${data.fullName}`,
      details: { role: "management", initial_setup: true },
      actor_id: context.userId,
      actor_name: data.fullName,
    });

    return { ok: true };
  });