/* eslint-disable no-console */
const { PrismaClient } = require('../dist');

/**
 * Incremental Seeder 05 — Enterprise Modules:
 *  - Granular RBAC permissions for Analytics, Workflows, Communications, Security, Backups,
 *    Integrations, Documents, Fraud Investigations, Feature Flags, Observability, and Imports.
 *  - Sidebar menus, default multilingual NotificationTemplates (en/gu/hi), FeatureFlags,
 *    and WorkflowDefinitions.
 */
async function run(prisma) {
  const opsGroup = await prisma.moduleMaster.upsert({
    where: { slug: 'group:operations' },
    update: { name: 'Operations', label: 'Operations', type: '1', level: 1, status: '1' },
    create: { name: 'Operations', label: 'Operations', slug: 'group:operations', type: '1', level: 1, status: '1' },
  });

  const adminGroup = await prisma.moduleMaster.upsert({
    where: { slug: 'group:administration' },
    update: { name: 'Administration', label: 'Administration', type: '1', level: 1, status: '1' },
    create: { name: 'Administration', label: 'Administration', slug: 'group:administration', type: '1', level: 1, status: '1' },
  });

  const moduleSpecs = [
    { module: 'ANALYTICS', group: opsGroup },
    { module: 'WORKFLOWS', group: opsGroup },
    { module: 'COMMUNICATIONS', group: opsGroup },
    { module: 'DOCUMENTS', group: opsGroup },
    { module: 'FRAUD', group: opsGroup },
    { module: 'SECURITY', group: adminGroup },
    { module: 'BACKUPS', group: adminGroup },
    { module: 'INTEGRATIONS', group: adminGroup },
    { module: 'GOVERNANCE', group: adminGroup },
    { module: 'OBSERVABILITY', group: adminGroup },
    { module: 'IMPORTS', group: adminGroup },
  ];

  const modMap = new Map();
  for (const spec of moduleSpecs) {
    const slug = `module:${spec.module.toLowerCase()}`;
    const mod = await prisma.moduleMaster.upsert({
      where: { slug },
      update: { name: spec.module, label: spec.module, type: '2', level: 2, parentId: spec.group.id, status: '1' },
      create: { slug, name: spec.module, label: spec.module, type: '2', level: 2, parentId: spec.group.id, status: '1' },
    });
    modMap.set(spec.module, mod.id);
  }

  const perms = [
    { slug: 'analytics:read', module: 'ANALYTICS', label: 'read', description: 'View enterprise analytics dashboards and KPIs' },
    { slug: 'analytics:export', module: 'ANALYTICS', label: 'export', description: 'Export analytics reports to CSV, Excel, and PDF' },
    { slug: 'workflows:manage', module: 'WORKFLOWS', label: 'manage', description: 'Create and configure automated workflow rules and SLAs' },
    { slug: 'workflows:approve', module: 'WORKFLOWS', label: 'approve', description: 'Approve, reject, or escalate workflow stages' },
    { slug: 'communications:manage', module: 'COMMUNICATIONS', label: 'manage', description: 'Manage notification templates and multi-channel deliveries' },
    { slug: 'documents:read', module: 'DOCUMENTS', label: 'read', description: 'View managed documents and version history' },
    { slug: 'documents:verify', module: 'DOCUMENTS', label: 'verify', description: 'Verify, reject, or upload new document versions' },
    { slug: 'fraud:investigate', module: 'FRAUD', label: 'investigate', description: 'Manage fraud investigation cases and human overrides' },
    { slug: 'security:sessions_read', module: 'SECURITY', label: 'sessions_read', description: 'Inspect active user sessions and login history' },
    { slug: 'security:sessions_revoke', module: 'SECURITY', label: 'sessions_revoke', description: 'Revoke active sessions and force user logout' },
    { slug: 'backups:manage', module: 'BACKUPS', label: 'manage', description: 'Trigger and verify backup and disaster recovery runs' },
    { slug: 'integrations:manage', module: 'INTEGRATIONS', label: 'manage', description: 'Manage API keys, outbound webhooks, and retries' },
    { slug: 'governance:manage', module: 'GOVERNANCE', label: 'manage', description: 'Manage feature flags, config history, and data governance' },
    { slug: 'observability:read', module: 'OBSERVABILITY', label: 'read', description: 'Inspect system observability metrics, latency, and queue health' },
    { slug: 'imports:manage', module: 'IMPORTS', label: 'manage', description: 'Validate and run bulk CSV/JSON data imports' },
  ];

  for (const p of perms) {
    await prisma.moduleMaster.upsert({
      where: { slug: p.slug },
      update: {
        name: p.description,
        label: p.label,
        description: p.description,
        type: '3',
        level: 3,
        parentId: modMap.get(p.module),
        status: '1',
      },
      create: {
        slug: p.slug,
        name: p.description,
        label: p.label,
        description: p.description,
        type: '3',
        level: 3,
        parentId: modMap.get(p.module),
        status: '1',
      },
    });
  }

  const menus = [
    { menuKey: 'analytics-hub', label: 'Analytics & Reports', navLink: '/analytics', icon: 'BarChart3', parentKey: null, requiredPermission: 'analytics:read', sortOrder: 11, isSystem: false, isVisible: true },
    { menuKey: 'enterprise-ops', label: 'Enterprise Operations', navLink: null, icon: 'Layers', parentKey: null, requiredPermission: 'workflows:manage', sortOrder: 12, isSystem: true, isVisible: true },
    { menuKey: 'workflow-engine', label: 'Workflow Engine', navLink: '/workflows', icon: 'GitBranch', parentKey: 'enterprise-ops', requiredPermission: 'workflows:manage', sortOrder: 1, isSystem: false, isVisible: true },
    { menuKey: 'comm-center', label: 'Communication Center', navLink: '/communications', icon: 'Mail', parentKey: 'enterprise-ops', requiredPermission: 'communications:manage', sortOrder: 2, isSystem: false, isVisible: true },
    { menuKey: 'doc-vault', label: 'Document Vault', navLink: '/documents', icon: 'FileCheck2', parentKey: 'enterprise-ops', requiredPermission: 'documents:read', sortOrder: 3, isSystem: false, isVisible: true },
    { menuKey: 'fraud-cases', label: 'Fraud Investigations', navLink: '/fraud-investigations', icon: 'ShieldAlert', parentKey: 'enterprise-ops', requiredPermission: 'fraud:investigate', sortOrder: 4, isSystem: false, isVisible: true },
    { menuKey: 'bulk-imports', label: 'Bulk Data Imports', navLink: '/imports', icon: 'Upload', parentKey: 'enterprise-ops', requiredPermission: 'imports:manage', sortOrder: 5, isSystem: false, isVisible: true },

    { menuKey: 'platform-gov', label: 'Platform & Security', navLink: null, icon: 'ShieldCheck', parentKey: null, requiredPermission: 'security:sessions_read', sortOrder: 13, isSystem: true, isVisible: true },
    { menuKey: 'security-sessions', label: 'Security & Sessions', navLink: '/security', icon: 'KeyRound', parentKey: 'platform-gov', requiredPermission: 'security:sessions_read', sortOrder: 1, isSystem: false, isVisible: true },
    { menuKey: 'api-webhooks', label: 'API & Webhooks', navLink: '/integrations', icon: 'Webhook', parentKey: 'platform-gov', requiredPermission: 'integrations:manage', sortOrder: 2, isSystem: false, isVisible: true },
    { menuKey: 'feature-flags', label: 'Feature Flags', navLink: '/feature-flags', icon: 'Flag', parentKey: 'platform-gov', requiredPermission: 'governance:manage', sortOrder: 3, isSystem: false, isVisible: true },
    { menuKey: 'observability-hub', label: 'Observability', navLink: '/observability', icon: 'Activity', parentKey: 'platform-gov', requiredPermission: 'observability:read', sortOrder: 4, isSystem: false, isVisible: true },
    { menuKey: 'backups-dr', label: 'Backups & DR', navLink: '/backups', icon: 'DatabaseBackup', parentKey: 'platform-gov', requiredPermission: 'backups:manage', sortOrder: 5, isSystem: false, isVisible: true },
  ];

  for (const m of menus) {
    await prisma.dynamicMenuItem.upsert({
      where: { menuKey: m.menuKey },
      update: { label: m.label, navLink: m.navLink, icon: m.icon, parentKey: m.parentKey, requiredPermission: m.requiredPermission, sortOrder: m.sortOrder, isVisible: m.isVisible },
      create: m,
    });
  }

  // Default multilingual NotificationTemplates (en / gu / hi)
  const templates = [
    { eventKey: 'CLAIM_SUBMITTED', channel: 'IN_APP', language: 'en', subject: 'Claim {{claimNumber}} Submitted', bodyTemplate: 'Your claim {{claimNumber}} has been submitted for review.', variablesJson: ['claimNumber'] },
    { eventKey: 'CLAIM_SUBMITTED', channel: 'IN_APP', language: 'gu', subject: 'ક્લેઇમ {{claimNumber}} સબમિટ થયો', bodyTemplate: 'તમારો ક્લેઇમ {{claimNumber}} સમીક્ષા માટે સબમિટ કરવામાં આવ્યો છે.', variablesJson: ['claimNumber'] },
    { eventKey: 'CLAIM_SUBMITTED', channel: 'IN_APP', language: 'hi', subject: 'क्लेम {{claimNumber}} सबमिट किया गया', bodyTemplate: 'आपका क्लेम {{claimNumber}} समीक्षा के लिए सबमिट कर दिया गया है।', variablesJson: ['claimNumber'] },
    { eventKey: 'CLAIM_SETTLED', channel: 'EMAIL', language: 'en', subject: 'Settlement Approved for {{claimNumber}}', bodyTemplate: 'Claim {{claimNumber}} has been settled for {{amount}}.', variablesJson: ['claimNumber', 'amount'] },
    { eventKey: 'POLICY_ISSUED', channel: 'EMAIL', language: 'en', subject: 'Policy {{policyNumber}} Issued', bodyTemplate: 'Your policy {{policyNumber}} is now active.', variablesJson: ['policyNumber'] },
  ];

  for (const t of templates) {
    await prisma.notificationTemplate.upsert({
      where: { eventKey_channel_language: { eventKey: t.eventKey, channel: t.channel, language: t.language } },
      update: { subject: t.subject, bodyTemplate: t.bodyTemplate, variablesJson: t.variablesJson, isActive: true },
      create: { ...t, isActive: true },
    });
  }

  // Default FeatureFlags
  const flags = [
    { key: 'analytics_pdf_export', name: 'Analytics PDF Export', description: 'Allow PDF summary export on Analytics reports', isEnabled: true, rolloutPercent: 100, environment: 'all' },
    { key: 'workflow_auto_escalation', name: 'Workflow SLA Auto-Escalation', description: 'Automatically escalate overdue workflow executions', isEnabled: true, rolloutPercent: 100, environment: 'all' },
    { key: 'global_search_v2', name: 'Enterprise Global Search', description: 'Permission-aware search across claims, policies, users, and docs', isEnabled: true, rolloutPercent: 100, environment: 'all' },
    { key: 'outbound_webhooks', name: 'Outbound Signed Webhooks', description: 'Deliver HMAC-SHA256 signed events to external endpoints', isEnabled: true, rolloutPercent: 100, environment: 'all' },
  ];

  for (const f of flags) {
    await prisma.featureFlag.upsert({
      where: { key: f.key },
      update: { name: f.name, description: f.description, isEnabled: f.isEnabled, rolloutPercent: f.rolloutPercent },
      create: f,
    });
  }

  // Default WorkflowDefinition
  await prisma.workflowDefinition.upsert({
    where: { name: 'High-Value Claim Multi-Level Approval' },
    update: { isActive: true },
    create: {
      name: 'High-Value Claim Multi-Level Approval',
      workflowType: 'CLAIM_APPROVAL',
      triggerEvent: 'CLAIM_SUBMITTED',
      conditionsJson: { minAmount: 2500 },
      stagesJson: [
        { stage: 1, name: 'Adjuster Verification', roleSlug: 'CLAIMS_ADJUSTER' },
        { stage: 2, name: 'SIU Fraud Clearance', roleSlug: 'SIU_INVESTIGATOR' },
        { stage: 3, name: 'Finance Settlement Sign-Off', roleSlug: 'FINANCE_OFFICER' },
      ],
      slaHours: 24,
      escalationRoleSlug: 'SUPER_ADMIN',
      isActive: true,
    },
  });

  console.log(`✔ [05-enterprise-modules] Seeded ${perms.length} permissions, ${menus.length} menus, ${templates.length} templates, ${flags.length} flags.`);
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
