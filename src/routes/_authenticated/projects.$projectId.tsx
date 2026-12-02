import { useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowRight, Camera, Edit3, ExternalLink, Lock, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  IssueStatusBadge,
  MilestoneStatusBadge,
  ProgressReviewBadge,
  ProjectStatusBadge,
  SeverityBadge,
} from "@/components/StatusBadge";
import { ProjectFormDialog } from "@/components/ProjectFormDialog";
import { supabase } from "@/integrations/supabase/client";
import {
  computeMilestoneScheduleVariance,
  formatCurrencyAmount,
  formatDateShort,
  formatTargetDate,
  formatTimestamp,
  ISSUE_KIND_LABELS,
  NOT_SET_AR,
  PROGRESS_SOURCE_LABELS,
  PROJECT_TYPE_LABELS,
  type IssueKind,
  type IssueSeverity,
  type IssueStatus,
  type MilestoneStatus,
  type ProgressSource,
  type ProjectType,
} from "@/lib/domain";
import {
  addProjectComment,
  createProgressUpdate,
  deleteMilestone,
  deleteProjectAttachment,
  getProjectDetail,
  registerProjectAttachment,
  reviewProgressUpdate,
  saveMilestone,
  saveProjectIssue,
} from "@/server/projects.functions";
import { getFinanceDashboard } from "@/server/finance.functions";

const projectDetailQueryOptions = (projectId: string) =>
  queryOptions({
    queryKey: ["project-detail", projectId],
    queryFn: () => getProjectDetail({ data: { projectId } }),
  });

export const Route = createFileRoute("/_authenticated/projects/$projectId")({
  head: () => ({
    meta: [
      { title: "تفاصيل المشروع — المدينة | متابعة المشاريع الإنشائية" },
      { name: "description", content: "تفاصيل المشروع والمراحل والتحديثات والمخاطر وسجل التدقيق." },
      { property: "og:title", content: "تفاصيل المشروع — المدينة" },
      { property: "og:description", content: "تفاصيل المشروع والمراحل والتحديثات والمخاطر." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(projectDetailQueryOptions(params.projectId)),
  component: ProjectDetailPage,
});

function ProjectDetailPage() {
  const { projectId } = Route.useParams();
  const { data } = useSuspenseQuery(projectDetailQueryOptions(projectId));
  const queryClient = useQueryClient();

  // Financial query ONLY enabled for Management & Finance (never executed for Engineers)
  const financeQuery = useQuery({
    queryKey: ["project-finance", projectId],
    queryFn: () => getFinanceDashboard({ data: { projectId } }),
    enabled: data.canAccessFinancials,
  });

  const [editOpen, setEditOpen] = useState(false);
  const [msTitle, setMsTitle] = useState("");
  const [msOwner, setMsOwner] = useState(data.project.responsible_engineer_name ?? "");
  const [msStart, setMsStart] = useState("");
  const [msEnd, setMsEnd] = useState("");
  const [msStatus, setMsStatus] = useState<MilestoneStatus>("not_started");
  const [msPct, setMsPct] = useState("");

  const [updDate, setUpdDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [updPeriod, setUpdPeriod] = useState<"weekly" | "monthly" | "ad_hoc">("weekly");
  const [updSource, setUpdSource] = useState<ProgressSource>("site_visit");
  const [updSourceDetails, setUpdSourceDetails] = useState("");
  const [updPct, setUpdPct] = useState("");
  const [updDesc, setUpdDesc] = useState("");
  const [updNext, setUpdNext] = useState("");
  const [updBlock, setUpdBlock] = useState("");
  const [updReason, setUpdReason] = useState("");

  const [issTitle, setIssTitle] = useState("");
  const [issKind, setIssKind] = useState<IssueKind>("issue");
  const [issSeverity, setIssSeverity] = useState<IssueSeverity>("medium");
  const [issOwner, setIssOwner] = useState(data.project.responsible_engineer_name ?? "");
  const [issDue, setIssDue] = useState("");
  const [issNeedsDecision, setIssNeedsDecision] = useState(false);
  const [issDesc, setIssDesc] = useState("");

  const [commentBody, setCommentBody] = useState("");
  const [uploadCaption, setUploadCaption] = useState("");
  const [uploading, setUploading] = useState(false);

  const runSaveMilestone = useServerFn(saveMilestone);
  const runDelMilestone = useServerFn(deleteMilestone);
  const runCreateUpdate = useServerFn(createProgressUpdate);
  const runReviewUpdate = useServerFn(reviewProgressUpdate);
  const runSaveIssue = useServerFn(saveProjectIssue);
  const runAddComment = useServerFn(addProjectComment);
  const runRegisterAttachment = useServerFn(registerProjectAttachment);
  const runDelAttachment = useServerFn(deleteProjectAttachment);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["project-detail", projectId] });
    void queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
  };

  async function handleAddMilestone(e: FormEvent) {
    e.preventDefault();
    if (!msTitle.trim()) return;
    try {
      await runSaveMilestone({
        data: {
          project_id: projectId,
          title: msTitle.trim(),
          owner_name: msOwner.trim() || null,
          planned_start: msStart || null,
          planned_end: msEnd || null,
          status: msStatus,
          completion_percent: msPct.trim() === "" ? null : Number(msPct),
        },
      });
      toast.success("تمت إضافة المرحلة");
      setMsTitle("");
      setMsStart("");
      setMsEnd("");
      setMsPct("");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر الحفظ");
    }
  }

  async function handleAddUpdate(e: FormEvent) {
    e.preventDefault();
    if (!updDesc.trim()) return;
    const pct = updPct.trim() === "" ? null : Number(updPct);
    try {
      await runCreateUpdate({
        data: {
          project_id: projectId,
          update_date: updDate,
          period_type: updPeriod,
          progress_percent: pct,
          description: updDesc.trim(),
          next_planned_activity: updNext.trim() || null,
          blockers_or_delays: updBlock.trim() || null,
          delay_reason: updReason.trim() || null,
          source: updSource,
          source_details: updSourceDetails.trim() || null,
          sync_project_progress: data.role === "management" && pct !== null,
        },
      });
      toast.success(
        data.role === "management"
          ? "تم تسجيل واعتماد التحديث الهندسي"
          : "تم إرسال التحديث بانتظار اعتماد الإدارة العليا",
      );
      setUpdDesc("");
      setUpdNext("");
      setUpdBlock("");
      setUpdReason("");
      setUpdPct("");
      setUpdSourceDetails("");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر الحفظ");
    }
  }

  async function handleReviewUpdate(id: string, decision: "approved" | "rejected") {
    try {
      await runReviewUpdate({ data: { id, decision, apply_progress_percent: decision === "approved" } });
      toast.success(decision === "approved" ? "تم اعتماد التحديث" : "تم رفض التحديث");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر تنفيذ الإجراء");
    }
  }

  async function handleAddIssue(e: FormEvent) {
    e.preventDefault();
    if (!issTitle.trim()) return;
    try {
      await runSaveIssue({
        data: {
          project_id: projectId,
          title: issTitle.trim(),
          description: issDesc.trim() || null,
          kind: issKind,
          severity: issSeverity,
          owner_name: issOwner.trim() || null,
          due_date: issDue || null,
          requires_management_decision: issNeedsDecision,
          resolution_status: "open",
        },
      });
      toast.success("تم تسجيل القضية/المخاطرة");
      setIssTitle("");
      setIssDesc("");
      setIssDue("");
      setIssNeedsDecision(false);
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر الحفظ");
    }
  }

  async function handleResolveIssue(issue: (typeof data.issues)[number], nextStatus: IssueStatus) {
    try {
      await runSaveIssue({
        data: {
          id: issue.id,
          project_id: projectId,
          title: issue.title,
          description: issue.description,
          kind: issue.kind as IssueKind,
          severity: issue.severity as IssueSeverity,
          owner_name: issue.owner_name,
          due_date: issue.due_date,
          requires_management_decision: issue.requires_management_decision,
          resolution_status: nextStatus,
          resolution_notes: issue.resolution_notes,
        },
      });
      toast.success("تم تحديث حالة القضية");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر التحديث");
    }
  }

  async function handleUploadFile(file: File | null) {
    if (!file) return;
    setUploading(true);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const filePath = `${projectId}/${Date.now()}-${safeName}`;
      const { error: upErr } = await supabase.storage.from("project-files").upload(filePath, file);
      if (upErr) throw upErr;
      await runRegisterAttachment({
        data: {
          project_id: projectId,
          file_name: file.name,
          file_path: filePath,
          mime_type: file.type || null,
          file_size: file.size,
          category: file.type.startsWith("image/") ? "site_photo" : "engineering_doc",
          caption: uploadCaption.trim() || null,
        },
      });
      toast.success("تم رفع الملف بنجاح");
      setUploadCaption("");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر رفع الملف");
    } finally {
      setUploading(false);
    }
  }

  async function openPrivateFile(filePath: string) {
    const { data: signed, error } = await supabase.storage
      .from("project-files")
      .createSignedUrl(filePath, 120);
    if (error || !signed?.signedUrl) {
      toast.error("تعذر فتح الملف");
      return;
    }
    window.open(signed.signedUrl, "_blank", "noopener,noreferrer");
  }

  const proj = data.project;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <Link
            to="/projects"
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary"
          >
            <ArrowRight className="size-3.5" />
            <span>العودة إلى سجل المشاريع</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-primary">{proj.name_ar}</h1>
            <ProjectStatusBadge status={proj.status} />
            {proj.code && (
              <span dir="ltr" className="rounded bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
                {proj.code}
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            {PROJECT_TYPE_LABELS[proj.project_type as ProjectType]?.ar} • {proj.location || NOT_SET_AR} •
            المهندس المسؤول: {proj.responsible_engineer_name || NOT_SET_AR}
          </p>
        </div>
        {data.role === "management" && (
          <Button variant="outline" size="sm" onClick={() => setEditOpen(true)} className="gap-1.5">
            <Edit3 className="size-4" />
            <span>تعديل المشروع</span>
          </Button>
        )}
      </div>

      {/* Key Metadata Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">تاريخ الإنجاز المستهدف</p>
            <p className="mt-1 font-semibold">
              {proj.target_completion_date ? (
                formatTargetDate(proj.target_completion_date, proj.target_completion_precision)
              ) : (
                <span className="text-warning">{NOT_SET_AR} (تاريخ غير محدد)</span>
              )}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">نسبة الإنجاز الفعلي</p>
            <p className="mt-1 font-bold tabular-nums-mono">
              {proj.progress_percent !== null ? `${proj.progress_percent}%` : NOT_SET_AR}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">المراحل المسجلة</p>
            <p className="mt-1 font-bold tabular-nums-mono">{data.milestones.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">القضايا المفتوحة</p>
            <p className="mt-1 font-bold tabular-nums-mono">
              {data.issues.filter((i) => i.resolution_status !== "resolved" && i.resolution_status !== "closed").length}
            </p>
          </CardContent>
        </Card>
      </div>

      {!data.canViewDetails ? (
        <Card>
          <CardContent className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Lock className="size-4 text-gold" />
            <span>
              يمكنك عرض المعلومات العامة لهذا المشروع فقط. التفاصيل الهندسية والتعديل متاحان
              للمشاريع المسندة إليك وللإدارة العليا.
            </span>
          </CardContent>
        </Card>
      ) : (
        <Tabs defaultValue="overview" dir="rtl" className="space-y-4">
          <TabsList className="flex h-auto flex-wrap justify-start gap-1">
            <TabsTrigger value="overview">نظرة عامة</TabsTrigger>
            <TabsTrigger value="milestones">المراحل ({data.milestones.length})</TabsTrigger>
            <TabsTrigger value="updates">التحديثات ({data.updates.length})</TabsTrigger>
            <TabsTrigger value="issues">القضايا والمخاطر ({data.issues.length})</TabsTrigger>
            <TabsTrigger value="files">الصور والمرفقات ({data.attachments.length})</TabsTrigger>
            {data.canAccessFinancials && <TabsTrigger value="finance">المالية (Pay-As-You-Go)</TabsTrigger>}
            <TabsTrigger value="audit">سجل التدقيق ({data.auditLogs.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-4">
            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">الوصف والأنشطة الحالية</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div>
                    <p className="text-xs text-muted-foreground">الوصف:</p>
                    <p className="mt-0.5">{proj.description || NOT_SET_AR}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">الأنشطة الجارية حالياً:</p>
                    <p className="mt-0.5">{proj.current_activities || NOT_SET_AR}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">المراحل القادمة:</p>
                    <p className="mt-0.5">{proj.next_stages || NOT_SET_AR}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">ملاحظات العروض والمناقصات:</p>
                    <p className="mt-0.5">{proj.tenders_notes || NOT_SET_AR}</p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">الملاحظات والتعليقات الهندسية</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {data.canEditEngineering && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!commentBody.trim()) return;
                        await runAddComment({ data: { project_id: projectId, body: commentBody.trim() } });
                        setCommentBody("");
                        toast.success("تمت إضافة الملاحظة");
                        refresh();
                      }}
                      className="flex gap-2"
                    >
                      <Input
                        value={commentBody}
                        onChange={(e) => setCommentBody(e.target.value)}
                        placeholder="أضف ملاحظة هندسية..."
                      />
                      <Button type="submit" size="sm">
                        إرسال
                      </Button>
                    </form>
                  )}
                  {data.comments.length === 0 ? (
                    <p className="text-sm text-muted-foreground">لا توجد ملاحظات مسجلة بعد.</p>
                  ) : (
                    <div className="space-y-2">
                      {data.comments.map((c) => (
                        <div key={c.id} className="rounded-md border border-border p-2.5 text-sm">
                          <div className="flex justify-between text-xs text-muted-foreground">
                            <span className="font-medium text-foreground">{c.author_name}</span>
                            <span>{formatTimestamp(c.created_at)}</span>
                          </div>
                          <p className="mt-1">{c.body}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="milestones" className="space-y-4">
            {data.canEditEngineering && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">إضافة مرحلة / حزمة عمل</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleAddMilestone} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                    <Input
                      placeholder="اسم المرحلة *"
                      value={msTitle}
                      onChange={(e) => setMsTitle(e.target.value)}
                      className="lg:col-span-2"
                      required
                    />
                    <Input
                      placeholder="المسؤول"
                      value={msOwner}
                      onChange={(e) => setMsOwner(e.target.value)}
                    />
                    <Input type="date" dir="ltr" value={msStart} onChange={(e) => setMsStart(e.target.value)} title="البداية المخططة" />
                    <Input type="date" dir="ltr" value={msEnd} onChange={(e) => setMsEnd(e.target.value)} title="النهاية المخططة" />
                    <div className="flex gap-1.5">
                      <select
                        value={msStatus}
                        onChange={(e) => setMsStatus(e.target.value as MilestoneStatus)}
                        className="h-9 flex-1 rounded-md border border-input bg-background px-2 text-xs"
                      >
                        <option value="not_started">لم تبدأ</option>
                        <option value="in_progress">قيد التنفيذ</option>
                        <option value="delayed">متأخرة</option>
                        <option value="completed">مكتملة</option>
                      </select>
                      <Button type="submit" size="sm">
                        <Plus className="size-4" />
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardContent className="overflow-x-auto pt-4">
                <table className="w-full min-w-[700px] text-right text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs text-muted-foreground">
                      <th className="py-2">المرحلة</th>
                      <th className="py-2">المسؤول</th>
                      <th className="py-2">المخطط (بداية / نهاية)</th>
                      <th className="py-2">الفعلي</th>
                      <th className="py-2">موقف الجدول</th>
                      <th className="py-2">الحالة</th>
                      <th className="py-2">الإنجاز</th>
                      {data.canEditEngineering && <th className="py-2">إجراء</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.milestones.map((m) => {
                      const v = computeMilestoneScheduleVariance(m);
                      return (
                        <tr key={m.id}>
                          <td className="py-2.5 font-medium">
                            {m.title}
                            {m.description && (
                              <p className="text-xs text-muted-foreground">{m.description}</p>
                            )}
                          </td>
                          <td className="py-2.5 text-xs">{m.owner_name || NOT_SET_AR}</td>
                          <td className="py-2.5 text-xs">
                            {m.planned_start || m.planned_end
                              ? `${formatDateShort(m.planned_start)} ← ${formatDateShort(m.planned_end)}`
                              : NOT_SET_AR}
                          </td>
                          <td className="py-2.5 text-xs">
                            {m.actual_start || m.actual_end
                              ? `${formatDateShort(m.actual_start)} ← ${formatDateShort(m.actual_end)}`
                              : NOT_SET_AR}
                          </td>
                          <td className="py-2.5 text-xs">
                            <span className={!v.hasBaseline ? "text-warning" : v.isOverdue ? "text-destructive font-medium" : "text-success"}>
                              {v.labelAr}
                            </span>
                          </td>
                          <td className="py-2.5">
                            <MilestoneStatusBadge status={m.status} />
                          </td>
                          <td className="py-2.5 tabular-nums-mono text-xs">
                            {m.completion_percent !== null ? `${m.completion_percent}%` : NOT_SET_AR}
                          </td>
                          {data.canEditEngineering && (
                            <td className="py-2.5">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={async () => {
                                  await runDelMilestone({ data: { id: m.id, project_id: projectId } });
                                  toast.success("تم حذف المرحلة");
                                  refresh();
                                }}
                              >
                                <Trash2 className="size-3.5 text-muted-foreground" />
                              </Button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="updates" className="space-y-4">
            {data.canSubmitProgress && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">تسجيل تحديث إنجاز جديد</CardTitle>
                  {data.role === "engineer" && (
                    <CardDescription>
                      يُرسل التحديث بحالة "بانتظار اعتماد الإدارة" ولا تتعدل النسبة الرسمية إلا بعد الاعتماد.
                    </CardDescription>
                  )}
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleAddUpdate} className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <Input type="date" dir="ltr" value={updDate} onChange={(e) => setUpdDate(e.target.value)} required />
                      <select
                        value={updPeriod}
                        onChange={(e) => setUpdPeriod(e.target.value as "weekly" | "monthly" | "ad_hoc")}
                        className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                      >
                        <option value="weekly">تحديث أسبوعي</option>
                        <option value="monthly">تحديث شهري</option>
                        <option value="ad_hoc">زيارة ميدانية</option>
                      </select>
                      <select
                        value={updSource}
                        onChange={(e) => setUpdSource(e.target.value as ProgressSource)}
                        className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                      >
                        {(Object.keys(PROGRESS_SOURCE_LABELS) as ProgressSource[]).map((key) => (
                          <option key={key} value={key}>{PROGRESS_SOURCE_LABELS[key].ar}</option>
                        ))}
                      </select>
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        dir="ltr"
                        value={updPct}
                        onChange={(e) => setUpdPct(e.target.value)}
                        placeholder="نسبة الإنجاز % (اختياري)"
                      />
                    </div>
                    <Input
                      value={updSourceDetails}
                      onChange={(e) => setUpdSourceDetails(e.target.value)}
                      placeholder="تفاصيل مصدر التحديث (اختياري — مثال: اتصال أو تقرير موقع)"
                    />
                    <Textarea rows={2} value={updDesc} onChange={(e) => setUpdDesc(e.target.value)} placeholder="وصف الأعمال المنجزة *" required />
                    <div className="grid gap-3 sm:grid-cols-3">
                      <Input value={updNext} onChange={(e) => setUpdNext(e.target.value)} placeholder="النشاط القادم" />
                      <Input value={updBlock} onChange={(e) => setUpdBlock(e.target.value)} placeholder="معوقات أو تأخيرات" />
                      <Input value={updReason} onChange={(e) => setUpdReason(e.target.value)} placeholder="سبب التأخير" />
                    </div>
                    <Button type="submit" size="sm">حفظ التحديث</Button>
                  </form>
                </CardContent>
              </Card>
            )}
            <div className="space-y-3">
              {data.updates.length === 0 ? (
                <Card>
                  <CardContent className="py-6 text-center text-sm text-muted-foreground">
                    لا توجد تحديثات مسجلة لهذا المشروع بعد.
                  </CardContent>
                </Card>
              ) : (
                data.updates.map((u) => (
                  <Card key={u.id}>
                    <CardContent className="space-y-1.5 pt-4 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span className="font-semibold text-primary">
                          {formatDateShort(u.update_date)} •{" "}
                          {u.period_type === "weekly" ? "أسبوعي" : u.period_type === "monthly" ? "شهري" : "ميداني"}
                          {" • "}
                          {PROGRESS_SOURCE_LABELS[u.source as ProgressSource]?.ar ?? u.source}
                        </span>
                        <div className="flex items-center gap-2">
                          <span>
                            {u.progress_percent !== null ? `الإنجاز: ${u.progress_percent}% • ` : ""}
                            {u.created_by_name}
                          </span>
                          <ProgressReviewBadge status={u.review_status} />
                        </div>
                      </div>
                      <p>{u.description}</p>
                      {u.source_details && (
                        <p className="text-xs text-muted-foreground">
                          <strong>تفاصيل المصدر:</strong> {u.source_details}
                        </p>
                      )}
                      {u.next_planned_activity && (
                        <p className="text-xs text-muted-foreground">
                          <strong>النشاط القادم:</strong> {u.next_planned_activity}
                        </p>
                      )}
                      {u.blockers_or_delays && (
                        <p className="text-xs text-destructive">
                          <strong>المعوقات/التأخير:</strong> {u.blockers_or_delays}
                          {u.delay_reason ? ` (${u.delay_reason})` : ""}
                        </p>
                      )}
                      {data.canApproveProgress && u.review_status === "pending" && (
                        <div className="flex items-center gap-2 pt-2">
                          <Button size="sm" onClick={() => handleReviewUpdate(u.id, "approved")}>اعتماد التحديث</Button>
                          <Button size="sm" variant="outline" onClick={() => handleReviewUpdate(u.id, "rejected")}>رفض</Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </TabsContent>

          <TabsContent value="issues" className="space-y-4">
            {data.canEditEngineering && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">تسجيل قضية / مخاطرة / طلب قرار</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleAddIssue} className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-4">
                      <Input
                        placeholder="العنوان *"
                        value={issTitle}
                        onChange={(e) => setIssTitle(e.target.value)}
                        className="sm:col-span-2"
                        required
                      />
                      <select
                        value={issKind}
                        onChange={(e) => setIssKind(e.target.value as IssueKind)}
                        className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                      >
                        {(Object.keys(ISSUE_KIND_LABELS) as IssueKind[]).map((k) => (
                          <option key={k} value={k}>{ISSUE_KIND_LABELS[k].ar}</option>
                        ))}
                      </select>
                      <select
                        value={issSeverity}
                        onChange={(e) => setIssSeverity(e.target.value as IssueSeverity)}
                        className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                      >
                        <option value="low">منخفضة</option>
                        <option value="medium">متوسطة</option>
                        <option value="high">عالية</option>
                        <option value="critical">حرجة</option>
                      </select>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <Input placeholder="المسؤول عن المتابعة" value={issOwner} onChange={(e) => setIssOwner(e.target.value)} />
                      <Input type="date" dir="ltr" value={issDue} onChange={(e) => setIssDue(e.target.value)} />
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={issNeedsDecision}
                          onChange={(e) => setIssNeedsDecision(e.target.checked)}
                        />
                        <span>يتطلب قرار الإدارة العليا</span>
                      </label>
                    </div>
                    <Textarea rows={2} placeholder="التفاصيل" value={issDesc} onChange={(e) => setIssDesc(e.target.value)} />
                    <Button type="submit" size="sm">تسجيل</Button>
                  </form>
                </CardContent>
              </Card>
            )}
            <div className="space-y-2.5">
              {data.issues.length === 0 ? (
                <Card>
                  <CardContent className="py-6 text-center text-sm text-muted-foreground">
                    لا توجد قضايا أو مخاطر مسجلة لهذا المشروع.
                  </CardContent>
                </Card>
              ) : (
                data.issues.map((i) => (
                  <Card key={i.id}>
                    <CardContent className="flex flex-wrap items-start justify-between gap-3 pt-4 text-sm">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold">{i.title}</span>
                          <SeverityBadge severity={i.severity} />
                          <IssueStatusBadge status={i.resolution_status} />
                          {i.requires_management_decision && (
                            <span className="rounded bg-gold-soft px-2 py-0.5 text-xs font-medium text-gold-foreground">
                              يتطلب قرار الإدارة
                            </span>
                          )}
                        </div>
                        {i.description && <p className="text-muted-foreground">{i.description}</p>}
                        <p className="text-xs text-muted-foreground">
                          المسؤول: {i.owner_name || NOT_SET_AR} • الاستحقاق: {formatDateShort(i.due_date)}
                        </p>
                      </div>
                      {data.canEditEngineering && i.resolution_status !== "resolved" && (
                        <Button size="sm" variant="outline" onClick={() => handleResolveIssue(i, "resolved")}>
                          تحديد كمُعالجة
                        </Button>
                      )}
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </TabsContent>

          <TabsContent value="files" className="space-y-4">
            {data.canEditEngineering && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Camera className="size-4 text-gold" />
                    <span>رفع صور الموقع أو المستندات الهندسية</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-wrap items-end gap-3">
                  <div className="flex-1 min-w-[200px] space-y-1">
                    <Label htmlFor="file-cap">وصف الملف (اختياري)</Label>
                    <Input
                      id="file-cap"
                      value={uploadCaption}
                      onChange={(e) => setUploadCaption(e.target.value)}
                      placeholder="مثال: صور أعمال الجبس بورد — الطابق الثاني"
                    />
                  </div>
                  <Input
                    type="file"
                    accept="image/*,application/pdf,.doc,.docx,.xlsx"
                    disabled={uploading}
                    onChange={(e) => void handleUploadFile(e.target.files?.[0] ?? null)}
                    className="max-w-xs"
                  />
                </CardContent>
              </Card>
            )}
            <Card>
              <CardContent className="space-y-2 pt-4">
                {data.attachments.length === 0 ? (
                  <p className="py-4 text-center text-sm text-muted-foreground">
                    لا توجد صور موقع أو مستندات مرفقة بعد.
                  </p>
                ) : (
                  data.attachments.map((a) => (
                    <div key={a.id} className="flex items-center justify-between gap-2 rounded-md border border-border p-3 text-sm">
                      <div>
                        <p className="font-medium">{a.file_name}</p>
                        <p className="text-xs text-muted-foreground">
                          {a.caption ? `${a.caption} • ` : ""}
                          {a.uploaded_by_name} • {formatTimestamp(a.created_at)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button size="sm" variant="outline" onClick={() => openPrivateFile(a.file_path)} className="gap-1">
                          <ExternalLink className="size-3.5" />
                          <span>عرض</span>
                        </Button>
                        {data.canEditEngineering && (
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={async () => {
                              await runDelAttachment({
                                data: { id: a.id, project_id: projectId, file_path: a.file_path },
                              });
                              toast.success("تم حذف المرفق");
                              refresh();
                            }}
                          >
                            <Trash2 className="size-4 text-muted-foreground" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {data.canAccessFinancials && (
            <TabsContent value="finance" className="space-y-4">
              <Card className="border-gold/40">
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2">
                  <div>
                    <CardTitle className="text-base">الموقف المالي للمشروع (Pay-As-You-Go)</CardTitle>
                    <CardDescription>
                      {data.canManageFinancials
                        ? "إدارة السجلات التفصيلية متاحة من اللوحة المالية."
                        : "عرض للقراءة فقط — تسجيل وتعديل السجلات المالية مقصور على الإدارة والمالية."}
                    </CardDescription>
                  </div>
                  <Button asChild size="sm">
                    <Link to="/finance">
                      {data.canManageFinancials ? "تسجيل عروض / التزامات / دفعات" : "فتح اللوحة المالية (قراءة فقط)"}
                    </Link>
                  </Button>
                </CardHeader>
                <CardContent className="space-y-3">
                  {(financeQuery.data?.overallSummary ?? []).map((row) => (
                    <div key={row.currency} className="grid gap-3 rounded-md border border-border bg-muted/30 p-3 sm:grid-cols-2 lg:grid-cols-5">
                      <div>
                        <p className="text-xs text-muted-foreground">إجمالي المدفوع</p>
                        <p dir="ltr" className="text-right font-bold text-success tabular-nums-mono">
                          {formatCurrencyAmount(row.paidTotal, row.currency)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">التزامات معتمدة متبقية</p>
                        <p dir="ltr" className="text-right font-bold text-primary tabular-nums-mono">
                          {formatCurrencyAmount(row.outstandingCommitments, row.currency)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">الإنفاق المسجل التراكمي</p>
                        <p dir="ltr" className="text-right font-bold tabular-nums-mono">
                          {formatCurrencyAmount(row.cumulativeExpenditure, row.currency)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">عروض أسعار قيد الدراسة</p>
                        <p dir="ltr" className="text-right font-semibold text-gold-foreground tabular-nums-mono">
                          {formatCurrencyAmount(row.pendingQuotations, row.currency)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">تقدير اختياري للمتبقي</p>
                        <p dir="ltr" className="text-right font-medium tabular-nums-mono">
                          {row.forecastToComplete !== null
                            ? formatCurrencyAmount(row.forecastToComplete, row.currency)
                            : NOT_SET_AR}
                        </p>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </TabsContent>
          )}

          <TabsContent value="audit">
            <Card>
              <CardContent className="space-y-2 pt-4">
                {data.auditLogs.length === 0 ? (
                  <p className="py-4 text-center text-sm text-muted-foreground">
                    لا توجد حركات مسجلة في سجل التدقيق بعد.
                  </p>
                ) : (
                  data.auditLogs.map((log) => (
                    <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-2.5 text-sm last:border-0">
                      <div>
                        <p className="font-medium">{log.summary_ar}</p>
                        <p className="text-xs text-muted-foreground">بواسطة: {log.actor_name || "النظام"}</p>
                      </div>
                      <span className="text-xs text-muted-foreground tabular-nums-mono">
                        {formatTimestamp(log.created_at)}
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}

      {editOpen && (
        <ProjectFormDialog
          open={editOpen}
          onOpenChange={setEditOpen}
          initial={proj}
          onSaved={refresh}
        />
      )}
    </div>
  );
}