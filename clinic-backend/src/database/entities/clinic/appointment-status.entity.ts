import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  Check,
} from 'typeorm';

export enum AppointmentStatusCode {
  SCHEDULED = 'scheduled',
  CHECKED_IN = 'checked_in',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  NO_SHOW = 'no_show',
}

export enum AppointmentStatusId {
  SCHEDULED = 1,
  CHECKED_IN = 2,
  IN_PROGRESS = 3,
  COMPLETED = 4,
  CANCELLED = 5,
  NO_SHOW = 6,
}

@Entity({
  schema: 'clinic',
  name: 'appointment_statuses',
})
@Check(
  'ck_appointment_statuses_fixed_mapping',
  `(
    ("status_id" = 1 AND "code" = 'scheduled')
    OR ("status_id" = 2 AND "code" = 'checked_in')
    OR ("status_id" = 3 AND "code" = 'in_progress')
    OR ("status_id" = 4 AND "code" = 'completed')
    OR ("status_id" = 5 AND "code" = 'cancelled')
    OR ("status_id" = 6 AND "code" = 'no_show')
  )`,
)
@Check('ck_appointment_statuses_name_not_blank', 'length(btrim("name")) > 0')
export class AppointmentStatus {
  @PrimaryColumn({
    name: 'status_id',
    type: 'smallint',
  })
  statusId!: number;

  @Column({
    name: 'code',
    type: 'varchar',
    length: 30,
    unique: true,
  })
  code!: AppointmentStatusCode;

  @Column({
    name: 'name',
    type: 'varchar',
    length: 50,
  })
  name!: string;

  @Column({
    name: 'description',
    type: 'text',
    nullable: true,
  })
  description!: string | null;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamptz',
    default: () => 'CURRENT_TIMESTAMP',
  })
  createdAt!: Date;
}
