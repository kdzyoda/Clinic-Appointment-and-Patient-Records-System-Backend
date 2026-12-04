import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
  Check,
} from 'typeorm';

import { User } from '../iam/user.entity';
import { Patient } from './patient.entity';
import { Doctor } from './doctor.entity';
import {
  AppointmentStatus,
  AppointmentStatusId,
} from './appointment-status.entity';

@Entity({
  schema: 'clinic',
  name: 'appointments',
})
@Unique('uq_appointments_id_doctor', ['appointmentId', 'doctorId'])
@Index('uq_appointments_doctor_slot', ['doctorId', 'scheduledAt'], {
  unique: true,
  where: '"status_id" <> 5',
})
@Index('uq_appointments_patient_slot', ['patientId', 'scheduledAt'], {
  unique: true,
  where: '"status_id" <> 5',
})
@Index('ix_appointments_patient', ['patientId'])
@Index('ix_appointments_doctor', ['doctorId'])
@Index('ix_appointments_status', ['statusId'])
@Index('ix_appointments_created_by', ['createdBy'])
@Index('ix_appointments_scheduled_at', ['scheduledAt'])
@Check(
  'ck_appointments_slot_alignment',
  `(
    isfinite("scheduled_at")
    AND EXTRACT(
      MINUTE FROM ("scheduled_at" AT TIME ZONE 'Asia/Manila')
    ) IN (0, 30)
    AND EXTRACT(
      SECOND FROM ("scheduled_at" AT TIME ZONE 'Asia/Manila')
    ) = 0
  )`,
)
export class Appointment {
  @PrimaryGeneratedColumn('identity', {
    name: 'appointment_id',
    type: 'integer',
    generatedIdentity: 'ALWAYS',
  })
  appointmentId!: number;

  @Column({
    name: 'patient_id',
    type: 'integer',
  })
  patientId!: number;

  @ManyToOne(() => Patient, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'patient_id',
    referencedColumnName: 'patientId',
  })
  patient!: Patient;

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
    name: 'status_id',
    type: 'smallint',
    default: AppointmentStatusId.SCHEDULED,
  })
  statusId!: number;

  @ManyToOne(() => AppointmentStatus, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'status_id',
    referencedColumnName: 'statusId',
  })
  status!: AppointmentStatus;

  @Column({
    name: 'created_by',
    type: 'integer',
  })
  createdBy!: number;

  @ManyToOne(() => User, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'created_by',
    referencedColumnName: 'userId',
  })
  creator!: User;

  @Column({
    name: 'scheduled_at',
    type: 'timestamptz',
  })
  scheduledAt!: Date;

  // Store only encrypted payloads.
  @Column({
    name: 'reason',
    type: 'text',
    nullable: true,
    select: false,
  })
  reason!: string | null;

  // Store only encrypted payloads.
  @Column({
    name: 'notes',
    type: 'text',
    nullable: true,
    select: false,
  })
  notes!: string | null;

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
