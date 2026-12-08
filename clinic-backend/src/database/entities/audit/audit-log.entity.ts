import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';

@Entity({
  schema: 'audit',
  name: 'audit_logs',
  synchronize: false,
})
export class AuditLogEntity {
  @PrimaryGeneratedColumn('identity', {
    type: 'bigint',
    name: 'audit_log_id',
    generatedIdentity: 'ALWAYS',
  })
  auditLogId!: string;

  @Column({
    type: 'integer',
    name: 'actor_user_id',
    nullable: true,
  })
  actorUserId!: number | null;

  @Column({
    type: 'varchar',
    length: 80,
    name: 'event_type',
  })
  eventType!: string;

  @Column({
    type: 'varchar',
    length: 20,
  })
  outcome!: string;

  @Column({
    type: 'varchar',
    length: 40,
    name: 'resource_type',
    nullable: true,
  })
  resourceType!: string | null;

  @Column({
    type: 'varchar',
    length: 64,
    name: 'resource_id',
    nullable: true,
  })
  resourceId!: string | null;

  @Column({
    type: 'timestamptz',
    name: 'occurred_at',
    default: () => 'clock_timestamp()',
  })
  occurredAt!: Date;
}
