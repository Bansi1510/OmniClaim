/* eslint-disable no-console */
const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('../dist');

const prisma = new PrismaClient();
const DATA_PATH = path.resolve(__dirname, 'data/permissions.json');

const ADMIN_MODULES = new Set(['MASTER_DATA', 'RBAC', 'SETTINGS', 'AUDIT', 'SUPER_ADMIN']);

async function main() {
  const existingRights = await prisma.moduleMaster.findMany({
    where: { type: '3' },
    include: { parent: { include: { parent: true } } },
    orderBy: [{ slug: 'asc' }],
  });
  const jsonRows = fs.existsSync(DATA_PATH) ? JSON.parse(fs.readFileSync(DATA_PATH, 'utf8')) : [];
  const source =
    existingRights.length > 0
      ? existingRights.map((r) => ({
          slug: r.slug,
          module: r.parent?.name || (r.slug || '').split(':')[0].toUpperCase() || 'GENERAL',
          groupName: r.parent?.parent?.name,
          displayName: r.name,
          description: r.description || r.name,
        }))
      : jsonRows;

  const groupIds = new Map();
  const moduleIds = new Map();

  for (const p of source) {
    if (!p.slug) continue;
    const modName = (p.module || p.slug.split(':')[0] || 'GENERAL').toUpperCase();
    const groupName = p.groupName || (ADMIN_MODULES.has(modName) ? 'Administration' : 'Operations');

    if (!groupIds.has(groupName)) {
      const groupSlug = `group:${groupName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
      const grp = await prisma.moduleMaster.upsert({
        where: { slug: groupSlug },
        update: { name: groupName, label: groupName, type: '1', level: 1, status: '1' },
        create: { name: groupName, label: groupName, slug: groupSlug, type: '1', level: 1, status: '1' },
      });
      groupIds.set(groupName, grp.id);
    }

    const modKey = `${groupName}:${modName}`;
    if (!moduleIds.has(modKey)) {
      const modSlug = `module:${modName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
      const mod = await prisma.moduleMaster.upsert({
        where: { slug: modSlug },
        update: { name: modName, label: modName, type: '2', level: 2, parentId: groupIds.get(groupName), status: '1' },
        create: { name: modName, label: modName, slug: modSlug, type: '2', level: 2, parentId: groupIds.get(groupName), status: '1' },
      });
      moduleIds.set(modKey, mod.id);
    }

    await prisma.moduleMaster.upsert({
      where: { slug: p.slug },
      update: {
        name: p.displayName || p.description || p.slug,
        label: p.slug.split(':')[1] || p.slug,
        description: p.description || p.slug,
        type: '3',
        level: 3,
        parentId: moduleIds.get(modKey),
        status: '1',
      },
      create: {
        slug: p.slug,
        name: p.displayName || p.description || p.slug,
        label: p.slug.split(':')[1] || p.slug,
        description: p.description || p.slug,
        type: '3',
        level: 3,
        parentId: moduleIds.get(modKey),
        status: '1',
      },
    });
  }

  // Ensure SUPER_ADMIN role holds all ModuleMaster rights cleanly
  const superRole = await prisma.role.findUnique({ where: { slug: 'SUPER_ADMIN' } });
  const allPerms = await prisma.moduleMaster.findMany({
    where: { type: '3' },
    include: { parent: { include: { parent: true } } },
    orderBy: [{ slug: 'asc' }],
  });

  if (superRole && allPerms.length > 0) {
    await prisma.rolePermission.createMany({
      data: allPerms.map((p) => ({ roleId: superRole.id, moduleMasterId: p.id })),
      skipDuplicates: true,
    });
  }

  const clean = allPerms
    .map((p) => ({
      id: p.id,
      slug: p.slug,
      groupName: p.parent?.parent?.name || 'Operations',
      module: p.parent?.name || (p.slug || '').split(':')[0].toUpperCase(),
      displayName: p.name,
      description: p.description || p.name,
    }))
    .sort((a, b) =>
      `${a.groupName}:${a.module}:${a.slug}`.localeCompare(`${b.groupName}:${b.module}:${b.slug}`),
    );

  fs.mkdirSync(path.dirname(DATA_PATH), { recursive: true });
  fs.writeFileSync(DATA_PATH, JSON.stringify(clean, null, 2) + '\n', 'utf8');

  console.log(`Seeded ${allPerms.length} ModuleMaster permissions (Group -> Module -> Right) and synced seeders/data/permissions.json`);
}

main()
  .catch((err) => {
    console.error('Permissions seeder failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
