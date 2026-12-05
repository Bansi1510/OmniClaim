import { Module } from '@nestjs/common';
import { BackupController } from './backup.controller';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [AuditModule],
  controllers: [BackupController],
})
export class BackupModule {}
