import { MigrationInterface, QueryRunner } from 'typeorm';

export class GrantAdministrativeAnalyticsAccess1796574000000 implements MigrationInterface {
  name = 'GrantAdministrativeAnalyticsAccess1796574000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE FUNCTION clinic_api.get_analytics_report(
        p_actor_id integer,
        p_report text,
        p_from date,
        p_to date
      )
      RETURNS jsonb
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        v_result jsonb;
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM iam.users AS u
          JOIN iam.roles AS r
            ON r.role_id = u.role_id
          WHERE u.user_id = p_actor_id
            AND u.is_active = true
            AND r.name = 'admin'
        ) THEN
          RAISE EXCEPTION 'Administrator authorization required'
            USING ERRCODE = '42501';
        END IF;

        IF p_report IS NULL OR p_report NOT IN (
          'overview',
          'daily',
          'monthly',
          'status-summary',
          'doctor-workload',
          'specialty-demand',
          'patient-registration'
        ) THEN
          RAISE EXCEPTION 'Unsupported analytics report'
            USING ERRCODE = '22023';
        END IF;

        IF p_report IN (
          'daily',
          'monthly',
          'patient-registration'
        ) THEN
          IF p_from IS NULL OR p_to IS NULL THEN
            RAISE EXCEPTION 'Reporting dates are required'
              USING ERRCODE = '22023';
          END IF;

          IF NOT isfinite(p_from)
            OR NOT isfinite(p_to)
          THEN
            RAISE EXCEPTION 'Invalid reporting dates'
              USING ERRCODE = '22023';
          END IF;

          IF p_from < DATE '1900-01-01'
            OR p_to > DATE '2100-12-31'
            OR p_from > p_to
          THEN
            RAISE EXCEPTION 'Invalid reporting date range'
              USING ERRCODE = '22023';
          END IF;

          IF p_report = 'monthly' THEN
            IF EXTRACT(DAY FROM p_from) <> 1
              OR EXTRACT(DAY FROM p_to) <> 1
              OR p_to > (
                p_from + INTERVAL '23 months'
              )::date
            THEN
              RAISE EXCEPTION 'Invalid monthly reporting range'
                USING ERRCODE = '22023';
            END IF;
          ELSE
            IF p_to - p_from > 365 THEN
              RAISE EXCEPTION 'Reporting range exceeds 366 days'
                USING ERRCODE = '22023';
            END IF;
          END IF;
        ELSE
          IF p_from IS NOT NULL OR p_to IS NOT NULL THEN
            RAISE EXCEPTION 'This report does not accept dates'
              USING ERRCODE = '22023';
          END IF;
        END IF;

        CASE p_report
          WHEN 'overview' THEN
            SELECT jsonb_build_object(
              'totalAppointments',
              (
                SELECT COUNT(*)
                FROM clinic.appointments
              ),
              'registeredPatients',
              (
                SELECT COUNT(*)
                FROM clinic.patients
                WHERE deleted_at IS NULL
              ),
              'activeDoctors',
              (
                SELECT COUNT(*)
                FROM clinic.doctors AS d
                JOIN iam.users AS u
                  ON u.user_id = d.user_id
                WHERE d.is_active = true
                  AND u.is_active = true
              ),
              'completedAppointments',
              (
                SELECT COUNT(*)
                FROM clinic.appointments AS a
                JOIN clinic.appointment_statuses AS s
                  ON s.status_id = a.status_id
                WHERE s.code = 'completed'
              )
            )
            INTO v_result;

          WHEN 'daily' THEN
            SELECT COALESCE(
              jsonb_agg(
                to_jsonb(q)
                ORDER BY q.appointment_date
              ),
              '[]'::jsonb
            )
            INTO v_result
            FROM (
              SELECT
                p_from + g.day_offset AS appointment_date,
                COALESCE(v.total_appointments, 0)
                  AS total_appointments,
                COALESCE(v.scheduled, 0) AS scheduled,
                COALESCE(v.checked_in, 0) AS checked_in,
                COALESCE(v.in_progress, 0) AS in_progress,
                COALESCE(v.completed, 0) AS completed,
                COALESCE(v.cancelled, 0) AS cancelled,
                COALESCE(v.no_show, 0) AS no_show
              FROM generate_series(
                0,
                p_to - p_from
              ) AS g(day_offset)
              LEFT JOIN analytics.v_daily_appointments AS v
                ON v.appointment_date =
                  p_from + g.day_offset
            ) AS q;

          WHEN 'monthly' THEN
            SELECT COALESCE(
              jsonb_agg(
                to_jsonb(q)
                ORDER BY q.appointment_month
              ),
              '[]'::jsonb
            )
            INTO v_result
            FROM (
              SELECT
                g.month_start::date AS appointment_month,
                COALESCE(v.total_appointments, 0)
                  AS total_appointments,
                COALESCE(v.scheduled, 0) AS scheduled,
                COALESCE(v.checked_in, 0) AS checked_in,
                COALESCE(v.in_progress, 0) AS in_progress,
                COALESCE(v.completed, 0) AS completed,
                COALESCE(v.cancelled, 0) AS cancelled,
                COALESCE(v.no_show, 0) AS no_show
              FROM generate_series(
                p_from::timestamp,
                p_to::timestamp,
                INTERVAL '1 month'
              ) AS g(month_start)
              LEFT JOIN analytics.v_monthly_appointments AS v
                ON v.appointment_month =
                  g.month_start::date
            ) AS q;

          WHEN 'status-summary' THEN
            SELECT COALESCE(
              jsonb_agg(
                to_jsonb(v)
                ORDER BY v.status_id
              ),
              '[]'::jsonb
            )
            INTO v_result
            FROM analytics.v_appointment_status_summary AS v;

          WHEN 'doctor-workload' THEN
            SELECT COALESCE(
              jsonb_agg(
                to_jsonb(v)
                ORDER BY
                  v.workload_appointments DESC,
                  v.doctor_id
              ),
              '[]'::jsonb
            )
            INTO v_result
            FROM analytics.v_doctor_workload AS v;

          WHEN 'specialty-demand' THEN
            SELECT COALESCE(
              jsonb_agg(
                to_jsonb(v)
                ORDER BY
                  v.demand_appointments DESC,
                  v.specialty_id
              ),
              '[]'::jsonb
            )
            INTO v_result
            FROM analytics.v_specialty_demand AS v;

          WHEN 'patient-registration' THEN
            SELECT COALESCE(
              jsonb_agg(
                to_jsonb(q)
                ORDER BY q.registration_date
              ),
              '[]'::jsonb
            )
            INTO v_result
            FROM (
              SELECT
                p_from + g.day_offset
                  AS registration_date,
                COALESCE(v.registered_patients, 0)
                  AS registered_patients
              FROM generate_series(
                0,
                p_to - p_from
              ) AS g(day_offset)
              LEFT JOIN
                analytics.v_patient_registration_trends AS v
                ON v.registration_date =
                  p_from + g.day_offset
            ) AS q;
        END CASE;

        RETURN v_result;
      END;
      $function$
    `);

    await queryRunner.query(`
      REVOKE ALL ON FUNCTION
        clinic_api.get_analytics_report(
          integer,
          text,
          date,
          date
        )
      FROM PUBLIC
    `);

    await queryRunner.query(`
      GRANT USAGE ON SCHEMA clinic_api
      TO clinic_analytics_reader
    `);

    await queryRunner.query(`
      GRANT EXECUTE ON FUNCTION
        clinic_api.get_analytics_report(
          integer,
          text,
          date,
          date
        )
      TO clinic_analytics_reader
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      REVOKE EXECUTE ON FUNCTION
        clinic_api.get_analytics_report(
          integer,
          text,
          date,
          date
        )
      FROM clinic_analytics_reader
    `);

    await queryRunner.query(`
      REVOKE USAGE ON SCHEMA clinic_api
      FROM clinic_analytics_reader
    `);

    await queryRunner.query(`
      DROP FUNCTION clinic_api.get_analytics_report(
        integer,
        text,
        date,
        date
      )
    `);
  }
}
