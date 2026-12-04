# OmniClaim Enterprise — Backup & Disaster Recovery Runbook

## 1. Recovery Objectives (Target SLAs)

| Tier | Component | Target RPO | Target RTO | Mechanism |
| :--- | :--- | :---: | :---: | :--- |
| **Tier 1** | PostgreSQL (`neondb` / PG 16+) | **≤ 5 minutes** | **≤ 30 minutes** | Managed PITR (Neon branch restore / WAL archiving) + daily logical `pg_dump` |
| **Tier 2** | Evidence Object Storage (S3 / R2) | **0 (immutable)** | **≤ 1 hour** | S3 Object Versioning + Cross-Region Replication (CRR) + `isImmutableOriginal` |
| **Tier 3** | Redis Cache & Locks | Ephemeral / Rebuildable | **≤ 5 minutes** | Managed Redis AOF/RDB snapshots; RBAC cache rebuilds automatically from PostgreSQL |

## 2. Database Backup & Point-in-Time Recovery (PITR)

- **Daily Logical Snapshot:**
  ```powershell
  pg_dump "$env:DATABASE_URL" --format=custom --no-owner --file="backups/omniclaim_$(Get-Date -Format 'yyyyMMdd_HHmmss').dump"
  ```
- **Forward-Only Migration Rule:** Never run `prisma migrate reset` in staging or production. Always inspect SQL, take a pre-migration snapshot/branch point, and run:
  ```powershell
  $env:PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK="1"
  pnpm --filter @omniclaim/database db:migrate:deploy
  ```
- **Restore Procedure (Staging Verification Drill):**
  1. Provision a fresh target database or Neon recovery branch.
  2. Restore logical dump (`pg_restore --no-owner --dbname="$TARGET_DATABASE_URL" <dump-file>`) or Neon PITR timestamp.
  3. Run `pnpm --filter @omniclaim/database db:migrate:status` to confirm all 16 migrations are healthy.
  4. Verify `GET /api/v1/audit/integrity/verify` returns `overallValid: true` and `GET /api/v1/ledger/trial-balance` returns `isBalanced: true`.

## 3. Evidence Storage Backup & Retention

- Enable bucket versioning and Object Lock / Lifecycle rules on the production S3-compatible bucket (`originals/` prefix protected against overwrite/delete).
- Audit logs (`SystemActivityAuditLog`, `SecurityAuditLog`) enforce a minimum **90-day** active window and **7-year** default `retentionUntil` archival window; `POST /api/v1/audit/retention/archive` marks `archivedAt` without deleting hash-chained rows.

> **Verification Note:** Automated PITR and S3 CRR depend on production cloud provider configuration and must be exercised via a scheduled staging restore drill before go-live.
