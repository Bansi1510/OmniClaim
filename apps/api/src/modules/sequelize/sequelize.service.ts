import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import {
  Sequelize,
  Transaction,
  createSequelizeInstance,
  initAllSequelizeModels,
  runSequelizeTransaction,
  verifySequelizeHealth,
  type SequelizeModelMap,
} from '@omniclaim/database';

@Injectable()
export class SequelizeService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SequelizeService.name);
  public readonly sequelize: Sequelize;
  public readonly models: SequelizeModelMap;

  constructor() {
    this.sequelize = createSequelizeInstance();
    this.models = initAllSequelizeModels(this.sequelize);
  }

  async onModuleInit() {
    if (process.env.NODE_ENV === 'test' || !process.env.DATABASE_URL) {
      return;
    }
    try {
      const health = await verifySequelizeHealth(this.sequelize);
      this.logger.log(`Sequelize PostgreSQL pool ready (${Object.keys(this.models).length} models, ${health.latencyMs}ms).`);
    } catch (err) {
      this.logger.warn(`Sequelize startup authenticate skipped/unreachable: ${(err as Error).message}`);
    }
  }

  async onModuleDestroy() {
    await this.sequelize.close();
  }

  async healthCheck() {
    return verifySequelizeHealth(this.sequelize);
  }

  async transaction<T>(fn: (t: Transaction) => Promise<T>): Promise<T> {
    return runSequelizeTransaction(this.sequelize, fn);
  }
}
