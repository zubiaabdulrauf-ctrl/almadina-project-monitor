import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, KeyRound, Lock, LogOut, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Wordmark } from "@/components/Wordmark";
import { supabase } from "@/integrations/supabase/client";
import { activateInitialAdmin, type UserContextPayload } from "@/server/auth-context.functions";

export function PendingAccessView({
  userCtx,
  onActivated,
}: {
  userCtx: UserContextPayload;
  onActivated: () => void;
}) {
  const [setupKey, setSetupKey] = useState("");
  const [fullName, setFullName] = useState(userCtx.fullName || "");
  const [jobTitle, setJobTitle] = useState("مدير المشاريع — الإدارة العليا");
  const [submitting, setSubmitting] = useState(false);

  const runActivate = useServerFn(activateInitialAdmin);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/", replace: true });
  }

  async function handleCopyId() {
    await navigator.clipboard.writeText(userCtx.userId);
    toast.success("تم نسخ معرف الحساب");
  }

  async function handleActivate(e: FormEvent) {
    e.preventDefault();
    if (!setupKey.trim() || !fullName.trim()) {
      toast.error("يرجى إدخال الاسم الكامل ومفتاح التفعيل");
      return;
    }
    setSubmitting(true);
    try {
      await runActivate({
        data: { setupKey: setupKey.trim(), fullName: fullName.trim(), jobTitle: jobTitle.trim() },
      });
      toast.success("تم تفعيل حساب الإدارة العليا الأول بنجاح");
      onActivated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر التفعيل");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-xl space-y-5">
        <div className="flex items-center justify-between">
          <Wordmark showSubtitle />
          <Button variant="outline" size="sm" onClick={handleSignOut} className="gap-1.5">
            <LogOut className="size-4" />
            <span>تسجيل الخروج</span>
          </Button>
        </div>

        {!userCtx.isActive ? (
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2 text-destructive">
                <ShieldAlert className="size-5" />
                <CardTitle>الحساب موقوف مؤقتاً</CardTitle>
              </div>
              <CardDescription>
                تم إيقاف تفعيل حسابك من قِبل الإدارة العليا. يرجى التواصل مع مسؤول النظام.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : !userCtx.hasManagementAdmin ? (
          <Card className="border-gold/50">
            <CardHeader>
              <div className="flex items-center gap-2 text-primary">
                <KeyRound className="size-5 text-gold" />
                <CardTitle>الإعداد الأولي لمسؤول الإدارة العليا (First Admin Setup)</CardTitle>
              </div>
              <CardDescription>
                لم يتم تعيين أي مسؤول للإدارة العليا بعد. لحماية سرية بيانات الشركة، لا يُمنح أي حساب
                صلاحية إدارية تلقائياً.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="rounded-md border border-border bg-muted/50 p-3.5 text-xs leading-relaxed text-foreground">
                <p className="font-semibold text-primary">خطوات التفعيل الآمن:</p>
                <ol className="mt-1.5 list-decimal space-y-1 pr-5 text-muted-foreground">
                  <li>
                    من إعدادات المشروع (Project Settings → Secrets)، أضف مفتاحاً سرياً بالاسم{" "}
                    <code dir="ltr" className="rounded bg-card px-1.5 py-0.5 font-mono text-foreground">
                      ALMADINA_ADMIN_SETUP_KEY
                    </code>{" "}
                    بقيمة لا تقل عن 8 أحرف.
                  </li>
                  <li>أدخل نفس المفتاح في النموذج أدناه لتفعيل حسابك كأول مسؤول إدارة عليا.</li>
                  <li>يتوقف هذا الإعداد تلقائياً فور تفعيل المسؤول الأول.</li>
                </ol>
              </div>

              <form onSubmit={handleActivate} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="admin-fullname">الاسم الكامل</Label>
                  <Input
                    id="admin-fullname"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="الاسم الكامل للمسؤول"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="admin-title">المسمى الوظيفي</Label>
                  <Input
                    id="admin-title"
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="setup-key">مفتاح الإعداد الأولي (ALMADINA_ADMIN_SETUP_KEY)</Label>
                  <Input
                    id="setup-key"
                    type="password"
                    dir="ltr"
                    value={setupKey}
                    onChange={(e) => setSetupKey(e.target.value)}
                    placeholder="أدخل المفتاح السري المعرّف في إعدادات المشروع"
                    required
                  />
                  {!userCtx.hasSetupKeyConfigured && (
                    <p className="text-xs text-warning">
                      ملاحظة: المفتاح السري غير مُضاف بعد في إعدادات المشروع (Project Settings → Secrets).
                    </p>
                  )}
                </div>
                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting ? "جاري التفعيل..." : "تفعيل حساب الإدارة العليا الأول"}
                </Button>
              </form>

              <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-2 text-xs">
                <span className="text-muted-foreground">معرف الحساب (User ID):</span>
                <div className="flex items-center gap-1.5">
                  <code dir="ltr" className="font-mono text-[11px] text-foreground">
                    {userCtx.userId}
                  </code>
                  <Button type="button" variant="ghost" size="icon" className="size-6" onClick={handleCopyId}>
                    <Copy className="size-3.5" />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2 text-primary">
                <Lock className="size-5 text-gold" />
                <CardTitle>الحساب بانتظار تعيين الصلاحية</CardTitle>
              </div>
              <CardDescription>
                هذا النظام داخلي ومقتصر على موظفي شركة مصراتة للدهانات المصرح لهم فقط. لا يمكن عرض
                أي مشاريع أو بيانات قبل قيام الإدارة العليا بتعيين دورك الوظيفي.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="rounded-md border border-border bg-muted/40 p-3 space-y-1">
                <p>
                  <span className="text-muted-foreground">البريد المسجل: </span>
                  <span dir="ltr" className="font-mono">
                    {userCtx.email}
                  </span>
                </p>
                <p className="text-xs text-muted-foreground">
                  يرجى تزويد الإدارة العليا ببريدك الإلكتروني لتعيين صلاحيتك (الإدارة / المالية /
                  مهندس مشاريع) وإسناد المشاريع المناسبة.
                </p>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}