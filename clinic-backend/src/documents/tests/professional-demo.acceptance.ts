import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { PDFDocument } from 'pdf-lib';

import { PrescriptionPdfRenderer } from '../renderers/prescription-pdf.renderer';

import type { PrescriptionDocumentData } from '../interfaces/prescription-document.interface';

async function main(): Promise<void> {
  const localAppData = process.env.LOCALAPPDATA;

  if (!localAppData) {
    throw new Error('LOCALAPPDATA unavailable.');
  }

  const outputDir = join(
    localAppData,
    'ClinicBackend',
    'generated-prescriptions',
    'professional-demo',
  );

  mkdirSync(outputDir, { recursive: true });

  const renderer = new PrescriptionPdfRenderer();

  const doctor = {
    doctorId: 35,
    firstName: 'Aurelio Sebastian',
    lastName: 'Monteverde',
    licenseNumber: 'SYNTHETIC-DEV-001',
  };

  const hypertension: PrescriptionDocumentData = {
    medicalRecordId: 9101,
    appointmentId: 9101,
    finalizedAt: '2026-12-06T10:00:00+08:00',

    patient: {
      patientId: 9101,
      patientNumber: 'DEMO-2026-0001',
      firstName: 'Isabella Celeste',
      lastName: 'Villareal',
      dateOfBirth: '1978-09-18',
    },

    doctor,

    prescriptions: [
      {
        prescriptionId: 9101,
        medicationName: 'Amlodipine 5 mg tablet',
        dosage: 'Take one tablet orally',
        frequency: 'Once daily',
        duration: '30-day supply',
        instructions: 'Take at the same time each day.',
      },
    ],
  };

  const painConsultation: PrescriptionDocumentData = {
    medicalRecordId: 9102,
    appointmentId: 9102,
    finalizedAt: '2026-12-06T11:00:00+08:00',

    patient: {
      patientId: 9102,
      patientNumber: 'DEMO-2026-0002',
      firstName: 'Nathaniel James',
      lastName: 'Alvarado',
      dateOfBirth: '1992-03-12',
    },

    doctor,

    prescriptions: [
      {
        prescriptionId: 9102,
        medicationName: 'Paracetamol 500 mg tablet',
        dosage: 'Take one tablet orally',
        frequency: 'Every six hours as needed for pain',
        duration: 'Up to three days',
        instructions:
          'Maximum four tablets in 24 hours. ' +
          'Avoid other paracetamol-containing products.',
      },
    ],
  };

  const cases = [
    {
      filename: 'demo-01-hypertension.pdf',
      data: hypertension,
    },
    {
      filename: 'demo-02-pain-consultation.pdf',
      data: painConsultation,
    },
  ];

  let passed = 0;

  for (const item of cases) {
    const buffer = await renderer.render(item.data);

    if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      throw new Error('Invalid demo PDF.');
    }

    const pdf = await PDFDocument.load(buffer);

    if (pdf.getPageCount() !== 1) {
      throw new Error(`Unexpected page count: ${item.filename}`);
    }

    const output = join(outputDir, item.filename);

    writeFileSync(output, buffer);

    const hash = createHash('sha256').update(buffer).digest('hex');

    passed++;

    console.log(`[PASS ${passed}] ${item.filename}`);
    console.log('Pages:', pdf.getPageCount());
    console.log('Bytes:', buffer.length);
    console.log('SHA256:', hash);
  }

  console.log('========================================');
  console.log(`PROFESSIONAL DEMO TESTS: ${passed}/2 PASS`);
  console.log('Output directory:', outputDir);
  console.log('Database modifications: NONE');
  console.log('========================================');
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Professional demo test failed.',
  );

  process.exitCode = 1;
});
