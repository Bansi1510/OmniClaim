# OmniClaim System Architecture

This document explains the architectural design, core processing engines, state machines, security boundaries, and failure/error contracts powering the OmniClaim platform.

---

## 1. Monorepo & Deployment Topology

OmniClaim uses **Turborepo** and **pnpm workspaces** across four applications and two shared packages:

```mermaid
flowchart TB
    subgraph Clients["Client Applications"]
        Web["apps/web\nNext.js 15 App Router (:3000)"]
        Mobile["apps/mobile\nExpo 52 / React Native"]
    end

    subgraph Core["Core Backend Gateway"]
        Api["apps/api\nNestJS 10 + Express (:4000)"]
        Guard["DynamicPermissionsGuard\nHS256 JWT + RBAC Cache"]
        Filter["GlobalHttpExceptionFilter\nRFC 7807 + 409 Conflict Fields"]
        Audit["ActivityAuditInterceptor\nGlobal Request Telemetry"]
    end

    subgraph Engines["Domain Engines (apps/api/src/modules)"]
        Policy["Policy Applications &\nPremium Engine"]
        Claims["Claims FSM & Presence Locks"]
        Recon["Phantom-Bill Reconciliation"]
        Actuarial["Actuarial Valuation (decimal.js)"]
        Fraud["Fraud Scorecard & pgvector"]
        STP["Straight-Through Processing"]
        Ledger["Double-Entry GAAP Ledger"]
        Notif["Notifications (REST + SSE)"]
        RBAC["Tri-Level RBAC & Menus"]
    end

    subgraph AI["AI Perception Microservice"]
        FastAPI["apps/ai-service\nFastAPI (:8000)\nYOLOv8 + PaddleOCR + Embeddings"]
    end

    subgraph Data["Persistence & Shared Packages"]
        PG[("PostgreSQL 16 + pgvector\npackages/database (Prisma 6)")]
        Redis[("Redis 7\n(In-Memory Fallback)")]
        Types["packages/shared-types"]
    end

    Web -->|REST + SSE + Bearer JWT| Api
    Mobile -->|REST + Offline Queue| Api
    Api --> Guard --> Engines
    Api --> Filter
    Api --> Audit
    Engines --> PG
    Engines --> Redis
    Claims -->|POST /api/v1/analyze/claim| FastAPI
    FastAPI -->|HMAC-SHA256 POST /api/v1/webhooks/ai-completion| Api
    Web -.-> Types
    Mobile -.-> Types
    Api -.-> Types
```

---

## 2. Authentication, Refresh Rotation & Request Lifecycle

```mermaid
sequenceDiagram
    participant UI as Web/Mobile Client
    participant API as NestJS Gateway
    participant Guard as DynamicPermissionsGuard
    participant Cache as Redis / In-Memory
    participant DB as PostgreSQL (Prisma)

    UI->>API: POST /api/v1/auth/login (identifier, password)
    API->>DB: Verify PBKDF2-SHA512 hash (User or Super Master Password)
    API->>DB: Create RefreshToken (SHA-256 hash, 7d TTL) + SecurityAuditLog
    API-->>UI: 201 { accessToken (HS256 24h), refreshToken, user }

    UI->>API: GET /api/v1/super-admin/bootstrap (Authorization: Bearer <token>)
    API->>Guard: Verify HS256 signature + expiry
    Guard->>Cache: Lookup user_permissions:<userId>
    alt Cache Miss
        Guard->>DB: User -> UserRole -> Role -> RolePermission -> ModuleMaster
        Guard->>Cache: Store permission slugs (TTL 3600s)
    end
    Guard-->>API: Allow (wildcard '*' if isSuperAdmin / isMasterLogin)
    API-->>UI: 200 Live PostgreSQL Workspace Snapshot

    Note over UI,API: On 401 Unauthorized (Expired Access Token)
    UI->>API: POST /api/v1/auth/refresh { refreshToken }
    API->>DB: Validate & rotate RefreshToken (reuse detection revokes all user tokens)
    API-->>UI: 201 { accessToken, refreshToken, user }
    UI->>API: Transparently retry original request
```

### Security Invariants
- **Password Hashing**: PBKDF2-HMAC-SHA512 (`100,000` iterations, 64-byte derived key) with constant-time `crypto.timingSafeEqual`.
- **Refresh Token Reuse Detection**: Presenting an already-revoked refresh token immediately revokes all active refresh tokens for that user.
- **No Unauthenticated Fake Sessions**: On page mount, the web client validates stored tokens; missing or unrefreshable tokens emit `omniclaim:auth-expired` and redirect cleanly to `/login`.
- **First-Login Password Hygiene**: Newly admin-created accounts are issued an auto-generated unique username and initial password (`OmniClaim@123`) with `mustChangePassword: true`, forcing a self-service password update modal (`POST /api/v1/auth/change-password`).

---

## 3. Core Domain State Machines

### 3.1 Claims Finite State Machine (`ClaimFsmService`)

Every claim state change enforces an explicit allowed-transitions matrix and **optimistic concurrency control** via `Claim.version` (returning `409 Conflict` if an outdated version is submitted):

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

Every transition atomically records an immutable `ClaimTransitionLog` entry (from-status, to-status, actor, reason, timestamp).

### 3.2 Policy Application Lifecycle (`PolicyApplicationsService`)

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> SUBMITTED
    SUBMITTED --> UNDERWRITING : Category requires underwriting
    SUBMITTED --> QUOTED : Instant-issue category
    UNDERWRITING --> DOCS_REQUIRED : NEEDS_INFO
    DOCS_REQUIRED --> SUBMITTED : Docs uploaded
    UNDERWRITING --> QUOTED : APPROVED (auto-quote generated)
    UNDERWRITING --> REJECTED : DECLINED
    QUOTED --> ACCEPTED : Customer accepts quote
    QUOTED --> REJECTED : Customer declines quote
    ACCEPTED --> PAID : Idempotent PolicyPayment
    PAID --> ISSUED : Policy created automatically
    ISSUED --> [*]
```

---

## 4. Core Calculation & Automation Engines

### 4.1 Phantom-Bill Reconciliation (`ReconciliationService`)
Cross-matches OCR-parsed garage `BillLineItem` rows against AI-detected `DetectedDamage` entries on the same claim:
- **Verified line items** (matched part type or approved labor) pass into approved cost.
- **Unverified ("phantom") items** (billed parts with no corresponding visual damage evidence) receive an automatic `systemDeduction` and a structured `rejectionReason`.
- Adjusters with `claims:override_reconciliation` can manually override any line with a mandatory audit justification recorded in `ClaimAuditLog`.

### 4.2 Actuarial Depreciation & Payout Waterfall (`ActuarialService`)
Uses `decimal.js` for zero floating-point rounding drift:
1. Calculates vehicle age (`currentYear - policy.vehicleYear`).
2. Resolves matching active `DepreciationRule` entries by `MaterialType` (`METAL`, `PLASTIC`, `GLASS`, `RUBBER`, `FIBERGLASS`, `PAINT`) and age bracket (`minVehicleAgeYears..maxVehicleAgeYears`, ordered by `priority`).
3. Computes `grossApprovedCost - totalDepreciation - baseDeductible`, capped at `policy.coverageLimit`, producing `netPayout` stored in `ActuarialAssessment`.

### 4.3 Multi-Modal Fraud Scoring (`FraudService`)
Combines:
- **Image Perceptual Similarity (`pgvector`)**: Detects reused or near-duplicate accident photos across historical claims.
- **Rule-Based Risk Signals**: Evaluates `AutomationRule` (`ruleType = 'FRAUD'`) thresholds (early-tenure claims, blacklisted garages, excessive phantom deductions, EXIF/sensor anomalies).
- Produces a `0..100` `compositeScore` mapped to `FraudRiskTier` (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`). SIU investigators with `fraud:override` can waive specific indicators with full audit trails.

### 4.4 Straight-Through Processing (`StpService`)
Evaluates `AutomationRule` (`ruleType = 'STP'`) criteria (e.g., low fraud score, zero unverified phantom items, net payout below STP auto-approve cap). Qualifying claims automatically transition through approval without manual bottlenecks.

### 4.5 Double-Entry GAAP Financial Ledger (`LedgerService`)
Executes atomic, idempotent claim settlements (`SETTLE-<claimId>` idempotency key):
- Verifies balanced double-entry accounting: **Σ Debits === Σ Credits** (`decimal.js`).
- Posts `LedgerJournalEntry` + `LedgerTransactionLine` records against `LedgerAccount` codes (e.g., Claims Expense DR, Cash/Bank Payable CR, Deductible Recovery).
- Issues a `SettlementVoucher` and `PaymentDisbursement` record and prevents duplicate settlement replays.

---

## 5. Cross-Cutting Platform Infrastructure

| Component | Location | Responsibility |
| :--- | :--- | :--- |
| **Database Bootstrap** | `apps/api/src/modules/prisma/database-bootstrap.service.ts` | Optionally runs idempotent startup seeding (`AUTO_SEED_ON_BOOT=true`) and verifies DB readiness |
| **Redis + In-Memory Fallback** | `apps/api/src/modules/redis/redis.service.ts` | Caches RBAC permissions (`user_permissions:<id>`) and adjuster claim presence leases (`ClaimLock`); seamlessly falls back to local memory if Redis is unreachable |
| **Global Exception Filter** | `apps/api/src/common/filters/global-exception.filter.ts` | Formats all errors as RFC 7807 Problem Details while preserving structured domain fields (`errorCode`, `parentType`, `childType`, `childCount`, `childManagementPath`, `message`) |
| **Dependency Conflict Guard** | `apps/api/src/common/exceptions/dependency-conflict.exception.ts` | Throws structured `HTTP 409 DEPENDENCY_EXISTS` before deleting parent records with active children (Roles, Policy Categories, Vehicle Types, Products) |
| **Real-Time Notifications** | `apps/api/src/modules/notifications/` | Persists user notifications in PostgreSQL (`Notification`) and streams live updates via RxJS `GET /api/v1/notifications/stream` (SSE) |
| **Activity Audit Interceptor** | `apps/api/src/modules/audit/` | Captures API mutations into `SystemActivityAuditLog` with actor, route, status, and duration |
| **HMAC Webhook Verification** | `apps/api/src/modules/webhooks/webhook.controller.ts` | Verifies `x-omniclaim-signature` (HMAC-SHA256) on incoming FastAPI AI completion callbacks |
