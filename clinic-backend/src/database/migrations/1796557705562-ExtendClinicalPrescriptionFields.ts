import { MigrationInterface, QueryRunner } from 'typeorm';

export class ExtendClinicalPrescriptionFields1796557705562 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE clinical.medical_records
        ADD COLUMN known_allergies text,
        ADD COLUMN prescription_notes text
    `);

    await queryRunner.query(`
      ALTER TABLE clinical.prescriptions
        ADD COLUMN quantity text
    `);

    await queryRunner.query(`
      ALTER TABLE clinical.medical_records
        ADD CONSTRAINT ck_medical_records_allergies_cipher
        CHECK (
          known_allergies IS NULL
          OR (
            known_allergies ~
              '^v1:[0-9a-f]{24}:[0-9a-f]{32}:([0-9a-f]{2})+$'
            AND length(known_allergies) <= 8061
          )
        )
    `);

    await queryRunner.query(`
      ALTER TABLE clinical.medical_records
        ADD CONSTRAINT ck_medical_records_prescription_notes_cipher
        CHECK (
          prescription_notes IS NULL
          OR (
            prescription_notes ~
              '^v1:[0-9a-f]{24}:[0-9a-f]{32}:([0-9a-f]{2})+$'
            AND length(prescription_notes) <= 16061
          )
        )
    `);

    await queryRunner.query(`
      ALTER TABLE clinical.prescriptions
        ADD CONSTRAINT ck_prescriptions_quantity_cipher
        CHECK (
          quantity IS NULL
          OR (
            quantity ~
              '^v1:[0-9a-f]{24}:[0-9a-f]{32}:([0-9a-f]{2})+$'
            AND length(quantity) <= 861
          )
        )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $guard$
      BEGIN
        IF EXISTS (
          SELECT 1
          FROM clinical.medical_records
          WHERE known_allergies IS NOT NULL
             OR prescription_notes IS NOT NULL
        ) OR EXISTS (
          SELECT 1
          FROM clinical.prescriptions
          WHERE quantity IS NOT NULL
        ) THEN
          RAISE EXCEPTION
            'Rollback would remove populated clinical fields';
        END IF;
      END;
      $guard$
    `);

    await queryRunner.query(`
      ALTER TABLE clinical.prescriptions
        DROP CONSTRAINT ck_prescriptions_quantity_cipher,
        DROP COLUMN quantity
    `);

    await queryRunner.query(`
      ALTER TABLE clinical.medical_records
        DROP CONSTRAINT ck_medical_records_prescription_notes_cipher,
        DROP CONSTRAINT ck_medical_records_allergies_cipher,
        DROP COLUMN prescription_notes,
        DROP COLUMN known_allergies
    `);
  }
}
