# OmniClaim Enterprise — Implementation Changelog

## Summary of Implemented Improvements

### 1. Security, Session Hardening & API Protection
- **Redis Production Reliability (`apps/api/src/modules/redis/redis.service.ts`):**
  - Eliminated silent production fallback to process-local `Map` (`NODE_ENV=production` or `REDIS_REQUIRED=true` fails startup if `PING` fails and throws `503` if Redis drops).
  - Removed the 3-retry termination cap in strict mode, replaced blocking `KEYS` with cursor-based `SCAN` + `UNLINK`, and added `ping()`, `acquireDistributedLock()`, `releaseDistributedLock()`, and `incrementRateLimit()`.
- **Atomic Claim Presence Locks (`apps/api/src/modules/claims/claims.service.ts`):**
  - Refactored `acquireLock` to check Redis distributed locks + conditional DB lease state, returning `409 Conflict` when another adjuster holds an active unexpired lock.
- **Security Headers, Request Correlation & Rate Limiting (`apps/api/src/main.ts`, `apps/api/src/common/guards/rate-limit.guard.ts`, `apps/api/src/modules/auth/auth.controller.ts`):**
  - Added `x-request-id`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and production `HSTS`.
  - Applied `RateLimitGuard` + `@RateLimit(...)` on `/auth/login`, `/auth/refresh`, `/auth/change-password`, and `/auth/rotate-master-password` (`429 Too Many Requests` + `Retry-After`).
- **Audit Concurrency Fix (`apps/api/src/modules/audit/audit.service.ts`, `apps/api/src/modules/auth/auth.service.ts`):**
  - Increased interactive advisory-lock transaction timeout (`maxWait: 10000`, `timeout: 20000`) to prevent 5s transaction expirations under concurrent Neon burst traffic.

### 2. Persistent AI Jobs, Evidence Storage & Policy Versioning
- **Database Migration (`packages/database/prisma/migrations/20261204000000_ai_jobs_storage_policy_versioning/migration.sql`):**
  - Forward-only additive migration adding `AiProcessingJob` (`AiJobStatus` enum), `PolicyVersion` + `Claim.policyVersionId` (with v1 backfill for all existing policies and claims), `AIDamageAssessment.originalAssessmentJson`/`modelVersion`/`aiJobId`, and `ClaimEvidence` storage/scan metadata (`storageProvider`, `storageBucket`, `isImmutableOriginal`, `processedVariantKey`, `scanStatus`, `scannedAt`).
- **Persistent AI Queue (`apps/api/src/modules/ai-jobs/`):**
  - Added `AiJobsService` and `AiJobsController` (`GET /api/v1/ai-jobs`, `POST /api/v1/ai-jobs/claims/:claimId/enqueue`, `POST /api/v1/ai-jobs/:id/retry`), exponential backoff retries, `DEAD_LETTER` state with `AI_ANALYSIS_FAILED` manual fallback, and a 60s timeout reaper.
  - Updated `WebhookController` (`POST /api/v1/webhooks/ai-completion`) to be strictly idempotent on `jobId`/`idempotencyKey`, preserve `originalAssessmentJson` separately from human edits, and route low-confidence (`< 0.75`) results to `MANUAL_REVIEW`.
- **Evidence Storage Abstraction (`apps/api/src/modules/storage/storage.service.ts`):**
  - Added `StorageModule` supporting AWS S3 / R2 / MinIO (native SigV4 REST client) and explicit dev `LOCAL` storage, magic-byte validation, EICAR/external malware scanner hook, SHA-256 verification, and immutable original enforcement.
- **Policy Versioning (`policy-applications.service.ts`, `claims.service.ts`, `actuarial.service.ts`):**
  - Appends immutable `PolicyVersion` records on policy issuance, endorsement, and renewal; resolves `Claim.policyVersionId` by `incidentDate`; evaluates `ActuarialService` payouts against historical `claim.policyVersion` terms.

### 3. Health Probes, Global Frontend Consistency & Multi-Theme System
- **Observability (`apps/api/src/modules/health/`):** Added `GET /api/v1/health/live` and `GET /api/v1/health/ready` probing DB, Redis, Storage, AI Queue, and AI Service.
- **Frontend UX & Multi-Theme (`apps/web/lib/theme-registry.ts`, `apps/web/app/globals.css`, `apps/web/components/layout/app-shell.tsx`, `apps/web/app/super-admin/page.tsx`):**
  - Replaced the final native `confirm()` in `/super-admin` with `<ConfirmDeleteModal>` + `useToast()`.
  - Added 6 accessible themes (`light`, `dark`, `midnight`, `emerald`, `corporate`, `contrast`) with live preview modal in `AppShell` persisted to PostgreSQL via `GET/PUT /api/v1/theme/preference`.

### 4. Shared Enums & Centralized Messages (`packages/shared-types`)
- Added numeric [immutable-enums.ts](file:///c:/personal/bansi/OmniClaim/packages/shared-types/src/immutable-enums.ts), [error-messages.ts](file:///c:/personal/bansi/OmniClaim/packages/shared-types/src/error-messages.ts), and [app-messages.ts](file:///c:/personal/bansi/OmniClaim/packages/shared-types/src/app-messages.ts), and refactored backend & web services to use them.

### 5. Intentionally Postponed Scope
- **Domain Restructuring:** Removal of `HEALTH`/`LIFE` categories and conversion of vehicle-specific fields into generic asset classes were intentionally untouched per scope decision.

### 6. DevExtreme DataGrid, White-Surface Themes, Settings Pages & Incremental Seeders
- **DevExtreme DataGrid Migration (`apps/web/components/common/data-grid.tsx`, `apps/web/app/globals.css`, `apps/web/app/layout.tsx`):**
  - Replaced `@tanstack/react-table` across every grid in the application with **`devextreme@26.1.7` + `devextreme-react@26.1.7`** (`<DxDataGrid>`), removing `@tanstack/react-table` and `@tanstack/match-sorter-utils`.
  - Enabled native DevExtreme `<Toolbar>`, `<Export>` (`xlsx`/`csv`), `<ColumnChooser>` with search, `<SearchPanel>`, `<FilterRow>` + `<Lookup>`, `<HeaderFilter>` with search, `<FilterPanel>`, `<GroupPanel>`, `<Sorting mode="multiple" />`, `<ColumnFixing>`, `<Summary>`, and `<Pager>` with crisp cell/column borders.
- **6 White-Surface Enterprise Color Palettes (`apps/web/lib/theme-registry.ts`, `apps/web/app/globals.css`):**
  - Standardized all 6 themes (`default`, `royal-azure`, `ocean-breeze`, `royal-amethyst`, `emerald-grove`, `sunset-amber`) on crisp white surfaces (`--background: 0 0% 100%`, `--card: 0 0% 100%`) with distinct accent/primary/muted/border color palettes.
- **Settings Navigation, Pages & RBAC Permissions (`apps/web/app/settings/`, `apps/web/components/layout/app-shell.tsx`, `apps/web/components/layout/sidebar.tsx`):**
  - Moved Theme Setup (`/settings/theme-setup`) and Change Password (`/settings/change-password`) under the **Settings** sidebar menu with dedicated RBAC permissions (`settings:read`, `settings:theme_setup`, `settings:change_password`).
  - Removed Theme buttons, Change Password button, and the `· {activeRole}` (`SUPER_ADMIN`) badge from the top navbar.
- **Role Rights Collapsible Dropdown UI (`apps/web/app/admin/roles/[id]/rights/page.tsx`):**
  - Replaced the 2-column masonry card layout with a structured **Group → Module → Rights** collapsible dropdown hierarchy featuring search filtering, Expand/Collapse All, and formatted action labels + slugs.
- **Incremental `seeders/` Workflow (`packages/database/seeders/run-incremental.js`, `04-settings-theme-password.seeder.js`):**
  - Added `pnpm --filter @omniclaim/database seeder:incremental` to discover and execute new `NN-*.seeder.js` files inside `packages/database/seeders/` without re-running the full baseline seed.
