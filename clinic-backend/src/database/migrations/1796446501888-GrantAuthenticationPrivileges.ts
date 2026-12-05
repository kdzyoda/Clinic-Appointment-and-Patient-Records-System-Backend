import { MigrationInterface, QueryRunner } from 'typeorm';

export class GrantAuthenticationPrivileges1796446501888 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      GRANT USAGE ON SCHEMA iam
      TO clinic_auth_runtime
    `);

    await queryRunner.query(`
      GRANT SELECT ON TABLE
        iam.users,
        iam.roles,
        iam.permissions,
        iam.role_permissions
      TO clinic_auth_runtime
    `);

    await queryRunner.query(`
      GRANT UPDATE (
        last_login_at,
        updated_at
      )
      ON TABLE iam.users
      TO clinic_auth_runtime
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      REVOKE UPDATE (
        last_login_at,
        updated_at
      )
      ON TABLE iam.users
      FROM clinic_auth_runtime
    `);

    await queryRunner.query(`
      REVOKE SELECT ON TABLE
        iam.users,
        iam.roles,
        iam.permissions,
        iam.role_permissions
      FROM clinic_auth_runtime
    `);

    await queryRunner.query(`
      REVOKE USAGE ON SCHEMA iam
      FROM clinic_auth_runtime
    `);
  }
}
