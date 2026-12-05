# Enterprise API Integration Summary

All 11 enterprise frontend pages integrate directly with their NestJS controllers under `DynamicPermissionsGuard`:
- `AnalyticsController` (`/api/v1/analytics/dashboard`, `/exports`) → `/analytics`
- `WorkflowsController` (`/api/v1/workflows/definitions`, `/executions`, `/action`) → `/workflows`
- `CommunicationsController` (`/api/v1/communications/templates`, `/deliveries`, `/dispatch`, `/retry`) → `/communications`
- `DocumentsController` (`/api/v1/documents`, `/versions`, `/verify`) → `/documents`
- `FraudInvestigationsController` (`/api/v1/fraud/investigations`, `/notes`, `/decide`) → `/fraud-investigations`
- `SecurityController` (`/api/v1/security/sessions`, `/revoke`, `/events`) → `/security`
- `IntegrationsController` (`/api/v1/integrations/api-keys`, `/webhooks`, `/deliveries`) → `/integrations`
- `EnterpriseOpsController` (`/api/v1/search`, `/governance/*`, `/imports/*`, `/observability/metrics`) → `/feature-flags`, `/imports`, `/observability`
- `BackupController` (`/api/v1/backups`, `/run`, `/verify`) → `/backups`
