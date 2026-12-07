// Address of the per-customer Google Wallet banner. Everything it shows is in the address, so a
// new balance gives a new address and Google downloads the new image. No customer data: only the business name.

import { metierLook } from "../apple-wallet-create-pass/trades.ts";

export type GoogleBannerInput = {
  supabaseUrl: string;
  templateId: string;
  /** Lettered on the image, in the same font as the Apple pass. */
  businessName?: unknown;
  /** Wallet mode of the design; only STAMP and POINTS show a progression. */
  mode: string;
  stamps: number;
  stampGoal: number;
  points: number;
  rewardPoints: number;
  stampStyle?: unknown;
  /** Published card settings; a "Par métier" design replaces the photo. */
  cardConfig?: unknown;
  photoUrls?: unknown[];
};

const count = (value: unknown) => Math.max(0, Math.floor(Number(value) || 0));

export function googleBannerUrl(input: GoogleBannerInput): string | null {
  const params = new URLSearchParams({ p: input.templateId.slice(0, 60) });
  const goal = count(input.stampGoal);
  // A discount programme fills towards its own threshold, as on the Apple pass.
  const threshold = count((input.cardConfig as Record<string, unknown> | null | undefined)?.discountPointsThreshold) || 1000;
  if (input.mode === "STAMP" && goal >= 1 && goal <= 12) {
    params.set("f", String(Math.min(goal, count(input.stamps))));
    params.set("g", String(goal));
    const style = String(input.stampStyle || "");
    if (["squares", "stars", "hearts"].includes(style)) params.set("s", style);
  } else if (input.mode === "STAMP" && goal > 12) {
    params.set("r", String(Math.min(100, Math.round((count(input.stamps) / goal) * 100))));
  } else if (input.mode === "POINTS" && count(input.rewardPoints) > 0) {
    params.set("r", String(Math.min(100, Math.round((count(input.points) / count(input.rewardPoints)) * 100))));
  } else if (input.mode === "POINTS_DISCOUNT") {
    params.set("r", String(Math.min(100, Math.round((count(input.points) / threshold) * 100))));
  } else if (input.mode === "POINTS_REWARD" && count(input.rewardPoints) > 0) {
    params.set("r", String(Math.min(100, Math.round((count(input.points) / count(input.rewardPoints)) * 100))));
  } else {
    return null;
  }
  const name = String(input.businessName ?? "").trim().slice(0, 40);
  if (name) params.set("n", name);
  if (name && input.mode === "POINTS") params.set("t", String(count(input.rewardPoints)));
  const metier = metierLook(input.cardConfig);
  if (metier) {
    const c = metier.colors;
    params.set("m", metier.trade);
    params.set("c", [c.background, c.backgroundEnd, c.accent, c.text].map((v) => v.slice(1)).join("-"));
  }
  const photo = !metier && (input.photoUrls || []).find((url): url is string =>
    typeof url === "string" && url.startsWith(`${input.supabaseUrl}/storage/v1/object/public/`) && /\.jpe?g(\?|$)/i.test(url)
  );
  if (photo) params.set("i", photo);
  return `${input.supabaseUrl}/functions/v1/wallet-banner?${params}`;
}
