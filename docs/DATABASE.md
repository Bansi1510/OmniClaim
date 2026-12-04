# OmniClaim Database Schema, Migrations & Seeding Guide

OmniClaim uses **PostgreSQL 16** with the **`pgvector`** extension, managed via **Prisma 6** inside `packages/database`.

- **Schema File:** `packages/database/prisma/schema.prisma`
- **Total Models:** **48**
- **Total Enums:** **17**
- **Forward-Only Migrations:** **14**
- **Seed Engines:** TypeScript master seeder (`seed-engine.ts`) + standalone College-ERP JSON seeders (`packages/database/seeders/`)

---

## 1. Domain Entity Relationship Overview

```mermaid
erDiagram
    ModuleMaster ||--o{ ModuleMaster : "parent -> children (Group->Module->Right)"
    ModuleMaster ||--o{ RolePermission : "grants"
    Role ||--o{ RolePermission : "has"
    Role ||--o{ UserRole : "assigned to"
    User ||--o{ UserRole : "holds"
    User ||--o{ RefreshToken : "rotates"
    User ||--o{ Notification : "receives"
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

---

## 2. Complete Inventory of 48 Prisma Models

### 2.1 RBAC, Identity & Session Security (6 Models)
| Model | Purpose |
| :--- | :--- |
| `ModuleMaster` | Self-referencing 3-level RBAC tree: `type='1'` Group, `type='2'` Module, `type='3'` Right (`slug` unique) |
| `Role` | Role definitions with `slug`, `level`, `isSystemAdmin`, `isAdmin`, `systemDefault`, `isSystem` |
| `RolePermission` | Composite join (`roleId`, `moduleMasterId`) linking Roles to `ModuleMaster` rights |
| `User` | Accounts (`username`, `email`, `fullName`, `passwordHash`, `mustChangePassword`, `isActive`, `isSuperAdmin`) |
| `UserRole` | Many-to-many User ↔ Role assignment (`userId`, `roleId`) |
| `RefreshToken` | SHA-256 hashed 7-day refresh tokens with `revokedAt` & `replacedByHash` for rotation/reuse detection |

### 2.2 Policy Catalog, Applications & Issued Lifecycle (10 Models)
| Model | Purpose |
| :--- | :--- |
| `PolicyCategory` | Top-level insurance lines (`AUTO`, `HOME`, `HEALTH`, `TRAVEL`, `COMMERCIAL`) |
| `VehicleType` | Configurable vehicle classes (`CAR`, `BIKE`, `TRUCK`) linked to `PolicyCategory` |
| `PolicyProduct` | Insurance plans with annual base rates, coverage bounds, deductibles, add-ons, exclusions |
| `PolicyApplication` | Customer policy applications through underwriting & quoting |
| `PolicyApplicationDocument` | Versioned supporting application documents |
| `InsuranceQuote` | Decimal-safe generated premium quotes with acceptance/rejection state |
| `UnderwritingReview` | Underwriter decisions (`APPROVED`, `DECLINED`, `NEEDS_INFO`), risk scores, loadings |
| `PolicyPayment` | Idempotent premium payments triggering instant policy issuance |
| `Policy` | Active/issued insurance policies covering vehicles/assets |
| `PolicyEndorsement` / `PolicyRenewal` | Mid-term coverage endorsements and 12-month term renewals |

### 2.3 Claims, Evidence, Supplements & Presence (7 Models)
| Model | Purpose |
| :--- | :--- |
| `Claim` | Core claim aggregate (`claimNumber`, `status`, optimistic concurrency `version`, adjuster link) |
| `ClaimEvidence` | Photos/videos/metadata captured via camera or staff upload + `pgvector` embeddings |
| `DetectedDamage` | AI/manual bounding boxes, part type, material, severity, confidence, repair action |
| `ClaimSupplement` | Post-initial supplemental repair requests with review status & amounts |
| `ClaimTransitionLog` | Immutable FSM state change history |
| `ClaimAuditLog` | Field-level override & modification audit trail |
| `ClaimLock` | Active adjuster presence leases with TTL expiration |

### 2.4 Billing, AI Assessment, Reconciliation, Actuarial & Fraud (10 Models)
| Model | Purpose |
| :--- | :--- |
| `BillDocument` | Uploaded repair garage estimate/invoice documents |
| `BillLineItem` | Parsed part/labor line items with claimed cost, approval status & dispute fields |
| `ReconciliationSummary` | Aggregated AI-vs-bill variance summary per claim |
| `ReconciledLineItem` | Per-line verification, system deduction, approved cost, and manual override metadata |
| `ActuarialAssessment` | Decimal-safe gross cost, depreciation, deductible, and net payout waterfall |
| `AIDamageAssessment` | Structured AI baseline/damage comparison snapshots |
| `ClaimAmountRevision` | Historical payout revisions and approval adjustments |
| `FraudScorecard` | Composite `0..100` fraud score and `FraudRiskTier` per claim |
| `FraudIndicator` | Individual triggered fraud signals, metadata, and SIU override justifications |

### 2.5 Double-Entry GAAP Financial Ledger (5 Models)
| Model | Purpose |
| :--- | :--- |
| `LedgerAccount` | Chart of Accounts (`ASSET`, `LIABILITY`, `EQUITY`, `REVENUE`, `EXPENSE`) |
| `LedgerJournalEntry` | Balanced financial journal headers (`entryNumber`, `status`, idempotency key) |
| `LedgerTransactionLine` | Individual `DEBIT` / `CREDIT` postings against `LedgerAccount` |
| `SettlementVoucher` | Authorized claim payout vouchers linked to journal entries |
| `PaymentDisbursement` | Outbound disbursement tracking and settlement reference records |

### 2.6 Dynamic Master Data, Navigation, Preferences, Notifications & Audit (10 Models)
| Model | Purpose |
| :--- | :--- |
| `DynamicMenuItem` | Database-driven sidebar navigation items (`menuKey`, `parentKey`, `navLink`, `requiredPermission`, `sortOrder`) |
| `VehiclePartCatalog` | Master OEM/aftermarket part pricing, labor hours, and depreciation overrides |
| `DepreciationRule` | Material-type and vehicle-age depreciation tiers ordered by priority |
| `AutomationRule` | Configurable STP and Fraud rule thresholds and actions |
| `RepairGarage` | Partner/blacklisted repair garage registry with hourly labor rates |
| `SystemSetting` | Runtime configuration store (`STRING`, `NUMBER`, `BOOLEAN`, `JSON`, `SECRET`) |
| `UserThemePreference` | Per-user light/dark theme persistence |
| `Notification` | Persistent per-user alert feed with `isRead`, `linkUrl`, and SSE delivery |
| `SecurityAuditLog` | Authentication, Master Password rotation/entry, and Super Admin override logs |
| `SystemActivityAuditLog` | Platform-wide HTTP request/mutation telemetry log |

---

## 3. PostgreSQL Enums (17)

`ClaimStatus`, `VehiclePartType`, `MaterialType`, `DamageSeverity`, `FraudRiskTier`, `FraudIndicatorType`, `LedgerAccountType`, `LedgerEntryType`, `JournalStatus`, `SettingValueType`, `AutomationRuleType`, `AuthAuditEventType`, `PolicyApplicationStatus`, `QuoteStatus`, `UnderwritingDecision`, `PolicyPaymentStatus`, `PolicyLifecycleStatus`.

---

## 4. Migration History (14 Forward-Only Migrations)

> **Policy:** Never run `prisma migrate reset` or drop tables on live data. Always author additive, forward-only migrations.

| # | Migration Folder | Summary |
| :--- | :--- | :--- |
| 1 | `20261126000000_init_omniclaim_enterprise` | Enables `pgvector` extension; creates initial 30 core tables & 12 enums |
| 2 | `20261126010000_add_system_activity_audit_log` | Adds `SystemActivityAuditLog` with 6 query indexes |
| 3 | `20261127000000_phase1_enterprise_hardening` | Adds `RefreshToken`, `ClaimSupplement`, `PaymentDisbursement`, and hardening indexes |
| 4 | `20261127010000_add_policy_application_system` | Adds `PolicyCategory`, `PolicyProduct`, `PolicyApplication`, quotes, underwriting, endorsements, renewals |
| 5 | `20261127020000_feature1_camera_and_feature2_vehicle_types` | Adds `VehicleType` and live camera evidence capture metadata |
| 6 | `20261127030000_user_must_change_password` | Adds `User.mustChangePassword` for first-login password enforcement |
| 7 | `20261127040000_feature_asset_image_and_ai_assessment` | Adds `AIDamageAssessment`, `ClaimAmountRevision`, and `UserThemePreference` |
| 8 | `20261127040000_permission_group_name` | Adds `groupName` categorization for permissions |
| 9 | `20261129000000_phase_b_claims_and_notifications` | Adds `Notification` table and Phase B claim/supplement/bill fields |
| 10 | `20261129010000_permission_display_name` | Adds human-readable `displayName` support |
| 11 | `20261129020000_module_master_college_erp` | Creates `ModuleMaster` hierarchy table and `Role` hierarchy flags (`level`, `isSystemAdmin`, `isAdmin`, `systemDefault`) |
| 12 | `20261129030000_role_permission_module_master_id` | Migrates `RolePermission` foreign key to `moduleMasterId` (`ModuleMaster`) |
| 13 | `20261201000000_role_permission_pk_module_master` | Aligns `RolePermission` composite PK `(roleId, moduleMasterId)` & FK to `ModuleMaster(id)` and relaxes legacy `permissionId` NOT NULL |
| 14 | `20261201010000_user_theme_preference_timestamps` | Adds missing `createdAt` & `updatedAt` columns to `UserThemePreference` |

---

## 5. Seeding Architecture & Commands

OmniClaim supports **two complementary, 100% idempotent seeding workflows**:

### A. TypeScript Master Seeder (`packages/database/src/seed-engine.ts`)
Invoked via `prisma/seed.ts` or automatically on API boot (`AUTO_SEED_ON_BOOT=true`). Upserts:
- `ModuleMaster` (`2` Groups → `12` Modules → `41` Rights)
- `6` Roles + `RolePermission` links
- `5` Seeded Users (Gujarati-named demo personas)
- `8` System Settings, `DynamicMenuItem` records, `6` Parts, `8` Depreciation Rules, `4` Automation Rules, `3` Garages, `6` Ledger Accounts, `5` Categories, `3` Vehicle Types, `10` Products, `3` Policies, `3+` Claims, `2` Journal Entries, and Audit Logs.

```bash
pnpm --filter @omniclaim/database db:generate
pnpm --filter @omniclaim/database db:migrate:deploy
pnpm --filter @omniclaim/database build
pnpm --filter @omniclaim/database db:seed
```

### B. Standalone Modular & JSON Seeders (`packages/database/seeders/`)
All master seed data is also exported as clean JSON snapshots in `packages/database/seeders/data/*.json` (12 files):
- `01-menus.seeder.js` — Idempotently seeds all **27 sidebar menu items** from `data/dynamic_menus.json`
- `02-permissions.seeder.js` — Seeds granular rights & role mappings from `data/permissions.json`
- `03-module-master.seeder.js` — Upserts the full **55-node `ModuleMaster` tree** (`2` Groups → `12` Modules → `41` Rights)
- `run-seeders.js` — Runs JSON data seeders across master tables
- `scripts/generate-seeder.js` — Exports live DB master data back into `seeders/data/*.json`

```bash
# Run individual modular seeders (after building @omniclaim/database)
node packages/database/seeders/01-menus.seeder.js
node packages/database/seeders/03-module-master.seeder.js
```
