import { Sequelize, DataTypes, Model, ModelStatic } from 'sequelize';

export type SequelizeModelMap = Record<string, ModelStatic<Model<any, any>>>;

const ALL_PRISMA_MODEL_NAMES = [
  'ModuleMaster',
  'Role',
  'RolePermission',
  'User',
  'RefreshToken',
  'UserRole',
  'Policy',
  'PolicyVersion',
  'Claim',
  'ClaimSupplement',
  'PaymentDisbursement',
  'ClaimEvidence',
  'DetectedDamage',
  'BillDocument',
  'BillLineItem',
  'Notification',
  'ReconciliationSummary',
  'ReconciledLineItem',
  'ActuarialAssessment',
  'AiProcessingJob',
  'AIDamageAssessment',
  'ClaimAmountRevision',
  'UserThemePreference',
  'FraudScorecard',
  'FraudIndicator',
  'ClaimTransitionLog',
  'ClaimAuditLog',
  'ClaimLock',
  'LedgerAccount',
  'LedgerJournalEntry',
  'LedgerTransactionLine',
  'SettlementVoucher',
  'SystemSetting',
  'SecurityAuditLog',
  'VehiclePartCatalog',
  'DepreciationRule',
  'AutomationRule',
  'RepairGarage',
  'DynamicMenuItem',
  'SystemActivityAuditLog',
  'PolicyCategory',
  'VehicleType',
  'PolicyProduct',
  'PolicyApplication',
  'PolicyApplicationDocument',
  'InsuranceQuote',
  'UnderwritingReview',
  'PolicyPayment',
  'PolicyEndorsement',
  'PolicyRenewal',
  'ExportJob',
  'WorkflowDefinition',
  'WorkflowExecution',
  'NotificationTemplate',
  'NotificationDelivery',
  'BackupExecution',
  'ApiKey',
  'WebhookEndpoint',
  'WebhookDelivery',
  'ManagedDocument',
  'DocumentVersion',
  'FraudInvestigation',
  'FraudInvestigationNote',
  'FeatureFlag',
  'SystemConfigHistory',
  'ImportJob',
] as const;

export function initAllSequelizeModels(sequelize: Sequelize): SequelizeModelMap {
  const models: SequelizeModelMap = {};

  // Explicit typed definitions for core financial, auth, policy, claim, and enterprise models
  models.User = sequelize.define('User', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    username: { type: DataTypes.STRING, allowNull: false, unique: true },
    email: { type: DataTypes.STRING, allowNull: false, unique: true },
    fullName: { type: DataTypes.STRING, allowNull: false },
    passwordHash: { type: DataTypes.STRING, allowNull: false },
    isActive: { type: DataTypes.BOOLEAN, defaultValue: true },
    isSuperAdmin: { type: DataTypes.BOOLEAN, defaultValue: false },
    tokenVersion: { type: DataTypes.INTEGER, defaultValue: 0 },
    mustChangePassword: { type: DataTypes.BOOLEAN, defaultValue: false },
  }, { tableName: 'User' });

  models.Role = sequelize.define('Role', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false },
    slug: { type: DataTypes.STRING, allowNull: false, unique: true },
    description: { type: DataTypes.TEXT },
    isSystem: { type: DataTypes.BOOLEAN, defaultValue: false },
    isSystemAdmin: { type: DataTypes.BOOLEAN, defaultValue: false },
    isAdmin: { type: DataTypes.BOOLEAN, defaultValue: false },
  }, { tableName: 'Role' });

  models.Policy = sequelize.define('Policy', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    policyNumber: { type: DataTypes.STRING, allowNull: false, unique: true },
    holderId: { type: DataTypes.UUID, allowNull: false },
    productId: { type: DataTypes.UUID },
    premiumAmount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
    coverageAmount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
    deductibleAmount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
    isActive: { type: DataTypes.BOOLEAN, defaultValue: true },
    startDate: { type: DataTypes.DATE, allowNull: false },
    endDate: { type: DataTypes.DATE, allowNull: false },
    archivedAt: { type: DataTypes.DATE },
  }, { tableName: 'Policy' });

  models.Claim = sequelize.define('Claim', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    claimNumber: { type: DataTypes.STRING, allowNull: false, unique: true },
    policyId: { type: DataTypes.UUID, allowNull: false },
    policyVersionId: { type: DataTypes.UUID },
    claimantId: { type: DataTypes.UUID, allowNull: false },
    status: { type: DataTypes.STRING, allowNull: false, defaultValue: 'DRAFT' },
    approvedPayout: { type: DataTypes.DECIMAL(12, 2) },
    version: { type: DataTypes.INTEGER, defaultValue: 1 },
    archivedAt: { type: DataTypes.DATE },
  }, { tableName: 'Claim' });

  models.LedgerJournalEntry = sequelize.define('LedgerJournalEntry', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    entryNumber: { type: DataTypes.STRING, allowNull: false, unique: true },
    description: { type: DataTypes.TEXT, allowNull: false },
    status: { type: DataTypes.STRING, allowNull: false, defaultValue: 'POSTED' },
    idempotencyKey: { type: DataTypes.STRING, unique: true },
  }, { tableName: 'LedgerJournalEntry' });

  models.LedgerTransactionLine = sequelize.define('LedgerTransactionLine', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    journalEntryId: { type: DataTypes.UUID, allowNull: false },
    accountId: { type: DataTypes.UUID, allowNull: false },
    entryType: { type: DataTypes.STRING, allowNull: false },
    amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
  }, { tableName: 'LedgerTransactionLine' });

  // Register remaining 60 models with exact PascalCase table names & UUID primary keys
  for (const modelName of ALL_PRISMA_MODEL_NAMES) {
    if (!models[modelName]) {
      models[modelName] = sequelize.define(
        modelName,
        {
          id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
        },
        { tableName: modelName, timestamps: false },
      );
    }
  }

  // Core Associations
  models.Policy.hasMany(models.Claim, { foreignKey: 'policyId', as: 'claims' });
  models.Claim.belongsTo(models.Policy, { foreignKey: 'policyId', as: 'policy' });

  models.LedgerJournalEntry.hasMany(models.LedgerTransactionLine, { foreignKey: 'journalEntryId', as: 'lines' });
  models.LedgerTransactionLine.belongsTo(models.LedgerJournalEntry, { foreignKey: 'journalEntryId', as: 'journalEntry' });

  models.WorkflowDefinition.hasMany(models.WorkflowExecution, { foreignKey: 'workflowId', as: 'executions' });
  models.WorkflowExecution.belongsTo(models.WorkflowDefinition, { foreignKey: 'workflowId', as: 'workflow' });

  models.ManagedDocument.hasMany(models.DocumentVersion, { foreignKey: 'documentId', as: 'versions' });
  models.DocumentVersion.belongsTo(models.ManagedDocument, { foreignKey: 'documentId', as: 'document' });

  models.FraudInvestigation.hasMany(models.FraudInvestigationNote, { foreignKey: 'investigationId', as: 'notes' });
  models.FraudInvestigationNote.belongsTo(models.FraudInvestigation, { foreignKey: 'investigationId', as: 'investigation' });

  models.WebhookEndpoint.hasMany(models.WebhookDelivery, { foreignKey: 'endpointId', as: 'deliveries' });
  models.WebhookDelivery.belongsTo(models.WebhookEndpoint, { foreignKey: 'endpointId', as: 'endpoint' });

  return models;
}

export const SEQUELIZE_MODEL_COUNT = ALL_PRISMA_MODEL_NAMES.length;
