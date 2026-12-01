-- Forward-only migration: College-ERP ModuleMaster (Group -> Module -> Right) & Role hierarchy flags

ALTER TABLE "Role"
  ADD COLUMN IF NOT EXISTS "level" INTEGER NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS "isSystemAdmin" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "isAdmin" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "systemDefault" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS "ModuleMaster" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "slug" TEXT,
  "type" TEXT NOT NULL DEFAULT '1',
  "parentId" TEXT,
  "level" INTEGER NOT NULL DEFAULT 1,
  "icon" TEXT,
  "route" TEXT,
  "label" TEXT,
  "description" TEXT,
  "status" TEXT NOT NULL DEFAULT '1',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ModuleMaster_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ModuleMaster_slug_key" ON "ModuleMaster"("slug");
CREATE INDEX IF NOT EXISTS "ModuleMaster_parentId_idx" ON "ModuleMaster"("parentId");
CREATE INDEX IF NOT EXISTS "ModuleMaster_type_idx" ON "ModuleMaster"("type");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ModuleMaster_parentId_fkey'
  ) THEN
    ALTER TABLE "ModuleMaster"
      ADD CONSTRAINT "ModuleMaster_parentId_fkey"
      FOREIGN KEY ("parentId") REFERENCES "ModuleMaster"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
