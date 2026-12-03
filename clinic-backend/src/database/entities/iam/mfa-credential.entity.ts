import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

import { User } from './user.entity';

@Entity({
  schema: 'iam',
  name: 'mfa_credentials',
})
export class MfaCredential {
  @PrimaryGeneratedColumn('identity', {
    name: 'mfa_id',
    type: 'integer',
    generatedIdentity: 'ALWAYS',
  })
  mfaId!: number;

  @Column({
    name: 'user_id',
    type: 'integer',
  })
  userId!: number;

  @OneToOne(() => User, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'user_id',
    referencedColumnName: 'userId',
  })
  user!: User;

  @Column({
    name: 'secret_encrypted',
    type: 'text',
    select: false,
  })
  secretEncrypted!: string;

  @Column({
    name: 'recovery_code_hashes',
    type: 'jsonb',
    default: [],
    select: false,
  })
  recoveryCodeHashes!: string[];

  @Column({
    name: 'last_used_time_step',
    type: 'bigint',
    nullable: true,
  })
  lastUsedTimeStep!: string | null;

  @Column({
    name: 'is_enabled',
    type: 'boolean',
    default: false,
  })
  isEnabled!: boolean;

  @Column({
    name: 'verified_at',
    type: 'timestamptz',
    nullable: true,
  })
  verifiedAt!: Date | null;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamptz',
    default: () => 'CURRENT_TIMESTAMP',
  })
  createdAt!: Date;

  @UpdateDateColumn({
    name: 'updated_at',
    type: 'timestamptz',
    default: () => 'CURRENT_TIMESTAMP',
  })
  updatedAt!: Date;
}
