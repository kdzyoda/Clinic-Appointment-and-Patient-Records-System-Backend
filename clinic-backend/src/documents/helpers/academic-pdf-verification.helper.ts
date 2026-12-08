import {
  resolveOpenSslExecutable,
  verifyOpenSslExecutable,
} from '../../config/openssl.config';

import assert from 'node:assert/strict';
import { X509Certificate } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import type { ValidatedSigningCertificate } from '../interfaces/signing-certificate.interface';

export interface AcademicVerificationResult {
  signerFingerprint: string;
  byteRange: number[];
  cmsBytes: number;
  tamperRejected: boolean;
}

export function verifyAcademicPdf(
  pdf: Buffer,
  certificate: ValidatedSigningCertificate,
  protectedDirectory: string,
): AcademicVerificationResult {
  assert.ok(Buffer.isBuffer(pdf));

  assert.ok(pdf.length > 100 && pdf.length <= 10 * 1024 * 1024);

  assert.equal(pdf.subarray(0, 5).toString('ascii'), '%PDF-');

  const text = pdf.toString('latin1');

  const matches = [
    ...text.matchAll(/\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g),
  ];

  assert.equal(
    matches.length,
    1,
    'Expected exactly one PDF signature byte range',
  );

  const [a, b, c, d] = matches[0].slice(1).map(Number);

  assert.ok(
    [a, b, c, d].every(Number.isSafeInteger),
    'Invalid numeric byte range',
  );

  assert.ok(
    a === 0 && b > 0 && c > b && d > 0 && c + d === pdf.length,
    'Incomplete PDF signature coverage',
  );

  const gap = pdf.subarray(b, c).toString('ascii');

  assert.match(gap, /^<[0-9a-fA-F]+>$/, 'Invalid signature contents gap');

  const beforeGap = text.slice(Math.max(0, b - 100), b);

  assert.match(
    beforeGap,
    /\/Contents\s*$/,
    'Signature contents field mismatch',
  );

  const hex = gap.slice(1, -1);

  assert.equal(hex.length % 2, 0, 'Invalid signature hexadecimal length');

  const paddedCms = Buffer.from(hex, 'hex');

  assert.ok(paddedCms.length >= 2);

  assert.equal(paddedCms[0], 0x30, 'Invalid CMS ASN.1 sequence');

  let headerLength = 2;
  let contentLength = paddedCms[1];

  if (contentLength >= 128) {
    const count = contentLength & 0x7f;

    assert.ok(count >= 1 && count <= 4, 'Unsupported ASN.1 length encoding');

    headerLength += count;

    assert.ok(headerLength <= paddedCms.length);

    contentLength = 0;

    for (let index = 0; index < count; index++) {
      contentLength = contentLength * 256 + paddedCms[2 + index];
    }
  }

  const totalLength = headerLength + contentLength;

  assert.ok(
    totalLength > headerLength && totalLength <= paddedCms.length,
    'Invalid CMS length',
  );

  assert.ok(
    paddedCms.subarray(totalLength).every((byte) => byte === 0),
    'Invalid CMS signature padding',
  );

  const cms = paddedCms.subarray(0, totalLength);

  const signedContent = Buffer.concat([
    pdf.subarray(a, a + b),
    pdf.subarray(c, c + d),
  ]);

  const registeredCertificate = new X509Certificate(
    certificate.publicCertificate,
  );

  const expectedFingerprint = registeredCertificate.fingerprint256
    .replace(/:/g, '')
    .toLowerCase();

  assert.equal(
    expectedFingerprint,
    certificate.fingerprintSha256,
    'Registered certificate fingerprint mismatch',
  );

  const temporaryDirectory = mkdtempSync(
    join(protectedDirectory, 'cms-verification-'),
  );

  try {
    const cmsPath = join(temporaryDirectory, 'signature.der');

    const contentPath = join(temporaryDirectory, 'signed-content.bin');

    const certificatePath = join(
      temporaryDirectory,
      'trusted-academic-cert.pem',
    );

    const signerPath = join(temporaryDirectory, 'actual-signer.pem');

    const verifiedPath = join(temporaryDirectory, 'verified-content.bin');

    writeFileSync(cmsPath, cms, { flag: 'wx' });

    writeFileSync(contentPath, signedContent, { flag: 'wx' });

    writeFileSync(certificatePath, certificate.publicCertificate, {
      flag: 'wx',
    });
    const openssl = resolveOpenSslExecutable();

    verifyOpenSslExecutable(openssl);

    const commonArguments = [
      'cms',
      '-verify',
      '-binary',
      '-inform',
      'DER',
      '-in',
      cmsPath,
      '-CAfile',
      certificatePath,
      '-no-CApath',
      '-no-CAstore',
      '-purpose',
      'any',
    ];

    const verification = spawnSync(
      openssl,
      [
        ...commonArguments,
        '-content',
        contentPath,
        '-signer',
        signerPath,
        '-out',
        verifiedPath,
      ],
      {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 30000,
      },
    );

    assert.ifError(verification.error);

    assert.equal(
      verification.status,
      0,
      'Independent OpenSSL CMS verification failed',
    );

    assert.ok(
      readFileSync(verifiedPath).equals(signedContent),
      'Verified signed content mismatch',
    );

    const signerPem = readFileSync(signerPath, 'utf8');

    const signerCertificates = [
      ...signerPem.matchAll(
        /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g,
      ),
    ];

    assert.equal(
      signerCertificates.length,
      1,
      'Expected exactly one embedded signer',
    );

    const actualSigner = new X509Certificate(signerCertificates[0][0]);

    const actualFingerprint = actualSigner.fingerprint256
      .replace(/:/g, '')
      .toLowerCase();

    assert.equal(
      actualFingerprint,
      certificate.fingerprintSha256,
      'Embedded signer does not match registered certificate',
    );

    const tampered = Buffer.from(signedContent);

    tampered[Math.floor(tampered.length / 2)] ^= 1;

    const tamperedPath = join(temporaryDirectory, 'tampered-content.bin');

    writeFileSync(tamperedPath, tampered, { flag: 'wx' });

    const tamperVerification = spawnSync(
      openssl,
      [
        ...commonArguments,
        '-content',
        tamperedPath,
        '-out',
        join(temporaryDirectory, 'tampered-result.bin'),
      ],
      {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 30000,
      },
    );

    assert.ifError(tamperVerification.error);

    assert.equal(tamperVerification.signal, null);

    assert.ok(
      typeof tamperVerification.status === 'number' &&
        tamperVerification.status !== 0,
      'Tampered content unexpectedly passed verification',
    );

    return {
      signerFingerprint: actualFingerprint,
      byteRange: [a, b, c, d],
      cmsBytes: cms.length,
      tamperRejected: true,
    };
  } finally {
    rmSync(temporaryDirectory, {
      recursive: true,
      force: true,
    });
  }
}
