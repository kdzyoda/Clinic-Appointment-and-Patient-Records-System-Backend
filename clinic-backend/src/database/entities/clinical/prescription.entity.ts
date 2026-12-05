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
} from 'typeorm';

import { MedicalRecord } from './medical-record.entity';

@Entity({
  schema: 'clinical',
  name: 'prescriptions',
})
@Index('ix_prescriptions_medical_record', ['medicalRecordId'])
export class Prescription {
  @PrimaryGeneratedColumn('identity', {
    name: 'prescription_id',
    type: 'integer',
    generatedIdentity: 'ALWAYS',
  })
  prescriptionId!: number;

  @Column({
    name: 'medical_record_id',
    type: 'integer',
  })
  medicalRecordId!: number;

  @ManyToOne(() => MedicalRecord, {
    nullable: false,
    onDelete: 'RESTRICT',
    onUpdate: 'RESTRICT',
  })
  @JoinColumn({
    name: 'medical_record_id',
    referencedColumnName: 'medicalRecordId',
    foreignKeyConstraintName: 'fk_prescriptions_medical_record',
  })
  medicalRecord!: MedicalRecord;

  // Reserved for authenticated encrypted payloads.
  @Column({
    name: 'medication_name',
    type: 'text',
    select: false,
  })
  medicationName!: string;

  @Column({
    name: 'dosage',
    type: 'text',
    select: false,
  })
  dosage!: string;

  @Column({
    name: 'frequency',
    type: 'text',
    select: false,
  })
  frequency!: string;

  @Column({
    name: 'duration',
    type: 'text',
    select: false,
  })
  duration!: string;

  @Column({
    name: 'instructions',
    type: 'text',
    nullable: true,
    select: false,
  })
  instructions!: string | null;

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
