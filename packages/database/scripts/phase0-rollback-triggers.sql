-- Emergency DBA Recovery Script for Phase 0 Triggers
-- Non-destructive: only drops immutability triggers for authorized emergency maintenance.
-- Does NOT drop columns or delete rows. Re-apply trigger definitions from
-- packages/database/prisma/migrations/20261201020000_phase0_security_audit_ledger_archival/migration.sql
-- immediately after maintenance completes.

DROP TRIGGER IF EXISTS trg_system_activity_audit_append_only ON "SystemActivityAuditLog";
DROP TRIGGER IF EXISTS trg_security_audit_append_only ON "SecurityAuditLog";
DROP TRIGGER IF EXISTS trg_ledger_journal_posted_immutable ON "LedgerJournalEntry";
DROP TRIGGER IF EXISTS trg_ledger_line_posted_immutable ON "LedgerTransactionLine";
