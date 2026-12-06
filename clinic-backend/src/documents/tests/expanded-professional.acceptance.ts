import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PDFDocument } from 'pdf-lib';

import { PrescriptionPdfRenderer } from '../renderers/prescription-pdf.renderer';

import type { PrescriptionDocumentData } from '../interfaces/prescription-document.interface';

async function main(): Promise<void> {
  const localAppData = process.env.LOCALAPPDATA;

  if (!localAppData) {
    throw new Error('LOCALAPPDATA is unavailable');
  }

  const outputDir = join(
    localAppData,
    'ClinicBackend',
    'generated-prescriptions',
    'expanded-professional-tests',
  );

  await mkdir(outputDir, { recursive: true });

  const renderer = new PrescriptionPdfRenderer();

  const baseline: PrescriptionDocumentData = {
    medicalRecordId: 38,
    appointmentId: 162,
    finalizedAt: '2026-12-06T22:30:00+08:00',
    scheduledAt: '2026-12-07T10:00:00+08:00',

    knownAllergies: 'No known allergies',

    prescriptionNotes: 'Routine follow-up in four weeks.',

    patient: {
      patientId: 30,
      patientNumber: 'P-CBE1DE7E841813BFC7012995',
      firstName: 'Isabella Celeste',
      lastName: 'Villareal',
      dateOfBirth: '1978-09-18',
      gender: 'Female',
    },

    doctor: {
      doctorId: 35,
      firstName: 'Synthetic',
      lastName: 'Doctor',
      licenseNumber: 'SYNTHETIC-DEV-001',
      specialty: 'General Medicine',
    },

    prescriptions: [
      {
        prescriptionId: 21,
        medicationName: 'Amlodipine 5 mg tablet',
        dosage: 'Take one tablet orally',
        frequency: 'Once daily',
        duration: '30 days',
        quantity: '30 tablets',
        instructions: 'Take at the same time each day.',
      },
    ],
  };

  let passed = 0;

  async function test(
    name: string,
    filename: string,
    data: PrescriptionDocumentData,
    minPages: number,
    maxPages: number,
  ): Promise<void> {
    const buffer = await renderer.render(data);

    assert.ok(buffer.length > 100);

    assert.equal(buffer.subarray(0, 5).toString('ascii'), '%PDF-');

    const pdf = await PDFDocument.load(buffer);

    const pages = pdf.getPageCount();

    assert.ok(
      pages >= minPages && pages <= maxPages,
      `Unexpected page count: ${pages}`,
    );

    const contentHash = createHash('sha256').update(buffer).digest('hex');

    await writeFile(join(outputDir, filename), buffer);

    passed++;

    console.log(`[PASS ${passed}] ${name}`);
    console.log(`Pages: ${pages}`);
    console.log(`Bytes: ${buffer.length}`);
    console.log(`SHA256: ${contentHash}`);
    console.log(`File: ${filename}`);
  }

  // TEST 1: Complete professional prescription.

  await test(
    'Complete non-null professional prescription',
    'expanded-01-complete.pdf',
    baseline,
    1,
    1,
  );

  // TEST 2: Historical nullable clinical fields.

  const nullable = structuredClone(baseline);

  nullable.knownAllergies = null;
  nullable.prescriptionNotes = null;
  nullable.prescriptions[0].quantity = null;
  nullable.prescriptions[0].instructions = null;

  await test(
    'Nullable clinical field compatibility',
    'expanded-02-nullable.pdf',
    nullable,
    1,
    1,
  );

  // TEST 3: Multiple medications.

  const multiple = structuredClone(baseline);

  for (let index = 0; index < 2; index++) {
    multiple.prescriptions.push({
      prescriptionId: 9100 + index,
      medicationName: `Synthetic Medication ${index + 2}`,
      dosage: 'Synthetic dosage',
      frequency: 'Synthetic frequency',
      duration: 'Synthetic duration',
      quantity: '10 test units',
      instructions: 'Academic layout testing only.',
    });
  }

  await test(
    'Multiple medications with quantities',
    'expanded-03-multiple.pdf',
    multiple,
    1,
    3,
  );

  // TEST 4: Long clinical information.

  const longClinical = structuredClone(baseline);

  longClinical.knownAllergies =
    'Synthetic allergy information for layout testing. '.repeat(15).trim();

  longClinical.prescriptionNotes =
    'Additional fictional notes for academic pagination testing. '
      .repeat(25)
      .trim();

  await test(
    'Long clinical information rendering',
    'expanded-04-long-clinical.pdf',
    longClinical,
    1,
    4,
  );

  // TEST 5: Long physician and patient information.

  const longNames = structuredClone(baseline);

  longNames.doctor.firstName = 'Aurelio Sebastian Alejandro';

  longNames.doctor.lastName = 'Monteverde Villanueva';

  longNames.patient.firstName = 'Isabella Celeste Gabriella';

  longNames.patient.lastName = 'Villareal De Los Santos';

  await test(
    'Long profile information and signature spacing',
    'expanded-05-long-names.pdf',
    longNames,
    1,
    3,
  );

  // TEST 6: Extended multi-page prescription.

  const multiPage = structuredClone(baseline);

  multiPage.prescriptions = Array.from({ length: 15 }, (_, index) => ({
    prescriptionId: 9200 + index,
    medicationName: `Synthetic Medication ${index + 1}`,
    dosage: 'Synthetic test dosage',
    frequency: 'Synthetic test frequency',
    duration: 'Synthetic test duration',
    quantity: '30 test units',
    instructions: 'Fictional data for pagination testing only.',
  }));

  await test(
    'Extended multi-page prescription',
    'expanded-06-multi-page.pdf',
    multiPage,
    2,
    6,
  );

  console.log('========================================');

  console.log(`EXPANDED PROFESSIONAL TESTS: ${passed}/6 PASS`);

  console.log(`Output directory: ${outputDir}`);

  console.log('Database modifications: NONE');
  console.log('Visual inspection: REQUIRED');

  console.log('========================================');
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
