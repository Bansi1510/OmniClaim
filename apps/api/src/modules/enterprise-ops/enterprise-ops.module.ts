import { Module } from '@nestjs/common';
import { EnterpriseOpsService } from './enterprise-ops.service';
import { EnterpriseOpsController } from './enterprise-ops.controller';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [AuditModule],
  providers: [EnterpriseOpsService],
  controllers: [EnterpriseOpsController],
  exports: [EnterpriseOpsService],
})
export class EnterpriseOpsModule {}
