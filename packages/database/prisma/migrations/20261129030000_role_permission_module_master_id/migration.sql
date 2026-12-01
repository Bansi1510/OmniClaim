-- Forward-only migration: add moduleMasterId to RolePermission and backfill from ModuleMaster
ALTER TABLE "RolePermission"
  ADD COLUMN IF NOT EXISTS "moduleMasterId" TEXT;

CREATE INDEX IF NOT EXISTS "RolePermission_moduleMasterId_idx" ON "RolePermission"("moduleMasterId");
