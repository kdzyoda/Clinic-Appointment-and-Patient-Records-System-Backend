import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToOne,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Check,
  Index,
} from 'typeorm';

import { User } from '../iam/user.entity';
import { Specialty } from './specialty.entity';

@Entity({
  schema: 'clinic',
  name: 'doctors',
})
@Index('ix_doctors_specialty', ['specialtyId'])
@Check('ck_doctors_license_not_blank', 'length(btrim("license_number")) > 0')
export class Doctor {
  @PrimaryGeneratedColumn('identity', {
    name: 'doctor_id',
    type: 'integer',
    generatedIdentity: 'ALWAYS',
  })
  doctorId!: number;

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
    name: 'specialty_id',
    type: 'integer',
  })
  specialtyId!: number;

  @ManyToOne(() => Specialty, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'specialty_id',
    referencedColumnName: 'specialtyId',
  })
  specialty!: Specialty;

  @Column({
    name: 'license_number',
    type: 'varchar',
    length: 50,
    unique: true,
  })
  licenseNumber!: string;

  @Column({
    name: 'phone',
    type: 'varchar',
    length: 30,
    nullable: true,
    select: false,
  })
  phone!: string | null;

  @Column({
    name: 'is_active',
    type: 'boolean',
    default: true,
  })
  isActive!: boolean;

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
