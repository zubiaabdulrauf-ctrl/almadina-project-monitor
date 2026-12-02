import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Wallet,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  IssueStatusBadge,
  MilestoneStatusBadge,
  ProgressReviewBadge,
  ProjectStatusBadge,
  SeverityBadge,
} from "@/components/StatusBadge";
import {
  computeMilestoneScheduleVariance,
  formatCurrencyAmount,
  formatDateShort,
  formatTargetDate,
  NOT_SET_AR,
  PROGRESS_SOURCE_LABELS,
  PROJECT_TYPE_LABELS,
  type ProgressSource,
  type ProjectType,
} from "@/lib/domain";
import type { CurrencyFinancialSummary } from "@/lib/financial-calculations";
import { reviewProgressUpdate } from "@/server/projects.functions";

interface DashboardData {
  projects: {
    id: string;
    code: string | null;
    name_ar: string;
    project_type: string;
    location: string | null;
    responsible_engineer_name: string | null;
    target_completion_date: string | null;
    target_completion_precision: string;
    status: string;
    progress_percent: number | null;
    current_activities: string | null;
    is_archived: boolean;
  }[];
  milestones: {
    id: string;
    project_id: string;
    title: string;
    planned_start: string | null;
    planned_end: string | null;
    actual_end: string | null;
    status: string;
    completion_percent: number | null;
  }[];
  recentUpdates: {
    id: string;
    project_id: string;
    update_date: string;
    period_type: string;
    progress_percent: number | null;
    description: string;
    created_by_name: string | null;
    review_status: string;
    source: string;
    source_details: string | null;
  }[];
  pendingUpdates: {
    id: string;
    project_id: string;
    update_date: string;
    period_type: string;
    progress_percent: number | null;
    description: string;
    created_by_name: string | null;
    review_status: string;
    source: string;
    source_details: string | null;
  }[];
  issues: {
    id: string;
    project_id: string;
    title: string;
    severity: string;
    resolution_status: string;
    requires_management_decision: boolean;
    due_date: string | null;
  }[];
  financialSummary: CurrencyFinancialSummary[] | null;
}

export function ExecutiveDashboard({
  data,
  onRefresh,
}: {
  data: DashboardData;
  onRefresh?: () => void;
}) {
  const runReview = useServerFn(reviewProgressUpdate);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const activeProjects = data.projects.filter((p) => !p.is_archived);
  const projectMap = new Map(activeProjects.map((p) => [p.id, p]));

  async function handleReview(id: string, decision: "approved" | "rejected") {
    setReviewingId(id);
    try {
      await runReview({ data: { id, decision, apply_progress_percent: decision === "approved" } });
      toast.success(decision === "approved" ? "تم اعتماد التحديث وتحديث نسبة الإنجاز الرسمية" : "تم رفض التحديث");
      onRefresh?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر تنفيذ الإجراء");
    } finally {
      setReviewingId(null);
    }
  }

  const delayedProjects = activeProjects.filter((p) => p.status === "delayed");
  const unknownDateProjects = activeProjects.filter((p) => !p.target_completion_date);

  const milestoneAnalysis = data.milestones
    .filter((m) => projectMap.has(m.project_id))
    .map((m) => ({
      ...m,
      projectName: projectMap.get(m.project_id)?.name_ar ?? "",
      variance: computeMilestoneScheduleVariance(m),
    }));

  const overdueMilestones = milestoneAnalysis.filter((m) => m.variance.isOverdue && m.status !== "completed");
  const upcomingMilestones = milestoneAnalysis
    .filter((m) => m.planned_end && !m.variance.isOverdue && m.status !== "completed")
    .slice(0, 6);
  const missingBaselineCount = milestoneAnalysis.filter((m) => !m.variance.hasBaseline).length;

  const decisionIssues = data.issues.filter(
    (i) => i.requires_management_decision && i.resolution_status !== "resolved" && i.resolution_status !== "closed",
  );
  const openIssuesCount = data.issues.filter(
    (i) => i.resolution_status !== "resolved" && i.resolution_status !== "closed",
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-primary">
            لوحة المتابعة التنفيذية
          </h1>
          <p className="text-sm text-muted-foreground">
            Executive Dashboard — نظرة شاملة على مشاريع شركة مصراتة للدهانات
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to="/reports">التقارير الدورية</Link>
          </Button>
          <Button asChild size="sm">
            <Link to="/projects">إدارة سجل المشاريع</Link>
          </Button>
        </div>
      </div>

      {/* Top KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">المشاريع النشطة</span>
              <Building2 className="size-4 text-primary" />
            </div>
            <p className="mt-2 text-3xl font-bold text-foreground tabular-nums-mono">
              {activeProjects.length}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {unknownDateProjects.length > 0
                ? `${unknownDateProjects.length} مشاريع بدون تاريخ إنجاز محدد`
                : "جميع تواريخ الإنجاز محددة"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">مشاريع ومراحل متأخرة</span>
              <CalendarClock className="size-4 text-destructive" />
            </div>
            <p className="mt-2 text-3xl font-bold text-foreground tabular-nums-mono">
              {delayedProjects.length} / {overdueMilestones.length}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {missingBaselineCount > 0
                ? `${missingBaselineCount} مراحل بدون تواريخ أساس`
                : "مشاريع متأخرة / مراحل متجاوزة الموعد"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">قضايا تتطلب قرار الإدارة</span>
              <AlertTriangle className="size-4 text-warning" />
            </div>
            <p className="mt-2 text-3xl font-bold text-foreground tabular-nums-mono">
              {decisionIssues.length}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              من أصل {openIssuesCount} قضية ومخاطرة مفتوحة
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">تحديثات بانتظار الاعتماد</span>
              <ClipboardList className="size-4 text-gold" />
            </div>
            <p className="mt-2 text-3xl font-bold text-foreground tabular-nums-mono">
              {data.pendingUpdates.length}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              إجمالي التحديثات الأخيرة: {data.recentUpdates.length}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Central Management Progress Approvals Queue */}
      {data.pendingUpdates.length > 0 && (
        <Card className="border-warning/45">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              طلبات اعتماد تحديثات الإنجاز ({data.pendingUpdates.length})
            </CardTitle>
            <CardDescription>
              لا تتغير نسبة الإنجاز الرسمية ولا تظهر التحديثات في التقارير إلا بعد اعتماد الإدارة العليا.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.pendingUpdates.map((u) => (
              <div key={u.id} className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-border p-3 text-sm">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="font-semibold text-primary">
                      {projectMap.get(u.project_id)?.name_ar ?? "مشروع"}
                    </span>
                    <span>• {formatDateShort(u.update_date)}</span>
                    <span>• {PROGRESS_SOURCE_LABELS[u.source as ProgressSource]?.ar ?? u.source}</span>
                    {u.progress_percent !== null && (
                      <span className="font-semibold text-foreground">• مقترح الإنجاز: {u.progress_percent}%</span>
                    )}
                  </div>
                  <p>{u.description}</p>
                  <p className="text-xs text-muted-foreground">
                    مُقدَّم من: {u.created_by_name || NOT_SET_AR}
                    {u.source_details ? ` (${u.source_details})` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" disabled={reviewingId === u.id} onClick={() => handleReview(u.id, "approved")}>
                    اعتماد
                  </Button>
                  <Button size="sm" variant="outline" disabled={reviewingId === u.id} onClick={() => handleReview(u.id, "rejected")}>
                    رفض
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Financial Snapshot (Management Only) */}
      {data.financialSummary && (
        <Card className="border-gold/35">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Wallet className="size-4 text-gold" />
                <span>ملخص الموقف المالي — الدفع حسب التنفيذ (Pay-As-You-Go)</span>
              </CardTitle>
              <CardDescription>
                لا توجد ميزانيات إجمالية معتمدة مسبقاً؛ الأرقام تعكس فقط المصروفات والالتزامات المعتمدة
                خارج النظام دون ازدواجية احتساب.
              </CardDescription>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link to="/finance">فتح اللوحة المالية الكاملة</Link>
            </Button>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {data.financialSummary.map((row) => (
                <div
                  key={row.currency}
                  className="grid gap-3 rounded-lg border border-border bg-muted/35 p-3.5 sm:grid-cols-2 lg:grid-cols-5"
                >
                  <div>
                    <p className="text-xs text-muted-foreground">إجمالي المدفوع (Paid)</p>
                    <p dir="ltr" className="mt-1 text-right text-base font-bold text-success tabular-nums-mono">
                      {formatCurrencyAmount(row.paidTotal, row.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">التزامات معتمدة متبقية</p>
                    <p dir="ltr" className="mt-1 text-right text-base font-bold text-primary tabular-nums-mono">
                      {formatCurrencyAmount(row.outstandingCommitments, row.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">الإنفاق المسجل التراكمي</p>
                    <p dir="ltr" className="mt-1 text-right text-base font-bold text-foreground tabular-nums-mono">
                      {formatCurrencyAmount(row.cumulativeExpenditure, row.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">عروض أسعار قيد الدراسة</p>
                    <p dir="ltr" className="mt-1 text-right text-base font-semibold text-gold-foreground tabular-nums-mono">
                      {formatCurrencyAmount(row.pendingQuotations, row.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">تقدير اختياري للمتبقي</p>
                    <p dir="ltr" className="mt-1 text-right text-base font-medium text-muted-foreground tabular-nums-mono">
                      {row.forecastToComplete !== null
                        ? formatCurrencyAmount(row.forecastToComplete, row.currency)
                        : NOT_SET_AR}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* All Projects Register Snapshot */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">حالة جميع المشاريع ({activeProjects.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-right text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th className="py-2.5 font-medium">المشروع</th>
                <th className="py-2.5 font-medium">النوع</th>
                <th className="py-2.5 font-medium">الموقع</th>
                <th className="py-2.5 font-medium">المهندس المسؤول</th>
                <th className="py-2.5 font-medium">الإنجاز المستهدف</th>
                <th className="py-2.5 font-medium">الحالة</th>
                <th className="py-2.5 font-medium">نسبة الإنجاز</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {activeProjects.map((p) => (
                <tr key={p.id} className="hover:bg-muted/40">
                  <td className="py-3 font-medium">
                    <Link
                      to="/projects/$projectId"
                      params={{ projectId: p.id }}
                      className="text-primary hover:underline"
                    >
                      {p.name_ar}
                    </Link>
                    {p.current_activities && (
                      <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                        {p.current_activities}
                      </p>
                    )}
                  </td>
                  <td className="py-3 text-xs text-muted-foreground">
                    {PROJECT_TYPE_LABELS[p.project_type as ProjectType]?.ar ?? p.project_type}
                  </td>
                  <td className="py-3">{p.location || NOT_SET_AR}</td>
                  <td className="py-3">{p.responsible_engineer_name || NOT_SET_AR}</td>
                  <td className="py-3">
                    {p.target_completion_date ? (
                      formatTargetDate(p.target_completion_date, p.target_completion_precision)
                    ) : (
                      <span className="text-xs text-warning">{NOT_SET_AR}</span>
                    )}
                  </td>
                  <td className="py-3">
                    <ProjectStatusBadge status={p.status} />
                  </td>
                  <td className="py-3 tabular-nums-mono">
                    {p.progress_percent !== null ? (
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-20 overflow-hidden rounded-full bg-secondary">
                          <div
                            className="h-full bg-primary"
                            style={{ width: `${p.progress_percent}%` }}
                          />
                        </div>
                        <span className="text-xs font-medium">{p.progress_percent}%</span>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">{NOT_SET_AR}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Bottom 2-column grid: Decisions/Overdue + Recent Updates */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">قضايا تتطلب قرار الإدارة ومراحل متأخرة</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {decisionIssues.length === 0 && overdueMilestones.length === 0 ? (
              <div className="flex items-center gap-2 rounded-md border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
                <CheckCircle2 className="size-4 text-success" />
                <span>لا توجد قضايا عاجلة أو مراحل متأخرة مسجلة حالياً.</span>
              </div>
            ) : (
              <>
                {decisionIssues.map((i) => (
                  <Link
                    key={i.id}
                    to="/projects/$projectId"
                    params={{ projectId: i.project_id }}
                    className="block rounded-md border border-border p-3 hover:bg-muted/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-foreground">{i.title}</span>
                      <div className="flex items-center gap-1.5">
                        <SeverityBadge severity={i.severity} />
                        <IssueStatusBadge status={i.resolution_status} />
                      </div>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {projectMap.get(i.project_id)?.name_ar} — تاريخ الاستحقاق:{" "}
                      {formatDateShort(i.due_date)}
                    </p>
                  </Link>
                ))}
                {overdueMilestones.map((m) => (
                  <Link
                    key={m.id}
                    to="/projects/$projectId"
                    params={{ projectId: m.project_id }}
                    className="block rounded-md border border-destructive/30 bg-danger-soft/40 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{m.title}</span>
                      <MilestoneStatusBadge status="delayed" />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {m.projectName} — {m.variance.labelAr}
                    </p>
                  </Link>
                ))}
              </>
            )}

            {upcomingMilestones.length > 0 && (
              <div className="pt-2">
                <h3 className="mb-2 text-xs font-semibold text-muted-foreground">المراحل القادمة</h3>
                <div className="space-y-2">
                  {upcomingMilestones.map((m) => (
                    <div key={m.id} className="flex items-center justify-between text-xs">
                      <span>
                        {m.projectName}: <strong>{m.title}</strong>
                      </span>
                      <span className="text-muted-foreground">{formatDateShort(m.planned_end)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">أحدث التحديثات الهندسية</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.recentUpdates.length === 0 ? (
              <p className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">
                لم يتم تسجيل تحديثات إنجاز بعد. يمكن للمهندسين أو الإدارة إضافة التحديثات من صفحة كل
                مشروع.
              </p>
            ) : (
              data.recentUpdates.slice(0, 6).map((u) => (
                <Link
                  key={u.id}
                  to="/projects/$projectId"
                  params={{ projectId: u.project_id }}
                  className="block rounded-md border border-border p-3 hover:bg-muted/40"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="font-semibold text-primary">
                      {projectMap.get(u.project_id)?.name_ar ?? "مشروع"}
                    </span>
                    <div className="flex items-center gap-2">
                      <span>
                        {formatDateShort(u.update_date)}
                        {u.progress_percent !== null ? ` • ${u.progress_percent}%` : ""}
                      </span>
                      <ProgressReviewBadge status={u.review_status} />
                    </div>
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-foreground">{u.description}</p>
                  {u.created_by_name && (
                    <p className="mt-1 text-[11px] text-muted-foreground">بواسطة: {u.created_by_name}</p>
                  )}
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}