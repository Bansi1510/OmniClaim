# OmniClaim — Complete All-in-One Project Documentation

> **Single-File Master Reference** covering the entire **OmniClaim** monorepo: architecture, database schema (48 models, 17 enums, 14 migrations), College-ERP Tri-Level RBAC (41 permissions, 6 roles, 27 dynamic menus), all 123+ NestJS REST & SSE APIs, Next.js 15 frontend (25 routes), FastAPI AI perception engine, Expo mobile app, role-by-role user guide, deployment runbooks, testing, and troubleshooting.

---

## Table of Contents

1. [Project Overview & Technology Stack](#1-project-overview--technology-stack)
2. [Monorepo Structure & Workspace Map](#2-monorepo-structure--workspace-map)
3. [System Architecture & Core Domain Engines](#3-system-architecture--core-domain-engines)
4. [Database Schema, Migrations & Seeding (`packages/database`)](#4-database-schema-migrations--seeding-packagesdatabase)
5. [Enterprise Tri-Level RBAC & Dynamic Navigation (`ModuleMaster`)](#5-enterprise-tri-level-rbac--dynamic-navigation-modulemaster)
6. [Complete Backend API Reference (`apps/api`)](#6-complete-backend-api-reference-appsapi)
7. [Frontend Web Portal Architecture (`apps/web`)](#7-frontend-web-portal-architecture-appsweb)
8. [AI Perception Microservice (`apps/ai-service`) & Mobile App (`apps/mobile`)](#8-ai-perception-microservice-appsai-service--mobile-app-appsmobile)
9. [Role-by-Role User & Operations Guide](#9-role-by-role-user--operations-guide)
10. [Environment Setup, Deployment, Testing & Troubleshooting](#10-environment-setup-deployment-testing--troubleshooting)

---

## 1. Project Overview & Technology Stack

**OmniClaim** is an enterprise insurance lifecycle platform designed for **Policy Product Configuration**, **Policy Application & Underwriting**, **Guided Evidence Capture**, **Multi-Modal AI Damage & Invoice Reconciliation**, **Actuarial Payout Valuation**, **Fraud & `pgvector` Similarity Detection**, **Straight-Through Processing (STP)**, **Double-Entry GAAP Financial Accounting**, **Persistent Real-Time Notifications**, and **Runtime-Configurable Tri-Level RBAC**.

All operational and administrative data—roles, rights, sidebar menus, categories, vehicle types, policy products, parts pricing, depreciation rules, STP/fraud rules, repair garages, and settings—is persisted in PostgreSQL and editable live through the UI without code deployments.

### Platform Inventory & Stack

| Layer | Technology | Scale / Capabilities |
| :--- | :--- | :--- |
| **Monorepo** | Turborepo 2.3 + pnpm 9.15 | 4 applications (`api`, `web`, `ai-service`, `mobile`) + 2 shared packages (`database`, `shared-types`) |
| **Database** | PostgreSQL 16 + `pgvector` + Prisma 6 | **48 Models**, **17 Enums**, **14 Forward-Only Migrations**, TS & JSON idempotent seeders |
| **Core Backend** | NestJS 10 + Express + Swagger + `decimal.js` | **19 Modules**, **9 Controllers**, **123+ REST & SSE Endpoints**, HS256 JWT + Refresh Rotation, RFC 7807 + `409 DEPENDENCY_EXISTS` |
| **Cache & Locks** | Redis 7 (`ioredis`) + Automatic In-Memory Fallback | RBAC permission cache (`3600s` TTL) & adjuster presence leases (`ClaimLock`) |
| **Web Portal** | Next.js 15 (App Router) + React 19 + Tailwind CSS + TanStack Table v8 | **25 Routes** (including 8 dedicated `/master-setup/*` portals), Enterprise `DataGrid`, `ConfirmDeleteModal`, `ToastProvider`, `GlobalLoader` |
| **AI Service** | Python FastAPI + YOLOv8 + PaddleOCR + Pydantic v2 | Async multi-modal damage detection, OCR bill parsing, 512-dim `pgvector` embeddings, baseline verification, HMAC-SHA256 webhooks |
| **Mobile App** | Expo 52 + React Native 0.76 | Guided sensor-validated camera capture (`expo-camera`, `expo-location`, `expo-sensors`), offline sync queue, live claim tracker |
| **Testing & QA** | Jest + `ts-jest` + `pytest` | **9 API Jest Suites (54/54 tests passing)** + FastAPI inference/HMAC tests + strict `tsc` across all TS workspaces |

---

## 2. Monorepo Structure & Workspace Map

```text
OmniClaim/
├── apps/
│   ├── api/                                  # NestJS 10 Core API Gateway (Port 4000, Swagger at /api/docs)
│   │   ├── src/
│   │   │   ├── main.ts                       # CORS, 15MB body parser, ValidationPipe, GlobalHttpExceptionFilter, Swagger
│   │   │   ├── common/
│   │   │   │   ├── decorators/               # @RequirePermissions, @CurrentUser
│   │   │   │   ├── exceptions/               # DependencyConflictException (HTTP 409 DEPENDENCY_EXISTS)
│   │   │   │   ├── filters/                  # GlobalHttpExceptionFilter (RFC 7807 + custom conflict fields)
│   │   │   │   └── guards/                   # DynamicPermissionsGuard (HS256 JWT + RBAC cache + Super Admin bypass)
│   │   │   └── modules/                      # 19 domain modules:
│   │   │       ├── actuarial/                # decimal.js statutory depreciation, deductible & payout waterfall
│   │   │       ├── ai-client/                # AI microservice client namespace
│   │   │       ├── audit/                    # Global HTTP activity interceptor & /api/v1/audit endpoints
│   │   │       ├── auth/                     # PBKDF2-SHA512 login, HS256 JWT, refresh rotation, change/master password
│   │   │       ├── claims/                   # Claims CRUD, evidence capture, supplements, reopen, presence locks
│   │   │       ├── fraud/                    # Multi-modal fraud scorecard, pgvector similarity & SIU overrides
│   │   │       ├── fsm/                      # ClaimFsmService (strict state matrix + OCC version check)
│   │   │       ├── ledger/                   # Double-entry zero-sum GAAP journal & settlement voucher engine
│   │   │       ├── notifications/            # Persistent Notification DB records + RxJS SSE /stream
│   │   │       ├── policy-applications/      # Policy catalog, applications, underwriting, quotes, pay-and-issue, lifecycle
│   │   │       ├── prisma/                   # PrismaService & DatabaseBootstrapService (idempotent boot seed)
│   │   │       ├── queues/                   # Async processing module
│   │   │       ├── rbac/                     # Tri-level ModuleMaster tree, roles, permissions, dynamic nav menu
│   │   │       ├── reconciliation/           # AI damage vs. OCR garage bill phantom-item reconciliation & overrides
│   │   │       ├── redis/                    # RedisService with automatic in-memory fallback
│   │   │       ├── stp/                      # Straight-Through Processing threshold evaluator
│   │   │       ├── super-admin/              # /bootstrap snapshot & runtime CRUD for all master tables
│   │   │       ├── theme/                    # Per-user Light/Dark theme persistence
│   │   │       └── webhooks/                 # HMAC-SHA256 sorted canonical JSON AI completion callback
│   │   └── test/                             # 9 Jest unit/integration spec files (54 tests)
│   ├── web/                                  # Next.js 15 App Router Web Portal (Port 3000)
│   │   ├── app/                              # 25 App Router pages (/login, /claims, /policies, /master-setup/*, /admin/*, etc.)
│   │   ├── components/
│   │   │   ├── auth/                         # Can, RequirePageAccess
│   │   │   ├── claims/                       # DamageCanvas, CarWireframe, LiveCameraCapture, ReconciliationTable, ActuarialWaterfall, FraudScorecard
│   │   │   ├── common/                       # DataGrid, GridActionMenu, ConfirmDeleteModal, ToastProvider, GlobalLoader, Breadcrumb
│   │   │   ├── layout/                       # AppShell (auth guard, header, notifications, password modal), Sidebar
│   │   │   ├── master-setup/                 # MasterSetupView (8 dedicated sections with modals & dependency-safe delete)
│   │   │   └── super-admin/                  # Master CRUD tabs
│   │   ├── hooks/                            # use-dynamic-store.tsx, use-permissions.tsx, use-role-scope.ts
│   │   └── lib/                              # api-client.ts (auto refresh rotation + errorData), theme-constants.ts
│   ├── ai-service/                           # FastAPI Python AI Perception Microservice (Port 8000)
│   │   ├── app/
│   │   │   ├── main.py                       # FastAPI app, /health, /api/v1 router
│   │   │   ├── core/                         # config.py, security.py (HMAC-SHA256 sort_keys canonical signing)
│   │   │   ├── routers/inference.py          # /analyze/claim (202), /verify-asset-image, /compare-baseline
│   │   │   ├── schemas/                      # inference.py, asset_verification.py
│   │   │   └── services/                     # yolo_service.py, ocr_service.py, feature_service.py, asset_verifier.py
│   │   └── tests/test_inference.py           # pytest suite
│   └── mobile/                               # Expo 52 / React Native 0.76 Claimant & Field App
│       └── src/
│           ├── screens/                      # LoginScreen, GuidedCameraScreen, ClaimTrackerScreen, SuperAdminDashboardScreen
│           └── services/                     # mobile-store.tsx, offline-queue.ts, sensor-validator.ts
├── packages/
│   ├── database/                             # Prisma 6 Schema (48 models, 17 enums), 14 migrations, seeders
│   │   ├── prisma/schema.prisma
│   │   ├── prisma/migrations/                # 14 forward-only SQL migrations
│   │   ├── src/seed-engine.ts                # Full idempotent TypeScript master seeder
│   │   ├── scripts/generate-seeder.js        # Live DB -> seeders/data/*.json exporter
│   │   └── seeders/                          # 01-menus, 02-permissions, 03-module-master, run-seeders + 12 JSON files
│   └── shared-types/                         # Shared TypeScript DTOs, enums & constants (@omniclaim/shared-types)
├── docs/                                     # Modular topic-specific docs
├── docker-compose.yml                        # Local pgvector/pg16, redis:7-alpine, localstack S3
├── turbo.json                                # Turborepo pipeline config
└── package.json                              # Workspace root scripts
```

---

## 3. System Architecture & Core Domain Engines

### 3.1 High-Level System Architecture

```mermaid
flowchart TB
    subgraph Clients["Client Applications"]
        Web["Next.js 15 Web Portal\n(apps/web :3000)"]
        Mobile["Expo 52 Mobile App\n(apps/mobile)"]
    end

    subgraph Core["NestJS 10 Core API Gateway (apps/api :4000)"]
        Guard["DynamicPermissionsGuard\nHS256 JWT + RBAC Cache"]
        Filter["GlobalHttpExceptionFilter\nRFC 7807 + 409 Conflict Fields"]
        Audit["ActivityAuditInterceptor\nGlobal Request Telemetry"]
        Engines["Domain Engines:\nPolicy · Claims FSM · Reconciliation · Actuarial\nFraud/pgvector · STP · GAAP Ledger · Notifications · RBAC"]
    end

    subgraph AI["FastAPI AI Perception Engine (:8000)"]
        FastAPI["YOLOv8 + PaddleOCR +\n512-dim Embeddings + Baseline Verifier"]
    end

    subgraph Persistence["Storage & Cache"]
        PG[("PostgreSQL 16 + pgvector\n48 Models · 17 Enums")]
        Redis[("Redis 7\n(Auto In-Memory Fallback)")]
        Media["Cloudinary / Local Evidence Storage"]
    end

    Web -->|REST + SSE + Bearer JWT| Guard
    Mobile -->|REST + Offline Queue| Guard
    Guard --> Engines
    Engines --> Filter
    Engines --> Audit
    Engines --> PG
    Engines --> Redis
    Engines --> Media
    Engines -->|POST /api/v1/analyze/claim| FastAPI
    FastAPI -->|HMAC-SHA256 POST /api/v1/webhooks/ai-completion| Engines
```

### 3.2 Authentication, Refresh Rotation & RBAC Request Lifecycle

```mermaid
sequenceDiagram
    participant UI as Web / Mobile Client
    participant API as NestJS Gateway
    participant Guard as DynamicPermissionsGuard
    participant Cache as Redis / Memory Cache
    participant DB as PostgreSQL (Prisma)

    UI->>API: POST /api/v1/auth/login (identifier, password)
    API->>DB: Verify PBKDF2-SHA512 (User password OR Super Master Password)
    API->>DB: Store SHA-256 RefreshToken (7d TTL) + SecurityAuditLog
    API-->>UI: 201 { accessToken (HS256, 24h), refreshToken, authMethod, user }

    UI->>API: GET /api/v1/super-admin/bootstrap (Authorization: Bearer <jwt>)
    API->>Guard: Verify HS256 HMAC signature & exp
    Guard->>Cache: Lookup user_permissions:<userId>
    alt Cache Miss
        Guard->>DB: User -> UserRole -> Role -> RolePermission -> ModuleMaster
        Guard->>Cache: Cache slugs (TTL 3600s)
    end
    Guard-->>API: Allow (wildcard '*' for Super Admin / Master Login)
    API-->>UI: 200 Live PostgreSQL Workspace Snapshot

    Note over UI,API: Automatic Single-Flight Token Refresh on 401
    UI->>API: POST /api/v1/auth/refresh { refreshToken }
    API->>DB: Rotate RefreshToken (revoked token reuse revokes all user tokens)
    API-->>UI: 201 { accessToken, refreshToken, user }
    UI->>API: Transparently retry failed request
```

**Security Highlights:**
- **Password Storage**: PBKDF2-HMAC-SHA512 (`100,000` iterations, 64-byte key) compared via `crypto.timingSafeEqual`.
- **Refresh Reuse Detection**: Re-presenting a revoked refresh token immediately revokes all active tokens for that user.
- **No Fake Client Sessions**: `PermissionsProvider` verifies live JWT claims on mount; unauthenticated or expired sessions clear storage and redirect cleanly to `/login`.
- **First-Login Password Hygiene**: Newly admin-created accounts receive an auto-generated unique username, common initial password (`OmniClaim@123`), and `mustChangePassword: true` forcing a password change modal upon login.

### 3.3 Claims Finite State Machine (`ClaimFsmService`)

Every transition validates allowed edges, checks **optimistic concurrency control (`Claim.version`)** (`409 Conflict` on version mismatch), and records an immutable `ClaimTransitionLog`:

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> SUBMITTED
    SUBMITTED --> TRIAGE_PENDING
    SUBMITTED --> REJECTED
    TRIAGE_PENDING --> AI_PROCESSING
    TRIAGE_PENDING --> MANUAL_REVIEW
    TRIAGE_PENDING --> APPROVED
    TRIAGE_PENDING --> REJECTED
    AI_PROCESSING --> MANUAL_REVIEW
    AI_PROCESSING --> APPROVED
    AI_PROCESSING --> REJECTED
    MANUAL_REVIEW --> APPROVED
    MANUAL_REVIEW --> REJECTED
    APPROVED --> SETTLED
    APPROVED --> MANUAL_REVIEW
    SETTLED --> CLOSED
    SETTLED --> MANUAL_REVIEW : Reopen (claims:approve)
    REJECTED --> MANUAL_REVIEW : Reopen / Appeal
    CLOSED --> [*]
```

### 3.4 Policy Application Lifecycle (`PolicyApplicationsService`)

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> SUBMITTED
    SUBMITTED --> UNDERWRITING : Category requires underwriting
    SUBMITTED --> QUOTED : Instant-issue category
    UNDERWRITING --> DOCS_REQUIRED : NEEDS_INFO
    DOCS_REQUIRED --> SUBMITTED : Documents uploaded
    UNDERWRITING --> QUOTED : APPROVED (auto-quote)
    UNDERWRITING --> REJECTED : DECLINED
    QUOTED --> ACCEPTED : Quote accepted
    QUOTED --> REJECTED : Quote declined
    ACCEPTED --> PAID : Idempotent PolicyPayment
    PAID --> ISSUED : Policy issued automatically
    ISSUED --> [*]
```

### 3.5 Core Automated Engines

1. **Phantom-Bill Reconciliation (`ReconciliationService`)**: Matches OCR-parsed `BillLineItem` rows against AI-detected `DetectedDamage` entries. Unverified ("phantom") parts receive automated deductions and rejection reasons; adjusters with `claims:override_reconciliation` may override lines with mandatory logged justifications (`ClaimAuditLog`).
2. **Actuarial Valuation (`ActuarialService`)**: Uses `decimal.js` for exact monetary precision: resolves active `DepreciationRule` brackets by `MaterialType` & vehicle age, computes `max(0, grossParts - totalDepreciation + laborApproved - deductible)` capped at `policy.coverageLimit`, and writes `ActuarialAssessment`.
3. **Fraud Scorecard & `pgvector` Similarity (`FraudEngineService`)**: Combines perceptual image similarity embeddings (`pgvector`), garage blacklists, phantom deduction ratios, and configurable `AutomationRule` (`FRAUD`) weights into a `0..100` `compositeScore` and `FraudRiskTier` (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`). SIU investigators (`fraud:override`) can waive indicators with audited reasons.
4. **Straight-Through Processing (`StpRuleEngineService`)**: Evaluates `AutomationRule` (`STP`) criteria (e.g., low fraud score, zero phantom items, payout below cap) to fast-track low-risk claims.
5. **Double-Entry GAAP Financial Ledger (`LedgerService`)**: Atomically posts balanced debits/credits (`Σ Debits === Σ Credits`) using idempotency key `SETTLE-<claimId>`, issuing `LedgerJournalEntry`, `LedgerTransactionLine`, `SettlementVoucher`, and `PaymentDisbursement`.
6. **Persistent Notifications (`NotificationsModule`)**: Persists alerts in `Notification` and pushes real-time events via RxJS SSE (`GET /api/v1/notifications/stream`) alongside REST polling & mark-read endpoints.
7. **Referential Integrity & RFC 7807 Errors (`DependencyConflictException` + `GlobalHttpExceptionFilter`)**: Deleting parent records with active children (Roles with users, Categories with vehicle types/products, Vehicle Types with products, Products with policies/applications) throws `HTTP 409` with `errorCode: "DEPENDENCY_EXISTS"`, `parentType`, `parentName`, `childType`, `childCount`, and `childManagementPath` preserved intact in the RFC 7807 response body.

---

## 4. Database Schema, Migrations & Seeding (`packages/database`)

- **Engine:** PostgreSQL 16 + `pgvector` extension (`Prisma 6.3.1` / `6.19.3`)
- **Schema Source:** `packages/database/prisma/schema.prisma`
- **Live Verification:** **48 Models**, **17 Enums**, **14 Forward-Only Migrations**, **0 missing columns / 0 schema drift**

### 4.1 Entity Relationship Diagram

```mermaid
erDiagram
    ModuleMaster ||--o{ ModuleMaster : "parent -> children (Group->Module->Right)"
    ModuleMaster ||--o{ RolePermission : "grants"
    Role ||--o{ RolePermission : "has"
    Role ||--o{ UserRole : "assigned to"
    User ||--o{ UserRole : "holds"
    User ||--o{ RefreshToken : "rotates"
    User ||--o{ Notification : "receives"
    User ||--o| UserThemePreference : "prefers"
    User ||--o{ Policy : "owns"
    User ||--o{ PolicyApplication : "submits"

    PolicyCategory ||--o{ VehicleType : "classifies"
    PolicyCategory ||--o{ PolicyProduct : "offers"
    VehicleType ||--o{ PolicyProduct : "targets"
    PolicyProduct ||--o{ PolicyApplication : "quoted by"
    PolicyApplication ||--o{ InsuranceQuote : "produces"
    PolicyApplication ||--o{ UnderwritingReview : "reviewed by"
    PolicyApplication ||--o{ PolicyPayment : "paid via"

    Policy ||--o{ Claim : "covers"
    Claim ||--o{ ClaimEvidence : "captures"
    Claim ||--o{ DetectedDamage : "identifies"
    Claim ||--o{ BillDocument : "attaches"
    BillDocument ||--o{ BillLineItem : "parses"
    Claim ||--o| ReconciliationSummary : "reconciles"
    Claim ||--o| ActuarialAssessment : "values"
    Claim ||--o| FraudScorecard : "scores"
    Claim ||--o{ ClaimSupplement : "supplements"
    Claim ||--o{ LedgerJournalEntry : "settles"
    Claim ||--o| SettlementVoucher : "disburses"
```

### 4.2 Complete Catalog of All 48 Prisma Models

| Domain | Models | Purpose |
| :--- | :--- | :--- |
| **RBAC & Identity (6)** | `ModuleMaster`, `Role`, `RolePermission`, `User`, `UserRole`, `RefreshToken` | Tri-level `Group->Module->Right` tree, hierarchical roles, accounts (`mustChangePassword`), rotating refresh tokens |
| **Policy Catalog & Lifecycle (11)** | `PolicyCategory`, `VehicleType`, `PolicyProduct`, `PolicyApplication`, `PolicyApplicationDocument`, `InsuranceQuote`, `UnderwritingReview`, `PolicyPayment`, `Policy`, `PolicyEndorsement`, `PolicyRenewal` | Configurable multi-line product catalog, underwriting dossiers, quotes, idempotent payment/issuance, endorsements, renewals |
| **Claims & Evidence (7)** | `Claim`, `ClaimEvidence`, `DetectedDamage`, `ClaimSupplement`, `ClaimTransitionLog`, `ClaimAuditLog`, `ClaimLock` | Claims aggregate (`version` OCC), live camera evidence + `pgvector` embeddings, YOLO damages, supplements, transition/field logs, presence locks |
| **Billing, AI & Risk (9)** | `BillDocument`, `BillLineItem`, `ReconciliationSummary`, `ReconciledLineItem`, `ActuarialAssessment`, `AIDamageAssessment`, `ClaimAmountRevision`, `FraudScorecard`, `FraudIndicator` | OCR garage estimates, phantom-bill deductions/overrides, `decimal.js` payout waterfall, baseline comparison, payout revisions, fraud signals |
| **GAAP Ledger (5)** | `LedgerAccount`, `LedgerJournalEntry`, `LedgerTransactionLine`, `SettlementVoucher`, `PaymentDisbursement` | Chart of Accounts, balanced debit/credit journal vouchers, settlement vouchers & disbursement records |
| **Master Data, UI & Audit (10)** | `DynamicMenuItem`, `VehiclePartCatalog`, `DepreciationRule`, `AutomationRule`, `RepairGarage`, `SystemSetting`, `UserThemePreference`, `Notification`, `SecurityAuditLog`, `SystemActivityAuditLog` | Sidebar menus (27), part pricing, age/material depreciation, STP/Fraud rules, garages, runtime settings, theme prefs, notifications, security & HTTP telemetry logs |

### 4.3 All 17 PostgreSQL Enums

`ClaimStatus`, `VehiclePartType`, `MaterialType`, `DamageSeverity`, `FraudRiskTier`, `FraudIndicatorType`, `LedgerAccountType`, `LedgerEntryType`, `JournalStatus`, `SettingValueType`, `AutomationRuleType`, `AuthAuditEventType`, `PolicyApplicationStatus`, `QuoteStatus`, `UnderwritingDecision`, `PolicyPaymentStatus`, `PolicyLifecycleStatus`.

### 4.4 All 14 Forward-Only Migrations

> **Rule:** Never run `prisma migrate reset` or truncate live business tables. Always create additive forward-only migrations.

| # | Migration Name | Changes Applied |
| :--- | :--- | :--- |
| 1 | `20261126000000_init_omniclaim_enterprise` | Enables `pgvector` extension; creates initial 30 enterprise tables & 12 enums |
| 2 | `20261126010000_add_system_activity_audit_log` | Adds `SystemActivityAuditLog` + 6 performance indexes |
| 3 | `20261127000000_phase1_enterprise_hardening` | Adds `RefreshToken`, `ClaimSupplement`, `PaymentDisbursement` |
| 4 | `20261127010000_add_policy_application_system` | Adds `PolicyCategory`, `PolicyProduct`, `PolicyApplication`, quotes, underwriting, endorsements, renewals |
| 5 | `20261127020000_feature1_camera_and_feature2_vehicle_types` | Adds `VehicleType` and live camera evidence capture fields |
| 6 | `20261127030000_user_must_change_password` | Adds `User.mustChangePassword` boolean |
| 7 | `20261127040000_feature_asset_image_and_ai_assessment` | Adds `AIDamageAssessment`, `ClaimAmountRevision`, `UserThemePreference` |
| 8 | `20261127040000_permission_group_name` | Adds `groupName` grouping column |
| 9 | `20261129000000_phase_b_claims_and_notifications` | Adds `Notification` table + Phase B bill/supplement review columns |
| 10 | `20261129010000_permission_display_name` | Adds human-readable `displayName` support |
| 11 | `20261129020000_module_master_college_erp` | Adds `ModuleMaster` hierarchy table + `Role` hierarchy flags (`level`, `isSystemAdmin`, `isAdmin`, `systemDefault`) |
| 12 | `20261129030000_role_permission_module_master_id` | Adds `RolePermission.moduleMasterId` column & index |
| 13 | `20261201000000_role_permission_pk_module_master` | Backfills `moduleMasterId`, relaxes legacy `permissionId` NOT NULL, aligns PK `("roleId", "moduleMasterId")` & FK to `ModuleMaster(id)` |
| 14 | `20261201010000_user_theme_preference_timestamps` | Adds `UserThemePreference.createdAt` & `updatedAt` columns |

### 4.5 Idempotent Seeding System

1. **Master TypeScript Seeder (`packages/database/src/seed-engine.ts`)**: Runs via `pnpm --filter @omniclaim/database db:seed` or automatically on API startup (`AUTO_SEED_ON_BOOT=true`). Upserts `ModuleMaster` (Group→Module→Right), 6 roles, 5 users, 8 settings, menus, parts, depreciation rules, automation rules, garages, ledger accounts, policy catalog, policies, claims, journals, and audit logs without duplicates.
2. **Modular College-ERP Seeders (`packages/database/seeders/`)**:
   - `01-menus.seeder.js` — Idempotently seeds all **27** sidebar `DynamicMenuItem` rows from `data/dynamic_menus.json`.
   - `02-permissions.seeder.js` — Upserts all **41** `ModuleMaster` rights (`Group -> Module -> Right`), ensures `SUPER_ADMIN` holds all rights, and syncs `data/permissions.json`.
   - `03-module-master.seeder.js` — Upserts the full **55-node `ModuleMaster` tree** (`2` Groups + `12` Modules + `41` Rights).
   - `run-seeders.js` — Runs all 12 JSON seed snapshots (`permissions`, `roles`, `role_permissions`, `dynamic_menus`, `policy_categories`, `vehicle_types`, `policy_products`, `vehicle_parts`, `depreciation_rules`, `automation_rules`, `repair_garages`, `system_settings`).
   - `scripts/generate-seeder.js` — Exports live PostgreSQL tables cleanly (without timestamps) back into `seeders/data/*.json`.

---

## 5. Enterprise Tri-Level RBAC & Dynamic Navigation (`ModuleMaster`)

OmniClaim implements the **College-ERP Standard Tri-Level RBAC** (`Group -> Module -> Right`):

- **Level 1 — Group (`type = "1"`, `level = 1`)**: `Operations`, `Administration` (`slug`: `group:<name>`).
- **Level 2 — Module (`type = "2"`, `level = 2`)**: Child of a Group (`slug`: `module:<name>`).
- **Level 3 — Right (`type = "3"`, `level = 3`)**: Leaf permission (`slug`: `<module>:<action>`, lowercase `snake_case`, child of its Module).
- **Inheritance & Bypass**: Users only hold Roles (`UserRole`); permissions resolve as the union of all `RolePermission -> ModuleMaster.slug` across assigned roles. `User.isSuperAdmin`, `SUPER_ADMIN` role, or `isMasterLogin` resolves to `['*']` and bypasses all permission checks.
- **Cache Invalidation**: Any permission, role-permission, or user-role mutation immediately invalidates Redis (`user_permissions:*` / `user_permissions:<userId>`).

### 5.1 Complete Catalog of All 41 Seeded Permissions

#### Group 1: `Operations` (7 Modules · 25 Rights)

| Module | Permission Slug | Description |
| :--- | :--- | :--- |
| `POLICIES` | `policies:apply` | Apply for new insurance policies, upload docs, and pay quotes |
| `POLICIES` | `policies:read` | View own or portfolio issued policies, endorsements, and renewals |
| `UNDERWRITING` | `underwriting:review` | Inspect pending policy applications and risk dossiers |
| `UNDERWRITING` | `underwriting:approve` | Approve, request documents, or decline policy applications |
| `UNDERWRITING` | `products:manage` | Configure insurance policy categories, products, and pricing plans |
| `CLAIMS` | `claims:read` | View claims list and detail views |
| `CLAIMS` | `claims:create` | Submit new insurance claims |
| `CLAIMS` | `claims:update` | Modify claim details and metadata |
| `CLAIMS` | `claims:delete` | Delete claims from triage queue |
| `CLAIMS` | `claims:triage` | Perform initial claim triage and queue dispatch |
| `CLAIMS` | `claims:approve` | Grant formal adjuster approval for settlement |
| `CLAIMS` | `claims:reject` | Formal claim rejection with dispute reason |
| `CLAIMS` | `claims:settle` | Execute final financial claim settlement and voucher creation |
| `RECONCILIATION` | `claims:override_reconciliation` | Manually override AI-detected phantom items |
| `FRAUD` | `fraud:read` | View fraud scorecards, indicators, and vector similarity reports |
| `FRAUD` | `fraud:flag` | Create manual SIU fraud flags |
| `FRAUD` | `fraud:investigate` | Mark claim for deep SIU audit |
| `FRAUD` | `fraud:override` | Override triggered fraud flags with documented justification |
| `LEDGER` | `ledger:read` | Inspect general ledger journals and balance sheets |
| `LEDGER` | `ledger:post` | Post manual or automated double-entry journal vouchers |
| `LEDGER` | `ledger:reconcile` | Mark ledger vouchers as reconciled |
| `LEDGER` | `ledger:override` | Edit or void ledger vouchers and chart of accounts |
| `LEDGER` | `ledger:export` | Export GAAP/IFRS compliant financial audit statements |
| `REPORTS` | `reports:read` | Inspect executive analytics and reports |
| `REPORTS` | `reports:export` | Export GAAP financial and claim reports |

#### Group 2: `Administration` (5 Modules · 16 Rights)

| Module | Permission Slug | Description |
| :--- | :--- | :--- |
| `MASTER_DATA` | `policies:manage` | Add, edit, activate, or delete insurance policies |
| `MASTER_DATA` | `parts:read` | View parts pricing catalog |
| `MASTER_DATA` | `parts:update` | Edit parts pricing catalog |
| `MASTER_DATA` | `parts:manage` | Full CRUD on parts catalog pricing and labor hours |
| `MASTER_DATA` | `rules:manage` | Add, edit, or delete dynamic STP, Fraud & Depreciation rules |
| `MASTER_DATA` | `garages:manage` | Add, edit, blacklist, or delete repair garages |
| `RBAC` | `rbac:roles_create` | Create new custom enterprise roles |
| `RBAC` | `rbac:roles_update` | Modify role definitions and attach/detach permissions |
| `RBAC` | `rbac:roles_delete` | Delete non-system custom roles |
| `RBAC` | `rbac:roles_assign` | Assign granular rights to roles |
| `RBAC` | `rbac:users_assign` | Create, edit, delete users and assign roles |
| `SETTINGS` | `settings:manage` | Modify dynamic system settings and master security controls |
| `SETTINGS` | `menus:manage` | Dynamically add, edit, reorder, or hide navigation menus |
| `AUDIT` | `audit:read` | Inspect immutable time-travel audit logs and lock leases |
| `AUDIT` | `presence:unlock` | Force release active adjuster presence locks |
| `SUPER_ADMIN` | `superadmin:access` | Unrestricted Super Admin command center access |

### 5.2 Seeded Roles (6) & Demo Accounts (5)

All seeded accounts use the initial development password **`AdminOmniClaim2026!`** (admin-created users receive **`OmniClaim@123`** with `mustChangePassword: true`):

| Role (`slug`) | Protected | Seeded User | Username | Email |
| :--- | :---: | :--- | :--- | :--- |
| Super Administrator (`SUPER_ADMIN`) | Yes | **Rajeshbhai Patel** | `superadmin` | `admin@omniclaim.internal` |
| Senior Claims Adjuster (`CLAIMS_ADJUSTER`) | Yes | **Hetvi Desai** | `sarah.jenkins` | `adjuster.senior@omniclaim.internal` |
| Junior Claims Adjuster (`JUNIOR_ADJUSTER`) | Yes | *(Assignable role)* | — | — |
| SIU Fraud Investigator (`SIU_INVESTIGATOR`) | Yes | **Krunal Mehta** | `marcus.vance` | `fraud.siu@omniclaim.internal` |
| Finance & Settlement Officer (`FINANCE_OFFICER`) | Yes | **Nidhi Shah** | `david.sterling` | `finance.controller@omniclaim.internal` |
| Policyholder / Claimant (`POLICYHOLDER`) | Yes | **Aarav Pandya** | `alex.rivera` | `policyholder.demo@omniclaim.internal` |

### 5.3 Dynamic Sidebar Menu Structure (27 Nodes)

- **Operations:** `Apply for Policy` (`/policies/apply`), `My Policies` (`/policies`), `Underwriting Review` (`/underwriting`), `Claims` (`All Claims` `/claims`, `File a Claim` `/claims?action=new`), `Fraud Review` (`Fraud Alerts`, `Duplicate Check`), `Payments & Ledger` (`Transactions` `/ledger`, `Chart of Accounts` `/ledger?tab=accounts`).
- **Administration:** `Master Setup` (`Users`, `Roles & Rights`, `Permissions`, `Policy Categories`, `Vehicle Types`, `Policy Products`, `Repair Garages`, `Parts Catalog` under `/master-setup/*`), `Team & Access` (`Roles & Permissions` `/admin/roles`, `Access Matrix` `/admin/rbac`, `Users` `/admin/users`), `Activity & Audit` (`Activity History` `/audit`).

### 5.4 Adding a New Secured Module

1. Add rights (`groupName`, `module`, `slug`, `description`) to `packages/database/seeders/data/permissions.json` & `seed-engine.ts`.
2. Add menu item(s) to `packages/database/seeders/data/dynamic_menus.json` with `requiredPermission`.
3. Run `node packages/database/seeders/03-module-master.seeder.js` and `node packages/database/seeders/01-menus.seeder.js`.
4. Decorate NestJS endpoints with `@UseGuards(DynamicPermissionsGuard)` and `@RequirePermissions('<module>:<action>')`.
5. Gate frontend pages with `<RequirePageAccess>` and buttons with `<Can permission="...">`.

---

## 6. Complete Backend API Reference (`apps/api`)

- **Base URL:** `http://localhost:4000` · **Swagger UI:** `http://localhost:4000/api/docs`
- **Auth Header:** `Authorization: Bearer <HS256_ACCESS_TOKEN>`

### 6.1 Standard RFC 7807 & `409 DEPENDENCY_EXISTS` Error Contract

```json
{
  "type": "https://httpstatuses.com/409",
  "title": "CONFLICT",
  "status": 409,
  "detail": "Cannot delete this Insurance Category (\"Auto & Motor Insurance\") because it has 3 Vehicle Types linked to it...",
  "message": "Cannot delete this Insurance Category (\"Auto & Motor Insurance\") because it has 3 Vehicle Types linked to it...",
  "errorCode": "DEPENDENCY_EXISTS",
  "parentType": "Insurance Category",
  "parentId": "uuid",
  "parentName": "Auto & Motor Insurance",
  "childType": "Vehicle Types",
  "childCount": 3,
  "childManagementPath": "/master-setup/vehicle-types",
  "instance": "/api/v1/policy-catalog/categories/<id>",
  "timestamp": "2026-12-01T12:26:58.000Z"
}
```

### 6.2 Authentication (`/api/v1/auth` — 7 Endpoints)
| Method | Endpoint | Permission | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/login` | Public | Login via username/email + password (or Super Master Password) |
| `POST` | `/api/v1/auth/refresh` | Public | Rotate refresh token & issue fresh access/refresh tokens |
| `POST` | `/api/v1/auth/logout` | Public | Revoke active refresh token |
| `GET` | `/api/v1/auth/me` | Authenticated | Current decoded session & bypass flags |
| `POST` | `/api/v1/auth/change-password` | Authenticated | Self-service password change (clears `mustChangePassword`) |
| `POST` | `/api/v1/auth/rotate-master-password` | `superadmin:access` | Dynamically rotate Super Master Password hash |
| `GET` | `/api/v1/auth/security-audit-logs` | `audit:read` | Inspect login & Master Password security logs (`?limit=50`) |

### 6.3 RBAC & Dynamic Navigation (`/api/v1/rbac` — 15 Endpoints)
| Method | Endpoint | Permission | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/rbac/navigation-menu` | Authenticated | Filtered visible sidebar menu nodes |
| `GET` | `/api/v1/rbac/modules` | Authenticated | Recursive `Group -> Module -> Right` tree (`{ data: [...] }`) |
| `GET` | `/api/v1/rbac/permissions` | Authenticated | Permissions grouped by `(groupName, module)` |
| `GET` | `/api/v1/rbac/permissions/master` | `rbac:roles_create` | Flat master list of all rights |
| `POST` | `/api/v1/rbac/permissions` | `rbac:roles_create` | Create new right linked under `ModuleMaster` |
| `GET` | `/api/v1/rbac/roles` | `rbac:roles_create` | List roles with user & permission counts (`?search=`) |
| `GET` | `/api/v1/rbac/roles/:id` | `rbac:roles_create` | Single role details + assigned rights |
| `POST` | `/api/v1/rbac/roles` | `rbac:roles_create` | Create custom role |
| `PATCH` | `/api/v1/rbac/roles/:id` | `rbac:roles_update` | Update role name/description |
| `DELETE` | `/api/v1/rbac/roles/:id` | `rbac:roles_delete` | Delete custom role (`409 DEPENDENCY_EXISTS` if users assigned) |
| `GET` | `/api/v1/rbac/roles/:id/permissions` | `rbac:roles_update` | Get rights assigned to a role |
| `POST` | `/api/v1/rbac/roles/:id/permissions` | `rbac:roles_update` | Atomically replace role rights (`permissionSlugs[]`) |
| `GET` | `/api/v1/rbac/user-permissions` | Authenticated | Current user's permission slug array (or `['*']`) |
| `GET` | `/api/v1/rbac/users` | `rbac:users_assign` | List users with assigned roles |
| `POST` | `/api/v1/rbac/users/:id/roles` | `rbac:users_assign` | Replace role assignments for a user |

### 6.4 Policy Catalog, Applications, Underwriting & Policies (`/api/v1` — 24 Endpoints)
| Method | Endpoint | Permission | Purpose |
| :--- | :--- | :--- | :--- |
| `GET / POST / DELETE` | `/api/v1/policy-catalog/categories(/:id)` | `policies:read` / `products:manage` | Policy categories CRUD (`409` if vehicle types or products exist) |
| `GET / POST / DELETE` | `/api/v1/policy-catalog/vehicle-types(/:id)` | `policies:read` / `products:manage` | Vehicle types CRUD (`409` if products exist) |
| `GET / POST / DELETE` | `/api/v1/policy-catalog/products(/:id)` | `policies:read` / `products:manage` | Policy products CRUD (`409` if policies/applications exist) |
| `GET / POST` | `/api/v1/policy-applications` | `policies:read` / `policies:apply` | List scoped applications / create draft |
| `GET / PATCH` | `/api/v1/policy-applications/:id` | `policies:read` / `policies:apply` | Full dossier / update draft |
| `POST` | `/api/v1/policy-applications/:id/documents` | `policies:apply` | Attach versioned supporting document |
| `POST` | `/api/v1/policy-applications/:id/submit` | `policies:apply` | Submit for underwriting or instant auto-quote |
| `POST` | `/api/v1/policy-applications/:id/quote` | `underwriting:review` | Generate decimal-safe binding quote |
| `POST` | `/api/v1/policy-applications/:id/quotes/:quoteId/(accept\|reject)` | `policies:apply` | Accept or reject quote |
| `POST` | `/api/v1/policy-applications/:id/underwriting` | `underwriting:approve` | Submit `APPROVED` / `DECLINED` / `NEEDS_INFO` decision |
| `POST` | `/api/v1/policy-applications/:id/pay-and-issue` | `policies:apply` | Idempotent premium payment & instant `Policy` issuance |
| `GET` | `/api/v1/policies` | `policies:read` | List issued policies (owner-scoped or full staff portfolio) |
| `POST` | `/api/v1/policies/:id/(endorsements\|renew\|cancel)` | `policies:apply` | Endorse coverage, renew +12 months, or cancel policy |

### 6.5 Claims, Evidence, AI Engines, Supplements & Settlement (`/api/v1/claims` — 22 Endpoints)
| Method | Endpoint | Permission | Purpose |
| :--- | :--- | :--- | :--- |
| `POST / GET` | `/api/v1/claims` | `claims:create` / `claims:read` | Create claim / list role-scoped claims queue |
| `GET / PATCH / DELETE` | `/api/v1/claims/:id` | `claims:read` / `update` / `delete` | Claim detail dossier, metadata edit, or delete |
| `POST` | `/api/v1/claims/:id/transition` | `claims:approve` | Atomic FSM transition with OCC `version` lock |
| `POST` | `/api/v1/claims/:id/reconcile` | `claims:update` | Run AI damage vs. OCR bill reconciliation |
| `POST` | `/api/v1/claims/:id/reconcile/override` | `claims:override_reconciliation` | Audited manual override on phantom item |
| `POST` | `/api/v1/claims/:id/actuarial` | `claims:update` | Compute `decimal.js` depreciation & payout waterfall |
| `POST` | `/api/v1/claims/:id/fraud-evaluate` | `fraud:read` | Evaluate composite fraud scorecard & `pgvector` similarity |
| `POST` | `/api/v1/claims/:id/fraud/override` | `fraud:override` | Audited SIU fraud indicator waiver |
| `POST` | `/api/v1/claims/:id/settle` | `claims:settle`, `ledger:post` | Idempotent double-entry GAAP settlement & voucher |
| `POST` | `/api/v1/claims/:id/stp` | `claims:approve` | Evaluate Straight-Through Processing criteria |
| `POST` | `/api/v1/claims/:id/assign` | `claims:update` | Assign adjuster to claim |
| `POST / DELETE` | `/api/v1/claims/:id/lock` | `claims:read` | Acquire/refresh or release adjuster presence lease |
| `POST` | `/api/v1/claims/:id/supplements` | `claims:create` | Submit supplemental repair claim/dispute |
| `PATCH` | `/api/v1/claims/:id/supplements/:supplementId/review` | `claims:approve` | Approve, reject, or mark supplement under review |
| `POST` | `/api/v1/claims/:id/reopen` | `claims:approve` | Reopen settled/rejected claim with OCC check |
| `POST` | `/api/v1/claims/:id/evidence/capture` | `claims:create` | Live camera evidence upload (magic-byte + SHA-256) |
| `POST` | `/api/v1/claims/:id/evidence/staff-upload` | `claims:update` | Staff exception upload with mandatory audit reason |
| `GET` | `/api/v1/claims/:id/evidence/:evidenceId/file` | `claims:read` | Access-controlled evidence file retrieval |

### 6.6 Super Admin & Master CRUD (`/api/v1/super-admin` — 45 Endpoints)
| Method | Endpoint | Permission | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/super-admin/bootstrap` | Authenticated | Hydrates entire web/mobile workspace from live PostgreSQL (including `permissionsCatalog` with `groupName` & `module`) |
| `GET` | `/api/v1/super-admin/overview` | `superadmin:access` | Platform metrics & recent security audit telemetry |
| `POST` | `/api/v1/super-admin/database/reseed` | `superadmin:access` | Safe 100% idempotent database re-seed |
| `POST` | `/api/v1/super-admin/claims/:id/force-status` | `superadmin:access` | Emergency audited claim status override |
| `DELETE` | `/api/v1/super-admin/locks/:claimId` | `presence:unlock` | Force-release adjuster presence lock |
| `GET / POST / DELETE` | `/api/v1/super-admin/settings(/:id)` | `settings:manage` | Dynamic system settings CRUD (masks `SECRET` hashes) |
| `GET / POST / PATCH / DELETE` | `/api/v1/super-admin/policies(/:id)` | `policies:manage` | Policies master CRUD |
| `GET / POST / PATCH / DELETE` | `/api/v1/super-admin/parts(/:id)` | `parts:manage` | Vehicle parts pricing catalog CRUD |
| `GET / POST / PATCH / DELETE` | `/api/v1/super-admin/depreciation-rules(/:id)` | `rules:manage` | Material/age depreciation rules CRUD |
| `GET / POST / PATCH / DELETE` | `/api/v1/super-admin/automation-rules(/:id)` | `rules:manage` | STP & Fraud automation rules CRUD |
| `GET / POST / PATCH / DELETE` | `/api/v1/super-admin/garages(/:id)` | `garages:manage` | Partner/blacklisted repair garages CRUD |
| `GET / POST / PATCH / DELETE` | `/api/v1/super-admin/menus(/:id)` | `GET` Auth / `menus:manage` | Dynamic sidebar navigation menu CRUD |
| `POST / PATCH / DELETE` | `/api/v1/super-admin/permissions(/:id)` | `rbac:roles_*` | Granular permission CRUD (auto-links `ModuleMaster` Group→Module parent) |
| `POST / PATCH / DELETE` | `/api/v1/super-admin/users(/:id)` | `rbac:users_assign` | User CRUD (auto-unique username + `mustChangePassword: true`) |
| `GET / POST / PATCH / DELETE` | `/api/v1/super-admin/ledger-accounts(/:id)` | `ledger:read` / `ledger:override` | Chart of Accounts CRUD |
| `POST / PATCH / DELETE` | `/api/v1/super-admin/journals(/:id)` | `ledger:override` | Manual double-entry journal CRUD |

### 6.7 Notifications, Audit, Theme & Webhooks (11 Endpoints)
| Method | Endpoint | Permission | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/notifications` | Authenticated | List notifications + `unreadCount` (`?take=20`) |
| `PATCH` | `/api/v1/notifications/:id/read` | Authenticated | Mark single notification read |
| `POST` | `/api/v1/notifications/read-all` | Authenticated | Mark all notifications read |
| `GET (SSE)` | `/api/v1/notifications/stream` | Authenticated | Real-time SSE notification stream |
| `GET` | `/api/v1/audit/logs` / `stats` / `logs/:id` | `audit:read` | Global HTTP activity logs, diffs & telemetry stats |
| `DELETE` | `/api/v1/audit/logs/:id` | `superadmin:access` | Purge single audit entry |
| `GET / PUT` | `/api/v1/theme/preference` | Authenticated | Get / persist per-user theme configuration |
| `POST` | `/api/v1/webhooks/ai-completion` | HMAC Signature | Signed FastAPI inference callback (`x-omniclaim-signature`) |

---

## 7. Frontend Web Portal Architecture (`apps/web`)

### 7.1 Provider Hierarchy & State Flow
```text
RootLayout
 └── ToastProvider                 (Global success/error/warning/info notifications)
      └── DynamicStoreProvider     (Live PostgreSQL hydration, zero hardcoded dummy data, monotonic temp IDs)
           └── PermissionsProvider (JWT claim verification, RBAC helpers, auth-changed/expired events)
                └── AppShell       (Unauth redirect -> /login, API error banner, Header, Notifications, Sidebar, Password Modal)
                     └── {page}
```

### 7.2 Complete Map of All 25 App Router Routes
- **Auth & Home:** `/` · `/login`
- **Policy & Underwriting:** `/policies/apply` · `/policies` · `/underwriting`
- **Claims & Finance:** `/claims` · `/claims/[id]` · `/ledger`
- **Master Setup (Dedicated Portals):** `/master-setup` · `/master-setup/users` · `/master-setup/roles` · `/master-setup/permissions` · `/master-setup/categories` · `/master-setup/vehicle-types` · `/master-setup/products` · `/master-setup/garages` · `/master-setup/parts`
- **Admin, RBAC & Audit:** `/super-admin` · `/admin/roles` · `/admin/roles/[id]/rights` · `/admin/rbac` · `/admin/users` · `/audit`

### 7.3 Key Shared & Domain Components
- **Enterprise `DataGrid<T>` (`components/common/data-grid.tsx`)**: Column filter row (text + lookup selects), header distinct-value filter popovers, drag-to-group panel with expand/collapse, fuzzy global search, resizable columns, column chooser, summary footer, CSV & Excel (`.xls`) export, pagination, loading state, and role-gated `GridActionMenu`.
- **`ConfirmDeleteModal` (`components/common/confirm-delete-modal.tsx`)**: Accessible confirmation dialog with spinner + structured `409 DEPENDENCY_EXISTS` amber warning panel and direct link to `childManagementPath`.
- **`GlobalLoader` (`components/common/global-loader.tsx`)**: `GlobalLoader`, `PageLoader`, `SectionLoader`, `ButtonLoader`, `LoadingOverlay`, `UploadProgress`.
- **`ToastProvider` (`components/common/toast-provider.tsx`)**: `useToast()` (`showSuccess`, `showError`, `showWarning`, `showInfo`).
- **Claims Workspace (`components/claims/`)**: `DamageCanvas` (bounding boxes), `CarWireframe` (vehicle zones), `LiveCameraCapture` (browser camera + metadata), `ReconciliationTable` (AI vs. bill + overrides), `ActuarialWaterfall` (`Gross - Dep + Labor - Deductible = Net Payout`), `FraudScorecard` (risk tier + SIU overrides).

---

## 8. AI Perception Microservice (`apps/ai-service`) & Mobile App (`apps/mobile`)

### 8.1 FastAPI AI Perception Engine (`apps/ai-service`, Port `8000`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/health` | Service health (`HEALTHY`, `yolo_loaded`, `ocr_loaded`) |
| `POST` | `/api/v1/analyze/claim` | `202 Accepted`; background worker runs YOLOv8 damage detection (`yolo_service.py`), PaddleOCR bill parsing (`ocr_service.py`), 512-dim embeddings (`feature_service.py`), optional baseline comparison (`asset_verifier.py`), and dispatches sorted canonical JSON HMAC-SHA256 webhook to NestJS |
| `POST` | `/api/v1/verify-asset-image` | Verifies asset image clarity, brightness, blur, framing & `pHash` |
| `POST` | `/api/v1/compare-baseline` | Compares pre-policy baseline photos vs. claim evidence (`NEWLY_OBSERVED` / `PRE_EXISTING` / `UNCERTAIN`) |

```bash
cd apps/ai-service
python -m venv .venv && pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
pytest
```

### 8.2 Expo Mobile Application (`apps/mobile`)
- **Screens (`apps/mobile/src/screens/`):** `LoginScreen` (live auth), `GuidedCameraScreen` (multi-angle capture with sensor checks), `ClaimTrackerScreen` (live status & payout tracking), `SuperAdminDashboardScreen`.
- **Services (`apps/mobile/src/services/`):** `mobile-store.tsx` (API sync), `offline-queue.ts` (offline evidence upload queue & retry), `sensor-validator.ts` (GPS & accelerometer/gyroscope stability verification).
- **Commands:** `pnpm --filter @omniclaim/mobile start | android | ios | web`.

---

## 9. Role-by-Role User & Operations Guide

1. **Sign In (`http://localhost:3000/login`)**: Sign in with username/email + password. A **green pulsing dot** next to `@username · ROLE` confirms live PostgreSQL API connectivity. New users prompted with `mustChangePassword` update their personal password immediately in the Change Password modal.
2. **Policyholder (`alex.rivera`)**: Apply for policies (`/policies/apply`), upload docs, pay binding quotes, endorse/renew/cancel issued policies (`/policies`), file claims with live camera evidence (`/claims?action=new`), and submit repair supplements.
3. **Senior Claims Adjuster (`sarah.jenkins`)**: Review underwriting applications (`/underwriting`), acquire claim presence locks (`/claims/[id]`), inspect Damage Canvas & Wireframe, override phantom bill lines with audit justifications, review supplements, and approve/reject claims.
4. **SIU Fraud Investigator (`marcus.vance`)**: Review Fraud Scorecards & `pgvector` duplicate alerts (`/claims/[id]`), waive or flag fraud indicators, and inspect activity/security logs (`/audit`).
5. **Finance & Settlement Officer (`david.sterling`)**: Execute idempotent double-entry settlements on approved claims (`/claims/[id]`), reconcile General Journals, manage Chart of Accounts, and export GAAP/IFRS statements (`/ledger`).
6. **Super Administrator (`superadmin`)**: Manage Users, Roles, Permissions (`Group -> Module -> Right` + dynamic sidebar menus), Policy Categories, Vehicle Types, Policy Products, Repair Garages, and Parts Catalog across `/master-setup/*`; configure Role Rights via the 2-column Masonry accordion (`/admin/roles/[id]/rights`); rotate the Super Master Password and configure Depreciation/STP/Fraud rules & System Settings (`/super-admin`). Parent records with children are protected by `ConfirmDeleteModal` (`409 DEPENDENCY_EXISTS`).

---

## 10. Environment Setup, Deployment, Testing & Troubleshooting

### 10.1 Environment Variables (Placeholders Only — Never Commit Real Secrets)

| File | Variables |
| :--- | :--- |
| `.env` & `packages/database/.env` | `DATABASE_URL="postgresql://<user>:<pass>@<host>/<db>?sslmode=require&schema=public"` |
| `apps/api/.env` | `PORT=4000`, `NODE_ENV=development`, `DATABASE_URL`, `AUTO_SEED_ON_BOOT=true`, `REDIS_HOST=localhost`, `REDIS_PORT=6379`, `JWT_SECRET="<random-secret>"`, `SUPER_MASTER_PASSWORD="<strong-password>"`, `DEFAULT_USER_PASSWORD="OmniClaim@123"`, `AI_SERVICE_URL="http://localhost:8000"`, `AI_WEBHOOK_SECRET="<shared-hmac-secret>"`, `CLOUDINARY_*` |
| `apps/web/.env.local` | `NEXT_PUBLIC_API_URL="http://localhost:4000"` |
| `apps/ai-service/.env` | `PORT=8000`, `HMAC_SECRET="<shared-hmac-secret>"`, `NESTJS_WEBHOOK_URL="http://localhost:4000/api/v1/webhooks/ai-completion"`, `YOLO_MODEL_PATH="models/yolov8_car_damage.pt"` |

### 10.2 Full Setup, Migration, Build & Run Commands

```bash
# 1. Install dependencies
pnpm install

# 2. (Optional) Start local PostgreSQL+pgvector, Redis 7, LocalStack S3
docker compose up -d

# 3. Generate Prisma Client, deploy all 14 migrations, build DB package & seed
pnpm --filter @omniclaim/database db:generate
# On Neon PgBouncer poolers, set PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK=1 if P1002 occurs
pnpm --filter @omniclaim/database db:migrate:deploy
pnpm --filter @omniclaim/database build
pnpm --filter @omniclaim/database db:seed

# Optional standalone modular seeders
node packages/database/seeders/01-menus.seeder.js
node packages/database/seeders/02-permissions.seeder.js
node packages/database/seeders/03-module-master.seeder.js

# 4. Build & start production services
pnpm --filter @omniclaim/api build
pnpm --filter @omniclaim/web build

pnpm --filter @omniclaim/api start:prod   # http://localhost:4000 (Swagger: /api/docs)
pnpm --filter @omniclaim/web start        # http://localhost:3000
```

### 10.3 Automated Test Suite & Verification Matrix

| Check | Command | Verified Result |
| :--- | :--- | :--- |
| API Unit & Integration Tests | `pnpm --filter @omniclaim/api test` | **9/9 suites, 54/54 tests passed** (`actuarial`, `audit-logging`, `database-migration-seed`, `evidence-capture`, `fsm-concurrency`, `ledger`, `policy-application`, `scenarios`, `super-admin-auth`) |
| TypeScript Checks | `tsc --noEmit` across `database`, `shared-types`, `api`, `web`, `mobile` | **0 errors** |
| Production Builds | `database`, `api`, `web` (`next build`) | **All passed** (`25/25` web routes) |
| Schema & Migrations | `prisma migrate status` + 48-model live drift check | **14/14 migrations applied**, **0 missing columns** |
| Live Endpoint Checks | Unauth `401`, login/refresh `201`, bootstrap `200`, save `RolePermission` `201`, `GET /theme/preference` `200`, webhook invalid HMAC `401`, `409 DEPENDENCY_EXISTS`, `20/20` web routes `200` | **All passed** |

### 10.4 Troubleshooting Quick Reference

| Issue | Cause | Fix |
| :--- | :--- | :--- |
| **Amber dot** & empty tables in UI | API (`:4000`) stopped or browser JWT expired | Ensure `:4000` is running; refresh page to redirect to `/login` and sign in again |
| `EADDRINUSE :::3000` or `:::4000` (Windows) | Stale Node process bound to port | `Get-NetTCPConnection -LocalPort 3000,4000 -ErrorAction SilentlyContinue \| Select-Object -ExpandProperty OwningProcess -Unique \| ForEach-Object { Stop-Process -Id $_ -Force }` |
| `P1002` advisory lock timeout on Neon DB | PgBouncer transaction pooler lock contention | Run with `$env:PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK="1"` before `db:migrate:deploy` |
| `HTTP 409 DEPENDENCY_EXISTS` on delete | Parent record still has active child records | Follow the `Manage <Child Records>` link in the modal to delete/reassign children first |
| `Redis unavailable at localhost:6379` warning | Redis not started locally | Safe in dev — `RedisService` uses automatic in-memory fallback |
