import { MigrationInterface, QueryRunner } from 'typeorm';

export class GrantDoctorDirectoryAccess1796463057281 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE FUNCTION clinic_api.list_doctors()
      RETURNS TABLE (
        doctor_id integer,
        specialty_id integer,
        first_name text,
        last_name text,
        specialty_name text
      )
      LANGUAGE sql
      STABLE
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
        SELECT
          d.doctor_id,
          d.specialty_id,
          u.first_name::text,
          u.last_name::text,
          s.name::text
        FROM clinic.doctors AS d
        JOIN iam.users AS u
          ON u.user_id = d.user_id
        JOIN iam.roles AS r
          ON r.role_id = u.role_id
        JOIN clinic.specialties AS s
          ON s.specialty_id = d.specialty_id
        WHERE d.is_active = true
          AND u.is_active = true
          AND r.name = 'doctor'
        ORDER BY u.last_name, u.first_name, d.doctor_id
      $function$
    `);

    await queryRunner.query(`
      CREATE FUNCTION clinic_api.list_doctor_schedules(
        p_doctor_id integer
      )
      RETURNS TABLE (
        schedule_id integer,
        doctor_id integer,
        day_of_week smallint,
        start_time text,
        end_time text,
        is_available boolean
      )
      LANGUAGE sql
      STABLE
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
        SELECT
          s.schedule_id,
          s.doctor_id,
          s.day_of_week,
          s.start_time::text,
          s.end_time::text,
          s.is_available
        FROM clinic.doctor_schedules AS s
        JOIN clinic.doctors AS d
          ON d.doctor_id = s.doctor_id
        JOIN iam.users AS u
          ON u.user_id = d.user_id
        JOIN iam.roles AS r
          ON r.role_id = u.role_id
        WHERE s.doctor_id = p_doctor_id
          AND s.is_available = true
          AND d.is_active = true
          AND u.is_active = true
          AND r.name = 'doctor'
        ORDER BY s.day_of_week, s.start_time, s.schedule_id
      $function$
    `);

    await queryRunner.query(`
      REVOKE ALL ON FUNCTION
        clinic_api.list_doctors(),
        clinic_api.list_doctor_schedules(integer)
      FROM PUBLIC
    `);

    await queryRunner.query(`
      GRANT EXECUTE ON FUNCTION
        clinic_api.list_doctors(),
        clinic_api.list_doctor_schedules(integer)
      TO clinic_ops_runtime
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      REVOKE EXECUTE ON FUNCTION
        clinic_api.list_doctors(),
        clinic_api.list_doctor_schedules(integer)
      FROM clinic_ops_runtime
    `);

    await queryRunner.query(`
      DROP FUNCTION clinic_api.list_doctor_schedules(integer)
    `);

    await queryRunner.query(`
      DROP FUNCTION clinic_api.list_doctors()
    `);
  }
}
