# Sequelize Migrations Strategy

## 1. Zero-Data-Loss Baseline
- Existing database schemas are already managed by **17** forward-only Prisma migrations (`20261126000000_init_omniclaim_enterprise` through `20261204190000_enterprise_feature_expansion`).
- Do **not** drop tables or regenerate baseline DDL against existing Neon data.
- Seed `SequelizeMeta` with `00000000000000-baseline-from-prisma.js` (no-op baseline marker) so subsequent schema changes run strictly as forward-only `queryInterface` migrations.
- Retain `packages/database/prisma/migrations/` permanently as historical audit documentation.
