-- Forward-only migration: 20261204190000_enterprise_feature_expansion
-- Adds ExportJob, WorkflowDefinition, WorkflowExecution, NotificationTemplate,
-- NotificationDelivery, BackupExecution, ApiKey, WebhookEndpoint, WebhookDelivery,
-- ManagedDocument, DocumentVersion, FraudInvestigation, FraudInvestigationNote,
-- FeatureFlag, SystemConfigHistory, ImportJob.

CREATE TABLE IF NOT EXISTS "ExportJob" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "reportType" TEXT NOT NULL,
  "format" TEXT NOT NULL,
  "filtersJson" JSONB,
  "status" TEXT NOT NULL DEFAULT 'COMPLETED',
  "rowCount" INTEGER NOT NULL DEFAULT 0,
  "fileKey" TEXT,
  "errorMessage" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "ExportJob_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "ExportJob_userId_createdAt_idx" ON "ExportJob"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "ExportJob_reportType_status_idx" ON "ExportJob"("reportType", "status");

CREATE TABLE IF NOT EXISTS "WorkflowDefinition" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "workflowType" TEXT NOT NULL,
  "triggerEvent" TEXT NOT NULL,
  "conditionsJson" JSONB NOT NULL,
  "stagesJson" JSONB NOT NULL,
  "slaHours" INTEGER NOT NULL DEFAULT 24,
  "escalationRoleSlug" TEXT NOT NULL DEFAULT 'SUPER_ADMIN',
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WorkflowDefinition_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "WorkflowDefinition_name_key" ON "WorkflowDefinition"("name");
CREATE INDEX IF NOT EXISTS "WorkflowDefinition_workflowType_isActive_idx" ON "WorkflowDefinition"("workflowType", "isActive");

CREATE TABLE IF NOT EXISTS "WorkflowExecution" (
  "id" TEXT NOT NULL,
  "workflowId" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "currentStage" INTEGER NOT NULL DEFAULT 1,
  "status" TEXT NOT NULL DEFAULT 'RUNNING',
  "assignedRoleSlug" TEXT,
  "assignedUserId" TEXT,
  "slaDeadlineAt" TIMESTAMP(3),
  "historyJson" JSONB NOT NULL,
  "lastError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WorkflowExecution_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WorkflowExecution_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "WorkflowDefinition"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "WorkflowExecution_idempotencyKey_key" ON "WorkflowExecution"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "WorkflowExecution_entityType_entityId_idx" ON "WorkflowExecution"("entityType", "entityId");
CREATE INDEX IF NOT EXISTS "WorkflowExecution_status_slaDeadlineAt_idx" ON "WorkflowExecution"("status", "slaDeadlineAt");

CREATE TABLE IF NOT EXISTS "NotificationTemplate" (
  "id" TEXT NOT NULL,
  "eventKey" TEXT NOT NULL,
  "channel" TEXT NOT NULL,
  "language" TEXT NOT NULL DEFAULT 'en',
  "subject" TEXT NOT NULL,
  "bodyTemplate" TEXT NOT NULL,
  "variablesJson" JSONB,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "NotificationTemplate_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "NotificationTemplate_eventKey_channel_language_key" ON "NotificationTemplate"("eventKey", "channel", "language");
CREATE INDEX IF NOT EXISTS "NotificationTemplate_eventKey_isActive_idx" ON "NotificationTemplate"("eventKey", "isActive");

CREATE TABLE IF NOT EXISTS "NotificationDelivery" (
  "id" TEXT NOT NULL,
  "templateId" TEXT,
  "recipientUserId" TEXT NOT NULL,
  "channel" TEXT NOT NULL,
  "eventKey" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "payloadJson" JSONB,
  "status" TEXT NOT NULL DEFAULT 'SENT',
  "attempts" INTEGER NOT NULL DEFAULT 1,
  "providerError" TEXT,
  "sentAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "NotificationDelivery_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "NotificationDelivery_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "NotificationTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "NotificationDelivery_idempotencyKey_key" ON "NotificationDelivery"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "NotificationDelivery_recipientUserId_createdAt_idx" ON "NotificationDelivery"("recipientUserId", "createdAt");
CREATE INDEX IF NOT EXISTS "NotificationDelivery_status_channel_idx" ON "NotificationDelivery"("status", "channel");

CREATE TABLE IF NOT EXISTS "BackupExecution" (
  "id" TEXT NOT NULL,
  "backupType" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'VERIFIED',
  "storageLocation" TEXT NOT NULL,
  "checksumSha256" TEXT,
  "sizeBytes" INTEGER NOT NULL DEFAULT 0,
  "rpoTargetMinutes" INTEGER NOT NULL DEFAULT 15,
  "rtoTargetMinutes" INTEGER NOT NULL DEFAULT 60,
  "verifiedAt" TIMESTAMP(3),
  "notes" TEXT,
  "triggeredById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BackupExecution_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "BackupExecution_backupType_createdAt_idx" ON "BackupExecution"("backupType", "createdAt");

CREATE TABLE IF NOT EXISTS "ApiKey" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "keyPrefix" TEXT NOT NULL,
  "keyHash" TEXT NOT NULL,
  "permissionsJson" JSONB NOT NULL,
  "rateLimitPerMin" INTEGER NOT NULL DEFAULT 120,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "lastUsedAt" TIMESTAMP(3),
  "expiresAt" TIMESTAMP(3),
  "createdById" TEXT NOT NULL,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ApiKey_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "ApiKey_keyHash_key" ON "ApiKey"("keyHash");
CREATE INDEX IF NOT EXISTS "ApiKey_isActive_createdById_idx" ON "ApiKey"("isActive", "createdById");

CREATE TABLE IF NOT EXISTS "WebhookEndpoint" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "url" TEXT NOT NULL,
  "eventsJson" JSONB NOT NULL,
  "secretHash" TEXT NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "maxRetries" INTEGER NOT NULL DEFAULT 3,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WebhookEndpoint_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "WebhookEndpoint_isActive_idx" ON "WebhookEndpoint"("isActive");

CREATE TABLE IF NOT EXISTS "WebhookDelivery" (
  "id" TEXT NOT NULL,
  "endpointId" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "payloadJson" JSONB NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'QUEUED',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "responseStatus" INTEGER,
  "lastError" TEXT,
  "nextRetryAt" TIMESTAMP(3),
  "deliveredAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WebhookDelivery_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WebhookDelivery_endpointId_fkey" FOREIGN KEY ("endpointId") REFERENCES "WebhookEndpoint"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "WebhookDelivery_idempotencyKey_key" ON "WebhookDelivery"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "WebhookDelivery_endpointId_status_idx" ON "WebhookDelivery"("endpointId", "status");

CREATE TABLE IF NOT EXISTS "ManagedDocument" (
  "id" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "currentVersion" INTEGER NOT NULL DEFAULT 1,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "expiresAt" TIMESTAMP(3),
  "retentionUntil" TIMESTAMP(3),
  "uploadedById" TEXT NOT NULL,
  "verifiedById" TEXT,
  "verifiedAt" TIMESTAMP(3),
  "rejectionReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ManagedDocument_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "ManagedDocument_entityType_entityId_idx" ON "ManagedDocument"("entityType", "entityId");
CREATE INDEX IF NOT EXISTS "ManagedDocument_status_expiresAt_idx" ON "ManagedDocument"("status", "expiresAt");

CREATE TABLE IF NOT EXISTS "DocumentVersion" (
  "id" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "versionNumber" INTEGER NOT NULL,
  "fileName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "storageKey" TEXT NOT NULL,
  "sha256Checksum" TEXT NOT NULL,
  "uploadedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DocumentVersion_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DocumentVersion_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "ManagedDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "DocumentVersion_documentId_versionNumber_key" ON "DocumentVersion"("documentId", "versionNumber");

CREATE TABLE IF NOT EXISTS "FraudInvestigation" (
  "id" TEXT NOT NULL,
  "caseNumber" TEXT NOT NULL,
  "claimId" TEXT NOT NULL,
  "scorecardId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "assignedToId" TEXT,
  "findings" TEXT,
  "humanDecision" TEXT,
  "overrideReason" TEXT,
  "decidedById" TEXT,
  "decidedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FraudInvestigation_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "FraudInvestigation_caseNumber_key" ON "FraudInvestigation"("caseNumber");
CREATE INDEX IF NOT EXISTS "FraudInvestigation_claimId_status_idx" ON "FraudInvestigation"("claimId", "status");
CREATE INDEX IF NOT EXISTS "FraudInvestigation_assignedToId_idx" ON "FraudInvestigation"("assignedToId");

CREATE TABLE IF NOT EXISTS "FraudInvestigationNote" (
  "id" TEXT NOT NULL,
  "investigationId" TEXT NOT NULL,
  "authorId" TEXT NOT NULL,
  "note" TEXT NOT NULL,
  "evidenceIdsJson" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FraudInvestigationNote_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FraudInvestigationNote_investigationId_fkey" FOREIGN KEY ("investigationId") REFERENCES "FraudInvestigation"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "FraudInvestigationNote_investigationId_idx" ON "FraudInvestigationNote"("investigationId");

CREATE TABLE IF NOT EXISTS "FeatureFlag" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "isEnabled" BOOLEAN NOT NULL DEFAULT false,
  "rolloutPercent" INTEGER NOT NULL DEFAULT 100,
  "allowedRolesJson" JSONB,
  "environment" TEXT NOT NULL DEFAULT 'all',
  "updatedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FeatureFlag_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "FeatureFlag_key_key" ON "FeatureFlag"("key");

CREATE TABLE IF NOT EXISTS "SystemConfigHistory" (
  "id" TEXT NOT NULL,
  "settingKey" TEXT NOT NULL,
  "previousValue" TEXT,
  "newValue" TEXT NOT NULL,
  "changedById" TEXT NOT NULL,
  "reason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SystemConfigHistory_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "SystemConfigHistory_settingKey_createdAt_idx" ON "SystemConfigHistory"("settingKey", "createdAt");

CREATE TABLE IF NOT EXISTS "ImportJob" (
  "id" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'VALIDATED',
  "totalRows" INTEGER NOT NULL DEFAULT 0,
  "successRows" INTEGER NOT NULL DEFAULT 0,
  "errorRows" INTEGER NOT NULL DEFAULT 0,
  "errorsJson" JSONB,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ImportJob_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "ImportJob_entityType_createdAt_idx" ON "ImportJob"("entityType", "createdAt");
