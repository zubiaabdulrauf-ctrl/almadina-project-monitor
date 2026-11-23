import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { resolveAccessRole } from "@/lib/access-control";

export async function getRoleHelper(supabase: SupabaseClient<Database>, userId: string) {
  const [profile, roles, assignments] = await Promise.all([
    supabase.from("profiles").select("full_name, email, is_active").eq("id", userId).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", userId),
    supabase.from("project_assignments").select("project_id").eq("user_id", userId),
  ]);
  if (profile.error || roles.error || assignments.error) throw new Error("Forbidden: Unable to verify access");
  if (!profile.data?.is_active) throw new Error("Forbidden: الحساب غير نشط");
  const role = resolveAccessRole((roles.data ?? []).map((row) => row.role));
  if (!role) throw new Error("Forbidden: No assigned internal role");
  return {
    role,
    actorName: profile.data.full_name || profile.data.email,
    assignedProjectIds: (assignments.data ?? []).map((row) => row.project_id),
  };
}