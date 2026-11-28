# Internio System Architecture

## Architectural Style

Internio is built as a **Multi-Tenant Modular Monolith**:

- One React SPA (`apps/web`)
- One Express REST API (`apps/api`) structured into isolated domain modules (`routes`, `controller`, `service`, `repository`, `validation`, `types`, `test`)
- One shared PostgreSQL database (`prisma/schema.prisma`) with strict `company_id` and `branch_id` isolation

## Standardized API Envelope

- **Success:** `{ "success": true, "message": "...", "data": ..., "meta": ... }`
- **Error:** `{ "success": false, "message": "...", "code": "ERROR_CODE", "errors": [] }`
