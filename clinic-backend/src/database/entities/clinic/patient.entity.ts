import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  Check,
} from 'typeorm';

@Entity({
  schema: 'clinic',
  name: 'patients',
})
@Check('ck_patients_number_not_blank', 'length(btrim("patient_number")) > 0')
@Check('ck_patients_first_name_not_blank', 'length(btrim("first_name")) > 0')
@Check('ck_patients_last_name_not_blank', 'length(btrim("last_name")) > 0')
export class Patient {
  @PrimaryGeneratedColumn('identity', {
    name: 'patient_id',
    type: 'integer',
    generatedIdentity: 'ALWAYS',
  })
  patientId!: number;

  @Column({
    name: 'patient_number',
    type: 'varchar',
    length: 30,
    unique: true,
  })
  patientNumber!: string;

  @Column({
    name: 'first_name',
    type: 'varchar',
    length: 100,
  })
  firstName!: string;

  @Column({
    name: 'last_name',
    type: 'varchar',
    length: 100,
  })
  lastName!: string;

  @Column({
    name: 'date_of_birth',
    type: 'date',
  })
  dateOfBirth!: string;

  @Column({
    name: 'gender',
    type: 'varchar',
    length: 30,
  })
  gender!: string;

  // Store only encrypted payloads.
  // Plaintext must never be persisted by the application.
  @Column({
    name: 'phone',
    type: 'text',
    nullable: true,
    select: false,
  })
  phone!: string | null;

  // Store only encrypted payloads.
  @Column({
    name: 'address',
    type: 'text',
    nullable: true,
    select: false,
  })
  address!: string | null;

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
