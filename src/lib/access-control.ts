import type { AppRole } from "@/lib/domain";

// Management is explicit full access; an engineer role never inherits finance access.
export function resolveAccessRole(roles: AppRole[]): AppRole | null {
  if (roles.includes("management")) return "management";
  if (roles.includes("engineer")) return "engineer";
  if (roles.includes("finance")) return "finance";
  return null;
}

export function assertProjectAccess(role: AppRole, assignedIds: string[], projectId: string) {
  if (role === "engineer" && !assignedIds.includes(projectId)) {
    throw new Error("Forbidden: المشروع غير مسند إليك");
  }
}

export function scopeProjectQuery<T extends { in: (column: string, values: string[]) => T }>(
  query: T, role: AppRole, assignedIds: string[], column = "project_id",
): T {
  return role === "engineer" ? query.in(column, assignedIds) : query;
}

// Never SELECT * on projects: the retired tender-notes column is not granted to app users.
export const PROJECT_COLUMNS = "id, code, name_ar, name_en, project_type, location, description, responsible_engineer_name, responsible_engineer_id, target_completion_date, target_completion_precision, status, progress_percent, current_activities, next_stages, is_archived, created_by, updated_by, created_at, updated_at";