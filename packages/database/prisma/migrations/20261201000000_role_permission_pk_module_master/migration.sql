-- Forward-only migration: align RolePermission primary key & FK cleanly to (roleId, moduleMasterId)

-- 1. Backfill any missing moduleMasterId from legacy Permission table by matching slug
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'RolePermission' AND column_name = 'permissionId'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_name = 'Permission'
  ) THEN
    UPDATE "RolePermission" rp
    SET "moduleMasterId" = mm.id
    FROM "Permission" p
    JOIN "ModuleMaster" mm ON mm.slug = p.slug
    WHERE rp."permissionId" = p.id
      AND rp."moduleMasterId" IS NULL;
  END IF;
END $$;

-- 2. Deduplicate any overlapping (roleId, moduleMasterId) pairs before installing composite PK
DELETE FROM "RolePermission" a
USING "RolePermission" b
WHERE a.ctid < b.ctid
  AND a."roleId" = b."roleId"
  AND a."moduleMasterId" = b."moduleMasterId";

-- 3. Remove any orphaned legacy rows that could not map to a ModuleMaster right
DELETE FROM "RolePermission" WHERE "moduleMasterId" IS NULL;

-- 4. Relax legacy permissionId constraint without dropping column
ALTER TABLE "RolePermission" DROP CONSTRAINT IF EXISTS "RolePermission_pkey";
ALTER TABLE "RolePermission" DROP CONSTRAINT IF EXISTS "RolePermission_permissionId_fkey";
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'RolePermission' AND column_name = 'permissionId'
  ) THEN
    ALTER TABLE "RolePermission" ALTER COLUMN "permissionId" DROP NOT NULL;
  END IF;
END $$;

-- 5. Enforce NOT NULL, composite Primary Key, and FK on moduleMasterId -> ModuleMaster(id)
ALTER TABLE "RolePermission" ALTER COLUMN "moduleMasterId" SET NOT NULL;
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("roleId", "moduleMasterId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'RolePermission_moduleMasterId_fkey'
  ) THEN
    ALTER TABLE "RolePermission"
      ADD CONSTRAINT "RolePermission_moduleMasterId_fkey"
      FOREIGN KEY ("moduleMasterId") REFERENCES "ModuleMaster"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
