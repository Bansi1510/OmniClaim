# OmniClaim — Complete Enterprise Project Report

**Platform:** OmniClaim Insurance Policy, Claims, AI Perception & Dynamic RBAC Suite  
**Architecture:** Turborepo + pnpm Monorepo (Next.js 15 · NestJS 10 · FastAPI Python · Expo 52 · Prisma 6 · PostgreSQL 16 + `pgvector` · Redis 7)

---

## 1. Executive Summary

OmniClaim is a full-stack insurance operations platform engineered for end-to-end **Policy Origination**, **Underwriting**, **Evidence Capture**, **AI Damage & Invoice Reconciliation**, **Actuarial Payout Valuation**, **Fraud Detection**, **Double-Entry Financial Settlement**, and **Runtime-Configurable Enterprise RBAC**.

Every core master dataset—roles, permissions, navigation menus, policy categories, vehicle types, policy products, vehicle parts, depreciation rules, STP/fraud automation rules, repair garages, and system settings—is persisted in PostgreSQL and managed dynamically without code deployments.

---

## 2. Platform Scale at a Glance

| Layer | Technology | Implemented Inventory |
| :--- | :--- | :--- |
| **Database** | PostgreSQL 16 + `pgvector` + Prisma 6 | **48 Models**, **17 Enums**, **14 Forward-Only Migrations**, **12 JSON Seed Snapshots** |
| **Core API** | NestJS 10 + Express + Swagger | **19 Modules**, **9 Controllers**, **123+ REST & SSE Endpoints**, RFC 7807 + `409 DEPENDENCY_EXISTS` |
| **RBAC System** | College-ERP Tri-Level `ModuleMaster` | **2 Groups**, **12 Modules**, **41 Granular Rights**, **6 System Roles**, **27 Sidebar Menus** |
| **Web Portal** | Next.js 15 (App Router) + React 19 | **25 Routes** (including 8 dedicated `/master-setup/*` portals), **18+ Shared/Domain Components** |
| **AI Service** | FastAPI + YOLOv8 + PaddleOCR | Asynchronous multi-modal damage/OCR/baseline pipeline + HMAC-SHA256 signed callbacks |
| **Mobile App** | Expo 52 + React Native 0.76 | Guided sensor-validated camera capture, offline sync queue, live claim tracking, admin view |
| **Automated QA** | Jest + ts-jest + pytest | **9 API Jest Suites (54/54 tests passing)** + FastAPI inference test suite |

---

## 3. Core Functional Domains

### 3.1 Policy Catalog, Applications & Underwriting
- **Configurable Hierarchy**: `PolicyCategory` (e.g., `AUTO`, `HOME`, `HEALTH`, `TRAVEL`, `COMMERCIAL`) → `VehicleType` (e.g., `CAR`, `BIKE`, `TRUCK`) → `PolicyProduct` (annual rates, coverage bounds, deductibles, add-ons, exclusions).
- **End-to-End Application Flow**: Draft creation → document uploads → submission → underwriting decision (`APPROVED`, `DECLINED`, `NEEDS_INFO`) → decimal-safe `InsuranceQuote` generation → quote accept/reject → idempotent `PolicyPayment` → instant `Policy` issuance.
- **Issued Lifecycle**: Mid-term endorsements (`PolicyEndorsement`), 12-month renewals (`PolicyRenewal`), and audited cancellations.

### 3.2 Claims Lifecycle, Evidence Capture & Supplements
- **Strict Finite State Machine (FSM)**: Enforces deterministic state transitions (`DRAFT`, `SUBMITTED`, `TRIAGE_PENDING`, `AI_PROCESSING`, `MANUAL_REVIEW`, `APPROVED`, `SETTLED`, `REJECTED`, `CLOSED`) with **optimistic concurrency control** (`version` check) and full transition logging (`ClaimTransitionLog`).
- **Evidence & Live Camera Capture**: Policyholders and adjusters capture photos via live camera (`LiveCameraCapture` / mobile `GuidedCameraScreen`) with sensor/timestamp metadata, stored in `ClaimEvidence` and served via authorized download endpoints.
- **Supplements & Reopen**: Post-initial repair supplements (`ClaimSupplement`) with approval/rejection review (`PATCH /api/v1/claims/:id/supplements/:supplementId/review`) and audited claim reopening (`POST /api/v1/claims/:id/reopen`).
- **Adjuster Presence Locking**: Distributed Redis/DB claim lease (`ClaimLock`) preventing simultaneous edits by multiple adjusters, with Super Admin force-unlock (`presence:unlock`).

### 3.3 AI Perception, Phantom-Bill Reconciliation & Actuarial Valuation
- **Multi-Modal AI Analysis (`apps/ai-service`)**: Runs YOLOv8 damage detection (`DetectedDamage`), PaddleOCR repair estimate parsing (`BillLineItem`), perceptual image feature extraction (`pgvector` embeddings), and baseline asset comparison (`AIDamageAssessment`), delivering HMAC-SHA256 verified results to `POST /api/v1/webhooks/ai-completion`.
- **Reconciliation Engine**: Cross-checks garage bill line items against AI-verified damages, flagging unverified ("phantom") parts with automated deductions while supporting audited manual adjuster overrides (`claims:override_reconciliation`).
- **Actuarial Engine (`decimal.js`)**: Applies material- and vehicle-age-based `DepreciationRule` tiers, deductible subtraction, and coverage limit caps to produce reproducible `ActuarialAssessment` waterfalls.

### 3.4 Fraud Detection, STP & Double-Entry GAAP Ledger
- **Fraud Scorecard**: Combines deterministic rule indicators, duplicate/similar image `pgvector` cosine similarity, and risk weights into a composite `FraudScorecard` (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`) with audited SIU overrides (`fraud:override`).
- **Straight-Through Processing (STP)**: Evaluates configurable `AutomationRule` thresholds so low-risk, verified claims can auto-approve and fast-track settlement.
- **Double-Entry Financial Ledger**: Generates idempotent, balanced debit/credit `LedgerJournalEntry` vouchers across `LedgerAccount` chart of accounts and issues `SettlementVoucher` + `PaymentDisbursement` records.

### 3.5 Enterprise Tri-Level RBAC & Dynamic Navigation (College-ERP Standard)
- **Three-Level Hierarchy (`ModuleMaster`)**: `Group (type='1')` → `Module (type='2')` → `Right (type='3', slug='<module>:<action>')`.
- **Role Hierarchy**: `Role` includes `level`, `isSystemAdmin`, `isAdmin`, `systemDefault`, and `isSystem` protection, joined to rights via `RolePermission (roleId, moduleMasterId)`.
- **Security Enforcement**:
  - Backend: `DynamicPermissionsGuard` validates HS256 JWT tokens, caches resolved user permission sets in Redis (with in-memory fallback), grants wildcard `*` to Super Admins / Master Sessions, and checks `@RequirePermissions(...)`.
  - Frontend: `PermissionsProvider` validates live JWT claims on mount, `apiRequest` auto-rotates expired access tokens via `POST /api/v1/auth/refresh`, `AppShell` redirects unauthenticated/expired sessions cleanly to `/login`, and `Sidebar` renders 27 DB-backed menus dynamically filtered by user rights.
- **Account Provisioning & Password Hygiene**: Admin-created users receive auto-generated unique usernames, a common initial password (`OmniClaim@123`), and `mustChangePassword: true` forcing a self-service password change modal on first login.

### 3.6 Global UX Standards & Referential Integrity
- **Enterprise `DataGrid`**: Built on TanStack Table v8 with column filter rows, header distinct-value popovers, drag-to-group, column chooser, global search, CSV/Excel export, pagination, and role-gated action menus.
- **Global Systems**: `ToastProvider`, `GlobalLoader` variants (`GlobalLoader`, `PageLoader`, `SectionLoader`, `ButtonLoader`, `LoadingOverlay`, `UploadProgress`), persistent `NotificationsModule` (REST + SSE + navbar bell), and `ConfirmDeleteModal`.
- **Safe Dependency Deletion (`409 DEPENDENCY_EXISTS`)**: Deleting parent entities with active children (Roles with users, Categories with vehicle types/products, Vehicle Types with products, Products with applications) throws `DependencyConflictException` (`HTTP 409`). `GlobalHttpExceptionFilter` preserves `errorCode`, `parentType`, `childType`, `childCount`, and `childManagementPath` inside the RFC 7807 payload so `ConfirmDeleteModal` guides admins directly to the child management route.

---

## 4. Verification Summary

| Check | Command / Target | Outcome |
| :--- | :--- | :--- |
| Database Package Build | `pnpm --filter @omniclaim/database build` | Passed (`tsc` exit `0`) |
| Backend Unit & Integration Tests | `pnpm --filter @omniclaim/api test` | **9/9 suites, 54/54 tests passed** |
| Backend Production Build | `pnpm --filter @omniclaim/api build` | Passed (`nest build` exit `0`) |
| Frontend Production Build | `pnpm --filter @omniclaim/web build` | Passed (`25/25` routes, 0 lint/TS errors) |
| Live Route & API Verification | `http://localhost:3000` + `http://localhost:4000` | `20/20` static routes + dynamic role rights `200`, CORS `204`, unauth `401`, login/refresh `201`, bootstrap `200`, `409 DEPENDENCY_EXISTS` verified |

---

## 5. Deep-Dive Documentation Map

- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)
- [docs/DATABASE.md](./docs/DATABASE.md)
- [docs/RBAC_SPECIFICATION.md](./docs/RBAC_SPECIFICATION.md)
- [docs/API_REFERENCE.md](./docs/API_REFERENCE.md)
- [docs/FRONTEND_GUIDE.md](./docs/FRONTEND_GUIDE.md)
- [docs/AI_AND_MOBILE.md](./docs/AI_AND_MOBILE.md)
- [docs/USER_GUIDE.md](./docs/USER_GUIDE.md)
- [docs/DEPLOYMENT_AND_TESTING.md](./docs/DEPLOYMENT_AND_TESTING.md)
