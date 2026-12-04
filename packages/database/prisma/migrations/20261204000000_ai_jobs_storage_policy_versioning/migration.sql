-- Forward-only migration: Persistent AI Jobs, Evidence Storage Security & Policy Versioning
-- Zero destructive data loss; includes idempotent PolicyVersion backfill.

-- 1. AiJobStatus enum & AiProcessingJob durable queue table
DO $$ BEGIN
  CREATE TYPE "AiJobStatus" AS ENUM ('QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED', 'RETRYING', 'DEAD_LETTER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "AiProcessingJob" (
  "id" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "claimId" TEXT NOT NULL,
  "evidenceIdsJson" JSONB,
  "status" "AiJobStatus" NOT NULL DEFAULT 'QUEUED',
  "attemptCount" INTEGER NOT NULL DEFAULT 0,
  "maxAttempts" INTEGER NOT NULL DEFAULT 3,
  "nextRetryAt" TIMESTAMP(3),
  "modelVersion" TEXT,
  "ruleVersion" TEXT,
  "avgConfidence" DOUBLE PRECISION,
  "requiresHumanReview" BOOLEAN NOT NULL DEFAULT false,
  "rawResultJson" JSONB,
  "lastError" TEXT,
  "queuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "startedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "failedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AiProcessingJob_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AiProcessingJob_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "Claim"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "AiProcessingJob_idempotencyKey_key" ON "AiProcessingJob"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "AiProcessingJob_claimId_status_idx" ON "AiProcessingJob"("claimId", "status");
CREATE INDEX IF NOT EXISTS "AiProcessingJob_status_nextRetryAt_idx" ON "AiProcessingJob"("status", "nextRetryAt");

-- 2. AI Model traceability & preserved original AI assessment
ALTER TABLE "DetectedDamage"
  ADD COLUMN IF NOT EXISTS "modelVersion" TEXT,
  ADD COLUMN IF NOT EXISTS "aiJobId" TEXT;

ALTER TABLE "AIDamageAssessment"
  ADD COLUMN IF NOT EXISTS "originalAssessmentJson" JSONB,
  ADD COLUMN IF NOT EXISTS "modelVersion" TEXT,
  ADD COLUMN IF NOT EXISTS "aiJobId" TEXT,
  ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- 3. Evidence Storage Provider & Malware Scan metadata
ALTER TABLE "ClaimEvidence"
  ADD COLUMN IF NOT EXISTS "storageProvider" TEXT NOT NULL DEFAULT 'LOCAL',
  ADD COLUMN IF NOT EXISTS "storageBucket" TEXT,
  ADD COLUMN IF NOT EXISTS "isImmutableOriginal" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "processedVariantKey" TEXT,
  ADD COLUMN IF NOT EXISTS "scanStatus" TEXT NOT NULL DEFAULT 'CLEAN',
  ADD COLUMN IF NOT EXISTS "scannedAt" TIMESTAMP(3);

-- 4. PolicyVersion immutable snapshot table + Claim.policyVersionId
CREATE TABLE IF NOT EXISTS "PolicyVersion" (
  "id" TEXT NOT NULL,
  "policyId" TEXT NOT NULL,
  "versionNumber" INTEGER NOT NULL,
  "productId" TEXT,
  "productVersion" INTEGER NOT NULL DEFAULT 1,
  "coverageLimit" DECIMAL(12,2) NOT NULL,
  "baseDeductible" DECIMAL(12,2) NOT NULL,
  "annualPremium" DECIMAL(12,2) NOT NULL,
  "effectiveFrom" TIMESTAMP(3) NOT NULL,
  "effectiveTo" TIMESTAMP(3),
  "productSnapshotJson" JSONB,
  "endorsementId" TEXT,
  "renewalId" TEXT,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PolicyVersion_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PolicyVersion_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "Policy"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "PolicyVersion_policyId_versionNumber_key" ON "PolicyVersion"("policyId", "versionNumber");
CREATE INDEX IF NOT EXISTS "PolicyVersion_policyId_effectiveFrom_effectiveTo_idx" ON "PolicyVersion"("policyId", "effectiveFrom", "effectiveTo");

ALTER TABLE "Claim"
  ADD COLUMN IF NOT EXISTS "policyVersionId" TEXT;

DO $$ BEGIN
  ALTER TABLE "Claim"
    ADD CONSTRAINT "Claim_policyVersionId_fkey"
    FOREIGN KEY ("policyVersionId") REFERENCES "PolicyVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 5. Idempotent PolicyVersion #1 backfill for all existing policies & claims
INSERT INTO "PolicyVersion" (
  "id", "policyId", "versionNumber", "productId", "productVersion",
  "coverageLimit", "baseDeductible", "annualPremium",
  "effectiveFrom", "effectiveTo", "productSnapshotJson", "createdAt"
)
SELECT
  'pv1-' || p."id",
  p."id",
  1,
  p."productId",
  COALESCE(pp."version", 1),
  p."coverageLimit",
  p."baseDeductible",
  p."annualPremium",
  p."startDate",
  p."endDate",
  jsonb_build_object(
    'policyNumber', p."policyNumber",
    'productCode', pp."productCode",
    'productName', pp."name",
    'exclusionsJson', pp."exclusionsJson",
    'addonsJson', pp."addonsJson"
  ),
  p."createdAt"
FROM "Policy" p
LEFT JOIN "PolicyProduct" pp ON pp."id" = p."productId"
WHERE NOT EXISTS (
  SELECT 1 FROM "PolicyVersion" pv WHERE pv."policyId" = p."id" AND pv."versionNumber" = 1
);

UPDATE "Claim" c
SET "policyVersionId" = pv."id"
FROM "PolicyVersion" pv
WHERE pv."policyId" = c."policyId"
  AND pv."versionNumber" = 1
  AND c."policyVersionId" IS NULL;
