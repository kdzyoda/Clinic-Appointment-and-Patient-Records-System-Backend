import { Entity, PrimaryGeneratedColumn, Column, Index, Unique } from 'typeorm';

@Entity({
  schema: 'documents',
  name: 'doctor_certificates',
  synchronize: false,
})
@Unique('uq_doctor_certificates_fingerprint', ['fingerprintSha256'])
@Index('idx_doctor_certificates_doctor', ['doctorId'])
export class DoctorCertificateEntity {
  @PrimaryGeneratedColumn('identity', {
    name: 'certificate_id',
    generatedIdentity: 'ALWAYS',
    primaryKeyConstraintName: 'doctor_certificates_pkey',
  })
  certificateId!: number;

  @Column({
    name: 'doctor_id',
    type: 'integer',
  })
  doctorId!: number;

  @Column({
    name: 'serial_number',
    type: 'varchar',
    length: 255,
  })
  serialNumber!: string;

  @Column({
    name: 'issuer',
    type: 'text',
  })
  issuer!: string;

  @Column({
    name: 'subject_dn',
    type: 'text',
  })
  subjectDn!: string;

  @Column({
    name: 'fingerprint_sha256',
    type: 'varchar',
    length: 64,
  })
  fingerprintSha256!: string;

  @Column({
    name: 'public_certificate',
    type: 'text',
    select: false,
  })
  publicCertificate!: string;

  @Column({
    name: 'valid_from',
    type: 'timestamptz',
  })
  validFrom!: Date;

  @Column({
    name: 'valid_until',
    type: 'timestamptz',
  })
  validUntil!: Date;

  @Column({
    name: 'revoked_at',
    type: 'timestamptz',
    nullable: true,
  })
  revokedAt!: Date | null;

  @Column({
    name: 'created_at',
    type: 'timestamptz',
    default: () => 'now()',
  })
  createdAt!: Date;
}
