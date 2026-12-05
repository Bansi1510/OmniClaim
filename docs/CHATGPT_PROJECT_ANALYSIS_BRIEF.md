# OmniClaim Enterprise — Complete Project Brief (For ChatGPT)

## 1. Tech Stack & Ports
- **Monorepo:** Turborepo 2.11 + pnpm 9.15 (`apps/api`, `apps/web`, `apps/ai-service`, `apps/mobile`, `packages/database`, `packages/shared-types`)
- **Web (`apps/web`):** Next.js 15.1.6 + React 19 + Tailwind CSS + **DevExtreme DataGrid (`26.1.7`)** on port **`2211`** (**39** Next.js build entries, **6** white-surface themes: `Default`, `Royal Azure`, `Ocean Breeze`, `Royal Amethyst`, `Emerald Grove`, `Sunset Amber`)
- **API (`apps/api`):** NestJS 10 + Express + Swagger (`/api/docs`) on port **`4000`** (**28** modules, **21** controllers, **183+** route handlers)
- **Database (`packages/database`):** PostgreSQL 18 (Neon) + `pgvector` + Prisma 6.19 (**66** models, **18** enums, **17** forward-only migrations; latest: `20261204190000_enterprise_feature_expansion`) + incremental `seeders/*.seeder.js` runner
- **Cache:** Redis 7 (fail-closed in production when `REDIS_REQUIRED=true`; explicit dev in-memory fallback)
- **AI Service (`apps/ai-service`):** Python FastAPI + YOLOv8 + PaddleOCR + CLIP on port **`8000`**
- **Mobile (`apps/mobile`):** Expo 52 + React Native 0.76 with persistent `OfflineQueueService` (`AsyncStorage` / `localStorage` adapter, idempotency deduplication, exponential backoff)

## 2. Implemented Core & Enterprise Modules
- **Auth & RBAC:** PBKDF2-SHA512, 15m JWT + `HttpOnly` refresh cookie rotation, `tokenVersion` revocation, `RateLimitGuard`, Super Admin Master Password + rotation, Tri-Level RBAC (`Group → Module → Right`), `Settings → Theme Setup` & `Settings → Change Password`.
- **Insurance & Finance:** Policy catalog, applications, underwriting, quotes, issuance, immutable `PolicyVersion` snapshots, Claims FSM + OCC, `StorageModule` (S3/R2/MinIO + magic-byte & malware scan), persistent `AiJobsModule` (`DEAD_LETTER` + reaper), double-entry GAAP ledger (immutable `POSTED`/`VOIDED` journals, contra reversals), SHA-256 hash-chained audit logs.
- **Enterprise Expansion Modules:** Analytics & Export (`/analytics`), Workflow Engine (`/workflows`), Communication Center (`/communications` with `en`/`gu`/`hi` templates), Document Vault (`/documents`), Fraud Investigations (`/fraud-investigations`), Security & Sessions (`/security`), API Keys & SSRF-safe Webhooks (`/integrations`), Feature Flags & Config History (`/feature-flags`), Observability (`/observability`), Bulk Imports (`/imports`), and Backups & DR (`/backups`).

## 3. Verified Status & Remaining Blockers
- **API Jest (`pnpm --filter @omniclaim/api test`):** **13/13 suites, 81/81 tests passing**.
- **Builds:** `pnpm --filter @omniclaim/api build` (`0` errors) and `pnpm --filter @omniclaim/web build` (**39/39** routes, `0` errors).
- **Pending / Blocked:**
  1. Run `pnpm --filter @omniclaim/database seeder:incremental` (`05-enterprise-modules.seeder.js`) once Neon DNS/internet connectivity is restored.
  2. Install `apps/ai-service/requirements.txt` in Python CI/container (`py -m pytest` currently fails 1/2 due to missing `numpy`).
  3. Prisma → Sequelize ORM runtime cutover: Stage 1 audit completed (`docs/PRISMA_TO_SEQUELIZE_MIGRATION_AUDIT.md`, **86** imports / **384** call sites); Stages 2–10 pending.
  4. Production infra: Managed Redis 7+, S3/R2 credentials, and Neon PITR restore drill.
