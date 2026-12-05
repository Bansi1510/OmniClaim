# Database Transaction Guide (Prisma → Sequelize)

## 1. Interactive Transactions
- **Current (Prisma):** `await this.prisma.$transaction(async (tx) => { ... }, { maxWait: 10000, timeout: 20000 })`.
- **Target (Sequelize):** `await this.sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED }, async (transaction) => { ... })`.

## 2. Critical Financial & Audit Paths
- **Audit Hash Chain (`AuditService`):** Execute `SELECT pg_advisory_xact_lock(918273645)` inside the Sequelize transaction (`{ transaction }`) before reading `MAX(sequenceNumber)` and inserting the next SHA-256 chained record.
- **Double-Entry Settlement (`LedgerService`):** Use `Transaction.ISOLATION_LEVELS.SERIALIZABLE` or `FOR UPDATE` row locking on `Claim` + `idempotencyKey` unique constraint (`SETTLE-<claimId>`).
- **Optimistic Concurrency (`ClaimFsmService`):** Update with `where: { id, version: expectedVersion }` and assert `affectedCount === 1` (`409 Conflict` if `0`).
