import {
  Injectable,
  UnauthorizedException,
  OnModuleInit,
} from '@nestjs/common';

import { JwtService } from '@nestjs/jwt';
import { randomBytes } from 'node:crypto';

import { AuthDatabaseService } from '../database/services/auth-database.service';
import { AuditWriterDatabaseService } from '../database/services/audit-writer-database.service';
import { Logger } from '@nestjs/common';

import { PasswordService } from './services/password.service';
import { LoginDto } from './dto/login.dto';

import { AccessTokenPayload, AuthenticatedUser, StaffRole } from './auth.types';

interface StaffRecord {
  user_id: number;
  email: string;
  first_name: string;
  last_name: string;
  password_hash: string;
  is_active: boolean;
  role: StaffRole;
}

interface StaffProfileRecord {
  user_id: number;
  email: string;
  first_name: string;
  last_name: string;
  is_active: boolean;
  role: StaffRole;
}

@Injectable()
export class AuthService implements OnModuleInit {
  private dummyPasswordHash = '';

  constructor(
    private readonly database: AuthDatabaseService,
    private readonly passwords: PasswordService,
    private readonly jwt: JwtService,
    private readonly auditWriter: AuditWriterDatabaseService,
  ) {}

  async onModuleInit(): Promise<void> {
    this.dummyPasswordHash = await this.passwords.hash(
      randomBytes(32).toString('hex'),
    );
  }

  private isValidRole(role: unknown): role is StaffRole {
    return role === 'admin' || role === 'doctor' || role === 'receptionist';
  }

  private toProfile(staff: StaffProfileRecord): AuthenticatedUser {
    return {
      userId: staff.user_id,
      email: staff.email,
      firstName: staff.first_name,
      lastName: staff.last_name,
      role: staff.role,
    };
  }

  private readonly auditLogger = new Logger(AuthService.name);

  private async recordAuthenticationEvent(
    actorId: number | null,
    event: 'auth.login.succeeded' | 'auth.login.failed',
  ): Promise<void> {
    try {
      const rows = await this.auditWriter
        .getConnection()
        .query<{ audit_id: string }[]>(
          `
          SELECT clinic_api.record_auth_event(
            $1::integer,
            $2::text
          ) AS audit_id
          `,
          [actorId, event],
        );

      if (
        rows.length !== 1 ||
        typeof rows[0]?.audit_id !== 'string' ||
        !/^[1-9][0-9]*$/.test(rows[0].audit_id)
      ) {
        throw new Error('Invalid audit recording response');
      }
    } catch {
      this.auditLogger.error('Authentication audit event recording failed');
    }
  }

  async login(dto: LoginDto) {
    const connection = this.database.getConnection();

    const records = await connection.query<StaffRecord[]>(
      `
        SELECT
          u.user_id,
          u.email,
          u.first_name,
          u.last_name,
          u.password_hash,
          u.is_active,
          r.name AS role
        FROM iam.users AS u
        JOIN iam.roles AS r
          ON r.role_id = u.role_id
        WHERE u.email = $1
        LIMIT 1
        `,
      [dto.email],
    );

    const staff = records[0];

    const passwordHash = staff?.password_hash ?? this.dummyPasswordHash;

    const validPassword = await this.passwords.verify(
      passwordHash,
      dto.password,
    );

    if (
      !staff ||
      !validPassword ||
      !staff.is_active ||
      !this.isValidRole(staff.role)
    ) {
      await this.recordAuthenticationEvent(null, 'auth.login.failed');

      throw new UnauthorizedException('Invalid email or password');
    }

    const updated = await connection.query<StaffProfileRecord[]>(
      `
        WITH updated_user AS (
          UPDATE iam.users
          SET
            last_login_at = now(),
            updated_at = now()
          WHERE user_id = $1
            AND is_active = true
            AND password_hash = $2
          RETURNING
            user_id,
            role_id,
            email,
            first_name,
            last_name,
            is_active
        )
        SELECT
          u.user_id,
          u.email,
          u.first_name,
          u.last_name,
          u.is_active,
          r.name AS role
        FROM updated_user AS u
        JOIN iam.roles AS r
          ON r.role_id = u.role_id
        `,
      [staff.user_id, staff.password_hash],
    );

    const currentStaff = updated[0];

    if (
      !currentStaff ||
      !currentStaff.is_active ||
      !this.isValidRole(currentStaff.role)
    ) {
      await this.recordAuthenticationEvent(null, 'auth.login.failed');

      throw new UnauthorizedException('Invalid email or password');
    }

    const payload: AccessTokenPayload = {
      sub: currentStaff.user_id,
      role: currentStaff.role,
      type: 'access',
    };

    const accessToken = await this.jwt.signAsync(payload);

    await this.recordAuthenticationEvent(
      currentStaff.user_id,
      'auth.login.succeeded',
    );

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: 900,
      user: this.toProfile(currentStaff),
    };
  }

  async validateAccessToken(token: string): Promise<AuthenticatedUser> {
    let payload: AccessTokenPayload;

    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }

    if (
      !payload ||
      !Number.isSafeInteger(payload.sub) ||
      payload.sub <= 0 ||
      payload.type !== 'access' ||
      !this.isValidRole(payload.role)
    ) {
      throw new UnauthorizedException('Invalid access token');
    }

    const records = await this.database
      .getConnection()
      .query<StaffProfileRecord[]>(
        `
          SELECT
            u.user_id,
            u.email,
            u.first_name,
            u.last_name,
            u.is_active,
            r.name AS role
          FROM iam.users AS u
          JOIN iam.roles AS r
            ON r.role_id = u.role_id
          WHERE u.user_id = $1
          LIMIT 1
          `,
        [payload.sub],
      );

    const staff = records[0];

    if (
      !staff ||
      !staff.is_active ||
      !this.isValidRole(staff.role) ||
      staff.role !== payload.role
    ) {
      throw new UnauthorizedException('Invalid or inactive account');
    }

    return this.toProfile(staff);
  }
}
