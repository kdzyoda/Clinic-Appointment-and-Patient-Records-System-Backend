import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';

@Entity({
  schema: 'audit',
  name: 'appointment_status_history',
  synchronize: false,
})
export class AppointmentStatusHistoryEntity {
  @PrimaryGeneratedColumn('identity', {
    type: 'bigint',
    name: 'history_id',
    generatedIdentity: 'ALWAYS',
  })
  historyId!: string;

  @Column({
    type: 'integer',
    name: 'appointment_id',
  })
  appointmentId!: number;

  @Column({
    type: 'smallint',
    name: 'previous_status_id',
    nullable: true,
  })
  previousStatusId!: number | null;

  @Column({
    type: 'smallint',
    name: 'new_status_id',
  })
  newStatusId!: number;

  @Column({
    type: 'integer',
    name: 'actor_user_id',
  })
  actorUserId!: number;

  @Column({
    type: 'timestamptz',
    name: 'changed_at',
    default: () => 'clock_timestamp()',
  })
  changedAt!: Date;
}
