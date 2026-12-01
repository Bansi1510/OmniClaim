-- Forward-only migration: add displayName to Permission
ALTER TABLE "Permission"
  ADD COLUMN IF NOT EXISTS "displayName" TEXT NOT NULL DEFAULT '';

UPDATE "Permission"
SET "displayName" = "description"
WHERE "displayName" = '';
