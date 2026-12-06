import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

function main(): void {
  const localAppData = process.env.LOCALAPPDATA;

  if (!localAppData) {
    throw new Error('LOCALAPPDATA unavailable.');
  }

  const root = join(
    localAppData,
    'ClinicBackend',
    'private-signing',
    'doctor-35',
    'signed-tests',
  );

  const pdf = readFileSync(
    join(root, 'cliniq-prescription-36-academic-signed.pdf'),
  );

  const hash = createHash('sha256').update(pdf).digest('hex');

  if (
    hash !== '3f7283cc5269b90923a0172f2e244116509b360d64aca9923cca68b87ffb9900'
  ) {
    throw new Error('Signed PDF integrity mismatch.');
  }

  console.log('[PASS 01] Original signed PDF SHA256 matched');

  const text = pdf.toString('latin1');

  const matches = [
    ...text.matchAll(/\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g),
  ];

  if (matches.length !== 1) {
    throw new Error('Expected exactly one numeric ByteRange.');
  }

  const [a, b, c, d] = matches[0].slice(1).map(Number);

  if (
    ![a, b, c, d].every(Number.isSafeInteger) ||
    a !== 0 ||
    b <= 0 ||
    c <= b ||
    d <= 0 ||
    c + d !== pdf.length
  ) {
    throw new Error('Invalid or incomplete signed byte range.');
  }

  console.log('[PASS 02] Complete PDF byte range verified');

  const gap = pdf.subarray(b, c).toString('ascii');

  if (!/^<[0-9a-fA-F]+>$/.test(gap)) {
    throw new Error('Invalid signature contents gap.');
  }

  const hex = gap.slice(1, -1);

  if (hex.length % 2 !== 0) {
    throw new Error('Invalid hexadecimal signature length.');
  }

  const paddedCms = Buffer.from(hex, 'hex');

  if (paddedCms[0] !== 0x30) {
    throw new Error('Invalid CMS ASN.1 sequence.');
  }

  let headerLength = 2;
  let contentLength = paddedCms[1];

  if (contentLength >= 128) {
    const count = contentLength & 0x7f;

    if (count < 1 || count > 4) {
      throw new Error('Unsupported ASN.1 length.');
    }

    headerLength += count;
    contentLength = 0;

    for (let i = 0; i < count; i++) {
      contentLength = contentLength * 256 + paddedCms[2 + i];
    }
  }

  const totalLength = headerLength + contentLength;

  if (
    totalLength <= headerLength ||
    totalLength > paddedCms.length ||
    paddedCms.subarray(totalLength).some((byte) => byte !== 0)
  ) {
    throw new Error('Invalid CMS length or signature padding.');
  }

  const cms = paddedCms.subarray(0, totalLength);

  const signedContent = Buffer.concat([
    pdf.subarray(a, a + b),
    pdf.subarray(c, c + d),
  ]);

  console.log('[PASS 03] CMS signature extracted');
  console.log('[PASS 04] Signed content reconstructed');

  const tampered = Buffer.from(signedContent);

  tampered[Math.floor(tampered.length / 2)] ^= 1;

  const outputDir = join(root, 'verification');

  mkdirSync(outputDir, { recursive: true });

  writeFileSync(join(outputDir, 'signature.der'), cms);

  writeFileSync(join(outputDir, 'signed-content.bin'), signedContent);

  writeFileSync(join(outputDir, 'tampered-content.bin'), tampered);

  console.log('[PASS 05] Verification artifacts generated');
  console.log('========================================');
  console.log('PDF SIGNATURE EXTRACTION: 5/5 PASS');
  console.log('Original PDF bytes:', pdf.length);
  console.log('CMS signature bytes:', cms.length);
  console.log('ByteRange:', [a, b, c, d]);
  console.log('========================================');
}

try {
  main();
} catch (error: unknown) {
  console.error(
    error instanceof Error ? error.message : 'Signature extraction failed.',
  );

  process.exitCode = 1;
}
