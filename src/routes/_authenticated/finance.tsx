import { useMemo, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Info, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CommitmentStatusBadge, QuotationStatusBadge } from "@/components/StatusBadge";
import {
  canRoleAccessFinancials,
  canRoleManageFinancials,
  CURRENCIES,
  formatCurrencyAmount,
  formatDateShort,
  NOT_SET_AR,
  type CurrencyCode,
} from "@/lib/domain";
import { userContextQueryOptions } from "@/routes/_authenticated/route";
import {
  getFinanceDashboard,
  saveCommitment,
  saveForecast,
  savePayment,
  saveQuotation,
} from "@/server/finance.functions";

export const Route = createFileRoute("/_authenticated/finance")({
  head: () => ({
    meta: [
      { title: "اللوحة المالية — المدينة | الدفع حسب التنفيذ" },
      { name: "description", content: "متابعة عروض الأسعار والالتزامات المعتمدة والدفعات بنظام الدفع حسب التنفيذ." },
      { property: "og:title", content: "اللوحة المالية — المدينة" },
      { property: "og:description", content: "متابعة عروض الأسعار والالتزامات المعتمدة والدفعات." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: FinancePage,
});

function FinancePage() {
  const { data: userCtx } = useSuspenseQuery(userContextQueryOptions);
  const allowed = canRoleAccessFinancials(userCtx.role);
  const canManage = canRoleManageFinancials(userCtx.role);
  const [projectFilter, setProjectFilter] = useState("all");
  const [currencyFilter, setCurrencyFilter] = useState("all");
  const queryClient = useQueryClient();

  const financeQuery = useQuery({
    queryKey: ["finance-dashboard", projectFilter],
    queryFn: () =>
      getFinanceDashboard({
        data: projectFilter === "all" ? {} : { projectId: projectFilter },
      }),
    enabled: allowed,
  });

  const runQuote = useServerFn(saveQuotation);
  const runCommit = useServerFn(saveCommitment);
  const runPay = useServerFn(savePayment);
  const runForecast = useServerFn(saveForecast);

  // Form state for Quotation
  const [qProject, setQProject] = useState("");
  const [qSupplier, setQSupplier] = useState("");
  const [qRef, setQRef] = useState("");
  const [qDate, setQDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [qAmt, setQAmt] = useState("");
  const [qCurr, setQCurr] = useState<CurrencyCode>("LYD");

  // Form state for Approved Commitment
  const [cProject, setCProject] = useState("");
  const [cSupplier, setCSupplier] = useState("");
  const [cRef, setCRef] = useState("");
  const [cDate, setCDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [cAmt, setCAmt] = useState("");
  const [cInv, setCInv] = useState("0");
  const [cCurr, setCCurr] = useState<CurrencyCode>("LYD");
  const [cDesc, setCDesc] = useState("");

  // Form state for Payment
  const [pProject, setPProject] = useState("");
  const [pCommit, setPCommit] = useState("");
  const [pSupplier, setPSupplier] = useState("");
  const [pRef, setPRef] = useState("");
  const [pDate, setPDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [pAmt, setPAmt] = useState("");
  const [pCurr, setPCurr] = useState<CurrencyCode>("LYD");

  // Form state for Optional Forecast
  const [fProject, setFProject] = useState("");
  const [fAmt, setFAmt] = useState("");
  const [fCurr, setFCurr] = useState<CurrencyCode>("LYD");
  const [fNotes, setFNotes] = useState("");

  const data = financeQuery.data;
  const projectMap = useMemo(
    () => new Map((data?.projects ?? []).map((p) => [p.id, p])),
    [data?.projects],
  );

  if (!allowed) {
    return (
      <Card className="mx-auto max-w-xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-destructive">
            <ShieldAlert className="size-5" />
            <span>غير مصرح بالوصول إلى البيانات المالية</span>
          </CardTitle>
          <CardDescription>
            الوصول للبيانات والتقارير المالية مقصور حصراً على المستخدمين الداخليين المصرح لهم.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline">
            <Link to="/dashboard">العودة إلى لوحة المتابعة</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["finance-dashboard"] });
    void queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
  };

  const activeProjects = (data?.projects ?? []).filter((p) => !p.is_archived);
  const firstProjectId = activeProjects[0]?.id ?? "";

  async function handleSaveQuote(e: FormEvent) {
    e.preventDefault();
    const amount = Number(qAmt);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("يرجى إدخال مبلغ صحيح أكبر من صفر");
      return;
    }
    try {
      await runQuote({
        data: {
          project_id: qProject || firstProjectId,
          supplier_name: qSupplier,
          reference_number: qRef,
          quotation_date: qDate,
          amount,
          currency: qCurr,
          status: "pending",
        },
      });
      toast.success("تم تسجيل عرض السعر");
      setQSupplier("");
      setQRef("");
      setQAmt("");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر الحفظ");
    }
  }

  async function handleSaveCommitment(e: FormEvent) {
    e.preventDefault();
    const amount = Number(cAmt);
    const invoiced = Number(cInv || 0);
    if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(invoiced) || invoiced < 0) {
      toast.error("يرجى التحقق من المبالغ المدخلة");
      return;
    }
    try {
      await runCommit({
        data: {
          project_id: cProject || firstProjectId,
          supplier_name: cSupplier,
          approval_reference: cRef,
          approval_date: cDate,
          description: cDesc,
          amount,
          invoiced_amount: invoiced,
          currency: cCurr,
          status: "active",
        },
      });
      toast.success("تم تسجيل الالتزام المعتمد");
      setCSupplier("");
      setCRef("");
      setCAmt("");
      setCInv("0");
      setCDesc("");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر الحفظ");
    }
  }

  async function handleSavePayment(e: FormEvent) {
    e.preventDefault();
    const amount = Number(pAmt);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("يرجى إدخال قيمة دفعة صحيحة");
      return;
    }
    try {
      await runPay({
        data: {
          project_id: pProject || firstProjectId,
          commitment_id: pCommit || null,
          supplier_name: pSupplier,
          payment_reference: pRef,
          payment_date: pDate,
          amount,
          currency: pCurr,
        },
      });
      toast.success("تم تسجيل الدفعة المالية");
      setPSupplier("");
      setPRef("");
      setPAmt("");
      setPCommit("");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر الحفظ");
    }
  }

  async function handleSaveForecast(e: FormEvent) {
    e.preventDefault();
    const amount = Number(fAmt);
    if (!Number.isFinite(amount) || amount < 0) {
      toast.error("القيمة التقديرية يجب أن تكون 0 أو أكثر");
      return;
    }
    try {
      await runForecast({
        data: {
          project_id: fProject || firstProjectId,
          estimated_remaining_amount: amount,
          currency: fCurr,
          as_of_date: new Date().toISOString().slice(0, 10),
          notes: fNotes.trim() || null,
        },
      });
      toast.success("تم حفظ التقدير الاختياري للمتبقي");
      setFAmt("");
      setFNotes("");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر الحفظ");
    }
  }

  const visibleSummary = (data?.overallSummary ?? []).filter(
    (s) => currencyFilter === "all" || s.currency === currencyFilter,
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-primary">اللوحة المالية — الدفع حسب التنفيذ</h1>
          <p className="text-sm text-muted-foreground">
            Pay-As-You-Go Financial Ledger — عروض الأسعار، الالتزامات المعتمدة، الدفعات، والفواتير المستحقة
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-card px-2.5 text-sm"
          >
            <option value="all">جميع المشاريع</option>
            {activeProjects.map((p) => (
              <option key={p.id} value={p.id}>{p.name_ar}</option>
            ))}
          </select>
          <select
            value={currencyFilter}
            onChange={(e) => setCurrencyFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-card px-2.5 text-sm"
          >
            <option value="all">كل العملات</option>
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>{c.code} — {c.labelAr}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-gold/40 bg-gold-soft/50 p-3.5 text-xs text-foreground">
        <Info className="mt-0.5 size-4 shrink-0 text-gold" />
        <p>
          <strong>إجراءات الاعتماد الحالية للشركة تبقى دون تغيير:</strong> يسجّل هذا النظام
          الالتزامات والدفعات بعد اعتمادها رسمياً وفق إجراءات الشركة المعتادة فقط، ولا يوجد أي سير
          عمل اعتماد داخلي أو ميزانيات تقديرية مفترضة. الإنفاق التراكمي = إجمالي المدفوع + رصيد
          الالتزامات المعتمدة المتبقية (دون ازدواجية احتساب ودون إدراج عروض الأسعار).
          {!canManage && (
            <span className="mt-1 block font-semibold text-primary">
              وضع العرض للقراءة فقط: يمكنك الاطلاع على كافة البيانات المالية للمشاريع، بينما يقتصر
              تسجيل أو تعديل السجلات المالية على الإدارة العليا وقسم المالية.
            </span>
          )}
        </p>
      </div>

      {visibleSummary.map((row) => (
        <div key={row.currency} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <Card>
            <CardContent className="pt-4">
              <p className="text-xs text-muted-foreground">إجمالي المدفوع ({row.currency})</p>
              <p dir="ltr" className="mt-1 text-right text-lg font-bold text-success tabular-nums-mono">
                {formatCurrencyAmount(row.paidTotal, row.currency)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <p className="text-xs text-muted-foreground">التزامات معتمدة متبقية</p>
              <p dir="ltr" className="mt-1 text-right text-lg font-bold text-primary tabular-nums-mono">
                {formatCurrencyAmount(row.outstandingCommitments, row.currency)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <p className="text-xs text-muted-foreground">فواتير مستحقة غير مسددة</p>
              <p dir="ltr" className="mt-1 text-right text-lg font-bold text-warning tabular-nums-mono">
                {formatCurrencyAmount(row.invoicedOutstanding, row.currency)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <p className="text-xs text-muted-foreground">الإنفاق المسجل التراكمي</p>
              <p dir="ltr" className="mt-1 text-right text-lg font-bold tabular-nums-mono">
                {formatCurrencyAmount(row.cumulativeExpenditure, row.currency)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <p className="text-xs text-muted-foreground">عروض أسعار قيد الدراسة</p>
              <p dir="ltr" className="mt-1 text-right text-lg font-semibold text-gold-foreground tabular-nums-mono">
                {formatCurrencyAmount(row.pendingQuotations, row.currency)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <p className="text-xs text-muted-foreground">تقدير اختياري للمتبقي</p>
              <p dir="ltr" className="mt-1 text-right text-lg font-medium text-muted-foreground tabular-nums-mono">
                {row.forecastToComplete !== null
                  ? formatCurrencyAmount(row.forecastToComplete, row.currency)
                  : NOT_SET_AR}
              </p>
            </CardContent>
          </Card>
        </div>
      ))}

      <Tabs defaultValue="ledger" dir="rtl" className="space-y-4">
        <TabsList className="flex h-auto flex-wrap justify-start gap-1">
          <TabsTrigger value="ledger">ملخص المشاريع</TabsTrigger>
          <TabsTrigger value="commitments">الالتزامات المعتمدة ({data?.commitments.length ?? 0})</TabsTrigger>
          <TabsTrigger value="payments">الدفعات ({data?.payments.length ?? 0})</TabsTrigger>
          <TabsTrigger value="quotations">عروض الأسعار ({data?.quotations.length ?? 0})</TabsTrigger>
          <TabsTrigger value="forecasts">التقديرات الاختيارية ({data?.forecasts.length ?? 0})</TabsTrigger>
        </TabsList>

        <TabsContent value="ledger">
          <Card>
            <CardContent className="overflow-x-auto pt-4">
              <table className="w-full min-w-[760px] text-right text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="py-2">المشروع</th>
                    <th className="py-2">العملة</th>
                    <th className="py-2">المدفوع</th>
                    <th className="py-2">التزامات متبقية</th>
                    <th className="py-2">الإنفاق التراكمي</th>
                    <th className="py-2">عروض أسعار معلقة</th>
                    <th className="py-2">تقدير المتبقي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(data?.projectSummaries ?? [])
                    .filter((ps) => !ps.project.is_archived)
                    .flatMap((ps) =>
                      ps.byCurrency.map((c) => (
                        <tr key={`${ps.project.id}-${c.currency}`}>
                          <td className="py-2.5 font-medium text-primary">{ps.project.name_ar}</td>
                          <td className="py-2.5 font-mono text-xs">{c.currency}</td>
                          <td dir="ltr" className="py-2.5 text-right tabular-nums-mono text-success">
                            {formatCurrencyAmount(c.paidTotal, c.currency)}
                          </td>
                          <td dir="ltr" className="py-2.5 text-right tabular-nums-mono">
                            {formatCurrencyAmount(c.outstandingCommitments, c.currency)}
                          </td>
                          <td dir="ltr" className="py-2.5 text-right font-semibold tabular-nums-mono">
                            {formatCurrencyAmount(c.cumulativeExpenditure, c.currency)}
                          </td>
                          <td dir="ltr" className="py-2.5 text-right tabular-nums-mono text-gold-foreground">
                            {formatCurrencyAmount(c.pendingQuotations, c.currency)}
                          </td>
                          <td dir="ltr" className="py-2.5 text-right tabular-nums-mono text-muted-foreground">
                            {c.forecastToComplete !== null
                              ? formatCurrencyAmount(c.forecastToComplete, c.currency)
                              : NOT_SET_AR}
                          </td>
                        </tr>
                      )),
                    )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="commitments" className="space-y-4">
          {canManage && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">تسجيل التزام مالي / أمر شراء معتمد</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveCommitment} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <select value={cProject || firstProjectId} onChange={(e) => setCProject(e.target.value)} className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                    {activeProjects.map((p) => <option key={p.id} value={p.id}>{p.name_ar}</option>)}
                  </select>
                  <Input placeholder="المورد *" value={cSupplier} onChange={(e) => setCSupplier(e.target.value)} required />
                  <Input placeholder="مرجع الاعتماد / أمر الشراء *" dir="ltr" value={cRef} onChange={(e) => setCRef(e.target.value)} required />
                  <Input type="date" dir="ltr" value={cDate} onChange={(e) => setCDate(e.target.value)} required />
                  <Input type="number" step="0.01" min="0.01" dir="ltr" placeholder="القيمة المعتمدة *" value={cAmt} onChange={(e) => setCAmt(e.target.value)} required />
                  <Input type="number" step="0.01" min="0" dir="ltr" placeholder="القيمة المفوترة (اختياري)" value={cInv} onChange={(e) => setCInv(e.target.value)} />
                  <select value={cCurr} onChange={(e) => setCCurr(e.target.value as CurrencyCode)} className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                    {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
                  </select>
                  <Input placeholder="الوصف *" value={cDesc} onChange={(e) => setCDesc(e.target.value)} required />
                  <Button type="submit" size="sm" className="lg:col-span-4 justify-self-start">تسجيل الالتزام</Button>
                </form>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardContent className="overflow-x-auto pt-4">
              <table className="w-full min-w-[700px] text-right text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="py-2">المشروع</th>
                    <th className="py-2">المورد</th>
                    <th className="py-2">مرجع الاعتماد</th>
                    <th className="py-2">التاريخ</th>
                    <th className="py-2">المبلغ</th>
                    <th className="py-2">المتبقي</th>
                    <th className="py-2">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(data?.commitments ?? []).map((c) => {
                    const bal = data?.commitmentBalances[c.id];
                    return (
                      <tr key={c.id}>
                        <td className="py-2.5">{projectMap.get(c.project_id)?.name_ar}</td>
                        <td className="py-2.5 font-medium">{c.supplier_name}</td>
                        <td dir="ltr" className="py-2.5 text-right font-mono text-xs">{c.approval_reference}</td>
                        <td className="py-2.5 text-xs">{formatDateShort(c.approval_date)}</td>
                        <td dir="ltr" className="py-2.5 text-right tabular-nums-mono">{formatCurrencyAmount(Number(c.amount), c.currency)}</td>
                        <td dir="ltr" className="py-2.5 text-right tabular-nums-mono">{formatCurrencyAmount(bal?.outstanding ?? Number(c.amount), c.currency)}</td>
                        <td className="py-2.5"><CommitmentStatusBadge status={c.status} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="payments" className="space-y-4">
          {canManage && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">تسجيل دفعة مالية (مع منع تكرار رقم المرجع)</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSavePayment} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <select value={pProject || firstProjectId} onChange={(e) => setPProject(e.target.value)} className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                    {activeProjects.map((p) => <option key={p.id} value={p.id}>{p.name_ar}</option>)}
                  </select>
                  <select value={pCommit} onChange={(e) => setPCommit(e.target.value)} className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                    <option value="">دفعة مباشرة (بدون التزام مرتبط)</option>
                    {(data?.commitments ?? []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.approval_reference} — {c.supplier_name} ({c.currency})
                      </option>
                    ))}
                  </select>
                  <Input placeholder="المورد *" value={pSupplier} onChange={(e) => setPSupplier(e.target.value)} required />
                  <Input placeholder="مرجع الدفعة الفريد *" dir="ltr" value={pRef} onChange={(e) => setPRef(e.target.value)} required />
                  <Input type="date" dir="ltr" value={pDate} onChange={(e) => setPDate(e.target.value)} required />
                  <Input type="number" step="0.01" min="0.01" dir="ltr" placeholder="المبلغ *" value={pAmt} onChange={(e) => setPAmt(e.target.value)} required />
                  <select value={pCurr} onChange={(e) => setPCurr(e.target.value as CurrencyCode)} className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                    {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
                  </select>
                  <Button type="submit" size="sm">تسجيل الدفعة</Button>
                </form>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardContent className="overflow-x-auto pt-4">
              <table className="w-full min-w-[650px] text-right text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="py-2">المشروع</th>
                    <th className="py-2">المورد</th>
                    <th className="py-2">مرجع الدفعة</th>
                    <th className="py-2">التاريخ</th>
                    <th className="py-2">المبلغ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(data?.payments ?? []).map((pay) => (
                    <tr key={pay.id}>
                      <td className="py-2.5">{projectMap.get(pay.project_id)?.name_ar}</td>
                      <td className="py-2.5 font-medium">{pay.supplier_name}</td>
                      <td dir="ltr" className="py-2.5 text-right font-mono text-xs">{pay.payment_reference}</td>
                      <td className="py-2.5 text-xs">{formatDateShort(pay.payment_date)}</td>
                      <td dir="ltr" className="py-2.5 text-right font-semibold text-success tabular-nums-mono">
                        {formatCurrencyAmount(Number(pay.amount), pay.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="quotations" className="space-y-4">
          {canManage && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">تسجيل عرض سعر مورد</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveQuote} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <select value={qProject || firstProjectId} onChange={(e) => setQProject(e.target.value)} className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                    {activeProjects.map((p) => <option key={p.id} value={p.id}>{p.name_ar}</option>)}
                  </select>
                  <Input placeholder="المورد (مثال: المحيط / النجمة) *" value={qSupplier} onChange={(e) => setQSupplier(e.target.value)} required />
                  <Input placeholder="رقم العرض *" dir="ltr" value={qRef} onChange={(e) => setQRef(e.target.value)} required />
                  <Input type="date" dir="ltr" value={qDate} onChange={(e) => setQDate(e.target.value)} required />
                  <Input type="number" step="0.01" min="0.01" dir="ltr" placeholder="القيمة *" value={qAmt} onChange={(e) => setQAmt(e.target.value)} required />
                  <select value={qCurr} onChange={(e) => setQCurr(e.target.value as CurrencyCode)} className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                    {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
                  </select>
                  <Button type="submit" size="sm">حفظ عرض السعر</Button>
                </form>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardContent className="overflow-x-auto pt-4">
              <table className="w-full min-w-[650px] text-right text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="py-2">المشروع</th>
                    <th className="py-2">المورد</th>
                    <th className="py-2">المرجع</th>
                    <th className="py-2">التاريخ</th>
                    <th className="py-2">القيمة</th>
                    <th className="py-2">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(data?.quotations ?? []).map((q) => (
                    <tr key={q.id}>
                      <td className="py-2.5">{projectMap.get(q.project_id)?.name_ar}</td>
                      <td className="py-2.5 font-medium">{q.supplier_name}</td>
                      <td dir="ltr" className="py-2.5 text-right font-mono text-xs">{q.reference_number}</td>
                      <td className="py-2.5 text-xs">{formatDateShort(q.quotation_date)}</td>
                      <td dir="ltr" className="py-2.5 text-right tabular-nums-mono">{formatCurrencyAmount(Number(q.amount), q.currency)}</td>
                      <td className="py-2.5"><QuotationStatusBadge status={q.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="forecasts" className="space-y-4">
          {canManage && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">تسجيل تقدير اختياري للمتبقي حتى الإنجاز (Forecast-to-Complete)</CardTitle>
                <CardDescription>تقدير استرشادي فقط ولا يُعد ميزانية معتمدة.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveForecast} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <select value={fProject || firstProjectId} onChange={(e) => setFProject(e.target.value)} className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                    {activeProjects.map((p) => <option key={p.id} value={p.id}>{p.name_ar}</option>)}
                  </select>
                  <Input type="number" step="0.01" min="0" dir="ltr" placeholder="القيمة التقديرية للمتبقي" value={fAmt} onChange={(e) => setFAmt(e.target.value)} required />
                  <select value={fCurr} onChange={(e) => setFCurr(e.target.value as CurrencyCode)} className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                    {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
                  </select>
                  <div className="flex gap-2">
                    <Input placeholder="ملاحظات" value={fNotes} onChange={(e) => setFNotes(e.target.value)} />
                    <Button type="submit" size="sm">حفظ</Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardContent className="overflow-x-auto pt-4">
              <table className="w-full min-w-[600px] text-right text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="py-2">المشروع</th>
                    <th className="py-2">التاريخ</th>
                    <th className="py-2">التقدير المتبقي</th>
                    <th className="py-2">ملاحظات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(data?.forecasts ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-muted-foreground">
                        لا توجد تقديرات مسجلة بعد.
                      </td>
                    </tr>
                  ) : (
                    (data?.forecasts ?? []).map((f) => (
                      <tr key={f.id}>
                        <td className="py-2.5">{projectMap.get(f.project_id)?.name_ar}</td>
                        <td className="py-2.5 text-xs">{formatDateShort(f.as_of_date)}</td>
                        <td dir="ltr" className="py-2.5 text-right tabular-nums-mono">
                          {formatCurrencyAmount(Number(f.estimated_remaining_amount), f.currency)}
                        </td>
                        <td className="py-2.5 text-xs text-muted-foreground">{f.notes || "—"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}