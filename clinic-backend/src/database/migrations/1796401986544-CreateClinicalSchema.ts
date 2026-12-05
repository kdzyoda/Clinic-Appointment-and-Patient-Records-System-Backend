import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateClinicalSchema1796401986544 implements MigrationInterface {
  name = 'CreateClinicalSchema1796401986544';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "clinical"."medical_records" ("medical_record_id" integer GENERATED ALWAYS AS IDENTITY NOT NULL, "appointment_id" integer NOT NULL, "author_doctor_id" integer NOT NULL, "diagnosis" text, "treatment" text, "notes" text, "finalized_at" TIMESTAMP WITH TIME ZONE, "deleted_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "uq_medical_records_appointment" UNIQUE ("appointment_id"), CONSTRAINT "ck_medical_records_finalized_not_deleted" CHECK ("finalized_at" IS NULL OR "deleted_at" IS NULL), CONSTRAINT "PK_5b8c42f919ef191c0fac9118381" PRIMARY KEY ("medical_record_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_medical_records_author" ON "clinical"."medical_records"  ("author_doctor_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "clinical"."prescriptions" ("prescription_id" integer GENERATED ALWAYS AS IDENTITY NOT NULL, "medical_record_id" integer NOT NULL, "medication_name" text NOT NULL, "dosage" text NOT NULL, "frequency" text NOT NULL, "duration" text NOT NULL, "instructions" text, "deleted_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_88ae21471f1463e211b485dc205" PRIMARY KEY ("prescription_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_prescriptions_medical_record" ON "clinical"."prescriptions"  ("medical_record_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "clinical"."medical_records" ADD CONSTRAINT "fk_medical_records_appointment_doctor" FOREIGN KEY ("appointment_id", "author_doctor_id") REFERENCES "clinic"."appointments"("appointment_id","doctor_id") ON DELETE RESTRICT ON UPDATE RESTRICT`,
    );
    await queryRunner.query(
      `ALTER TABLE "clinical"."medical_records" ADD CONSTRAINT "fk_medical_records_author" FOREIGN KEY ("author_doctor_id") REFERENCES "clinic"."doctors"("doctor_id") ON DELETE RESTRICT ON UPDATE RESTRICT`,
    );
    await queryRunner.query(
      `ALTER TABLE "clinical"."prescriptions" ADD CONSTRAINT "fk_prescriptions_medical_record" FOREIGN KEY ("medical_record_id") REFERENCES "clinical"."medical_records"("medical_record_id") ON DELETE RESTRICT ON UPDATE RESTRICT`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "clinical"."prescriptions" DROP CONSTRAINT "fk_prescriptions_medical_record"`,
    );
    await queryRunner.query(
      `ALTER TABLE "clinical"."medical_records" DROP CONSTRAINT "fk_medical_records_author"`,
    );
    await queryRunner.query(
      `ALTER TABLE "clinical"."medical_records" DROP CONSTRAINT "fk_medical_records_appointment_doctor"`,
    );
    await queryRunner.query(
      `DROP INDEX "clinical"."ix_prescriptions_medical_record"`,
    );
    await queryRunner.query(`DROP TABLE "clinical"."prescriptions"`);
    await queryRunner.query(
      `DROP INDEX "clinical"."ix_medical_records_author"`,
    );
    await queryRunner.query(`DROP TABLE "clinical"."medical_records"`);
  }
}
