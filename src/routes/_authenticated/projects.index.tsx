import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Archive, ArchiveRestore, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ProjectStatusBadge } from "@/components/StatusBadge";
import { ProjectFormDialog, type EditableProject } from "@/components/ProjectFormDialog";
import {
  formatTargetDate,
  NOT_SET_AR,
  PROJECT_STATUS_LABELS,
  PROJECT_TYPE_LABELS,
  type ProjectStatus,
  type ProjectType,
} from "@/lib/domain";
import { listProjects, saveProject } from "@/server/projects.functions";

const projectsListQueryOptions = queryOptions({
  queryKey: ["projects-list"],
  queryFn: () => listProjects(),
});

export const Route = createFileRoute("/_authenticated/projects/")({
  head: () => ({
    meta: [
      { title: "سجل المشاريع — المدينة | متابعة المشاريع الإنشائية" },
      { name: "description", content: "سجل مشاريع الإنشاء والترميم والبنية التحتية لشركة مصراتة للدهانات." },
      { property: "og:title", content: "سجل المشاريع — المدينة" },
      { property: "og:description", content: "سجل مشاريع الإنشاء والترميم لشركة مصراتة للدهانات." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(projectsListQueryOptions),
  component: ProjectsRegisterPage,
});

function ProjectsRegisterPage() {
  const { data } = useSuspenseQuery(projectsListQueryOptions);
  const queryClient = useQueryClient();
  const runSave = useServerFn(saveProject);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [engineerFilter, setEngineerFilter] = useState("all");
  const [locationFilter, setLocationFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState<"all" | "known" | "unknown">("all");
  const [showArchived, setShowArchived] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<EditableProject | null>(null);

  const engineers = useMemo(
    () =>
      Array.from(
        new Set(data.projects.map((p) => p.responsible_engineer_name).filter(Boolean) as string[]),
      ),
    [data.projects],
  );
  const locations = useMemo(
    () => Array.from(new Set(data.projects.map((p) => p.location).filter(Boolean) as string[])),
    [data.projects],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.projects.filter((p) => {
      if (!showArchived && p.is_archived) return false;
      if (showArchived && !p.is_archived) return false;
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (engineerFilter !== "all" && p.responsible_engineer_name !== engineerFilter) return false;
      if (locationFilter !== "all" && p.location !== locationFilter) return false;
      if (dateFilter === "known" && !p.target_completion_date) return false;
      if (dateFilter === "unknown" && p.target_completion_date) return false;
      if (
        q &&
        !p.name_ar.toLowerCase().includes(q) &&
        !(p.name_en ?? "").toLowerCase().includes(q) &&
        !(p.code ?? "").toLowerCase().includes(q) &&
        !(p.location ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [data.projects, showArchived, statusFilter, engineerFilter, locationFilter, dateFilter, search]);

  async function toggleArchive(proj: (typeof data.projects)[number]) {
    try {
      await runSave({
        data: {
          id: proj.id,
          code: proj.code,
          name_ar: proj.name_ar,
          name_en: proj.name_en,
          project_type: proj.project_type as ProjectType,
          location: proj.location,
          description: proj.description,
          responsible_engineer_name: proj.responsible_engineer_name,
          target_completion_date: proj.target_completion_date,
          target_completion_precision: proj.target_completion_precision === "day" ? "day" : "month",
          status: proj.is_archived ? "active" : "archived",
          progress_percent: proj.progress_percent,
          current_activities: proj.current_activities,
          next_stages: proj.next_stages,
          tenders_notes: proj.tenders_notes,
          is_archived: !proj.is_archived,
        },
      });
      toast.success(proj.is_archived ? "تمت استعادة المشروع" : "تمت أرشفة المشروع");
      void queryClient.invalidateQueries({ queryKey: ["projects-list"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر التحديث");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-primary">سجل المشاريع</h1>
          <p className="text-sm text-muted-foreground">
            Project Register — جميع مشاريع الإنشاء والترميم والبنية التحتية
          </p>
        </div>
        {data.role === "management" && (
          <Button
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
            className="gap-1.5"
          >
            <Plus className="size-4" />
            <span>إضافة مشروع جديد</span>
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="grid gap-3 pt-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-2.5 right-2.5 size-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث بالاسم أو الرمز أو الموقع..."
              className="pr-8"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="تصفية بالحالة"
            className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
          >
            <option value="all">كل الحالات</option>
            {(Object.keys(PROJECT_STATUS_LABELS) as ProjectStatus[])
              .filter((k) => k !== "archived")
              .map((k) => (
                <option key={k} value={k}>
                  {PROJECT_STATUS_LABELS[k].ar}
                </option>
              ))}
          </select>
          <select
            value={engineerFilter}
            onChange={(e) => setEngineerFilter(e.target.value)}
            aria-label="تصفية بالمهندس"
            className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
          >
            <option value="all">كل المهندسين</option>
            {engineers.map((e) => (
              <option key={e} value={e}>
                {e}
              </option>
            ))}
          </select>
          <select
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            aria-label="تصفية بالموقع"
            className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
          >
            <option value="all">كل المواقع</option>
            {locations.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as "all" | "known" | "unknown")}
            aria-label="تصفية بتاريخ الإنجاز"
            className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
          >
            <option value="all">كل التواريخ</option>
            <option value="known">تاريخ محدد</option>
            <option value="unknown">تاريخ غير محدد</option>
          </select>
        </CardContent>
      </Card>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>عدد النتائج: {filtered.length}</span>
        <Button variant="ghost" size="sm" onClick={() => setShowArchived((v) => !v)}>
          {showArchived ? "عرض المشاريع النشطة" : "عرض المشاريع المؤرشفة"}
        </Button>
      </div>

      <Card>
        <CardContent className="overflow-x-auto pt-4">
          <table className="w-full min-w-[780px] text-right text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th className="py-2.5 font-medium">الرمز</th>
                <th className="py-2.5 font-medium">المشروع</th>
                <th className="py-2.5 font-medium">النوع</th>
                <th className="py-2.5 font-medium">الموقع</th>
                <th className="py-2.5 font-medium">المهندس المسؤول</th>
                <th className="py-2.5 font-medium">تاريخ الإنجاز المستهدف</th>
                <th className="py-2.5 font-medium">الحالة</th>
                <th className="py-2.5 font-medium">الإنجاز</th>
                {data.role === "management" && <th className="py-2.5 font-medium">إجراءات</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-muted-foreground">
                    لا توجد مشاريع مطابقة لمعايير البحث.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const isAssigned = data.assignedProjectIds.includes(p.id);
                  return (
                    <tr key={p.id} className="hover:bg-muted/40">
                      <td dir="ltr" className="py-3 text-right font-mono text-xs text-muted-foreground">
                        {p.code || "—"}
                      </td>
                      <td className="py-3">
                        <Link
                          to="/projects/$projectId"
                          params={{ projectId: p.id }}
                          className="font-semibold text-primary hover:underline"
                        >
                          {p.name_ar}
                        </Link>
                        {data.role === "engineer" && isAssigned && (
                          <span className="mr-2 rounded bg-gold-soft px-1.5 py-0.5 text-[10px] font-medium text-gold-foreground">
                            مسند إليك
                          </span>
                        )}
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
                        {p.progress_percent !== null ? `${p.progress_percent}%` : NOT_SET_AR}
                      </td>
                      {data.role === "management" && (
                        <td className="py-3">
                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setEditing(p);
                                setDialogOpen(true);
                              }}
                            >
                              تعديل
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => toggleArchive(p)}
                              title={p.is_archived ? "استعادة" : "أرشفة"}
                            >
                              {p.is_archived ? (
                                <ArchiveRestore className="size-4" />
                              ) : (
                                <Archive className="size-4 text-muted-foreground" />
                              )}
                            </Button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {dialogOpen && (
        <ProjectFormDialog
          key={editing?.id ?? "new"}
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          initial={editing}
          onSaved={() => {
            void queryClient.invalidateQueries({ queryKey: ["projects-list"] });
            void queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
          }}
        />
      )}
    </div>
  );
}