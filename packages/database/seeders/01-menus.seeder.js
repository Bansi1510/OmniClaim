/* eslint-disable no-console */
const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('../dist');

const prisma = new PrismaClient();
const DATA_PATH = path.resolve(__dirname, 'data/dynamic_menus.json');

const COMPLETE_SIDEBAR_MENUS = [
  // OPERATIONS GROUP
  { menuKey: 'apply_policy', label: 'Apply for Policy', navLink: '/policies/apply', icon: 'FilePlus', parentKey: null, requiredPermission: 'policies:apply', badgeName: 'New', badgeColor: 'bg-emerald-500/20 text-emerald-400', sortOrder: 1, isVisible: true, isSystem: false },
  { menuKey: 'my_policies', label: 'Policies Portfolio', navLink: '/policies', icon: 'ShieldCheck', parentKey: null, requiredPermission: 'policies:read', badgeName: null, badgeColor: null, sortOrder: 2, isVisible: true, isSystem: false },
  { menuKey: 'underwriting_queue', label: 'Underwriting Queue', navLink: '/underwriting', icon: 'ClipboardCheck', parentKey: null, requiredPermission: 'underwriting:review', badgeName: null, badgeColor: null, sortOrder: 3, isVisible: true, isSystem: false },
  { menuKey: 'claims-ops', label: 'Claims Operations', navLink: null, icon: 'FileText', parentKey: null, requiredPermission: 'claims:read', badgeName: null, badgeColor: null, sortOrder: 4, isVisible: true, isSystem: true },
  { menuKey: 'triage-queue', label: 'Triage Queue', navLink: '/claims', icon: 'Circle', parentKey: 'claims-ops', requiredPermission: 'claims:read', badgeName: null, badgeColor: null, sortOrder: 1, isVisible: true, isSystem: false },
  { menuKey: 'initiate-claim', label: 'Submit New Claim', navLink: '/claims?action=new', icon: 'Circle', parentKey: 'claims-ops', requiredPermission: 'claims:create', badgeName: 'Intake', badgeColor: 'bg-primary/20 text-primary', sortOrder: 2, isVisible: true, isSystem: false },
  { menuKey: 'fraud-siu', label: 'Fraud & SIU Unit', navLink: null, icon: 'ShieldAlert', parentKey: null, requiredPermission: 'fraud:read', badgeName: null, badgeColor: null, sortOrder: 5, isVisible: true, isSystem: true },
  { menuKey: 'fraud-scorecards', label: 'Scorecard Audits', navLink: '/claims', icon: 'Circle', parentKey: 'fraud-siu', requiredPermission: 'fraud:read', badgeName: null, badgeColor: null, sortOrder: 1, isVisible: true, isSystem: false },
  { menuKey: 'pgvector-search', label: 'pgvector Similarity', navLink: '/claims/clm-003', icon: 'Circle', parentKey: 'fraud-siu', requiredPermission: 'fraud:read', badgeName: 'Vector', badgeColor: 'bg-teal-500/20 text-teal-400', sortOrder: 2, isVisible: true, isSystem: false },
  { menuKey: 'ledger-accounting', label: 'Financial Ledger', navLink: null, icon: 'BookOpen', parentKey: null, requiredPermission: 'ledger:read', badgeName: null, badgeColor: null, sortOrder: 6, isVisible: true, isSystem: true },
  { menuKey: 'general-journals', label: 'General Journals', navLink: '/ledger', icon: 'Circle', parentKey: 'ledger-accounting', requiredPermission: 'ledger:read', badgeName: null, badgeColor: null, sortOrder: 1, isVisible: true, isSystem: false },
  { menuKey: 'payout-vouchers', label: 'Chart of Accounts', navLink: '/ledger?tab=accounts', icon: 'Circle', parentKey: 'ledger-accounting', requiredPermission: 'ledger:read', badgeName: null, badgeColor: null, sortOrder: 2, isVisible: true, isSystem: false },

  // ADMINISTRATION GROUP
  { menuKey: 'master-setup', label: 'Master Setup', navLink: null, icon: 'SlidersHorizontal', parentKey: null, requiredPermission: 'superadmin:access', badgeName: null, badgeColor: null, sortOrder: 7, isVisible: true, isSystem: true },
  { menuKey: 'master-users', label: 'Users', navLink: '/master-setup/users', icon: 'Circle', parentKey: 'master-setup', requiredPermission: 'rbac:users_assign', badgeName: null, badgeColor: null, sortOrder: 1, isVisible: true, isSystem: false },
  { menuKey: 'master-roles', label: 'Roles & Rights', navLink: '/master-setup/roles', icon: 'Circle', parentKey: 'master-setup', requiredPermission: 'rbac:roles_create', badgeName: null, badgeColor: null, sortOrder: 2, isVisible: true, isSystem: false },
  { menuKey: 'master-permissions', label: 'Permissions', navLink: '/master-setup/permissions', icon: 'Circle', parentKey: 'master-setup', requiredPermission: 'rbac:roles_create', badgeName: null, badgeColor: null, sortOrder: 3, isVisible: true, isSystem: false },
  { menuKey: 'master-categories', label: 'Policy Categories', navLink: '/master-setup/categories', icon: 'Circle', parentKey: 'master-setup', requiredPermission: 'products:manage', badgeName: null, badgeColor: null, sortOrder: 4, isVisible: true, isSystem: false },
  { menuKey: 'master-vehicle-types', label: 'Vehicle Types', navLink: '/master-setup/vehicle-types', icon: 'Circle', parentKey: 'master-setup', requiredPermission: 'products:manage', badgeName: null, badgeColor: null, sortOrder: 5, isVisible: true, isSystem: false },
  { menuKey: 'master-products', label: 'Policy Products', navLink: '/master-setup/products', icon: 'Circle', parentKey: 'master-setup', requiredPermission: 'products:manage', badgeName: null, badgeColor: null, sortOrder: 6, isVisible: true, isSystem: false },
  { menuKey: 'master-garages', label: 'Repair Garages', navLink: '/master-setup/garages', icon: 'Circle', parentKey: 'master-setup', requiredPermission: 'garages:manage', badgeName: null, badgeColor: null, sortOrder: 7, isVisible: true, isSystem: false },
  { menuKey: 'master-parts', label: 'Parts Catalog', navLink: '/master-setup/parts', icon: 'Circle', parentKey: 'master-setup', requiredPermission: 'parts:manage', badgeName: null, badgeColor: null, sortOrder: 8, isVisible: true, isSystem: false },

  { menuKey: 'setup-rbac', label: 'Setup & Access Control', navLink: null, icon: 'Settings', parentKey: null, requiredPermission: 'rbac:roles_create', badgeName: null, badgeColor: null, sortOrder: 8, isVisible: true, isSystem: true },
  { menuKey: 'roles-rights', label: 'Roles & Rights Setup', navLink: '/admin/roles', icon: 'Circle', parentKey: 'setup-rbac', requiredPermission: 'rbac:roles_create', badgeName: null, badgeColor: null, sortOrder: 1, isVisible: true, isSystem: false },
  { menuKey: 'permission-matrix', label: 'Permission Matrix Grid', navLink: '/admin/rbac', icon: 'Circle', parentKey: 'setup-rbac', requiredPermission: 'rbac:roles_create', badgeName: null, badgeColor: null, sortOrder: 2, isVisible: true, isSystem: false },
  { menuKey: 'user-access', label: 'User Role Assignment', navLink: '/admin/users', icon: 'Circle', parentKey: 'setup-rbac', requiredPermission: 'rbac:users_assign', badgeName: null, badgeColor: null, sortOrder: 3, isVisible: true, isSystem: false },

  { menuKey: 'audit-compliance', label: 'Audit & Compliance', navLink: null, icon: 'History', parentKey: null, requiredPermission: 'audit:read', badgeName: null, badgeColor: null, sortOrder: 9, isVisible: true, isSystem: true },
  { menuKey: 'field-audit', label: 'Field & Security Logs', navLink: '/audit', icon: 'Circle', parentKey: 'audit-compliance', requiredPermission: 'audit:read', badgeName: null, badgeColor: null, sortOrder: 1, isVisible: true, isSystem: false },
];

async function main() {
  for (const m of COMPLETE_SIDEBAR_MENUS) {
    await prisma.dynamicMenuItem.upsert({
      where: { menuKey: m.menuKey },
      update: {
        label: m.label,
        navLink: m.navLink,
        icon: m.icon,
        parentKey: m.parentKey,
        requiredPermission: m.requiredPermission,
        badgeName: m.badgeName,
        badgeColor: m.badgeColor,
        sortOrder: m.sortOrder,
        isVisible: m.isVisible,
        isSystem: m.isSystem,
      },
      create: m,
    });
  }

  const allMenus = await prisma.dynamicMenuItem.findMany({ orderBy: [{ sortOrder: 'asc' }, { menuKey: 'asc' }] });
  const clean = allMenus.map(({ createdAt, updatedAt, ...rest }) => rest);
  fs.mkdirSync(path.dirname(DATA_PATH), { recursive: true });
  fs.writeFileSync(DATA_PATH, JSON.stringify(clean, null, 2) + '\n', 'utf8');

  console.log(`Seeded ${COMPLETE_SIDEBAR_MENUS.length} sidebar menus and exported ${clean.length} rows to seeders/data/dynamic_menus.json`);
}

main()
  .catch((err) => {
    console.error('Menu seeder failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
