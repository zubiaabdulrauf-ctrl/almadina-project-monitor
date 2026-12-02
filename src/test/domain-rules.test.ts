import { describe, expect, it } from "vitest";
import {
  canRoleAccessFinancials,
  canRoleManageFinancials,
  computeMilestoneScheduleVariance,
  formatTargetDate,
} from "@/lib/domain";
import { summarizeFinancialsByCurrency } from "@/lib/financial-calculations";

describe("Pay-as-you-go financial calculations (zero double counting)", () => {
  it("does not double-count payments linked to approved commitments and excludes pending quotes from cumulative spend", () => {
    const summary = summarizeFinancialsByCurrency({
      quotations: [
        { id: "q1", project_id: "p1", amount: 25000, currency: "LYD", status: "pending" },
        { id: "q2", project_id: "p1", amount: 100000, currency: "LYD", status: "accepted_externally" },
      ],
      commitments: [
        {
          id: "c1",
          project_id: "p1",
          amount: 100000,
          invoiced_amount: 60000,
          currency: "LYD",
          status: "partially_paid",
        },
      ],
      payments: [
        { id: "pay1", project_id: "p1", commitment_id: "c1", amount: 40000, currency: "LYD" },
        { id: "pay2", project_id: "p1", commitment_id: null, amount: 15000, currency: "LYD" },
      ],
    });

    expect(summary).toHaveLength(1);
    const lyd = summary[0]!;
    expect(lyd.currency).toBe("LYD");
    expect(lyd.pendingQuotations).toBe(25000);
    expect(lyd.approvedCommitments).toBe(100000);
    expect(lyd.paidTotal).toBe(55000);
    expect(lyd.outstandingCommitments).toBe(60000);
    expect(lyd.invoicedOutstanding).toBe(20000);
    // 55,000 paid + 60,000 outstanding commitment = 115,000 (not 155,000 and not 140,000)
    expect(lyd.cumulativeExpenditure).toBe(115000);
    expect(lyd.forecastToComplete).toBeNull();
  });

  it("keeps currencies strictly separated with LYD first", () => {
    const summary = summarizeFinancialsByCurrency({
      quotations: [{ id: "q1", project_id: "p1", amount: 5000, currency: "EUR", status: "under_review" }],
      commitments: [
        { id: "c1", project_id: "p1", amount: 12000, invoiced_amount: 0, currency: "LYD", status: "active" },
      ],
      payments: [],
    });
    expect(summary.map((s) => s.currency)).toEqual(["LYD", "EUR"]);
    expect(summary[0]?.cumulativeExpenditure).toBe(12000);
    expect(summary[1]?.pendingQuotations).toBe(5000);
    expect(summary[1]?.cumulativeExpenditure).toBe(0);
  });
});

describe("Schedule variance & missing dates", () => {
  it("does not calculate variance when baseline planned_end is missing", () => {
    const res = computeMilestoneScheduleVariance({
      planned_start: null,
      planned_end: null,
      actual_end: null,
      status: "in_progress",
    });
    expect(res.hasBaseline).toBe(false);
    expect(res.varianceDays).toBeNull();
    expect(res.isOverdue).toBe(false);
  });

  it("flags overdue milestone when baseline planned_end has passed", () => {
    const res = computeMilestoneScheduleVariance(
      {
        planned_start: "2026-01-01",
        planned_end: "2026-11-10",
        actual_end: null,
        status: "in_progress",
      },
      "2026-11-22",
    );
    expect(res.hasBaseline).toBe(true);
    expect(res.isOverdue).toBe(true);
    expect(res.varianceDays).toBe(12);
  });

  it("formats unknown target dates as لم يُحدد and month precision without inventing a day", () => {
    expect(formatTargetDate(null, "month")).toBe("لم يُحدد");
    expect(formatTargetDate("2027-07-01", "month")).toBe("يوليو 2027");
  });
});

describe("Role financial access rule", () => {
  it("allows all internal roles to view financials, but restricts financial writes to management and finance", () => {
    expect(canRoleAccessFinancials("management")).toBe(true);
    expect(canRoleAccessFinancials("finance")).toBe(true);
    expect(canRoleAccessFinancials("engineer")).toBe(true);
    expect(canRoleAccessFinancials(null)).toBe(false);

    expect(canRoleManageFinancials("management")).toBe(true);
    expect(canRoleManageFinancials("finance")).toBe(true);
    expect(canRoleManageFinancials("engineer")).toBe(false);
    expect(canRoleManageFinancials(null)).toBe(false);
  });
});