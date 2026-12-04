/* eslint-disable no-console */
const { PrismaClient } = require('../dist');

/**
 * Incremental Seeder 04 — Settings Menu, Theme Setup, Change Password & Permissions.
 * Run standalone: `node seeders/04-settings-theme-password.seeder.js`
 * Or via runner: `pnpm --filter @omniclaim/database seeder:incremental`
 */
async function run(prisma) {
  // 1. Ensure Administration group & SETTINGS module exist in ModuleMaster
  const adminGroup = await prisma.moduleMaster.upsert({
    where: { slug: 'group:administration' },
    update: { name: 'Administration', label: 'Administration', type: '1', level: 1, status: '1' },
    create: {
      name: 'Administration',
      label: 'Administration',
      slug: 'group:administration',
      type: '1',
      level: 1,
      status: '1',
    },
  });

  const settingsModule = await prisma.moduleMaster.upsert({
    where: { slug: 'module:settings' },
    update: { name: 'SETTINGS', label: 'SETTINGS', type: '2', level: 2, parentId: adminGroup.id, status: '1' },
    create: {
      name: 'SETTINGS',
      label: 'SETTINGS',
      slug: 'module:settings',
      type: '2',
      level: 2,
      parentId: adminGroup.id,
      status: '1',
    },
  });

  // 2. Seed Settings permissions
  const permissions = [
    {
      slug: 'settings:read',
      label: 'read',
      description: 'Access the Settings menu and view portal configuration',
    },
    {
      slug: 'settings:theme_setup',
      label: 'theme_setup',
      description: 'Access Theme Setup and customize portal color palettes',
    },
    {
      slug: 'settings:change_password',
      label: 'change_password',
      description: 'Access Change Password settings and update account password',
    },
  ];

  for (const p of permissions) {
    await prisma.moduleMaster.upsert({
      where: { slug: p.slug },
      update: {
        name: p.description,
        label: p.label,
        description: p.description,
        type: '3',
        level: 3,
        parentId: settingsModule.id,
        status: '1',
      },
      create: {
        slug: p.slug,
        name: p.description,
        label: p.label,
        description: p.description,
        type: '3',
        level: 3,
        parentId: settingsModule.id,
        status: '1',
      },
    });
  }

  // 3. Seed Settings -> Theme Setup & Change Password menus
  const menus = [
    {
      menuKey: 'settings-menu',
      label: 'Settings',
      navLink: null,
      icon: 'Settings',
      parentKey: null,
      requiredPermission: 'settings:read',
      sortOrder: 10,
      isSystem: true,
      isVisible: true,
    },
    {
      menuKey: 'theme-setup',
      label: 'Theme Setup',
      navLink: '/settings/theme-setup',
      icon: 'Palette',
      parentKey: 'settings-menu',
      requiredPermission: 'settings:theme_setup',
      sortOrder: 1,
      isSystem: false,
      isVisible: true,
    },
    {
      menuKey: 'change-password',
      label: 'Change Password',
      navLink: '/settings/change-password',
      icon: 'Lock',
      parentKey: 'settings-menu',
      requiredPermission: 'settings:change_password',
      sortOrder: 2,
      isSystem: false,
      isVisible: true,
    },
  ];

  for (const m of menus) {
    await prisma.dynamicMenuItem.upsert({
      where: { menuKey: m.menuKey },
      update: {
        label: m.label,
        navLink: m.navLink,
        icon: m.icon,
        parentKey: m.parentKey,
        requiredPermission: m.requiredPermission,
        sortOrder: m.sortOrder,
        isVisible: m.isVisible,
      },
      create: m,
    });
  }

  console.log(`✔ [04-settings-theme-password] Seeded ${permissions.length} permissions & ${menus.length} menus.`);
}

module.exports = { run };

if (require.main === module) {
  const prisma = new PrismaClient();
  run(prisma)
    .catch((err) => {
      console.error('❌ Seeder failed:', err);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
