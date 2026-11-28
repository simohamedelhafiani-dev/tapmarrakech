import { LEGAL } from '@/config/legal';

// Manual payment details shown on /dashboard/abonnement.
// Leave bankName / rib empty until they are confirmed: the screen then asks the
// customer to request the bank details on WhatsApp instead of showing a blank.
export const BILLING = {
  beneficiary: LEGAL.companyName,
  bankName: '',
  rib: '',
  whatsappNumber: '212630359176',
  // Show the "fin d'essai" banner this many days before the end date.
  trialWarningDays: 7,
} as const;
