import { googleBannerUrl } from "./google-wallet-banner.ts";

const base = {
  supabaseUrl: "https://x.supabase.co", templateId: "pass-foret", mode: "STAMP",
  stamps: 4, stampGoal: 10, points: 0, rewardPoints: 0,
};
const query = (url: string | null) => new URL(url!).search;

Deno.test("the banner address changes with the balance", () => {
  const url = googleBannerUrl(base);
  if (query(url) !== "?p=pass-foret&f=4&g=10") throw new Error(String(url));
  if (url === googleBannerUrl({ ...base, stamps: 5 })) throw new Error("same address");
});

Deno.test("points show a ratio; no target means no banner", () => {
  const points = { ...base, mode: "POINTS", points: 720, rewardPoints: 1000 };
  if (query(googleBannerUrl(points)) !== "?p=pass-foret&r=72") throw new Error("ratio");
  if (googleBannerUrl({ ...points, rewardPoints: 0 }) !== null) throw new Error("expected null");
  if (googleBannerUrl({ ...base, mode: "DISCOUNT" }) !== null) throw new Error("expected null");
});

Deno.test("only a JPEG from our own storage is used as photo", () => {
  const url = googleBannerUrl({
    ...base,
    photoUrls: ["https://evil.example/a.jpg", "https://x.supabase.co/storage/v1/object/public/a/b.jpg"],
  });
  if (new URL(url!).searchParams.get("i") !== "https://x.supabase.co/storage/v1/object/public/a/b.jpg") throw new Error(String(url));
});

Deno.test("a discount programme fills towards its threshold", () => {
  const url = googleBannerUrl({ ...base, mode: "POINTS_DISCOUNT", points: 250, cardConfig: { discountPointsThreshold: 500 } });
  if (query(url) !== "?p=pass-foret&r=50") throw new Error(String(url));
});
