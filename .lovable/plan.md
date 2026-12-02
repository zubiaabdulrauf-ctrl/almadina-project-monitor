# Access model change: assessment and plan

## Decision needed first
Your new rules reverse the ones you set last time. The app now follows the earlier rules: engineers see only their assigned projects and no money information. Your new message says engineers should see all six projects and all financial information. I will not change this until you confirm the new rules replace the old ones. After you confirm, I will update the saved project rule to match.

## Gaps found (current app vs new requirements)
1. **Engineers only see assigned projects.** The engineer dashboard shows only assigned projects. The server queries and database rules (added in the second database change) also limit engineers to assigned projects. New rule: engineers see all projects.
2. **Engineers cannot see financial information.** The database, file storage, server responses and menu all block engineers from it. New rule: management and engineers can view it.
3. **Finance role.** It can already add and edit quotations, commitments and payments. This matches the new rule. Open question: should finance still see all projects and engineering status? I assume yes, read-only.
4. **No approval step for progress.** Engineer updates are saved and shown straight away. New rule: management must approve updates first. The current app has no "pending" or "approved" status.
5. **"Multiple sources" is not defined.** I assume it means an update can come from any engineer (not just the assigned one) and records how it was reported: site visit, phone, report or photo.
6. Already met: internal users only, pay-as-you-go tracking with no budgets, weekly and monthly reports, Arabic right-to-left layout.

## Smallest safe changes (after you confirm)
- One new, additive database change (no data deleted):
  - Engineers can read all projects and their engineering records.
  - Financial reading is allowed for management and engineers. Only finance and management can create or edit financial records. Engineers stay read-only.
  - Progress updates get a status (pending / approved / rejected), who reviewed them, when, and an optional note on where the update came from. Existing updates are marked approved.
  - Only management can approve updates. Pending updates do not change a project's official progress until approved.
  - The author can see their own pending updates.
- Server: remove the "assigned only" checks for engineers. Allow financial reads for engineers. Add "approve" and "reject" actions for management only.
- Screens: the engineer dashboard lists all projects and gains a financial summary. Management gets an approvals list. Updates show a status label.
- Reports include only approved progress.

## Security tests
- Engineer sees all six projects and can open any project.
- Engineer can read financial totals but cannot create or edit a quotation, commitment or payment (blocked by both server and database).
- Finance can create and edit financial records but cannot approve progress.
- An engineer's update saves as pending, and the project's progress stays the same.
- Only management can approve; when an engineer or finance user tries, it is refused.
- A user with no role, or an inactive account, is refused everywhere.
- Tests check the shared access rules. Then a signed-in check against the live database uses test accounts for each role.

## Credits
Your workspace has 5 credits left today: daily credits are full and no bonus credits remain. This does not block work now. This change is moderate in size, so it may need more than one day's credits.

## Technical details
- New migration 0002: replace the project SELECT policies (`can_view_engineering_details`) with an internal-user check. Split `can_access_financials` into `can_read_financials` (management, engineer, finance) and `can_write_financials` (management, finance). Update storage and audit policies to match. Add `review_status`, `reviewed_by`, `reviewed_at`, `source` to `progress_updates`. Add a trigger so engineers cannot set the status themselves. Update `projects.progress_percent` only when an update is approved.
- Update `access-control.ts` (`scopeProjectQuery` / `assertProjectAccess` no longer limit engineers), `reports.functions.ts`, `projects.functions.ts`, `finance.functions.ts`, `EngineerDashboard.tsx`, and `AppShell` navigation.
- Tests go in `src/test/permissions.test.ts`. Update the AGENTS.md authorization rules and the access-rules memory.
