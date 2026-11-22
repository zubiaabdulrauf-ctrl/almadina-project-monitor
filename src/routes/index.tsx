import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Lock, Mail, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Wordmark } from "@/components/Wordmark";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "تسجيل الدخول — المدينة | متابعة المشاريع الإنشائية" },
      {
        name: "description",
        content: "بوابة الدخول الداخلية لنظام متابعة المشاريع الإنشائية لشركة مصراتة للدهانات — المدينة.",
      },
      { property: "og:title", content: "المدينة | متابعة المشاريع الإنشائية" },
      {
        property: "og:description",
        content: "بوابة الدخول الداخلية لنظام متابعة المشاريع الإنشائية لشركة مصراتة للدهانات.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthLandingPage,
});

function AuthLandingPage() {
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(({ data }) => {
      if (active && data.user) {
        void navigate({ to: "/dashboard", replace: true });
      }
    });
    return () => {
      active = false;
    };
  }, [navigate]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      toast.error("يرجى إدخال البريد الإلكتروني");
      return;
    }
    setBusy(true);
    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        toast.success("تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني");
        setMode("signin");
      } else if (mode === "signup") {
        if (password.length < 8) {
          toast.error("كلمة المرور يجب أن لا تقل عن 8 أحرف");
          return;
        }
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { full_name: fullName.trim() || cleanEmail.split("@")[0] },
          },
        });
        if (error) throw error;
        if (data.session) {
          await navigate({ to: "/dashboard", replace: true });
        } else {
          setConfirmationSent(true);
          toast.success("تم إنشاء الحساب. يرجى تأكيد البريد الإلكتروني عبر الرابط المرسل إليك.");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
        if (error) throw error;
        await navigate({ to: "/dashboard", replace: true });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر إتمام العملية");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-12">
      <section className="flex flex-col justify-between bg-navy p-8 text-navy-foreground lg:col-span-5 lg:p-12">
        <Wordmark inverted showSubtitle />
        <div className="my-10 space-y-4">
          <p className="text-xs font-semibold tracking-wider text-gold uppercase">
            Internal Project Control System
          </p>
          <h1 className="text-3xl font-bold leading-snug lg:text-4xl">
            نظام متابعة المشاريع الإنشائية والترميم
          </h1>
          <p className="max-w-md text-sm leading-relaxed text-navy-foreground/80">
            منصة داخلية مخصصة لإدارة شركة مصراتة للدهانات لمتابعة التنفيذ الهندسي، المراحل،
            المخاطر، والالتزامات المالية بنظام الدفع حسب التنفيذ بصلاحيات محكومة على مستوى قاعدة
            البيانات.
          </p>
        </div>
        <div className="flex items-center gap-2 border-t border-sidebar-border pt-5 text-xs text-navy-foreground/70">
          <ShieldCheck className="size-4 text-gold" />
          <span>النظام مقتصر على موظفي الشركة المصرح لهم فقط — لا يُسمح بدخول المقاولين أو الأطراف الخارجية.</span>
        </div>
      </section>

      <section className="flex items-center justify-center bg-background p-6 lg:col-span-7">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="text-xl text-primary">
              {mode === "signin"
                ? "تسجيل الدخول"
                : mode === "signup"
                  ? "تسجيل حساب موظف جديد"
                  : "استعادة كلمة المرور"}
            </CardTitle>
            <CardDescription>
              {mode === "signin"
                ? "أدخل بريدك الوظيفي وكلمة المرور للوصول إلى لوحة المتابعة."
                : mode === "signup"
                  ? "للموظفين المدعوين أو لإعداد حساب الإدارة الأول. لا تُمنح الصلاحيات تلقائياً."
                  : "أدخل بريدك الإلكتروني لإرسال رابط إعادة تعيين كلمة المرور."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {confirmationSent ? (
              <div className="space-y-4 rounded-md border border-gold/40 bg-gold-soft/50 p-4 text-sm">
                <div className="flex items-center gap-2 font-semibold text-primary">
                  <Mail className="size-4 text-gold" />
                  <span>يرجى تأكيد بريدك الإلكتروني</span>
                </div>
                <p className="text-muted-foreground">
                  تم إرسال رابط التفعيل إلى <strong dir="ltr">{email}</strong>. بعد التأكيد يمكنك
                  تسجيل الدخول، وستُطبّق صلاحيتك تلقائياً إذا كانت لديك دعوة مسبقة من الإدارة.
                </p>
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => {
                    setConfirmationSent(false);
                    setMode("signin");
                  }}
                >
                  العودة لتسجيل الدخول
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === "signup" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="full-name">الاسم الكامل</Label>
                    <Input
                      id="full-name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="الاسم الثلاثي"
                      required
                    />
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="email">البريد الإلكتروني</Label>
                  <Input
                    id="email"
                    type="email"
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@almadina.ly"
                    required
                  />
                </div>
                {mode !== "forgot" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="password">كلمة المرور</Label>
                    <Input
                      id="password"
                      type="password"
                      dir="ltr"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                  </div>
                )}
                <Button type="submit" className="w-full gap-2" disabled={busy}>
                  <Lock className="size-4" />
                  <span>
                    {busy
                      ? "جاري التنفيذ..."
                      : mode === "signin"
                        ? "دخول"
                        : mode === "signup"
                          ? "إنشاء الحساب"
                          : "إرسال رابط الاستعادة"}
                  </span>
                </Button>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-muted-foreground">
                  {mode === "signin" ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setMode("signup")}
                        className="text-primary hover:underline"
                      >
                        تسجيل حساب جديد (للمدعوين / الإعداد الأولي)
                      </button>
                      <button
                        type="button"
                        onClick={() => setMode("forgot")}
                        className="hover:text-foreground hover:underline"
                      >
                        نسيت كلمة المرور؟
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setMode("signin")}
                      className="text-primary hover:underline"
                    >
                      العودة إلى تسجيل الدخول
                    </button>
                  )}
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
