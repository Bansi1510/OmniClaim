# OmniClaim Enterprise — Phased Implementation Plan

1. **Phase 1 — Audit & Plan:** Inspect 50 models, 18 enums, 20 NestJS modules, and 26 frontend pages (`ENTERPRISE_FEATURE_AUDIT.md`).
2. **Phase 2 — Foundation (Migration & RBAC):**
   - Add 16 additive Prisma models via forward-only migration `20261204190000_enterprise_feature_expansion`.
   - Seed granular RBAC permissions & sidebar menus via incremental seeder `packages/database/seeders/05-enterprise-modules.seeder.js`.
3. **Phase 3 — Security & Reliability:**
   - Implement `SecurityModule` (session listing/revocation, login history, security alerts), `BackupModule` (`BackupExecution` logging & checksum verification), and `IntegrationsModule` (hashed `ApiKey`, SSRF-safe `WebhookEndpoint`, HMAC-signed `WebhookDelivery` with retries).
4. **Phase 4 — Core Business Modules:**
   - Implement `WorkflowsModule` (definitions, idempotent executions, transitions, escalations), `CommunicationsModule` (multilingual templates + queued deliveries), `DocumentsModule` (versioned documents + verification/expiry), and `FraudInvestigation` case workflows inside `FraudEngineModule`.
5. **Phase 5 — Analytics, Search, Import, Feature Flags & Observability:**
   - Implement `AnalyticsModule` (KPIs, breakdowns, CSV/XLS/PDF `ExportJob`), `EnterpriseOpsModule` (Global Search, Bulk `ImportJob`, `FeatureFlag`, `SystemConfigHistory`, Data Governance retention, and Observability metrics).
6. **Phase 6 — Frontend Admin & Enterprise UI:**
   - Add DevExtreme DataGrid-backed, theme-compatible pages under `/analytics`, `/workflows`, `/communications`, `/security`, `/integrations`, `/documents`, `/fraud-investigations`, `/observability`, `/imports`, `/feature-flags`, and `/backups` plus Global Search in `AppShell`.
7. **Phase 7 — Testing, E2E & Documentation:**
   - Add Jest unit/integration tests for all new modules, run `pnpm build`, `pnpm --filter @omniclaim/api test`, live E2E verification, and complete all 13 documentation files in `docs/`.
