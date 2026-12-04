# OmniClaim Frontend Web Application Guide (`apps/web`)

Built with **Next.js 15 (App Router)**, **React 19**, **TypeScript 5.7**, **Tailwind CSS**, **Lucide Icons**, and **DevExtreme React DataGrid (`devextreme-react` v26.1.7)**.

---

## 1. Provider & Layout Hierarchy (`apps/web/app/layout.tsx`)

```text
RootLayout
 └── ToastProvider                 (Global success / error / warning / info toasts)
      └── DynamicStoreProvider     (Live PostgreSQL workspace hydration & optimistic sync)
           └── PermissionsProvider (JWT claim verification, RBAC helpers, auth events)
                └── AppShell       (Auth redirect guard, Header, Notifications, Sidebar, Password Modal)
                     └── {page}
```

### Authentication & Data Hydration Lifecycle
- **`apps/web/lib/api-client.ts`**:
  - Attaches `Authorization: Bearer <token>` from `localStorage` (`omniclaim_access_token`).
  - On `401 Unauthorized`, executes a single-flight refresh (`POST /api/v1/auth/refresh` using `omniclaim_refresh_token`), updates stored tokens, and transparently retries the original request.
  - If refresh fails or no refresh token exists, clears storage and dispatches `omniclaim:auth-expired`.
  - Preserves structured `errorData` on non-2xx responses (critical for `409 DEPENDENCY_EXISTS`).
- **`apps/web/hooks/use-permissions.tsx`**:
  - Validates stored JWT tokens on mount; never fakes an authenticated session when tokens are missing.
  - Decodes live signed token claims (`sub`, `username`, `email`, `fullName`, `roles`, `isSuperAdmin`, `isMasterLogin`, `bypassAllPermissions`) and listens to `omniclaim:auth-changed` and `omniclaim:auth-expired`.
- **`apps/web/hooks/use-dynamic-store.tsx`**:
  - Hydrates exclusively from live PostgreSQL via `GET /api/v1/super-admin/bootstrap` (no hardcoded fake users, roles, or stale `localStorage` data snapshots).
  - Exposes `isBackendConnected` (drives the green/amber status indicator in the header), `isStoreLoading`, `backendError`, and mutation helpers with optimistic temporary-ID → real-UUID resolution.
- **`apps/web/components/layout/app-shell.tsx`**:
  - Redirects unauthenticated or expired sessions cleanly to `/login` with a `<PageLoader />`.
  - Displays a warning banner with **Retry** and **Sign In** controls if the backend API is unreachable.
  - Enforces the self-service **Change Password Modal** whenever `mustChangePassword === true`.
  - Renders the top **Notification Center Bell** polling `/api/v1/notifications` with mark-read and deep-link navigation.

---

## 2. Complete App Router Map (28 Build Entries)

### Core Operations
| Route | Page File | Purpose |
| :--- | :--- | :--- |
| `/` | `app/page.tsx` | Entry landing / workspace redirect |
| `/login` | `app/login/page.tsx` | Credential & Super Master Password authentication |
| `/policies/apply` | `app/policies/apply/page.tsx` | Multi-step policy application wizard (category → vehicle type → product → docs → quote) |
| `/policies` | `app/policies/page.tsx` | Issued Policies Portfolio & Applications (renew, endorse, cancel, pay quote) |
| `/underwriting` | `app/underwriting/page.tsx` | Underwriting Review queue (approve, decline, request docs) |
| `/claims` | `app/claims/page.tsx` | Claims Triage Queue & new claim intake (`?action=new`) |
| `/claims/[id]` | `app/claims/[id]/page.tsx` | Interactive Claim Dossier (Damage Canvas, Wireframe, Camera, Reconciliation, Actuarial Waterfall, Fraud Scorecard, Settlement) |
| `/ledger` | `app/ledger/page.tsx` | Double-entry General Journals & Chart of Accounts (`?tab=accounts`) |

### Administration & Master Setup
| Route | Page File | Purpose |
| :--- | :--- | :--- |
| `/super-admin` | `app/super-admin/page.tsx` | Super Admin Command Center (overview, master password rotation, settings, policies, parts, depreciation, STP/fraud rules, garages, menus) |
| `/master-setup` | `app/master-setup/page.tsx` | Master Setup entry view (supports `?section=...`) |
| `/master-setup/users` | `app/master-setup/users/page.tsx` | Dedicated Users management (multi-user creation per role, unique username suggestion) |
| `/master-setup/roles` | `app/master-setup/roles/page.tsx` | Dedicated Roles & Rights list |
| `/master-setup/permissions` | `app/master-setup/permissions/page.tsx` | Dedicated Granular Permissions CRUD (`Group -> Module -> Right`) + Add Sidebar Menu |
| `/master-setup/categories` | `app/master-setup/categories/page.tsx` | Dedicated Policy Categories CRUD |
| `/master-setup/vehicle-types` | `app/master-setup/vehicle-types/page.tsx` | Dedicated Configurable Vehicle Types CRUD |
| `/master-setup/products` | `app/master-setup/products/page.tsx` | Dedicated Policy Products & Plans CRUD |
| `/master-setup/garages` | `app/master-setup/garages/page.tsx` | Dedicated Repair Partner Garages CRUD |
| `/master-setup/parts` | `app/master-setup/parts/page.tsx` | Dedicated Vehicle Parts Price Catalog CRUD |
| `/admin/roles` | `app/admin/roles/page.tsx` | Role management & rights navigation |
| `/admin/roles/[id]/rights` | `app/admin/roles/[id]/rights/page.tsx` | Collapsible `Group -> Module -> Right` dropdown hierarchy with search & Expand/Collapse All |
| `/admin/rbac` | `app/admin/rbac/page.tsx` | Cross-role Permission Matrix DataGrid |
| `/admin/users` | `app/admin/users/page.tsx` | User Role Assignment grid |
| `/audit` | `app/audit/page.tsx` | Immutable Field Audit, Security Logs, Presence Leases & System Activity Logs |
| `/settings` | `app/settings/page.tsx` | Redirects to `/settings/theme-setup` |
| `/settings/theme-setup` | `app/settings/theme-setup/page.tsx` | 6 white-surface enterprise color palettes (`Default`, `Royal Azure`, `Ocean Breeze`, `Royal Amethyst`, `Emerald Grove`, `Sunset Amber`) |
| `/settings/change-password` | `app/settings/change-password/page.tsx` | Self-service password rotation page guarded by `settings:change_password` |

---

## 3. Shared UI System Components (`apps/web/components/common/`)

| Component | Key Capabilities |
| :--- | :--- |
| `data-grid.tsx` (`DataGrid<T>`) | Enterprise DevExtreme DataGrid (`devextreme-react` v26.1.7) with native `<Toolbar>`, `<FilterRow>` + `<Lookup>`, `<HeaderFilter>` with search, `<FilterPanel>`, drag-to-group `<GroupPanel>`, multi-column sorting, `<ColumnChooser>` with search, column borders, summary totals, native `<Export>` (CSV & Excel `.xls`), pagination, and role-gated `GridActionMenu` |
| `confirm-delete-modal.tsx` | Accessible confirmation dialog (`Esc` to close) with delete spinner and structured `409 DEPENDENCY_EXISTS` amber warning panel + direct link to `childManagementPath` |
| `toast-provider.tsx` | Global `useToast()` hook (`showSuccess`, `showError`, `showWarning`, `showInfo`) with auto-dismiss and accessible alerts |
| `global-loader.tsx` | Standardized loaders: `GlobalLoader`, `PageLoader`, `SectionLoader`, `ButtonLoader`, `LoadingOverlay`, `UploadProgress` |
| `breadcrumb.tsx` | Consistent page hierarchy breadcrumbs |

---

## 4. Domain-Specific Claim Components (`apps/web/components/claims/`)

- **`damage-canvas.tsx`**: Interactive visual overlay plotting AI-detected `DetectedDamage` bounding boxes, part labels, severities, and confidence scores.
- **`car-wireframe.tsx`**: Interactive vehicle zone diagram mapping damaged components (`BUMPER_FRONT`, `HEADLIGHT_LEFT`, `FENDER_RIGHT`, etc.).
- **`live-camera-capture.tsx`**: Browser camera evidence capture with timestamp/metadata attachment (`POST /api/v1/claims/:id/evidence/capture`).
- **`reconciliation-table.tsx`**: Side-by-side garage invoice vs. AI-verified damage matrix with inline manual override modal (`claims:override_reconciliation`).
- **`actuarial-waterfall.tsx`**: Visual breakdown of Gross Approved Cost → Material/Age Depreciation → Deductible → Coverage Cap → Net Payout.
- **`fraud-scorecard.tsx`**: Risk tier gauge (`LOW` / `MEDIUM` / `HIGH` / `CRITICAL`), `pgvector` similarity flags, and SIU override workflow (`fraud:override`).
