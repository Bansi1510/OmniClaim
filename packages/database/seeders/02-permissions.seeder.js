/* eslint-disable no-console */
const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('../dist');

const prisma = new PrismaClient();
const DATA_PATH = path.resolve(__dirname, 'data/permissions.json');

const ADMIN_MODULES = new Set(['MASTER_DATA', 'RBAC', 'SETTINGS', 'AUDIT', 'SUPER_ADMIN']);

async function main() {
  const existing = await prisma.permission.findMany({ orderBy: [{ module: 'asc' }, { slug: 'asc' }] });
  const jsonRows = fs.existsSync(DATA_PATH) ? JSON.parse(fs.readFileSync(DATA_PATH, 'utf8')) : [];
  const source = existing.length > 0 ? existing : jsonRows;

  for (const p of source) {
    const groupName = p.groupName || (ADMIN_MODULES.has(p.module) ? 'Administration' : 'Operations');
    await prisma.permission.upsert({
      where: { slug: p.slug },
      update: {
        groupName,
        module: p.module,
        displayName: p.displayName || p.description || p.slug,
        description: p.description || p.slug,
      },
      create: {
        slug: p.slug,
        groupName,
        module: p.module,
        displayName: p.displayName || p.description || p.slug,
        description: p.description || p.slug,
      },
    });
  }

  // Ensure SUPER_ADMIN role holds all permissions cleanly
  const superRole = await prisma.role.findUnique({ where: { slug: 'SUPER_ADMIN' } });
  const allPerms = await prisma.permission.findMany({ orderBy: [{ groupName: 'asc' }, { module: 'asc' }, { slug: 'asc' }] });

  if (superRole && allPerms.length > 0) {
    await prisma.rolePermission.createMany({
      data: allPerms.map((p) => ({ roleId: superRole.id, permissionId: p.id })),
      skipDuplicates: true,
    });
  }

  const clean = allPerms.map(({ createdAt, updatedAt, ...rest }) => rest);
  fs.mkdirSync(path.dirname(DATA_PATH), { recursive: true });
  fs.writeFileSync(DATA_PATH, JSON.stringify(clean, null, 2) + '\n', 'utf8');

  console.log(`Seeded ${allPerms.length} permissions (Group -> Module -> Rights) and synced seeders/data/permissions.json`);
}

main()
  .catch((err) => {
    console.error('Permissions seeder failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
