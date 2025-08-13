function encrypt(plainText) {
  const crypto = require('crypto');
  const dotenv = require('dotenv');
  dotenv.config();

  const secret = process.env.CRYPTO_SECRET;
  const iv = crypto.randomBytes(16);
  const key = crypto.scryptSync(secret, 'salt', 32);
  const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);

  return `${iv.toString('hex')}:${encrypted.toString('hex')}`;
}

module.exports = { encrypt };
