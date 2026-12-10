// Builds pass.json (store card) and the banner content from the public loyalty-card data.
import type { BannerContent } from "./banner.ts";
import { appleThemeFor } from "./apple-themes.ts";
import { lookFor, type Palette } from "./templates.ts";

type Row = Record<string, unknown>;

export const PASS_TYPE_ID = "pass.com.kelyani.loyalty";
export const TEAM_ID = "LF3S3YHH5D";

const text = (value: unknown, max = 60) => String(value ?? "").trim().slice(0, max);
const count = (value: unknown) => Math.max(0, Math.floor(Number(value) || 0));
const french = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

function rgb(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
}

/** The lettering of the pass image, shared with the Google Wallet banner. */
export function letteringFor(establishment: string, mode: "stamps" | "points" | "other", target: number) {
  const name = establishment.charAt(0).toUpperCase() + establishment.slice(1);
  return {
    name,
    title: name.length <= 18 ? `${name} Club` : name,
    subtitle: mode === "other" || !target ? "Carte de fidélité" : `${french(target)} ${mode === "stamps" ? "tampons" : "points"} = 1 cadeau`,
  };
}

const HEX = /^#[0-9a-f]{6}$/i;

/** Colours picked by the business for its Apple pass; each one left empty keeps the card design's. */
export function withChosenColors(palette: Palette, wallet: unknown): Palette {
  const w = (wallet ?? {}) as Record<string, unknown>;
  const pick = (value: unknown) => (HEX.test(String(value)) ? String(value) : null);
  const background = pick(w.appleBackgroundColor), accent = pick(w.appleAccentColor), text = pick(w.appleTextColor);
  return {
    ...palette,
    ...(background ? { background, backgroundEnd: background } : {}),
    ...(accent ? { accent } : {}),
    ...(text ? { text } : {}),
  };
}

export function buildPass(input: {
  card: Row; program: Row; design: Row; templateId: string; tierName: string;
  /** Points needed for the first reward, as shown on the web card. */
  rewardPoints: number; cardUrl: string;
}): { passJson: Row; palette: Palette; banner: BannerContent; lettering: { name: string; title: string; subtitle: string } } {
  const { card, program, design, templateId, tierName, rewardPoints, cardUrl } = input;
  const cardLook = lookFor(templateId, design);
  // A "Par métier" drawing keeps its own look; otherwise the Apple card chosen in the Studio applies.
  const chosen = cardLook.motif ? cardLook : appleThemeFor(design.wallet_design) ?? cardLook;
  const palette = withChosenColors(chosen, design.wallet_design);
  const kinds = [program.program_type, design.card_mode, design.loyaltyType].map((v) => String(v || "").toUpperCase());
  const stampMode = kinds.some((k) => k === "STAMP");
  const discountMode = !stampMode && kinds.some((k) => k.includes("DISCOUNT"));
  const establishment = text(card.establishment_name || "KELYANI", 40);
  const goal = Math.max(1, Math.min(12, count(program.stamp_goal) || 10));
  const stamps = Math.min(goal, count(program.stamps_balance ?? card.stamps_balance));
  const points = count(card.points_balance);
  const target = stampMode ? goal : discountMode ? count(design.discountPointsThreshold) || 1000 : count(rewardPoints);
  const current = stampMode ? stamps : points;
  const reward = discountMode
    ? `-${count(design.discountPercent) || 10}% dès ${french(target)} pts`
    : text(program.stamp_reward_name && stampMode ? program.stamp_reward_name : design.rewardName || "Cadeau fidélité", 40);
  const balance = stampMode ? `${stamps}/${goal}` : `${french(points)} pts`;

  const banner: BannerContent = stampMode
    ? {
      kind: "stamps",
      filled: stamps,
      goal,
      shape: design.stamp_style === "squares" ? "square" : "circle",
      mark: design.stamp_style === "stars" ? "star" : design.stamp_style === "hearts" ? "heart" : "check",
    }
    : { kind: "progress", ratio: target ? current / target : 0 };

  const field = (key: string, label: string, value: string) => ({ key, label, value });
  // changeMessage: the notification shown when an update changes this value.
  const progress = stampMode
    ? { ...field("progress", "TAMPONS", `${stamps} sur ${goal}`), changeMessage: "Vos tampons : %@" }
    : {
      ...field("progress", "PROGRESSION", target ? `${french(points)} / ${french(target)} pts` : balance),
      changeMessage: "Votre solde : %@",
    };
  const member = text([card.first_name, card.last_name].filter(Boolean).join(" "), 30) || "Client";
  const number = text(card.loyalty_number || card.customer_id, 20);

  const lettering = letteringFor(establishment, stampMode ? "stamps" : discountMode ? "other" : "points", target);

  const passJson = {
    formatVersion: 1,
    passTypeIdentifier: PASS_TYPE_ID,
    teamIdentifier: TEAM_ID,
    serialNumber: String(card.customer_id),
    organizationName: establishment,
    description: `Carte de fidélité ${establishment}`,
    logoText: establishment,
    backgroundColor: rgb(palette.background),
    foregroundColor: rgb(palette.text),
    labelColor: rgb(palette.accent),
    // Same QR value as the Google Wallet card, read by the counter scanner.
    barcodes: [{ format: "PKBarcodeFormatQR", message: cardUrl, messageEncoding: "iso-8859-1" }],
    storeCard: {
      headerFields: [field("number", "N° CARTE", number)],
      secondaryFields: [progress],
      // Two short fields under the image; the member name is on the back.
      auxiliaryFields: [field("reward", target && current >= target ? "RÉCOMPENSE PRÊTE" : "RÉCOMPENSE", reward)],
      backFields: [
        field("back_member", "Membre", member),
        ...(tierName ? [field("back_tier", "Niveau", text(tierName, 20))] : []),
        field("back_establishment", "Établissement", establishment),
        field("back_number", "Numéro membre", number),
        field("back_balance", stampMode ? "Tampons" : "Solde", balance),
        field("back_reward", "Récompense", reward),
        field("back_card", "Ma carte en ligne (solde à jour)", cardUrl),
      ],
    },
  };
  return { passJson, palette, banner, lettering };
}
