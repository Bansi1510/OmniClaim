# OmniClaim Portal User Guide

This guide walks through daily workflows across every role in the OmniClaim Web Portal (`http://localhost:3000`).

---

## 1. Signing In & Session Controls

1. Open **`http://localhost:3000/login`** (visiting any protected route while signed out automatically redirects here).
2. Enter your **Username or Email** and **Password**:
   - Seeded accounts use **`AdminOmniClaim2026!`** in development.
   - Newly admin-created accounts use the common initial password **`OmniClaim@123`** and automatically prompt you to set a personal password (`min 8 chars`) via the **Change Account Password** modal right after login.
3. Verify the **top-right status pill**:
   - **Green pulsing dot** (`@username · ROLE`): Live connection to PostgreSQL via the NestJS API.
   - **Amber dot**: API unreachable or session expired — click **Retry** or **Sign In** in the warning banner.
4. Use the top bar controls anytime to:
   - Toggle **Light / Dark Theme** (persisted per user).
   - Open the **Notification Bell** to view unread alerts, mark individual/all notifications as read, or jump directly to linked records.
   - Click **Change Password** for self-service password rotation.
   - Click **Sign Out** to revoke your refresh token and clear session storage.

---

## 2. Role-by-Role Workflows

### 2.1 Policyholder / Claimant (`alex.rivera` — Aarav Pandya)
- **Apply for a Policy (`/policies/apply`)**:
  1. Select an Insurance Category (e.g., `Auto & Motor Insurance`) and Vehicle Type (`Car`, `Bike`, `Truck`).
  2. Choose a Policy Product plan, review coverage bounds, add-ons, and exclusions, and upload supporting documents.
  3. Submit the application — instant-issue products generate a binding quote immediately; underwriting-required lines route to the Underwriting Queue.
- **Manage Policies (`/policies`)**:
  - Accept and pay quoted applications to issue an active `Policy` immediately.
  - Apply mid-term coverage **Endorsements**, trigger 12-month **Renewals**, or **Cancel** an active policy.
- **File & Track Claims (`/claims`, `/claims/[id]`)**:
  - Click **File a Claim** (`/claims?action=new`), select an active policy, describe the incident, and capture live accident photos via the camera tool.
  - Track claim progress (`SUBMITTED` → `TRIAGE_PENDING` → `APPROVED` → `SETTLED`) and submit supplemental repair requests if hidden damage is uncovered.

### 2.2 Senior Claims Adjuster (`sarah.jenkins` — Hetvi Desai)
- **Underwriting Review (`/underwriting`)**:
  - Open submitted policy applications, inspect documents, set risk score & premium loading, and submit **`APPROVED`** (auto-generates binding quote), **`NEEDS_INFO`** (returns to applicant for documents), or **`DECLINED`**.
- **Claims Assessment (`/claims` → `/claims/[id]`)**:
  - Acquire a claim **Presence Lock** to prevent concurrent edit conflicts.
  - Inspect AI **Damage Canvas** bounding boxes & **Car Wireframe** zones.
  - Review the **Reconciliation Table**: unverified ("phantom") garage bill items are automatically flagged with deductions. Override any line item (`claims:override_reconciliation`) with a mandatory written justification logged to the immutable audit trail.
  - Inspect the **Actuarial Waterfall** (`Gross Approved - Depreciation - Deductible`, capped at coverage limit).
  - Review **Repair Supplements** (`Approve` / `Reject`) and advance the claim to **`APPROVED`** (or **`REJECTED`**).

### 2.3 SIU Fraud Investigator (`marcus.vance` — Krunal Mehta)
- **Fraud Alerts & `pgvector` Similarity (`/claims/[id]`)**:
  - Review each claim's composite Fraud Score (`0–100`), Risk Tier (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`), triggered indicators, and perceptual image similarity flags.
  - Flag suspicious claims for deep SIU audit (`fraud:investigate`) or waive false-positive indicators with documented justification (`fraud:override`).
- **Audit Inspection (`/audit`)**:
  - Inspect field-level override history, security events, and active claim locks.

### 2.4 Finance & Settlement Officer (`david.sterling` — Nidhi Shah)
- **Execute Settlements (`/claims/[id]`)**:
  - For **`APPROVED`** claims, trigger **Settle Claim** (`claims:settle` + `ledger:post`) to atomically generate an idempotent balanced double-entry journal voucher and settlement disbursement.
- **Financial Ledger & Chart of Accounts (`/ledger`)**:
  - Inspect General Journals (`Transactions`), mark vouchers reconciled (`ledger:reconcile`), add or adjust ledger accounts (`Chart of Accounts`), and export GAAP/IFRS CSV/Excel reports.

### 2.5 Super Administrator (`superadmin` — Rajeshbhai Patel)
- **Master Setup (`/master-setup/*`)**:
  - **Users (`/master-setup/users`)**: Create multiple accounts under any role (`Save & Add Another`), auto-generating unique usernames with the common initial password (`OmniClaim@123`). Edit or deactivate accounts safely.
  - **Roles & Rights (`/master-setup/roles` & `/admin/roles/[id]/rights`)**: Create custom roles, click **Permissions** to open the 2-column Masonry **Group → Module → Right** tri-state accordion, and save changes live (Redis permission caches invalidate immediately).
  - **Permissions (`/master-setup/permissions`)**: Add, edit, or delete granular rights organized by DB **Group** (`Operations`, `Administration`) and **Module**, or click **+ Add Sidebar Menu** to add new dynamic navigation items.
  - **Policy Categories, Vehicle Types & Products (`/master-setup/categories`, `/vehicle-types`, `/products`)**: Maintain the full insurance catalog dynamically.
  - **Repair Garages & Parts Catalog (`/master-setup/garages`, `/parts`)**: Configure partner labor rates, blacklist high-fraud garages, and update OEM/aftermarket part pricing.
- **Dependency-Safe Deletion (`ConfirmDeleteModal`)**:
  - Clicking **Delete / Remove** on any record opens a confirmation modal.
  - If the record still has dependent children (e.g., deleting the `AUTO` category while 3 Vehicle Types exist, or deleting a custom Role while Users are assigned), the API blocks deletion (`HTTP 409 DEPENDENCY_EXISTS`) and the modal switches to an amber **Cannot Delete This Record** guidance card with a one-click link to manage the dependent child records first.
- **Admin Dashboard (`/super-admin`)**:
  - Monitor platform telemetry, rotate the **Super Master Password**, edit dynamic **System Settings** (including brand name & maintenance mode), configure **Depreciation Rules** and **STP / Fraud Automation Rules**, and inspect **Security Audit Logs**.
