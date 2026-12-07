// Database side of the Wallet web service (service role).
import type { WalletStore } from "./webservice.ts";

// deno-lint-ignore no-explicit-any
type Admin = any;

const check = <T>(result: { data: T; error: { message: string } | null }): T => {
  if (result.error) throw new Error(result.error.message);
  return result.data;
};

/** HMAC of the customer id: the pass can be verified without storing one token per pass. */
export async function passAuthToken(admin: Admin, serial: string): Promise<string> {
  const row = check<{ value: string }>(
    await admin.from("wallet_internal_secrets").select("value").eq("name", "apple_pass").single(),
  );
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(row.value), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(serial.toLowerCase()));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function walletStore(admin: Admin, buildPass: (accessToken: string) => Promise<Uint8Array | null>): WalletStore {
  return {
    authToken: (serial) => passAuthToken(admin, serial),
    async register(device, serial, pushToken) {
      const existing = check<unknown>(await admin.from("apple_wallet_registrations")
        .select("device_id").eq("device_id", device).eq("customer_id", serial).maybeSingle());
      check(await admin.from("apple_wallet_registrations")
        .upsert({ device_id: device, customer_id: serial, push_token: pushToken }));
      return !existing;
    },
    async unregister(device, serial) {
      check(await admin.from("apple_wallet_registrations").delete().eq("device_id", device).eq("customer_id", serial));
    },
    async updated(device, since) {
      const registered = check<{ customer_id: string }[]>(
        await admin.from("apple_wallet_registrations").select("customer_id").eq("device_id", device),
      ).map((row) => row.customer_id);
      if (!registered.length) return null;
      const changes = check<{ customer_id: string; updated_at: string }[]>(
        await admin.from("wallet_pass_updates").select("customer_id,updated_at").in("customer_id", registered),
      );
      // The tag is a time in milliseconds, chosen by us and sent back by the device.
      const after = Number(since) || 0;
      const newest = Math.max(after, ...changes.map((row) => Date.parse(row.updated_at)));
      const serials = after
        ? changes.filter((row) => Date.parse(row.updated_at) > after).map((row) => row.customer_id)
        : registered;
      return { serials, tag: String(newest || 1) };
    },
    async pass(serial) {
      const link = check<{ access_token: string } | null>(await admin.from("loyalty_customer_links")
        .select("access_token").eq("customer_id", serial).limit(1).maybeSingle());
      return link ? await buildPass(link.access_token) : null;
    },
  };
}
