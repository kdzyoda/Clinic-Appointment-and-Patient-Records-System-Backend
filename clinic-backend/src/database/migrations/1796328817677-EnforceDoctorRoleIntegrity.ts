import { MigrationInterface, QueryRunner } from 'typeorm';

export class EnforceDoctorRoleIntegrity1796328817677 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Prevent ordinary reassignment of existing staff roles.
    await queryRunner.query(`
        CREATE FUNCTION iam.prevent_user_role_change()
        RETURNS trigger
        LANGUAGE plpgsql
        SECURITY INVOKER
        SET search_path = pg_catalog, pg_temp
        AS $function$
        BEGIN
        IF NEW.role_id IS DISTINCT FROM OLD.role_id THEN
            RAISE EXCEPTION
            'Direct user role reassignment is prohibited'
            USING ERRCODE = '23514';
        END IF;

        RETURN NEW;
        END;
        $function$
    `);

    await queryRunner.query(`
        REVOKE ALL ON FUNCTION
        iam.prevent_user_role_change()
        FROM PUBLIC
    `);

    await queryRunner.query(`
        CREATE TRIGGER trg_users_prevent_role_change
        BEFORE UPDATE ON iam.users
        FOR EACH ROW
        EXECUTE FUNCTION iam.prevent_user_role_change()
    `);

    // Protect the identity of fixed system roles.
    await queryRunner.query(`
        CREATE FUNCTION iam.protect_system_role_identity()
        RETURNS trigger
        LANGUAGE plpgsql
        SECURITY INVOKER
        SET search_path = pg_catalog, pg_temp
        AS $function$
        BEGIN
        IF NEW.role_id IS DISTINCT FROM OLD.role_id
            OR NEW.name IS DISTINCT FROM OLD.name THEN
            RAISE EXCEPTION
            'System role identity cannot be modified'
            USING ERRCODE = '23514';
        END IF;

        RETURN NEW;
        END;
        $function$
    `);

    await queryRunner.query(`
        REVOKE ALL ON FUNCTION
        iam.protect_system_role_identity()
        FROM PUBLIC
    `);

    await queryRunner.query(`
        CREATE TRIGGER trg_roles_protect_identity
        BEFORE UPDATE ON iam.roles
        FOR EACH ROW
        EXECUTE FUNCTION iam.protect_system_role_identity()
    `);

    // Reject doctor profiles associated with non-doctor accounts.
    await queryRunner.query(`
        CREATE FUNCTION clinic.validate_doctor_account_role()
        RETURNS trigger
        LANGUAGE plpgsql
        SECURITY INVOKER
        SET search_path = pg_catalog, pg_temp
        AS $function$
        DECLARE
        assigned_role text;
        BEGIN
        SELECT r.name
        INTO assigned_role
        FROM iam.users AS u
        INNER JOIN iam.roles AS r
            ON r.role_id = u.role_id
        WHERE u.user_id = NEW.user_id;

        IF assigned_role IS DISTINCT FROM 'doctor' THEN
            RAISE EXCEPTION
            'Doctor profile requires a doctor-role account'
            USING ERRCODE = '23514';
        END IF;

        RETURN NEW;
        END;
        $function$
    `);

    await queryRunner.query(`
        REVOKE ALL ON FUNCTION
        clinic.validate_doctor_account_role()
        FROM PUBLIC
    `);

    await queryRunner.query(`
        CREATE TRIGGER trg_doctors_validate_account_role
        BEFORE INSERT OR UPDATE ON clinic.doctors
        FOR EACH ROW
        EXECUTE FUNCTION clinic.validate_doctor_account_role()
    `);

    // Validate existing records before accepting the migration.
    await queryRunner.query(`
        DO $validation$
        BEGIN
        IF EXISTS (
            SELECT 1
            FROM clinic.doctors AS d
            LEFT JOIN iam.users AS u
            ON u.user_id = d.user_id
            LEFT JOIN iam.roles AS r
            ON r.role_id = u.role_id
            WHERE r.name IS DISTINCT FROM 'doctor'
        ) THEN
            RAISE EXCEPTION
            'Existing doctor account role integrity violation'
            USING ERRCODE = '23514';
        END IF;
        END;
        $validation$
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
        DROP TRIGGER trg_doctors_validate_account_role
        ON clinic.doctors
    `);

    await queryRunner.query(`
        DROP FUNCTION
        clinic.validate_doctor_account_role()
        RESTRICT
    `);

    await queryRunner.query(`
        DROP TRIGGER trg_roles_protect_identity
        ON iam.roles
    `);

    await queryRunner.query(`
        DROP FUNCTION
        iam.protect_system_role_identity()
        RESTRICT
    `);

    await queryRunner.query(`
        DROP TRIGGER trg_users_prevent_role_change
        ON iam.users
    `);

    await queryRunner.query(`
        DROP FUNCTION
        iam.prevent_user_role_change()
        RESTRICT
    `);
  }
}
