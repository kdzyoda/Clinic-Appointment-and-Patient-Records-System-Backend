import { PDFDocument } from 'pdf-lib';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { PrescriptionPdfRenderer } from '../renderers/prescription-pdf.renderer';

import type {
  PrescriptionDocumentData,
  PrescriptionDocumentItem,
} from '../interfaces/prescription-document.interface';

async function main(): Promise<void> {
  const renderer = new PrescriptionPdfRenderer();

  const localAppData = process.env.LOCALAPPDATA;

  if (!localAppData) {
    throw new Error('LOCALAPPDATA unavailable.');
  }

  const outputDir = join(
    localAppData,
    'ClinicBackend',
    'generated-prescriptions',
    'renderer-tests',
  );

  mkdirSync(outputDir, { recursive: true });

  const baseItem: PrescriptionDocumentItem = {
    prescriptionId: 1,
    medicationName: 'Synthetic Medication A',
    dosage: 'Synthetic dosage',
    frequency: 'Synthetic frequency',
    duration: 'Synthetic duration',
    instructions: 'Academic testing only.',
  };

  const fixture: PrescriptionDocumentData = {
    medicalRecordId: 9001,
    appointmentId: 9001,
    finalizedAt: '2026-12-06T02:00:00+08:00',
    patient: {
      patientId: 9001,
      patientNumber: 'SYNTHETIC-TEST-001',
      firstName: 'Synthetic',
      lastName: 'Test Patient',
      dateOfBirth: '2000-01-15',
    },
    doctor: {
      doctorId: 35,
      firstName: 'Synthetic',
      lastName: 'Doctor',
      licenseNumber: 'SYNTHETIC-DEV-001',
    },
    prescriptions: [baseItem],
  };

  let passed = 0;

  const check = async (
    label: string,
    filename: string,
    data: PrescriptionDocumentData,
    minPages: number,
    maxPages: number,
  ): Promise<void> => {
    const buffer = await renderer.render(data);

    if (
      buffer.length < 100 ||
      buffer.subarray(0, 5).toString('ascii') !== '%PDF-'
    ) {
      throw new Error(`Invalid PDF: ${label}`);
    }

    const pdf = await PDFDocument.load(buffer);

    const pageCount = pdf.getPageCount();

    if (pageCount < minPages || pageCount > maxPages) {
      throw new Error(`Unexpected page count for ${label}: ${pageCount}`);
    }

    for (const page of pdf.getPages()) {
      const { width, height } = page.getSize();

      if (Math.abs(width - 595.28) > 1 || Math.abs(height - 841.89) > 1) {
        throw new Error(`Unexpected paper size: ${label}`);
      }
    }

    const hash = createHash('sha256').update(buffer).digest('hex');

    writeFileSync(join(outputDir, filename), buffer);

    passed++;

    console.log(`[PASS ${passed}] ${label}`);
    console.log('Pages:', pageCount);
    console.log('Bytes:', buffer.length);
    console.log('SHA256:', hash);
  };

  await check(
    'Single medication rendering',
    'test-01-single-medication.pdf',
    fixture,
    1,
    1,
  );

  await check(
    'Multiple medication rendering',
    'test-02-multiple-medications.pdf',
    {
      ...fixture,
      prescriptions: Array.from({ length: 3 }, (_, index) => ({
        ...baseItem,
        prescriptionId: index + 1,
        medicationName: `Synthetic Medication ${index + 1}`,
      })),
    },
    1,
    3,
  );

  await check(
    'Long patient and doctor names',
    'test-03-long-names.pdf',
    {
      ...fixture,
      patient: {
        ...fixture.patient,
        firstName: 'Synthetic Alexandra Catherine',
        lastName: 'Extended Demonstration Patient',
      },
      doctor: {
        ...fixture.doctor,
        firstName: 'Synthetic Christopher',
        lastName: 'Extended Demonstration Doctor',
      },
    },
    1,
    3,
  );

  await check(
    'Long medication instructions',
    'test-04-long-instructions.pdf',
    {
      ...fixture,
      prescriptions: [
        {
          ...baseItem,
          instructions:
            'Synthetic academic instruction for pagination testing. '
              .repeat(30)
              .trim(),
        },
      ],
    },
    1,
    4,
  );

  await check(
    'Multi-page prescription rendering',
    'test-05-pagination.pdf',
    {
      ...fixture,
      prescriptions: Array.from({ length: 15 }, (_, index) => ({
        ...baseItem,
        prescriptionId: index + 1,
        medicationName: `Synthetic Medication ${index + 1}`,
      })),
    },
    2,
    10,
  );

  await check(
    'Nullable medication instructions',
    'test-06-null-instructions.pdf',
    {
      ...fixture,
      prescriptions: [
        {
          ...baseItem,
          instructions: null,
        },
      ],
    },
    1,
    1,
  );

  console.log('========================================');
  console.log(`RENDERER STRUCTURAL TESTS: ${passed}/6 PASS`);
  console.log('Output directory:', outputDir);
  console.log('Visual inspection: REQUIRED');
  console.log('========================================');

  if (passed !== 6) {
    throw new Error('Incomplete renderer tests.');
  }
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Renderer acceptance failed.',
  );

  process.exitCode = 1;
});
