import { Module } from '@nestjs/common';
import { FraudEngineService } from './fraud.service';
import { FraudInvestigationsController } from './fraud-investigations.controller';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [AuditModule],
  controllers: [FraudInvestigationsController],
  providers: [FraudEngineService],
  exports: [FraudEngineService],
})
export class FraudEngineModule {}
