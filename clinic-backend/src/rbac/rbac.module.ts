import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { RolesGuard } from '../auth/guards/roles.guard';

import { RbacController } from './rbac.controller';

@Module({
  imports: [AuthModule],
  controllers: [RbacController],
  providers: [RolesGuard],
})
export class RbacModule {}
