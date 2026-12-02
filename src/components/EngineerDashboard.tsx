import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertCircle, Building2, Camera, ClipboardPlus, Milestone, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MilestoneStatusBadge, ProgressReviewBadge, ProjectStatusBadge, SeverityBadge } from "@/components/StatusBadge";
import {
  computeMilestoneScheduleVariance,
  formatCurrencyAmount,
  formatDateShort,
  formatTargetDate,
  NOT_SET_AR,
  PROGRESS_SOURCE_LABELS,
  type ProgressSource,
} from "@/lib/domain";
import type { CurrencyFinancialSummary } from "@/lib/financial-calculations";
import { supabase } from "@/integrations/supabase/client";
import { createProgressUpdate, registerProjectAttachment } from "@/server/projects.functions";

interface EngineerDashData {
  assignedProjectIds: string[];
  projects: {
    id: string;
    name_ar: string;
    location: string | null;
    target_completion_date: string | null;
    target_completion_precision: string;
    status: string;
    progress_percent: number | null;
    current_activities: string | null;
    next_stages: string | null;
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
  issues: {
    id: string;
    project_id: string;
    title: string;
    severity: string;
    resolution_status: string;
    due_date: string | null;
  }[];
  recentUpdates: {
    id: string;
    project_id: string;
    update_date: string;
    progress_percent: number | null;
    description: string;
    review_status: string;
    source: string;
    created_by_name: string | null;
  }[];
  financialSummary: CurrencyFinancialSummary[] | null;
}

export function EngineerDashboard({
  data,
  onRefresh,
}: {
  data: EngineerDashData;
  onRefresh: () => void;
}) {
  const activeProjects = data.projects.filter((p) => !p.is_archived);
  const assignedSet = new Set(data.assignedProjectIds);
  const projectMap = new Map(activeProjects.map((p) => [p.id, p]));

  const visibleMilestones = data.milestones.filter((m) => projectMap.has(m.project_id));
  const openIssues = data.issues.filter(
    (i) => projectMap.has(i.project_id) && i.resolution_status !== "resolved" && i.resolution_status !== "closed",
  );

  const defaultProjectId =
    activeProjects.find((p) => assignedSet.has(p.id))?.id ?? activeProjects[0]?.id ?? "";
  const [selectedProjectId, setSelectedProjectId] = useState(defaultProjectId);
  const [updateDate, setUpdateDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [periodType, setPeriodType] = useState<"weekly" | "monthly" | "ad_hoc">("weekly");
  const [source, setSource] = useState<ProgressSource>("site_visit");
  const [sourceDetails, setSourceDetails] = useState("");
  const [progressPercent, setProgressPercent] = useState("");
  const [description, setDescription] = useState("");
  const [nextActivity, setNextActivity] = useState("");
  const [blockers, setBlockers] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const runUpdate = useServerFn(createProgressUpdate);
  const runAttachment = useServerFn(registerProjectAttachment);

  async function handleQuickUpdate(e: FormEvent) {
    e.preventDefault();
    const pid = selectedProjectId || activeProjects[0]?.id;
    if (!pid) {
      toast.error("لا توجد مشاريع نشطة حالياً");
      return;
    }
    if (!description.trim()) {
      toast.error("يرجى إدخال وصف التقدم الميداني");
      return;
    }
    let parsedPct: number | null = null;
    if (progressPercent.trim() !== "") {
      const n = Number(progressPercent);
      if (!Number.isInteger(n) || n < 0 || n > 100) {
        toast.error("نسبة الإنجاز يجب أن تكون بين 0 و 100");
        return;
      }
      parsedPct = n;
    }
    setSubmitting(true);
    try {
      const created = await runUpdate({
        data: {
          project_id: pid,
          update_date: updateDate,
          period_type: periodType,
          progress_percent: parsedPct,
          description: description.trim(),
          next_planned_activity: nextActivity.trim() || null,
          blockers_or_delays: blockers.trim() || null,
          source,
          source_details: sourceDetails.trim() || null,
          sync_project_progress: false,
        },
      });

      if (photoFile) {
        const safeName = photoFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const filePath = `${pid}/${Date.now()}-${safeName}`;
        const { error: upErr } = await supabase.storage.from("project-files").upload(filePath, photoFile);
        if (upErr) {
          toast.error(`تم حفظ التحديث لكن تعذر رفع الصورة: ${upErr.message}`);
        } else {
          await runAttachment({
            data: {
              project_id: pid,
              update_id: created.id,
              file_name: photoFile.name,
              file_path: filePath,
              mime_type: photoFile.type || null,
              file_size: photoFile.size,
              category: photoFile.type.startsWith("image/") ? "site_photo" : "engineering_doc",
              caption: description.trim().slice(0, 140),
            },
          });
        }
      }

      toast.success("تم إرسال التحديث الميداني بانتظار اعتماد الإدارة العليا");
      setDescription("");
      setNextActivity("");
      setBlockers("");
      setProgressPercent("");
      setSourceDetails("");
      setPhotoFile(null);
      onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر تسجيل التحديث");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-primary">لوحة المهندس الميدانية</h1>
          <p className="text-sm text-muted-foreground">
            Engineering Dashboard — جميع المشاريع النشطة، الموقف المالي (قراءة فقط)، وتقديم تحديثات الإنجاز للاعتماد
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to="/finance">اللوحة المالية (قراءة فقط)</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to="/projects">عرض سجل المشاريع الكامل</Link>
          </Button>
        </div>
      </div>

      {data.financialSummary && data.financialSummary.length > 0 && (
        <Card className="border-gold/35">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Wallet className="size-4 text-gold" />
                <span>ملخص الموقف المالي للمشاريع (قراءة فقط)</span>
              </CardTitle>
              <CardDescription>الدفع حسب التنفيذ — تعديل السجلات المالية مقصور على الإدارة والمالية</CardDescription>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link to="/finance">عرض التفاصيل المالية</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.financialSummary.map((row) => (
              <div key={row.currency} className="grid gap-3 rounded-md border border-border bg-muted/35 p-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <p className="text-xs text-muted-foreground">إجمالي المدفوع</p>
                  <p dir="ltr" className="mt-0.5 text-right font-bold text-success tabular-nums-mono">
                    {formatCurrencyAmount(row.paidTotal, row.currency)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">التزامات معتمدة متبقية</p>
                  <p dir="ltr" className="mt-0.5 text-right font-bold text-primary tabular-nums-mono">
                    {formatCurrencyAmount(row.outstandingCommitments, row.currency)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">الإنفاق التراكمي المسجل</p>
                  <p dir="ltr" className="mt-0.5 text-right font-bold tabular-nums-mono">
                    {formatCurrencyAmount(row.cumulativeExpenditure, row.currency)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">عروض أسعار قيد الدراسة</p>
                  <p dir="ltr" className="mt-0.5 text-right font-semibold text-gold-foreground tabular-nums-mono">
                    {formatCurrencyAmount(row.pendingQuotations, row.currency)}
                  </p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* All Active Projects Grid */}
      {activeProjects.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            لا توجد مشاريع نشطة مسجلة حالياً.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {activeProjects.map((p) => (
            <Card key={p.id} className="flex flex-col justify-between">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-base">
                    <Link
                      to="/projects/$projectId"
                      params={{ projectId: p.id }}
                      className="text-primary hover:underline"
                    >
                      {p.name_ar}
                    </Link>
                    {assignedSet.has(p.id) && (
                      <span className="mr-2 rounded bg-gold-soft px-1.5 py-0.5 text-[10px] font-medium text-gold-foreground">
                        مسند إليك
                      </span>
                    )}
                  </CardTitle>
                  <ProjectStatusBadge status={p.status} />
                </div>
                <CardDescription>
                  {p.location || NOT_SET_AR} • الإنجاز المستهدف:{" "}
                  {formatTargetDate(p.target_completion_date, p.target_completion_precision)}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">نسبة الإنجاز الفعلية:</span>
                  <span className="font-semibold tabular-nums-mono">
                    {p.progress_percent !== null ? `${p.progress_percent}%` : NOT_SET_AR}
                  </span>
                </div>
                {p.current_activities && (
                  <p className="rounded bg-muted/50 p-2 text-foreground">
                    <span className="font-semibold">الأنشطة الحالية: </span>
                    {p.current_activities}
                  </p>
                )}
                {p.next_stages && (
                  <p className="text-muted-foreground">
                    <span className="font-semibold text-foreground">التالي: </span>
                    {p.next_stages}
                  </p>
                )}
                <Button asChild size="sm" variant="outline" className="mt-2 w-full">
                  <Link to="/projects/$projectId" params={{ projectId: p.id }}>
                    <Building2 className="ml-1.5 size-3.5" />
                    إدارة المراحل والصور والقضايا
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Quick Progress Update + Site Photo Form */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardPlus className="size-4 text-gold" />
              <span>تقديم تحديث إنجاز للاعتماد + صورة موقع</span>
            </CardTitle>
            <CardDescription>
              تُحفظ تحديثات المهندسين بحالة "بانتظار اعتماد الإدارة"، ولا تتغير نسبة الإنجاز الرسمية إلا بعد الاعتماد.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleQuickUpdate} className="space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="eng-proj">المشروع</Label>
                  <select
                    id="eng-proj"
                    value={selectedProjectId || activeProjects[0]?.id || ""}
                    onChange={(e) => setSelectedProjectId(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    disabled={activeProjects.length === 0}
                  >
                    {activeProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name_ar}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="eng-period">نوع التقرير</Label>
                  <select
                    id="eng-period"
                    value={periodType}
                    onChange={(e) => setPeriodType(e.target.value as "weekly" | "monthly" | "ad_hoc")}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="weekly">تحديث أسبوعي</option>
                    <option value="monthly">تحديث شهري</option>
                    <option value="ad_hoc">زيارة ميدانية</option>
                  </select>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="eng-source">مصدر التحديث</Label>
                  <select
                    id="eng-source"
                    value={source}
                    onChange={(e) => setSource(e.target.value as ProgressSource)}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    {(Object.keys(PROGRESS_SOURCE_LABELS) as ProgressSource[]).map((key) => (
                      <option key={key} value={key}>{PROGRESS_SOURCE_LABELS[key].ar}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="eng-source-det">تفاصيل المصدر (اختياري)</Label>
                  <Input
                    id="eng-source-det"
                    value={sourceDetails}
                    onChange={(e) => setSourceDetails(e.target.value)}
                    placeholder="مثال: اتصال من مشرف الموقع"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="eng-date">تاريخ التحديث</Label>
                  <Input
                    id="eng-date"
                    type="date"
                    dir="ltr"
                    value={updateDate}
                    onChange={(e) => setUpdateDate(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="eng-pct">نسبة الإنجاز % (اختياري)</Label>
                  <Input
                    id="eng-pct"
                    type="number"
                    min={0}
                    max={100}
                    dir="ltr"
                    value={progressPercent}
                    onChange={(e) => setProgressPercent(e.target.value)}
                    placeholder="0 - 100"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="eng-desc">ما تم إنجازه *</Label>
                <Textarea
                  id="eng-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="eng-next">النشاط القادم المخطط</Label>
                  <Input id="eng-next" value={nextActivity} onChange={(e) => setNextActivity(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="eng-block">معوقات أو تأخيرات</Label>
                  <Input id="eng-block" value={blockers} onChange={(e) => setBlockers(e.target.value)} />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="eng-photo" className="flex items-center gap-1.5">
                  <Camera className="size-3.5" />
                  <span>إرفاق صورة موقع أو مستند هندسي (اختياري)</span>
                </Label>
                <Input
                  id="eng-photo"
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
                />
              </div>
              <Button type="submit" disabled={submitting || activeProjects.length === 0} className="w-full">
                {submitting ? "جاري الإرسال..." : "إرسال التحديث لاعتماد الإدارة"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Milestones & Open Issues */}
        <div className="space-y-5">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Milestone className="size-4 text-primary" />
                <span>مراحل العمل ({visibleMilestones.length})</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {visibleMilestones.length === 0 ? (
                <p className="text-sm text-muted-foreground">لا توجد مراحل مسجلة للمشاريع بعد.</p>
              ) : (
                visibleMilestones.slice(0, 8).map((m) => {
                  const v = computeMilestoneScheduleVariance(m);
                  return (
                    <div key={m.id} className="flex items-center justify-between gap-2 rounded-md border border-border p-2.5 text-sm">
                      <div>
                        <p className="font-medium">{m.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {projectMap.get(m.project_id)?.name_ar} •{" "}
                          <span className={!v.hasBaseline ? "text-warning" : ""}>{v.labelAr}</span>
                        </p>
                      </div>
                      <MilestoneStatusBadge status={m.status} />
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertCircle className="size-4 text-warning" />
                <span>القضايا والمخاطر المفتوحة ({openIssues.length})</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {openIssues.length === 0 ? (
                <p className="text-sm text-muted-foreground">لا توجد قضايا مفتوحة في مشاريعك حالياً.</p>
              ) : (
                openIssues.slice(0, 6).map((i) => (
                  <Link
                    key={i.id}
                    to="/projects/$projectId"
                    params={{ projectId: i.project_id }}
                    className="flex items-center justify-between gap-2 rounded-md border border-border p-2.5 text-sm hover:bg-muted/40"
                  >
                    <div>
                      <p className="font-medium">{i.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {projectMap.get(i.project_id)?.name_ar} • الاستحقاق: {formatDateShort(i.due_date)}
                      </p>
                    </div>
                    <SeverityBadge severity={i.severity} />
                  </Link>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">أحدث التحديثات وحالة الاعتماد ({data.recentUpdates.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {data.recentUpdates.length === 0 ? (
                <p className="text-sm text-muted-foreground">لا توجد تحديثات مسجلة بعد.</p>
              ) : (
                data.recentUpdates.slice(0, 6).map((u) => (
                  <div key={u.id} className="rounded-md border border-border p-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-primary">
                        {projectMap.get(u.project_id)?.name_ar ?? "مشروع"} • {formatDateShort(u.update_date)}
                      </span>
                      <ProgressReviewBadge status={u.review_status} />
                    </div>
                    <p className="mt-1 text-foreground">{u.description}</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}