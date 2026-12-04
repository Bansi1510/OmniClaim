# OmniClaim Deployment, Operations & Testing Runbook

---

## 1. Environment Variable Reference

> **Security Policy:** Never commit `.env` or `.env.local` files containing real credentials. Copy each `.env.example` template and fill in your values locally or in your secret manager.

### Root & Database (`.env` / `packages/database/.env`)
| Variable | Description | Example Placeholder |
| :--- | :--- | :--- |
| `DATABASE_URL` | PostgreSQL 16 + `pgvector` connection string | `postgresql://<user>:<pass>@<host>:5432/omniclaim?schema=public` |

### Core API (`apps/api/.env`)
| Variable | Description | Default / Placeholder |
| :--- | :--- | :--- |
| `PORT` | HTTP listen port | `4000` |
| `NODE_ENV` | Runtime environment | `development` / `production` |
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://...` |
| `AUTO_SEED_ON_BOOT` | Run idempotent startup seeder when core tables are empty | `true` |
| `REDIS_HOST` | Redis host (falls back to in-memory cache if offline) | `localhost` |
| `REDIS_PORT` | Redis port | `6379` |
| `JWT_SECRET` | HS256 signing secret for access tokens | `<long-random-secret>` |
| `SUPER_MASTER_PASSWORD` | Initial fallback Super Master Password (rotatable in DB) | `<strong-master-password>` |
| `DEFAULT_USER_PASSWORD` | Initial password for newly admin-created users | `OmniClaim@123` |
| `AI_SERVICE_URL` | FastAPI perception engine URL | `http://localhost:8000` |
| `AI_WEBHOOK_SECRET` | Shared HMAC-SHA256 secret matching FastAPI `HMAC_SECRET` | `<shared-hmac-secret>` |
| `CLOUDINARY_CLOUD_NAME` / `API_KEY` / `API_SECRET` | Optional media storage integration | `<cloudinary-creds>` |

### Web Portal (`apps/web/.env.local`)
| Variable | Description | Default |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_API_URL` | NestJS Core API base URL | `http://localhost:4000` |

### AI Microservice (`apps/ai-service/.env`)
| Variable | Description | Default / Placeholder |
| :--- | :--- | :--- |
| `PORT` | FastAPI listen port | `8000` |
| `HMAC_SECRET` | Shared HMAC-SHA256 webhook signing secret | `<shared-hmac-secret>` |
| `NESTJS_WEBHOOK_URL` | Callback URL in NestJS | `http://localhost:4000/api/v1/webhooks/ai-completion` |
| `YOLO_MODEL_PATH` | YOLOv8 model weights path | `models/yolov8_car_damage.pt` |

---

## 2. Infrastructure & Database Setup

### Option A: Local Docker Compose (`docker-compose.yml`)
Starts PostgreSQL 16 + `pgvector` (`:5432`), Redis 7 (`:6379`), and LocalStack S3 (`:4566`):

```bash
docker compose up -d
```

### Option B: Cloud Neon PostgreSQL
Set `DATABASE_URL` with `?sslmode=require` in `.env` and `apps/api/.env`. *(Note: Serverless Neon instances may take a few seconds on cold start; re-run migrate/seed if a first-attempt `P1001` or `P1002` timeout occurs.)*

### Schema Generation, Forward-Only Migration & Seeding

```bash
pnpm --filter @omniclaim/database db:generate
pnpm --filter @omniclaim/database db:migrate:deploy
pnpm --filter @omniclaim/database db:migrate:status
pnpm --filter @omniclaim/database build
pnpm --filter @omniclaim/database db:seed

# Optional modular seeders (idempotent)
node packages/database/seeders/01-menus.seeder.js
node packages/database/seeders/03-module-master.seeder.js
```

---

## 3. Production Build & Startup Runbook

```bash
# 1. Build packages & applications in dependency order
pnpm --filter @omniclaim/database build
pnpm --filter @omniclaim/api build
pnpm --filter @omniclaim/web build

# 2. Start NestJS API (http://localhost:4000, Swagger /api/docs)
pnpm --filter @omniclaim/api start:prod

# 3. Start Next.js Web Portal (http://localhost:3000)
pnpm --filter @omniclaim/web start
```

### Windows PowerShell: Resolving `EADDRINUSE` on Ports `3000` / `4000`

If a lingering Node process is still bound to port `3000` or `4000`:

```powershell
Get-NetTCPConnection -LocalPort 3000,4000 -ErrorAction SilentlyContinue |
  Select-Object -ExpandProperty OwningProcess -Unique |
  ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }
```

*(Also stop running API processes before running `prisma generate` on Windows so the Prisma query engine `.dll.node` file is not locked.)*

---

## 4. Automated Test Suite

### Backend Jest Suite (`pnpm --filter @omniclaim/api test`)
All **9 suites (54 tests)** pass:

| Test File | Coverage |
| :--- | :--- |
| `test/actuarial.spec.ts` | `decimal.js` depreciation brackets, deductibles, and coverage cap math |
| `test/audit-logging.spec.ts` | Global activity audit interceptor & query telemetry |
| `test/database-migration-seed.spec.ts` | UTF-8 migration SQL validation (no BOM, `pgvector`, tables/enums) & idempotent full-schema seeding (`ModuleMaster` + 30 models) |
| `test/evidence-capture.spec.ts` | Live camera evidence intake, metadata validation, and authorized file retrieval |
| `test/fsm-concurrency.spec.ts` | Allowed claim FSM transitions & `409 Conflict` optimistic concurrency checks |
| `test/ledger.spec.ts` | Balanced double-entry GAAP posting & idempotent settlement replay protection |
| `test/policy-application.spec.ts` | Policy catalog, underwriting decisions, decimal quoting, idempotent payment & policy issuance |
| `test/scenarios.spec.ts` | End-to-end multi-stage claim reconciliation, actuarial, fraud & settlement scenarios |
| `test/super-admin-auth.spec.ts` | PBKDF2 auth, Super Master Password login/rotation, HS256 JWT, `DynamicPermissionsGuard` enforcement & denials |

### AI Service Test Suite
```bash
cd apps/ai-service
pytest
```

### Type Check & Lint
```bash
pnpm --filter @omniclaim/database lint
pnpm --filter @omniclaim/api lint
pnpm --filter @omniclaim/web build
```

---

## 5. Troubleshooting Quick Reference

| Symptom | Root Cause | Resolution |
| :--- | :--- | :--- |
| **Amber dot** in navbar & empty tables (`0–0 of 0`) | NestJS API (`:4000`) stopped or browser JWT expired | Verify `http://localhost:4000/api/docs` is reachable; refresh browser to auto-redirect to `/login` and sign in again |
| `EADDRINUSE: address already in use :::4000` | Previous API server instance still running | Clear port `4000` with the PowerShell command in §3 before starting |
| `HTTP 409 DEPENDENCY_EXISTS` on delete | Parent entity still has linked child records | Follow the `Manage <Child Records>` link inside the confirmation modal to delete/reassign children first |
| `Redis unavailable at localhost:6379` warning | Local Redis container not running | Safe in development — `RedisService` automatically uses its built-in in-memory fallback cache |
| Neon DB `P1001` / `P1002` timeout on first run | Neon serverless compute waking from suspend | Retry the command once compute wakes up (~5–10s) |
