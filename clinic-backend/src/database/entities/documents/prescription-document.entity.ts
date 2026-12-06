import { Entity, PrimaryGeneratedColumn, Column, Index, Unique } from 'typeorm';

export type PrescriptionDocumentStatus = 'draft' | 'signed' | 'voided';

@Entity({
  schema: 'documents',
  name: 'prescription_documents',
  synchronize: false,
})
@Unique('uq_prescription_documents_number', ['documentNumber'])
@Unique('uq_prescription_documents_version', ['medicalRecordId', 'version'])
@Unique('uq_prescription_documents_storage', ['storageKey'])
@Index('idx_prescription_documents_certificate', ['certificateId'], {
  where: '"certificate_id" IS NOT NULL',
})
export class PrescriptionDocumentEntity {
  @PrimaryGeneratedColumn('uuid', {
    name: 'document_id',
    primaryKeyConstraintName: 'prescription_documents_pkey',
  })
  documentId!: string;

  @Column({
    name: 'medical_record_id',
    type: 'integer',
  })
  medicalRecordId!: number;

  @Column({
    name: 'certificate_id',
    type: 'integer',
    nullable: true,
  })
  certificateId!: number | null;

  @Column({
    name: 'document_number',
    type: 'varchar',
    length: 100,
  })
  documentNumber!: string;

  @Column({
    name: 'version',
    type: 'integer',
    default: 1,
  })
  version!: number;

  @Column({
    name: 'storage_key',
    type: 'text',
    select: false,
  })
  storageKey!: string;

  @Column({
    name: 'content_hash',
    type: 'varchar',
    length: 64,
  })
  contentHash!: string;

  @Column({
    name: 'document_status',
    type: 'varchar',
    length: 20,
    default: 'draft',
  })
  documentStatus!: PrescriptionDocumentStatus;

  @Column({
    name: 'signed_at',
    type: 'timestamptz',
    nullable: true,
  })
  signedAt!: Date | null;

  @Column({
    name: 'voided_at',
    type: 'timestamptz',
    nullable: true,
  })
  voidedAt!: Date | null;

  @Column({
    name: 'created_at',
    type: 'timestamptz',
    default: () => 'now()',
  })
  createdAt!: Date;
}
