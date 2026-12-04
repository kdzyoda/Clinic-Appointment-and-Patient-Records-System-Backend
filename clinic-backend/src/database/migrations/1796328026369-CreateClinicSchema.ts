import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateClinicSchema1796328026369 implements MigrationInterface {
  name = 'CreateClinicSchema1796328026369';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "clinic"."specialties" ("specialty_id" integer GENERATED ALWAYS AS IDENTITY NOT NULL, "name" character varying(100) NOT NULL, "description" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_565f38f8b0417c7dbd40e429782" UNIQUE ("name"), CONSTRAINT "ck_specialties_name_not_blank" CHECK (length(btrim("name")) > 0), CONSTRAINT "PK_180d35e8d226268c2018828b2ae" PRIMARY KEY ("specialty_id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "clinic"."doctors" ("doctor_id" integer GENERATED ALWAYS AS IDENTITY NOT NULL, "user_id" integer NOT NULL, "specialty_id" integer NOT NULL, "license_number" character varying(50) NOT NULL, "phone" character varying(30), "is_active" boolean NOT NULL DEFAULT true, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_16d3ee4c62bb957e17d70412632" UNIQUE ("license_number"), CONSTRAINT "REL_653c27d1b10652eb0c7bbbc442" UNIQUE ("user_id"), CONSTRAINT "ck_doctors_license_not_blank" CHECK (length(btrim("license_number")) > 0), CONSTRAINT "PK_24821d9468276ddc40107fc0819" PRIMARY KEY ("doctor_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_doctors_specialty" ON "clinic"."doctors"  ("specialty_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "clinic"."doctor_schedules" ("schedule_id" integer GENERATED ALWAYS AS IDENTITY NOT NULL, "doctor_id" integer NOT NULL, "day_of_week" smallint NOT NULL, "start_time" TIME NOT NULL, "end_time" TIME NOT NULL, "is_available" boolean NOT NULL DEFAULT true, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "ck_doctor_schedules_time_range" CHECK ("start_time" < "end_time"), CONSTRAINT "ck_doctor_schedules_day" CHECK ("day_of_week" BETWEEN 1 AND 7), CONSTRAINT "PK_2cab12f8ff0ad6b706e3d461613" PRIMARY KEY ("schedule_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_doctor_schedules_doctor_day" ON "clinic"."doctor_schedules"  ("doctor_id", "day_of_week") `,
    );
    await queryRunner.query(
      `CREATE TABLE "clinic"."patients" ("patient_id" integer GENERATED ALWAYS AS IDENTITY NOT NULL, "patient_number" character varying(30) NOT NULL, "first_name" character varying(100) NOT NULL, "last_name" character varying(100) NOT NULL, "date_of_birth" date NOT NULL, "gender" character varying(30) NOT NULL, "phone" text, "address" text, "deleted_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_29e586898103762cf5234e0f6ae" UNIQUE ("patient_number"), CONSTRAINT "ck_patients_last_name_not_blank" CHECK (length(btrim("last_name")) > 0), CONSTRAINT "ck_patients_first_name_not_blank" CHECK (length(btrim("first_name")) > 0), CONSTRAINT "ck_patients_number_not_blank" CHECK (length(btrim("patient_number")) > 0), CONSTRAINT "PK_1dc2db3a63a0bf2388fbfee86b1" PRIMARY KEY ("patient_id"))`,
    );
    await queryRunner.query(`CREATE TABLE "clinic"."appointment_statuses" ("status_id" smallint NOT NULL, "code" character varying(30) NOT NULL, "name" character varying(50) NOT NULL, "description" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_e3575374a040e69af498be3b833" UNIQUE ("code"), CONSTRAINT "ck_appointment_statuses_name_not_blank" CHECK (length(btrim("name")) > 0), CONSTRAINT "ck_appointment_statuses_fixed_mapping" CHECK ((
    ("status_id" = 1 AND "code" = 'scheduled')
    OR ("status_id" = 2 AND "code" = 'checked_in')
    OR ("status_id" = 3 AND "code" = 'in_progress')
    OR ("status_id" = 4 AND "code" = 'completed')
    OR ("status_id" = 5 AND "code" = 'cancelled')
    OR ("status_id" = 6 AND "code" = 'no_show')
  )), CONSTRAINT "PK_d0e221c92ff7b485424ac8dc2fd" PRIMARY KEY ("status_id"))`);
    await queryRunner.query(`CREATE TABLE "clinic"."appointments" ("appointment_id" integer GENERATED ALWAYS AS IDENTITY NOT NULL, "patient_id" integer NOT NULL, "doctor_id" integer NOT NULL, "status_id" smallint NOT NULL DEFAULT '1', "created_by" integer NOT NULL, "scheduled_at" TIMESTAMP WITH TIME ZONE NOT NULL, "reason" text, "notes" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "uq_appointments_id_doctor" UNIQUE ("appointment_id", "doctor_id"), CONSTRAINT "ck_appointments_slot_alignment" CHECK ((
    isfinite("scheduled_at")
    AND EXTRACT(
      MINUTE FROM ("scheduled_at" AT TIME ZONE 'Asia/Manila')
    ) IN (0, 30)
    AND EXTRACT(
      SECOND FROM ("scheduled_at" AT TIME ZONE 'Asia/Manila')
    ) = 0
  )), CONSTRAINT "PK_dde485d1b7ca51845c075befb6b" PRIMARY KEY ("appointment_id"))`);
    await queryRunner.query(
      `CREATE INDEX "ix_appointments_scheduled_at" ON "clinic"."appointments"  ("scheduled_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_appointments_created_by" ON "clinic"."appointments"  ("created_by") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_appointments_status" ON "clinic"."appointments"  ("status_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_appointments_doctor" ON "clinic"."appointments"  ("doctor_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_appointments_patient" ON "clinic"."appointments"  ("patient_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_appointments_patient_slot" ON "clinic"."appointments"  ("patient_id", "scheduled_at") WHERE "status_id" <> 5`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_appointments_doctor_slot" ON "clinic"."appointments"  ("doctor_id", "scheduled_at") WHERE "status_id" <> 5`,
    );
    await queryRunner.query(
      `ALTER TABLE "clinic"."doctors" ADD CONSTRAINT "FK_653c27d1b10652eb0c7bbbc4427" FOREIGN KEY ("user_id") REFERENCES "iam"."users"("user_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "clinic"."doctors" ADD CONSTRAINT "FK_67d7cd9e927b1dca13d42511c02" FOREIGN KEY ("specialty_id") REFERENCES "clinic"."specialties"("specialty_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "clinic"."doctor_schedules" ADD CONSTRAINT "FK_a9562c0e3b99e62425d3356c88b" FOREIGN KEY ("doctor_id") REFERENCES "clinic"."doctors"("doctor_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "clinic"."appointments" ADD CONSTRAINT "FK_3330f054416745deaa2cc130700" FOREIGN KEY ("patient_id") REFERENCES "clinic"."patients"("patient_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "clinic"."appointments" ADD CONSTRAINT "FK_4cf26c3f972d014df5c68d503d2" FOREIGN KEY ("doctor_id") REFERENCES "clinic"."doctors"("doctor_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "clinic"."appointments" ADD CONSTRAINT "FK_2b35dd864ffc9740d944427f790" FOREIGN KEY ("status_id") REFERENCES "clinic"."appointment_statuses"("status_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "clinic"."appointments" ADD CONSTRAINT "FK_d7ca5e722b384f282042d92f4c1" FOREIGN KEY ("created_by") REFERENCES "iam"."users"("user_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "clinic"."appointments" DROP CONSTRAINT "FK_d7ca5e722b384f282042d92f4c1"`,
    );
    await queryRunner.query(
      `ALTER TABLE "clinic"."appointments" DROP CONSTRAINT "FK_2b35dd864ffc9740d944427f790"`,
    );
    await queryRunner.query(
      `ALTER TABLE "clinic"."appointments" DROP CONSTRAINT "FK_4cf26c3f972d014df5c68d503d2"`,
    );
    await queryRunner.query(
      `ALTER TABLE "clinic"."appointments" DROP CONSTRAINT "FK_3330f054416745deaa2cc130700"`,
    );
    await queryRunner.query(
      `ALTER TABLE "clinic"."doctor_schedules" DROP CONSTRAINT "FK_a9562c0e3b99e62425d3356c88b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "clinic"."doctors" DROP CONSTRAINT "FK_67d7cd9e927b1dca13d42511c02"`,
    );
    await queryRunner.query(
      `ALTER TABLE "clinic"."doctors" DROP CONSTRAINT "FK_653c27d1b10652eb0c7bbbc4427"`,
    );
    await queryRunner.query(
      `DROP INDEX "clinic"."uq_appointments_doctor_slot"`,
    );
    await queryRunner.query(
      `DROP INDEX "clinic"."uq_appointments_patient_slot"`,
    );
    await queryRunner.query(`DROP INDEX "clinic"."ix_appointments_patient"`);
    await queryRunner.query(`DROP INDEX "clinic"."ix_appointments_doctor"`);
    await queryRunner.query(`DROP INDEX "clinic"."ix_appointments_status"`);
    await queryRunner.query(`DROP INDEX "clinic"."ix_appointments_created_by"`);
    await queryRunner.query(
      `DROP INDEX "clinic"."ix_appointments_scheduled_at"`,
    );
    await queryRunner.query(`DROP TABLE "clinic"."appointments"`);
    await queryRunner.query(`DROP TABLE "clinic"."appointment_statuses"`);
    await queryRunner.query(`DROP TABLE "clinic"."patients"`);
    await queryRunner.query(
      `DROP INDEX "clinic"."ix_doctor_schedules_doctor_day"`,
    );
    await queryRunner.query(`DROP TABLE "clinic"."doctor_schedules"`);
    await queryRunner.query(`DROP INDEX "clinic"."ix_doctors_specialty"`);
    await queryRunner.query(`DROP TABLE "clinic"."doctors"`);
    await queryRunner.query(`DROP TABLE "clinic"."specialties"`);
  }
}
