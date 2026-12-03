import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  Index,
  Check,
} from 'typeorm';

import { User } from './user.entity';

@Entity({
  schema: 'iam',
  name: 'refresh_sessions',
})
@Index('ix_refresh_sessions_user', ['userId'])
@Index('ix_refresh_sessions_family', ['sessionFamilyId'])
@Check('ck_refresh_session_expiry', '"expires_at" <= "family_expires_at"')
export class RefreshSession {
  @PrimaryGeneratedColumn('uuid', {
    name: 'session_id',
  })
  sessionId!: string;

  @Column({
    name: 'session_family_id',
    type: 'uuid',
  })
  sessionFamilyId!: string;

  @Column({
    name: 'user_id',
    type: 'integer',
  })
  userId!: number;

  @ManyToOne(() => User, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'user_id',
    referencedColumnName: 'userId',
  })
  user!: User;

  @Column({
    name: 'refresh_token_hash',
    type: 'varchar',
    length: 255,
    unique: true,
    select: false,
  })
  refreshTokenHash!: string;

  @Column({
    name: 'ip_address',
    type: 'inet',
    nullable: true,
  })
  ipAddress!: string | null;

  @Column({
    name: 'user_agent',
    type: 'text',
    nullable: true,
  })
  userAgent!: string | null;

  @Column({
    name: 'expires_at',
    type: 'timestamptz',
  })
  expiresAt!: Date;

  @Column({
    name: 'family_expires_at',
    type: 'timestamptz',
  })
  familyExpiresAt!: Date;

  @Column({
    name: 'mfa_verified_at',
    type: 'timestamptz',
    nullable: true,
  })
  mfaVerifiedAt!: Date | null;

  @Column({
    name: 'last_used_at',
    type: 'timestamptz',
    nullable: true,
  })
  lastUsedAt!: Date | null;

  @Column({
    name: 'revoked_at',
    type: 'timestamptz',
    nullable: true,
  })
  revokedAt!: Date | null;

  @Column({
    name: 'revocation_reason',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  revocationReason!: string | null;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamptz',
    default: () => 'CURRENT_TIMESTAMP',
  })
  createdAt!: Date;
}
