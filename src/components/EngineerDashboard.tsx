import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertCircle, Building2, Camera, ClipboardPlus, Milestone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MilestoneStatusBadge, ProjectStatusBadge, SeverityBadge } from "@/components/StatusBadge";
import {
  computeMilestoneScheduleVariance,
  formatDateShort,
  formatTargetDate,
  NOT_SET_AR,
} from "@/lib/domain";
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
}

export function EngineerDashboard({
  data,
  onRefresh,
}: {
  data: EngineerDashData;
  onRefresh: () => void;
}) {
  const assignedProjects = data.projects.filter(
    (p) => !p.is_archived && data.assignedProjectIds.includes(p.id),
  );
  const assignedSet = new Set(assignedProjects.map((p) => p.id));
  const projectMap = new Map(assignedProjects.map((p) => [p.id, p]));

  const assignedMilestones = data.milestones.filter((m) => assignedSet.has(m.project_id));
  const openIssues = data.issues.filter(
    (i) => assignedSet.has(i.project_id) && i.resolution_status !== "resolved" && i.resolution_status !== "closed",
  );

  const [selectedProjectId, setSelectedProjectId] = useState(assignedProjects[0]?.id ?? "");
  const [updateDate, setUpdateDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [periodType, setPeriodType] = useState<"weekly" | "monthly" | "ad_hoc">("weekly");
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
    const pid = selectedProjectId || assignedProjects[0]?.id;
    if (!pid) {
      toast.error("لا توجد مشاريع مسندة إليك حالياً");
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
          sync_project_progress: parsedPct !== null,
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

      toast.success("تم تسجيل التحديث الميداني بنجاح");
      setDescription("");
      setNextActivity("");
      setBlockers("");
      setProgressPercent("");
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
            Engineering Dashboard — المشاريع المسندة، المراحل، تحديثات الإنجاز وصور الموقع
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link to="/projects">عرض سجل المشاريع الكامل</Link>
        </Button>
      </div>

      {/* Assigned Projects Grid */}
      {assignedProjects.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            لم يتم إسناد أي مشروع لحسابك حتى الآن. يرجى مراجعة الإدارة العليا لتعيين مشاريعك.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {assignedProjects.map((p) => (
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
              <span>تسجيل تحديث إنجاز سريع + صورة موقع</span>
            </CardTitle>
            <CardDescription>
              يُتاح التسجيل للمشاريع المسندة إليك فقط، ويتم توثيق كل تحديث في سجل التدقيق.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleQuickUpdate} className="space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="eng-proj">المشروع</Label>
                  <select
                    id="eng-proj"
                    value={selectedProjectId || assignedProjects[0]?.id || ""}
                    onChange={(e) => setSelectedProjectId(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    disabled={assignedProjects.length === 0}
                  >
                    {assignedProjects.map((p) => (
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
              <Button type="submit" disabled={submitting || assignedProjects.length === 0} className="w-full">
                {submitting ? "جاري الحفظ..." : "حفظ التحديث الميداني"}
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
                <span>مراحل العمل المسندة ({assignedMilestones.length})</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {assignedMilestones.length === 0 ? (
                <p className="text-sm text-muted-foreground">لا توجد مراحل مسجلة لمشاريعك بعد.</p>
              ) : (
                assignedMilestones.slice(0, 8).map((m) => {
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
        </div>
      </div>
    </div>
  );
}