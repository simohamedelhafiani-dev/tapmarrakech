/**
 * QR of a customer card. A phone camera opens the referral sign-up page; the counter scanner
 * reads `n` (card number) to add or remove points. Same value as supabase/functions/_shared/card-qr.ts.
 */
export function cardQrUrl(origin: string, establishmentId: string, referralCode: string | null, loyaltyNumber: string) {
  const query = new URLSearchParams({ est: establishmentId });
  if (referralCode) query.set('ref', referralCode);
  query.set('n', loyaltyNumber);
  return `${origin}/loyalty/join?${query}`;
}
