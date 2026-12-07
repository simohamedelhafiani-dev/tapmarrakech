import { applePassSmart, consented, googleLocations, nearbyPlace, type WalletSmart } from "./wallet-smart.ts";

const config = { latitude: "31.63", longitude: "-8.01", radius_m: "250", message: "Passez nous voir" };
const message = { title: "Bonjour", body: "Une offre", createdAt: "2026-12-04T10:00:00Z", expiresAt: null };
const expect = (ok: unknown, what: string) => { if (!ok) throw new Error(what); };

Deno.test("a location needs an enabled Smart Nearby with a point", () => {
  expect(nearbyPlace({ enabled: true, config })?.radius === 250, "place");
  expect(nearbyPlace({ enabled: false, config }) === null, "disabled");
  expect(nearbyPlace({ enabled: true, config: { latitude: "", longitude: "" } }) === null, "no point");
});

Deno.test("both consents are required", () => {
  expect(consented({ notification_consent: true, marketing_consent: true }), "both");
  expect(!consented({ notification_consent: true, marketing_consent: false }), "one");
});

Deno.test("the Apple pass carries the location and notifies of a new message", () => {
  const smart: WalletSmart = { place: nearbyPlace({ enabled: true, config }), apple: { message } };
  const { keys, field } = applePassSmart(smart);
  expect(JSON.stringify(keys.locations).includes('"relevantText":"Passez nous voir"'), "location");
  expect(field?.changeMessage === "%@" && String(field.value).includes("Une offre"), "message");
  expect(googleLocations(smart).length === 1, "google");
});

Deno.test("an expired or absent message never notifies", () => {
  const expired = applePassSmart({ place: null, apple: { message: { ...message, expiresAt: "2026-01-01T00:00:00Z" } } });
  expect(expired.field && !expired.field.changeMessage, "expired");
  expect(!applePassSmart({ place: null, apple: { message: null } }).field?.changeMessage, "none");
  const off = applePassSmart({ place: null, apple: null });
  expect(off.field === null && !off.keys.locations, "channel off");
});
