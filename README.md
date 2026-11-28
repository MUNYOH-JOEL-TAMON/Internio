# Internio

**Unified Workforce and Internship Management Platform**

Internio is a multi-tenant modular monolith SaaS platform for managing interns, employees, branches, attendance/geofencing, leave, performance, and configurable module subscriptions from one unified workspace.

## Architecture Overview

- **Frontend (`apps/web`):** React, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form, Zod, Recharts, Lucide React.
- **Backend (`apps/api`):** Node.js, Express, TypeScript, Prisma ORM, Zod, REST API (`/api/v1/...`).
- **Shared (`packages/shared`):** Canonical error codes, API response contracts, and shared validation schemas.
- **Database (`prisma/`):** PostgreSQL (Supabase PostgreSQL in staging/production).

## Prerequisites (Windows Compatible, No Docker)

- **Node.js** `>= 20.0.0` (verified with `v24.16.0`)
- **npm** `>= 10.0.0` (verified with `11.13.0`)
- **PostgreSQL** (local PostgreSQL installation or a Supabase PostgreSQL instance)

> **Windows PowerShell Note:** If PowerShell blocks `npm.ps1` due to execution policy, use `npm.cmd` (e.g., `npm.cmd install`, `npm.cmd run dev`) or use Command Prompt (`cmd.exe`).

## Getting Started

1. **Install dependencies:**

   ```powershell
   npm.cmd install
   ```

2. **Configure environment variables:**

   ```powershell
   Copy-Item .env.example .env
   ```

   Update `DATABASE_URL` and `DIRECT_URL` in `.env` to point to your PostgreSQL or Supabase database.

3. **Generate Prisma client:**

   ```powershell
   npm.cmd run prisma:generate
   ```

4. **Run development servers (API + Web):**
   ```powershell
   npm.cmd run dev
   ```
   - Web app: `http://localhost:5173`
   - API server: `http://localhost:4000/api/v1/health`

## Common Scripts

- `npm.cmd run build` — Build shared package, API, and web frontend
- `npm.cmd run typecheck` — Run TypeScript type checks across all workspaces
- `npm.cmd run lint` — Run ESLint across the repository
- `npm.cmd run format:check` — Check formatting with Prettier
- `npm.cmd run test` — Run all unit and integration tests
- `npm.cmd run prisma:generate` — Regenerate Prisma client from `prisma/schema.prisma`

## Documentation

- [System Architecture](docs/architecture/SYSTEM_ARCHITECTURE.md)
- [Decision Log](docs/decisions/DECISION_LOG.md)
- [Development Roadmap](docs/development/DEVELOPMENT_ROADMAP.md)
- [Sprint Log](docs/development/SPRINT_LOG.md)
