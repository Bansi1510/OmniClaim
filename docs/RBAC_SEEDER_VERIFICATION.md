# RBAC Incremental Seeder Verification

- **Seeder File:** `packages/database/seeders/05-enterprise-modules.seeder.js`
- **Runner:** `pnpm --filter @omniclaim/database seeder:incremental` (`packages/database/seeders/run-incremental.js`)
- **Contents:** 15 enterprise permissions (`analytics:read`, `analytics:export`, `workflows:manage`, `workflows:approve`, `communications:manage`, `documents:read`, `documents:verify`, `fraud:investigate`, `security:sessions_read`, `security:sessions_revoke`, `backups:manage`, `integrations:manage`, `governance:manage`, `observability:read`, `imports:manage`), 13 sidebar menus, 5 multilingual `NotificationTemplate`s (`en`/`gu`/`hi`), 4 `FeatureFlag`s, and 1 `WorkflowDefinition`.
- **Execution Status:** **Blocked** on this host due to offline DNS (`ep-lucky-block-bdd6zwn5-pooler.c-8.us-east-2.aws.neon.tech:5432` unreachable).
- **Command to Run Once Online:** `pnpm --filter @omniclaim/database seeder:incremental`
