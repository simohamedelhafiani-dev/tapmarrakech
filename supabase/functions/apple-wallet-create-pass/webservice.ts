// The web service Wallet calls to keep an installed pass up to date (Apple's "PassKit web
// service"): devices register, ask what changed, then download the new pass.

export type WalletStore = {
  /** The token written in this customer's pass. */
  authToken(serial: string): Promise<string>;
  /** False when this device was already registered. */
  register(device: string, serial: string, pushToken: string): Promise<boolean>;
  unregister(device: string, serial: string): Promise<void>;
  /** Passes of this device changed after `since` (all of them without it). */
  updated(device: string, since: string | null): Promise<{ serials: string[]; tag: string } | null>;
  /** The current signed pass, or null for an unknown customer. */
  pass(serial: string): Promise<Uint8Array | null>;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const empty = (status: number) => new Response(null, { status });

function same(a: string, b: string): boolean {
  let difference = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1));
  return difference === 0;
}

/** Handles `.../v1/...`; `passTypeId` is the only pass type served. */
export async function walletWebService(request: Request, store: WalletStore, passTypeId: string): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.slice(url.pathname.lastIndexOf("/v1/") + 4).split("/").filter(Boolean).map(decodeURIComponent);

  if (path[0] === "log" && request.method === "POST") {
    const body = await request.json().catch(() => ({}));
    console.log("apple-wallet device log", JSON.stringify(body.logs ?? []).slice(0, 500));
    return empty(200);
  }

  const authorized = async (serial: string) =>
    UUID.test(serial) && same(request.headers.get("Authorization") ?? "", `ApplePass ${await store.authToken(serial)}`);

  if (path[0] === "passes" && request.method === "GET") {
    const [, type, serial] = path;
    if (type !== passTypeId || !await authorized(serial)) return empty(401);
    const bytes = await store.pass(serial);
    if (!bytes) return empty(404);
    return new Response(bytes as BodyInit, {
      headers: {
        "Content-Type": "application/vnd.apple.pkpass",
        "Last-Modified": new Date().toUTCString(),
        "Cache-Control": "no-store",
      },
    });
  }

  if (path[0] === "devices" && path[2] === "registrations") {
    const [, device, , type, serial] = path;
    if (type !== passTypeId || !device || device.length > 100) return empty(404);
    // The list request carries no token: the device identifier is the shared secret.
    if (!serial && request.method === "GET") {
      const found = await store.updated(device, url.searchParams.get("passesUpdatedSince"));
      if (!found?.serials.length) return empty(204);
      return new Response(JSON.stringify({ serialNumbers: found.serials, lastUpdated: found.tag }), {
        headers: { "Content-Type": "application/json" },
      });
    }
    if (!serial || !await authorized(serial)) return empty(401);
    if (request.method === "DELETE") {
      await store.unregister(device, serial);
      return empty(200);
    }
    if (request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      const pushToken = String(body.pushToken ?? "");
      if (!/^[0-9a-f]{32,100}$/i.test(pushToken)) return empty(400);
      return empty(await store.register(device, serial, pushToken) ? 201 : 200);
    }
  }
  return empty(404);
}
