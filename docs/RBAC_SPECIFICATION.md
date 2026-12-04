# Enterprise RBAC & Dynamic Navigation Specification (College-ERP Standard)

OmniClaim implements a **Tri-Level Security Architecture (`Group -> Module -> Right`)** persisted in PostgreSQL (`ModuleMaster`) that governs **both API access and UI visibility at runtime** without requiring code deployments.

---

## 1. Tri-Level Data Model (`ModuleMaster`)

```prisma
model ModuleMaster {
  id          String           @id @default(uuid())
  name        String
  slug        String?          @unique
  type        String           @default("1") // "1"=Group, "2"=Module, "3"=Right
  parentId    String?
  parent      ModuleMaster?    @relation("ModuleHierarchy", fields: [parentId], references: [id])
  children    ModuleMaster[]   @relation("ModuleHierarchy")
  level       Int              @default(1)
  icon        String?
  route       String?
  label       String?
  description String?
  status      String           @default("1")
  roles       RolePermission[]
  createdAt   DateTime         @default(now())
  updatedAt   DateTime         @updatedAt
}
```

### Hierarchy Rules
1. **Level 1 — Group (`type = '1'`)**: Top-level domain bucket (`Operations`, `Administration`). Slug pattern: `group:<snake_name>`.
2. **Level 2 — Module (`type = '2'`)**: Functional module under a Group (`CLAIMS`, `POLICIES`, `UNDERWRITING`, `RBAC`, `MASTER_DATA`, etc.). Slug pattern: `module:<snake_name>`.
3. **Level 3 — Right (`type = '3'`)**: Granular permission slug in `<module>:<action>` lowercase `snake_case` format (e.g., `claims:approve`, `rbac:roles_create`).
4. **Role Hierarchy (`Role`)**: Contains `level` (lower = higher authority), `isSystemAdmin`, `isAdmin`, `systemDefault`, and `isSystem` (protected from deletion).
5. **Inheritance Only**: Users do not have direct permissions; effective permissions are the union of all `RolePermission -> ModuleMaster.slug` entries across their assigned `UserRole` records.
6. **Super Admin Bypass**: `User.isSuperAdmin === true`, `SUPER_ADMIN` role, or `isMasterLogin === true` resolves to `['*']` and skips all guard checks unconditionally.

---

## 2. Backend Enforcement (`DynamicPermissionsGuard`)

- **Decorator**: `@RequirePermissions('claims:approve', ...)` on NestJS controller methods (`apps/api/src/common/decorators/require-permissions.decorator.ts`).
- **Guard (`apps/api/src/common/guards/dynamic-permissions.guard.ts`)**:
  1. Verifies HS256 Bearer JWT signature and `exp` timestamp, populating `request.user`.
  2. Immediately allows routes without `@RequirePermissions` metadata.
  3. Checks unconditional Super Admin / Master Login bypass (`['*']`).
  4. Loads effective permissions from Redis (`user_permissions:<userId>`, 3600s TTL; in-memory fallback when Redis is offline) or PostgreSQL (`User -> UserRole -> Role -> RolePermission -> ModuleMaster`).
  5. Verifies `requiredPermissions.every(perm => userPermissions.has(perm))`, throwing `403 ForbiddenException` with missing slug details on denial.
- **Cache Invalidation**: Any permission create/update/delete, role permission reassignment, or user role update immediately clears `user_permissions:*` / `user_permissions:<userId>`.

---

## 3. RBAC REST API Contract (`/api/v1/rbac`)

| Method | Endpoint | Required Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/rbac/navigation-menu` | Authenticated | Returns visible `DynamicMenuItem` list filtered by user rights |
| `GET` | `/api/v1/rbac/modules` | Authenticated | Returns recursive `Group -> Module -> Right` tree (`{ data: [...] }`) |
| `GET` | `/api/v1/rbac/permissions` | Authenticated | Returns permissions grouped by `(groupName, module)` |
| `GET` | `/api/v1/rbac/permissions/master` | `rbac:roles_create` | Flat list of all rights with `groupName`, `module`, `action`, `description` |
| `POST` | `/api/v1/rbac/permissions` | `rbac:roles_create` | Creates a new right linked under its `ModuleMaster` parent |
| `GET` | `/api/v1/rbac/roles` | `rbac:roles_create` | Lists roles with `_count.users` and `_count.permissions` |
| `GET` | `/api/v1/rbac/roles/:id` | `rbac:roles_create` | Single role details + assigned `moduleMaster` permissions |
| `POST` | `/api/v1/rbac/roles` | `rbac:roles_create` | Creates a custom non-system role |
| `PATCH` | `/api/v1/rbac/roles/:id` | `rbac:roles_update` | Updates role name/description |
| `DELETE` | `/api/v1/rbac/roles/:id` | `rbac:roles_delete` | Deletes custom role (returns `409 DEPENDENCY_EXISTS` if users are still assigned) |
| `GET` | `/api/v1/rbac/roles/:id/permissions` | `rbac:roles_update` | Fetches assigned rights for a role |
| `POST` | `/api/v1/rbac/roles/:id/permissions` | `rbac:roles_update` | Atomically replaces a role's assigned rights |
| `GET` | `/api/v1/rbac/user-permissions` | Authenticated | Current user's flat permission slug array (or `['*']`) |
| `GET` | `/api/v1/rbac/users` | `rbac:users_assign` | Lists users with assigned roles |
| `POST` | `/api/v1/rbac/users/:id/roles` | `rbac:users_assign` | Replaces assigned roles for a user |

---

## 4. Complete Catalog of 41 Seeded Rights (2 Groups · 12 Modules)

### Group 1: `Operations` (7 Modules · 25 Rights)

| Module | Permission Slug | Description |
| :--- | :--- | :--- |
| **POLICIES** | `policies:apply` | Apply for new insurance policies, upload docs, and pay quotes |
| **POLICIES** | `policies:read` | View own or portfolio issued policies, endorsements, and renewals |
| **UNDERWRITING** | `underwriting:review` | Inspect pending policy applications and risk dossiers |
| **UNDERWRITING** | `underwriting:approve` | Approve, request documents, or decline policy applications |
| **UNDERWRITING** | `products:manage` | Configure insurance policy categories, products, and pricing plans |
| **CLAIMS** | `claims:read` | View claims list and detail views |
| **CLAIMS** | `claims:create` | Submit new insurance claims |
| **CLAIMS** | `claims:update` | Modify claim details and metadata |
| **CLAIMS** | `claims:delete` | Delete claims from triage queue |
| **CLAIMS** | `claims:triage` | Perform initial claim triage and queue dispatch |
| **CLAIMS** | `claims:approve` | Grant formal adjuster approval for settlement |
| **CLAIMS** | `claims:reject` | Formal claim rejection with dispute reason |
| **CLAIMS** | `claims:settle` | Execute final financial claim settlement and voucher creation |
| **RECONCILIATION** | `claims:override_reconciliation` | Manually override AI-detected phantom items |
| **FRAUD** | `fraud:read` | View fraud scorecards, indicators, and vector similarity reports |
| **FRAUD** | `fraud:flag` | Create manual SIU fraud flags |
| **FRAUD** | `fraud:investigate` | Mark claim for deep SIU audit |
| **FRAUD** | `fraud:override` | Override triggered fraud flags with documented justification |
| **LEDGER** | `ledger:read` | Inspect general ledger journals and balance sheets |
| **LEDGER** | `ledger:post` | Post manual or automated double-entry journal vouchers |
| **LEDGER** | `ledger:reconcile` | Mark ledger vouchers as reconciled |
| **LEDGER** | `ledger:override` | Edit or void ledger vouchers and chart of accounts |
| **LEDGER** | `ledger:export` | Export GAAP/IFRS compliant financial audit statements |
| **REPORTS** | `reports:read` | Inspect executive analytics and reports |
| **REPORTS** | `reports:export` | Export GAAP financial and claim reports |

### Group 2: `Administration` (5 Modules · 16 Rights)

| Module | Permission Slug | Description |
| :--- | :--- | :--- |
| **MASTER_DATA** | `policies:manage` | Add, edit, activate, or delete insurance policies |
| **MASTER_DATA** | `parts:read` | View parts pricing catalog |
| **MASTER_DATA** | `parts:update` | Edit parts pricing catalog |
| **MASTER_DATA** | `parts:manage` | Full CRUD on parts catalog pricing and labor hours |
| **MASTER_DATA** | `rules:manage` | Add, edit, or delete dynamic STP, Fraud & Depreciation rules |
| **MASTER_DATA** | `garages:manage` | Add, edit, blacklist, or delete repair garages |
| **RBAC** | `rbac:roles_create` | Create new custom enterprise roles |
| **RBAC** | `rbac:roles_update` | Modify role definitions and attach/detach permissions |
| **RBAC** | `rbac:roles_delete` | Delete non-system custom roles |
| **RBAC** | `rbac:roles_assign` | Assign granular rights to roles |
| **RBAC** | `rbac:users_assign` | Create, edit, delete users and assign roles |
| **SETTINGS** | `settings:manage` | Modify dynamic system settings and master security controls |
| **SETTINGS** | `menus:manage` | Dynamically add, edit, reorder, or hide navigation menus |
| **AUDIT** | `audit:read` | Inspect immutable time-travel audit logs and lock leases |
| **AUDIT** | `presence:unlock` | Force release active adjuster presence locks |
| **SUPER_ADMIN** | `superadmin:access` | Unrestricted Super Admin command center access |

---

## 5. System Roles (6)

| Role Name | Slug | System Protected | Primary Rights Scope |
| :--- | :--- | :---: | :--- |
| **Super Administrator** | `SUPER_ADMIN` | Yes | `['*']` (Unrestricted global bypass) |
| **Senior Claims Adjuster** | `CLAIMS_ADJUSTER` | Yes | Claims lifecycle, approval, reconciliation override, parts read/update, underwriting |
| **Junior Claims Adjuster** | `JUNIOR_ADJUSTER` | Yes | Claims read/update/triage, fraud read, audit read |
| **SIU Fraud Investigator** | `SIU_INVESTIGATOR` | Yes | Claims read, all `fraud:*` rights, reports read, audit read |
| **Finance & Settlement Officer** | `FINANCE_OFFICER` | Yes | Claims read/settle, all `ledger:*` rights, reports read/export |
| **Policyholder / Claimant** | `POLICYHOLDER` | Yes | `claims:read`, `claims:create`, `policies:apply`, `policies:read` |

---

## 6. Dynamic Sidebar Navigation (27 Seeded Menu Nodes)

Menus are stored in `DynamicMenuItem` and rendered into two top-level sidebar sections (**Operations** & **Administration**):

- **Operations**:
  - `apply_policy` (`/policies/apply` · `policies:apply`)
  - `my_policies` (`/policies` · `policies:read`)
  - `underwriting_queue` (`/underwriting` · `underwriting:review`)
  - `claims-ops` → `triage-queue` (`/claims`), `initiate-claim` (`/claims?action=new`)
  - `fraud-siu` → `fraud-scorecards` (`/claims`), `pgvector-search` (`/claims/clm-003`)
  - `ledger-accounting` → `general-journals` (`/ledger`), `payout-vouchers` (`/ledger?tab=accounts`)
- **Administration**:
  - `master-setup` → `master-users`, `master-roles`, `master-permissions`, `master-categories`, `master-vehicle-types`, `master-products`, `master-garages`, `master-parts` (`/master-setup/*`)
  - `setup-rbac` → `roles-rights` (`/admin/roles`), `permission-matrix` (`/admin/rbac`), `user-access` (`/admin/users`)
  - `audit-compliance` → `field-audit` (`/audit`)

---

## 7. Frontend RBAC Primitives

| Primitive | File | Usage |
| :--- | :--- | :--- |
| `PermissionsProvider` / `usePermissions()` | `apps/web/hooks/use-permissions.tsx` | Exposes `canView`, `hasPermission`, `hasAnyPermission`, `hasAllPermissions`, `isSystemAdmin`, `isAuthenticated` |
| `<Can permission="...">` | `apps/web/components/auth/can.tsx` | Conditionally renders buttons, tabs, or panels with optional `fallback` |
| `<RequirePageAccess permission={...}>` | `apps/web/components/auth/require-page-access.tsx` | Guards full App Router pages against unauthorized direct URL visits |
| Role Rights Accordion | `apps/web/app/admin/roles/[id]/rights/page.tsx` | 2-column Masonry `Group -> Module -> Right` checkbox tree with indeterminate tri-state group/module toggles |

---

## 8. Adding a New Secured Module

1. Add the new rights to `packages/database/seeders/data/permissions.json` (and `seed-engine.ts`) with `groupName`, `module`, `slug`, and `description`.
2. Add the sidebar menu entry to `packages/database/seeders/data/dynamic_menus.json` with `requiredPermission`.
3. Run `node packages/database/seeders/03-module-master.seeder.js` and `node packages/database/seeders/01-menus.seeder.js`.
4. Decorate your NestJS controller with `@UseGuards(DynamicPermissionsGuard)` and `@RequirePermissions('<module>:<action>')`.
5. Gate frontend pages with `<RequirePageAccess>` and action buttons with `<Can>`.
