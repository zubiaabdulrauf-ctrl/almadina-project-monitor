import { Badge } from "@/components/ui/badge";
import {
  COMMITMENT_STATUS_LABELS,
  ISSUE_SEVERITY_LABELS,
  ISSUE_STATUS_LABELS,
  MILESTONE_STATUS_LABELS,
  PROGRESS_REVIEW_STATUS_LABELS,
  PROJECT_STATUS_LABELS,
  QUOTATION_STATUS_LABELS,
  ROLE_LABELS,
  type AppRole,
  type CommitmentStatus,
  type IssueSeverity,
  type IssueStatus,
  type MilestoneStatus,
  type ProgressReviewStatus,
  type ProjectStatus,
  type QuotationStatus,
} from "@/lib/domain";
import { cn } from "@/lib/utils";

const TONE = {
  neutral: "border-border bg-secondary text-secondary-foreground",
  primary: "border-primary/20 bg-primary/10 text-primary",
  gold: "border-gold/40 bg-gold-soft text-gold-foreground",
  success: "border-success/25 bg-success-soft text-success",
  warning: "border-warning/30 bg-warning-soft text-warning",
  danger: "border-destructive/30 bg-danger-soft text-destructive",
} as const;

export function ProjectStatusBadge({ status }: { status: string }) {
  const label = PROJECT_STATUS_LABELS[status as ProjectStatus]?.ar ?? status;
  const tone =
    status === "completed"
      ? TONE.success
      : status === "delayed"
        ? TONE.danger
        : status === "on_hold"
          ? TONE.warning
          : status === "in_progress"
            ? TONE.primary
            : status === "active"
              ? TONE.gold
              : TONE.neutral;
  return (
    <Badge variant="outline" className={cn("font-medium", tone)}>
      {label}
    </Badge>
  );
}

export function MilestoneStatusBadge({ status }: { status: string }) {
  const label = MILESTONE_STATUS_LABELS[status as MilestoneStatus]?.ar ?? status;
  const tone =
    status === "completed"
      ? TONE.success
      : status === "delayed"
        ? TONE.danger
        : status === "on_hold"
          ? TONE.warning
          : status === "in_progress"
            ? TONE.primary
            : TONE.neutral;
  return (
    <Badge variant="outline" className={cn("font-medium", tone)}>
      {label}
    </Badge>
  );
}

export function SeverityBadge({ severity }: { severity: string }) {
  const label = ISSUE_SEVERITY_LABELS[severity as IssueSeverity]?.ar ?? severity;
  const tone =
    severity === "critical" || severity === "high"
      ? TONE.danger
      : severity === "medium"
        ? TONE.warning
        : TONE.neutral;
  return (
    <Badge variant="outline" className={cn("font-medium", tone)}>
      {label}
    </Badge>
  );
}

export function IssueStatusBadge({ status }: { status: string }) {
  const label = ISSUE_STATUS_LABELS[status as IssueStatus]?.ar ?? status;
  const tone =
    status === "resolved" || status === "closed"
      ? TONE.success
      : status === "in_progress"
        ? TONE.primary
        : TONE.warning;
  return (
    <Badge variant="outline" className={cn("font-medium", tone)}>
      {label}
    </Badge>
  );
}

export function RoleBadge({ role }: { role: AppRole | null }) {
  if (!role) {
    return (
      <Badge variant="outline" className={TONE.warning}>
        بانتظار الصلاحية
      </Badge>
    );
  }
  const label = ROLE_LABELS[role].ar;
  const tone = role === "management" ? TONE.gold : role === "finance" ? TONE.primary : TONE.success;
  return (
    <Badge variant="outline" className={cn("font-medium", tone)}>
      {label}
    </Badge>
  );
}

export function QuotationStatusBadge({ status }: { status: string }) {
  const label = QUOTATION_STATUS_LABELS[status as QuotationStatus]?.ar ?? status;
  const tone =
    status === "accepted_externally"
      ? TONE.success
      : status === "rejected" || status === "superseded"
        ? TONE.neutral
        : TONE.gold;
  return (
    <Badge variant="outline" className={cn("font-medium", tone)}>
      {label}
    </Badge>
  );
}

export function CommitmentStatusBadge({ status }: { status: string }) {
  const label = COMMITMENT_STATUS_LABELS[status as CommitmentStatus]?.ar ?? status;
  const tone =
    status === "fully_paid"
      ? TONE.success
      : status === "partially_paid"
        ? TONE.gold
        : status === "cancelled"
          ? TONE.neutral
          : TONE.primary;
  return (
    <Badge variant="outline" className={cn("font-medium", tone)}>
      {label}
    </Badge>
  );
}

export function ProgressReviewBadge({ status }: { status: string }) {
  const label = PROGRESS_REVIEW_STATUS_LABELS[status as ProgressReviewStatus]?.ar ?? status;
  const tone =
    status === "approved"
      ? TONE.success
      : status === "rejected"
        ? TONE.danger
        : TONE.warning;
  return (
    <Badge variant="outline" className={cn("font-medium", tone)}>
      {label}
    </Badge>
  );
}