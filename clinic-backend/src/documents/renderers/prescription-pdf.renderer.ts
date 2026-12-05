import { Injectable } from '@nestjs/common';

import PDFDocument from 'pdfkit';

import type { PrescriptionDocumentData } from '../interfaces/prescription-document.interface';

@Injectable()
export class PrescriptionPdfRenderer {
  private formatDateTime(value: string): string {
    return new Intl.DateTimeFormat('en-PH', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(value));
  }

  render(data: PrescriptionDocumentData): Promise<Buffer> {
    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        margins: {
          top: 48,
          bottom: 48,
          left: 48,
          right: 48,
        },
        bufferPages: true,
        info: {
          Title: 'CliniQ Prescription Preview',
          Author: 'CliniQ',
          Subject: 'Unsigned academic demonstration',
          Creator: 'CliniQ Backend',
        },
      });

      const chunks: Buffer[] = [];

      doc.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
      });

      doc.once('end', () => {
        resolve(Buffer.concat(chunks));
      });

      doc.once('error', reject);

      const label = (title: string, value: string): void => {
        doc
          .font('Helvetica')
          .fontSize(10)
          .fillColor('#334155')
          .text(`${title}: ${value}`);
      };

      doc
        .font('Helvetica-Bold')
        .fontSize(24)
        .fillColor('#1E293B')
        .text('CliniQ', {
          align: 'center',
        });

      doc
        .font('Helvetica')
        .fontSize(10)
        .text('Clinic Appointment and Patient Records System', {
          align: 'center',
        });

      doc.moveDown(1);

      doc.font('Helvetica-Bold').fontSize(16).text('PRESCRIPTION PREVIEW', {
        align: 'center',
      });

      doc
        .font('Helvetica-Bold')
        .fontSize(10)
        .fillColor('#991B1B')
        .text('ACADEMIC SAMPLE - NOT FOR MEDICAL USE', {
          align: 'center',
        });

      doc.moveDown(1.5);

      label('Preview reference', `PREVIEW-MR-${data.medicalRecordId}`);

      label('Medical record', String(data.medicalRecordId));

      label('Appointment', String(data.appointmentId));

      label(
        'Consultation finalized',
        `${this.formatDateTime(data.finalizedAt)} PHT`,
      );

      doc.moveDown();

      doc
        .font('Helvetica-Bold')
        .fontSize(12)
        .fillColor('#1E293B')
        .text('PATIENT INFORMATION');

      doc.moveDown(0.5);

      label(
        'Patient name',
        `${data.patient.firstName} ${data.patient.lastName}`,
      );

      label('Patient number', data.patient.patientNumber);

      label('Date of birth', data.patient.dateOfBirth);

      doc.moveDown();

      doc
        .font('Helvetica-Bold')
        .fontSize(12)
        .fillColor('#1E293B')
        .text('PRESCRIBING DOCTOR');

      doc.moveDown(0.5);

      label('Doctor name', `${data.doctor.firstName} ${data.doctor.lastName}`);

      label('License number', data.doctor.licenseNumber);

      doc.moveDown(1.5);

      doc.font('Helvetica-Bold').fontSize(18).fillColor('#1E293B').text('Rx');

      doc.moveDown(0.5);

      for (let index = 0; index < data.prescriptions.length; index++) {
        const item = data.prescriptions[index];

        if (doc.y > doc.page.height - doc.page.margins.bottom - 120) {
          doc.addPage();
        }

        doc
          .font('Helvetica-Bold')
          .fontSize(11)
          .fillColor('#1E293B')
          .text(`${index + 1}. ${item.medicationName}`);

        label('Dosage', item.dosage);
        label('Frequency', item.frequency);
        label('Duration', item.duration);

        if (item.instructions !== null) {
          label('Instructions', item.instructions);
        }

        doc.moveDown();
      }

      if (doc.y > doc.page.height - doc.page.margins.bottom - 110) {
        doc.addPage();
      }

      doc.moveDown();

      doc
        .font('Helvetica-Bold')
        .fontSize(10)
        .fillColor('#334155')
        .text('DIGITAL SIGNATURE STATUS', {
          align: 'right',
        });

      doc.font('Helvetica').fontSize(10).text('Unsigned academic preview', {
        align: 'right',
      });

      doc.fontSize(9).text('Reserved for future digital signing', {
        align: 'right',
      });

      const range = doc.bufferedPageRange();

      for (
        let index = range.start;
        index < range.start + range.count;
        index++
      ) {
        doc.switchToPage(index);

        const originalBottom = doc.page.margins.bottom;

        doc.page.margins.bottom = 0;

        doc
          .font('Helvetica-Bold')
          .fontSize(8)
          .fillColor('#991B1B')
          .text(
            'ACADEMIC SAMPLE - NOT FOR MEDICAL USE',
            48,
            doc.page.height - 36,
            {
              width: doc.page.width - 96,
              align: 'center',
              lineBreak: false,
            },
          );

        doc
          .font('Helvetica')
          .fontSize(8)
          .fillColor('#64748B')
          .text(
            `Temporary template | Page ${index + 1} of ${range.count}`,
            48,
            doc.page.height - 24,
            {
              width: doc.page.width - 96,
              align: 'center',
              lineBreak: false,
            },
          );

        doc.page.margins.bottom = originalBottom;
      }

      doc.end();
    });
  }
}
