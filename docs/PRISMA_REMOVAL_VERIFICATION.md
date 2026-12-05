# Prisma Removal Verification Checklist

**Current Status:** **PENDING (Prisma NOT yet removed)**

Prisma runtime dependencies (`@prisma/client`, `PrismaService`, `PrismaModule`) remain active until all staged gates below are completed and verified against live PostgreSQL:

- [x] **Stage 1:** Complete Prisma footprint audit (`66` models, `18` enums, `17` migrations, `86` imports, `384` call sites).
- [ ] **Stage 2–3:** Implement all 66 Sequelize models and `registerAssociations()` in `packages/database`.
- [ ] **Stage 4:** Establish `SequelizeMeta` baseline without altering existing PostgreSQL tables or triggers.
- [ ] **Stage 5–6:** Migrate all 28 NestJS modules, 384 query call sites, and seeders (`seeders/*.seeder.js`).
- [ ] **Stage 7–8:** Pass all 13 API Jest suites (`81+` tests) and live E2E verification against Neon PostgreSQL.
- [ ] **Stage 9:** Remove `@prisma/client`, `PrismaService`, and `PrismaModule` from runtime `package.json` and `AppModule`.
