# OmniClaim — Enterprise Insurance Policy, Claims, AI Assessment & Dynamic RBAC Platform

[![Monorepo](https://img.shields.io/badge/Monorepo-Turborepo%20%2B%20pnpm-0f172a)](#repository-structure)
[![Backend](https://img.shields.io/badge/API-NestJS%2010%20%2B%20Prisma%206-e0234e)](./docs/API_REFERENCE.md)
[![Frontend](https://img.shields.io/badge/Web-Next.js%2015%20%2B%20React%2019-000000)](./docs/FRONTEND_GUIDE.md)
[![AI](https://img.shields.io/badge/AI-FastAPI%20%2B%20YOLOv8%20%2B%20OCR-059669)](./docs/AI_AND_MOBILE.md)
[![Database](https://img.shields.io/badge/DB-PostgreSQL%2016%20%2B%20pgvector-336791)](./docs/DATABASE.md)
[![Mobile](https://img.shields.io/badge/Mobile-Expo%2052%20%2B%20React%20Native-4630eb)](./docs/AI_AND_MOBILE.md)

**OmniClaim** is an end-to-end enterprise insurance management platform covering **Policy Product Catalogs**, **Policy Application & Underwriting**, **Multi-Modal AI Damage Detection & Invoice Reconciliation**, **Actuarial Payout Calculation**, **Fraud & `pgvector` Similarity Scoring**, **Straight-Through Processing (STP)**, **Double-Entry GAAP Settlement Accounting**, **Real-Time Notifications**, and a **Runtime-Configurable Tri-Level RBAC & Dynamic Navigation System (College-ERP Standard)**.

---

## High-Level Architecture

```mermaid
flowchart LR
    Web["Next.js 15 Web Portal\n(apps/web :3000)"] -->|REST + SSE + JWT| Api["NestJS 10 Core API\n(apps/api :4000)"]
    Mobile["Expo 52 Mobile App\n(apps/mobile)"] -->|REST + Offline Queue| Api
    Api -->|Prisma ORM + pgvector| DB[("PostgreSQL 16 + pgvector\n(48 Models / 17 Enums)")]
    Api -->|RBAC Cache + Presence Leases| Redis[("Redis 7\n(In-Memory Fallback)")]
    Api -->|Async Job Dispatch| AI["FastAPI AI Service\n(apps/ai-service :8000)"]
    AI -->|HMAC-SHA256 Webhook| Api
    Api -->|Media Evidence| Storage["Cloudinary / S3"]
```

---

## Documentation Index

| Document | Scope |
| :--- | :--- |
| [OMNICLAIM_COMPLETE_DOCUMENTATION.md](./OMNICLAIM_COMPLETE_DOCUMENTATION.md) | **Single all-in-one master documentation file** containing the entire project reference |
| [OMNICLAIM_COMPLETE_PROJECT_REPORT.md](./OMNICLAIM_COMPLETE_PROJECT_REPORT.md) | Executive & technical master blueprint of the entire platform |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | System design, FSM state machines, actuarial/reconciliation/fraud/STP/ledger engines, error handling |
| [docs/DATABASE.md](./docs/DATABASE.md) | All 48 Prisma models, 17 enums, 12 migrations, `pgvector` schema, and idempotent seeders |
| [docs/RBAC_SPECIFICATION.md](./docs/RBAC_SPECIFICATION.md) | Tri-Level `Group -> Module -> Right` (`ModuleMaster`) RBAC architecture, 41 permissions, 6 roles, 27 menus |
| [docs/API_REFERENCE.md](./docs/API_REFERENCE.md) | Complete reference for all 123+ NestJS REST/SSE endpoints, `409 DEPENDENCY_EXISTS`, and AI endpoints |
| [docs/FRONTEND_GUIDE.md](./docs/FRONTEND_GUIDE.md) | Next.js 15 App Router (25 routes), store/auth hydration, `DataGrid`, modals, loaders, and claim components |
| [docs/AI_AND_MOBILE.md](./docs/AI_AND_MOBILE.md) | FastAPI perception engine (YOLOv8, PaddleOCR, embeddings, HMAC webhooks) & Expo React Native app |
| [docs/USER_GUIDE.md](./docs/USER_GUIDE.md) | Role-by-role operational workflows for all 6 personas |
| [docs/DEPLOYMENT_AND_TESTING.md](./docs/DEPLOYMENT_AND_TESTING.md) | Environment setup, Docker/Neon deployment, Windows/Linux runbooks, Jest (9 suites / 54 tests), troubleshooting |

---

## Repository Structure

```text
OmniClaim/
├── apps/
│   ├── api/                 # NestJS 10 Core API Gateway (19 domain modules, Swagger, Jest tests)
│   ├── web/                 # Next.js 15 App Router Web Portal (25 routes, TanStack DataGrid, Tailwind)
│   ├── ai-service/          # FastAPI Python AI Perception Engine (YOLOv8, OCR, Baseline Verifier)
│   └── mobile/              # Expo 52 / React Native claimant & field-capture app
├── packages/
│   ├── database/            # Prisma 6 schema (48 models, 17 enums), 12 migrations, TS & JSON seeders
│   └── shared-types/        # Shared TypeScript DTOs, enums, and domain constants
├── docs/                    # Modular technical & user documentation
├── docker-compose.yml       # Local PostgreSQL (pgvector), Redis 7, and LocalStack S3
├── turbo.json               # Turborepo task pipeline
└── package.json             # Root pnpm workspace scripts
```

---

## Quick Start

### Prerequisites

- **Node.js** `>= 20` (tested on Node 24)
- **pnpm** `9.15.4` (or via `npx --yes pnpm`)
- **PostgreSQL 16** with `pgvector` extension (local via `docker compose up -d` or cloud Neon PostgreSQL)
- *(Optional)* **Redis 7** (API automatically falls back to fast in-memory cache if Redis is unavailable)
- *(Optional)* **Python 3.11+** to run `apps/ai-service` locally

### 1. Install Dependencies & Configure Environment

```bash
pnpm install
```

Copy each template `.env.example` file and configure your credentials (never commit `.env` files):

- `.env.example` → `.env`
- `apps/api/.env.example` → `apps/api/.env`
- `apps/web/.env.local` → set `NEXT_PUBLIC_API_URL="http://localhost:4000"`
- `apps/ai-service/.env.example` → `apps/ai-service/.env`

### 2. Start Local Infrastructure (Optional if using Neon Cloud DB)

```bash
docker compose up -d
```

### 3. Generate Prisma Client, Deploy Migrations & Seed Database

```bash
pnpm --filter @omniclaim/database db:generate
pnpm --filter @omniclaim/database db:migrate:deploy
pnpm --filter @omniclaim/database build
pnpm --filter @omniclaim/database db:seed
```

To run the standalone College-ERP `ModuleMaster`, menu, and permission JSON seeders:

```bash
node packages/database/seeders/01-menus.seeder.js
node packages/database/seeders/02-permissions.seeder.js
node packages/database/seeders/03-module-master.seeder.js
```

### 4. Build & Run Applications

**Development (watch mode):**

```bash
pnpm dev
```

**Production build & start:**

```bash
pnpm --filter @omniclaim/database build
pnpm --filter @omniclaim/api build
pnpm --filter @omniclaim/web build

# Terminal 1 — NestJS API on http://localhost:4000 (Swagger at /api/docs)
pnpm --filter @omniclaim/api start:prod

# Terminal 2 — Next.js Web Portal on http://localhost:3000
pnpm --filter @omniclaim/web start
```

---

## Seeded Accounts & Roles

All seeded accounts share the initial development password **`AdminOmniClaim2026!`** (newly admin-created users receive the configurable default initial password `OmniClaim@123` with `mustChangePassword: true`).

| Full Name | Username | Email | Role (`slug`) | Scope |
| :--- | :--- | :--- | :--- | :--- |
| **Rajeshbhai Patel** | `superadmin` | `admin@omniclaim.internal` | Super Administrator (`SUPER_ADMIN`) | Unrestricted wildcard (`*`) access |
| **Hetvi Desai** | `sarah.jenkins` | `adjuster.senior@omniclaim.internal` | Senior Claims Adjuster (`CLAIMS_ADJUSTER`) | Claims approval, reconciliation overrides, underwriting |
| **Krunal Mehta** | `marcus.vance` | `fraud.siu@omniclaim.internal` | SIU Fraud Investigator (`SIU_INVESTIGATOR`) | Fraud scorecards, `pgvector` review, overrides, audit |
| **Nidhi Shah** | `david.sterling` | `finance.controller@omniclaim.internal` | Finance & Settlement Officer (`FINANCE_OFFICER`) | Settlements, double-entry GAAP ledger, exports |
| **Aarav Pandya** | `alex.rivera` | `policyholder.demo@omniclaim.internal` | Policyholder / Claimant (`POLICYHOLDER`) | Policy applications, own policies & claim intake |

*(A 6th role, **Junior Claims Adjuster** (`JUNIOR_ADJUSTER`), is also seeded for triage-level staff.)*

---

## Verification & Quality Status

- **Backend Unit Tests**: `pnpm --filter @omniclaim/api test` — **9/9 suites, 54/54 tests passing**.
- **TypeScript & Production Builds**: `@omniclaim/database`, `@omniclaim/api`, and `@omniclaim/web` (`25/25` routes) compile cleanly with zero errors.
- **Swagger OpenAPI Docs**: Live at `http://localhost:4000/api/docs` when the API is running.
