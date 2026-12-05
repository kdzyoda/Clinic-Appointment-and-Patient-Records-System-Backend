import { Injectable } from '@nestjs/common';

import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

import { loadEnvironment, requireValue } from '../config/env.validation';

@Injectable()
export class FieldEncryptionService {
  private readonly key: Buffer;

  constructor() {
    const env = loadEnvironment('runtime');

    const secret = requireValue(env, 'FIELD_ENCRYPTION_KEY');

    if (!/^[a-f0-9]{64}$/.test(secret)) {
      throw new Error('Invalid field encryption key configuration');
    }

    this.key = Buffer.from(secret, 'hex');
  }

  encrypt(plaintext: string, context: string): string {
    const iv = randomBytes(12);

    const cipher = createCipheriv('aes-256-gcm', this.key, iv, {
      authTagLength: 16,
    });

    cipher.setAAD(Buffer.from(context, 'utf8'));

    const ciphertext = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);

    const tag = cipher.getAuthTag();

    return [
      'v1',
      iv.toString('hex'),
      tag.toString('hex'),
      ciphertext.toString('hex'),
    ].join(':');
  }

  decrypt(payload: string, context: string): string {
    const parts = payload.split(':');

    if (
      parts.length !== 4 ||
      parts[0] !== 'v1' ||
      !/^[a-f0-9]{24}$/.test(parts[1]) ||
      !/^[a-f0-9]{32}$/.test(parts[2]) ||
      !/^(?:[a-f0-9]{2})*$/.test(parts[3])
    ) {
      throw new Error('Invalid encrypted field format');
    }

    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.key,
      Buffer.from(parts[1], 'hex'),
      { authTagLength: 16 },
    );

    decipher.setAAD(Buffer.from(context, 'utf8'));

    decipher.setAuthTag(Buffer.from(parts[2], 'hex'));

    return Buffer.concat([
      decipher.update(Buffer.from(parts[3], 'hex')),
      decipher.final(),
    ]).toString('utf8');
  }
}
