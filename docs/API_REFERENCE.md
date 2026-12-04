# OmniClaim API Reference

- **Core Gateway Base URL:** `http://localhost:4000`
- **Interactive OpenAPI / Swagger UI:** `http://localhost:4000/api/docs`
- **AI Microservice Base URL:** `http://localhost:8000` (Swagger: `http://localhost:8000/api/v1/docs`)
- **Authentication Header:** `Authorization: Bearer <HS256_ACCESS_TOKEN>`

---

## 1. Standard Error & Conflict Contracts

All NestJS errors pass through `GlobalHttpExceptionFilter` (`RFC 7807 Problem Details`) while preserving structured domain fields:

```json
{
  "type": "https://httpstatuses.com/409",
  "title": "CONFLICT",
  "status": 409,
  "detail": "Cannot delete this Insurance Category (\"Auto & Motor Insurance\") because it has 3 Vehicle Types linked to it...",
  "message": "Cannot delete this Insurance Category (\"Auto & Motor Insurance\") because it has 3 Vehicle Types linked to it...",
  "errorCode": "DEPENDENCY_EXISTS",
  "parentType": "Insurance Category",
  "parentId": "uuid",
  "parentName": "Auto & Motor Insurance",
  "childType": "Vehicle Types",
  "childCount": 3,
  "childManagementPath": "/master-setup/vehicle-types",
  "instance": "/api/v1/policy-catalog/categories/<id>",
  "timestamp": "2026-12-01T12:26:58.000Z"
}
```

| Status | Meaning |
| :--- | :--- |
| `200` / `201` / `202` | Success / Resource Created / Async AI Job Accepted |
| `400` | Validation error (`ValidationPipe` with `whitelist` & `forbidNonWhitelisted`) |
| `401` | Missing, invalid, or expired Bearer JWT (web client auto-attempts `/api/v1/auth/refresh`) |
| `403` | Authenticated user lacks required `@RequirePermissions(...)` slug |
| `404` | Entity not found |
| `409` | Optimistic concurrency version conflict (`Claim.version`) OR `DEPENDENCY_EXISTS` delete block |

---

## 2. Authentication & Security (`/api/v1/auth`)

| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/login` | Public | Login via `identifier` (username or email) + `password` (normal or Super Master Password). Returns `accessToken`, `refreshToken`, `authMethod`, `user`. |
| `POST` | `/api/v1/auth/refresh` | Public | Rotates `refreshToken` and returns fresh `accessToken`, `refreshToken`, and `user`. Enforces reuse detection. |
| `POST` | `/api/v1/auth/logout` | Public | Revokes active `refreshToken` in PostgreSQL. |
| `GET` | `/api/v1/auth/me` | Authenticated | Returns decoded current session & bypass state. |
| `POST` | `/api/v1/auth/change-password` | Authenticated | Self-service password update (`currentPassword`, `newPassword`); clears `mustChangePassword`. |
| `POST` | `/api/v1/auth/rotate-master-password` | `superadmin:access` | Dynamically rotates Super Master Password hash in `SystemSetting`. |
| `GET` | `/api/v1/auth/security-audit-logs` | `audit:read` | Lists login, master password, and override security audit logs (`?limit=50`). |

---

## 3. RBAC & Dynamic Navigation (`/api/v1/rbac`)

| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/rbac/navigation-menu` | Authenticated | Visible `DynamicMenuItem` nodes filtered by caller rights |
| `GET` | `/api/v1/rbac/modules` | Authenticated | Recursive `Group -> Module -> Right` tree from `ModuleMaster` (`{ data: [...] }`) |
| `GET` | `/api/v1/rbac/permissions` | Authenticated | Granular permissions grouped by `groupName` & `module` |
| `GET` | `/api/v1/rbac/permissions/master` | `rbac:roles_create` | Flat master list of all rights (`groupName`, `module`, `action`, `slug`, `description`) |
| `POST` | `/api/v1/rbac/permissions` | `rbac:roles_create` | Create new right node linked under `ModuleMaster` |
| `GET` | `/api/v1/rbac/roles` | `rbac:roles_create` | List roles with user & permission counts (`?search=`) |
| `GET` | `/api/v1/rbac/roles/:id` | `rbac:roles_create` | Single role details and assigned rights |
| `POST` | `/api/v1/rbac/roles` | `rbac:roles_create` | Create custom role |
| `PATCH` | `/api/v1/rbac/roles/:id` | `rbac:roles_update` | Update custom role metadata |
| `DELETE` | `/api/v1/rbac/roles/:id` | `rbac:roles_delete` | Delete non-system role (`409 DEPENDENCY_EXISTS` if users assigned) |
| `GET` | `/api/v1/rbac/roles/:id/permissions` | `rbac:roles_update` | Get rights assigned to a role |
| `POST` | `/api/v1/rbac/roles/:id/permissions` | `rbac:roles_update` | Atomically replace rights (`permissionSlugs[]`) for a role |
| `GET` | `/api/v1/rbac/user-permissions` | Authenticated | Flat array of caller's permission slugs (or `['*']`) |
| `GET` | `/api/v1/rbac/users` | `rbac:users_assign` | List users with assigned roles |
| `POST` | `/api/v1/rbac/users/:id/roles` | `rbac:users_assign` | Replace role IDs assigned to a user |

---

## 4. Policy Catalog, Applications, Underwriting & Policies (`/api/v1`)

### 4.1 Master Catalog
| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/policy-catalog/categories` | `policies:read` | List active policy categories with vehicle types & products |
| `POST` | `/api/v1/policy-catalog/categories` | `products:manage` | Create or update a policy category |
| `DELETE` | `/api/v1/policy-catalog/categories/:id` | `products:manage` | Delete category (`409 DEPENDENCY_EXISTS` if vehicle types or products exist) |
| `GET` | `/api/v1/policy-catalog/vehicle-types` | `policies:read` | List active vehicle types (`?categoryCode=`) |
| `POST` | `/api/v1/policy-catalog/vehicle-types` | `products:manage` | Create or update a vehicle type |
| `DELETE` | `/api/v1/policy-catalog/vehicle-types/:id` | `products:manage` | Delete vehicle type (`409 DEPENDENCY_EXISTS` if products exist) |
| `GET` | `/api/v1/policy-catalog/products` | `policies:read` | List active policy products (`?categoryCode=&vehicleTypeId=`) |
| `POST` | `/api/v1/policy-catalog/products` | `products:manage` | Create or update a policy product |
| `DELETE` | `/api/v1/policy-catalog/products/:id` | `products:manage` | Delete product (`409 DEPENDENCY_EXISTS` if applications exist) |

### 4.2 Policy Applications & Underwriting
| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/policy-applications` | `policies:read` | List applications scoped by ownership or staff role (`?status=`) |
| `GET` | `/api/v1/policy-applications/:id` | `policies:read` | Full application dossier (documents, quotes, underwriting reviews) |
| `POST` | `/api/v1/policy-applications` | `policies:apply` | Create draft policy application |
| `PATCH` | `/api/v1/policy-applications/:id` | `policies:apply` | Update draft / docs-required application |
| `POST` | `/api/v1/policy-applications/:id/documents` | `policies:apply` | Attach versioned supporting document metadata |
| `POST` | `/api/v1/policy-applications/:id/submit` | `policies:apply` | Submit for underwriting or instant auto-quote |
| `POST` | `/api/v1/policy-applications/:id/quote` | `underwriting:review` | Generate decimal-safe binding quote |
| `POST` | `/api/v1/policy-applications/:id/quotes/:quoteId/accept` | `policies:apply` | Accept quote |
| `POST` | `/api/v1/policy-applications/:id/quotes/:quoteId/reject` | `policies:apply` | Reject quote |
| `POST` | `/api/v1/policy-applications/:id/underwriting` | `underwriting:approve` | Record decision (`APPROVED`, `DECLINED`, `NEEDS_INFO`) |
| `POST` | `/api/v1/policy-applications/:id/pay-and-issue` | `policies:apply` | Idempotent premium payment & instant `Policy` issuance |

### 4.3 Issued Policies Lifecycle
| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/policies` | `policies:read` | List issued policies (owner-scoped or full portfolio for staff) |
| `POST` | `/api/v1/policies/:id/endorsements` | `policies:apply` | Create coverage/deductible/risk endorsement |
| `POST` | `/api/v1/policies/:id/renew` | `policies:apply` | Renew active policy for +12 months |
| `POST` | `/api/v1/policies/:id/cancel` | `policies:apply` | Cancel active policy with audit reason |

---

## 5. Claims, Evidence, AI Engines, Supplements & Settlement (`/api/v1/claims`)

| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/claims` | `claims:create` | Create new claim |
| `GET` | `/api/v1/claims` | `claims:read` | List claims |
| `GET` | `/api/v1/claims/:id` | `claims:read` | Full claim detail (damages, reconciliation, actuarial, fraud, supplements) |
| `PATCH` | `/api/v1/claims/:id` | `claims:update` | Update claim metadata |
| `DELETE` | `/api/v1/claims/:id` | `claims:delete` | Delete claim |
| `POST` | `/api/v1/claims/:id/transition` | `claims:approve` | Optimistic-concurrency FSM status transition |
| `POST` | `/api/v1/claims/:id/reconcile` | `claims:update` | Execute AI-vs-bill phantom-item reconciliation |
| `POST` | `/api/v1/claims/:id/reconcile/override` | `claims:override_reconciliation` | Audited manual override on a reconciled bill line |
| `POST` | `/api/v1/claims/:id/actuarial` | `claims:update` | Compute `decimal.js` depreciation & deductible waterfall |
| `POST` | `/api/v1/claims/:id/fraud-evaluate` | `fraud:read` | Compute multi-modal fraud scorecard |
| `POST` | `/api/v1/claims/:id/fraud/override` | `fraud:override` | Audited SIU fraud indicator waiver |
| `POST` | `/api/v1/claims/:id/settle` | `claims:settle`, `ledger:post` | Idempotent double-entry GAAP settlement & voucher issuance |
| `POST` | `/api/v1/claims/:id/stp` | `claims:approve` | Evaluate Straight-Through Processing auto-approval rules |
| `POST` | `/api/v1/claims/:id/assign` | `claims:update` | Assign adjuster to claim |
| `POST` | `/api/v1/claims/:id/lock` | `claims:read` | Acquire adjuster presence lease |
| `DELETE` | `/api/v1/claims/:id/lock` | `claims:read` | Release adjuster presence lease |
| `POST` | `/api/v1/claims/:id/supplements` | `claims:create` | Submit supplemental repair claim |
| `PATCH` | `/api/v1/claims/:id/supplements/:supplementId/review` | `claims:approve` | Approve or reject a repair supplement |
| `POST` | `/api/v1/claims/:id/reopen` | `claims:approve` | Reopen settled/rejected claim with reason |
| `POST` | `/api/v1/claims/:id/evidence/capture` | `claims:create` | Upload live camera evidence with device/sensor metadata |
| `POST` | `/api/v1/claims/:id/evidence/staff-upload` | `claims:update` | Staff evidence attachment upload |
| `GET` | `/api/v1/claims/:id/evidence/:evidenceId/file` | `claims:read` | Download/stream stored evidence media |

---

## 6. Super Admin & Dynamic Runtime Master CRUD (`/api/v1/super-admin`)

| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/super-admin/bootstrap` | Authenticated | Hydrates web/mobile workspace with role-scoped live PostgreSQL snapshot (including `permissionsCatalog` with `groupName` & `module`) |
| `GET` | `/api/v1/super-admin/overview` | `superadmin:access` | Platform metrics & recent security audit logs |
| `POST` | `/api/v1/super-admin/database/reseed` | `superadmin:access` | Triggers 100% idempotent database re-seed |
| `POST` | `/api/v1/super-admin/claims/:id/force-status` | `superadmin:access` | Emergency audited claim status override |
| `DELETE` | `/api/v1/super-admin/locks/:claimId` | `presence:unlock` | Force-release adjuster presence lease |
| `GET / POST / DELETE` | `/api/v1/super-admin/settings(/:id)` | `settings:manage` | Dynamic system settings CRUD (masks `SECRET` values) |
| `GET / POST / PATCH / DELETE` | `/api/v1/super-admin/policies(/:id)` | `policies:manage` | Policies master CRUD |
| `GET / POST / PATCH / DELETE` | `/api/v1/super-admin/parts(/:id)` | `parts:manage` | Vehicle parts catalog CRUD |
| `GET / POST / PATCH / DELETE` | `/api/v1/super-admin/depreciation-rules(/:id)` | `rules:manage` | Material/age depreciation rules CRUD |
| `GET / POST / PATCH / DELETE` | `/api/v1/super-admin/automation-rules(/:id)` | `rules:manage` | STP & Fraud automation rules CRUD |
| `GET / POST / PATCH / DELETE` | `/api/v1/super-admin/garages(/:id)` | `garages:manage` | Partner/blacklisted repair garages CRUD |
| `GET / POST / PATCH / DELETE` | `/api/v1/super-admin/menus(/:id)` | `GET` Auth / `menus:manage` | Dynamic sidebar navigation menu CRUD |
| `POST / PATCH / DELETE` | `/api/v1/super-admin/permissions(/:id)` | `rbac:roles_*` | Granular permission CRUD (auto-links `ModuleMaster` Group → Module parent) |
| `POST / PATCH / DELETE` | `/api/v1/super-admin/users(/:id)` | `rbac:users_assign` | User CRUD (auto-generates unique username + `mustChangePassword: true`) |
| `GET / POST / PATCH / DELETE` | `/api/v1/super-admin/ledger-accounts(/:id)` | `ledger:read` / `ledger:override` | Chart of Accounts CRUD |
| `POST / PATCH / DELETE` | `/api/v1/super-admin/journals(/:id)` | `ledger:override` | Manual double-entry journal adjustment CRUD |

---

## 7. Notifications, Audit, Theme & Webhooks

| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/notifications` | Authenticated | List notifications + `unreadCount` (`?take=20`) |
| `PATCH` | `/api/v1/notifications/:id/read` | Authenticated | Mark single notification read |
| `POST` | `/api/v1/notifications/read-all` | Authenticated | Mark all user notifications read |
| `GET (SSE)` | `/api/v1/notifications/stream` | Authenticated | Real-time Server-Sent Events notification stream |
| `GET` | `/api/v1/audit/logs` | `audit:read` | Paginated `SystemActivityAuditLog` query |
| `GET` | `/api/v1/audit/stats` | `audit:read` | Aggregated activity telemetry stats |
| `GET` | `/api/v1/audit/logs/:id` | `audit:read` | Single audit log record |
| `DELETE` | `/api/v1/audit/logs/:id` | `superadmin:access` | Purge single audit entry (Super Admin only) |
| `GET / PUT` | `/api/v1/theme/preference` | Authenticated | Fetch / persist user Light or Dark theme preference |
| `POST` | `/api/v1/webhooks/ai-completion` | HMAC Signature | Signed callback from `apps/ai-service` (`x-omniclaim-signature`) |

---

## 8. FastAPI AI Perception Microservice (`:8000`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Returns service health (`HEALTHY`, `yolo_loaded`, `ocr_loaded`) |
| `POST` | `/api/v1/analyze/claim` | Returns `202 Accepted`; runs background YOLOv8 damage detection, PaddleOCR bill parsing, feature extraction, baseline comparison, and dispatches HMAC-SHA256 webhook to NestJS |
