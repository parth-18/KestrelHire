import crypto from 'crypto';

export interface EncryptionResult {
  encrypted: string;
  iv: string;
}

export class EncryptionService {
  private algorithm = 'aes-256-gcm';
  private keyLength = 32;

  /**
   * Encrypt a sensitive value using AES-256-GCM
   * Returns encrypted value and initialization vector
   */
  encrypt(value: string, secretKey: string): EncryptionResult {
    const key = crypto.createHash('sha256').update(secretKey).digest();
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv(this.algorithm, key, iv);

    const encrypted = Buffer.concat([
      cipher.update(value, 'utf8'),
      cipher.final(),
    ]);

    const authTag = cipher.getAuthTag();

    return {
      encrypted: encrypted.toString('base64'),
      iv: iv.toString('base64') + ':' + authTag.toString('base64'),
    };
  }

  /**
   * Decrypt a sensitive value using AES-256-GCM
   */
  decrypt(encryptedValue: string, ivWithTag: string, secretKey: string): string {
    const key = crypto.createHash('sha256').update(secretKey).digest();
    const [ivBase64, tagBase64] = ivWithTag.split(':');
    const iv = Buffer.from(ivBase64, 'base64');
    const authTag = Buffer.from(tagBase64, 'base64');

    const decipher = crypto.createDecipheriv(this.algorithm, key, iv);
    decipher.setAuthTag(authTag);

    const encrypted = Buffer.from(encryptedValue, 'base64');

    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]);

    return decrypted.toString('utf8');
  }

  /**
   * Mask a value for display (show only last 4 characters)
   */
  mask(value: string): string {
    if (!value || value.length <= 4) {
      return '****';
    }
    const lastFour = value.slice(-4);
    return '****' + lastFour;
  }
}

// Singleton instance
let encryptionService: EncryptionService | null = null;

export function getEncryptionService(): EncryptionService {
  if (!encryptionService) {
    encryptionService = new EncryptionService();
  }
  return encryptionService;
}

export default getEncryptionService;
