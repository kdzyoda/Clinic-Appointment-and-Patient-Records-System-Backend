import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity({
  schema: 'documents',
  name: 'prescription_document_contents',
  synchronize: false,
})
export class PrescriptionDocumentContentEntity {
  @PrimaryColumn({
    name: 'document_id',
    type: 'uuid',
  })
  documentId!: string;

  @Column({
    name: 'pdf_bytes',
    type: 'bytea',
    select: false,
  })
  pdfBytes!: Buffer;

  @Column({
    name: 'content_hash',
    type: 'varchar',
    length: 64,
  })
  contentHash!: string;

  @Column({
    name: 'created_at',
    type: 'timestamptz',
    default: () => 'clock_timestamp()',
  })
  createdAt!: Date;
}