# Almadina Project Monitor

Build a private internal web application named "Almadina Construction Project Monitor" for Almadina Misurata Paints / شركة مصراتة للدهانات in Libya. This is a real project monitoring system, not a static mockup. Use Lovable's default full-stack TypeScript stack and provision a persistent database if needed. Do not publish it publicly.

PRODUCT GOAL
A secure internal system for management to monitor 5–10 construction and renovation projects, with engineering progress updates, restricted financial tracking, audit history, and weekly/monthly reporting. Contractors and external parties must have no access.

LANGUAGE & DESIGN
Arabic-first interface with correct RTL layout and professional Arabic typography; allow English labels where useful. Modern, clean corporate design appropriate for an industrial company. Responsive for desktop and mobile. Use a restrained navy/blue, white, and muted gold palette. Avoid fake company logos; use a simple text wordmark "المدينة | Almadina" until a real logo is supplied. Make all navigation, forms, tables, filters, and dashboard cards functional.

SECURITY & ROLES
Implement authenticated sign-in and server/database-enforced role-based access (not merely hidden UI):
1) Management: view all projects, all engineering updates, all financial records, dashboards and reports; manage projects and users.
2) Finance: view all projects and engineering status; create/edit financial commitments and payments; view financial dashboard and reports. No need to edit engineering progress.
3) Engineer: view assigned projects and overall non-financial project information; create/update physical progress, milestones, issues, comments and site photos only for assigned projects. Must not access financial amounts, financial records, financial reports, or financial dashboard through UI or direct data/API queries.
No contractor/external accounts. Provide an admin/user management area for management to assign roles and projects. Do not create fake real user accounts or passwords. Start with a secure setup flow for the first management administrator and document how to invite additional users.

PROJECT REGISTER — seed these six projects, keeping unknown values blank rather than inventing:
- شركة المدائن — location: طريق الحامية — target completion: July 2027.
- شركة الإسمنتيات — location: طريق الحامية — target completion: January 2028.
- عمارة اقزير — location: مزدوج اقزير — target completion: May 2027 — responsible engineer: م. محمود حامد — current activities: gypsum board installation and ceramic installation.
- المطعم — location: المقر الرئيسي — target completion: February 2027 — responsible engineer: م. عبدالحميد شرفي (main engineer) — current status: painting in progress. Next stages: equipment fitting/installation, ordering restaurant furniture, internal decoration of VIP room. Kitchen equipment tenders awaited from المحيط and النجمة.
- البنية التحتية — location: المقر الرئيسي — target completion: unknown — responsible engineer: م. عبدالحميد شرفي.
- عمارة العمال — location: المقر الرئيسي — target completion: unknown — responsible engineer: م. عبدالحميد شرفي — renovation project, not a new build; work has not started.
The current monitoring allocation is م. محمود حامد for عمارة اقزير and م. عبدالحميد شرفي for the other five projects. Allow management to change assignments.

FINANCIAL MODEL — PAY AS YOU GO
No overall project budgets have been set. Do not invent budgets or display misleading budget utilization percentages. Support pay-as-you-go tracking:
- supplier quotations (supplier, reference, date, amount, currency, status, notes, attachment)
- approved commitments / purchase orders (amount, supplier, approval reference/date, description, project, status)
- payments (amount, date, payment reference, supplier, linked commitment/invoice where relevant, attachment)
- outstanding invoices/commitments and forecast-to-complete as optional estimates.
Show paid total, outstanding approved commitments, pending quotations and cumulative recorded expenditure by project. Clearly distinguish quoted, approved/committed, invoiced/outstanding and paid amounts; avoid double counting. Use LYD as default currency but allow currency selection. Existing company approval procedures remain unchanged: this app records expenditure only after it has been approved through the existing process; do not add a new approval workflow or imply the app approves spending.
Only Management and Finance can access any financial data. Engineers must not be able to see even financial totals.

ENGINEERING / PROJECT MONITORING
For each project provide:
- project overview, description, location, responsible engineer, target completion date, status
- milestones/work packages with planned start/end, actual start/end, owner, status and completion percentage
- progress updates with date, percentage, description, next planned activity, blockers/delays and reason
- site photos and document attachments attached to updates/milestones
- issues/risks register with severity, owner, due date, resolution status
- project activity/audit log showing who changed what and when.
Keep progress percentage meaningful and editable by authorized engineers and management. Support weekly updates and monthly reporting. Show planned vs actual milestones where data exists; do not calculate a schedule variance if dates are missing. Clearly flag missing baseline dates and unknown completion dates rather than inventing them.

DASHBOARDS & REPORTING
Create three distinct views:
- Executive dashboard (Management): all-project status, progress, upcoming milestones, overdue milestones, delayed projects, recent updates, issues requiring decisions, and financial snapshot.
- Engineering dashboard (Engineers): only assigned projects, milestones, progress update form, site photo uploads, open issues and next activities; no financial data or links.
- Finance dashboard (Management and Finance): paid amounts, approved commitments, outstanding invoices, pending quotations, project-by-project financial ledger and filters.
Provide project detail pages and filters by status, engineer, location, and target date. Reports should support weekly and monthly date ranges and export to CSV or printable PDF if feasible.

IMPORTANT BEHAVIOUR
- Make it expandable: management can add, archive and edit projects without rebuilding the app.
- Seed the six projects above as initial data.
- Use realistic empty states and mark missing data as "لم يُحدد" / "Not set".
- Record audit events for important changes.
- Validate amounts and dates, prevent duplicate payment references where possible, and clearly show timestamps.
- Do not invent actual progress percentages, costs, budgets, milestones dates, supplier quote values, user identities, or company branding.
- Build the working first version now, including database schema, authentication, role-based permissions, seed data, navigation, dashboards, project pages, forms, and responsive RTL UI.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/d64b60b3-5919-4905-ad13-a43db9fb2c9f).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
