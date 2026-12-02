import type { AppRole, ProgressReviewStatus } from "@/lib/domain";

// Role precedence: management > finance > engineer.
export function resolveAccessRole(roles: AppRole[]): AppRole | null {
  if (roles.includes("management")) return "management";
  if (roles.includes("finance")) return "finance";
  if (roles.includes("engineer")) return "engineer";
  return null;
}

export function canViewAllProjects(role: AppRole | null | undefined): boolean {
  return role === "management" || role === "finance" || role === "engineer";
}

export function canReadFinancials(role: AppRole | null | undefined): boolean {
  return role === "management" || role === "finance" || role === "engineer";
}

export function canWriteFinancials(role: AppRole | null | undefined): boolean {
  return role === "management" || role === "finance";
}

export function canSubmitProgressUpdate(role: AppRole | null | undefined): boolean {
  return role === "management" || role === "engineer";
}

export function canApproveProgressUpdate(role: AppRole | null | undefined): boolean {
  return role === "management";
}

export function getInitialProgressReviewStatus(role: AppRole): ProgressReviewStatus {
  return role === "management" ? "approved" : "pending";
}

export function shouldSyncOfficialProjectProgress(role: AppRole, syncRequested: boolean): boolean {
  return role === "management" && syncRequested;
}

export function canViewProgressUpdate(
  role: AppRole,
  userId: string,
  update: { review_status: string; created_by: string | null },
): boolean {
  return role === "management" || update.review_status === "approved" || update.created_by === userId;
}

export function assertProjectAccess(role: AppRole | null | undefined) {
  if (!canViewAllProjects(role)) {
    throw new Error("Forbidden: الوصول مقصور على المستخدمين الداخليين المصرح لهم");
  }
}

export function assertFinanceWriteAccess(role: AppRole | null | undefined) {
  if (!canWriteFinancials(role)) {
    throw new Error("Forbidden: تعديل السجلات المالية مقصور على الإدارة والمالية فقط");
  }
}

export function assertProgressApprovalAccess(role: AppRole | null | undefined) {
  if (!canApproveProgressUpdate(role)) {
    throw new Error("Forbidden: اعتماد تحديثات الإنجاز مقصور على الإدارة العليا فقط");
  }
}

// Never SELECT * on projects: the retired tender-notes column is not granted to app users.
export const PROJECT_COLUMNS = "id, code, name_ar, name_en, project_type, location, description, responsible_engineer_name, responsible_engineer_id, target_completion_date, target_completion_precision, status, progress_percent, current_activities, next_stages, is_archived, created_by, updated_by, created_at, updated_at";