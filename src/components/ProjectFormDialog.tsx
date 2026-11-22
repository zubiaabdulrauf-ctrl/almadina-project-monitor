import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  PROJECT_STATUS_LABELS,
  PROJECT_TYPE_LABELS,
  type ProjectStatus,
  type ProjectType,
} from "@/lib/domain";
import { saveProject } from "@/server/projects.functions";

export interface EditableProject {
  id?: string;
  code?: string | null;
  name_ar: string;
  name_en?: string | null;
  project_type: string;
  location?: string | null;
  description?: string | null;
  responsible_engineer_name?: string | null;
  target_completion_date?: string | null;
  target_completion_precision?: string;
  status: string;
  progress_percent?: number | null;
  current_activities?: string | null;
  next_stages?: string | null;
  tenders_notes?: string | null;
  is_archived?: boolean;
}

export function ProjectFormDialog({
  open,
  onOpenChange,
  initial,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: EditableProject | null;
  onSaved: () => void;
}) {
  const [code, setCode] = useState(initial?.code ?? "");
  const [nameAr, setNameAr] = useState(initial?.name_ar ?? "");
  const [nameEn, setNameEn] = useState(initial?.name_en ?? "");
  const [projectType, setProjectType] = useState<ProjectType>(
    (initial?.project_type as ProjectType) || "construction",
  );
  const [location, setLocation] = useState(initial?.location ?? "");
  const [engineerName, setEngineerName] = useState(initial?.responsible_engineer_name ?? "");
  const [targetDate, setTargetDate] = useState(initial?.target_completion_date ?? "");
  const [precision, setPrecision] = useState<"month" | "day">(
    initial?.target_completion_precision === "day" ? "day" : "month",
  );
  const [status, setStatus] = useState<ProjectStatus>((initial?.status as ProjectStatus) || "active");
  const [progress, setProgress] = useState(
    initial?.progress_percent !== null && initial?.progress_percent !== undefined
      ? String(initial.progress_percent)
      : "",
  );
  const [description, setDescription] = useState(initial?.description ?? "");
  const [currentActivities, setCurrentActivities] = useState(initial?.current_activities ?? "");
  const [nextStages, setNextStages] = useState(initial?.next_stages ?? "");
  const [tendersNotes, setTendersNotes] = useState(initial?.tenders_notes ?? "");
  const [saving, setSaving] = useState(false);

  const runSave = useServerFn(saveProject);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!nameAr.trim()) {
      toast.error("يرجى إدخال اسم المشروع");
      return;
    }
    let parsedProgress: number | null = null;
    if (progress.trim() !== "") {
      const n = Number(progress);
      if (!Number.isInteger(n) || n < 0 || n > 100) {
        toast.error("نسبة الإنجاز يجب أن تكون رقماً صحيحاً بين 0 و 100");
        return;
      }
      parsedProgress = n;
    }
    setSaving(true);
    try {
      await runSave({
        data: {
          ...(initial?.id ? { id: initial.id } : {}),
          code: code.trim() || null,
          name_ar: nameAr.trim(),
          name_en: nameEn.trim() || null,
          project_type: projectType,
          location: location.trim() || null,
          description: description.trim() || null,
          responsible_engineer_name: engineerName.trim() || null,
          target_completion_date: targetDate.trim() || null,
          target_completion_precision: precision,
          status,
          progress_percent: parsedProgress,
          current_activities: currentActivities.trim() || null,
          next_stages: nextStages.trim() || null,
          tenders_notes: tendersNotes.trim() || null,
          is_archived: initial?.is_archived ?? false,
        },
      });
      toast.success(initial?.id ? "تم تحديث بيانات المشروع" : "تم إنشاء المشروع بنجاح");
      onOpenChange(false);
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر حفظ المشروع");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{initial?.id ? "تعديل بيانات المشروع" : "إضافة مشروع جديد"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="p-name-ar">اسم المشروع (عربي) *</Label>
              <Input id="p-name-ar" value={nameAr} onChange={(e) => setNameAr(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-code">الرمز (Code)</Label>
              <Input id="p-code" dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} placeholder="ALM-07" />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="p-name-en">الاسم بالإنجليزية (اختياري)</Label>
              <Input id="p-name-en" dir="ltr" value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-type">نوع المشروع</Label>
              <select
                id="p-type"
                value={projectType}
                onChange={(e) => setProjectType(e.target.value as ProjectType)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {(Object.keys(PROJECT_TYPE_LABELS) as ProjectType[]).map((k) => (
                  <option key={k} value={k}>
                    {PROJECT_TYPE_LABELS[k].ar} — {PROJECT_TYPE_LABELS[k].en}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="p-loc">الموقع</Label>
              <Input id="p-loc" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="مثال: المقر الرئيسي / طريق الحامية" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-eng">المهندس المسؤول</Label>
              <Input id="p-eng" value={engineerName} onChange={(e) => setEngineerName(e.target.value)} placeholder="م. ..." />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="p-status">الحالة</Label>
              <select
                id="p-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {(Object.keys(PROJECT_STATUS_LABELS) as ProjectStatus[])
                  .filter((k) => k !== "archived")
                  .map((k) => (
                    <option key={k} value={k}>
                      {PROJECT_STATUS_LABELS[k].ar}
                    </option>
                  ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-date">تاريخ الإنجاز المستهدف (اتركه فارغاً إن لم يُحدد)</Label>
              <Input id="p-date" type="date" dir="ltr" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-prec">دقة التاريخ</Label>
              <select
                id="p-prec"
                value={precision}
                onChange={(e) => setPrecision(e.target.value as "month" | "day")}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="month">شهر وسنة فقط</option>
                <option value="day">يوم محدد</option>
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-prog">نسبة الإنجاز الفعلية % (اتركه فارغاً إن لم تُقَس بعد)</Label>
            <Input
              id="p-prog"
              type="number"
              min={0}
              max={100}
              dir="ltr"
              value={progress}
              onChange={(e) => setProgress(e.target.value)}
              placeholder="لم يُحدد"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-desc">الوصف العام</Label>
            <Textarea id="p-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-act">الأنشطة الجارية حالياً</Label>
            <Textarea id="p-act" rows={2} value={currentActivities} onChange={(e) => setCurrentActivities(e.target.value)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="p-next">المراحل القادمة</Label>
              <Textarea id="p-next" rows={2} value={nextStages} onChange={(e) => setNextStages(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-tenders">ملاحظات العروض والمناقصات</Label>
              <Textarea id="p-tenders" rows={2} value={tendersNotes} onChange={(e) => setTendersNotes(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              إلغاء
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "جاري الحفظ..." : initial?.id ? "حفظ التعديلات" : "إنشاء المشروع"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}