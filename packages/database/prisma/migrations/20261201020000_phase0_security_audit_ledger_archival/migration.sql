-- Phase 0 Migration: Critical Security, Tamper-Evident Audit Logs, Posted Financial Journal Immutability & Historical Record Protection
-- Forward-only, additive, zero destructive data loss.

-- 1. Extend AuthAuditEventType enum for password change, session revocation, and user deactivation
ALTER TYPE "AuthAuditEventType" ADD VALUE IF NOT EXISTS 'PASSWORD_CHANGED';
ALTER TYPE "AuthAuditEventType" ADD VALUE IF NOT EXISTS 'SESSIONS_REVOKED_ALL';
ALTER TYPE "AuthAuditEventType" ADD VALUE IF NOT EXISTS 'USER_DEACTIVATED';

-- 2. User session revocation & deactivation metadata
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "tokenVersion" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "deactivatedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "deactivationReason" TEXT;

-- 3. Historical archival metadata on Policy, Claim, and PolicyApplication
ALTER TABLE "Policy"
  ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "archivedById" TEXT,
  ADD COLUMN IF NOT EXISTS "archiveReason" TEXT;

ALTER TABLE "Claim"
  ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "archivedById" TEXT,
  ADD COLUMN IF NOT EXISTS "archiveReason" TEXT;

ALTER TABLE "PolicyApplication"
  ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "archivedById" TEXT,
  ADD COLUMN IF NOT EXISTS "archiveReason" TEXT;

-- 4. Financial journal audit & reversal/adjustment metadata
ALTER TABLE "LedgerJournalEntry"
  ADD COLUMN IF NOT EXISTS "adjustedFromJournalId" TEXT,
  ADD COLUMN IF NOT EXISTS "postedById" TEXT,
  ADD COLUMN IF NOT EXISTS "voidedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "voidedById" TEXT,
  ADD COLUMN IF NOT EXISTS "voidReason" TEXT;

-- 5. Tamper-evident hash chain & controlled retention archival columns on Audit tables
ALTER TABLE "SystemActivityAuditLog"
  ADD COLUMN IF NOT EXISTS "sequenceNo" INTEGER,
  ADD COLUMN IF NOT EXISTS "previousHash" TEXT,
  ADD COLUMN IF NOT EXISTS "entryHash" TEXT,
  ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "retentionUntil" TIMESTAMP(3);

ALTER TABLE "SecurityAuditLog"
  ADD COLUMN IF NOT EXISTS "sequenceNo" INTEGER,
  ADD COLUMN IF NOT EXISTS "previousHash" TEXT,
  ADD COLUMN IF NOT EXISTS "entryHash" TEXT,
  ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "retentionUntil" TIMESTAMP(3);

-- 6. Deterministic SHA-256 hash-chain backfill for all pre-existing SystemActivityAuditLog rows
DO $$
DECLARE
  r RECORD;
  v_seq INTEGER := 0;
  v_prev_hash TEXT := 'GENESIS';
  v_canonical TEXT;
  v_hash TEXT;
BEGIN
  SELECT COALESCE(MAX("sequenceNo"), 0) INTO v_seq FROM "SystemActivityAuditLog";
  IF v_seq > 0 THEN
    SELECT "entryHash" INTO v_prev_hash
    FROM "SystemActivityAuditLog"
    WHERE "sequenceNo" = v_seq;
    IF v_prev_hash IS NULL THEN
      v_prev_hash := 'GENESIS';
    END IF;
  END IF;

  FOR r IN
    SELECT *
    FROM "SystemActivityAuditLog"
    WHERE "sequenceNo" IS NULL OR "entryHash" IS NULL
    ORDER BY "createdAt" ASC, "id" ASC
  LOOP
    v_seq := v_seq + 1;
    v_canonical :=
      v_seq::TEXT || '|' ||
      v_prev_hash || '|' ||
      r."id" || '|' ||
      r."method" || '|' ||
      r."path" || '|' ||
      r."module" || '|' ||
      COALESCE(r."entityType", '') || '|' ||
      COALESCE(r."entityId", '') || '|' ||
      r."action" || '|' ||
      r."statusCode"::TEXT || '|' ||
      CASE WHEN r."success" THEN 'true' ELSE 'false' END || '|' ||
      COALESCE(r."userId", '') || '|' ||
      COALESCE(r."username", '') || '|' ||
      CASE WHEN r."isMasterLogin" THEN 'true' ELSE 'false' END || '|' ||
      to_char(r."createdAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');

    v_hash := encode(sha256(convert_to(v_canonical, 'UTF8')), 'hex');

    UPDATE "SystemActivityAuditLog"
    SET
      "sequenceNo" = v_seq,
      "previousHash" = v_prev_hash,
      "entryHash" = v_hash,
      "retentionUntil" = COALESCE("retentionUntil", r."createdAt" + INTERVAL '7 years')
    WHERE "id" = r."id";

    v_prev_hash := v_hash;
  END LOOP;
END $$;

-- 7. Deterministic SHA-256 hash-chain backfill for all pre-existing SecurityAuditLog rows
DO $$
DECLARE
  r RECORD;
  v_seq INTEGER := 0;
  v_prev_hash TEXT := 'GENESIS';
  v_canonical TEXT;
  v_hash TEXT;
BEGIN
  SELECT COALESCE(MAX("sequenceNo"), 0) INTO v_seq FROM "SecurityAuditLog";
  IF v_seq > 0 THEN
    SELECT "entryHash" INTO v_prev_hash
    FROM "SecurityAuditLog"
    WHERE "sequenceNo" = v_seq;
    IF v_prev_hash IS NULL THEN
      v_prev_hash := 'GENESIS';
    END IF;
  END IF;

  FOR r IN
    SELECT *
    FROM "SecurityAuditLog"
    WHERE "sequenceNo" IS NULL OR "entryHash" IS NULL
    ORDER BY "createdAt" ASC, "id" ASC
  LOOP
    v_seq := v_seq + 1;
    v_canonical :=
      v_seq::TEXT || '|' ||
      v_prev_hash || '|' ||
      r."id" || '|' ||
      r."eventType"::TEXT || '|' ||
      COALESCE(r."targetUserId", '') || '|' ||
      r."actorIdentifier" || '|' ||
      r."platform" || '|' ||
      to_char(r."createdAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');

    v_hash := encode(sha256(convert_to(v_canonical, 'UTF8')), 'hex');

    UPDATE "SecurityAuditLog"
    SET
      "sequenceNo" = v_seq,
      "previousHash" = v_prev_hash,
      "entryHash" = v_hash,
      "retentionUntil" = COALESCE("retentionUntil", r."createdAt" + INTERVAL '7 years')
    WHERE "id" = r."id";

    v_prev_hash := v_hash;
  END LOOP;
END $$;

-- 8. Indexes matching Prisma schema
CREATE INDEX IF NOT EXISTS "Policy_archivedAt_idx" ON "Policy"("archivedAt");
CREATE INDEX IF NOT EXISTS "Claim_archivedAt_idx" ON "Claim"("archivedAt");
CREATE INDEX IF NOT EXISTS "PolicyApplication_archivedAt_idx" ON "PolicyApplication"("archivedAt");
CREATE INDEX IF NOT EXISTS "LedgerJournalEntry_reversalOfJournalId_idx" ON "LedgerJournalEntry"("reversalOfJournalId");

CREATE UNIQUE INDEX IF NOT EXISTS "SystemActivityAuditLog_sequenceNo_key" ON "SystemActivityAuditLog"("sequenceNo");
CREATE INDEX IF NOT EXISTS "SystemActivityAuditLog_archivedAt_idx" ON "SystemActivityAuditLog"("archivedAt");
CREATE INDEX IF NOT EXISTS "SystemActivityAuditLog_retentionUntil_idx" ON "SystemActivityAuditLog"("retentionUntil");

CREATE UNIQUE INDEX IF NOT EXISTS "SecurityAuditLog_sequenceNo_key" ON "SecurityAuditLog"("sequenceNo");
CREATE INDEX IF NOT EXISTS "SecurityAuditLog_archivedAt_idx" ON "SecurityAuditLog"("archivedAt");
CREATE INDEX IF NOT EXISTS "SecurityAuditLog_retentionUntil_idx" ON "SecurityAuditLog"("retentionUntil");

-- 9. Replace destructive ON DELETE CASCADE / SET NULL foreign keys with ON DELETE RESTRICT
ALTER TABLE "ClaimSupplement" DROP CONSTRAINT IF EXISTS "ClaimSupplement_claimId_fkey";
ALTER TABLE "ClaimSupplement"
  ADD CONSTRAINT "ClaimSupplement_claimId_fkey"
  FOREIGN KEY ("claimId") REFERENCES "Claim"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PaymentDisbursement" DROP CONSTRAINT IF EXISTS "PaymentDisbursement_claimId_fkey";
ALTER TABLE "PaymentDisbursement"
  ADD CONSTRAINT "PaymentDisbursement_claimId_fkey"
  FOREIGN KEY ("claimId") REFERENCES "Claim"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClaimEvidence" DROP CONSTRAINT IF EXISTS "ClaimEvidence_claimId_fkey";
ALTER TABLE "ClaimEvidence"
  ADD CONSTRAINT "ClaimEvidence_claimId_fkey"
  FOREIGN KEY ("claimId") REFERENCES "Claim"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClaimAmountRevision" DROP CONSTRAINT IF EXISTS "ClaimAmountRevision_claimId_fkey";
ALTER TABLE "ClaimAmountRevision"
  ADD CONSTRAINT "ClaimAmountRevision_claimId_fkey"
  FOREIGN KEY ("claimId") REFERENCES "Claim"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClaimTransitionLog" DROP CONSTRAINT IF EXISTS "ClaimTransitionLog_claimId_fkey";
ALTER TABLE "ClaimTransitionLog"
  ADD CONSTRAINT "ClaimTransitionLog_claimId_fkey"
  FOREIGN KEY ("claimId") REFERENCES "Claim"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClaimAuditLog" DROP CONSTRAINT IF EXISTS "ClaimAuditLog_claimId_fkey";
ALTER TABLE "ClaimAuditLog"
  ADD CONSTRAINT "ClaimAuditLog_claimId_fkey"
  FOREIGN KEY ("claimId") REFERENCES "Claim"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SettlementVoucher" DROP CONSTRAINT IF EXISTS "SettlementVoucher_claimId_fkey";
ALTER TABLE "SettlementVoucher"
  ADD CONSTRAINT "SettlementVoucher_claimId_fkey"
  FOREIGN KEY ("claimId") REFERENCES "Claim"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LedgerTransactionLine" DROP CONSTRAINT IF EXISTS "LedgerTransactionLine_journalEntryId_fkey";
ALTER TABLE "LedgerTransactionLine"
  ADD CONSTRAINT "LedgerTransactionLine_journalEntryId_fkey"
  FOREIGN KEY ("journalEntryId") REFERENCES "LedgerJournalEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PolicyPayment" DROP CONSTRAINT IF EXISTS "PolicyPayment_applicationId_fkey";
ALTER TABLE "PolicyPayment"
  ADD CONSTRAINT "PolicyPayment_applicationId_fkey"
  FOREIGN KEY ("applicationId") REFERENCES "PolicyApplication"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SecurityAuditLog" DROP CONSTRAINT IF EXISTS "SecurityAuditLog_targetUserId_fkey";
ALTER TABLE "SecurityAuditLog"
  ADD CONSTRAINT "SecurityAuditLog_targetUserId_fkey"
  FOREIGN KEY ("targetUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 10. Database-level append-only / tamper-evident triggers on Audit tables
CREATE OR REPLACE FUNCTION prevent_system_activity_audit_tamper()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Audit log table % is append-only; DELETE is prohibited (use controlled retention archival).', TG_TABLE_NAME
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW."id" IS DISTINCT FROM OLD."id"
      OR NEW."method" IS DISTINCT FROM OLD."method"
      OR NEW."path" IS DISTINCT FROM OLD."path"
      OR NEW."routePattern" IS DISTINCT FROM OLD."routePattern"
      OR NEW."module" IS DISTINCT FROM OLD."module"
      OR NEW."entityType" IS DISTINCT FROM OLD."entityType"
      OR NEW."entityId" IS DISTINCT FROM OLD."entityId"
      OR NEW."action" IS DISTINCT FROM OLD."action"
      OR NEW."statusCode" IS DISTINCT FROM OLD."statusCode"
      OR NEW."success" IS DISTINCT FROM OLD."success"
      OR NEW."durationMs" IS DISTINCT FROM OLD."durationMs"
      OR NEW."userId" IS DISTINCT FROM OLD."userId"
      OR NEW."username" IS DISTINCT FROM OLD."username"
      OR NEW."userEmail" IS DISTINCT FROM OLD."userEmail"
      OR NEW."userFullName" IS DISTINCT FROM OLD."userFullName"
      OR NEW."userRole" IS DISTINCT FROM OLD."userRole"
      OR NEW."isMasterLogin" IS DISTINCT FROM OLD."isMasterLogin"
      OR NEW."ipAddress" IS DISTINCT FROM OLD."ipAddress"
      OR NEW."userAgent" IS DISTINCT FROM OLD."userAgent"
      OR NEW."queryParams"::text IS DISTINCT FROM OLD."queryParams"::text
      OR NEW."requestBody"::text IS DISTINCT FROM OLD."requestBody"::text
      OR NEW."oldValues"::text IS DISTINCT FROM OLD."oldValues"::text
      OR NEW."newValues"::text IS DISTINCT FROM OLD."newValues"::text
      OR NEW."changedFields"::text IS DISTINCT FROM OLD."changedFields"::text
      OR NEW."errorMessage" IS DISTINCT FROM OLD."errorMessage"
      OR NEW."sequenceNo" IS DISTINCT FROM OLD."sequenceNo"
      OR NEW."previousHash" IS DISTINCT FROM OLD."previousHash"
      OR NEW."entryHash" IS DISTINCT FROM OLD."entryHash"
      OR NEW."createdAt" IS DISTINCT FROM OLD."createdAt"
    THEN
      RAISE EXCEPTION 'Audit log table % is tamper-protected; modifying immutable columns is prohibited.', TG_TABLE_NAME
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_system_activity_audit_append_only ON "SystemActivityAuditLog";
CREATE TRIGGER trg_system_activity_audit_append_only
  BEFORE UPDATE OR DELETE ON "SystemActivityAuditLog"
  FOR EACH ROW EXECUTE FUNCTION prevent_system_activity_audit_tamper();

CREATE OR REPLACE FUNCTION prevent_security_audit_tamper()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Audit log table % is append-only; DELETE is prohibited (use controlled retention archival).', TG_TABLE_NAME
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW."id" IS DISTINCT FROM OLD."id"
      OR NEW."eventType" IS DISTINCT FROM OLD."eventType"
      OR NEW."targetUserId" IS DISTINCT FROM OLD."targetUserId"
      OR NEW."actorIdentifier" IS DISTINCT FROM OLD."actorIdentifier"
      OR NEW."platform" IS DISTINCT FROM OLD."platform"
      OR NEW."ipAddress" IS DISTINCT FROM OLD."ipAddress"
      OR NEW."userAgent" IS DISTINCT FROM OLD."userAgent"
      OR NEW."metadata"::text IS DISTINCT FROM OLD."metadata"::text
      OR NEW."sequenceNo" IS DISTINCT FROM OLD."sequenceNo"
      OR NEW."previousHash" IS DISTINCT FROM OLD."previousHash"
      OR NEW."entryHash" IS DISTINCT FROM OLD."entryHash"
      OR NEW."createdAt" IS DISTINCT FROM OLD."createdAt"
    THEN
      RAISE EXCEPTION 'Audit log table % is tamper-protected; modifying immutable columns is prohibited.', TG_TABLE_NAME
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_security_audit_append_only ON "SecurityAuditLog";
CREATE TRIGGER trg_security_audit_append_only
  BEFORE UPDATE OR DELETE ON "SecurityAuditLog"
  FOR EACH ROW EXECUTE FUNCTION prevent_security_audit_tamper();

-- 11. Database-level immutability triggers on Posted / Voided Financial Journal Entries & Lines
CREATE OR REPLACE FUNCTION prevent_posted_journal_mutation()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."status" IN ('POSTED', 'VOIDED') THEN
      RAISE EXCEPTION 'Posted or voided ledger journal entry (%) cannot be deleted; create a reversal voucher instead.', OLD."entryNumber"
        USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD."status" = 'VOIDED' THEN
      RAISE EXCEPTION 'Voided ledger journal entry (%) is immutable.', OLD."entryNumber"
        USING ERRCODE = '42501';
    END IF;

    IF OLD."status" = 'POSTED' THEN
      -- Only allow transitioning POSTED -> VOIDED with void metadata while keeping all financial fields immutable
      IF NEW."status" <> 'VOIDED'
        OR NEW."id" IS DISTINCT FROM OLD."id"
        OR NEW."entryNumber" IS DISTINCT FROM OLD."entryNumber"
        OR NEW."idempotencyKey" IS DISTINCT FROM OLD."idempotencyKey"
        OR NEW."reversalOfJournalId" IS DISTINCT FROM OLD."reversalOfJournalId"
        OR NEW."adjustedFromJournalId" IS DISTINCT FROM OLD."adjustedFromJournalId"
        OR NEW."claimId" IS DISTINCT FROM OLD."claimId"
        OR NEW."description" IS DISTINCT FROM OLD."description"
        OR NEW."postedAt" IS DISTINCT FROM OLD."postedAt"
        OR NEW."postedById" IS DISTINCT FROM OLD."postedById"
        OR NEW."createdAt" IS DISTINCT FROM OLD."createdAt"
      THEN
        RAISE EXCEPTION 'Posted ledger journal entry (%) is immutable; use a reversal or adjusting entry.', OLD."entryNumber"
          USING ERRCODE = '42501';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_ledger_journal_posted_immutable ON "LedgerJournalEntry";
CREATE TRIGGER trg_ledger_journal_posted_immutable
  BEFORE UPDATE OR DELETE ON "LedgerJournalEntry"
  FOR EACH ROW EXECUTE FUNCTION prevent_posted_journal_mutation();

CREATE OR REPLACE FUNCTION prevent_posted_journal_line_mutation()
RETURNS TRIGGER AS $$
DECLARE
  v_status "JournalStatus";
BEGIN
  SELECT "status" INTO v_status
  FROM "LedgerJournalEntry"
  WHERE "id" = OLD."journalEntryId";

  IF v_status IN ('POSTED', 'VOIDED') THEN
    RAISE EXCEPTION 'LedgerTransactionLine for posted or voided journal (%) is immutable.', OLD."journalEntryId"
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_ledger_line_posted_immutable ON "LedgerTransactionLine";
CREATE TRIGGER trg_ledger_line_posted_immutable
  BEFORE UPDATE OR DELETE ON "LedgerTransactionLine"
  FOR EACH ROW EXECUTE FUNCTION prevent_posted_journal_line_mutation();
