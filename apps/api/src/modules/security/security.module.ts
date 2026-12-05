import { Module } from '@nestjs/common';
import { SecurityController } from './security.controller';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [AuditModule],
  controllers: [SecurityController],
})
export class SecurityModule {}
