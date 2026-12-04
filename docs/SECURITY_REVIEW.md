# OmniClaim Enterprise — Security Review

## 1. Authentication, Session & Token Security
- **Password Hashing:** `PBKDF2-SHA512` with 100,000 iterations and 64-byte output (`timingSafeEqual` comparison).
- **Access Tokens:** 15-minute (`900s`) HS256 JWTs containing `jti`, `tokenVersion`, `roles`, `isSuperAdmin`, `isMasterLogin`, and `bypassAllPermissions`. Kept strictly in browser memory (never persisted in `localStorage`).
- **Refresh Tokens:** Opaque 48-byte tokens stored SHA-256 hashed in `RefreshToken`, delivered to web clients via `HttpOnly; SameSite=Lax` cookie (`omniclaim_rt`, `Secure` in production) and rotated atomically on `/api/v1/auth/refresh`. Re-presenting a revoked token triggers immediate user-wide session revocation.
- **Immediate Revocation:** `DynamicPermissionsGuard` validates live `User.isActive` and `User.tokenVersion`. Password changes, role updates, user deactivation, and `POST /api/v1/auth/logout-all` bump `tokenVersion` and revoke all refresh tokens.
- **Super Master Password (Preserved):** Dynamically stored in `SystemSetting` (`SUPER_MASTER_PASSWORD_HASH`), rotatable only by authorized Super Admins (`superadmin:access`), and audited in `SecurityAuditLog` on every login and rotation.

## 2. Authorization & Ownership Boundaries
- Every protected endpoint enforces `@UseGuards(DynamicPermissionsGuard)` and `@RequirePermissions(...)`.
- Policyholder-scoped routes (`/api/v1/claims`, `/api/v1/policy-applications`, `/api/v1/policies`) restrict non-elevated users to their own `policyHolderId` / `applicantUserId` (`403 Forbidden` otherwise).
- Role/permission updates immediately invalidate Redis permission caches (`user_permissions:*`) via non-blocking `SCAN` + `UNLINK` and bump `tokenVersion`.

## 3. API & Infrastructure Hardening
- **CORS:** Strict origin allowlist (`CORS_ALLOWED_ORIGINS`, default dev `http://localhost:2211`, `http://127.0.0.1:2211`, `http://localhost:8081`).
- **Rate Limiting:** `RateLimitGuard` backed by atomic Redis Lua fixed-window counters protects `/auth/login`, `/auth/refresh`, `/auth/change-password`, and `/auth/rotate-master-password` (`429 Too Many Requests` + `Retry-After`).
- **Security Headers & Payload Limits:** 15 MB body cap, strict `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and production `HSTS`.
- **Webhook Security:** Timing-safe HMAC-SHA256 verification against sorted canonical JSON (`x-omniclaim-signature`, supporting raw hex and `sha256=` prefix).

## 4. Audit & Financial Ledger Protections
- Append-only PostgreSQL triggers (`trg_system_activity_audit_append_only`, `trg_security_audit_append_only`) + advisory-locked SHA-256 hash chains (`GET /api/v1/audit/integrity/verify`).
- Immutable `POSTED`/`VOIDED` ledger triggers (`trg_ledger_journal_posted_immutable`, `trg_ledger_line_posted_immutable`) enforcing double-entry zero-sum balance (`Σ Debits === Σ Credits`) and contra reversals.
