export interface QuotationInput {
  id: string;
  project_id: string;
  amount: number | string;
  currency: string;
  status: string;
}

export interface CommitmentInput {
  id: string;
  project_id: string;
  amount: number | string;
  invoiced_amount: number | string;
  currency: string;
  status: string;
}

export interface PaymentInput {
  id: string;
  project_id: string;
  commitment_id: string | null;
  amount: number | string;
  currency: string;
}

export interface ForecastInput {
  id: string;
  project_id: string;
  estimated_remaining_amount: number | string;
  currency: string;
  as_of_date: string;
  created_at: string;
}

export interface CurrencyFinancialSummary {
  currency: string;
  pendingQuotations: number;
  approvedCommitments: number;
  paidTotal: number;
  outstandingCommitments: number;
  invoicedOutstanding: number;
  /**
   * Cumulative Recorded Expenditure = paidTotal + outstandingCommitments.
   * Strictly avoids double counting:
   * - Linked payments reduce outstandingCommitments instead of stacking on commitments.
   * - Direct unlinked payments are included in paidTotal.
   * - Pending quotations are NEVER added to cumulative expenditure.
   */
  cumulativeExpenditure: number;
  forecastToComplete: number | null;
}

function toNum(v: number | string | null | undefined): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function calculateCommitmentBalances(
  commitments: CommitmentInput[],
  payments: PaymentInput[],
): Map<string, { paid: number; outstanding: number; invoicedOutstanding: number }> {
  const paidByCommitment = new Map<string, number>();
  for (const p of payments) {
    if (!p.commitment_id) continue;
    paidByCommitment.set(
      p.commitment_id,
      round2((paidByCommitment.get(p.commitment_id) ?? 0) + toNum(p.amount)),
    );
  }

  const result = new Map<string, { paid: number; outstanding: number; invoicedOutstanding: number }>();
  for (const c of commitments) {
    const paid = paidByCommitment.get(c.id) ?? 0;
    if (c.status === "cancelled") {
      result.set(c.id, { paid, outstanding: 0, invoicedOutstanding: 0 });
      continue;
    }
    const amt = toNum(c.amount);
    const inv = toNum(c.invoiced_amount);
    result.set(c.id, {
      paid: round2(paid),
      outstanding: round2(Math.max(0, amt - paid)),
      invoicedOutstanding: round2(Math.max(0, inv - paid)),
    });
  }
  return result;
}

export function summarizeFinancialsByCurrency(params: {
  quotations: QuotationInput[];
  commitments: CommitmentInput[];
  payments: PaymentInput[];
  forecasts?: ForecastInput[];
}): CurrencyFinancialSummary[] {
  const { quotations, commitments, payments, forecasts = [] } = params;
  const currencies = new Set<string>();

  for (const q of quotations) currencies.add(q.currency);
  for (const c of commitments) currencies.add(c.currency);
  for (const p of payments) currencies.add(p.currency);
  for (const f of forecasts) currencies.add(f.currency);

  if (currencies.size === 0) {
    return [
      {
        currency: "LYD",
        pendingQuotations: 0,
        approvedCommitments: 0,
        paidTotal: 0,
        outstandingCommitments: 0,
        invoicedOutstanding: 0,
        cumulativeExpenditure: 0,
        forecastToComplete: null,
      },
    ];
  }

  const commitmentBalances = calculateCommitmentBalances(commitments, payments);

  // Latest forecast per (project_id, currency)
  const latestForecastByProjectCurrency = new Map<string, ForecastInput>();
  for (const f of forecasts) {
    const key = `${f.project_id}::${f.currency}`;
    const prev = latestForecastByProjectCurrency.get(key);
    if (!prev || f.as_of_date > prev.as_of_date || (f.as_of_date === prev.as_of_date && f.created_at > prev.created_at)) {
      latestForecastByProjectCurrency.set(key, f);
    }
  }

  const orderedCurrencies = Array.from(currencies).sort((a, b) => {
    if (a === "LYD") return -1;
    if (b === "LYD") return 1;
    return a.localeCompare(b);
  });

  return orderedCurrencies.map((currency) => {
    let pendingQuotations = 0;
    for (const q of quotations) {
      if (q.currency === currency && (q.status === "pending" || q.status === "under_review")) {
        pendingQuotations += toNum(q.amount);
      }
    }

    let approvedCommitments = 0;
    let outstandingCommitments = 0;
    let invoicedOutstanding = 0;
    for (const c of commitments) {
      if (c.currency !== currency || c.status === "cancelled") continue;
      approvedCommitments += toNum(c.amount);
      const bal = commitmentBalances.get(c.id);
      if (bal) {
        outstandingCommitments += bal.outstanding;
        invoicedOutstanding += bal.invoicedOutstanding;
      }
    }

    let paidTotal = 0;
    for (const p of payments) {
      if (p.currency === currency) {
        paidTotal += toNum(p.amount);
      }
    }

    let forecastSum = 0;
    let hasForecast = false;
    for (const f of latestForecastByProjectCurrency.values()) {
      if (f.currency === currency) {
        forecastSum += toNum(f.estimated_remaining_amount);
        hasForecast = true;
      }
    }

    const roundedPaid = round2(paidTotal);
    const roundedOutstanding = round2(outstandingCommitments);

    return {
      currency,
      pendingQuotations: round2(pendingQuotations),
      approvedCommitments: round2(approvedCommitments),
      paidTotal: roundedPaid,
      outstandingCommitments: roundedOutstanding,
      invoicedOutstanding: round2(invoicedOutstanding),
      cumulativeExpenditure: round2(roundedPaid + roundedOutstanding),
      forecastToComplete: hasForecast ? round2(forecastSum) : null,
    };
  });
}