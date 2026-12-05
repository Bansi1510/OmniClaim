import { Sequelize, Transaction, Options } from 'sequelize';

export interface SequelizeConnectionConfig {
  databaseUrl?: string;
  logging?: boolean | ((sql: string) => void);
  maxPool?: number;
}

export function createSequelizeInstance(config: SequelizeConnectionConfig = {}): Sequelize {
  const url = config.databaseUrl || process.env.DATABASE_URL || '';
  if (!url) {
    throw new Error('DATABASE_URL is required to initialize Sequelize.');
  }

  const isNeonOrSsl = url.includes('neon.tech') || url.includes('sslmode=require') || process.env.NODE_ENV === 'production';

  const options: Options = {
    dialect: 'postgres',
    logging: config.logging ?? false,
    pool: {
      max: config.maxPool ?? Number(process.env.DB_POOL_MAX || 15),
      min: 1,
      acquire: 30000,
      idle: 10000,
    },
    define: {
      freezeTableName: true,
      timestamps: true,
    },
    dialectOptions: isNeonOrSsl
      ? {
          ssl: {
            require: true,
            rejectUnauthorized: false,
          },
        }
      : {},
  };

  return new Sequelize(url, options);
}

export async function verifySequelizeHealth(sequelize: Sequelize): Promise<{ ok: boolean; latencyMs: number }> {
  const start = Date.now();
  await sequelize.authenticate();
  return { ok: true, latencyMs: Date.now() - start };
}

export async function runSequelizeTransaction<T>(
  sequelize: Sequelize,
  fn: (t: Transaction) => Promise<T>,
  isolationLevel?: Transaction.ISOLATION_LEVELS,
): Promise<T> {
  return sequelize.transaction(
    isolationLevel ? { isolationLevel } : {},
    async (t) => fn(t),
  );
}
