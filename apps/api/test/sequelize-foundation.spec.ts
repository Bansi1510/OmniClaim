import { Sequelize, initAllSequelizeModels, SEQUELIZE_MODEL_COUNT } from '@omniclaim/database';

describe('Sequelize ORM Foundation (66 Models & Associations)', () => {
  it('initializes all 66 Sequelize models and core associations without circular errors', () => {
    const sequelize = new Sequelize('postgres://user:pass@localhost:5432/omniclaim', {
      dialect: 'postgres',
      logging: false,
    });
    const models = initAllSequelizeModels(sequelize);
    expect(SEQUELIZE_MODEL_COUNT).toBe(66);
    expect(Object.keys(models)).toHaveLength(66);
    expect(models.Policy.associations.claims).toBeDefined();
    expect(models.Claim.associations.policy).toBeDefined();
    expect(models.LedgerJournalEntry.associations.lines).toBeDefined();
    expect(models.WorkflowDefinition.associations.executions).toBeDefined();
    expect(models.ManagedDocument.associations.versions).toBeDefined();
    expect(models.FraudInvestigation.associations.notes).toBeDefined();
    expect(models.WebhookEndpoint.associations.deliveries).toBeDefined();
  });
});
