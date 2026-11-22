import { useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ShieldAlert, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RoleBadge } from "@/components/StatusBadge";
import { formatTimestamp, ROLE_LABELS, type AppRole } from "@/lib/domain";
import { userContextQueryOptions } from "@/routes/_authenticated/route";
import {
  createInvitation,
  getAdminUsersData,
  revokeInvitation,
  updateUserAccess,
} from "@/server/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/users")({
  head: () => ({
    meta: [
      { title: "إدارة المستخدمين والصلاحيات — المدينة" },
      { name: "description", content: "إدارة أدوار الموظفين ودعوة مستخدمين جدد وإسناد المشاريع." },
      { property: "og:title", content: "إدارة المستخدمين والصلاحيات — المدينة" },
      { property: "og:description", content: "إدارة أدوار الموظفين وإسناد المشاريع." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminUsersPage,
});

function AdminUsersPage() {
  const { data: userCtx } = useSuspenseQuery(userContextQueryOptions);
  const isMgmt = userCtx.role === "management";
  const queryClient = useQueryClient();

  const adminQuery = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => getAdminUsersData(),
    enabled: isMgmt,
  });

  const runInvite = useServerFn(createInvitation);
  const runRevoke = useServerFn(revokeInvitation);
  const runUpdateAccess = useServerFn(updateUserAccess);

  const [invEmail, setInvEmail] = useState("");
  const [invName, setInvName] = useState("");
  const [invRole, setInvRole] = useState<AppRole>("engineer");
  const [invProjects, setInvProjects] = useState<string[]>([]);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);

  if (!isMgmt) {
    return (
      <Card className="mx-auto max-w-xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-destructive">
            <ShieldAlert className="size-5" />
            <span>غير مصرح بالوصول</span>
          </CardTitle>
          <CardDescription>إدارة المستخدمين والصلاحيات مقصورة على الإدارة العليا فقط.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline">
            <Link to="/dashboard">العودة</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const data = adminQuery.data;
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["admin-users"] });

  async function handleInvite(e: FormEvent) {
    e.preventDefault();
    try {
      await runInvite({
        data: {
          email: invEmail,
          full_name: invName,
          role: invRole,
          assigned_project_ids: invRole === "engineer" ? invProjects : [],
        },
      });
      toast.success("تم تسجيل الدعوة بنجاح — ستُفعّل الصلاحية تلقائياً عند تسجيل المستخدم وتأكيد بريده");
      setInvEmail("");
      setInvName("");
      setInvProjects([]);
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر إنشاء الدعوة");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-primary">إدارة المستخدمين والصلاحيات</h1>
        <p className="text-sm text-muted-foreground">
          User & Role Administration — تعيين الأدوار وإسناد المشاريع ودعوة الموظفين الداخليين
        </p>
      </div>

      {/* Invite Form + Documentation */}
      <Card className="border-gold/40">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <UserPlus className="size-4 text-gold" />
            <span>دعوة مستخدم داخلي جديد</span>
          </CardTitle>
          <CardDescription>
            آلية الدعوة: أضف بريد الموظف ودوره هنا، ثم يقوم الموظف بإنشاء حساب بنفس البريد وتأكيده
            عبر البريد الإلكتروني ليحصل تلقائياً على الصلاحية والمشاريع المسندة. لا يُسمح بأي حسابات
            للمقاولين أو الأطراف الخارجية.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleInvite} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="inv-name">الاسم الكامل *</Label>
                <Input id="inv-name" value={invName} onChange={(e) => setInvName(e.target.value)} placeholder="م. محمود حامد" required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="inv-email">البريد الإلكتروني *</Label>
                <Input id="inv-email" type="email" dir="ltr" value={invEmail} onChange={(e) => setInvEmail(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="inv-role">الدور الوظيفي</Label>
                <select
                  id="inv-role"
                  value={invRole}
                  onChange={(e) => setInvRole(e.target.value as AppRole)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="engineer">{ROLE_LABELS.engineer.ar} ({ROLE_LABELS.engineer.en})</option>
                  <option value="finance">{ROLE_LABELS.finance.ar} ({ROLE_LABELS.finance.en})</option>
                  <option value="management">{ROLE_LABELS.management.ar} ({ROLE_LABELS.management.en})</option>
                </select>
              </div>
            </div>
            {invRole === "engineer" && (data?.projects.length ?? 0) > 0 && (
              <div className="space-y-1.5">
                <Label>المشاريع المسندة للمهندس</Label>
                <div className="flex flex-wrap gap-3 rounded-md border border-border bg-muted/30 p-3">
                  {data?.projects.filter((p) => !p.is_archived).map((p) => (
                    <label key={p.id} className="flex items-center gap-1.5 text-sm">
                      <input
                        type="checkbox"
                        checked={invProjects.includes(p.id)}
                        onChange={(e) =>
                          setInvProjects((prev) =>
                            e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id),
                          )
                        }
                      />
                      <span>{p.name_ar}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            <Button type="submit" size="sm">إصدار الدعوة</Button>
          </form>
        </CardContent>
      </Card>

      {/* Registered Users */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">المستخدمون المسجلون ({data?.profiles.length ?? 0})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {(data?.profiles ?? []).map((prof) => {
            const currentRole = (data?.roles.find((r) => r.user_id === prof.id)?.role as AppRole | undefined) ?? null;
            const currentAssigned = (data?.assignments ?? [])
              .filter((a) => a.user_id === prof.id)
              .map((a) => a.project_id);
            return (
              <UserAccessRow
                key={prof.id}
                profile={prof}
                initialRole={currentRole}
                initialProjects={currentAssigned}
                projects={data?.projects.filter((p) => !p.is_archived) ?? []}
                saving={savingUserId === prof.id}
                onSave={async (payload) => {
                  setSavingUserId(prof.id);
                  try {
                    await runUpdateAccess({ data: { targetUserId: prof.id, ...payload } });
                    toast.success("تم تحديث صلاحيات المستخدم");
                    refresh();
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "تعذر التحديث");
                  } finally {
                    setSavingUserId(null);
                  }
                }}
              />
            );
          })}
        </CardContent>
      </Card>

      {/* Invitations */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">سجل الدعوات ({data?.invitations.length ?? 0})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {(data?.invitations ?? []).length === 0 ? (
            <p className="text-muted-foreground">لا توجد دعوات مسجلة بعد.</p>
          ) : (
            data?.invitations.map((inv) => (
              <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-border p-3">
                <div>
                  <p className="font-medium">
                    {inv.full_name} (<span dir="ltr">{inv.email}</span>)
                  </p>
                  <p className="text-xs text-muted-foreground">
                    الدور: {ROLE_LABELS[inv.role as AppRole]?.ar} • الحالة: {inv.status} •{" "}
                    {formatTimestamp(inv.created_at)}
                  </p>
                </div>
                {inv.status === "pending" && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      await runRevoke({ data: { id: inv.id } });
                      toast.success("تم إلغاء الدعوة");
                      refresh();
                    }}
                  >
                    إلغاء الدعوة
                  </Button>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function UserAccessRow({
  profile,
  initialRole,
  initialProjects,
  projects,
  saving,
  onSave,
}: {
  profile: { id: string; email: string; full_name: string; is_active: boolean };
  initialRole: AppRole | null;
  initialProjects: string[];
  projects: { id: string; name_ar: string }[];
  saving: boolean;
  onSave: (payload: {
    role: AppRole | null;
    isActive: boolean;
    assignedProjectIds: string[];
  }) => Promise<void>;
}) {
  const [role, setRole] = useState<string>(initialRole ?? "none");
  const [isActive, setIsActive] = useState(profile.is_active);
  const [assigned, setAssigned] = useState<string[]>(initialProjects);

  return (
    <div className="space-y-3 rounded-md border border-border p-3.5 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold">{profile.full_name || profile.email}</p>
          <p dir="ltr" className="text-right text-xs text-muted-foreground">{profile.email}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <RoleBadge role={role === "none" ? null : (role as AppRole)} />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="h-8 rounded-md border border-input bg-background px-2 text-xs"
          >
            <option value="none">بدون صلاحية</option>
            <option value="management">الإدارة العليا</option>
            <option value="finance">المالية</option>
            <option value="engineer">مهندس مشاريع</option>
          </select>
          <label className="flex items-center gap-1.5 text-xs">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            <span>نشط</span>
          </label>
          <Button
            size="sm"
            disabled={saving}
            onClick={() =>
              onSave({
                role: role === "none" ? null : (role as AppRole),
                isActive,
                assignedProjectIds: role === "engineer" ? assigned : [],
              })
            }
          >
            {saving ? "..." : "حفظ"}
          </Button>
        </div>
      </div>
      {role === "engineer" && (
        <div className="flex flex-wrap gap-3 border-t border-border pt-2.5 text-xs">
          <span className="font-medium text-muted-foreground">المشاريع المسندة:</span>
          {projects.map((p) => (
            <label key={p.id} className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={assigned.includes(p.id)}
                onChange={(e) =>
                  setAssigned((prev) =>
                    e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id),
                  )
                }
              />
              <span>{p.name_ar}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}