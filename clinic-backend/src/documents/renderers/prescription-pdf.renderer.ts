import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { join } from 'node:path';

import type {
  PrescriptionDocumentData,
  PrescriptionRenderMode,
} from '../interfaces/prescription-document.interface';

const COLORS = {
  teal: '#263544',
  coral: '#ED5139',
  sage: '#E7F5EB',
  line: '#C9DBCF',
  muted: '#566573',
  warning: '#B83222',
  white: '#FFFFFF',
};

const mm = (value: number): number => value * (72 / 25.4);

@Injectable()
export class PrescriptionPdfRenderer {
  private formatDate(value: string): string {
    return new Intl.DateTimeFormat('en-PH', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(new Date(value));
  }

  private calculateAge(dateOfBirth: string, referenceDate: string): string {
    const birth = new Date(dateOfBirth);
    const reference = new Date(referenceDate);

    if (
      !Number.isFinite(birth.getTime()) ||
      !Number.isFinite(reference.getTime()) ||
      birth > reference
    ) {
      return 'Not available';
    }

    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    }).formatToParts(reference);

    const year = Number(parts.find((part) => part.type === 'year')?.value);

    const month = Number(parts.find((part) => part.type === 'month')?.value);

    const day = Number(parts.find((part) => part.type === 'day')?.value);

    let age = year - birth.getUTCFullYear();

    const birthMonth = birth.getUTCMonth() + 1;
    const birthDay = birth.getUTCDate();

    if (month < birthMonth || (month === birthMonth && day < birthDay)) {
      age--;
    }

    return age >= 0 ? `${age} years` : 'Not available';
  }

  render(
    data: PrescriptionDocumentData,
    mode: PrescriptionRenderMode = 'preview',
  ): Promise<Buffer> {
    if (mode !== 'preview' && mode !== 'academic-signing') {
      return Promise.reject(new Error('Invalid prescription rendering mode.'));
    }

    const signingReady = mode === 'academic-signing';

    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        margins: {
          top: mm(18),
          bottom: mm(35),
          left: mm(20),
          right: mm(20),
        },
        bufferPages: true,
        info: {
          Title: signingReady
            ? 'CliniQ Academic Prescription'
            : 'CliniQ Prescription Preview',
          Author: 'CliniQ',
          Subject: signingReady
            ? 'Academic cryptographic signature document'
            : 'Unsigned academic demonstration',
          Creator: 'CliniQ Backend',
        },
      });

      const fontDir = join(process.cwd(), 'assets', 'fonts');

      doc.registerFont(
        'Jakarta-Regular',
        join(fontDir, 'PlusJakartaSans-Regular.ttf'),
      );

      doc.registerFont(
        'Jakarta-Bold',
        join(fontDir, 'PlusJakartaSans-Bold.ttf'),
      );

      doc.registerFont(
        'Jakarta-ExtraBold',
        join(fontDir, 'PlusJakartaSans-ExtraBold.ttf'),
      );

      doc.registerFont('Lora-Italic', join(fontDir, 'Lora-Italic.ttf'));

      const chunks: Buffer[] = [];

      doc.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
      });

      doc.once('end', () => {
        resolve(Buffer.concat(chunks));
      });

      doc.once('error', reject);

      const left = mm(20);
      const right = doc.page.width - mm(20);
      const width = right - left;
      const bottom = doc.page.height - mm(35);

      const doctorName = `${data.doctor.firstName} ${data.doctor.lastName}`;

      const patientName = `${data.patient.firstName} ${data.patient.lastName}`;

      const rule = (y: number, color = COLORS.line, weight = 0.7): void => {
        doc
          .save()
          .strokeColor(color)
          .lineWidth(weight)
          .moveTo(left, y)
          .lineTo(right, y)
          .stroke()
          .restore();
      };

      const drawLogo = (x: number, y: number): void => {
        const size = mm(13);
        const iconSize = mm(7.6);
        const scale = iconSize / 24;

        const iconX = x + (size - iconSize) / 2;
        const iconY = y + (size - iconSize) / 2;

        // Coral rounded-square background.
        doc.save();

        doc.roundedRect(x, y, size, size, mm(3.6)).fill(COLORS.coral);

        doc.restore();

        // Original frontend heart and heartbeat SVG.
        doc.save();

        doc.translate(iconX, iconY);
        doc.scale(scale);

        doc
          .strokeColor(COLORS.white)
          .lineWidth(2.2)
          .lineCap('round')
          .lineJoin('round')
          .path(
            'M19 14c1.49-1.46 3-3.21 3-5.5' +
              'A5.5 5.5 0 0 0 16.5 3' +
              'c-1.76 0-3 .5-4.5 2' +
              '-1.5-1.5-2.74-2-4.5-2' +
              'A5.5 5.5 0 0 0 2 8.5' +
              'c0 2.3 1.5 4.05 3 5.5l7 7Z',
          )
          .stroke();

        doc.path('M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27').stroke();

        doc.restore();
      };

      const drawHeader = (): void => {
        const y = mm(18);

        drawLogo(left, y);

        const brandX = left + mm(17);

        doc
          .font('Jakarta-Bold')
          .fontSize(23)
          .fillColor(COLORS.teal)
          .text('Clini', brandX, y + 1, {
            continued: true,
            lineBreak: false,
          });

        doc.fillColor(COLORS.coral).text('Q.', {
          lineBreak: false,
        });

        doc
          .font('Jakarta-Regular')
          .fontSize(7.5)
          .fillColor(COLORS.muted)
          .text(
            'Clinic Appointment and Patient Records System',
            brandX,
            y + 28,
            { width: 240 },
          );

        doc
          .font('Jakarta-Bold')
          .fontSize(10)
          .fillColor(COLORS.teal)
          .text('CliniQ Academic Clinic', right - 145, y, {
            width: 145,
            align: 'right',
          });

        doc
          .font('Jakarta-Regular')
          .fontSize(8)
          .fillColor(COLORS.muted)
          .text(
            'Development environment\nSynthetic data only',
            right - 145,
            y + 14,
            {
              width: 145,
              align: 'right',
            },
          );

        rule(y + 51, COLORS.teal, 1.5);

        doc.x = left;
        doc.y = y + 65;
      };

      const continuePage = (): void => {
        doc.addPage();
        drawHeader();

        doc
          .font('Jakarta-Bold')
          .fontSize(10)
          .fillColor(COLORS.muted)
          .text(`PREVIEW-MR-${data.medicalRecordId} | Continued`, left, doc.y, {
            width,
          });

        doc.moveDown(1);
        doc.x = left;
      };

      const ensureSpace = (required: number): void => {
        if (doc.y + required > bottom) {
          continuePage();
        }
      };

      const drawField = (
        label: string,
        value: string,
        x: number,
        y: number,
        fieldWidth: number,
      ): number => {
        doc
          .font('Jakarta-Bold')
          .fontSize(7.4)
          .fillColor(COLORS.muted)
          .text(label.toUpperCase(), x, y, {
            width: fieldWidth,
          });

        doc
          .font('Jakarta-Bold')
          .fontSize(10.5)
          .fillColor(COLORS.teal)
          .text(value, x, y + 12, {
            width: fieldWidth,
          });

        return doc.y;
      };

      const drawClinicalSection = (
        label: string,
        value: string | null | undefined,
      ): void => {
        const content = value?.trim() || 'Not recorded';
        const padding = 12;
        const innerWidth = width - padding * 2;

        doc.font('Jakarta-Bold').fontSize(8);

        const labelHeight = doc.heightOfString(label.toUpperCase(), {
          width: innerWidth,
        });

        doc.font('Jakarta-Regular').fontSize(10);

        const textHeight = doc.heightOfString(content, { width: innerWidth });

        const sectionHeight = padding * 2 + labelHeight + textHeight + 7;

        ensureSpace(sectionHeight + 16);

        if (doc.y + sectionHeight + 16 > bottom) {
          throw new Error('Clinical section exceeds the supported page area.');
        }

        const sectionY = doc.y;

        doc
          .roundedRect(left, sectionY, width, sectionHeight, 5)
          .fill(COLORS.sage);

        doc
          .font('Jakarta-Bold')
          .fontSize(8)
          .fillColor(COLORS.muted)
          .text(label.toUpperCase(), left + padding, sectionY + padding, {
            width: innerWidth,
          });

        doc
          .font('Jakarta-Regular')
          .fontSize(10)
          .fillColor(COLORS.teal)
          .text(content, left + padding, sectionY + padding + labelHeight + 7, {
            width: innerWidth,
          });

        doc.x = left;
        doc.y = sectionY + sectionHeight + 16;
      };

      drawHeader();

      // Prescribing doctor and document reference.

      const doctorY = doc.y;

      doc
        .font('Jakarta-Bold')
        .fontSize(13)
        .fillColor(COLORS.teal)
        .text(`Dr. ${doctorName}`, left, doctorY, {
          width: width * 0.48,
        });

      doc
        .font('Jakarta-Regular')
        .fontSize(9)
        .fillColor(COLORS.muted)
        .text(data.doctor.specialty ?? 'Prescribing doctor', {
          width: width * 0.48,
        });

      const doctorBottom = doc.y;

      doc
        .font('Jakarta-Regular')
        .fontSize(9)
        .fillColor(COLORS.muted)
        .text(
          `License No.: ${data.doctor.licenseNumber}`,
          left + width * 0.5,
          doctorY,
          {
            width: width * 0.5,
            align: 'right',
          },
        );

      doc.text(`Preview No.: PREVIEW-MR-${data.medicalRecordId}`, {
        width: width * 0.5,
        align: 'right',
      });

      const patientTop = Math.max(doctorBottom, doc.y) + 18;

      rule(patientTop);

      // Patient information grid.

      const col1 = width * 0.42;
      const col2 = width * 0.25;
      const col3 = width - col1 - col2;
      const gap = 10;

      const row1 = patientTop + 13;

      const row1Bottom = Math.max(
        drawField('Patient name', patientName, left, row1, col1 - gap),
        drawField(
          'Age',
          this.calculateAge(data.patient.dateOfBirth, data.finalizedAt),
          left + col1,
          row1,
          col2 - gap,
        ),
        drawField(
          'Finalized date',
          this.formatDate(data.finalizedAt),
          left + col1 + col2,
          row1,
          col3,
        ),
      );

      const row2 = row1Bottom + 13;

      const row2Bottom = Math.max(
        drawField(
          'Patient number',
          data.patient.patientNumber,
          left,
          row2,
          col1 - gap,
        ),
        drawField(
          'Medical record',
          `MR-${data.medicalRecordId}`,
          left + col1,
          row2,
          col2 - gap,
        ),
        drawField(
          'Appointment',
          `A-${String(data.appointmentId).padStart(4, '0')}`,
          left + col1 + col2,
          row2,
          col3,
        ),
      );

      const row3 = row2Bottom + 13;

      const row3Bottom = Math.max(
        drawField(
          'Date of birth',
          data.patient.dateOfBirth,
          left,
          row3,
          col1 - gap,
        ),
        drawField(
          'Gender',
          data.patient.gender ?? 'Not recorded',
          left + col1,
          row3,
          col2 - gap,
        ),
        drawField(
          'Scheduled date',
          data.scheduledAt ? this.formatDate(data.scheduledAt) : 'Not recorded',
          left + col1 + col2,
          row3,
          col3,
        ),
      );

      rule(row3Bottom + 12);

      doc.x = left;
      doc.y = row3Bottom + 30;

      drawClinicalSection('Known allergies', data.knownAllergies);

      ensureSpace(60);

      // Medication section.

      const rxY = doc.y;
      const itemX = left + mm(22);
      const itemWidth = right - itemX;
      const labelWidth = mm(25);
      const valueX = itemX + labelWidth;
      const valueWidth = right - valueX;

      doc
        .font('Lora-Italic')
        .fontSize(34)
        .fillColor(COLORS.teal)
        .text('Rx', left, rxY, {
          width: mm(19),
        });

      doc.y = rxY + 5;

      for (const [index, item] of data.prescriptions.entries()) {
        const title = `${index + 1}. ${item.medicationName}`;

        const fields: [string, string][] = [
          ['SIG', `${item.dosage}; ${item.frequency}`],
          ['Duration', item.duration],
          ['Quantity', item.quantity ?? 'Not recorded'],
        ];

        if (item.instructions?.trim()) {
          fields.push(['Instructions', item.instructions]);
        }

        doc.font('Jakarta-ExtraBold').fontSize(12);

        const titleHeight = doc.heightOfString(title, { width: itemWidth });

        let requiredHeight = titleHeight + 10;

        for (const [label, value] of fields) {
          doc.font('Jakarta-Bold').fontSize(8);

          const labelHeight = doc.heightOfString(label.toUpperCase(), {
            width: labelWidth - 7,
          });

          doc.font('Jakarta-Regular').fontSize(10);

          const valueHeight = doc.heightOfString(value, { width: valueWidth });

          requiredHeight += Math.max(labelHeight, valueHeight) + 6;
        }

        // Preserve medication identity and its
        // instructions as a complete block.
        if (doc.y + requiredHeight + 18 > bottom) {
          continuePage();
        }

        if (doc.y + requiredHeight + 18 > bottom) {
          throw new Error(
            'Medication content exceeds the supported page area.',
          );
        }

        doc
          .font('Jakarta-ExtraBold')
          .fontSize(12)
          .fillColor(COLORS.teal)
          .text(title, itemX, doc.y, {
            width: itemWidth,
          });

        doc.y += 7;

        for (const [label, value] of fields) {
          const rowY = doc.y;

          doc
            .font('Jakarta-Bold')
            .fontSize(8)
            .fillColor(COLORS.muted)
            .text(label.toUpperCase(), itemX, rowY, { width: labelWidth - 7 });

          const labelBottom = doc.y;

          doc
            .font('Jakarta-Regular')
            .fontSize(10)
            .fillColor(COLORS.teal)
            .text(value, valueX, rowY, {
              width: valueWidth,
            });

          doc.y = Math.max(labelBottom, doc.y) + 6;
        }

        if (index < data.prescriptions.length - 1) {
          doc
            .save()
            .strokeColor(COLORS.line)
            .lineWidth(0.7)
            .dash(2, { space: 2 })
            .moveTo(itemX, doc.y + 5)
            .lineTo(right, doc.y + 5)
            .stroke()
            .restore();

          doc.y += 17;
        }
      }

      doc.x = left;
      doc.y += 12;

      drawClinicalSection('Prescription notes', data.prescriptionNotes);

      // Signature status and doctor signature line.

      doc.font('Jakarta-Bold').fontSize(10);

      const signatureNameHeight = doc.heightOfString(`Dr. ${doctorName}`, {
        width: mm(68),
        align: 'center',
      });

      const signatureHeight = Math.max(85, 44 + signatureNameHeight + 20);

      ensureSpace(signatureHeight + 20);

      if (doc.y + signatureHeight + 20 > bottom) {
        throw new Error('Signature section exceeds the supported page area.');
      }

      const signatureY = Math.max(
        doc.y + 20,
        bottom - Math.max(140, signatureHeight),
      );

      const statusWidth = width * 0.47;

      doc.roundedRect(left, signatureY, statusWidth, 65, 5).fill(COLORS.sage);

      doc
        .font('Jakarta-Bold')
        .fontSize(8)
        .fillColor(COLORS.teal)
        .text(
          signingReady
            ? 'ACADEMIC DIGITAL SIGNATURE'
            : 'DIGITAL SIGNATURE STATUS',
          left + 10,
          signatureY + 10,
          {
            width: statusWidth - 20,
          },
        );

      doc
        .font('Jakarta-Regular')
        .fontSize(8.5)
        .fillColor(COLORS.muted)
        .text(
          signingReady
            ? 'Academic certificate only.\nVerify embedded signature.\nNot PNPKI-issued.'
            : 'Unsigned academic preview.\nReserved for future digital signing.',
          left + 10,
          signatureY + 26,
          {
            width: statusWidth - 20,
          },
        );

      const signWidth = mm(68);
      const signX = right - signWidth;

      doc
        .save()
        .strokeColor(COLORS.teal)
        .lineWidth(1)
        .moveTo(signX, signatureY + 38)
        .lineTo(right, signatureY + 38)
        .stroke()
        .restore();

      doc
        .font('Jakarta-Bold')
        .fontSize(10)
        .fillColor(COLORS.teal)
        .text(`Dr. ${doctorName}`, signX, signatureY + 44, {
          width: signWidth,
          align: 'center',
        });

      doc
        .font('Jakarta-Regular')
        .fontSize(8)
        .fillColor(COLORS.muted)
        .text('Prescribing doctor', {
          width: signWidth,
          align: 'center',
        });

      // Consistent academic footer on every page.

      const range = doc.bufferedPageRange();

      for (
        let index = range.start;
        index < range.start + range.count;
        index++
      ) {
        doc.switchToPage(index);

        const originalBottom = doc.page.margins.bottom;

        doc.page.margins.bottom = 0;

        const footerY = doc.page.height - mm(24);

        rule(footerY);

        doc
          .font('Jakarta-Bold')
          .fontSize(8)
          .fillColor(COLORS.warning)
          .text(
            'ACADEMIC SAMPLE - NOT A VALID PRESCRIPTION',
            left,
            footerY + 9,
            {
              width,
              align: 'center',
              lineBreak: false,
            },
          );

        doc
          .font('Jakarta-Regular')
          .fontSize(7.5)
          .fillColor(COLORS.muted)
          .text(
            `Fictional data for testing only | CliniQ | Page ${index + 1} of ${range.count}`,
            left,
            footerY + 22,
            {
              width,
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
