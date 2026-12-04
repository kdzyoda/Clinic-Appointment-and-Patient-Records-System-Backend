import { MigrationInterface, QueryRunner } from 'typeorm';

export class EnforceClinicIntegrity1796328460443 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Install the trusted extension in our restricted clinic schema.
    await queryRunner.query(`
        CREATE EXTENSION btree_gist WITH SCHEMA clinic
    `);

    // Populate the fixed appointment status catalog.
    await queryRunner.query(`
        INSERT INTO clinic.appointment_statuses
        (status_id, code, name, description)
        VALUES
        (1, 'scheduled', 'Scheduled',
        'Appointment has been scheduled'),
        (2, 'checked_in', 'Checked In',
        'Patient has arrived at the clinic'),
        (3, 'in_progress', 'In Progress',
        'Consultation is currently in progress'),
        (4, 'completed', 'Completed',
        'Consultation has been completed'),
        (5, 'cancelled', 'Cancelled',
        'Appointment has been cancelled'),
        (6, 'no_show', 'No Show',
        'Patient did not attend the appointment')
    `);

    // Prevent overlapping active availability schedules
    // for the same doctor and ISO weekday.
    await queryRunner.query(`
        ALTER TABLE clinic.doctor_schedules
        ADD CONSTRAINT ex_doctor_schedules_no_overlap
        EXCLUDE USING gist (
        doctor_id clinic.gist_int4_ops WITH =,
        day_of_week clinic.gist_int2_ops WITH =,
        pg_catalog.numrange(
            EXTRACT(EPOCH FROM start_time),
            EXTRACT(EPOCH FROM end_time),
            '[)'
        ) WITH &&
        )
        WHERE (is_available = true)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        ALTER TABLE clinic.doctor_schedules
        DROP CONSTRAINT ex_doctor_schedules_no_overlap
    `);

    await queryRunner.query(`
        DELETE FROM clinic.appointment_statuses
        WHERE status_id IN (1, 2, 3, 4, 5, 6)
    `);

    await queryRunner.query(`
        DROP EXTENSION btree_gist RESTRICT
    `);
  }
}
