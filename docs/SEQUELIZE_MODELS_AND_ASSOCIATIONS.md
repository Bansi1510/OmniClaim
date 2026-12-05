# Sequelize Models & Associations Mapping

## 1. Domain Model Groups (66 Models · 18 Enums)
1. **Identity & RBAC (6):** `ModuleMaster` (self-referential `parentId`), `Role`, `RolePermission`, `User`, `RefreshToken`, `UserRole`.
2. **Policy Lifecycle (9):** `PolicyCategory`, `VehicleType`, `PolicyProduct`, `PolicyApplication`, `PolicyApplicationDocument`, `InsuranceQuote`, `UnderwritingReview`, `PolicyPayment`, `Policy`, `PolicyVersion`, `PolicyEndorsement`, `PolicyRenewal`.
3. **Claims, Evidence & AI (13):** `Claim`, `ClaimSupplement`, `PaymentDisbursement`, `ClaimEvidence`, `DetectedDamage`, `BillDocument`, `BillLineItem`, `ReconciliationSummary`, `ReconciledLineItem`, `ActuarialAssessment`, `AiProcessingJob`, `AIDamageAssessment`, `ClaimAmountRevision`, `ClaimTransitionLog`, `ClaimAuditLog`, `ClaimLock`.
4. **Financial Ledger & Audit (6):** `LedgerAccount`, `LedgerJournalEntry`, `LedgerTransactionLine`, `SettlementVoucher`, `SystemActivityAuditLog`, `SecurityAuditLog`.
5. **Master Data & Theme (8):** `VehiclePartCatalog`, `DepreciationRule`, `AutomationRule`, `RepairGarage`, `DynamicMenuItem`, `SystemSetting`, `UserThemePreference`, `Notification`.
6. **Enterprise Expansion (16):** `ExportJob`, `WorkflowDefinition`, `WorkflowExecution`, `NotificationTemplate`, `NotificationDelivery`, `BackupExecution`, `ApiKey`, `WebhookEndpoint`, `WebhookDelivery`, `ManagedDocument`, `DocumentVersion`, `FraudScorecard`, `FraudIndicator`, `FraudInvestigation`, `FraudInvestigationNote`, `FeatureFlag`, `SystemConfigHistory`, `ImportJob`.

## 2. Association Initialization
Define all `belongsTo`, `hasMany`, `hasOne`, and `belongsToMany` associations inside a single `registerAssociations()` initializer after all 66 models are defined to prevent circular import issues.
