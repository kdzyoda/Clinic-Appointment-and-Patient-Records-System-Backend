import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAdministrativeAnalyticsViews1796573000000 implements MigrationInterface {
  name = 'CreateAdministrativeAnalyticsViews1796573000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE VIEW analytics.v_daily_appointments AS
      SELECT
        (a.scheduled_at AT TIME ZONE 'Asia/Manila')::date
          AS appointment_date,
        COUNT(*) AS total_appointments,
        COUNT(*) FILTER (
          WHERE s.code = 'scheduled'
        ) AS scheduled,
        COUNT(*) FILTER (
          WHERE s.code = 'checked_in'
        ) AS checked_in,
        COUNT(*) FILTER (
          WHERE s.code = 'in_progress'
        ) AS in_progress,
        COUNT(*) FILTER (
          WHERE s.code = 'completed'
        ) AS completed,
        COUNT(*) FILTER (
          WHERE s.code = 'cancelled'
        ) AS cancelled,
        COUNT(*) FILTER (
          WHERE s.code = 'no_show'
        ) AS no_show
      FROM clinic.appointments AS a
      JOIN clinic.appointment_statuses AS s
        ON s.status_id = a.status_id
      GROUP BY
        (a.scheduled_at AT TIME ZONE 'Asia/Manila')::date
    `);

    await queryRunner.query(`
      CREATE VIEW analytics.v_monthly_appointments AS
      SELECT
        date_trunc(
          'month',
          appointment_date::timestamp
        )::date AS appointment_month,
        SUM(total_appointments)::bigint
          AS total_appointments,
        SUM(scheduled)::bigint AS scheduled,
        SUM(checked_in)::bigint AS checked_in,
        SUM(in_progress)::bigint AS in_progress,
        SUM(completed)::bigint AS completed,
        SUM(cancelled)::bigint AS cancelled,
        SUM(no_show)::bigint AS no_show
      FROM analytics.v_daily_appointments
      GROUP BY
        date_trunc(
          'month',
          appointment_date::timestamp
        )::date
    `);

    await queryRunner.query(`
      CREATE VIEW analytics.v_appointment_status_summary AS
      SELECT
        s.status_id,
        s.code AS status_code,
        s.name AS status_name,
        COUNT(a.appointment_id) AS total_appointments
      FROM clinic.appointment_statuses AS s
      LEFT JOIN clinic.appointments AS a
        ON a.status_id = s.status_id
      GROUP BY
        s.status_id,
        s.code,
        s.name
    `);

    await queryRunner.query(`
      CREATE VIEW analytics.v_doctor_workload AS
      SELECT
        d.doctor_id,
        u.first_name || ' ' || u.last_name
          AS doctor_name,
        sp.name AS specialty_name,
        (d.is_active AND u.is_active) AS is_active,
        COUNT(a.appointment_id) AS total_appointments,
        COUNT(a.appointment_id) FILTER (
          WHERE s.code <> 'cancelled'
        ) AS workload_appointments,
        COUNT(a.appointment_id) FILTER (
          WHERE s.code = 'completed'
        ) AS completed_appointments,
        COUNT(a.appointment_id) FILTER (
          WHERE s.code = 'cancelled'
        ) AS cancelled_appointments,
        COUNT(a.appointment_id) FILTER (
          WHERE s.code = 'no_show'
        ) AS no_show_appointments
      FROM clinic.doctors AS d
      JOIN iam.users AS u
        ON u.user_id = d.user_id
      JOIN clinic.specialties AS sp
        ON sp.specialty_id = d.specialty_id
      LEFT JOIN clinic.appointments AS a
        ON a.doctor_id = d.doctor_id
      LEFT JOIN clinic.appointment_statuses AS s
        ON s.status_id = a.status_id
      GROUP BY
        d.doctor_id,
        u.first_name,
        u.last_name,
        sp.name,
        d.is_active,
        u.is_active
    `);

    await queryRunner.query(`
      CREATE VIEW analytics.v_specialty_demand AS
      SELECT
        sp.specialty_id,
        sp.name AS specialty_name,
        COUNT(DISTINCT d.doctor_id) FILTER (
          WHERE d.is_active AND u.is_active
        ) AS active_doctors,
        COUNT(a.appointment_id) AS total_appointments,
        COUNT(a.appointment_id) FILTER (
          WHERE s.code <> 'cancelled'
        ) AS demand_appointments,
        COUNT(a.appointment_id) FILTER (
          WHERE s.code = 'completed'
        ) AS completed_appointments
      FROM clinic.specialties AS sp
      LEFT JOIN clinic.doctors AS d
        ON d.specialty_id = sp.specialty_id
      LEFT JOIN iam.users AS u
        ON u.user_id = d.user_id
      LEFT JOIN clinic.appointments AS a
        ON a.doctor_id = d.doctor_id
      LEFT JOIN clinic.appointment_statuses AS s
        ON s.status_id = a.status_id
      GROUP BY
        sp.specialty_id,
        sp.name
    `);

    await queryRunner.query(`
      CREATE VIEW analytics.v_patient_registration_trends AS
      SELECT
        (p.created_at AT TIME ZONE 'Asia/Manila')::date
          AS registration_date,
        COUNT(*) AS registered_patients
      FROM clinic.patients AS p
      WHERE p.deleted_at IS NULL
      GROUP BY
        (p.created_at AT TIME ZONE 'Asia/Manila')::date
    `);

    await queryRunner.query(`
      REVOKE ALL ON
        analytics.v_daily_appointments,
        analytics.v_monthly_appointments,
        analytics.v_appointment_status_summary,
        analytics.v_doctor_workload,
        analytics.v_specialty_demand,
        analytics.v_patient_registration_trends
      FROM PUBLIC
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP VIEW analytics.v_patient_registration_trends
    `);

    await queryRunner.query(`
      DROP VIEW analytics.v_specialty_demand
    `);

    await queryRunner.query(`
      DROP VIEW analytics.v_doctor_workload
    `);

    await queryRunner.query(`
      DROP VIEW analytics.v_appointment_status_summary
    `);

    await queryRunner.query(`
      DROP VIEW analytics.v_monthly_appointments
    `);

    await queryRunner.query(`
      DROP VIEW analytics.v_daily_appointments
    `);
  }
}
