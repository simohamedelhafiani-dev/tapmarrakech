// Smart Marketing as shown on a customer's Wallet cards: the business location (Smart Nearby,
// watched by the phone itself) and, on Apple, the latest message. Nothing is shown without the
// customer's notification and marketing consents. No customer position is ever collected.
import { normalizeRadius, validConfiguredCoordinates } from "../smart-nearby-event/nearby-geo.ts";

type Row = Record<string, unknown>;

export type NearbyPlace = { latitude: number; longitude: number; radius: number; text: string };
export type WalletSmart = {
  place: NearbyPlace | null;
  /** null: this business does not send Apple Wallet messages. */
  apple: { message: { title: string; body: string; createdAt: string; expiresAt: string | null } | null } | null;
};

export const consented = (customer: Row | null | undefined) =>
  Boolean(customer?.notification_consent && customer?.marketing_consent);

/** The point of an enabled Smart Nearby setting. */
export function nearbyPlace(row: Row | null | undefined): NearbyPlace | null {
  if (!row?.enabled) return null;
  const config = (row.config ?? {}) as Row;
  const latitude = config.latitude ?? config.lat, longitude = config.longitude ?? config.lng;
  if (!validConfiguredCoordinates(latitude, longitude)) return null;
  return {
    latitude: Number(latitude),
    longitude: Number(longitude),
    radius: normalizeRadius(config.radius_m ?? config.radius),
    text: String(config.message || "Passez nous voir, nous serons ravis de vous accueillir !").trim().slice(0, 150),
  };
}

/** Throws when the database cannot be read, so that a card is never emptied by mistake. */
// deno-lint-ignore no-explicit-any
export async function walletSmart(admin: any, customerId: string): Promise<WalletSmart> {
  const read = async (query: PromiseLike<{ data: unknown; error: { message: string } | null }>) => {
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return data;
  };
  const customer = await read(admin.from("loyalty_customers")
    .select("establishment_id,notification_consent,marketing_consent").eq("id", customerId).maybeSingle()) as Row | null;
  if (!customer) return { place: null, apple: null };
  const business = String(customer.establishment_id);
  const [nearby, channels, included] = await Promise.all([
    read(admin.from("smart_marketing_configs").select("enabled,config")
      .eq("establishment_id", business).eq("smart_id", "nearby").maybeSingle()),
    read(admin.from("loyalty_notification_channels").select("apple_wallet").eq("establishment_id", business).maybeSingle()),
    read(admin.rpc("loyalty_wallet_channels_included", { p_establishment_id: business })),
  ]);
  const allowed = consented(customer);
  const result: WalletSmart = { place: allowed ? nearbyPlace(nearby as Row | null) : null, apple: null };
  if (!(channels as Row | null)?.apple_wallet || included !== true) return result;
  result.apple = { message: null };
  if (!allowed) return result;
  const rows = await read(admin.from("loyalty_card_notifications").select("title,message,created_at,expires_at")
    .eq("establishment_id", business).or(`customer_id.eq.${customerId},customer_id.is.null`)
    .order("created_at", { ascending: false }).limit(1)) as Row[] | null;
  const latest = rows?.[0];
  if (latest) {
    result.apple.message = {
      title: String(latest.title), body: String(latest.message), createdAt: String(latest.created_at),
      expiresAt: latest.expires_at ? String(latest.expires_at) : null,
    };
  }
  return result;
}

/** What pass.json gets: the location keys, and the message field of the back of the card. */
export function applePassSmart(smart: WalletSmart, now = new Date()): { keys: Row; field: Row | null } {
  const { place, apple } = smart;
  const keys: Row = place
    ? {
      locations: [{ latitude: place.latitude, longitude: place.longitude, relevantText: place.text }],
      // iOS uses the smaller of this and its own distance (about 100 m).
      maxDistance: Math.round(place.radius),
    }
    : {};
  if (!apple) return { keys, field: null };
  const message = apple.message;
  if (!message || (message.expiresAt && Date.parse(message.expiresAt) <= now.getTime())) {
    // No changeMessage: an expired message disappears without a notification.
    return { keys, field: { key: "back_message", label: "Message", value: "Aucun message pour le moment" } };
  }
  const day = new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Casablanca", day: "numeric", month: "long" })
    .format(new Date(message.createdAt));
  return {
    keys,
    field: {
      key: "back_message",
      label: "Message",
      // The date makes the same message sent again another day notify again.
      value: `${message.title}\n${message.body.slice(0, 400)}\n(${day})`,
      changeMessage: "%@",
    },
  };
}

/** Google decides the distance and the wording of its nearby notification. */
export const googleLocations = (smart: WalletSmart) =>
  smart.place ? [{ latitude: smart.place.latitude, longitude: smart.place.longitude }] : [];
