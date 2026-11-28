# Internio API Documentation

Base prefix: `/api/v1`

All responses follow the canonical JSON envelopes:

- **Success:** `{ "success": true, "message": "...", "data": ... }`
- **Error:** `{ "success": false, "message": "...", "code": "ERROR_CODE", "errors": [] }`

## Public & System Endpoints

| Method | Path                   | Auth   | Description                                                                                                                     |
| :----- | :--------------------- | :----- | :------------------------------------------------------------------------------------------------------------------------------ |
| `GET`  | `/api/v1/health`       | Public | Returns API status, environment, UTC timestamp, and PostgreSQL connectivity state.                                              |
| `GET`  | `/api/v1/public/plans` | Public | Returns non-sensitive module catalog (`INTERN_MANAGEMENT`, `EMPLOYEE_MANAGEMENT`, `BRANCH_MANAGEMENT`) for the public homepage. |
