import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateIamSchema1796321578954 implements MigrationInterface {
  name = 'CreateIamSchema1796321578954';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "iam"."roles" ("role_id" integer GENERATED ALWAYS AS IDENTITY NOT NULL, "name" character varying(30) NOT NULL, "description" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_648e3f5447f725579d7d4ffdfb7" UNIQUE ("name"), CONSTRAINT "ck_roles_name" CHECK ("name" IN ('admin', 'doctor', 'receptionist')), CONSTRAINT "PK_09f4c8130b54f35925588a37b6a" PRIMARY KEY ("role_id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "iam"."users" ("user_id" integer GENERATED ALWAYS AS IDENTITY NOT NULL, "role_id" integer NOT NULL, "first_name" character varying(100) NOT NULL, "last_name" character varying(100) NOT NULL, "email" character varying(255) NOT NULL, "password_hash" character varying(255) NOT NULL, "is_active" boolean NOT NULL DEFAULT true, "last_login_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"), CONSTRAINT "ck_users_email_lowercase" CHECK ("email" = lower("email")), CONSTRAINT "PK_96aac72f1574b88752e9fb00089" PRIMARY KEY ("user_id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "iam"."permissions" ("permission_id" integer GENERATED ALWAYS AS IDENTITY NOT NULL, "code" character varying(100) NOT NULL, "description" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_8dad765629e83229da6feda1c1d" UNIQUE ("code"), CONSTRAINT "PK_1717db2235a5b169822e7f753b1" PRIMARY KEY ("permission_id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "iam"."role_permissions" ("role_id" integer NOT NULL, "permission_id" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_25d24010f53bb80b78e412c9656" PRIMARY KEY ("role_id", "permission_id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "iam"."refresh_sessions" ("session_id" uuid NOT NULL DEFAULT gen_random_uuid(), "session_family_id" uuid NOT NULL, "user_id" integer NOT NULL, "refresh_token_hash" character varying(255) NOT NULL, "ip_address" inet, "user_agent" text, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "family_expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "mfa_verified_at" TIMESTAMP WITH TIME ZONE, "last_used_at" TIMESTAMP WITH TIME ZONE, "revoked_at" TIMESTAMP WITH TIME ZONE, "revocation_reason" character varying(100), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_2bee2035a0012c4c0c7dea5d4d3" UNIQUE ("refresh_token_hash"), CONSTRAINT "ck_refresh_session_expiry" CHECK ("expires_at" <= "family_expires_at"), CONSTRAINT "PK_211c932c84bc7f7ec077a74cf9d" PRIMARY KEY ("session_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_refresh_sessions_family" ON "iam"."refresh_sessions"  ("session_family_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_refresh_sessions_user" ON "iam"."refresh_sessions"  ("user_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "iam"."mfa_credentials" ("mfa_id" integer GENERATED ALWAYS AS IDENTITY NOT NULL, "user_id" integer NOT NULL, "secret_encrypted" text NOT NULL, "recovery_code_hashes" jsonb NOT NULL DEFAULT '[]'::jsonb, "last_used_time_step" bigint, "is_enabled" boolean NOT NULL DEFAULT false, "verified_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "REL_0ca6f45273b8b2d2b6f98729d5" UNIQUE ("user_id"), CONSTRAINT "PK_bf04a029a7fa7374dc14281ab15" PRIMARY KEY ("mfa_id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "iam"."users" ADD CONSTRAINT "FK_a2cecd1a3531c0b041e29ba46e1" FOREIGN KEY ("role_id") REFERENCES "iam"."roles"("role_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "iam"."role_permissions" ADD CONSTRAINT "FK_178199805b901ccd220ab7740ec" FOREIGN KEY ("role_id") REFERENCES "iam"."roles"("role_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "iam"."role_permissions" ADD CONSTRAINT "FK_17022daf3f885f7d35423e9971e" FOREIGN KEY ("permission_id") REFERENCES "iam"."permissions"("permission_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "iam"."refresh_sessions" ADD CONSTRAINT "FK_a7ab4fd82c654c85b9de53d971a" FOREIGN KEY ("user_id") REFERENCES "iam"."users"("user_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "iam"."mfa_credentials" ADD CONSTRAINT "FK_0ca6f45273b8b2d2b6f98729d58" FOREIGN KEY ("user_id") REFERENCES "iam"."users"("user_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "iam"."mfa_credentials" DROP CONSTRAINT "FK_0ca6f45273b8b2d2b6f98729d58"`,
    );
    await queryRunner.query(
      `ALTER TABLE "iam"."refresh_sessions" DROP CONSTRAINT "FK_a7ab4fd82c654c85b9de53d971a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "iam"."role_permissions" DROP CONSTRAINT "FK_17022daf3f885f7d35423e9971e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "iam"."role_permissions" DROP CONSTRAINT "FK_178199805b901ccd220ab7740ec"`,
    );
    await queryRunner.query(
      `ALTER TABLE "iam"."users" DROP CONSTRAINT "FK_a2cecd1a3531c0b041e29ba46e1"`,
    );
    await queryRunner.query(`DROP TABLE "iam"."mfa_credentials"`);
    await queryRunner.query(`DROP INDEX "iam"."ix_refresh_sessions_user"`);
    await queryRunner.query(`DROP INDEX "iam"."ix_refresh_sessions_family"`);
    await queryRunner.query(`DROP TABLE "iam"."refresh_sessions"`);
    await queryRunner.query(`DROP TABLE "iam"."role_permissions"`);
    await queryRunner.query(`DROP TABLE "iam"."permissions"`);
    await queryRunner.query(`DROP TABLE "iam"."users"`);
    await queryRunner.query(`DROP TABLE "iam"."roles"`);
  }
}
