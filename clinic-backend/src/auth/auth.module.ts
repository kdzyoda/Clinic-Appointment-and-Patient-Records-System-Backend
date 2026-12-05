import { Module } from '@nestjs/common';

import { JwtModule } from '@nestjs/jwt';

import { ThrottlerModule } from '@nestjs/throttler';

import { DatabaseModule } from '../database/database.module';

import { loadEnvironment, requireValue } from '../config/env.validation';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PasswordService } from './services/password.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

@Module({
  imports: [
    DatabaseModule,

    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 5,
      },
    ]),

    JwtModule.registerAsync({
      useFactory: () => {
        const env = loadEnvironment('runtime');

        const secret = requireValue(env, 'JWT_SECRET');

        if (!/^[a-f0-9]{128}$/.test(secret)) {
          throw new Error(
            'JWT_SECRET must contain 64 random bytes encoded as hexadecimal',
          );
        }

        return {
          secret,

          signOptions: {
            algorithm: 'HS256',
            expiresIn: 900,
            issuer: 'cliniq-backend',
            audience: 'cliniq-client',
          },

          verifyOptions: {
            algorithms: ['HS256'],
            issuer: 'cliniq-backend',
            audience: 'cliniq-client',
            maxAge: 900,
          },
        };
      },
    }),
  ],

  controllers: [AuthController],

  providers: [AuthService, PasswordService, JwtAuthGuard],

  exports: [AuthService, JwtAuthGuard],
})
export class AuthModule {}
