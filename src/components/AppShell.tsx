import { useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  FileBarChart2,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Wordmark } from "@/components/Wordmark";
import { RoleBadge } from "@/components/StatusBadge";
import { supabase } from "@/integrations/supabase/client";
import { canRoleAccessFinancials, ROLE_LABELS } from "@/lib/domain";
import type { UserContextPayload } from "@/server/auth-context.functions";
import { cn } from "@/lib/utils";

interface NavItem {
  to: "/dashboard" | "/projects" | "/finance" | "/reports" | "/admin/users";
  labelAr: string;
  labelEn: string;
  icon: typeof LayoutDashboard;
}

export function AppShell({
  userCtx,
  children,
}: {
  userCtx: UserContextPayload;
  children: ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const navItems: NavItem[] = [
    {
      to: "/dashboard",
      labelAr:
        userCtx.role === "management"
          ? "اللوحة التنفيذية"
          : userCtx.role === "finance"
            ? "لوحة المتابعة المالية"
            : "لوحة المهندس",
      labelEn: "Dashboard",
      icon: LayoutDashboard,
    },
    {
      to: "/projects",
      labelAr: "سجل المشاريع",
      labelEn: "Projects",
      icon: Building2,
    },
    ...(canRoleAccessFinancials(userCtx.role)
      ? [
          {
            to: "/finance" as const,
            labelAr: "المالية والالتزامات",
            labelEn: "Finance",
            icon: Wallet,
          },
        ]
      : []),
    {
      to: "/reports",
      labelAr: "التقارير الدورية",
      labelEn: "Reports",
      icon: FileBarChart2,
    },
    ...(userCtx.role === "management"
      ? [
          {
            to: "/admin/users" as const,
            labelAr: "المستخدمون والصلاحيات",
            labelEn: "Users & Roles",
            icon: Users,
          },
        ]
      : []),
  ];

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/", replace: true });
  }

  const renderNavLinks = (onSelect?: () => void) => (
    <nav className="flex flex-col gap-1 px-3 py-4" aria-label="التنقل الرئيسي">
      {navItems.map((item) => {
        const Icon = item.icon;
        const isActive =
          location.pathname === item.to ||
          (item.to !== "/dashboard" && location.pathname.startsWith(`${item.to}/`));
        return (
          <Link
            key={item.to}
            to={item.to}
            onClick={onSelect}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors",
              isActive
                ? "bg-sidebar-accent text-sidebar-accent-foreground border-r-2 border-sidebar-primary"
                : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
            )}
          >
            <Icon className="size-4 shrink-0 text-sidebar-primary" />
            <div className="flex flex-1 items-center justify-between gap-2">
              <span>{item.labelAr}</span>
              <span dir="ltr" className="text-[11px] opacity-60">
                {item.labelEn}
              </span>
            </div>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Right-side RTL Sidebar */}
      <aside className="no-print hidden w-68 shrink-0 flex-col bg-sidebar text-sidebar-foreground border-l border-sidebar-border lg:flex">
        <div className="border-b border-sidebar-border px-5 py-5">
          <Wordmark inverted showSubtitle />
        </div>
        <div className="flex-1 overflow-y-auto">{renderNavLinks()}</div>
        <div className="border-t border-sidebar-border p-4">
          <div className="mb-3 rounded-md bg-sidebar-accent/70 px-3 py-2.5">
            <div className="flex items-center gap-1.5 text-xs text-sidebar-primary">
              <ShieldCheck className="size-3.5" />
              <span>{userCtx.role ? ROLE_LABELS[userCtx.role].ar : ""}</span>
            </div>
            <p className="mt-1 truncate text-sm font-medium text-sidebar-foreground">
              {userCtx.fullName}
            </p>
            <p dir="ltr" className="truncate text-right text-[11px] text-sidebar-foreground/65">
              {userCtx.email}
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleSignOut}
            className="w-full justify-start gap-2 text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-foreground"
          >
            <LogOut className="size-4" />
            <span>تسجيل الخروج</span>
          </Button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="relative flex w-72 max-w-[85vw] flex-col bg-sidebar text-sidebar-foreground shadow-xl">
            <div className="flex items-center justify-between border-b border-sidebar-border px-4 py-4">
              <Wordmark inverted showSubtitle />
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setMobileOpen(false)}
                className="text-sidebar-foreground hover:bg-sidebar-accent"
                aria-label="إغلاق القائمة"
              >
                <X className="size-5" />
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {renderNavLinks(() => setMobileOpen(false))}
            </div>
            <div className="border-t border-sidebar-border p-4">
              <p className="truncate text-sm font-medium">{userCtx.fullName}</p>
              <p dir="ltr" className="mb-3 truncate text-right text-xs opacity-70">
                {userCtx.email}
              </p>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleSignOut}
                className="w-full justify-start gap-2 text-sidebar-foreground hover:bg-sidebar-accent"
              >
                <LogOut className="size-4" />
                <span>تسجيل الخروج</span>
              </Button>
            </div>
          </div>
          <div
            className="flex-1 bg-foreground/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-card/95 px-4 backdrop-blur-xs lg:px-6">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="فتح القائمة"
            >
              <Menu className="size-5" />
            </Button>
            <div className="lg:hidden">
              <Wordmark />
            </div>
            <span className="hidden text-xs text-muted-foreground lg:inline">
              نظام داخلي سري — شركة مصراتة للدهانات (المدينة)
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <RoleBadge role={userCtx.role} />
            <span className="hidden text-sm font-medium text-foreground sm:inline">
              {userCtx.fullName}
            </span>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}