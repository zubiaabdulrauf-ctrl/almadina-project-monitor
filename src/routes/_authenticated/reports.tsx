import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Download, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ProjectStatusBadge } from "@/components/StatusBadge";
import {
  downloadCsvWithBom,
  formatCurrencyAmount,
  formatDateShort,
  formatTargetDate,
  NOT_SET_AR,
} from "@/lib/domain";
import { generatePeriodReport } from "@/server/reports.functions";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({
    meta: [
      { title: "التقارير الدورية — المدينة | متابعة المشاريع الإنشائية" },
      { name: "description", content: "تقارير أسبوعية وشهرية قابلة للطباعة والتصدير بصيغة CSV." },
      { property: "og:title", content: "التقارير الدورية — المدينة" },
      { property: "og:description", content: "تقارير أسبوعية وشهرية لمشاريع شركة مصراتة للدهانات." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ReportsPage,
});

function shiftDays(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function ReportsPage() {
  const [fromDate, setFromDate] = useState(() => shiftDays(-30));
  const [toDate, setToDate] = useState(() => shiftDays(0));

  const reportQuery = useQuery({
    queryKey: ["period-report", fromDate, toDate],
    queryFn: () => generatePeriodReport({ data: { fromDate, toDate } }),
  });

  const data = reportQuery.data;

  function handleExportCsv() {
    if (!data) return;
    const headers = [
      "الرمز",
      "المشروع",
      "الموقع",
      "المهندس المسؤول",
      "تاريخ الإنجاز المستهدف",
      "الحالة",
      "نسبة الإنجاز %",
      "الأنشطة الحالية",
    ];
    const rows = data.projects.map((p) => [
      p.code ?? "",
      p.name_ar,
      p.location ?? NOT_SET_AR,
      p.responsible_engineer_name ?? NOT_SET_AR,
      formatTargetDate(p.target_completion_date, p.target_completion_precision),
      p.status,
      p.progress_percent ?? NOT_SET_AR,
      p.current_activities ?? "",
    ]);
    downloadCsvWithBom(`almadina-report-${fromDate}-to-${toDate}.csv`, headers, rows);
  }

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-primary">التقارير الأسبوعية والشهرية</h1>
          <p className="text-sm text-muted-foreground">
            Weekly & Monthly Reporting — تصدير CSV ونسخة قابلة للطباعة / PDF
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => { setFromDate(shiftDays(-7)); setToDate(shiftDays(0)); }}>
            آخر 7 أيام
          </Button>
          <Button variant="outline" size="sm" onClick={() => { setFromDate(shiftDays(-30)); setToDate(shiftDays(0)); }}>
            آخر 30 يوماً
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportCsv} disabled={!data} className="gap-1.5">
            <Download className="size-4" />
            <span>تصدير CSV</span>
          </Button>
          <Button size="sm" onClick={() => window.print()} className="gap-1.5">
            <Printer className="size-4" />
            <span>طباعة / PDF</span>
          </Button>
        </div>
      </div>

      <Card className="no-print">
        <CardContent className="flex flex-wrap items-end gap-4 pt-4">
          <div className="space-y-1">
            <Label htmlFor="r-from">من تاريخ</Label>
            <Input id="r-from" type="date" dir="ltr" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="r-to">إلى تاريخ</Label>
            <Input id="r-to" type="date" dir="ltr" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      {data && (
        <div className="space-y-5">
          <div className="border-b border-border pb-3">
            <h2 className="text-lg font-bold text-primary">
              تقرير متابعة المشاريع — شركة مصراتة للدهانات (المدينة)
            </h2>
            <p className="text-xs text-muted-foreground">
              الفترة: {formatDateShort(data.fromDate)} إلى {formatDateShort(data.toDate)}
            </p>
          </div>

          <Card className="print-break-inside-avoid">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">ملخص المشاريع ({data.projects.length})</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-right text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="py-2">المشروع</th>
                    <th className="py-2">الموقع</th>
                    <th className="py-2">المهندس</th>
                    <th className="py-2">الإنجاز المستهدف</th>
                    <th className="py-2">الحالة</th>
                    <th className="py-2">الإنجاز</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.projects.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2 font-medium">{p.name_ar}</td>
                      <td className="py-2">{p.location || NOT_SET_AR}</td>
                      <td className="py-2">{p.responsible_engineer_name || NOT_SET_AR}</td>
                      <td className="py-2">{formatTargetDate(p.target_completion_date, p.target_completion_precision)}</td>
                      <td className="py-2"><ProjectStatusBadge status={p.status} /></td>
                      <td className="py-2 tabular-nums-mono">{p.progress_percent !== null ? `${p.progress_percent}%` : NOT_SET_AR}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <Card className="print-break-inside-avoid">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">التحديثات المسجلة خلال الفترة ({data.updates.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {data.updates.length === 0 ? (
                <p className="text-muted-foreground">لا توجد تحديثات خلال الفترة المحددة.</p>
              ) : (
                data.updates.map((u) => (
                  <div key={u.id} className="border-b border-border pb-2 last:border-0">
                    <p className="text-xs text-muted-foreground">
                      {formatDateShort(u.update_date)} • {u.created_by_name}
                    </p>
                    <p>{u.description}</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {data.financialPeriod && (
            <Card className="print-break-inside-avoid border-gold/40">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">الملخص المالي للفترة (خاص بالإدارة والمالية)</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {data.financialPeriod.overall.map((row) => (
                  <div key={row.currency} className="grid gap-3 rounded border border-border p-3 sm:grid-cols-4">
                    <div>
                      <p className="text-xs text-muted-foreground">المدفوع الإجمالي</p>
                      <p dir="ltr" className="text-right font-bold tabular-nums-mono">{formatCurrencyAmount(row.paidTotal, row.currency)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">التزامات متبقية</p>
                      <p dir="ltr" className="text-right font-bold tabular-nums-mono">{formatCurrencyAmount(row.outstandingCommitments, row.currency)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">الإنفاق المسجل التراكمي</p>
                      <p dir="ltr" className="text-right font-bold tabular-nums-mono">{formatCurrencyAmount(row.cumulativeExpenditure, row.currency)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">عروض أسعار معلقة</p>
                      <p dir="ltr" className="text-right font-semibold tabular-nums-mono">{formatCurrencyAmount(row.pendingQuotations, row.currency)}</p>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}