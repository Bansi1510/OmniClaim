/* eslint-disable no-console */
const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('../dist');

const prisma = new PrismaClient();
const PERM_JSON = path.resolve(__dirname, 'data/permissions.json');

async function main() {
  const permissions = fs.existsSync(PERM_JSON)
    ? JSON.parse(fs.readFileSync(PERM_JSON, 'utf8'))
    : [];

  const groupIds = new Map();
  const moduleIds = new Map();

  for (const p of permissions) {
    const groupName = p.groupName || 'Operations';
    if (!groupIds.has(groupName)) {
      const groupSlug = `group:${groupName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
      const grp = await prisma.moduleMaster.upsert({
        where: { slug: groupSlug },
        update: { name: groupName, label: groupName, type: '1', level: 1 },
        create: { name: groupName, label: groupName, slug: groupSlug, type: '1', level: 1 },
      });
      groupIds.set(groupName, grp.id);
    }

    const modKey = `${groupName}:${p.module}`;
    if (!moduleIds.has(modKey)) {
      const modSlug = `module:${p.module.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
      const mod = await prisma.moduleMaster.upsert({
        where: { slug: modSlug },
        update: { name: p.module, label: p.module, type: '2', level: 2, parentId: groupIds.get(groupName) },
        create: { name: p.module, label: p.module, slug: modSlug, type: '2', level: 2, parentId: groupIds.get(groupName) },
      });
      moduleIds.set(modKey, mod.id);
    }

    await prisma.moduleMaster.upsert({
      where: { slug: p.slug },
      update: {
        name: p.displayName || p.description || p.slug,
        label: p.slug.split(':')[1] || p.slug,
        description: p.description,
        type: '3',
        level: 3,
        parentId: moduleIds.get(modKey),
      },
      create: {
        name: p.displayName || p.description || p.slug,
        label: p.slug.split(':')[1] || p.slug,
        slug: p.slug,
        description: p.description,
        type: '3',
        level: 3,
        parentId: moduleIds.get(modKey),
      },
    });
  }

  const total = await prisma.moduleMaster.count();
  console.log(`Seeded ModuleMaster hierarchy (Group -> Module -> Right): ${total} total nodes.`);
}

main()
  .catch((err) => {
    console.error('ModuleMaster seeder failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
