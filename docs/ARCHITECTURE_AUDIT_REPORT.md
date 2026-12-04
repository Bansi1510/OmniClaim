# OmniClaim Enterprise — Deep Code & Architecture Audit Report

**Audit Date:** 2026-12-04  
**Scope:** Complete OmniClaim Enterprise monorepo (`packages/database`, `packages/shared-types`, `apps/api`, `apps/web`, `apps/ai-service`, `apps/mobile`, `docs/`)  
**Scope Exclusion (Postponed):** Insurance domain restructuring, `HEALTH`/`LIFE` category removal, and generic asset-based taxonomy conversion are intentionally excluded per scope decision.

---

## 1. Ground-Truth Inventory Verification

| Metric | Pre-Audit Baseline | Current Verified State (Post-Implementation) | Status |
| :--- | :--- | :--- | :--- |
| **Database Models** | 48 models | **50 models** (`+PolicyVersion`, `+AiProcessingJob` in `schema.prisma`) | Reconciled |
| **Database Enums** | 17 enums | **18 enums** (`+AiJobStatus` in `schema.prisma`) | Reconciled |
| **Prisma Migrations** | 15 migrations | **16 forward-only migrations** (latest `20261204000000_ai_jobs_storage_policy_versioning`) | Reconciled |
| **NestJS Active Modules** | 17 modules (+2 placeholder folders) | **20 modules** in `AppModule` (`+StorageModule`, `+AiJobsModule`, `+HealthModule`) | Reconciled |
| **NestJS Controllers & Routes** | 10 controllers · 132 routes | **12 controllers · 137 handlers** (`+AiJobsController`, `+HealthController`) | Reconciled |
| **Next.js Frontend** | 23 pages / 25 build entries | **26 `page.tsx` pages** / **28 build entries** on port `2211` (`+ /settings`, `/settings/theme-setup`, `/settings/change-password`) | Reconciled |
| **API Jest Suite** | 11 suites · 64 tests | **12/12 suites · 74/74 tests passing** (`pnpm --filter @omniclaim/api test`) | Verified |
| **Live E2E & HTTP Checks** | 65/65 checks | **70/70 live E2E checks** + **15/15 live health & route HTTP 200 checks** | Verified |

---

## 2. Features Already Correctly Implemented (Verified in Source)

1. **Tamper-Evident Audit Logging (`SystemActivityAuditLog` & `SecurityAuditLog`):** Append-only PostgreSQL triggers (`trg_system_activity_audit_append_only`, `trg_security_audit_append_only`), SHA-256 hash-chaining serialized via advisory locks, `GET /api/v1/audit/integrity/verify`, `POST /api/v1/audit/retention/archive` (≥90d), secret/token redaction, and removal of unrestricted `DELETE`.
2. **Double-Entry Financial Ledger Immutability:** `POSTED`/`VOIDED` triggers (`trg_ledger_journal_posted_immutable`, `trg_ledger_line_posted_immutable`), `LedgerController` reversal (`POST /journals/:id/reverse`) and balanced adjustment (`POST /journals/adjustments`), `Prisma.Decimal` math, and idempotent settlement (`SETTLE-<claimId>`).
3. **Authentication & Session Revocation:** 15m HS256 JWTs (`jti`, `tokenVersion`), `HttpOnly; SameSite=Lax` refresh cookies (`omniclaim_rt`) with atomic rotation & reuse detection, `POST /logout-all`, `changePassword` & deactivation revocation, strict `CORS_ALLOWED_ORIGINS` (`2211`), and preserved Super Admin Master Password.
4. **Historical Claim, Policy & User Protection:** `ON DELETE RESTRICT` on 10 financial/audit/evidence FKs, `DELETE /claims/:id` restricted to empty `DRAFT`, `POST /claims/:id/archive`, `POST /super-admin/policies/:id/archive`, user auto-deactivation when historical records exist, and structured `409 DEPENDENCY_EXISTS`.
5. **College-ERP Tri-Level RBAC & Claim FSM + OCC:** `ModuleMaster` hierarchy (`Group → Module → Right`), `DynamicPermissionsGuard`, `ClaimFsmService` state matrix + optimistic version checks.

---

## 3. Confirmed Problems Found in Source Code

| ID | Module / File Path | Current Implementation | Actual Problem | Risk | Recommended Solution | Migration Needed | Test Coverage |
| :--- | :--- | :--- | :--- | :---: | :--- | :---: | :--- |
| **AUD-01** | `apps/api/src/modules/redis/redis.service.ts` | Stops reconnecting after 3 attempts (`if (times > 3) return null`), silently falls back to `memoryCache = new Map()`, uses `KEYS` | Production multi-instance split-brain; stale permissions/locks across pods; blocking `KEYS` | **Critical** | Fail-closed in `production` (or `REDIS_REQUIRED=true`), keep reconnecting with exponential backoff, use `SCAN`+`UNLINK`, add `ping()` | No | Add `redis-reliability.spec.ts` |
| **AUD-02** | `apps/api/src/modules/claims/claims.service.ts:277-300` | `acquireLock` runs unconditional `prisma.claimLock.upsert` | Second adjuster silently steals an active unexpired claim lock instead of receiving `409 Conflict` | **Critical** | Atomic Redis `SET NX EX` lock + conditional DB lease check returning `409` if held by another user | No | Add lock contention test |
| **AUD-03** | `apps/api/src/modules/ai-client/.gitkeep`, `apps/api/src/modules/queues/.gitkeep`, `apps/ai-service/app/routers/inference.py` | Empty placeholder folders in NestJS; FastAPI uses volatile `BackgroundTasks` with `dummy_bytes`; webhook inserts duplicate damages/bills | AI jobs have no persistent state, retries, timeout reaper, DLQ, or webhook idempotency; claims can get stuck in `AI_PROCESSING` | **Critical** | Add `AiProcessingJob` table, durable `AiClientModule` + `QueuesModule`, idempotent webhook callback, manual retry, confidence & modelVersion tracking | **Yes** | Add `ai-jobs-webhook.spec.ts` |
| **AUD-04** | `apps/api/src/modules/claims/claims.service.ts:603-645` | Writes evidence directly to local `uploads/evidence` disk via `fs.writeFileSync` | Ephemeral server disk loses evidence in production containers; no storage abstraction or scanner hook | **High** | Add `StorageModule` (`S3CompatibleStorageAdapter` + explicit dev `LocalDiskStorageAdapter`), immutable original preservation, magic-byte validation, `FileScannerService` hook | **Yes** (additive metadata) | Add `storage-security.spec.ts` |
| **AUD-05** | `apps/api/src/modules/policy-applications/policy-applications.service.ts:904-958` | `createEndorsement` & `renewPolicy` overwrite `Policy` coverage/deductible/dates in place | Historical claims evaluate against overwritten current terms instead of incident-date terms | **High** | Add `PolicyVersion` immutable snapshots + `Claim.policyVersionId` + `PolicyProductVersion` snapshot on issuance/endorsement/renewal | **Yes** | Add `policy-versioning.spec.ts` |
| **AUD-06** | `apps/api/src/main.ts`, `apps/api/src/modules/auth/auth.controller.ts` | Zero HTTP rate limiting or security headers (`Helmet`) | Vulnerable to login brute-force and missing security headers (`X-Content-Type-Options`, `CSP`, `HSTS`) | **High** | Add brute-force rate-limit guard on `/auth/login`, `/auth/refresh`, `/auth/change-password` + security headers middleware | No | Add rate-limit tests |
| **AUD-07** | `apps/api` (missing `HealthModule` & request correlation) | No `/health/live` or `/health/ready` probing DB/Redis/AI/Storage; unstructured Nest logs | Load balancers & operators lack readiness probes and `x-request-id` correlation | **Medium** | Add `HealthModule` (`/api/v1/health/live`, `/api/v1/health/ready`) + `RequestContextMiddleware` (`x-request-id`) | No | Add health endpoint tests |
| **AUD-08** | `apps/web/app/super-admin/page.tsx:265`, inline toasts, `apps/web/app/globals.css` | Native `confirm()` in `super-admin/page.tsx`; 10 pages use inline toast state instead of `useToast()`; only Light/Dark theme toggle not wired to DB | Inconsistent UX, native browser dialog, and missing multi-theme DB-persisted settings UI | **Medium** | Replace `confirm()` with `ConfirmDeleteModal`, migrate inline toasts to `useToast()`, add scalable Multi-Theme registry + Settings UI wired to `/api/v1/theme/preference` | No | Build & E2E theme persistence test |

---

## 4. Potential Risks Needing Ongoing Verification

1. **Redis Infrastructure Availability in Deployment:** Production deployments must provision managed Redis (`REDIS_URL` or `REDIS_HOST`/`REDIS_PORT`) before enabling `NODE_ENV=production` or `REDIS_REQUIRED=true`.
2. **Real S3 / R2 Object Store Credentials:** Until `STORAGE_PROVIDER=S3` and bucket credentials are configured in production, `StorageModule` will fail closed in production rather than writing to ephemeral container disk.
3. **Python AI Service Local Runtime:** `apps/ai-service` `pytest` requires Python 3.11+ / Docker in CI or deployment hosts where Python is installed.
4. **Offline Mobile Queue Persistence (`apps/mobile/src/services/offline-queue.ts`):** Currently holds queued items in an in-memory static array (`private static queue`); should be backed by `AsyncStorage` / SQLite for crash-safe persistence across app restarts.
