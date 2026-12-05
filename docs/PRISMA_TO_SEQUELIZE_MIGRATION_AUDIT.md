# OmniClaim Enterprise — Prisma to Sequelize Migration Audit & Status

**Status:** Stage 1 (Repository Inspection & Audit) **Completed** · Stages 2–10 (Sequelize Runtime Cutover) **Pending**  
**Reason for Preserving Prisma Runtime:** The existing API contains **86** Prisma import references and **384** `prisma.<model>.<operation>` call sites across **28** NestJS modules, **66** Prisma models, **18** enums, and **17** forward-only migrations. Per Section 15.13, Prisma runtime dependencies are preserved until all 66 Sequelize models, associations, transactions, and 13 Jest suites are migrated and verified.

## 1. Audited Inventory
- **Models (`66`):** All 50 core models + 16 enterprise expansion models in `packages/database/prisma/schema.prisma`.
- **Enums (`18`):** `ClaimStatus`, `VehiclePartType`, `MaterialType`, `DamageSeverity`, `AiJobStatus`, `FraudRiskTier`, `FraudIndicatorType`, `LedgerAccountType`, `LedgerEntryType`, `JournalStatus`, `SettingValueType`, `AutomationRuleType`, `AuthAuditEventType`, `PolicyApplicationStatus`, `QuoteStatus`, `UnderwritingDecision`, `PolicyPaymentStatus`, `PolicyLifecycleStatus`.
- **Migrations (`17`):** Forward-only SQL migrations in `packages/database/prisma/migrations/` (latest: `20261204190000_enterprise_feature_expansion`).
- **Database Triggers & Raw SQL:** Append-only audit triggers (`trg_system_activity_audit_append_only`, `trg_security_audit_append_only`), ledger immutability triggers (`trg_ledger_journal_posted_immutable`, `trg_ledger_line_posted_immutable`), advisory-lock hash chaining, and `pgvector` similarity queries.
- **AI Service (`apps/ai-service`):** Uses Python FastAPI without Prisma; remains unaffected by Node.js ORM selection.
