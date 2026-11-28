# Internio Authentication & Security Architecture

## Unified Authentication

- **Single sign-in endpoint:** `POST /api/v1/auth/login` authenticates by normalized email or globally unique `intern_login_id`.
- **Password hashing:** `bcryptjs` (12 rounds in development/production; 4 rounds in test).
- **Access & Refresh Tokens:**
  - Short-lived JWT access token (`15m`, held in React memory only—never `localStorage`).
  - Rotating opaque refresh token (`30d`) delivered via `HttpOnly` cookie (`internio_refresh_token`), stored as a SHA-256 hash in `refresh_sessions` with `family_id`.
  - **Reuse Detection:** Replaying an already-rotated refresh token revokes the entire `family_id`.
- **Single-Use Verification, Reset & Invitation Tokens:**
  - Generated as 32-byte cryptographically random hex tokens, stored exclusively as SHA-256 hashes in `verification_tokens`.
  - Email verification activates the company workspace and logs a `company.verified` notification for Central Admin without blocking onboarding.
  - Password reset revokes all active refresh sessions for the user.
