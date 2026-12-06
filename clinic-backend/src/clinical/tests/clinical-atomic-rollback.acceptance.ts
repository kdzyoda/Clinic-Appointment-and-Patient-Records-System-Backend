import { HttpException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import assert from 'node:assert/strict';

import { AppModule } from '../../app.module';
import { MedicalRecordService } from '../medical-record.service';
import { PrescriptionService } from '../prescription.service';

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  let passed = 0;

  function pass(name: string): void {
    passed++;
    console.log(`[PASS] ${name}`);
  }

  async function expectBadRequest(
    operation: () => Promise<unknown>,
    name: string,
  ): Promise<void> {
    await assert.rejects(
      operation,
      (error: unknown) =>
        error instanceof HttpException && error.getStatus() === 400,
      name,
    );

    pass(name);
  }

  try {
    const medicalRecords = app.get(MedicalRecordService);
    const prescriptions = app.get(PrescriptionService);

    const actorId = 59;
    const appointmentId = 162;
    const recordId = 38;
    const prescriptionId = 21;

    const baselineRecord = await medicalRecords.get(actorId, appointmentId);

    const baselinePrescriptions = await prescriptions.list(actorId, recordId);

    assert.equal(baselineRecord.medical_record_id, recordId);

    assert.equal(baselineRecord.author_doctor_id, 35);

    assert.equal(baselineRecord.finalized_at, null);

    assert.equal(baselineRecord.known_allergies, 'No known allergies');

    assert.equal(
      baselineRecord.prescription_notes,
      'Routine follow-up in four weeks.',
    );

    assert.equal(baselinePrescriptions.count, 1);

    assert.equal(baselinePrescriptions.data[0].prescription_id, prescriptionId);

    assert.equal(baselinePrescriptions.data[0].quantity, '30 tablets');

    pass('Professional demonstration baseline verified');

    // TEST 2:
    // The original notes update is valid.
    // The supplemental encrypted allergy exceeds
    // the PostgreSQL ciphertext size constraint.

    await expectBadRequest(
      () =>
        medicalRecords.update(actorId, recordId, {
          notes: 'Temporary rollback test notes',
          knownAllergies: 'A'.repeat(5000),
        }),
      'Combined medical record update rejected',
    );

    // TEST 3:
    // The entire medical record, including its
    // update timestamp, must remain unchanged.

    const recordAfterFailure = await medicalRecords.get(actorId, appointmentId);

    assert.deepStrictEqual(recordAfterFailure, baselineRecord);

    pass('Medical record transaction rolled back');

    // TEST 4:
    // The instruction update is valid.
    // The supplemental quantity exceeds
    // its encrypted database size constraint.

    await expectBadRequest(
      () =>
        prescriptions.update(actorId, prescriptionId, {
          instructions: 'Temporary rollback test instruction',
          quantity: 'Q'.repeat(1000),
        }),
      'Combined prescription update rejected',
    );

    // TEST 5:
    // Both prescription fields and timestamps
    // must remain unchanged.

    const prescriptionsAfterUpdate = await prescriptions.list(
      actorId,
      recordId,
    );

    assert.deepStrictEqual(prescriptionsAfterUpdate, baselinePrescriptions);

    pass('Prescription update transaction rolled back');

    // TEST 6:
    // The base prescription creation is valid.
    // The supplemental quantity must fail.

    await expectBadRequest(
      () =>
        prescriptions.create(actorId, recordId, {
          medicationName: 'Synthetic rollback fixture',
          dosage: 'Synthetic test dosage',
          frequency: 'Synthetic test frequency',
          duration: 'Synthetic test duration',
          instructions: 'Academic rollback testing only',
          quantity: 'Q'.repeat(1000),
        }),
      'Combined prescription creation rejected',
    );

    // TEST 7:
    // No partially created prescription may remain.

    const prescriptionsAfterCreate = await prescriptions.list(
      actorId,
      recordId,
    );

    assert.deepStrictEqual(prescriptionsAfterCreate, baselinePrescriptions);

    pass('Prescription creation transaction rolled back');

    // TEST 8:
    // Final integrity checkpoint.

    const finalRecord = await medicalRecords.get(actorId, appointmentId);

    const finalPrescriptions = await prescriptions.list(actorId, recordId);

    assert.deepStrictEqual(finalRecord, baselineRecord);

    assert.deepStrictEqual(finalPrescriptions, baselinePrescriptions);

    pass('Original professional demonstration preserved');

    console.log('========================================');
    console.log(`CLINICAL ATOMIC ROLLBACK: ${passed}/8 PASS`);
    console.log('========================================');
  } finally {
    await app.close();
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
