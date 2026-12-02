export type AppRole = "management" | "finance" | "engineer";

export type ProjectStatus =
  | "active"
  | "not_started"
  | "in_progress"
  | "delayed"
  | "on_hold"
  | "completed"
  | "archived";

export type ProjectType = "construction" | "renovation" | "infrastructure";
export type MilestoneStatus = "not_started" | "in_progress" | "delayed" | "completed" | "on_hold";
export type IssueSeverity = "low" | "medium" | "high" | "critical";
export type IssueStatus = "open" | "in_progress" | "resolved" | "closed";
export type IssueKind = "issue" | "risk" | "decision";
export type CurrencyCode = "LYD" | "USD" | "EUR" | "TND" | "TRY" | "EGP";
export type QuotationStatus = "pending" | "under_review" | "accepted_externally" | "superseded" | "rejected";
export type CommitmentStatus = "active" | "partially_paid" | "fully_paid" | "cancelled";
export type ProgressReviewStatus = "pending" | "approved" | "rejected";
export type ProgressSource = "site_visit" | "phone" | "report" | "photo" | "other";

export const CURRENCIES: { code: CurrencyCode; labelAr: string; labelEn: string }[] = [
  { code: "LYD", labelAr: "دينار ليبي", labelEn: "LYD" },
  { code: "USD", labelAr: "دولار أمريكي", labelEn: "USD" },
  { code: "EUR", labelAr: "يورو", labelEn: "EUR" },
  { code: "TND", labelAr: "دينار تونسي", labelEn: "TND" },
  { code: "TRY", labelAr: "ليرة تركية", labelEn: "TRY" },
  { code: "EGP", labelAr: "جنيه مصري", labelEn: "EGP" },
];

export const ROLE_LABELS: Record<AppRole, { ar: string; en: string }> = {
  management: { ar: "الإدارة العليا", en: "Management" },
  finance: { ar: "المالية", en: "Finance" },
  engineer: { ar: "مهندس مشاريع", en: "Engineer" },
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, { ar: string; en: string }> = {
  active: { ar: "قيد المتابعة", en: "Active" },
  not_started: { ar: "لم يبدأ", en: "Not Started" },
  in_progress: { ar: "قيد التنفيذ", en: "In Progress" },
  delayed: { ar: "متأخر", en: "Delayed" },
  on_hold: { ar: "متوقف مؤقتاً", en: "On Hold" },
  completed: { ar: "مكتمل", en: "Completed" },
  archived: { ar: "مؤرشف", en: "Archived" },
};

export const PROJECT_TYPE_LABELS: Record<ProjectType, { ar: string; en: string }> = {
  construction: { ar: "إنشاء جديد", en: "Construction" },
  renovation: { ar: "ترميم وتأهيل", en: "Renovation" },
  infrastructure: { ar: "بنية تحتية", en: "Infrastructure" },
};

export const MILESTONE_STATUS_LABELS: Record<MilestoneStatus, { ar: string; en: string }> = {
  not_started: { ar: "لم تبدأ", en: "Not Started" },
  in_progress: { ar: "قيد التنفيذ", en: "In Progress" },
  delayed: { ar: "متأخرة", en: "Delayed" },
  completed: { ar: "مكتملة", en: "Completed" },
  on_hold: { ar: "متوقفة", en: "On Hold" },
};

export const ISSUE_SEVERITY_LABELS: Record<IssueSeverity, { ar: string; en: string }> = {
  low: { ar: "منخفضة", en: "Low" },
  medium: { ar: "متوسطة", en: "Medium" },
  high: { ar: "عالية", en: "High" },
  critical: { ar: "حرجة", en: "Critical" },
};

export const ISSUE_STATUS_LABELS: Record<IssueStatus, { ar: string; en: string }> = {
  open: { ar: "مفتوحة", en: "Open" },
  in_progress: { ar: "قيد المعالجة", en: "In Progress" },
  resolved: { ar: "تم الحل", en: "Resolved" },
  closed: { ar: "مغلقة", en: "Closed" },
};

export const ISSUE_KIND_LABELS: Record<IssueKind, { ar: string; en: string }> = {
  issue: { ar: "مشكلة", en: "Issue" },
  risk: { ar: "مخاطرة", en: "Risk" },
  decision: { ar: "تتطلب قراراً", en: "Decision" },
};

export const QUOTATION_STATUS_LABELS: Record<QuotationStatus, { ar: string; en: string }> = {
  pending: { ar: "قيد الانتظار", en: "Pending" },
  under_review: { ar: "قيد المراجعة", en: "Under Review" },
  accepted_externally: { ar: "معتمد (خارج النظام)", en: "Approved Externally" },
  superseded: { ar: "تم استبداله", en: "Superseded" },
  rejected: { ar: "مرفوض", en: "Rejected" },
};

export const COMMITMENT_STATUS_LABELS: Record<CommitmentStatus, { ar: string; en: string }> = {
  active: { ar: "معتمد — قائم", en: "Active" },
  partially_paid: { ar: "مدفوع جزئياً", en: "Partially Paid" },
  fully_paid: { ar: "مسدد بالكامل", en: "Fully Paid" },
  cancelled: { ar: "ملغي", en: "Cancelled" },
};

export const PROGRESS_REVIEW_STATUS_LABELS: Record<ProgressReviewStatus, { ar: string; en: string }> = {
  pending: { ar: "بانتظار اعتماد الإدارة", en: "Pending Approval" },
  approved: { ar: "معتمد", en: "Approved" },
  rejected: { ar: "مرفوض", en: "Rejected" },
};

export const PROGRESS_SOURCE_LABELS: Record<ProgressSource, { ar: string; en: string }> = {
  site_visit: { ar: "زيارة ميدانية", en: "Site Visit" },
  phone: { ar: "اتصال هاتفي", en: "Phone Call" },
  report: { ar: "تقرير مكتوب", en: "Written Report" },
  photo: { ar: "صور موقع", en: "Site Photos" },
  other: { ar: "مصدر آخر", en: "Other" },
};

export const NOT_SET_AR = "لم يُحدد";
export const NOT_SET_BI = "لم يُحدد / Not set";

const AR_MONTHS = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

export function formatTargetDate(
  dateStr: string | null | undefined,
  precision: "day" | "month" | string = "day",
): string {
  if (!dateStr) return NOT_SET_AR;
  const parts = dateStr.split("-");
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!year || !month || month < 1 || month > 12) return dateStr;
  const monthName = AR_MONTHS[month - 1] ?? "";
  if (precision === "month") {
    return `${monthName} ${year}`;
  }
  return `${day} ${monthName} ${year}`;
}

export function formatDateShort(dateStr: string | null | undefined): string {
  if (!dateStr) return NOT_SET_AR;
  const d = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat("ar-LY", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(d);
}

export function formatTimestamp(ts: string | null | undefined): string {
  if (!ts) return NOT_SET_AR;
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return new Intl.DateTimeFormat("ar-LY", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function formatCurrencyAmount(amount: number, currency: string = "LYD"): string {
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${formatted} ${currency}`;
}

export function canRoleAccessFinancials(role: AppRole | null | undefined): boolean {
  return role === "management" || role === "finance" || role === "engineer";
}

export function canRoleManageFinancials(role: AppRole | null | undefined): boolean {
  return role === "management" || role === "finance";
}

export interface ScheduleVarianceResult {
  hasBaseline: boolean;
  varianceDays: number | null;
  isOverdue: boolean;
  labelAr: string;
}

/**
 * Computes schedule variance ONLY when baseline dates exist.
 * Never invents variance when planned_end is missing.
 */
export function computeMilestoneScheduleVariance(
  milestone: {
    planned_start: string | null;
    planned_end: string | null;
    actual_end: string | null;
    status: string;
  },
  referenceDateIso?: string,
): ScheduleVarianceResult {
  if (!milestone.planned_end) {
    return {
      hasBaseline: false,
      varianceDays: null,
      isOverdue: false,
      labelAr: "تاريخ الأساس غير محدد",
    };
  }
  const plannedEndMs = Date.parse(`${milestone.planned_end}T00:00:00Z`);
  if (Number.isNaN(plannedEndMs)) {
    return {
      hasBaseline: false,
      varianceDays: null,
      isOverdue: false,
      labelAr: "تاريخ الأساس غير محدد",
    };
  }

  if (milestone.actual_end) {
    const actualEndMs = Date.parse(`${milestone.actual_end}T00:00:00Z`);
    const diffDays = Math.round((actualEndMs - plannedEndMs) / 86_400_000);
    if (diffDays > 0) {
      return {
        hasBaseline: true,
        varianceDays: diffDays,
        isOverdue: true,
        labelAr: `تأخر ${diffDays} يوم`,
      };
    }
    if (diffDays < 0) {
      return {
        hasBaseline: true,
        varianceDays: diffDays,
        isOverdue: false,
        labelAr: `متقدم ${Math.abs(diffDays)} يوم`,
      };
    }
    return {
      hasBaseline: true,
      varianceDays: 0,
      isOverdue: false,
      labelAr: "وفق الجدول",
    };
  }

  const todayStr = referenceDateIso ?? new Date().toISOString().slice(0, 10);
  const todayMs = Date.parse(`${todayStr}T00:00:00Z`);
  if (milestone.status !== "completed" && todayMs > plannedEndMs) {
    const overdueDays = Math.round((todayMs - plannedEndMs) / 86_400_000);
    return {
      hasBaseline: true,
      varianceDays: overdueDays,
      isOverdue: true,
      labelAr: `متأخرة ${overdueDays} يوم`,
    };
  }

  return {
    hasBaseline: true,
    varianceDays: 0,
    isOverdue: false,
    labelAr: "ضمن المدة المخططة",
  };
}

export function downloadCsvWithBom(filename: string, headers: string[], rows: (string | number | null | undefined)[][]) {
  const escapeCell = (val: string | number | null | undefined): string => {
    const str = val === null || val === undefined ? "" : String(val);
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [headers.map(escapeCell).join(","), ...rows.map((r) => r.map(escapeCell).join(","))];
  const csvContent = `\uFEFF${lines.join("\r\n")}`;
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}