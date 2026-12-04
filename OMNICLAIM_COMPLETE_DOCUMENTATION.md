# OmniClaim Enterprise — Complete Project Documentation

> **Authoritative Single-File Reference** for the entire **OmniClaim** monorepo: architecture, all features, every end-to-end business & security flow, complete database schema (**50 models, 18 enums, 16 forward-only migrations**), College-ERP Tri-Level RBAC (**44 rights, 58 `ModuleMaster` nodes, 6 roles, 21+ dynamic menus**), Next.js 15 Web Portal on **port `2211`** (**28 Next.js build entries** powered by **DevExtreme DataGrid 26.1.7** and **6 white-surface color palettes**), FastAPI AI perception engine (**port `8000`**), Expo mobile app, and verified testing/deployment runbooks.

---

## Table of Contents

1. [Project Overview, Default Ports & Technology Stack](#1-project-overview-default-ports--technology-stack)
2. [Monorepo Structure & Workspace Map](#2-monorepo-structure--workspace-map)
3. [All Features & End-to-End Business Flows](#3-all-features--end-to-end-business-flows)
4. [Complete Database Schema Reference (48 Tables & 17 Enums)](#4-complete-database-schema-reference-48-tables--17-enums)
5. [Enterprise Tri-Level RBAC & Dynamic Navigation (`ModuleMaster`)](#5-enterprise-tri-level-rbac--dynamic-navigation-modulemaster)
6. [Complete Backend API Reference (10 Controllers · 132 Routes)](#6-complete-backend-api-reference-10-controllers--132-routes)
7. [Frontend Web Portal (`apps/web` · Port `2211` · 23 Pages)](#7-frontend-web-portal-appsweb--port-2211--23-pages)
8. [AI Perception Microservice (`apps/ai-service`) & Mobile App (`apps/mobile`)](#8-ai-perception-microservice-appsai-service--mobile-app-appsmobile)
9. [Role-by-Role Operations & User Guide](#9-role-by-role-operations--user-guide)
10. [Setup, Migrations, Testing & Verification Matrix](#10-setup-migrations-testing--verification-matrix)

---

## 1. Project Overview, Default Ports & Technology Stack

**OmniClaim** is an enterprise insurance lifecycle platform covering **Policy Product Configuration**, **Policy Application & Underwriting**, **Guided Live Camera Evidence Capture**, **Multi-Modal AI Damage & Invoice Reconciliation**, **Actuarial Payout Valuation**, **Multi-Factor Fraud & `pgvector` Similarity Detection**, **Straight-Through Processing (STP)**, **Double-Entry GAAP Financial Accounting**, **Tamper-Evident Audit Logging**, **Persistent Real-Time Notifications**, and **Runtime-Configurable Tri-Level RBAC**.

All operational and administrative data—roles, rights, sidebar menus, categories, vehicle types, policy products, parts pricing, depreciation rules, STP/fraud rules, repair garages, and system settings—is stored in PostgreSQL and configurable at runtime via the UI.

### Default Service Ports

| Service | Default Port | URL | Purpose |
| :--- | :---: | :--- | :--- |
| **Web Portal (`apps/web`)** | **`2211`** | `http://localhost:2211` | Next.js 15 App Router UI (strictly `2211`, no longer `3000`) |
| **Core API (`apps/api`)** | **`4000`** | `http://localhost:4000` | NestJS 10 REST + SSE Gateway (`Swagger` at `/api/docs`) |
| **AI Service (`apps/ai-service`)** | **`8000`** | `http://localhost:8000` | FastAPI Python perception & OCR service |
| **PostgreSQL + `pgvector`** | **`5432`** | Neon Cloud / Local Docker | Primary relational + 512-dim vector store |
| **Redis 7** | **`6379`** | `localhost:6379` | RBAC permission & session state cache (`in-memory` dev fallback) |

### Technology Stack Inventory (Verified Ground Truth)

| Layer | Technology | Verified Inventory |
| :--- | :--- | :--- |
| **Monorepo** | Turborepo 2.11 + pnpm 9.15 | 4 apps (`api`, `web`, `ai-service`, `mobile`) + 2 packages (`database`, `shared-types`) |
| **Database** | PostgreSQL 18 (Neon) / 16 + `pgvector` + Prisma 6.19 | **50 Models**, **18 Enums**, **16 Forward-Only Migrations**, incremental `seeders/*.seeder.js` runner + idempotent baseline seeder |
| **Core Backend** | NestJS 10 + Express + Swagger + `decimal.js` | **Active Modules** (incl. `StorageModule`, `AiJobsModule`, `HealthModule`, `ThemeModule`), RFC 7807 errors, `RateLimitGuard`, security headers |
| **Auth & Security** | PBKDF2-SHA512 + HS256 JWT (15m TTL) + `HttpOnly` Refresh Cookies | `tokenVersion` immediate revocation, `omniclaim_rt` cookie rotation, `CORS_ALLOWED_ORIGINS` allowlist (`2211`), Super Master Password override |
| **Audit & Ledger** | SHA-256 Hash Chain + PostgreSQL Triggers + Double-Entry GAAP | Append-only audit triggers, immutable `POSTED`/`VOIDED` journals, contra reversals, balanced adjustments, `ON DELETE RESTRICT` |
| **Web Portal** | Next.js 15.1.6 + React 19 + Tailwind CSS + DevExtreme DataGrid 26.1.7 | **28 Next.js build entries** (incl. `/settings/theme-setup`, `/settings/change-password`), 6 white-surface themes, `DataGrid`, `ConfirmDeleteModal`, `ToastProvider`, `GlobalLoader` |
| **AI Service** | Python FastAPI + YOLOv8 + PaddleOCR + CLIP + Pydantic v2 | Damage detection, OCR parsing, 512-dim `pgvector` embeddings, baseline verification, canonical HMAC-SHA256 webhooks |
| **Mobile App** | Expo 52 + React Native 0.76 | Guided sensor-validated camera capture (`expo-camera`, `expo-location`, `expo-sensors`), offline queue, claim tracker |
| **Testing & QA** | Jest + `ts-jest` + `pytest` | **12 API Jest Suites (74/74 tests)**, **70/70 live E2E checks** (FastAPI `pytest` pending Python runtime in CI) |

---

## 2. Monorepo Structure & Workspace Map

```text
OmniClaim/
├── apps/
│   ├── api/                                  # NestJS 10 Core API Gateway (Port 4000, Swagger /api/docs)
│   │   ├── src/
│   │   │   ├── main.ts                       # Strict CORS (localhost:2211), 15MB body parser, ValidationPipe, GlobalHttpExceptionFilter
│   │   │   ├── app.module.ts                 # Registers 17 active modules + global AuditFallbackMiddleware
│   │   │   ├── common/
│   │   │   │   ├── decorators/               # @RequirePermissions, @CurrentUser
│   │   │   │   ├── exceptions/               # DependencyConflictException (HTTP 409 DEPENDENCY_EXISTS)
│   │   │   │   ├── filters/                  # GlobalHttpExceptionFilter (RFC 7807 + structured 409 conflict fields)
│   │   │   │   └── guards/                   # DynamicPermissionsGuard (HS256 JWT, live tokenVersion/isActive, RBAC cache)
│   │   │   └── modules/
│   │   │       ├── actuarial/                # decimal.js statutory depreciation, deductible & coverage cap waterfall
│   │   │       ├── ai-client/                # Placeholder (.gitkeep) for dedicated async AI queue client
│   │   │       ├── audit/                    # SHA-256 hash-chained SystemActivityAuditLog, /integrity/verify, /retention/archive
│   │   │       ├── auth/                     # PBKDF2-SHA512 login, 15m JWT, HttpOnly cookie refresh rotation, /logout-all, master password
│   │   │       ├── claims/                   # Claims CRUD, archival, live camera capture, supplements, reopen, presence locks
│   │   │       ├── fraud/                    # Multi-factor fraud scorecard, pgvector cosine similarity, SIU overrides
│   │   │       ├── fsm/                      # ClaimFsmService (strict state matrix + OCC version check + archivedAt guard)
│   │   │       ├── ledger/                   # Double-entry settlement vouchers, contra reversals, balanced adjustments, trial balance
│   │   │       ├── notifications/            # Persistent Notification DB records + RxJS SSE /stream
│   │   │       ├── policy-applications/      # Policy catalog, applications, underwriting, quotes, pay-and-issue, endorsements, renewals
│   │   │       ├── prisma/                   # PrismaService & DatabaseBootstrapService (idempotent startup seeding)
│   │   │       ├── queues/                   # Placeholder (.gitkeep) for persistent job queue
│   │   │       ├── rbac/                     # Tri-level ModuleMaster tree, roles, permissions, dynamic navigation menu
│   │   │       ├── reconciliation/           # AI damage vs. OCR bill phantom-item reconciliation & manual overrides
│   │   │       ├── redis/                    # RedisService with dev in-memory fallback
│   │   │       ├── stp/                      # Straight-Through Processing threshold evaluator
│   │   │       ├── super-admin/              # /bootstrap snapshot, policy archival, user deactivation, runtime Master CRUD
│   │   │       ├── theme/                    # Per-user Light/Dark theme persistence
│   │   │       └── webhooks/                 # HMAC-SHA256 sorted canonical JSON AI completion callback
│   │   └── test/                             # 11 Jest suites (64 tests)
│   ├── web/                                  # Next.js 15 App Router Web Portal (Port 2211)
│   │   ├── app/                              # 23 page.tsx routes (/login, /claims, /policies, /master-setup/*, /admin/*, etc.)
│   │   ├── components/                       # auth/, claims/, common/, layout/, master-setup/, super-admin/
│   │   ├── hooks/                            # use-dynamic-store.tsx, use-permissions.tsx, use-role-scope.ts
│   │   └── lib/                              # api-client.ts (in-memory JWT + cookie refresh + errorData), theme-constants.ts
│   ├── ai-service/                           # FastAPI Python AI Perception Microservice (Port 8000)
│   └── mobile/                               # Expo 52 / React Native 0.76 Claimant & Field App
├── packages/
│   ├── database/                             # Prisma 6 schema (48 models, 17 enums), 15 migrations, TS & JS seeders
│   └── shared-types/                         # Shared TypeScript DTOs & contracts across API and Web
└── docs/                                     # Modular architecture, DB, RBAC, API, frontend, AI/mobile, user & ops guides
```

---

## 3. All Features & End-to-End Business Flows

### 3.1 Authentication, Session Revocation & Super Master Password Flow

```mermaid
sequenceDiagram
    participant U as Browser (Port 2211)
    participant API as NestJS AuthController (Port 4000)
    participant Guard as DynamicPermissionsGuard
    participant DB as PostgreSQL (User / RefreshToken)

    U->>API: POST /api/v1/auth/login (identifier, password)
    API->>DB: Verify PBKDF2-SHA512 user hash OR Super Master hash
    DB-->>API: User + Roles + tokenVersion
    API-->>U: 201 { accessToken (15m JWT, jti, tokenVersion) } + Set-Cookie: omniclaim_rt (HttpOnly)
    Note over U: accessToken kept strictly in JS memory (zero tokens in localStorage)

    U->>API: GET /api/v1/claims (Authorization: Bearer <accessToken>, Cookie: omniclaim_rt)
    API->>Guard: Verify HS256 signature, exp, isActive, and live tokenVersion
    Guard-->>API: Allow / 401 if revoked

    Note over U,API: On 401 or page reload, api-client calls POST /api/v1/auth/refresh (credentials: include)
    U->>API: POST /api/v1/auth/refresh (Cookie: omniclaim_rt)
    API->>DB: Rotate RefreshToken (revoke old, issue new; reuse triggers full user revocation!)
    API-->>U: Fresh 15m accessToken + rotated Set-Cookie: omniclaim_rt

    U->>API: POST /api/v1/auth/logout-all (or change-password / admin deactivation)
    API->>DB: Increment User.tokenVersion + revoke all active RefreshToken rows
    Note over Guard: Old JWTs immediately rejected (401) on next request!
```

**Key Security Capabilities:**
- **15-Minute Access Tokens (`900s`):** Every JWT carries `jti`, `tokenVersion`, `roles`, `isSuperAdmin`, `isMasterLogin`, and `bypassAllPermissions`.
- **Immediate Session Revocation:** Changing password (`POST /api/v1/auth/change-password`), deactivating a user, changing user roles, refresh-token reuse detection, or calling `POST /api/v1/auth/logout-all` increments `User.tokenVersion` and revokes all `RefreshToken` rows, invalidating active JWTs immediately.
- **Super Admin Master Password (Preserved):** Super Admins can authenticate into any user account via the dynamically rotatable `SUPER_MASTER_PASSWORD_HASH` stored in `SystemSetting` (logged in `SecurityAuditLog` with `LOGIN_SUPER_MASTER_PASSWORD`).
- **Strict CORS:** Only configured `CORS_ALLOWED_ORIGINS` (default dev: `http://localhost:2211`, `http://127.0.0.1:2211`, `http://localhost:8081`) are permitted with `credentials: true`.

---

### 3.2 Policy Catalog, Application, Underwriting & Issuance Flow

```mermaid
flowchart LR
    A["1. Select Category & Product\n(/policies/apply)"] --> B["2. Save DRAFT\nPolicyApplication"]
    B --> C["3. Upload Required Docs\n(ID_PROOF, VEHICLE_RC, Baseline Views)"]
    C --> D["4. Submit Application\n(DRAFT -> SUBMITTED)"]
    D --> E{"5. Underwriting Rules\nAuto-Quote vs Manual Review"}
    E -- "Low Risk" --> F["Auto-Generate\nInsuranceQuote"]
    E -- "High Risk / Loading" --> G["Underwriter Review\n(/underwriting)"]
    G --> F
    F --> H["6. Accept Quote\n(QUOTE_ACCEPTED)"]
    H --> I["7. Idempotent Payment\n(PolicyPayment -> SUCCEEDED)"]
    I --> J["8. Issue Policy\n(Policy ACTIVE + Lifecycle)"]
    J --> K["Endorsements &\nRenewals"]
```

- **Catalog Hierarchy:** `PolicyCategory` (`AUTO`, `HEALTH`, `HOME`, `LIFE`, `TRAVEL`) → `VehicleType` (`CAR`, `BIKE`, `BUS`) → `PolicyProduct` (coverage bounds, deductibles, term options, required docs, underwriting rules, optional baseline asset photo config).
- **Idempotent Policy Payments:** `PolicyPayment.idempotencyKey` guarantees duplicate payment requests replay cleanly without double-charging or issuing duplicate policies.
- **Policy Lifecycle:** Issued `Policy` records support mid-term `PolicyEndorsement` updates and `PolicyRenewal` term extensions.

---

### 3.3 Claims Intake, FSM + OCC, AI Pipeline, Reconciliation & Settlement Flow

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> SUBMITTED
    SUBMITTED --> AI_PROCESSING
    SUBMITTED --> TRIAGE_PENDING
    AI_PROCESSING --> TRIAGE_PENDING
    AI_PROCESSING --> AI_ANALYSIS_FAILED
    AI_ANALYSIS_FAILED --> AI_PROCESSING
    AI_ANALYSIS_FAILED --> MANUAL_REVIEW
    TRIAGE_PENDING --> MANUAL_REVIEW
    TRIAGE_PENDING --> APPROVED
    TRIAGE_PENDING --> REJECTED
    MANUAL_REVIEW --> APPROVED
    MANUAL_REVIEW --> REJECTED
    APPROVED --> PAYMENT_PENDING
    APPROVED --> DISPUTED
    PAYMENT_PENDING --> SETTLED
    PAYMENT_PENDING --> PAYMENT_FAILED
    PAYMENT_FAILED --> PAYMENT_PENDING
    SETTLED --> DISPUTED
    SETTLED --> REOPENED
    REJECTED --> DISPUTED
    REJECTED --> REOPENED
    DISPUTED --> MANUAL_REVIEW
    DISPUTED --> APPROVED
    DISPUTED --> REJECTED
    REOPENED --> TRIAGE_PENDING
    REOPENED --> MANUAL_REVIEW
```

**End-to-End Claim Processing Steps:**
1. **Claim Creation (`POST /api/v1/claims`):** Validates active, non-archived `Policy`, generates `CLM-YYYYMM-XXXX`, records initial `ClaimTransitionLog`.
2. **Evidence Capture (`POST /api/v1/claims/:id/evidence/capture` & `.../staff-exception`):** Captures 6 guided views (`FRONT_VIEW`, `REAR_VIEW`, `LEFT_SIDE`, `RIGHT_SIDE`, `DAMAGE_CLOSEUP`, `NUMBER_PLATE`) + `ADDITIONAL`, storing SHA-256 checksum, GPS/altitude/gyroscope telemetry, `isMockLocation`, and `captureSource` (`LIVE_CAMERA` vs `STAFF_EXCEPTION`) on disk (`uploads/evidence`).
3. **FSM + Optimistic Concurrency Control (`ClaimFsmService`):** Every status transition validates the legal transition matrix, enforces `where: { id, version: expectedVersion }` (`409 Conflict` on stale version), blocks transitions on archived claims (`409 Conflict`), and writes an immutable `ClaimTransitionLog`.
4. **AI Webhook (`POST /api/v1/webhooks/ai-completion`):** Validates timing-safe HMAC-SHA256 signature (supporting both raw hex and `sha256=` prefix) against sorted canonical JSON, persists `DetectedDamage`, `BillLineItem`, and `ClaimEvidence.pHash`, then triggers Reconciliation → Actuarial → Fraud → STP → FSM transition to `TRIAGE_PENDING`.
5. **Reconciliation (`ReconciliationService`):** Compares OCR-extracted `BillLineItem` rows against `DetectedDamage` parts, flagging unmatched parts/labor as phantom discrepancies (`totalPhantomAmount`, `requiresHumanReview`) unless overridden with justification (`POST /claims/:id/reconcile/override`).
6. **Actuarial Waterfall (`ActuarialService`):** Uses `Prisma.Decimal` (`decimal.js`) + DB-configured `DepreciationRule`s by `MaterialType` (`METAL`, `PLASTIC`, `GLASS`, `RUBBER`) and vehicle age:
   $$\text{NetPayout} = \min\Big(\text{coverageLimit},\ \max\big(0,\ (\text{GrossParts} - \text{TotalDepreciation}) + \text{ApprovedLabor} - \text{Deductible} - \text{Salvage}\big)\Big)$$
7. **Multi-Factor Fraud Engine (`FraudEngineService`):** Scores mock GPS (`+40`), EXIF GPS distance > 1.5 km (`+25`), phantom bill ratio > 30% (`+30`), policy inception proximity ≤ 14 days (`+20`), and `pgvector` cosine distance `< 0.08` duplicate damage (`+50`), capped at `100` (`LOW`/`MEDIUM`/`HIGH`/`CRITICAL`).
8. **Double-Entry Settlement & Immutable Ledger (`LedgerService` & `LedgerController`):**
   - Idempotently (`SETTLE-<claimId>`) posts **Voucher 1 (Accrual):** `DEBIT 5001 Claims Expense` / `CREDIT 2001 Claims Payable`, and **Voucher 2 (Disbursement):** `DEBIT 2001 Claims Payable` / `CREDIT 1001 Operating Cash`, plus `SettlementVoucher` (with SHA-256 `qrHash`) and `PaymentDisbursement`.
   - **Posted Journal Immutability:** `POSTED` and `VOIDED` `LedgerJournalEntry` rows are protected by both NestJS (`409 Conflict`) and PostgreSQL triggers (`trg_ledger_journal_posted_immutable`, `trg_ledger_line_posted_immutable`). Corrections must use `POST /api/v1/ledger/journals/:id/reverse` (marks original `VOIDED` and posts equal-and-opposite contra lines) or `POST /api/v1/ledger/journals/adjustments` (enforces `>= 2` lines and `Σ Debits === Σ Credits`).

---

### 3.4 Tamper-Evident Audit Logging & Historical Record Protection

- **SHA-256 Hash-Chained Audit Trails:** Both `SystemActivityAuditLog` (capturing all HTTP methods + sanitized `oldValues` → `newValues` field diffs) and `SecurityAuditLog` maintain sequential `sequenceNo`, `previousHash`, and `entryHash` values computed inside PostgreSQL advisory locks (`pg_advisory_xact_lock`).
- **Database Append-Only Triggers:** `trg_system_activity_audit_append_only` and `trg_security_audit_append_only` block `DELETE` and immutable-column `UPDATE` at the database layer.
- **Verification & Controlled Retention:** `GET /api/v1/audit/integrity/verify` recomputes every SHA-256 link across both chains; `POST /api/v1/audit/retention/archive` marks logs `archivedAt` (minimum 90-day retention) without deleting rows.
- **Historical Record Protection & `ON DELETE RESTRICT`:**
  - `DELETE /api/v1/claims/:id` is restricted strictly to empty `DRAFT` claims; active/settled claims must be archived via `POST /api/v1/claims/:id/archive`.
  - Active/linked policies must be archived via `POST /api/v1/super-admin/policies/:id/archive`.
  - Deleting a `User` with historical records automatically **deactivates** (`isActive = false`, `tokenVersion++`) the account instead of deleting or rewriting `ClaimAuditLog`/`ClaimTransitionLog` attribution.
  - Parent tables with child records (`Role`, `VehiclePartCatalog`, etc.) return structured `HTTP 409 DEPENDENCY_EXISTS` (`errorCode`, `parentType`, `childType`, `childCount`, `childManagementPath`).

---

## 4. Complete Database Schema Reference (48 Tables & 17 Enums)

Defined in [schema.prisma](file:///c:/personal/bansi/OmniClaim/packages/database/prisma/schema.prisma) across **15 forward-only migrations** (latest: `20261201020000_phase0_security_audit_ledger_archival`).

### 4.1 All 17 PostgreSQL Enums

| Domain | Enum Name | Values |
| :--- | :--- | :--- |
| **Claims** | `ClaimStatus` | `DRAFT`, `SUBMITTED`, `AI_PROCESSING`, `AI_ANALYSIS_FAILED`, `TRIAGE_PENDING`, `MANUAL_REVIEW`, `APPROVED`, `PAYMENT_PENDING`, `PAYMENT_FAILED`, `SETTLED`, `REJECTED`, `DISPUTED`, `REOPENED` |
| **Vehicle / Parts** | `VehiclePartType` | `BUMPER_FRONT`, `BUMPER_REAR`, `HOOD_BONNET`, `FENDER_LEFT`, `FENDER_RIGHT`, `DOOR_FRONT_LEFT`, `DOOR_FRONT_RIGHT`, `DOOR_REAR_LEFT`, `DOOR_REAR_RIGHT`, `WINDSHIELD_FRONT`, `WINDSHIELD_REAR`, `HEADLIGHT_LEFT`, `HEADLIGHT_RIGHT`, `TAILLIGHT_LEFT`, `TAILLIGHT_RIGHT`, `ROOF`, `SIDE_MIRROR`, `QUARTER_PANEL`, `ALLOY_WHEEL`, `CHASSIS_UNDERBODY` |
| **Materials** | `MaterialType` | `PLASTIC`, `METAL`, `GLASS`, `RUBBER`, `FIBERGLASS` |
| **Damage** | `DamageSeverity` | `SCRATCH`, `DENT`, `TEAR_PUNCTURE`, `SHATTERED`, `STRUCTURAL_TOTAL` |
| **Fraud** | `FraudRiskTier` | `LOW`, `MEDIUM`, `HIGH`, `CRITICAL` |
| **Fraud** | `FraudIndicatorType` | `EXIF_GPS_MISMATCH`, `DEVICE_CLOCK_TAMPERING`, `PERCEPTUAL_HASH_DUPLICATE`, `VECTOR_SIMILARITY_DUPLICATE`, `PHANTOM_ITEM_DETECTED`, `EXCESSIVE_LABOR_ESTIMATE`, `POLICY_INCEPTION_PROXIMITY` |
| **Ledger** | `LedgerAccountType` | `ASSET`, `LIABILITY`, `EQUITY`, `REVENUE`, `EXPENSE` |
| **Ledger** | `LedgerEntryType` | `DEBIT`, `CREDIT` |
| **Ledger** | `JournalStatus` | `DRAFT`, `POSTED`, `VOIDED` |
| **Admin** | `SettingValueType` | `STRING`, `NUMBER`, `BOOLEAN`, `JSON`, `SECRET` |
| **Admin** | `AutomationRuleType` | `STP`, `FRAUD`, `WORKFLOW` |
| **Auth / Audit** | `AuthAuditEventType` | `LOGIN_PASSWORD`, `LOGIN_SUPER_MASTER_PASSWORD`, `IMPERSONATION_START`, `MASTER_PASSWORD_ROTATED`, `SUPER_ADMIN_OVERRIDE`, `LOGIN_FAILED`, `PASSWORD_CHANGED`, `SESSIONS_REVOKED_ALL`, `USER_DEACTIVATED` |
| **Policy App** | `PolicyApplicationStatus` | `DRAFT`, `SUBMITTED`, `UNDER_REVIEW`, `DOCS_REQUIRED`, `QUOTED`, `QUOTE_ACCEPTED`, `PAYMENT_PENDING`, `PAID`, `ISSUED`, `REJECTED`, `CANCELLED` |
| **Policy App** | `QuoteStatus` | `GENERATED`, `ACCEPTED`, `REJECTED`, `EXPIRED` |
| **Policy App** | `UnderwritingDecision` | `PENDING`, `APPROVED`, `DECLINED`, `NEEDS_INFO` |
| **Policy App** | `PolicyPaymentStatus` | `PENDING`, `PROCESSING`, `SUCCEEDED`, `FAILED`, `REFUNDED` |
| **Policy** | `PolicyLifecycleStatus` | `ACTIVE`, `EXPIRED`, `CANCELLED`, `RENEWED`, `SUSPENDED` |

### 4.2 All 48 Database Tables (By Domain)

#### A. Dynamic RBAC & Identity Domain (6 Tables)

| Table | Purpose | Key Columns & Constraints |
| :--- | :--- | :--- |
| `ModuleMaster` | Tri-level RBAC tree (`1`=Group, `2`=Module, `3`=Right) | `id` (UUID), `name`, `slug` (unique), `type`, `parentId` (self-FK), `level`, `icon`, `route`, `label`, `status` |
| `Role` | Security role container with hierarchy flags | `id`, `name` (unique), `slug` (unique), `description`, `level`, `isSystemAdmin`, `isAdmin`, `systemDefault`, `isSystem` |
| `RolePermission` | Role-to-Right junction | Composite PK `("roleId", "moduleMasterId")`, `onDelete: Cascade` |
| `User` | Platform user account | `id`, `username` (unique), `email` (unique), `passwordHash`, `mustChangePassword`, `tokenVersion`, `isActive`, `deactivatedAt`, `deactivationReason`, `isSuperAdmin` |
| `RefreshToken` | Opaque rotated refresh tokens (SHA-256 hashed) | `id`, `userId` (FK `Cascade`), `tokenHash` (unique), `expiresAt`, `revokedAt`, `replacedByHash`, `ipAddress`, `userAgent` |
| `UserRole` | User-to-Role junction | Composite PK `("userId", "roleId")`, `onDelete: Cascade` |

#### B. Policy Catalog, Applications, Underwriting & Policies (11 Tables)

| Table | Purpose | Key Columns & Constraints |
| :--- | :--- | :--- |
| `PolicyCategory` | Product category master (`AUTO`, `HOME`, `TRAVEL`, etc.) | `id`, `code` (unique), `name`, `icon`, `requiresUnderwriting`, `sortOrder`, `isActive` |
| `VehicleType` | Configurable vehicle/asset sub-types (`CAR`, `BIKE`, `BUS`) | `id`, `categoryId` (FK), `code`, `name`, `icon`, `isActive`; `@@unique([categoryId, code])` |
| `PolicyProduct` | Configurable insurance products & underwriting rules | `id`, `productCode` (unique), `categoryId`, `vehicleTypeId`, `version`, `baseRateAnnual`, `minCoverageAmount`, `maxCoverageAmount`, `defaultDeductible`, `termMonthsOptions`, `requiredDocumentsJson`, `underwritingRulesJson`, `isAssetImageRequired`, `imageRequirementConfig` |
| `PolicyApplication` | End-to-end policy application dossier | `id`, `applicationNumber` (unique), `applicantUserId`, `productId`, `vehicleTypeId`, `status`, `requestedCoverage`, `requestedDeductible`, `termMonths`, `applicantDetailsJson`, `riskDetailsJson`, `version`, `issuedPolicyId`, `archivedAt`, `archivedById`, `archiveReason` |
| `PolicyApplicationDocument` | Uploaded KYC/RC/baseline application files | `id`, `applicationId` (FK `Cascade`), `docType`, `fileName`, `mimeType`, `fileUrl`, `reviewStatus`, `version`, `uploadedById` |
| `InsuranceQuote` | Calculated quote breakdown | `id`, `quoteNumber` (unique), `applicationId` (FK `Cascade`), `status`, `basePremium`, `riskLoading`, `discountAmount`, `taxAmount`, `totalPremium`, `coverageAmount`, `deductible`, `validUntil` |
| `UnderwritingReview` | Underwriter decision & risk loading | `id`, `applicationId` (FK `Cascade`), `reviewerId` (FK), `decision`, `riskScore`, `premiumLoading`, `notes`, `conditionsJson` |
| `PolicyPayment` | Idempotent premium payment record | `id`, `idempotencyKey` (unique), `applicationId` (FK **`Restrict`**), `quoteId`, `amount`, `paymentMethod`, `status`, `gatewayReference`, `paidById` |
| `Policy` | Issued active/historical insurance policy | `id`, `policyNumber` (unique), `policyHolderId`, `productId`, `vehicleTypeId`, `applicationId`, `categoryCode`, `annualPremium`, `lifecycleStatus`, `vehicleVin`, `vehicleMake`, `vehicleModel`, `vehicleYear`, `coverageLimit`, `baseDeductible`, `startDate`, `endDate`, `isActive`, `baselineCaptureStatus`, `baselineImagesJson`, `archivedAt`, `archivedById`, `archiveReason` |
| `PolicyEndorsement` | Mid-term policy modifications | `id`, `policyId` (FK `Cascade`), `endorsementType`, `description`, `premiumDelta`, `changesJson`, `effectiveDate`, `approvedById` |
| `PolicyRenewal` | Policy term renewal history | `id`, `policyId` (FK `Cascade`), `renewalNumber` (unique), `previousEndDate`, `newStartDate`, `newEndDate`, `renewalPremium`, `status`, `renewedById` |

#### C. Claims, Evidence, AI Damage & Bills Domain (9 Tables)

| Table | Purpose | Key Columns & Constraints |
| :--- | :--- | :--- |
| `Claim` | Core claim dossier with OCC lock & archival | `id`, `claimNumber` (unique), `policyId` (FK), `status`, `version`, `incidentDate`, `incidentLatitude`, `incidentLongitude`, `adjusterId`, `archivedAt`, `archivedById`, `archiveReason` |
| `ClaimSupplement` | Supplemental claims, disputes, and appeals | `id`, `claimId` (FK **`Restrict`**), `type`, `status`, `requestedAmount`, `approvedAmount`, `reason`, `reviewerId`, `createdById` |
| `PaymentDisbursement` | Idempotent settlement payout tracking | `id`, `idempotencyKey` (unique), `claimId` (FK **`Restrict`**), `amount`, `payoutMethod`, `status`, `gatewayReference`, `initiatedById` |
| `ClaimEvidence` | Captured images + GPS/sensor + `pgvector` | `id`, `claimId` (FK **`Restrict`**), `fileUrl`, `pHash`, `imageEmbedding` (`vector(512)`), `deviceLatitude`, `deviceLongitude`, `deviceTimestamp`, `isMockLocation`, `captureStep`, `captureSource`, `checksumSha256`, `exceptionReason` |
| `DetectedDamage` | AI/manual bounding-box damage detections | `id`, `claimId` (FK `Cascade`), `evidenceId` (FK `Cascade`), `partType`, `materialType`, `severity`, `confidence`, `boundingBoxJson`, `repairAction`, `isManualAdded` |
| `BillDocument` | Uploaded repair garage invoice | `id`, `claimId` (FK `Cascade`), `fileUrl`, `garageName`, `garageTaxId`, `invoiceNumber`, `invoiceDate`, `totalAmount` |
| `BillLineItem` | OCR-parsed invoice line item | `id`, `billDocumentId` (FK `Cascade`), `rawDescription`, `partType`, `materialType`, `isLabor`, `quantity`, `unitPrice`, `claimedCost`, `ocrConfidence` |
| `AIDamageAssessment` | Structured AI damage summary per claim | `id`, `claimId` (unique FK `Cascade`), `assessmentJson`, `manualReviewReq` |
| `ClaimAmountRevision` | Manual claim payout revision log | `id`, `claimId` (FK **`Restrict`**), `previousAmount`, `revisedAmount`, `reason`, `adjustedById`, `timestamp` |

#### D. Reconciliation, Actuarial, Fraud & Collaboration Domain (9 Tables)

| Table | Purpose | Key Columns & Constraints |
| :--- | :--- | :--- |
| `ReconciliationSummary` | Claim-level invoice vs. AI damage summary | `id`, `claimId` (unique FK `Cascade`), `totalBilledAmount`, `totalApprovedAmount`, `totalPhantomAmount`, `discrepancyCount` |
| `ReconciledLineItem` | Per-line reconciliation decision & override | `id`, `summaryId` (FK `Cascade`), `billLineItemId` (unique FK), `isVerifiedByDamage`, `matchedDamagePart`, `systemDeduction`, `approvedCost`, `isManualOverride`, `overrideReason`, `requiresHumanReview`, `confidence` |
| `ActuarialAssessment` | Deterministic `Decimal` payout breakdown | `id`, `claimId` (unique FK `Cascade`), `grossPartsTotal`, `metalDepreciation`, `plasticDepreciation`, `glassDepreciation`, `totalDepreciation`, `totalLaborApproved`, `applicableDeductible`, `salvageValue`, `netPayout`, `isStpQualified`, `ruleVersion`, `ruleSnapshotJson` |
| `FraudScorecard` | Composite claim fraud score & tier | `id`, `claimId` (unique FK `Cascade`), `compositeScore`, `riskTier`, `notes`, `modelVersion`, `ruleVersion` |
| `FraudIndicator` | Individual triggered fraud signals | `id`, `scorecardId` (FK `Cascade`), `type`, `riskContribution`, `evidenceMetadata`, `isOverridden`, `overrideReason` |
| `ClaimTransitionLog` | Immutable FSM state-change audit history | `id`, `claimId` (FK **`Restrict`**), `fromStatus`, `toStatus`, `reason`, `triggeredById` (FK **`Restrict`**), `timestamp` |
| `ClaimAuditLog` | Field-level claim change audit trail | `id`, `claimId` (FK **`Restrict`**), `userId` (FK **`Restrict`**), `action`, `fieldName`, `oldValue`, `newValue`, `timestamp` |
| `ClaimLock` | Adjuster presence lease per claim | `id`, `claimId` (unique FK `Cascade`), `userId` (FK), `lockedAt`, `expiresAt` |
| `Notification` | Persistent notifications + dedup key | `id`, `userId`, `roleSlug`, `type`, `title`, `message`, `linkUrl`, `isRead`, `dedupKey` (unique), `metadata` |

#### E. Double-Entry Accounting Ledger Domain (4 Tables)

| Table | Purpose | Key Columns & Constraints |
| :--- | :--- | :--- |
| `LedgerAccount` | Chart of Accounts (`1001`, `2001`, `5001`, etc.) | `id`, `accountNumber` (unique), `name`, `type`, `isActive` |
| `LedgerJournalEntry` | Immutable double-entry journal header | `id`, `entryNumber` (unique), `idempotencyKey` (unique), `reversalOfJournalId`, `adjustedFromJournalId`, `claimId`, `description`, `status`, `postedAt`, `postedById`, `voidedAt`, `voidedById`, `voidReason` (DB trigger protected) |
| `LedgerTransactionLine` | Debit/Credit posting lines | `id`, `journalEntryId` (FK **`Restrict`**), `accountId` (FK **`Restrict`**), `type`, `amount` (DB trigger protected) |
| `SettlementVoucher` | Cryptographic settlement voucher | `id`, `claimId` (unique FK **`Restrict`**), `voucherNumber` (unique), `pdfUrl`, `qrHash`, `payoutMethod`, `generatedAt` |

#### F. Master Configuration, Preferences & Tamper-Evident Audit Domain (9 Tables)

| Table | Purpose | Key Columns & Constraints |
| :--- | :--- | :--- |
| `SystemSetting` | Runtime key-value config & master hash | `id`, `key` (unique), `label`, `value`, `valueType`, `category`, `isEditable`, `updatedBy` |
| `SecurityAuditLog` | Hash-chained auth/override/revocation log | `id`, `eventType`, `targetUserId` (FK **`Restrict`**), `actorIdentifier`, `platform`, `metadata`, `sequenceNo` (unique), `previousHash`, `entryHash`, `archivedAt`, `retentionUntil` (append-only trigger) |
| `SystemActivityAuditLog` | Hash-chained global HTTP & field-diff log | `id`, `method`, `path`, `routePattern`, `module`, `entityType`, `entityId`, `action`, `statusCode`, `success`, `durationMs`, `userId`, `username`, `isMasterLogin`, `requestBody`, `oldValues`, `newValues`, `changedFields`, `sequenceNo` (unique), `previousHash`, `entryHash`, `archivedAt`, `retentionUntil` (append-only trigger) |
| `VehiclePartCatalog` | Runtime parts & labor rates | `id`, `partCode` (unique), `partName`, `partType`, `materialType`, `oemBasePrice`, `aftermarketPrice`, `defaultLaborHours`, `laborRatePerHour`, `depreciationOverridePct`, `isActive` |
| `DepreciationRule` | Age- & material-based depreciation rules | `id`, `name`, `materialType`, `minVehicleAgeYears`, `maxVehicleAgeYears`, `depreciationPercent`, `priority`, `isActive` |
| `AutomationRule` | Configurable STP & Fraud thresholds | `id`, `name`, `ruleType`, `metricKey`, `operator`, `thresholdValue`, `riskWeight`, `action`, `isActive` |
| `RepairGarage` | Preferred & blacklisted repair network | `id`, `code` (unique), `name`, `city`, `taxId`, `hourlyLaborRate`, `rating`, `isPreferredNetwork`, `isBlacklisted` |
| `DynamicMenuItem` | Runtime sidebar menu definitions | `id`, `menuKey` (unique), `label`, `navLink`, `icon`, `parentKey`, `requiredPermission`, `sortOrder`, `isVisible`, `isSystem` |
| `UserThemePreference` | Per-user saved theme & UI config | `userId` (PK, FK `Cascade`), `themeConfig` (Json), `createdAt`, `updatedAt` |

---

## 5. Enterprise Tri-Level RBAC & Dynamic Navigation (`ModuleMaster`)

OmniClaim implements the **College-ERP Tri-Level Security Architecture** (`Group → Module → Right`):
- **`ModuleMaster.type = '1'` (Group):** Top-level security group (`Administration`, `Operations`).
- **`ModuleMaster.type = '2'` (Module):** Functional module (`Claims`, `RBAC`, `Ledger`, `Audit`, etc.).
- **`ModuleMaster.type = '3'` (Right):** Granular permission with `<module>:<action>` `slug` (e.g., `claims:read`, `rbac:roles_update`, `ledger:override`).
- **Resolution Flow (`DynamicPermissionsGuard`):** Validates HS256 JWT → checks live `User.isActive` and `User.tokenVersion` → if `isSuperAdmin || isMasterLogin || bypassAllPermissions || roles.includes('SUPER_ADMIN')` grants `['*']` → otherwise unions `ModuleMaster.slug` across `User → UserRole → Role → RolePermission → ModuleMaster` (cached in Redis under `user_permissions:<userId>`).
- **Seeded Baseline:** `55` `ModuleMaster` nodes (**41** rights), **6** roles (`SUPER_ADMIN`, `CLAIMS_ADJUSTER`, `SIU_INVESTIGATOR`, `FINANCE_OFFICER`, `POLICYHOLDER`, `UNDERWRITER`), **27** `DynamicMenuItem` records, and **5** seeded users (`superadmin`, `sarah.jenkins`, `alex.rivera`, etc.).

---

## 6. Complete Backend API Reference (10 Controllers · 132 Routes)

Swagger OpenAPI 3.0 documentation is live at `http://localhost:4000/api/docs`.

| Controller | Prefix | Routes | Key Endpoints & Purpose |
| :--- | :--- | :---: | :--- |
| **`AuthController`** | `/api/v1/auth` | **8** | `POST /login` (15m JWT + `HttpOnly` cookie), `POST /refresh`, `POST /logout`, `POST /logout-all`, `GET /me`, `POST /rotate-master-password`, `POST /change-password`, `GET /security-audit-logs` |
| **`RbacController`** | `/api/v1/rbac` | **15** | `GET /navigation-menu`, `GET /modules` (hierarchical tree), `GET /permissions` (12 grouped modules), `GET /permissions/master` (41 flat rights), `POST /permissions`, `GET/POST/PATCH/DELETE /roles`, `GET/POST /roles/:id/permissions`, `GET /user-permissions`, `GET /users`, `POST /users/:id/roles` |
| **`ClaimsController`** | `/api/v1/claims` | **23** | `GET/POST /`, `GET/PATCH/DELETE /:id` (`DELETE` restricted to empty `DRAFT`), `POST /:id/archive`, `POST /:id/transition`, `POST /:id/reconcile`, `POST /:id/reconcile/override`, `POST /:id/actuarial`, `POST /:id/fraud-evaluate`, `POST /:id/fraud/override`, `POST /:id/settle`, `POST /:id/stp`, `POST /:id/assign`, `POST /:id/lock`, `POST /:id/supplements`, `PATCH /:id/supplements/:supplementId/review`, `POST /:id/reopen`, `GET/POST /:id/evidence`, `POST /:id/evidence/capture`, `POST /:id/evidence/staff-exception`, `GET /:id/evidence/:evidenceId/file` |
| **`LedgerController`** | `/api/v1/ledger` | **4** | `GET /journals`, `GET /trial-balance`, `POST /journals/:id/reverse` (contra voucher + void), `POST /journals/adjustments` (balanced multi-line) |
| **`PolicyApplicationsController`** | `/api/v1` | **24** | Public/Admin catalog (`/policy-catalog/categories`, `/vehicle-types`, `/products` + CRUD), `/policy-applications` CRUD + `/submit`, `/underwriting-review`, `/quote`, `/quotes/:quoteId/accept`, `/pay-and-issue`, `/documents`, `/policies` & `/policies/:id/endorsements`, `/policies/:id/renew` |
| **`AuditController`** | `/api/v1/audit` | **5** | `GET /logs`, `GET /stats`, `GET /integrity/verify` (SHA-256 chain verification), `POST /retention/archive` (≥ 90-day archival), `GET /logs/:id` *(unrestricted `DELETE` removed)* |
| **`SuperAdminController`** | `/api/v1/super-admin` | **46** | `GET /bootstrap`, `GET /overview`, `POST /database/reseed`, `POST /policies/:id/archive`, `POST /claims/:id/force-status`, `DELETE /locks/:claimId`, and runtime CRUD for `settings`, `policies`, `parts`, `depreciation-rules`, `automation-rules`, `garages`, `menus`, `permissions`, `users` (auto-deactivates if historical records exist), `ledger-accounts`, `journals` (`PATCH`/`DELETE` return `409` on posted entries) |
| **`NotificationsController`** | `/api/v1/notifications` | **4** | `GET /`, `PATCH /:id/read`, `POST /read-all`, `@Sse('stream')` real-time stream |
| **`ThemeController`** | `/api/v1/theme` | **2** | `GET /preference`, `PUT /preference` |
| **`WebhookController`** | `/api/v1/webhooks` | **1** | `POST /ai-completion` (canonical HMAC-SHA256 verified callback) |

---

## 7. Frontend Web Portal (`apps/web` · Port `2211` · 23 Pages)

Configured in [apps/web/package.json](file:///c:/personal/bansi/OmniClaim/apps/web/package.json) (`next dev --port 2211` / `next start --port 2211`) with in-memory access tokens and `credentials: 'include'` cookie refresh in [api-client.ts](file:///c:/personal/bansi/OmniClaim/apps/web/lib/api-client.ts).

| Route | Purpose |
| :--- | :--- |
| `/` | Executive Operations Dashboard & KPI telemetry |
| `/login` | Standard & Super Master Password authentication portal |
| `/claims` | Claims Command Center (`DataGrid`, create/edit, archive non-draft claims, delete empty drafts) |
| `/claims/[id]` | Full Claim Dossier (`DamageCanvas`, `CarWireframe`, `LiveCameraCapture`, `ReconciliationTable`, `ActuarialWaterfall`, `FraudScorecard`, FSM transitions, balanced settlement) |
| `/policies` | Policy Registry & Lifecycle Management |
| `/policies/apply` | Multi-step Policy Application, Quote & Pay-and-Issue Wizard |
| `/underwriting` | Underwriting Review Queue |
| `/ledger` | Double-Entry Financial Ledger (Immutable `POSTED` status, **Contra Reversal** modal, **Balanced Adjustment** modal, Chart of Accounts) |
| `/audit` | Global HTTP & Field-Diff Audit Explorer, Presence Leases, Security Audits, & **Verify Tamper-Evident Chain** |
| `/super-admin` | Super Admin Command Console (Settings, Master Password rotation, Security logs, Master CRUD tabs) |
| `/admin/rbac`, `/admin/roles`, `/admin/roles/[id]/rights`, `/admin/users` | Tri-Level RBAC Explorer, Role Management, Rights Matrix Accordion & User Role Assignment |
| `/master-setup` + 8 Sub-Routes | Dedicated Master Setup portals: `/categories`, `/vehicle-types`, `/products`, `/parts`, `/garages`, `/roles`, `/users`, `/permissions` |

---

## 8. AI Perception Microservice (`apps/ai-service`) & Mobile App (`apps/mobile`)

- **FastAPI AI Service (`apps/ai-service`, Port `8000`):**
  - `GET /health`: Service health probe.
  - `POST /api/v1/analyze/claim` (`202 Accepted`): Runs async YOLOv8 damage detection (`yolo_service.py`), PaddleOCR invoice extraction (`ocr_service.py`), and CLIP 512-dim perceptual embeddings (`feature_service.py`), then dispatches a sorted canonical JSON payload signed with `HMAC-SHA256` (`x-omniclaim-signature`) to `POST /api/v1/webhooks/ai-completion`.
  - `POST /api/v1/verify-asset-image` & `POST /api/v1/compare-baseline`: Asset view verification and pre-policy vs. post-loss baseline comparison (`asset_verifier.py`).
- **Expo Mobile App (`apps/mobile`):**
  - Guided 6-angle camera capture (`GuidedCameraScreen.tsx`) with hardware GPS/gyroscope validation (`sensor-validator.ts`), offline retry queue (`offline-queue.ts`), and live claim status tracker (`ClaimTrackerScreen.tsx`).

---

## 9. Role-by-Role Operations & User Guide

| Role | Slug | Core Responsibilities & Permissions |
| :--- | :--- | :--- |
| **Super Administrator** | `SUPER_ADMIN` | Full platform access (`['*']` bypass), Super Master Password login/rotation, RBAC & dynamic menu configuration, retention archival, master CRUD |
| **Senior Claims Adjuster** | `CLAIMS_ADJUSTER` | Triage claims, inspect AI damages/bills, override reconciliation items, approve/reject claims, review underwriting (`claims:*`, `underwriting:*`, `policies:read`) |
| **SIU Fraud Investigator** | `SIU_INVESTIGATOR` | Inspect fraud scorecards, `pgvector` duplicates & GPS anomalies, override/flag fraud indicators, review audit logs (`fraud:*`, `audit:read`) |
| **Finance & Settlement Officer** | `FINANCE_OFFICER` | Execute final claim settlement (`claims:settle` + `ledger:post`), post balanced adjustments, execute contra reversals, export GAAP ledger (`ledger:*`, `reports:export`) |
| **Underwriter** | `UNDERWRITER` | Review referred policy applications, apply risk loadings/conditions, approve or decline applications |
| **Policyholder / Claimant** | `POLICYHOLDER` | Apply for policies, accept quotes, submit claims & supplements, view own claims (`claims:read`, `claims:create`, `policies:apply`, `policies:read`) |

---

## 10. Setup, Migrations, Testing & Verification Matrix

### Quick Start Commands

```powershell
# 1. Install dependencies
pnpm install

# 2. Apply migrations & generate Prisma client (Neon PgBouncer safe)
$env:PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK="1"
pnpm --filter @omniclaim/database db:migrate:deploy
pnpm --filter @omniclaim/database db:generate

# 3. Build all 5 TypeScript workspaces
pnpm build

# 4. Run API & Web servers
pnpm --filter @omniclaim/api start:prod   # http://localhost:4000 (Swagger: /api/docs)
pnpm --filter @omniclaim/web start        # http://localhost:2211
```

### Verified Test & Build Status

| Suite / Check | Command | Latest Observed Result |
| :--- | :--- | :--- |
| **Prisma Migrations** | `pnpm --filter @omniclaim/database db:migrate:status` | **15/15 migrations applied**, schema up to date |
| **Full Monorepo Build** | `pnpm build` | **4/4 build tasks passed**, **25/25 Next.js routes** built |
| **API Jest Unit & Security Suites** | `pnpm --filter @omniclaim/api test` | **11/11 suites passed · 64/64 tests passed** (`actuarial`, `audit-ledger-immutability`, `audit-logging`, `auth-session-revocation`, `database-migration-seed`, `evidence-capture`, `fsm-concurrency`, `ledger`, `policy-application`, `scenarios`, `super-admin-auth`) |
| **Live E2E Cross-Check** | Live API (`4000`) + Neon DB + Web (`2211`) | **65/65 checks passed · 0 failed** (Auth/CORS `2211`, RBAC, Policy Application/Quote, Claims FSM/OCC/Archival, Ledger Trial Balance, SHA-256 Audit Chain Integrity, Webhook HMAC, Theme, Notifications, and all 23 Next.js pages on port `2211`) |
