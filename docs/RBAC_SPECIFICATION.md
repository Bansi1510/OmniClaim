# Enterprise RBAC & Dynamic Navigation System (College-ERP Standard)

## 1. System Overview
OmniClaim implements a **Tri-Level Security Architecture (`Group -> Module -> Right`)** that governs both API access and UI visibility. It is designed to be fully runtime-configurable without requiring code changes to add new roles or adjust user rights.

## 2. Core Entities & Data Model
- **Permission (The "Right")**: The most granular unit. Defined by a `slug` (format: `module:action`), a `module` (e.g., `CLAIMS`), and a `groupName` (e.g., `Operations`, `Administration`).
- **Role**: A container for Permissions. Includes metadata flags: `isSystem` (protected).
- **Dynamic Menu (`DynamicMenuItem`)**: A navigation tree where each node has a `requiredPermission`. The UI only renders nodes if the user's effective permission set contains the slug.
- **User**: Assigned one or more Roles. Effective permissions are the union of all permissions from all assigned roles. `isSuperAdmin: true` bypasses all checks.

## 3. RBAC Rules
- **Permission Naming**: `<MODULE_NAME>:<ACTION_NAME>` (lowercase, snake_case), e.g., `rbac:roles_create`, `claims:approve`.
- **Grouping**: Every permission belongs to a `groupName` (e.g., `Operations`, `Administration`) for UI categorization in the **Roles & Rights** accordion.
- **Inheritance**: Users do not have direct permissions; they only have Roles.
- **Bypass**: `isSuperAdmin: true` returns `['*']` for permissions, skipping all Guard checks.

## 4. API Contract (`/api/v1/rbac`)
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/v1/rbac/navigation-menu` | Returns the hierarchical menu filtered by user rights |
| `GET` | `/api/v1/rbac/permissions` | Returns all granular rights grouped by Module/Group |
| `GET` | `/api/v1/rbac/modules` | Returns a unique list of modules and their child permissions |
| `GET` | `/api/v1/rbac/roles` | Lists all roles with user and permission counts |
| `POST` | `/api/v1/rbac/roles/:id/permissions` | Replaces the rights for a specific role |
| `GET` | `/api/v1/rbac/user-permissions` | Returns the current user's flat array of permission slugs |
| `POST` | `/api/v1/rbac/users/:id/roles` | Assigns roles to a specific user |

## 5. Security Implementation
- `@RequirePermissions(...slugs)`: Method-level decorator specifying required rights.
- `DynamicPermissionsGuard`: Extracts user from Bearer JWT, fetches user permissions from cache/DB, checks `isSuperAdmin`, and validates required slugs.

## 6. Seeding Strategy
- System permissions and default menus are maintained in `packages/database/seeders/data/permissions.json` and `packages/database/seeders/data/dynamic_menus.json` via `01-menus.seeder.js` and `02-permissions.seeder.js`.
