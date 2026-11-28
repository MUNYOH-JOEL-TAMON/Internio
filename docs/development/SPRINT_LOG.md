# Sprint Log

## Sprint 1 (Phase 1 Foundation)

- **Milestone 1.1 — Project Setup & Engineering Baseline:** Initialized npm workspaces (`apps/web`, `apps/api`, `packages/shared`), Prisma PostgreSQL setup, Express `/api/v1/health`, Vite + Tailwind official palette tokens, ESLint/Prettier, Vitest/Supertest/RTL testing, and baseline documentation.
- **Milestone 1.2 — Official Design System & App Shell Primitives:** Implemented official Internio tokens (`#183D32`, `#F7F5EF`, `#D97757`, `#D8E2D9`, `#292F2C`, `#747B75`), reusable accessible UI primitives (`Button`, `Input`, `Select`, `Textarea`, `Card`, `Table`, `Modal`, `Badge`, `Tabs`, `Skeleton`, `Alert`), shared helpers (`EmptyState`, `ConfirmDialog`), responsive layouts (`PublicLayout`, `WorkspaceLayout`, `Sidebar`, `MobileDrawer`), and automated component tests.
- **Milestone 1.3 — Public Homepage:** Added `GET /api/v1/public/plans` endpoint with shared module catalog types and built the responsive Internio Public Homepage (`HeroSection`, `FeaturesSection`, `PricingSection`, `ContactSection`), navigation to `/register-company` and `/login`, and automated frontend/backend tests.
