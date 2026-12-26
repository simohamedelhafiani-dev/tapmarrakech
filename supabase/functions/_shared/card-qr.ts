/**
 * QR of a customer card. A phone camera opens the referral sign-up page; the counter scanner
 * reads `n` (card number) to add or remove points. Same value as src/lib/cardQr.ts.
 */
export function cardQrUrl(origin: string, establishmentId: string, referralCode: string | null, loyaltyNumber: string): string {
  const params = new URLSearchParams({ est: establishmentId, ...(referralCode ? { ref: referralCode } : {}), n: loyaltyNumber });
  return `${origin}/loyalty/join?${params}`;
}
