import 'reflect-metadata';

import { DataSource } from 'typeorm';

import { createRuntimeDatabaseOptions } from '../config/database.config';

import {
  RUNTIME_ACCOUNTS,
  RuntimeAccount,
  loadEnvironment,
} from '../config/env.validation';

interface ConnectionIdentity {
  username: string;
  database_name: string;
}

interface PrivilegeRow {
  privilege_key: string;
}

const protectedSchemas = [
  'clinic_api',
  'iam',
  'clinic',
  'clinical',
  'documents',
  'audit',
  'analytics',
  'public',
];

const expectedAuthPrivileges = new Set<string>([
  'schema:iam:USAGE',

  'table:iam.users:SELECT',
  'table:iam.roles:SELECT',
  'table:iam.permissions:SELECT',
  'table:iam.role_permissions:SELECT',

  'column:iam.users.last_login_at:UPDATE',
  'column:iam.users.updated_at:UPDATE',
]);

const expectedOpsPrivileges = new Set<string>([
  'schema:clinic_api:USAGE',
  'function:clinic_api.list_specialties():EXECUTE',
  'function:clinic_api.reschedule_appointment(p_actor_id integer, p_appointment_id integer, p_scheduled_at timestamp with time zone):EXECUTE',
  'function:clinic_api.transition_appointment(p_actor_id integer, p_appointment_id integer, p_action text):EXECUTE',
  'function:clinic_api.book_appointment(p_actor_id integer, p_patient_id integer, p_doctor_id integer, p_scheduled_at timestamp with time zone, p_reason text):EXECUTE',
  'function:clinic_api.list_appointments(p_actor_id integer, p_limit integer, p_offset integer):EXECUTE',
  'function:clinic_api.register_patient(p_actor_id integer, p_number text, p_first_name text, p_last_name text, p_dob date, p_gender text, p_phone text, p_address text):EXECUTE',
  'function:clinic_api.list_patients(p_actor_id integer, p_limit integer, p_offset integer):EXECUTE',
  'function:clinic_api.get_patient(p_actor_id integer, p_patient_id integer):EXECUTE',
  'function:clinic_api.update_patient(p_actor_id integer, p_patient_id integer, p_first_name text, p_last_name text, p_dob date, p_gender text, p_phone text, p_address text, p_set_phone boolean, p_set_address boolean):EXECUTE',
  'function:clinic_api.list_doctors():EXECUTE',
  'function:clinic_api.list_doctor_schedules(p_doctor_id integer):EXECUTE',
  'function:clinic_api.list_appointment_statuses():EXECUTE',
]);

const expectedClinicalPrivileges = new Set<string>([
  'function:clinic_api.update_prescription_record_details(p_actor_id integer, p_record_id integer, p_known_allergies text, p_prescription_notes text, p_set_allergies boolean, p_set_prescription_notes boolean):EXECUTE',
  'function:clinic_api.update_prescription_quantity(p_actor_id integer, p_prescription_id integer, p_quantity text):EXECUTE',
  'function:clinic_api.get_prescription_record_details(p_actor_id integer, p_record_id integer):EXECUTE',
  'function:clinic_api.create_prescription(p_actor_id integer, p_record_id integer, p_medication_name text, p_dosage text, p_frequency text, p_duration text, p_instructions text):EXECUTE',
  'function:clinic_api.list_prescriptions(p_actor_id integer, p_record_id integer):EXECUTE',
  'function:clinic_api.update_prescription(p_actor_id integer, p_prescription_id integer, p_medication_name text, p_dosage text, p_frequency text, p_duration text, p_instructions text, p_set_instructions boolean):EXECUTE',
  'function:clinic_api.delete_prescription(p_actor_id integer, p_prescription_id integer):EXECUTE',
  'schema:clinic_api:USAGE',
  'function:clinic_api.create_medical_record(p_actor_id integer, p_appointment_id integer, p_diagnosis text, p_treatment text, p_notes text):EXECUTE',
  'function:clinic_api.get_medical_record(p_actor_id integer, p_appointment_id integer):EXECUTE',
  'function:clinic_api.update_medical_record(p_actor_id integer, p_record_id integer, p_diagnosis text, p_treatment text, p_notes text, p_set_diagnosis boolean, p_set_treatment boolean, p_set_notes boolean):EXECUTE',
  'function:clinic_api.finalize_medical_record(p_actor_id integer, p_record_id integer):EXECUTE',
]);

const expectedDocumentPrivileges = new Set<string>([
  'schema:clinic_api:USAGE',
  'function:clinic_api.get_prescription_document_data(p_actor_id integer, p_record_id integer):EXECUTE',
  'function:clinic_api.get_signing_certificate(p_actor_id integer, p_record_id integer, p_certificate_id integer):EXECUTE',
  'function:clinic_api.create_prescription_document_draft(p_actor_id integer, p_record_id integer, p_certificate_id integer, p_content_hash text):EXECUTE',
  'function:clinic_api.complete_prescription_document_signing(p_actor_id integer, p_document_id uuid, p_certificate_id integer, p_content_hash text):EXECUTE',
  'function:clinic_api.get_signed_prescription_document(p_actor_id integer, p_document_id uuid):EXECUTE',
  'function:clinic_api.complete_prescription_document_with_content(p_actor_id integer, p_document_id uuid, p_certificate_id integer, p_content_hash text, p_pdf_bytes bytea):EXECUTE',
  'function:clinic_api.get_signed_prescription_content(p_actor_id integer, p_document_id uuid):EXECUTE',
]);

const expectedAnalyticsPrivileges = new Set<string>([
  'schema:clinic_api:USAGE',
  'function:clinic_api.get_analytics_report(p_actor_id integer, p_report text, p_from date, p_to date):EXECUTE',
  'function:clinic_api.get_security_events_summary(p_actor_id integer, p_from date, p_to date):EXECUTE',
]);

const expectedAuditWriterPrivileges = new Set<string>([
  'schema:clinic_api:USAGE',
  'function:clinic_api.record_auth_event(p_actor_id integer, p_event text):EXECUTE',
]);

const expectedAuditReaderPrivileges = new Set<string>([
  'schema:clinic_api:USAGE',
  'function:clinic_api.list_audit_events(p_actor_id integer, p_limit integer, p_offset integer):EXECUTE',
  'function:clinic_api.get_appointment_status_history(p_actor_id integer, p_appointment_id integer):EXECUTE',
]);

function expectedPrivileges(
  account: RuntimeAccount,
  databaseName: string,
): Set<string> {
  if (account === 'AUDIT_WRITER') {
    return new Set(expectedAuditWriterPrivileges);
  }

  if (account === 'AUDIT_READER') {
    return new Set(expectedAuditReaderPrivileges);
  }

  if (account === 'ANALYTICS') {
    return new Set(expectedAnalyticsPrivileges);
  }

  if (account === 'DOCUMENT') {
    const privileges = new Set(expectedDocumentPrivileges);

    if (databaseName === 'clinic_db_demo') {
      privileges.delete(
        'function:clinic_api.complete_prescription_document_signing(p_actor_id integer, p_document_id uuid, p_certificate_id integer, p_content_hash text):EXECUTE',
      );
    }

    return privileges;
  }

  if (account === 'AUTH') {
    return new Set(expectedAuthPrivileges);
  }

  if (account === 'OPS') {
    return new Set(expectedOpsPrivileges);
  }

  if (account === 'CLINICAL') {
    return new Set(expectedClinicalPrivileges);
  }

  return new Set<string>();
}

async function verifyAccount(
  account: RuntimeAccount,
  expectedUsername: string,
  env: ReturnType<typeof loadEnvironment>,
): Promise<boolean> {
  const source = new DataSource(createRuntimeDatabaseOptions(account, env));

  try {
    await source.initialize();

    const identityRows = await source.query<ConnectionIdentity[]>(`
      SELECT
        current_user AS username,
        current_database() AS database_name
    `);

    const identity = identityRows[0];

    if (
      identity.username !== expectedUsername ||
      identity.database_name !== env.DB_NAME
    ) {
      console.error(`[FAIL] ${account}: connection identity mismatch`);
      return false;
    }

    const rows = await source.query<PrivilegeRow[]>(
      `
      SELECT
        'schema:' || n.nspname || ':' || p.privilege
          AS privilege_key
      FROM pg_namespace n
      CROSS JOIN (
        VALUES ('USAGE'), ('CREATE')
      ) AS p(privilege)
      WHERE n.nspname = ANY($1::text[])
        AND has_schema_privilege(
          current_user,
          n.oid,
          p.privilege
        )

      UNION ALL

      SELECT
        'table:' || n.nspname || '.' ||
        c.relname || ':' || p.privilege
      FROM pg_class c
      JOIN pg_namespace n
        ON n.oid = c.relnamespace
      CROSS JOIN (
        VALUES
          ('SELECT'),
          ('INSERT'),
          ('UPDATE'),
          ('DELETE'),
          ('TRUNCATE'),
          ('REFERENCES'),
          ('TRIGGER'),
          ('MAINTAIN')
      ) AS p(privilege)
      WHERE n.nspname = ANY($1::text[])
        AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
        AND has_table_privilege(
          current_user,
          c.oid,
          p.privilege
        )

      UNION ALL

      SELECT
        'column:' || n.nspname || '.' ||
        c.relname || '.' || a.attname ||
        ':' || p.privilege
      FROM pg_attribute a
      JOIN pg_class c
        ON c.oid = a.attrelid
      JOIN pg_namespace n
        ON n.oid = c.relnamespace
      CROSS JOIN (
        VALUES
          ('SELECT'),
          ('INSERT'),
          ('UPDATE'),
          ('REFERENCES')
      ) AS p(privilege)
      WHERE n.nspname = ANY($1::text[])
        AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
        AND a.attnum > 0
        AND NOT a.attisdropped
        AND has_column_privilege(
          current_user,
          c.oid,
          a.attnum,
          p.privilege
        )
        AND NOT has_table_privilege(
          current_user,
          c.oid,
          p.privilege
        )

      UNION ALL

      SELECT
        'sequence:' || n.nspname || '.' ||
        c.relname || ':' || p.privilege
      FROM pg_class c
      JOIN pg_namespace n
        ON n.oid = c.relnamespace
      CROSS JOIN (
        VALUES ('USAGE'), ('SELECT'), ('UPDATE')
      ) AS p(privilege)
      WHERE n.nspname = ANY($1::text[])
        AND c.relkind = 'S'
        AND has_sequence_privilege(
          current_user,
          c.oid,
          p.privilege
        )

      UNION ALL

      SELECT
        'function:' || n.nspname || '.' ||
        f.proname || '(' ||
        pg_get_function_identity_arguments(f.oid) ||
        '):EXECUTE'
      FROM pg_proc f
      JOIN pg_namespace n
        ON n.oid = f.pronamespace
      WHERE n.nspname = ANY($1::text[])
        AND has_function_privilege(
          current_user,
          f.oid,
          'EXECUTE'
        )
        AND (
          has_schema_privilege(
            current_user,
            n.oid,
            'USAGE'
          )
          OR NOT EXISTS (
            SELECT 1
            FROM pg_depend d
            JOIN pg_extension e
              ON e.oid = d.refobjid
            WHERE d.classid = 'pg_proc'::regclass
              AND d.objid = f.oid
              AND d.refclassid = 'pg_extension'::regclass
              AND d.deptype = 'e'
              AND e.extname = 'btree_gist'
              AND n.nspname = 'clinic'
          )
        )

      UNION ALL

      SELECT
        'database:' || current_database() ||
        ':' || p.privilege
      FROM (
        VALUES ('CREATE'), ('TEMP')
      ) AS p(privilege)
      WHERE has_database_privilege(
        current_user,
        current_database(),
        p.privilege
      )

      ORDER BY privilege_key
      `,
      [protectedSchemas],
    );

    const actual = new Set(rows.map((row) => row.privilege_key));

    const expected = expectedPrivileges(account, env.DB_NAME);

    const unexpected = [...actual].filter(
      (privilege) => !expected.has(privilege),
    );

    const missing = [...expected].filter((privilege) => !actual.has(privilege));

    const passed = unexpected.length === 0 && missing.length === 0;

    console.log('----------------------------------------');
    console.log(`[${passed ? 'PASS' : 'FAIL'}] ${account}`);
    console.log(`Username: ${identity.username}`);
    console.log(`Expected privileges: ${expected.size}`);
    console.log(`Actual privileges: ${actual.size}`);
    console.log(`Unexpected privileges: ${unexpected.length}`);
    console.log(`Missing privileges: ${missing.length}`);

    for (const privilege of unexpected) {
      console.error(`  UNEXPECTED: ${privilege}`);
    }

    for (const privilege of missing) {
      console.error(`  MISSING: ${privilege}`);
    }

    return passed;
  } catch {
    console.error(`[FAIL] ${account}: verification query failed`);
    return false;
  } finally {
    if (source.isInitialized) {
      await source.destroy();
    }
  }
}

async function main(): Promise<void> {
  const env = loadEnvironment('runtime');

  let passed = 0;

  const accounts = Object.entries(RUNTIME_ACCOUNTS) as [
    RuntimeAccount,
    string,
  ][];

  for (const [account, username] of accounts) {
    if (await verifyAccount(account, username, env)) {
      passed++;
    }
  }

  console.log('========================================');
  console.log(`RUNTIME PRIVILEGE TESTS PASSED: ${passed}/${accounts.length}`);
  console.log('========================================');

  if (passed !== accounts.length) {
    process.exitCode = 1;
  }
}

main().catch(() => {
  console.error('[FAIL] Runtime privilege verification failed');
  process.exitCode = 1;
});
