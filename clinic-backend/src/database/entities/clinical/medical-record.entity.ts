import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  Index,
  Unique,
  Check,
} from 'typeorm';

import { Appointment } from '../clinic/appointment.entity';
import { Doctor } from '../clinic/doctor.entity';

@Entity({
  schema: 'clinical',
  name: 'medical_records',
})
@Unique('uq_medical_records_appointment', ['appointmentId'])
@Index('ix_medical_records_author', ['authorDoctorId'])
@Check(
  'ck_medical_records_finalized_not_deleted',
  '"finalized_at" IS NULL OR "deleted_at" IS NULL',
)
export class MedicalRecord {
  @PrimaryGeneratedColumn('identity', {
    name: 'medical_record_id',
    type: 'integer',
    generatedIdentity: 'ALWAYS',
  })
  medicalRecordId!: number;

  @Column({
    name: 'appointment_id',
    type: 'integer',
  })
  appointmentId!: number;

  @Column({
    name: 'author_doctor_id',
    type: 'integer',
  })
  authorDoctorId!: number;

  // Enforce the appointment and assigned doctor as one pair.
  @ManyToOne(() => Appointment, {
    nullable: false,
    onDelete: 'RESTRICT',
    onUpdate: 'RESTRICT',
  })
  @JoinColumn([
    {
      name: 'appointment_id',
      referencedColumnName: 'appointmentId',
      foreignKeyConstraintName: 'fk_medical_records_appointment_doctor',
    },
    {
      name: 'author_doctor_id',
      referencedColumnName: 'doctorId',
      foreignKeyConstraintName: 'fk_medical_records_appointment_doctor',
    },
  ])
  appointment!: Appointment;

  @ManyToOne(() => Doctor, {
    nullable: false,
    onDelete: 'RESTRICT',
    onUpdate: 'RESTRICT',
  })
  @JoinColumn({
    name: 'author_doctor_id',
    referencedColumnName: 'doctorId',
    foreignKeyConstraintName: 'fk_medical_records_author',
  })
  authorDoctor!: Doctor;

  // Reserved for authenticated encrypted payloads.
  @Column({
    name: 'diagnosis',
    type: 'text',
    nullable: true,
    select: false,
  })
  diagnosis!: string | null;

  @Column({
    name: 'treatment',
    type: 'text',
    nullable: true,
    select: false,
  })
  treatment!: string | null;

  @Column({
    name: 'notes',
    type: 'text',
    nullable: true,
    select: false,
  })
  notes!: string | null;

  @Column({
    name: 'finalized_at',
    type: 'timestamptz',
    nullable: true,
  })
  finalizedAt!: Date | null;

  @DeleteDateColumn({
    name: 'deleted_at',
    type: 'timestamptz',
    nullable: true,
  })
  deletedAt!: Date | null;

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
