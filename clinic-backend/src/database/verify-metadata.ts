import migrationDataSource from './data-sources/migration.data-source';

const expectedEntities = [
  // IAM schema
  'iam.roles',
  'iam.users',
  'iam.permissions',
  'iam.role_permissions',
  'iam.refresh_sessions',
  'iam.mfa_credentials',

  // Clinic schema
  'clinic.specialties',
  'clinic.doctors',
  'clinic.doctor_schedules',
  'clinic.patients',
  'clinic.appointment_statuses',
  'clinic.appointments',

  // Clinical schema
  'clinical.medical_records',
  'clinical.prescriptions',

  // Documents schema
  'documents.doctor_certificates',
  'documents.prescription_documents',
  'documents.prescription_document_contents',

  // Audit schema
  'audit.audit_logs',
  'audit.appointment_status_history',
];

async function main(): Promise<void> {
  try {
    await migrationDataSource.initialize();

    const registeredEntities = migrationDataSource.entityMetadatas.map(
      (metadata) => `${metadata.schema}.${metadata.tableName}`,
    );

    let passed = 0;

    console.log('CLINIQ ALL DATABASE ENTITY METADATA VERIFICATION');
    console.log('----------------------------------------');

    for (const expected of expectedEntities) {
      if (registeredEntities.includes(expected)) {
        console.log(`[PASS] ${expected}`);
        passed++;
      } else {
        console.error(`[FAIL] ${expected}`);
      }
    }

    const unexpectedEntities = registeredEntities.filter(
      (entity) => !expectedEntities.includes(entity),
    );

    for (const unexpected of unexpectedEntities) {
      console.error(`[UNEXPECTED] ${unexpected}`);
    }

    console.log('----------------------------------------');
    console.log(`Registered entities: ${registeredEntities.length}`);
    console.log(`Expected entities: ${expectedEntities.length}`);
    console.log(`Metadata tests passed: ${passed}/${expectedEntities.length}`);
    console.log(`Unexpected entities: ${unexpectedEntities.length}`);
    console.log('----------------------------------------');

    if (
      passed !== expectedEntities.length ||
      registeredEntities.length !== expectedEntities.length ||
      unexpectedEntities.length !== 0
    ) {
      process.exitCode = 1;
    }
  } catch (error: unknown) {
    console.error('[FAIL] Entity metadata verification failed.');

    if (error instanceof Error) {
      console.error('Error type:', error.name);
    }

    process.exitCode = 1;
  } finally {
    if (migrationDataSource.isInitialized) {
      await migrationDataSource.destroy();
    }
  }
}

void main();
