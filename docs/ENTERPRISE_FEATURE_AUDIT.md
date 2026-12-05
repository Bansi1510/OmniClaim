# OmniClaim Enterprise — Enterprise Feature Audit

**Audit Date:** 2026-12-04  
**Scope:** Existing OmniClaim Enterprise Monorepo (`apps/api`, `apps/web`, `apps/ai-service`, `apps/mobile`, `packages/database`, `packages/shared-types`).

---

## 1. Verified Baseline Inventory
- **Database:** 50 Prisma models, 18 enums, 16 forward-only migrations (`packages/database/prisma/schema.prisma`).
- **Backend:** 20 active NestJS modules, 12 controllers, 137 route handlers (`apps/api/src`).
- **Frontend:** 26 `page.tsx` routes (28 Next.js build entries) on port `2211` using DevExtreme DataGrid (`devextreme-react` 26.1.7) and 6 white-surface color palettes.
- **Automated Tests:** 12/12 API Jest suites (74/74 tests), 70/70 live E2E checks.

---

## 2. Capability Gap Analysis (10 Enterprise Features + Technical Improvements)

| Feature Area | Existing Assets Reused | Missing Capabilities Identified | Target Status |
| :--- | :--- | :--- | :--- |
| **1. Analytics & Reporting** | `Policy`, `Claim`, `LedgerJournalEntry`, `FraudScorecard`, `AiProcessingJob`, `PolicyPayment` | Dedicated aggregated KPIs, date/category/product/AI/fraud breakdowns, PDF/Excel/CSV `ExportJob` history & RBAC enforcement | Implementing in `AnalyticsModule` |
| **2. Workflow Automation** | `AutomationRule`, `ClaimFsmService`, `UnderwritingReview` | Configurable `WorkflowDefinition`, idempotent `WorkflowExecution` stages, SLA deadlines, escalations, approval/rejection history | Implementing in `WorkflowsModule` |
| **3. Customer Communication Center** | `Notification` model, SSE stream (`NotificationsModule`) | Multi-channel (`IN_APP`/`EMAIL`/`SMS`/`PUSH`), multilingual (`en`/`gu`/`hi`) `NotificationTemplate`s, `NotificationDelivery` retries & error logs | Implementing in `CommunicationsModule` |
| **4. Security & Session Monitoring** | `RefreshToken`, `SecurityAuditLog`, `RateLimitGuard`, `AuthService` | Admin/user active session list (`RefreshToken`), session revocation UI/API, login history, suspicious/privileged event monitoring | Implementing in `SecurityModule` |
| **5. Backup & Disaster Recovery** | `docs/BACKUP_AND_DISASTER_RECOVERY.md` | `BackupExecution` tracking, checksum/RPO/RTO logging, verification & recovery runbook UI/API | Implementing in `BackupModule` |
| **6. Integration & API Management** | `WebhookController` (inbound AI webhook) | Outbound `ApiKey` (SHA-256 hashed, rate-limited, revocable), `WebhookEndpoint` (SSRF-protected), `WebhookDelivery` retries & DLQ | Implementing in `IntegrationsModule` |
| **7. Document Management System** | `StorageModule`, `ClaimEvidence`, `PolicyApplicationDocument` | Centralized `ManagedDocument` + immutable `DocumentVersion` history, expiry dates, verification/rejection workflow | Implementing in `DocumentsModule` |
| **8. Fraud Investigation System** | `FraudScorecard`, `FraudIndicator`, `pgvector` similarity | `FraudInvestigation` case lifecycle (`OPEN`→`IN_REVIEW`→`ESCALATED`→`CONFIRMED_FRAUD`/`CLEARED`), investigator notes, human override tracking | Implementing in `FraudModule` |
| **9. System Config & Feature Flags** | `SystemSetting` | `FeatureFlag` (role/env/rollout%), `SystemConfigHistory` audit & rollback | Implementing in `GovernanceModule` |
| **10. Observability, Search, Import & Governance** | `HealthController`, `x-request-id`, `SystemActivityAuditLog` | `ObservabilityModule` metrics/slow-query/queue telemetry, permission-aware `GlobalSearch`, `ImportJob` CSV/JSON bulk importer, retention policies | Implementing in `EnterpriseOpsModule` |
