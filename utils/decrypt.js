import crypto from 'crypto';
import dotenv from 'dotenv';
dotenv.config();

const secret = process.env.CRYPTO_SECRET;

export function decrypt(encryptedText) {
  const [ivHex, encryptedHex] = encryptedText.split(':');
  const iv = Buffer.from(ivHex, 'hex');
  const encrypted = Buffer.from(encryptedHex, 'hex');
  const decipher = crypto.createDecipheriv(
    'aes-256-cbc',
    crypto.scryptSync(secret, 'salt', 32),
    iv
  );
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString();
}


