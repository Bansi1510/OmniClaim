# Sequelize Database Architecture (Target Design)

## 1. Connection & NestJS Integration
- **Driver:** `pg` + `sequelize` (`dialect: 'postgres'`).
- **Neon SSL / Pooling Configuration:** `dialectOptions: { ssl: { require: true, rejectUnauthorized: false } }`, `pool: { max: 15, min: 2, acquire: 30000, idle: 10000 }`.
- **Centralized Module:** `SequelizeDatabaseModule` (`@Global()`) providing `SequelizeService` with `OnModuleInit` (`sequelize.authenticate()`) and `OnModuleDestroy` (`sequelize.close()`).
- **Important Constraint:** Never use `sequelize.sync({ force: true })` or `sync({ alter: true })`. Existing tables, `ON DELETE RESTRICT` FKs, and PostgreSQL triggers remain untouched.

## 2. Data Type Mapping Rules
- `Prisma.Decimal(12,2)` → `DataTypes.DECIMAL(12, 2)` (paired with `decimal.js` in `ActuarialService` and `LedgerService`).
- `Json` → `DataTypes.JSONB`.
- `String @id @default(uuid())` → `DataTypes.UUID` + `DataTypes.UUIDV4`.
- `DateTime` → `DataTypes.DATE`.
- `Unsupported("vector(512)")` → Managed via `sequelize.query(..., { type: QueryTypes.SELECT })`.
