import { describe, expect, it } from "vitest";
import {
  assertFinanceWriteAccess,
  assertProgressApprovalAccess,
  assertProjectAccess,
  canApproveProgressUpdate,
  canReadFinancials,
  canSubmitProgressUpdate,
  canViewAllProjects,
  canViewProgressUpdate,
  canWriteFinancials,
  getInitialProgressReviewStatus,
  resolveAccessRole,
  shouldSyncOfficialProjectProgress,
} from "@/lib/access-control";

describe("Role & project visibility access rules", () => {
  it("allows management, finance, and engineers to view all projects and refuses unroled users", () => {
    expect(canViewAllProjects("management")).toBe(true);
    expect(canViewAllProjects("finance")).toBe(true);
    expect(canViewAllProjects("engineer")).toBe(true);
    expect(canViewAllProjects(null)).toBe(false);

    expect(() => assertProjectAccess("engineer")).not.toThrow();
    expect(() => assertProjectAccess("management")).not.toThrow();
    expect(() => assertProjectAccess("finance")).not.toThrow();
    expect(() => assertProjectAccess(null)).toThrow(/Forbidden/);
  });

  it("allows engineers to read financials while blocking financial writes", () => {
    expect(canReadFinancials("management")).toBe(true);
    expect(canReadFinancials("finance")).toBe(true);
    expect(canReadFinancials("engineer")).toBe(true);
    expect(canReadFinancials(null)).toBe(false);

    expect(canWriteFinancials("management")).toBe(true);
    expect(canWriteFinancials("finance")).toBe(true);
    expect(canWriteFinancials("engineer")).toBe(false);
    expect(canWriteFinancials(null)).toBe(false);

    expect(() => assertFinanceWriteAccess("management")).not.toThrow();
    expect(() => assertFinanceWriteAccess("finance")).not.toThrow();
    expect(() => assertFinanceWriteAccess("engineer")).toThrow(/Forbidden/);
    expect(() => assertFinanceWriteAccess(null)).toThrow(/Forbidden/);
  });

  it("resolves role precedence safely and returns null when no role is assigned", () => {
    expect(resolveAccessRole([])).toBeNull();
    expect(resolveAccessRole(["engineer"])).toBe("engineer");
    expect(resolveAccessRole(["finance"])).toBe("finance");
    expect(resolveAccessRole(["engineer", "management"])).toBe("management");
    expect(resolveAccessRole(["engineer", "finance"])).toBe("finance");
  });
});

describe("Central management progress approval workflow rules", () => {
  it("marks engineer progress updates as pending and does not sync official project progress", () => {
    expect(canSubmitProgressUpdate("engineer")).toBe(true);
    expect(canSubmitProgressUpdate("management")).toBe(true);
    expect(canSubmitProgressUpdate("finance")).toBe(false);
    expect(canSubmitProgressUpdate(null)).toBe(false);

    expect(getInitialProgressReviewStatus("engineer")).toBe("pending");
    expect(getInitialProgressReviewStatus("management")).toBe("approved");

    expect(shouldSyncOfficialProjectProgress("engineer", true)).toBe(false);
    expect(shouldSyncOfficialProjectProgress("management", true)).toBe(true);
    expect(shouldSyncOfficialProjectProgress("management", false)).toBe(false);
  });

  it("restricts progress approval exclusively to management", () => {
    expect(canApproveProgressUpdate("management")).toBe(true);
    expect(canApproveProgressUpdate("engineer")).toBe(false);
    expect(canApproveProgressUpdate("finance")).toBe(false);
    expect(canApproveProgressUpdate(null)).toBe(false);

    expect(() => assertProgressApprovalAccess("management")).not.toThrow();
    expect(() => assertProgressApprovalAccess("engineer")).toThrow(/Forbidden/);
    expect(() => assertProgressApprovalAccess("finance")).toThrow(/Forbidden/);
    expect(() => assertProgressApprovalAccess(null)).toThrow(/Forbidden/);
  });

  it("lets authors see their own pending updates while keeping other users' pending updates limited to management", () => {
    const pendingByEngA = { review_status: "pending", created_by: "eng-a" };
    const approvedByEngA = { review_status: "approved", created_by: "eng-a" };

    expect(canViewProgressUpdate("management", "mgr-1", pendingByEngA)).toBe(true);
    expect(canViewProgressUpdate("engineer", "eng-a", pendingByEngA)).toBe(true);
    expect(canViewProgressUpdate("engineer", "eng-b", pendingByEngA)).toBe(false);
    expect(canViewProgressUpdate("finance", "fin-1", pendingByEngA)).toBe(false);

    expect(canViewProgressUpdate("engineer", "eng-b", approvedByEngA)).toBe(true);
    expect(canViewProgressUpdate("finance", "fin-1", approvedByEngA)).toBe(true);
  });
});