# Architecture & Product Decision Log

| ID          | Date       | Topic                      | Status               | Decision                                                                                                                                    |
| :---------- | :--------- | :------------------------- | :------------------- | :------------------------------------------------------------------------------------------------------------------------------------------ |
| **ADR-001** | 2026-11-26 | Repository Layout          | Confirmed            | Use npm workspaces (`apps/web`, `apps/api`, `packages/shared`, root `prisma/`) and lowercase `/api/v1` API prefix.                          |
| **ADR-002** | 2026-11-26 | Local Toolchain            | Confirmed            | Use `npm` without Docker; support `npm.cmd` on Windows PowerShell where `.ps1` execution is disabled.                                       |
| **ADR-003** | 2026-11-26 | Database & Email (Phase 1) | Pending Confirmation | Use standard `DATABASE_URL` (local Postgres or Supabase), `IEmailProvider` (Resend + dev console outbox), and template-driven custom roles. |
