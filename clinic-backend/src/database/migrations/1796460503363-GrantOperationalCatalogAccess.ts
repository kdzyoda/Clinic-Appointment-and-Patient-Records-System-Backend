import { MigrationInterface, QueryRunner } from 'typeorm';

export class GrantOperationalCatalogAccess1796460503363 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE SCHEMA clinic_api
      AUTHORIZATION clinic_migrator
    `);

    await queryRunner.query(`
      REVOKE ALL ON SCHEMA clinic_api FROM PUBLIC
    `);

    await queryRunner.query(`
      CREATE FUNCTION clinic_api.list_specialties()
      RETURNS TABLE (
        specialty_id integer,
        name text,
        description text
      )
      LANGUAGE sql
      STABLE
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS 'SELECT
        s.specialty_id,
        s.name::text,
        s.description::text
      FROM clinic.specialties AS s
      ORDER BY s.name, s.specialty_id'
    `);

    await queryRunner.query(`
      CREATE FUNCTION clinic_api.list_appointment_statuses()
      RETURNS TABLE (
        status_id smallint,
        code text,
        name text,
        description text
      )
      LANGUAGE sql
      STABLE
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS 'SELECT
        s.status_id,
        s.code::text,
        s.name::text,
        s.description::text
      FROM clinic.appointment_statuses AS s
      ORDER BY s.status_id'
    `);

    await queryRunner.query(`
      REVOKE ALL ON FUNCTION
        clinic_api.list_specialties(),
        clinic_api.list_appointment_statuses()
      FROM PUBLIC
    `);

    await queryRunner.query(`
      GRANT USAGE ON SCHEMA clinic_api
      TO clinic_ops_runtime
    `);

    await queryRunner.query(`
      GRANT EXECUTE ON FUNCTION
        clinic_api.list_specialties(),
        clinic_api.list_appointment_statuses()
      TO clinic_ops_runtime
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      REVOKE EXECUTE ON FUNCTION
        clinic_api.list_specialties(),
        clinic_api.list_appointment_statuses()
      FROM clinic_ops_runtime
    `);

    await queryRunner.query(`
      DROP FUNCTION clinic_api.list_specialties()
    `);

    await queryRunner.query(`
      DROP FUNCTION clinic_api.list_appointment_statuses()
    `);

    await queryRunner.query(`
      REVOKE USAGE ON SCHEMA clinic_api
      FROM clinic_ops_runtime
    `);

    await queryRunner.query(`
      DROP SCHEMA clinic_api
    `);
  }
}
