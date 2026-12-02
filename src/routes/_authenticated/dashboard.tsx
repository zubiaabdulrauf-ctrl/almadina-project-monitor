import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { getDashboardOverview } from "@/server/projects.functions";
import { ExecutiveDashboard } from "@/components/ExecutiveDashboard";
import { EngineerDashboard } from "@/components/EngineerDashboard";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrencyAmount, NOT_SET_AR } from "@/lib/domain";
import { ProjectStatusBadge } from "@/components/StatusBadge";

const dashboardQueryOptions = queryOptions({
  queryKey: ["dashboard-overview"],
  queryFn: () => getDashboardOverview(),
});

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "لوحة المتابعة — المدينة | متابعة المشاريع الإنشائية" },
      { name: "description", content: "لوحة المتابعة الرئيسية لمشاريع شركة مصراتة للدهانات." },
      { property: "og:title", content: "لوحة المتابعة — المدينة" },
      { property: "og:description", content: "لوحة المتابعة الرئيسية لمشاريع شركة مصراتة للدهانات." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(dashboardQueryOptions),
  component: DashboardPage,
});

function DashboardPage() {
  const { data } = useSuspenseQuery(dashboardQueryOptions);
  const queryClient = useQueryClient();

  if (data.role === "management") {
    return (
      <ExecutiveDashboard
        data={data}
        onRefresh={() => void queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] })}
      />
    );
  }

  if (data.role === "engineer") {
    return (
      <EngineerDashboard
        data={data}
        onRefresh={() => void queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] })}
      />
    );
  }

  const activeProjects = data.projects.filter((p) => !p.is_archived);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-primary">لوحة المتابعة المالية</h1>
          <p className="text-sm text-muted-foreground">
            Finance Overview — متابعة الالتزامات والدفعات وحالة المشاريع الهندسية
          </p>
        </div>
        <Button asChild size="sm">
          <Link to="/finance">إدارة السجل المالي والدفعات</Link>
        </Button>
      </div>

      {data.financialSummary && (
        <div className="space-y-3">
          {data.financialSummary.map((row) => (
            <Card key={row.currency}>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">ملخص العملة ({row.currency})</CardTitle>
                <CardDescription>الدفع حسب التنفيذ — دون ازدواجية احتساب</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div>
                  <p className="text-xs text-muted-foreground">إجمالي المدفوع</p>
                  <p dir="ltr" className="mt-1 text-right font-bold text-success tabular-nums-mono">
                    {formatCurrencyAmount(row.paidTotal, row.currency)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">التزامات متبقية</p>
                  <p dir="ltr" className="mt-1 text-right font-bold text-primary tabular-nums-mono">
                    {formatCurrencyAmount(row.outstandingCommitments, row.currency)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">فواتير مستحقة</p>
                  <p dir="ltr" className="mt-1 text-right font-semibold text-warning tabular-nums-mono">
                    {formatCurrencyAmount(row.invoicedOutstanding, row.currency)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">عروض أسعار قيد الدراسة</p>
                  <p dir="ltr" className="mt-1 text-right font-semibold text-gold-foreground tabular-nums-mono">
                    {formatCurrencyAmount(row.pendingQuotations, row.currency)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">الإنفاق المسجل التراكمي</p>
                  <p dir="ltr" className="mt-1 text-right font-bold tabular-nums-mono">
                    {formatCurrencyAmount(row.cumulativeExpenditure, row.currency)}
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">ملخص حالة المشاريع ({activeProjects.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {activeProjects.map((p) => (
            <Link
              key={p.id}
              to="/projects/$projectId"
              params={{ projectId: p.id }}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3 text-sm hover:bg-muted/40"
            >
              <div>
                <p className="font-semibold text-primary">{p.name_ar}</p>
                <p className="text-xs text-muted-foreground">
                  {p.location || NOT_SET_AR} • {p.responsible_engineer_name || NOT_SET_AR}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs tabular-nums-mono">
                  {p.progress_percent !== null ? `${p.progress_percent}%` : NOT_SET_AR}
                </span>
                <ProjectStatusBadge status={p.status} />
              </div>
            </Link>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}