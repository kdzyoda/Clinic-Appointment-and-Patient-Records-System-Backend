import 'reflect-metadata';

import MigrationDataSource from './data-sources/migration.data-source';

async function verifyMetadata(): Promise<void> {
  const expectedTables = [
    'iam.roles',
    'iam.users',
    'iam.permissions',
    'iam.role_permissions',
    'iam.refresh_sessions',
    'iam.mfa_credentials',
  ];

  try {
    await MigrationDataSource.initialize();

    const metadata = MigrationDataSource.entityMetadatas;

    const actualTables = metadata.map(
      (entity) => `${entity.schema}.${entity.tableName}`,
    );

    let passed = 0;

    console.log('IAM ENTITY METADATA VERIFICATION');
    console.log('----------------------------------------');

    for (const table of expectedTables) {
      if (actualTables.includes(table)) {
        console.log(`[PASS] ${table}`);
        passed++;
      } else {
        console.error(`[FAIL] ${table}`);
      }
    }

    console.log('----------------------------------------');
    console.log(`Registered entities: ${metadata.length}`);
    console.log(`Metadata tests passed: ${passed}/${expectedTables.length}`);

    if (
      passed !== expectedTables.length ||
      metadata.length !== expectedTables.length
    ) {
      process.exitCode = 1;
    }
  } catch (error: unknown) {
    console.error('[FAIL] TypeORM entity metadata initialization failed.');

    if (error instanceof Error) {
      console.error(`Error type: ${error.name}`);
    }

    process.exitCode = 1;
  } finally {
    if (MigrationDataSource.isInitialized) {
      await MigrationDataSource.destroy();
    }
  }
}

void verifyMetadata();
