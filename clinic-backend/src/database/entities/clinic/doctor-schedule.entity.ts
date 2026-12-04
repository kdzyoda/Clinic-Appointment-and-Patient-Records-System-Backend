import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Check,
  Index,
  Exclusion,
} from 'typeorm';

import { Doctor } from './doctor.entity';

@Entity({
  schema: 'clinic',
  name: 'doctor_schedules',
})
@Index('ix_doctor_schedules_doctor_day', ['doctorId', 'dayOfWeek'])
@Check('ck_doctor_schedules_day', '"day_of_week" BETWEEN 1 AND 7')
@Check('ck_doctor_schedules_time_range', '"start_time" < "end_time"')
@Exclusion(
  'ex_doctor_schedules_no_overlap',
  `USING gist (
    "doctor_id" clinic.gist_int4_ops WITH =,
    "day_of_week" clinic.gist_int2_ops WITH =,
    pg_catalog.numrange(
      EXTRACT(EPOCH FROM "start_time"),
      EXTRACT(EPOCH FROM "end_time"),
      '[)'
    ) WITH &&
  )
  WHERE ("is_available" = true)`,
)
export class DoctorSchedule {
  @PrimaryGeneratedColumn('identity', {
    name: 'schedule_id',
    type: 'integer',
    generatedIdentity: 'ALWAYS',
  })
  scheduleId!: number;

  @Column({
    name: 'doctor_id',
    type: 'integer',
  })
  doctorId!: number;

  @ManyToOne(() => Doctor, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'doctor_id',
    referencedColumnName: 'doctorId',
  })
  doctor!: Doctor;

  @Column({
    name: 'day_of_week',
    type: 'smallint',
  })
  dayOfWeek!: number;

  @Column({
    name: 'start_time',
    type: 'time',
  })
  startTime!: string;

  @Column({
    name: 'end_time',
    type: 'time',
  })
  endTime!: string;

  @Column({
    name: 'is_available',
    type: 'boolean',
    default: true,
  })
  isAvailable!: boolean;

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
