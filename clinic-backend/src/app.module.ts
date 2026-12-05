import { Module } from '@nestjs/common';

import { AppController } from './app.controller';
import { AppService } from './app.service';

import { DatabaseModule } from './database/database.module';
import { AuthModule } from './auth/auth.module';
import { RbacModule } from './rbac/rbac.module';
import { ClinicModule } from './clinic/clinic.module';

@Module({
  imports: [DatabaseModule, AuthModule, RbacModule, ClinicModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
