export function maskIfSensitive(action, targetLabel, inputValue) {
  const sensitiveKeywords = ['password', 'secret', 'token', 'otp'];
  const lowerTarget = targetLabel.toLowerCase();
  const isSensitive = sensitiveKeywords.some(keyword => lowerTarget.includes(keyword));

  return isSensitive || action === 'fillMasked' ? '*****' : inputValue;
}
