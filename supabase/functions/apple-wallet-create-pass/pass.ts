// Builds pass.json (store card) from the public loyalty-card data.
import { type AppleField, TEMPLATES } from "./templates.ts";

type Row = Record<string, unknown>;

export const PASS_TYPE_ID = "pass.com.kelyani.loyalty";
export const TEAM_ID = "LF3S3YHH5D";

const text = (value: unknown, max = 60) => String(value ?? "").trim().slice(0, max);
const count = (value: unknown) => Math.max(0, Math.floor(Number(value) || 0));

function rgb(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
}

export function buildPassJson(input: {
  card: Row; program: Row; design: Row; tierName: string; cardUrl: string;
}) {
  const { card, program, design, tierName, cardUrl } = input;
  const wallet = (design.wallet_design && typeof design.wallet_design === "object" ? design.wallet_design : {}) as Row;
  const template = TEMPLATES[String(wallet.appleTemplateId)] ?? TEMPLATES["apple-theme-signature"];
  const stampMode = String(program.program_type || "").toUpperCase() === "STAMP";
  const establishment = text(card.establishment_name || wallet.cardTitle || "KELYANI", 40);
  const stamps = `${count(program.stamps_balance ?? card.stamps_balance)}/${count(program.stamp_goal) || 10}`;
  const balance = stampMode ? stamps : String(count(card.points_balance));

  const values: Record<AppleField, [string, string]> = {
    accountName: ["Membre", text([card.first_name, card.last_name].filter(Boolean).join(" "), 30) || "Client"],
    accountId: ["Numéro membre", text(card.loyalty_number || card.customer_id, 20)],
    points: stampMode ? ["Tampons", stamps] : ["Points", balance],
    visits: ["Visites", stampMode ? stamps : String(count(card.visit_count))],
    reward: ["Prochaine récompense", text(program.stamp_reward_name || design.rewardName || "Cadeau fidélité")],
    tier: ["Niveau", text(tierName || "Membre", 30)],
    establishment: ["Établissement", establishment],
    offer: ["Avantage actif", text(design.rewardName || program.stamp_reward_name || "Avantage fidélité")],
  };

  // A key may only appear once per pass; the back repeats values under its own keys.
  const used = new Set<AppleField>();
  const front = (fields: AppleField[]) =>
    fields
      // Without a stamp program there is no visit counter to show: use the balance.
      .map((field) => (!stampMode && field === "visits" ? "points" : field))
      .filter((field) => !used.has(field) && (used.add(field), true))
      .map((field) => ({ key: field, label: values[field][0].toUpperCase(), value: values[field][1] }));

  const storeCard = {
    headerFields: front(template.fields.header),
    primaryFields: front(template.fields.primary),
    secondaryFields: front(template.fields.secondary),
    auxiliaryFields: front(template.fields.auxiliary),
    backFields: [
      ...template.fields.back
        .filter((field) => stampMode || field !== "visits")
        .map((field) => ({ key: `back_${field}`, label: values[field][0], value: values[field][1] })),
      { key: "back_card", label: "Ma carte en ligne (solde à jour)", value: cardUrl },
    ],
  };

  return {
    formatVersion: 1,
    passTypeIdentifier: PASS_TYPE_ID,
    teamIdentifier: TEAM_ID,
    serialNumber: String(card.customer_id),
    organizationName: establishment,
    description: `Carte de fidélité ${establishment}`,
    logoText: establishment,
    backgroundColor: rgb(template.background),
    foregroundColor: rgb(template.foreground),
    labelColor: rgb(template.label),
    // Same QR value as the Google Wallet card, read by the counter scanner.
    barcodes: [{ format: "PKBarcodeFormatQR", message: cardUrl, messageEncoding: "iso-8859-1" }],
    storeCard,
  };
}
