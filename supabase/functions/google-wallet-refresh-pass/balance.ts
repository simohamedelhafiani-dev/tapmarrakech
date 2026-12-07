type TextModule = { id?: string; header?: string; body?: string };

/** Balance shown on a pass. A design without its own type follows the business's loyalty program. */
export function walletBalance(
  design: Record<string, unknown>,
  program: { program_type?: string | null; stamp_goal?: number | null },
  customer: { points_balance?: number | null; stamps_balance?: number | null },
) {
  const kind = String(design.walletProgramType || program.program_type || "POINTS").toUpperCase();
  // "Points + discount" and "points + reward" programmes count points too.
  const mode = kind === "POINTS_DISCOUNT" || kind === "POINTS_REWARD" ? "POINTS" : kind;
  if (mode !== "STAMP" && mode !== "POINTS") return null;
  const goal = Math.max(1, Number(design.walletStampGoal || program.stamp_goal || 10));
  const value = (raw: unknown) => Math.max(0, Math.floor(Number(raw || 0)));
  return mode === "STAMP"
    ? { label: "Tampons", header: "Visites", text: `${value(customer.stamps_balance)}/${goal}` }
    : { label: "Points", header: "Votre solde", text: String(value(customer.points_balance)) };
}

/** Fields to send to Google: the other text lines of the pass are kept. */
export function balancePatch(
  design: Record<string, unknown>,
  balance: { label: string; header: string; text: string },
  modules: TextModule[],
  heroImageUrl?: string | null,
) {
  if (design.showPoints === false) return null;
  return {
    ...(heroImageUrl
      ? { heroImage: {
        sourceUri: { uri: heroImageUrl },
        contentDescription: { defaultValue: { language: "fr-FR", value: "Visuel de la carte de fidélité" } },
      } }
      : {}),
    loyaltyPoints: { label: balance.label, balance: { string: balance.text } },
    textModulesData: [
      ...modules.filter(item => item.id !== "wallet-balance"),
      { id: "wallet-balance", header: balance.header, body: balance.text },
    ],
  };
}
