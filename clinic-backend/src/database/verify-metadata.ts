import migrationDataSource from './data-sources/migration.data-source';

const expectedTables = [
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
];

async function verifyMetadata(): Promise<void> {
  try {
    await migrationDataSource.initialize();

    const actualTables = migrationDataSource.entityMetadatas.map(
      (metadata) => `${metadata.schema}.${metadata.tableName}`,
    );

    let passed = 0;

    console.log('IAM AND CLINIC ENTITY METADATA VERIFICATION');
    console.log('----------------------------------------');

    for (const expectedTable of expectedTables) {
      if (actualTables.includes(expectedTable)) {
        console.log(`[PASS] ${expectedTable}`);
        passed++;
      } else {
        console.error(`[FAIL] ${expectedTable}`);
      }
    }

    const unexpectedTables = actualTables.filter(
      (table) => !expectedTables.includes(table),
    );

    for (const unexpectedTable of unexpectedTables) {
      console.error(`[FAIL] Unexpected entity: ${unexpectedTable}`);
    }

    console.log('----------------------------------------');
    console.log(`Registered entities: ${actualTables.length}`);
    console.log(`Expected entities: ${expectedTables.length}`);
    console.log(`Metadata tests passed: ${passed}/${expectedTables.length}`);
    console.log(`Unexpected entities: ${unexpectedTables.length}`);
    console.log('----------------------------------------');

    if (
      passed !== expectedTables.length ||
      actualTables.length !== expectedTables.length ||
      unexpectedTables.length !== 0
    ) {
      process.exitCode = 1;
    }
  } catch (error: unknown) {
    const errorName = error instanceof Error ? error.name : 'UnknownError';

    console.error(`[FAIL] Metadata verification: ${errorName}`);

    process.exitCode = 1;
  } finally {
    if (migrationDataSource.isInitialized) {
      await migrationDataSource.destroy();
    }
  }
}

void verifyMetadata();
